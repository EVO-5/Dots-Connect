import {state} from './store.js';
import {retentionGroups,hour,allowedChat,inboxLimit,inboxBytes,chatOf,scopeOf,messageOf,query,rows,change,pack,unpack} from './sql.js';
import {projection} from './chain.js';


export async function stageRoute(env,s,ref,route,log){
  const {scope,id,lease,chat,topic}=log;
  const {cached,...meta}=ref;
  const d=cached.summary;
  const group=d.chat_id<0 && ['message','edited_message'].includes(d.update_type) && d.message_id;
  // Private messages never participate in the group chain. Mark only the
  // explicit owner test, not arbitrary DMs, edits, media, or pre-subscription data.
  const test=d.chat_id===s.telegramOwner && d.update_type==='message' && d.text==='Reply OK' &&
    d.seen_eligible && route?.human && Date.parse(d.timestamp)>=s.work.started-999;
  const msg=group?await messageOf(env,chat,d.message_id):test?'owner-test':null;
  const fragment=group && !d.redacted && !d.is_service && !d.sender_is_self ?
    await projection(env,scope,chat,topic,d.message_id,d.parent?.message_id,d.sender_type,
      d.text??d.caption,d.content_type) : null;

  const record=await pack(env,scope+'/route/'+id,{...meta,route,chatKey:chat,topicKey:topic});
  const payload=await pack(env,scope+'/body/'+id,cached);
  // ASCII encrypted envelopes. Count a staged row before dispatch, once
  // even on a reclaimed lease. Triggers refund the reservation on cleanup.
  const bytes=record.length+payload.length+(fragment?.preview.length??0);
  const fits=`SELECT 1 FROM inbox_usage WHERE id=1
    AND items-(events.payload IS NOT NULL)<? AND bytes+?-
      CASE WHEN events.payload IS NULL THEN 0 ELSE length(events.payload)
        +coalesce(length(events.route),0)+coalesce(length(events.preview),0) END<=?`;
  const ok=await change(query(env,`UPDATE events SET route=?,payload=?,msg=?,parent=?,preview=?,peer=?
    WHERE scope=? AND id=? AND lease=? AND status='pending' AND expires>? AND EXISTS (${fits})`,
    record,payload,msg,fragment?.parent??null,fragment?.preview??null,route?.peer?1:0,
    scope,id,lease,Date.now(),inboxLimit,bytes,inboxBytes));
  if(!ok){
    const used=await env.DB.prepare('SELECT items,bytes FROM inbox_usage WHERE id=1').first();
    if(!used || (used.items<inboxLimit && used.bytes+bytes<=inboxBytes))throw Error('stage_conflict');
  }
  return ok;
}
export async function revokeChat(env,s,id,current){
  await change(query(env,`UPDATE events SET status='revoked',lease=NULL,payload=NULL,
    preview=NULL,route=NULL WHERE scope=? AND chat=? AND id<>? AND status IN ('accepted','pending','retry','error')`,await scopeOf(env,s),await chatOf(env,s,id),current));
}

const readable=(env,ref,now)=>allowedChat(env,ref.chat) &&
  (ref.chat>0 || ref.received+hour>now || retentionGroups(env)!==null);

export async function readEvent(env,s,id,body=false,key=null,grace=3){
  const scope=await scopeOf(env,s),now=Date.now();
  // Always return the outbox receipt, even if the source is no longer available.
  const row=await query(env,`SELECT e.status,e.work_state,e.revision,e.hold_until,e.reaction,e.expires,e.route,${body?'e.payload':'NULL AS payload'},
    e.chat,d.envelope,a.signature,a.result FROM (SELECT 1) seed
    LEFT JOIN events e ON e.scope=? AND e.id=?
    LEFT JOIN directory d ON d.k=e.chat
    LEFT JOIN actions a ON a.k=?`,scope,id,key).first();
  if(row.signature)return {receipt:row};
  if(!s.connected||!(s.work?.expires>now))return {};
  if(row.expires!=null&&row.expires<=now)return {expired:true};
  if(row.status==='pending'){
    if(!grace)return {pending:true};
    await new Promise(resolve=>setTimeout(resolve,250));
    const live=await state(env);
    if(await scopeOf(env,live)!==scope)return {};
    return readEvent(env,live,id,body,key,grace-1);
  }
  if(row.status!=='accepted'||!row.route)return {};
  const ref=await unpack(env,scope+'/route/'+id,row.route);
  if(!readable(env,ref,now)||ref.id!==id||ref.until!==row.expires||!(ref.chat<0||ref.chat===s.telegramOwner))return {};
  if(row.chat!==ref.chatKey||row.chat!==await chatOf(env,s,ref.chat))throw Error('chat_binding');
  const target=row.envelope?await unpack(env,row.chat,row.envelope):null;
  if(target && (target.chat!==ref.chat||target.thread!==null))throw Error('migration_conflict');
  const cached=body?await unpack(env,scope+'/body/'+id,row.payload):null;
  return {queue:{state:row.work_state,revision:row.revision,until:row.hold_until,reaction:row.reaction},ref,cached,moved:target?.migratedTo,route:ref.route && {...ref.route,id,chat:ref.chat,chatKey:ref.chatKey,topicKey:ref.topicKey}};
}

// Cursor pagination keeps older mail reachable during new arrivals.
export async function routeView(env,s,before){
  const now=Date.now();
  if(!s.connected||!(s.work?.expires>now))return {routes:[],eventRefs:[],total:0};
  const scope=await scopeOf(env,s);
  const result=await rows(query(env,`SELECT (SELECT count(*) FROM buffer WHERE scope=?1 AND expires>?2) AS total,b.slot,b.source,e.id,e.route FROM buffer b
    LEFT JOIN events e ON b.source='event' AND e.scope=b.scope AND e.id=b.key
      AND e.status='accepted' AND e.expires>?2
    WHERE b.scope=?1 AND b.expires>?2 AND b.slot<?3 ORDER BY b.slot DESC LIMIT 101`,scope,now,before));
  const total=result[0]?.total??0;
  const next=result.length>100?result[99].slot:null;
  const eventRefs=(await Promise.all(result.slice(0,100).filter(r=>r.route).map(r=>unpack(env,scope+'/route/'+r.id,r.route)))).filter(r=>readable(env,r,now));
  return {eventRefs,total,next,routes:eventRefs.filter(r=>r.route?.until>now).map(r=>({...r.route,id:r.id,chat:r.chat}))};
}

// The peer guard only needs the original group and a confirmed alias.
export async function peerRoutes(env,s,original,destination){
  const now=Date.now();
  if(!(s.work?.expires>now))return [];
  const scope=await scopeOf(env,s),chat=await chatOf(env,s,original);
  const alias=destination===original?chat:await chatOf(env,s,destination);
  const peers=await rows(query(env,`SELECT id,route FROM events WHERE scope=? AND peer=1
    AND chat IN (?,?) AND expires>? AND status='accepted' AND route IS NOT NULL`,scope,chat,alias,now));
  return Promise.all(peers.map(async r=>{
    const ref=await unpack(env,scope+'/route/'+r.id,r.route);
    return {...ref.route,chat:ref.chat};
  }));
}
