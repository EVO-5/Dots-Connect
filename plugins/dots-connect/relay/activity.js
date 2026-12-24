import {commitAction} from './actions.js';
export {actions} from './actions.js';
export async function recordAction(env,s,owner,name,args,result,start) {
  if (!s.connected || s.owner!==owner || !s.telegramOwner) return;
  const time=Date.now(),status=result?.structuredContent;
  const error=status?.error;
  const row={
    at:new Date(time).toISOString(),until:time+3600000,method:name,duration_ms:time-start,
    outcome:result?.isError || error || !status?'error':status.duplicate?'duplicate':'success',
    error:typeof error==='string' && /^[a-z_]{1,60}$/.test(error)?error:undefined,
    migrated:status?.migrated===true ? true : undefined,
    code:Number.isSafeInteger(status?.error_code)?status.error_code:undefined,
    event_ref:typeof args?.event_id==='string' && /^[a-f0-9]{64}$/.test(args.event_id)?args.event_id.slice(0,20):undefined,
    destination_ref:typeof args?.destination_id==='string' && /^dst_[a-f0-9]{32}$/.test(args.destination_id)?args.destination_id.slice(0,16):undefined,
    reply_to:Number.isSafeInteger(args?.reply_parameters?.message_id)?args.reply_parameters.message_id:undefined,
    message_id:Number.isSafeInteger(status?.message_id)?status.message_id:undefined,
    duplicate:!!status?.duplicate, sent:status?.sent,
    reaction:name==='openMessage' || name==='setReactionStatus'?status?.reaction:undefined,
    progress_state:name==='setReactionStatus' && status?.reaction?args.state:undefined,
    seen_at:name==='openMessage'?status?.seen_at:undefined,
    size_bytes:Number.isSafeInteger(status?.size)?status.size:undefined
  };
  // Only validated transitions can add an encrypted decision to an existing log.
  // Rejected input, idempotent replays and stale revisions never relabel an event.
  if(args?.reason_code && (env.claim?.kind==='send' || status?.state==='dismissed' || status?.state==='deferred')){
    row.decision_reason=args.reason_code;
    row.decision_revision=args.revision;
  }
  await commitAction(env,s,args,status,row);
}
