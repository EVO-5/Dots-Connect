import {summary} from './fixture.mjs';
import {
  test,
  assert,
  env,
  seed,
  work,
  bot,
  owner,
  auth,
  DB, db, reset,
  save,
  state,
  group,
  now,
  advance,
  callback,
  events,
  messages,
  calls,
  incoming,
  call,
  send,
  options,
  list,
  post,
  diag,
  seen,
  worker,
  latest,
  derive,
  setMock,
} from './fixture.mjs';
import {
  messaging,
  remember,
  linkMigration,
  migratedTo,
} from '../plugins/dots-in-telegram/relay/dist/server/outbound.js';
import { admitPeer } from '../plugins/dots-in-telegram/relay/dist/server/peers.js';
import { writeRecord, loadRecord } from '../plugins/dots-in-telegram/relay/dist/server/store.js';
const network=globalThis.fetch;
let s;
test.beforeEach(async () => {
  reset();

  callback(204);
  globalThis.fetch = network;
  s = await save(env, {}, { ...seed, work: { ...work, started: now - 1000, expires: now + 7200000 } });
});
const fail = async () => {
  throw Error('unavailable');
};
const route = (name, args, api = fail) => messaging(env, owner, name, args, api, s);
const ok = (result) => Response.json({ ok: true, result });
const change = async (patch) => (s = await save(env, s, patch));
test('group visibility distinguishes limited, missing, admin and unknown permissions', async () => {
  const check = (chat = String(group)) =>
    route('bridge_group_visibility', { chat }, async (env, method) => rows[method]);
  const rows = {
    getMe: { id: bot, is_bot: true },
    getChat: { id: group, type: 'group' },
    getChatMember: { user: { id: bot, is_bot: true }, status: 'member' },
  };
  assert.equal((await check('wrong')).error, 'invalid_arguments');
  assert.equal((await check('-9999999999999999')).error, 'invalid_arguments');
  assert.equal((await check('@example')).group_access, 'unknown');
  rows.getMe.can_read_all_group_messages = false;
  assert.equal((await check()).group_access, 'limited');
  rows.getMe.can_read_all_group_messages = true;
  assert.equal((await check()).group_access, 'prerequisite_met');
  for (const [status, expected] of [
    ['administrator', 'prerequisite_met'],
    ['left', 'not_member'],
    ['restricted', 'unknown'],
    ['other', 'unknown'],
  ]) {
    rows.getChatMember.status = status;
    assert.equal((await check()).group_access, expected);
  }
  rows.getChatMember = {};
  assert.equal((await check()).membership, 'unknown');
  delete rows.getChatMember;
  assert.equal((await check()).membership, 'unknown');
  rows.getChat.id--;
  assert.equal((await check()).error, 'invalid_group');
  rows.getMe.id++;
  assert.equal((await check()).error, 'inactive_connection');
  assert.equal((await route('bad', {})).error, 'unavailable');
});
test('saved destinations, pagination, missing permissions and stale objects', async () => {
  await remember(env,s,group);
  assert.equal((await list()).destinations.length, 1);
  for (let i = 1; i <= 8; i++) await remember(env, s, group - i);
  const page = await list();
  assert(page.next_cursor);
  assert.equal((await list({ cursor: page.next_cursor })).destinations.length, 1);
  assert.equal((await list({ cursor: '' })).error, 'invalid_arguments');
  assert.equal((await list({ chat: '-9999999999999999' })).error, 'invalid_arguments');
  assert.equal(
    (await route('listDestinations', { chat: '@missing' }, async () => null)).error,
    'unauthorized_destination'
  );
  assert.equal((await route('listDestinations', { chat: '@missing' }, fail)).error, 'verification_failed');
  assert((await route('listDestinations', {}, fail)).incomplete);
  const denied = async () => {
    throw Object.assign(Error(), { code: 400 });
  };
  assert(!(await route('listDestinations', {}, denied)).incomplete);
  assert.equal((await route('listDestinations', { chat: '@gone' }, denied)).error, 'unauthorized_destination');
  assert.equal((await list({cursor:'other'})).error,'invalid_arguments');
});
test('concurrent destination writes, conflicting aliases, migration conflicts', async () => {
  assert.equal(await linkMigration(env, s, group, group), false);
  const d = await Promise.all([remember(env, s, group), remember(env, s, group)]);
  assert.equal(d[0].id, d[1].id);
  const k = db.prepare("SELECT k FROM directory WHERE k LIKE 'targets/%'").get().k;
  const record = await loadRecord(env, k);
  await writeRecord(env, k, { ...record, chat: 1, migratedTo: group });
  assert.equal(await linkMigration(env, s, group, -800), false);
  await assert.rejects(migratedTo(env, s, group), /migration_conflict/);
  await remember(env, s, -700);
  await remember(env, s, -701);
  DB.fault=q=>{if(/^(UPDATE|INSERT INTO) directory/.test(q))return {success:true,meta:{changes:0}}};
  assert.equal(await linkMigration(env, s, -700, -701), false);
  await assert.rejects(remember(env, s, -702), /storage/);
});
test('a separately approved standalone post has no reply target and claims no event', async () => {
  const {id: destination_id} = await remember(env, s, group);
  const result = await call('sendMessage',{destination_id,text:'Synthetic bulletin',idempotency_key:'post:round1'});
  assert.equal(result.sent,true);
  const sent = messages.at(-1);
  assert.equal(sent.chat_id,group);
  assert(!('reply_parameters' in sent));
  assert.equal(db.prepare("SELECT event FROM actions WHERE kind='send'").get().event,null);
});

test('a peer reply requires its trusted event before any Telegram write, even for the owner', async () => {
  const {id: destination_id} = await remember(env,s,group);
  await incoming(424,{message_id:54,from:{id:17,is_bot:true},is_topic_message:false});
  const base = {destination_id,idempotency_key:'manual:round2',reply_parameters:{message_id:54}};
  const before = calls.length;
  for(const [tool,content] of [
    ['sendMessage',{text:'Draft'}],
    ['sendRichMessage',{heading:'Draft',paragraph:'Example'}],
    ['sendMedia',{kind:'document',filename:'sample.txt',base64:btoa('sample')}]
  ]) {
    assert.deepEqual(await call(tool,{...base,...content}),{sent:false,error:'event_route_required'});
  }
  assert.equal(calls.length,before);
  assert.equal(db.prepare("SELECT count(*) n FROM actions WHERE kind='send'").get().n,0);
  assert.equal((await diag()).entries[0].queue_state,'waiting');
});

test('a verified peer event permits one exact final reply, never a fallback post', async () => {
  await incoming(425,{message_id:55,from:{id:17,is_bot:true},is_topic_message:false});
  const event_id = events.at(-1).eventId;
  const {revision,message} = await call('openMessage',{event_id,react:false});
  const reply = {event_id,revision,text:'Answer',idempotency_key:'tg:'+event_id+':1',
    reply_parameters:{message_id:message.message_id}};
  const before = messages.length;
  assert.equal((await call('sendMessage',{...reply,revision:revision+1})).error,'stale_revision');
  assert.equal((await call('sendMessage',{...reply,reply_parameters:{message_id:56}})).error,'reply_target_mismatch');
  assert.equal(messages.length,before);
  assert.equal((await call('sendMessage',reply)).sent,true);
  assert.equal((await call('sendMessage',reply)).duplicate,true);
  assert.equal(messages.length,before+1);
  assert.deepEqual(messages.at(-1).reply_parameters,{message_id:55,allow_sending_without_reply:false});
  const [row] = (await diag()).entries;
  assert.equal(row.queue_state,'completed');
  assert.equal(row.processing_status,'completed');
  assert(row.telegram_sent_at);
  assert.equal(row.work_started_at,null);
});

test('standalone destination cannot bypass ongoing peer exchanges', async () => {
  const d = await remember(env, s, group);
  const a = { destination_id: d.id, text: 'hi', idempotency_key: 'post' };
  await incoming(421, { message_id: 47, from: { id: 11, is_bot: true }, is_topic_message: false });
  assert.equal((await send({ ...a, reply_parameters: { message_id: 47 } })).error, 'event_route_required');
  await incoming(422, { message_id: 48, from: { id: 11, is_bot: true }, is_topic_message: false });
  assert.equal((await send(a)).error, 'peer_exchange_active');
  assert.equal(
    (await send({ ...a, idempotency_key: 'tg:' + 'a'.repeat(64) + ':a' })).error,
    'event_route_required'
  );
  advance(61000);
  assert((await send(a)).sent);
  assert.equal(
    (await send({ event_id: 'bad', text: 'hi', idempotency_key: 'post' })).error,
    'invalid_arguments'
  );
});
test('peer rate limit, budget conflicts and storage races', async () => {
  for (let i = 0; i < 20; i++) assert.equal(await admitPeer(env, s, 'p' + i, 'e' + i, 'in', now), null);
  assert.equal(await admitPeer(env, s, 'p21', 'e21', 'in', now), 'peer_global_limit');
  await save(env,s,{});
  await assert.rejects(save(env,s,{}),/changed/);
});
test('ingress retries honor bounds and never grant failed events a route', async () => {
  setMock({ code: 429 });
  for (let i = 0; i < 4; i++) {
    assert.equal(await incoming(660), i === 3 ? 200 : 503);
    advance(10000);
  }
  assert.match((await latest()).reason, /exhausted/);
  globalThis.fetch = async (url) => new Response(null, { status: 429, headers: { 'Retry-After': '90000' } });
  assert.equal(await incoming(661), 200);
  assert.equal((await latest()).reason, 'retry_window_exceeded');
  globalThis.fetch = network;
  callback(503);
  assert.equal(await incoming(662), 503);
  assert.equal((await seen(events.at(-1).eventId)).error, 'event_unavailable');
});
test('storage outages fail before dispatch, while diagnostics remain optional', async () => {
  const count = events.length;
  DB.fault = fail;
  assert.equal(await incoming(750), 503);
  assert.equal((await diag()).error, 'diagnostics_unavailable');
  assert.equal((await seen('c'.repeat(64))).error, 'inbox_unavailable');
  assert.equal((await call('getEvent', { event_id: 'a'.repeat(64) })).error, 'retrieval_unavailable');
  DB.fault=q=>{if(q.startsWith('INSERT INTO directory'))throw Error('offline')};
  assert.equal(await incoming(751),503);
  DB.fault=q=>{if(q.startsWith('UPDATE events SET route'))return {success:true,meta:{changes:0}}};
  assert.equal(await incoming(752),503);
  assert.equal(events.length,count);
  DB.fault=null;
  assert.equal(await incoming(753),204);
  assert(Array.isArray((await diag()).entries));
});
test('invalid events, pre-subscription timestamps and fallback callback times', async () => {
  const count = events.length;
  for (const patch of [{ message_id: 0 }, { message_thread_id: 0 }, { date: Math.floor(now / 1000) - 120 }])
    assert.equal(await incoming(870, patch), 204);
  assert.equal(events.length, count);
  for (const [i, extra] of [
    { from: undefined },
    { via_bot: { id: 5 } },
    { sender_business_bot: { id: 6 } },
    { forum_topic_created: { name: 'a' } },
    { forum_topic_edited: { name: 'b' } },
    { forum_topic_edited: { name: 'b' } },
    { left_chat_member: { id: bot } },
    { paid_media: { star_count: 1 } },
  ].entries())
    assert.equal(await incoming(9000 + i, extra), 204);
  assert.equal((await summary(events[count])).reply_block_reason, 'unidentified_sender');
  assert.equal((await summary(events.at(-1))).reply_block_reason, 'protected_content');
  assert.equal(
    await post({ update_id: 9180, callback_query: { message: { chat: { type: 'group', id: group } } } }),
    204
  );
  assert.equal(events.at(-1).timestamp, new Date(now).toISOString());
});
test('revocation disables live routes and invalid attempts do not create new grants', async () => {
  await incoming(9100);
  const eventId=events.at(-1).eventId;
  await post({
    update_id: 9101,
    my_chat_member: { chat: { type: 'group', id: group }, new_chat_member: { status: 'kicked' } },
  });
  const x = await state(env);
  assert.equal((await seen(eventId)).error, 'event_unavailable');
  advance(100);
  await save(env, x, { work: { ...work, expires: now - 1 } });
  assert.equal(await incoming(9102), 200);
  assert((await diag()).entries.some((row) => row.reason === 'subscription_expired'));
  assert.equal(await incoming(9102), 204);
  assert((await diag()).entries.some(row=>row.duplicate && row.previous_reason==='subscription_expired'));
});
test('subscription validation rejects malformed triggers, conflicting tasks and incorrect challenges', async () => {
  const { subscribe } = await import('../plugins/dots-in-telegram/relay/dist/server/events.js');
  const p = {
    name: 'telegram.message.received',
    arguments: { channel: 'inbox' },
    delivery: { mode: 'webhook', url: work.url, secret: work.secret },
  };
  await assert.rejects(subscribe(env, s, {}), /invalid_trigger/);
  await assert.rejects(subscribe(env, s, p), /different_task/);
  await change({ work: null });
  await assert.rejects(
    subscribe(env, s, { ...p, delivery: { ...p.delivery, url: 'https://invalid.example/' } }),
    /invalid_callback/
  );
  for (const secret of ['bad', 'whsec_' + 'Y'.repeat(88)])
    await assert.rejects(subscribe(env, s, { ...p, delivery: { ...p.delivery, secret } }), /invalid_secret/);
  globalThis.fetch = async () => Response.json({ challenge: 'other' });
  await assert.rejects(subscribe(env, s, p), /challenge_failed/);
  globalThis.fetch = async (url, req) => Response.json({ challenge: JSON.parse(req.body).challenge });
  await subscribe(env, s, { ...p, ttlMs: 1 });
  s = await state(env);
  assert.equal(s.work.expires, now + 1000);
  const next = { ...p, delivery: { ...p.delivery, secret: 'whsec_' + btoa(crypto.randomUUID()) } };
  await subscribe(env, s, next);
  await subscribe(env, await state(env), next);
  assert.equal((await state(env)).work.previous, p.delivery.secret);
});
test('attachment bounds, truncated offsets and filtered downloads', async () => {
  await incoming(7801, { document: { file_id: 'testfile', thumbnail: { file_id: 'tn' } } });
  const event_id = events.at(-1).eventId;
  const file = () => call('getAttachment', { event_id, attachment_index: 0 });
  assert.equal(
    (await call('getAttachment', { event_id, attachment_index: 2 })).error,
    'attachment_unavailable'
  );
  const raw=(await call('getEvent',{event_id})).payload_json;
  assert.equal(JSON.parse(raw).update_id,7801);
  assert(!raw.includes('testfile'));
  globalThis.fetch = async () => ok({ file_id: 'other' });
  assert.equal((await file()).error, 'file_unavailable');
  globalThis.fetch = async (url, req) => (url.includes('/file/bot') ? fail() : network(url, req));
  assert.equal((await file()).error, 'file_unavailable');
  globalThis.fetch = network;
  setMock({ fileBytes: 'x' });
  assert.equal((await file()).error, 'file_unavailable');
  await incoming(7802, { long: 'x'.repeat(30000) });
  assert.equal(
    (await call('getEvent', { event_id: events.at(-1).eventId, offset: 50000 })).error,
    'invalid_arguments'
  );
});
test('reaction no-op, expired source and inactive route', async () => {
  await incoming(885);
  globalThis.fetch = async () => ok(false);
  assert.equal((await seen(events.at(-1).eventId)).reaction, 'unconfirmed');
  globalThis.fetch = network;
  await change({ work: { ...s.work, started: now - 86400000, expires: now + 500000 } });
  await incoming(886, { date: Math.floor(now / 1000) - 86400 });
  advance(2500);
  assert.equal((await seen(events.at(-1).eventId)).reaction, 'stale');
  assert.equal((await messaging(env, 'other', 'listDestinations', {}, fail, s)).error, 'inactive_connection');
});
test('retries use one routed ID and one reaction claim', async () => {
  callback(503);
  await incoming(28);
  const id=events.at(-1).eventId;
  assert.match(id,/^[0-9a-f]{64}$/);
  advance(3000);
  callback(204);
  assert.equal(await incoming(28),204);
  assert.equal(events.at(-1).eventId,id);
  assert.equal((await seen(id)).reaction,'applied');
  assert((await seen(id)).duplicate);
  await change({ work: null });
  assert.equal(
    await post({
      update_id: 29,
      my_chat_member: { chat: { type: 'group', id: group }, new_chat_member: { status: 'left' } },
    }),
    200
  );
});
test('failed migration alias write during a Telegram rejection is terminal', async () => {
  assert(await linkMigration(env, s, -209, -210));
  assert.equal(await linkMigration(env, s, -208, -209), false);
  await incoming(11000, { is_topic_message: false, message_thread_id: undefined });
  const id = events.at(-1).eventId;
  const reject = () =>
    Response.json({ ok: false, error_code: 400, parameters: { migrate_to_chat_id: -123456 } }, { status: 400 });
  globalThis.fetch = async () => reject();
  DB.fault=q=>{if(q.startsWith('INSERT INTO directory'))throw Error('offline')};
  assert.equal((await seen(id)).reaction, 'rejected');
  assert.equal((await send(options(id))).error, 'telegram_rejected');
});
test('a lost claim and unreadable result never authorize another reaction', async () => {
  await incoming(620);
  const id = events.at(-1).eventId;
  DB.fault=q=>{if(q.startsWith('UPDATE events SET work_state'))throw Error('offline')};
  assert.equal((await seen(id)).error,'inbox_unavailable');
  DB.fault=null;
  assert.equal((await seen(id)).reaction,'applied');
  assert.equal((await seen(id)).duplicate,true);
});
test('peer guard only counts peers in the destination group', async () => {
  const d = await remember(env, s, group);
  await incoming(620, { from: { id: 8, is_bot: true }, chat: { type: 'group', id: -1200 } });
  assert((await send({ destination_id: d.id, text: 'ok', idempotency_key: 'separate' })).sent);
});

test('SQL directory resolves two topics with one lookup and omits a migrated alias regardless of key order', async () => {
  await remember(env, s, group, 11, 'First');
  await remember(env, s, group, 12, 'Second');
  await remember(env, s, group, 12, 'Second');
  await remember(env, s, group, 12, 'Renamed');
  assert(await linkMigration(env, s, -801, -802));
  const lookups = [];
  const result = await route('listDestinations', {}, async (_env, method, { chat_id }) => {
    assert.equal(method, 'getChat');
    lookups.push(chat_id);
    return { id: chat_id, type: 'supergroup', title: 'Group', is_forum: true };
  });
  assert.deepEqual(lookups.sort(), [group, -802].sort());
  assert.deepEqual(result.destinations.map(d => d.topic ?? 'main').sort(), ['First', 'Renamed', 'main']);
  assert(!result.next_cursor);
});

test('a standalone post through the old group also checks peers only visible on the new ID', async () => {
  const original = await remember(env, s, group);
  const next = -1000000088888;
  assert(await linkMigration(env, s, group, next));
  for (const id of [861, 862]) {
    assert.equal(await incoming(id, {
      chat: { type: 'supergroup', id: next },
      from: { id: 77, is_bot: true },
      is_topic_message: false,
      message_thread_id: undefined,
      message_id: id,
    }), 204);
  }
  const result = await send({ destination_id: original.id, text: 'post', idempotency_key: 'via-alias' });
  assert.equal(result.error, 'peer_exchange_active');
});

test('a lost destination update reloads the winning revision even without concurrent scheduling',async()=>{
  const existing=await remember(env,s,group,12,'Owner');
  let conflicts=0;
  DB.fault=sql=>{
    if(sql.startsWith('UPDATE directory SET revision')){
      ++conflicts;
      return {success:true,meta:{changes:0}};
    }
  };
  try {
    const winner=await remember(env,s,group,12,'Other');
    assert.equal(winner.revisionId,existing.revisionId);
    assert.equal(winner.topic,'Owner');
    assert.equal(conflicts,1);
  } finally { DB.fault=null; }
});
