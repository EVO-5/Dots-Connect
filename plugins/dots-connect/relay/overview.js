// Private overview. Local inbox decisions never invoke Telegram or Work.
import {chatOf,scopeOf,query,hour,inboxLimit,inboxBytes,untilClosed,retentionGroups} from './sql.js';
import { actions } from './activity.js';
import { deliveryIndex, diagnostics } from './delivery.js';

const flagNames = [
  'can_join_groups','can_read_all_group_messages','supports_guest_queries',
  'supports_inline_queries','needs_inline_query_location','can_connect_to_business',
  'has_main_web_app','has_topics_enabled','allows_users_to_create_topics',
  'has_topic_sidebar','can_manage_bots','supports_join_request_queries'
];
const number = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
const flag = x => typeof x === 'boolean' ? x : null;
const strings = (a,pattern) => Array.isArray(a) ? a.filter(x=>typeof x==='string' && pattern.test(x)) : null;

export function describeTelegram(me,hook) {
  // Use a positive list. In particular never echo the URL, IP or arbitrary provider errors.
  const flags=Object.fromEntries(flagNames.map(k=>[k,flag(me[k])]));
  return {
    ...flags,
    active_usernames:strings(me.active_usernames,/^[a-zA-Z0-9_]{1,32}$/),
    webhook:{
      pending_update_count:number(hook.pending_update_count),
      max_connections:number(hook.max_connections),
      has_custom_certificate:flag(hook.has_custom_certificate),
      allowed_updates:strings(hook.allowed_updates,/^[a-z_]{1,64}$/),
      last_error_date:number(hook.last_error_date),
      last_synchronization_error_date:number(hook.last_synchronization_error_date)
    }
  };
}

// An attempt is not a message or a Work run. A retry may recover from an earlier error.
export function summarize(entries) {
  const count=outcome=>entries.filter(e=>e.outcome===outcome).length;
  return {
    retained:entries.length,latest:entries[0]?.received_at??null,
    accepted:count('accepted'),errors:count('error'),duplicates:entries.reduce((total,e)=>total+(e.duplicate_count??0),0),skipped:count('skipped')
  };
}

// Only an opened, fresh private test on this subscription and its own
// successful outbox receipt count. Callback acceptance alone proves neither.
const testState=`SELECT CASE WHEN e.revision=0 THEN 'received'
    WHEN e.work_state='completed' AND EXISTS(SELECT 1 FROM actions a
      WHERE a.scope=e.scope AND a.event=e.id AND a.kind='send'
      AND a.sent>=e.received AND a.result IS NOT NULL AND a.outcome='test_ok') THEN 'reply_accepted'
    WHEN e.work_state='completed' THEN 'reply_mismatch' ELSE 'opened' END
    FROM events e WHERE e.scope=?1 AND e.chat=?2 AND e.msg='owner-test'
      AND e.received>=?3 AND e.status IN ('accepted','expired')
    ORDER BY e.seq DESC LIMIT 1`;
const testArgs=async(env,s,now)=>[await scopeOf(env,s),await chatOf(env,s,s.telegramOwner),
  Math.max(s.work.started,now-hour)];
export async function privateTest(env,s){
  return (await query(env,`SELECT (${testState}) AS test`,...await testArgs(env,s,Date.now())).first()).test??'waiting';
}

// Match only unclaimed, unsent items. Sign exact membership (including revisions),
// never expose identifiers in the form. Recheck inside the same SQL write.
const ready="status='accepted' AND expires>?4 AND payload IS NOT NULL";
const eligible=`scope=?1 AND ${ready} AND work_state IN ('waiting','deferred','marked')
  AND NOT EXISTS (SELECT 1 FROM actions a WHERE a.scope=?1 AND a.event=events.id AND a.kind='send')`;
const members=`SELECT group_concat(seq||':'||revision||':'||work_state) FROM
  (SELECT seq,revision,work_state FROM events WHERE ${eligible} ORDER BY seq)`;
export async function inboxSnapshot(env,s){
  const now=Date.now();
  const row=await query(env,`SELECT (${testState}) AS test, (${members}) AS fingerprint,
    count(*) FILTER (WHERE ${ready} AND work_state='waiting') AS unopened,
    count(*) FILTER (WHERE ${ready} AND work_state='deferred') AS deferred,
    count(*) FILTER (WHERE ${ready} AND work_state IN ('processing','reacting')) AS claimed,
    count(*) FILTER (WHERE work_state='sending') AS sending,
    count(*) FILTER (WHERE work_state IN ('completed','dismissed')) AS handled,
    count(*) FILTER (WHERE work_state='marked') AS marked,
    count(*) FILTER (WHERE work_state='cleared') AS cleared,
    count(*) FILTER (WHERE work_state='unknown') AS uncertain,
    count(*) FILTER (WHERE work_state='failed') AS failed,
    count(*) FILTER (WHERE work_state='declined') AS declined,
    count(*) FILTER (WHERE status IN ('accepted','expired') AND expires<=?4
      AND work_state IN ('waiting','deferred','processing','reacting')) AS expired,
    count(*) FILTER (WHERE status IN ('accepted','expired') AND expires<=?4
      AND work_state='waiting' AND revision=0) AS expired_unopened,
    count(*) FILTER (WHERE EXISTS(SELECT 1 FROM actions a WHERE a.scope=?1 AND a.event=events.id
      AND a.kind='seen' AND a.seen IS NOT NULL)) AS acknowledged,
    (SELECT items FROM inbox_usage WHERE id=1) AS used,
    (SELECT bytes FROM inbox_usage WHERE id=1) AS bytes,
    count(*) FILTER (WHERE ${ready} AND expires!=?5 AND work_state IN ('waiting','deferred','processing','reacting')) AS temporary,
    min(received) FILTER (WHERE ${ready} AND work_state IN ('waiting','deferred','processing','reacting','sending')) AS oldest
    FROM events WHERE scope=?1 AND (received>?4-${48*hour} OR payload IS NOT NULL)`,
    ...await testArgs(env,s,now),now,untilClosed).first();
  const items=row.fingerprint?row.fingerprint.split(','):[];
  return {...row,now,limit:inboxLimit,byteLimit:inboxBytes,restricted:retentionGroups(env)!==null,
    count:items.length,unmarked:items.filter(i=>!i.endsWith(':marked')).length};
}

export async function closeInbox(env,s,snapshot,action){
  const scope=await scopeOf(env,s);
  const mark=action==='mark';
  const set=mark?"work_state='marked'":"work_state='cleared',status='expired',payload=NULL,route=NULL,preview=NULL";
  const write=query(env,`UPDATE events SET ${set}
    WHERE ${eligible} AND (work_state!='marked' OR ?2=0) AND (${members})=?3
    AND EXISTS(SELECT 1 FROM directory WHERE k='connection' AND revision=?5)`,
    scope,Number(mark),snapshot.fingerprint,Date.now(),s.revisionId);
  const [result]=await env.DB.batch(mark?[write]:[write,
    query(env,`DELETE FROM buffer WHERE scope=?1 AND source='event' AND key IN
      (SELECT id FROM events WHERE scope=?1 AND work_state='cleared')`,scope)
  ]);
  if(result.meta.changes<(mark?snapshot.unmarked:snapshot.count))throw Error('changed');
}

export async function overview(env,s,v,telegram,expanded) {
  const secrets=[env.TELEGRAM_BOT_TOKEN,v.target,s.work?.secret,s.work?.previous,s.work?.url].filter(Boolean);
  const clean=value=>{
    if (typeof value!=='string') return null;
    if (secrets.some(x=>value.includes(x)) || /whsec_|\/telegram\/|\/setup_|bot?\d{5,}:|\d{5,}:[\w-]{25,}|bearer\s|https?:\/\/|(?:secret|password|token)\s*[:=]/i.test(value))
      return 'Hidden';
    return value.replace(/\p{Bidi_Control}/gu,'');
  };
  const calls=[
    ['name','getMyName',{},x=>clean(x.name)],
    ['description','getMyDescription',{},x=>clean(x.description)],
    ['shortDescription','getMyShortDescription',{},x=>clean(x.short_description)],
    ['commands','getMyCommands',{},x=>x.map(c=>[clean(c.command),clean(c.description)])],
    ['menu','getChatMenuButton',{},x=>[clean(x.type),clean(x.text)].filter(Boolean).join(' · ')],
    ...[false,true].map(for_channels=>[for_channels?'channels':'groups','getMyDefaultAdministratorRights',
      {for_channels},x=>Object.entries(x).filter(([k,b])=>/^(can_[a-z_]+|is_anonymous)$/.test(k) && typeof b==='boolean')])
  ];
  const [log,settings]=await Promise.all([
    deliveryIndex(env,s).catch(()=>null),
    Promise.all(calls.map(async ([key,method,args,format])=>{
      if (v.fault || (!expanded && key!=='shortDescription')) return [key,null];
      try { return [key,format(await telegram(env,method,args,AbortSignal.timeout(3000)))]; }
      catch { return [key,null]; }
    }))
  ]);
  return {log,profile:{...Object.fromEntries(settings),placeholder:clean(v.placeholder)},
    telegram:v.telegram,checkedAt:v.checkedAt};
}

// No Telegram lookups on the owner-only log page.
export async function recentActivity(env,s) {
  const ops=actions(env,s).catch(()=>null);
  const log=await diagnostics(env,s,{limit:64}).catch(()=>null);
  return {log,ops:await ops};
}
