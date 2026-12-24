import {query,change} from './sql.js';
import {derive} from './store.js';

export const limits=Object.freeze({
  windowMs:60000,incomingPerPeer:10,incomingTotal:20,repliesPerPeer:1,repliesTotal:20,
  turns:3,quietMs:300000
});
export const peerKey=(env,s,id)=>derive(env,['peer',s.botId,id]);

// Limits apply across subscription refreshes. Use a single atomic statement
// for admission. Only rejected calls pay for an explanation.
const budget=`WITH latest AS (
  SELECT turns FROM peer_limits WHERE scope=?1 AND kind=?2 AND peer=?3 AND at>?5
    ORDER BY at DESC LIMIT 1
), decision AS (
  SELECT CASE WHEN EXISTS(SELECT 1 FROM peer_limits WHERE scope=?1 AND kind=?2 AND event=?4)
    THEN 'peer_duplicate'
  WHEN (SELECT count(*) FROM peer_limits WHERE scope=?1 AND kind=?2 AND peer=?3 AND at>?6)>=?7
    THEN 'peer_cooldown'
  WHEN (SELECT count(*) FROM peer_limits WHERE scope=?1 AND kind=?2 AND at>?6)>=?8
    THEN 'peer_global_limit'
  WHEN ?2='out' AND (SELECT turns FROM latest)>=?9 THEN 'peer_depth_limit'
  END AS reason
) `;
export async function admitPeer(env,s,peer,event,kind,now,retry=false){
  const inbound=kind==='in';
  const args=[await derive(env,['budget',s.owner,s.telegramOwner,s.botId]),kind,peer,event,
    now-limits.quietMs,now-limits.windowMs,inbound?limits.incomingPerPeer:limits.repliesPerPeer,
    inbound?limits.incomingTotal:limits.repliesTotal,limits.turns];
  if(await change(query(env,budget+`INSERT INTO peer_limits(scope,kind,peer,event,at,turns)
    SELECT ?1,?2,?3,?4,?10,coalesce((SELECT turns FROM latest),0)+1 FROM decision WHERE reason IS NULL`,
    ...args,now)))return null;
  const {reason}=await query(env,budget+'SELECT reason FROM decision',...args).first();
  return inbound && retry && reason==='peer_duplicate'?null:reason??'peer_budget_unavailable';
}
