import {derive} from './store.js';
import {hour,scopeOf,chatOf,topicOf,query,change,rows,pack,unpack,sweep} from './sql.js';

// A single unique insert reserves delivery. A retry can only take over an
// expired lease or a retryable failure, never an accepted event.
export async function trace(env,s,update,id,start,ctx) {
  const scope=await scopeOf(env,s),lease=crypto.randomUUID(),m=ctx.m;
  const chat=await chatOf(env,s,m.chat.id);
  const topic=await topicOf(env,chat,m.is_topic_message?m.message_thread_id:null);
  const claim=await query(env,`INSERT INTO events
    (scope,id,chat,topic,received,expires,status,lease,retry,edit_time,update_no)
    VALUES (?,?,?,?,?,?,'pending',?,?,?,?)
    ON CONFLICT(scope,id) DO UPDATE SET lease=excluded.lease,
      retry=excluded.retry,status='pending'
    WHERE events.status IN ('pending','retry') AND events.retry<=excluded.received
      AND events.expires>excluded.received AND events.chat=excluded.chat AND events.topic=excluded.topic
    RETURNING seq,attempt,received,expires`,
    scope,id,chat,topic,start,start+hour,lease,start+30000,
    ctx.type==='edited_message' && ctx.timestamp?ctx.at:0,update.update_id??0).first();
  if(!claim){
    // Telegram stops retrying on 2xx. Close an overdue attempt explicitly,
    // clearing any staged content even when its callback never finished.
    const previous=await query(env,`UPDATE events SET duplicates=duplicates+1,
      status=CASE WHEN expires<=?1 AND status IN ('pending','retry') THEN 'retry_expired' ELSE status END,
      lease=CASE WHEN expires<=?1 THEN NULL ELSE lease END,
      retry=CASE WHEN expires<=?1 THEN NULL ELSE retry END,
      payload=CASE WHEN expires<=?1 THEN NULL ELSE payload END,
      route=CASE WHEN expires<=?1 THEN NULL ELSE route END,
      preview=CASE WHEN expires<=?1 THEN NULL ELSE preview END
      WHERE scope=?2 AND id=?3 RETURNING status,expires`,start,scope,id).first();
    return {stop:previous?.expires>start && ['pending','retry'].includes(previous.status)?503:204};
  }
  if(claim.seq%64===0)await sweep(env,start).catch(()=>console.warn('Delayed SQL cleanup'));
  const prior=claim.attempt ? {attempt:claim.attempt,retry_at:true}:null;
  const received=new Date(claim.received).toISOString();
  const entry={
    telegram_event_at:ctx.timestamp??null,relay_received_at:received,
    relay_processed_at:null,mcp_dispatched_at:null,mcp_accepted_at:null,
    work_started_at:null,work_completed_at:null,telegram_sent_at:null,
    payload_size:null,payload_truncated:null,update_type:ctx.type,content_type:ctx.content,
    received_at:received,attempt_started_at:new Date(start).toISOString(),event_ref:id.slice(0,20),
    chat_ref:(await derive(env,['chat-ref',s.botId,m.chat.id])).slice(0,12),
    sender:m.from?.is_bot===true?'bot':m.from?.is_bot===false?'human':'unknown',
    message_id:Number.isSafeInteger(m.message_id) && m.message_id>0?m.message_id:null,
    attempt:0,callback_status:null,reaction:null
  };
  async function finish(outcome,reason,status=204,until=claim.expires){
    if(status===503 && (Date.parse(entry.retry_at)||Date.now()+1000)>=claim.expires){
      outcome='error';
      reason='retry_window_exceeded';
      status=200;
      delete entry.retry_at;
    }
    const again=status===503;
    const row={...entry,outcome,reason,duration_ms:Date.now()-start,
      relay_processed_at:entry.relay_processed_at??new Date(Date.now()).toISOString(),
      delivery_status:outcome,processing_status:entry.mcp_accepted_at?'work_unknown':'not_confirmed',
      skip_reason:outcome==='skipped'?reason:null,error_code:outcome==='error'?reason:null,
      retry_count:Math.max(0,entry.attempt-1),duplicate:false};
    const detail=await pack(env,scope+'/detail/'+id,row);
    // A rejected callback has no readable context. Rebuild it from the
    // signed update on retry, without retaining a second payload pool.
    const discard=outcome==='accepted'?'':',payload=NULL,preview=NULL,route=NULL';
    const declined=reason==='inbox_full'?",work_state='declined'":'';
    const count=await change(query(env,`UPDATE events SET status=?,lease=NULL,retry=?,attempt=?,detail=?,expires=?${discard}${declined}
      WHERE scope=? AND id=? AND lease=? AND status='pending'`,
      reason==='retry_window_exceeded'?'retry_expired':again?'retry':outcome,again?(Date.parse(entry.retry_at)||Date.now()+1000):null,
      Math.max(entry.attempt,claim.attempt),detail,until,scope,id,lease));
    return count>0?status:503;
  }
  return {entry,prior,finish,scope,lease,chat,topic,id,expires:claim.expires,received:claim.received};
}

// Correlate by complete event ID. Timing remains available even when the
// action has rolled off the dashboard's independent last-128 list.
export async function diagnostics(env,s,{limit=10,message_id}={}){
  const scope=await scopeOf(env,s),now=Date.now();
  const records=await rows(query(env,`SELECT e.work_state,e.id,e.detail,e.revision,e.duplicates,e.status,e.expires,e.received,
    (SELECT min(at) FROM actions WHERE scope=e.scope AND event=e.id AND kind='open') AS first_open,
    (SELECT min(sent) FROM actions WHERE scope=e.scope AND event=e.id) AS sent,
    (SELECT result FROM actions WHERE scope=e.scope AND event=e.id AND kind='seen' LIMIT 1) AS ack,
    a.k AS decision_key,a.log AS decision_log,p.k AS progress_key,p.log AS progress_log
    FROM events e LEFT JOIN actions p ON p.k=(
      SELECT k FROM actions WHERE scope=e.scope AND event=e.id AND kind='progress'
      ORDER BY at DESC,rowid DESC LIMIT 1)
    LEFT JOIN actions a ON a.k=(
      SELECT k FROM actions WHERE scope=e.scope AND event=e.id AND kind IN ('log','send')
      ORDER BY at DESC,rowid DESC LIMIT 1)
    WHERE e.scope=? AND (
      (e.detail IS NOT NULL AND e.expires>? AND e.received>?) OR
      (e.status IN ('pending','retry','retry_expired') AND e.expires<=? AND e.expires>?))
    ORDER BY e.seq DESC LIMIT 64`,scope,now,now-hour,now,now-23*hour));
  const all=await Promise.all(records.map(async r=>{
    if(r.expires<=now){
      const at=new Date(r.received).toISOString();
      return {outcome:'error',delivery_status:'error',processing_status:'not_confirmed',
        reason:'retry_window_exceeded',error_code:'retry_window_exceeded',
        received_at:at,relay_received_at:at,event_ref:r.id.slice(0,20),duplicate_count:r.duplicates};
    }
    const row=await unpack(env,scope+'/detail/'+r.id,r.detail);
    if(row.outcome==='accepted'){
      row.opened=r.revision>0;
      // Closing erases the body and expires its route, but keeps the decision.
      row.queue_state=r.status==='accepted' || ['completed','dismissed','marked','cleared'].includes(r.work_state)
        ? r.work_state : r.status;
    }
    if(r.decision_log){
      const decision=await unpack(env,r.decision_key+'/log',r.decision_log);
      if(decision.decision_revision===r.revision)row.decision_reason=decision.decision_reason;
    }
    if(r.progress_log){
      const progress=await unpack(env,r.progress_key+'/log',r.progress_log);
      row.last_progress={state:progress.progress_state,outcome:progress.reaction,at:progress.at};
    }
    if(r.duplicates){
      row.duplicate=true;
      row.duplicate_count=r.duplicates;
      row.previous_reason=row.reason;
    }
    if(r.ack){
      const ack=await unpack(env,scope+'/seen/'+r.id+'/result',r.ack);
      Object.assign(row,ack,{processing_status:ack.reaction==='applied'?'acknowledged':'reaction_unconfirmed'});
    }
    // The scoped SQL revision proves an open, even without a reaction.
    // A later decision supersedes the acknowledgement. Only Scheduled knows run times.
    if(['marked','cleared'].includes(row.queue_state))row.processing_status=row.queue_state;
    else if(row.opened){
      if(r.first_open!=null && !r.ack)row.reaction='skipped';
      if(['completed','dismissed','deferred'].includes(row.queue_state))row.processing_status=row.queue_state;
      else if(row.queue_state==='unknown')row.processing_status='delivery_unknown';
      else if(row.queue_state==='failed')row.processing_status='send_rejected';
      else if(!r.ack)row.processing_status='opened';
    }
    // A first-open reaction records its timestamp before calling Telegram,
    // including failed reactions. Older silent opens have no timing receipt.
    const opened=r.first_open??Date.parse(row.seen_at);
    if(row.opened && opened>=r.received && opened<=(r.sent??now)){
      row.first_opened_at=new Date(opened).toISOString();
      row.wait_ms=opened-r.received;
    }
    if(r.sent!=null){
      row.telegram_sent_at=new Date(r.sent).toISOString();
      row.reply_ms=r.sent-r.received;
      if(row.wait_ms!=null)row.open_to_reply_ms=r.sent-opened;
    }
    return row;
  }));
  const found=all.filter(r=>message_id===undefined||r.message_id===message_id);
  return {entries:found.slice(0,limit),lastDeliveryError:found.find(r=>r.outcome==='error')??null,
    peer_suppressions:found.filter(r=>['peer_cooldown','peer_global_limit'].includes(r.reply_block_reason)).length};
}
export const deliveryIndex=(env,s)=>diagnostics(env,s,{limit:64});
export async function deliveryStatus(env,s){
  const log=await deliveryIndex(env,s);
  return {...log,latest:log.entries[0]??null};
}

export function failure(trace,reason,retryAfter) {
  const {entry,finish} = trace;
  if (entry.attempt>=4) return finish('error',reason+'_exhausted',200);
  const now = Date.now(), after = /^\d+$/.test(retryAfter) ? now+Number(retryAfter)*1000 : Date.parse(retryAfter);
  const next = Math.max(now+1000*2**(entry.attempt-1),after || 0);
  if (next>=trace.expires) return finish('error','retry_window_exceeded',200);
  entry.retry_at = new Date(next).toISOString();
  return finish('error',reason,503);
}

// Owner preflight only. Read the entire live scope in one snapshot, independently
// of the dashboard window. No body, destination or decrypted action data.
export async function upgradeSnapshot(env,s){
  const queue=await query(env,`SELECT
    coalesce(max(seq),0) AS newest,
    count(*) FILTER (WHERE status IN ('pending','retry')) AS dispatching,
    count(*) FILTER (WHERE status='accepted' AND work_state='waiting') AS waiting,
    count(*) FILTER (WHERE status='accepted' AND work_state='deferred') AS deferred,
    count(*) FILTER (WHERE status='accepted' AND work_state IN ('processing','reacting','sending')) AS busy,
    count(*) FILTER (WHERE status='error' OR
      (status='accepted' AND work_state IN ('failed','unknown'))) +
      (SELECT count(*) FROM actions a WHERE a.scope=?1 AND a.kind='send'
        AND a.sent IS NULL AND a.outcome IS NULL AND a.event IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM events e WHERE e.scope=a.scope AND e.id=a.event
          AND e.status='accepted' AND e.work_state='unknown' AND e.expires>?2)) AS review,
    (SELECT count(*) FROM actions WHERE scope=?1 AND kind='send'
      AND event IS NULL AND sent IS NULL AND outcome IS NULL) AS standalone_unconfirmed
    FROM events WHERE scope=?1 AND expires>?2`,await scopeOf(env,s),Date.now()).first();
  return {queue};
}
