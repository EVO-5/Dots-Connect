// A private command proves delivery. Only the signed-in Relay owner can bind the sender.
import { derive, equal, save, state } from './store.js';

const lifetime = 300000;
const current = (pair, fingerprint) => pair && pair.until > Date.now() && pair.fingerprint === fingerprint;
const command = async (env,pair) =>
  '/setup_' + (await derive(env,['owner-pair',pair.id,pair.fingerprint,pair.since])).slice(0,24);

// Prepare a single short-lived challenge in the successful webhook write.
export function challenge(fingerprint) {
  const since = Date.now();
  return {id:crypto.randomUUID(),since,until:since+lifetime,fingerprint};
}

export async function pairing(env,s,v,action) {
  let pair = s.pair;
  if (action === 'confirm') {
    if (!current(pair,v.fingerprint) || pair.conflict || !pair.candidate) throw Error('changed');
    return save(env,s,{telegramOwner:pair.candidate.id,pair:null});
  }
  if (action === 'discard' || !current(pair,v.fingerprint)) {
    pair = challenge(v.fingerprint);
    s = await save(env,s,{pair});
  }
  return s;
}

export async function proof(env,s) {
  const p = s.pair;
  if (p.conflict) return {conflict:true};
  return {command:await command(env,p),candidate:p.candidate,remaining:Math.max(0,p.until-Date.now())};
}

// Only reached after the webhook secret check. Never store message text or send replies.
export async function acceptPairing(env,u,inspect) {
  const m = u.message, from = m.from;
  if (m.chat?.type !== 'private' || !Number.isSafeInteger(u.update_id) || u.update_id < 0 ||
      !Number.isSafeInteger(m.message_id) || m.message_id <= 0 || !Number.isSafeInteger(m.date) ||
      from?.is_bot !== false || !Number.isSafeInteger(from.id) || from.id < 1 || from.id !== m.chat.id ||
      m.sender_chat || m.via_bot || m.forward_origin || m.forward_date || m.forward_from || m.external_reply ||
      m.reply_to_message || m.edit_date || m.is_automatic_forward || m.business_connection_id ||
      typeof m.text !== 'string' || !/^\/setup_[a-f0-9]{24}$/.test(m.text)) return 204;
  const s = await state(env), p = s.pair;
  if (!s.owner || !s.connected || s.telegramOwner || !p || p.conflict || p.until <= Date.now() ||
      m.date*1000 < p.since-1000 || m.date*1000 > Date.now()+5000 ||
      !equal(m.text,await command(env,p)) || p.candidate?.id === from.id) return 204;
  const v = await inspect(env,s.owner,s);
  if (v.mode !== 'ours' || !current(p,v.fingerprint)) return 204;
  const username = /^[A-Za-z0-9_]{1,32}$/.test(from.username ?? '') ? from.username : null;
  const patch = p.candidate ? {candidate:null,conflict:true} : {candidate:{id:from.id,username}};
  await save(env,s,{pair:{...p,...patch}});
  return 204;
}
