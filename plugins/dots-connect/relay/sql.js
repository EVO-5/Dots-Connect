import {derive,seal,openRecord} from './store.js';

export const hour=3600000;
export const inboxLimit=2048,inboxBytes=16*1024*1024;
// Existing expiry indexes use NOT NULL integers. Never expose this
// reserved date as a deadline or use it as a processing lease.
export const untilClosed=253402300799999;
// Explicit Site policy only. A Work prompt is too late for admission.
// Missing config keeps the previous group window. An invalid list fails closed.
export function retentionGroups(env){
  const value=env.TELEGRAM_INBOX_GROUPS;
  if(value==null)return null;
  if(value==='none')return [];
  const ids=value.split(',').map(x=>x.trim());
  return ids.every(x=>/^-[1-9]\d*$/.test(x) && Number.isSafeInteger(Number(x)))?ids.map(Number):[];
}
export const allowedChat=(env,id)=>id>0 || (retentionGroups(env)?.includes(id)??true);
export const scopeOf=(env,s)=>derive(env,['sql',s.owner,s.telegramOwner,s.botId,s.work?.id,s.work?.started]);
export async function chatOf(env,s,chat){
  const prefix='targets/'+await derive(env,['outbound-v1',s.owner,s.telegramOwner,s.botId])+'/';
  return prefix+'dst_'+(await derive(env,[prefix,chat,null])).slice(0,32);
}
export const topicOf=(env,chat,thread)=>derive(env,['sql-topic',chat,thread]);
export const messageOf=(env,chat,id)=>id ? derive(env,['sql-message',chat,id]) : null;
export const pack=async(env,key,obj)=>JSON.stringify(await seal(env,key,obj));
export const unpack=(env,key,str)=>openRecord(env,key,JSON.parse(str));
export const query=(env,sql,...values)=>env.DB.prepare(sql).bind(...values);
export async function rows(stmt){
  const data=await stmt.all();
  if(!data.success)throw Error('storage');
  return data.results;
}
export async function change(stmt){
  const data=await stmt.run();
  if(!data.success)throw Error('storage');
  return data.meta.changes;
}

// Access is checked independently of physical cleanup. No scheduler.
// Purge large encrypted data in bounded chunks. Retain compact replay keys
// beyond Telegram's 24-hour update queue, and immutable outbox claims.
export async function sweep(env,now){
  await env.DB.batch([
    query(env,`DELETE FROM buffer WHERE expires<=?`,now),
    query(env,`UPDATE events SET payload=NULL,preview=NULL,route=NULL,detail=NULL,
      lease=NULL,retry=NULL,status=CASE WHEN status IN ('pending','retry') THEN 'retry_expired' ELSE status END
      WHERE seq IN (SELECT seq FROM events WHERE expires<=? AND (status IN ('pending','retry') OR (status IN ('error','skipped') AND detail IS NOT NULL)) LIMIT 128)`,now),
    query(env,`UPDATE events SET detail=NULL WHERE seq IN
      (SELECT seq FROM events WHERE received<=? AND detail IS NOT NULL LIMIT 128)`,now-hour),
    query(env,`DELETE FROM events WHERE seq IN
    (SELECT seq FROM events WHERE received<=? AND payload IS NULL LIMIT 128)`,now-48*hour),
    query(env,`UPDATE actions SET preview=NULL,log=NULL WHERE k IN
    (SELECT k FROM actions WHERE at<=? AND log IS NOT NULL LIMIT 384)`,now-hour),
    query(env,`DELETE FROM actions WHERE k IN
    (SELECT k FROM actions WHERE at<=? AND kind != 'send' LIMIT 384)`,now-48*hour),
    query(env,`DELETE FROM peer_limits WHERE rowid IN
    (SELECT rowid FROM peer_limits WHERE at<=? LIMIT 256)`,now-hour),
  ]);
}

// This optional owner view counts physical rows, including expired metadata.
// Keep table scans off the webhook and normal overview paths.
export async function storageUsage(env){
  const result=await env.DB.prepare(`SELECT
    (SELECT count(*) FROM events) AS events,
    (SELECT count(*) FROM actions) AS actions,
    (SELECT count(*) FROM buffer) AS buffer,
    (SELECT count(*) FROM directory) AS directory,
    (SELECT count(*) FROM peer_limits) AS peer_limits`).all();
  return {rows:result.results[0],bytes:result.meta?.size_after};
}
