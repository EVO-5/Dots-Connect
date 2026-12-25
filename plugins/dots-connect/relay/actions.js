import {query,change,scopeOf,pack,unpack,rows,hour} from './sql.js';


export async function actions(env,s){
  const scope=await scopeOf(env,s);
  const list=await rows(query(env,`SELECT k,log FROM actions WHERE scope=? AND at>? AND log IS NOT NULL
    ORDER BY at DESC LIMIT 128`,scope,Date.now()-hour));
  return Promise.all(list.map(r=>unpack(env,r.k+'/log',r.log)));
}

// Request-local claim. The conditional insert simultaneously checks event
// authorization and wins the right to make the external call.
export async function claimAction(env,s,id,k,kind,signature,route){
  const scope=await scopeOf(env,s),time=Date.now();
  if(id && (!(s.work?.expires>time) || route.until<=time))return false;
  const count=await change(query(env,`INSERT INTO actions(k,scope,event,at,kind,signature)
    SELECT ?,?,?,?,?,? WHERE ? IS NULL OR EXISTS (
      SELECT 1 FROM events WHERE scope=? AND id=? AND status='accepted' AND expires>? AND work_state='processing' AND hold_until>? AND revision=?)
    ON CONFLICT(k) DO NOTHING`,k,scope,id??null,time,kind,signature,id??null,scope,id??null,time,time,route?.revision??null));
  if(count)env.claim={scope,k,kind,route};
  return !!count;
}

export async function replay(env,key,signature,existing){
  const row=existing??await query(env,'SELECT signature,result FROM actions WHERE k=?',key).first();
  if(!row)return {sent:null,error:'delivery_unknown'};
  if(row.signature!==signature)return {sent:false,error:'idempotency_conflict'};
  return {...(row.result?await unpack(env,key+'/result',row.result):{sent:null,error:'delivery_unknown'}),duplicate:true};
}

export async function commitAction(env,s,args,status,row){
  const time=Date.parse(row.at),claim=env.claim;
  if(!claim){
    const k=crypto.randomUUID();
    // Reuse the normal action write for a first open without a reaction.
    // Only a successful claim returns revision 1. Reopens cannot move this time.
    const first=row.method==='openMessage' && status?.revision===1;
    await change(query(env,`INSERT INTO actions(k,scope,event,kind,at,log) VALUES (?,?,?,?,?,?)`,
      k,await scopeOf(env,s),first || row.decision_reason || row.progress_state?args.event_id:null,first?'open':row.progress_state?'progress':'log',
      time,await pack(env,k+'/log',row)));
    return;
  }
  const {k,kind}=claim;
  if(kind==='seen'){
    // The atomic first open already owns the reaction. Store only its receipt.
    const {reaction,seen_at}=status;
    await change(query(env,`INSERT INTO actions(k,scope,event,at,kind,log,result,seen)
      VALUES(?,?,?,?,'seen',?,?,?)`,k,claim.scope,args.event_id,time,await pack(env,k+'/log',row),
      await pack(env,k+'/result',{reaction,seen_at}),reaction==='applied'?Date.parse(seen_at):null));
    return;
  }
  const ok=await change(query(env,`UPDATE actions SET at=?,log=?,result=?,sent=?,outcome=?
    WHERE k=? AND result IS NULL`,time,await pack(env,k+'/log',row),await pack(env,k+'/result',status),
    status.sent?time:null,status.sent===false?'rejected':
      status.sent && row.method==='sendMessage' && args.text==='OK' && args.event_id &&
      args.reply_parameters?.message_id===claim.route.message?'test_ok':null,k));
  if(!ok)throw Error('lost_claim');
}
