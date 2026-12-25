import {
  test,
  assert,
  worker,
  env,
  auth,
  seed,
  bot,
  owner,
  work,
  DB, db, reset,
  save,
  state,
  rpc,
  call,
  events,
  target,
  incoming,
  direct,
  advance,
  now,
  config, options, send, messages,
} from './fixture.mjs';
import { groupUpdates } from '../plugins/dots-connect/relay/dist/server/schema.js';

const original = globalThis.fetch,
  token = env.TELEGRAM_BOT_TOKEN;
let hook, reachable, writes, apply, me, inspectHook;
const ok = (result) => Response.json({ ok: true, result });
test.beforeEach(() => {
  reset();
  env.TELEGRAM_BOT_TOKEN = token;
  delete env.SECRET_SETTINGS_URL;
  hook = '';
  reachable = true;
  writes = 0;
  apply = true;
  me = null;
  inspectHook = null;
  globalThis.fetch = async (url, req) => {
    if (url === env.SITE_ORIGIN+'/setup-probe' || url === target)
      return reachable ? worker.fetch(new Request(url, req), env) : new Response(null, { status: 403 });
    if (url.endsWith('/getMe') && me) return me();
    if (url.endsWith('/getWebhookInfo'))
      return inspectHook ? inspectHook() : ok({ url: hook, allowed_updates: groupUpdates });
    if (url.endsWith('/setWebhook')) {
      writes++;
      const body = JSON.parse(req.body);
      assert.equal(body.url, target);
      assert.equal(body.drop_pending_updates, false);
      if (apply) hook = body.url;
      else throw Error('unavailable');
    }
    return original(url, req);
  };
});
const get = (path = '/setup', headers = auth) =>
  worker.fetch(new Request(env.SITE_ORIGIN + path, { headers }), env);
const page = async (...a) => (await get(...a)).text();
const post = async (action, revision, headers = {}) =>
  worker.fetch(
    new Request(env.SITE_ORIGIN + '/setup', {
      method: 'POST',
      headers: {
        ...auth,
        origin: env.SITE_ORIGIN,
        'content-type': 'application/x-www-form-urlencoded',
        ...headers,
      },
      body: new URLSearchParams({ action, ...(revision ? { revision } : {}) }),
    }),
    env
  );
const form = async (...a) => (await post(...a)).text();
const stamp = (html) => html.match(/name="revision" value="([^"]+)"/)?.[1];
const card = () => rpc('tools/call', { name: 'bridge_owner_card', arguments: { view: 'onboarding' } });
const act = (action, revision) =>
  rpc('tools/call', { name: 'bridge_owner_step', arguments: { action, revision } });
const old = 'https://prior.example.test/private';
for (const [action, url] of [
  ['connect', ''],
  ['replace', old],
  ['keep', target],
]) {
  test('owner Site reviews the bot and webhook separately without a widget · ' + action, async () => {
    hook=url;
    const initial=await page();
    assert.match(initial,/value="verify"/);
    assert.match(initial,/@ExampleDuckBot/);
    assert.doesNotMatch(initial,/value="(connect|keep|replace)"/);
    const verify=await post('verify',stamp(initial));
    assert.equal(verify.status,303);
    assert.equal(verify.headers.get('location'),env.SITE_ORIGIN+'/setup');
    const review=await page();
    assert.match(review,new RegExp('value="'+action+'"'));
    assert.match(review,/value="cancel"/);
    assert(!review.includes('/private'));
    assert(!review.includes(token));
    if (action==='replace') assert.match(review,/prior\.example\.test[\s\S]*previous destination will stop/);
    assert.match(await form('verify',stamp(initial)),/connection changed/);
    assert.match(await form('cancel',stamp(review)),/Cancelled/);
    assert.match(await form(action,stamp(review)),/connection changed/);
    assert.equal(hook,url);
    assert.equal(writes,0);
    assert.equal((await post('verify',stamp(await page()))).status,303);
    const again=stamp(await page());
    assert.equal((await post(action,again)).status,303);
    assert.match(await page(),/\/setup_[a-f0-9]{24}/);
    assert.match(await form(action,again),/connection changed/);
    assert.match(await form('check'),/\/setup_[a-f0-9]{24}/);
    assert.match(await page(),/\/setup_[a-f0-9]{24}/);
    assert.equal(writes,action==='keep'?0:1);
    assert.equal((await state(env)).connected,true);
    assert.equal(hook,target);
  });
  test('MCP card independently verifies ' + action + ' and preserves pairing until approved', async () => {
    hook = url;
    const start = await card();
    assert.equal(start.structuredContent.step, 'verify');
    assert.equal(start.structuredContent.siteApproval,true);
    const review = await act('verify', start._meta.revision);
    assert.equal(review.structuredContent.step, action);
    assert.equal(review.structuredContent.siteApproval,true);
    assert.equal((await act('cancel', review._meta.revision)).structuredContent.step, 'cancelled');
    const again = await act('verify', (await card())._meta.revision);
    assert((await act('bad', again._meta.revision)).isError);
    assert.equal(writes, 0);
    const result = await act(action, again._meta.revision);
    assert.equal(result.structuredContent.step, 'pair');
    assert.equal(result.structuredContent.siteApproval,undefined);
    assert.match(await page(), /\/setup_[a-f0-9]{24}/);
    assert.equal(writes, action === 'keep' ? 0 : 1);
  });
}
test('Site and widget approvals cannot be exchanged, replayed or posted cross-origin',async()=>{
  const initial=stamp(await page());
  const widget=await card();
  assert.match(await form('verify',widget._meta.revision),/connection changed/);
  assert((await act('verify',initial)).isError);
  assert.equal((await post('verify',initial,{origin:'https://other.example'})).status,404);
  assert.equal((await post('verify',initial,{'oai-authenticated-user-email':'other@example.test'})).status,404);
  const review=await act('verify',widget._meta.revision);
  const proof=stamp(await page());
  assert.match(await form('connect',review._meta.revision),/connection changed/);
  assert((await act('connect',proof)).isError);
  assert.match(await form('replace',proof),/connection changed/);
  assert.match(await form('cancel',proof),/Cancelled/);
  assert((await act('connect',review._meta.revision)).isError);
  assert.equal(writes,0);
});
test('owner Site rejects changed intent, destination, lost access and expired review',async()=>{
  const initial=stamp(await page());
  const intend=intended_username=>rpc('tools/call',{name:'bridge_owner_card',arguments:{view:'onboarding',intended_username}});
  await intend('DifferentBot');
  assert.equal((await card()).structuredContent.siteApproval,undefined);
  assert.doesNotMatch(await page(),/value="verify"/);
  assert.match(await form('verify',initial),/identity mismatch/);
  await intend('exampleduckbot');
  assert.equal((await post('verify',stamp(await page()))).status,303);
  const proof=stamp(await page());
  reachable=false;
  assert.match(await page(),/Allow Telegram delivery/);
  assert.match(await form('connect',proof),/could not confirm external delivery/);
  reachable=true;
  hook=old;
  assert.match(await form('connect',proof),/connection changed/);
  assert.equal((await post('verify',stamp(await page()))).status,303);
  const replace=stamp(await page());
  advance(300001);
  assert.match(await form('replace',replace),/connection changed/);
  assert.equal(writes,0);
  assert.equal(hook,old);
});
test('access probe, lost access, failed readback and webhook drift', async () => {
  reachable = false;
  await act('verify',(await card())._meta.revision);
  assert.match(await page(), /Allow Telegram delivery/);
  reachable = true;
  const rev = (await card())._meta.revision,
    cardRev = (await card())._meta.revision;
  reachable = false;
  assert.match(await page(), /Allow Telegram delivery/);
  assert.equal((await act('connect', cardRev)).structuredContent.step, 'access');
  assert.equal(writes, 0);
  reachable = true;
  apply = false;
  assert.match((await act('connect', rev)).structuredContent.message, /unconfirmed/);
  assert.equal(writes, 1);
  assert.equal((await state(env)).connected, false);
  const next = await act('verify',(await card())._meta.revision);
  let count = 0;
  inspectHook = () => ok({ url: count++ ? old : '', allowed_updates: groupUpdates });
  assert.match((await act('connect', next._meta.revision)).structuredContent.message, /connection changed/);
  assert.equal(writes, 1);
});
test('unpaired connections cannot open diagnostics', async () => {
  assert.equal((await get('/activity')).status, 404);
});
test('missing token, private settings link, language preference and unavailable storage', async () => {
  delete env.TELEGRAM_BOT_TOKEN;
  env.SECRET_SETTINGS_URL = 'https://chatgpt.com/example';
  assert.match(await page(), /Connect this Relay/);
  assert.doesNotMatch(await page(), /TELEGRAM_BOT_TOKEN/);
  assert.equal((await card()).structuredContent.step,'token');
  assert.match(await page(), /Open Site settings/);
  assert.match(await page('/', { ...auth, 'accept-language': 'fr;q=0.2,uk-UA;q=1' }), /lang="uk"/);
  assert.match((await get('/setup?lang=de')).headers.get('set-cookie'), /lang=de/);
  assert.match(await page('/', { ...auth, cookie: '__Host-relay-lang=pl' }), /lang="pl"/);
  assert.equal((await get('/setup?lang=x')).status, 404);
  env.SECRET_SETTINGS_URL = 'https://else.example/';
  assert(!(await page()).includes('else.example'));
  assert.equal((await card()).structuredContent.step, 'token');
  assert.equal((await call('bridge_open_relay', {})).displayName, '');
  const recheck = await form('check');
  assert.match(recheck, /Apply saved settings/);
  assert.doesNotMatch(recheck, /Add your bot token|Open BotFather/);
  const read = DB.fault;
  DB.fault = async () => {
    throw Error('busy');
  };
  try {
    assert.equal((await card()).structuredContent.step, 'blocked');
  } finally {
    DB.fault = read;
  }
  assert.equal(writes, 0);
});
test('read-only failures preserve the existing connection and status', async () => {
  hook = target;
  assert.equal((await call('bridge_open_relay', {})).displayName, 'Duck');
  me = () => new Response('', { status: 401 });
  assert.match(await page(), /rejected/);
  assert.match(await form('check'), /rejected/);
  assert.equal((await card()).structuredContent.rejected, true);
  assert.equal((await call('bridge_open_relay', {})).displayName, '');
  await save(env, {}, { ...seed, work });
  assert.match(await page(), /Blocked/);
  for (const f of [
    () => new Response(null, { status: 302 }),
    () => new Response('bad'),
    () => ok(null),
    () => ok({ id: bot, is_bot: true, username: 'DuckBot', first_name: '' }),
    () => Response.json({ ok: false }),
  ]) {
    me = f;
    const html = await page();
    assert.match(html, /Check connection|Blocked/);
    assert(!html.includes('Enable expanded events'));
  }
  me = null;
  for (const v of [{ url: 10 }, { url: target }]) {
    inspectHook = () => ok(v);
    assert.match(await page(), /Check connection|Overview/);
  }
  assert.equal((await get('/', { ...auth, 'oai-authenticated-user-id': 'other' })).status, 404);
  assert.equal(writes, 0);
});
test('limited owner resources and malformed requests stay isolated', async () => {
  assert.equal((await get('/dots.png')).headers.get('content-type'), 'image/png');
  assert.equal((await get('/other')).status, 404);
  assert.equal((await post('cancel', null, { 'sec-fetch-site': 'cross-site' })).status, 404);
  assert.equal((await post('cancel', null, { 'content-length': '600' })).status, 404);
  assert.equal((await post('cancel', null, { 'content-type': 'other' })).status, 404);
  assert.equal((await rpc('resources/templates/list')).resourceTemplates.length, 0);
  const { resources } = await rpc('resources/list');
  const { tools } = await rpc('tools/list');
  const tool = name => tools.find(t=>t.name===name);
  assert.notEqual(tool('bridge_owner_card')._meta.ui.resourceUri,tool('bridge_open_relay')._meta.ui.resourceUri);
  assert.deepEqual(tool('bridge_owner_step')._meta,{ui:{visibility:['app']}});
  for(const name of ['bridge_open_relay','bridge_owner_card']){
    const meta=tool(name)._meta;
    assert.equal(meta['openai/outputTemplate'],meta.ui.resourceUri);
    assert(resources.some(r=>r.uri===meta.ui.resourceUri && r.mimeType==='text/html;profile=mcp-app'));
  }
  for (const { uri } of resources) {
    const result = await rpc('resources/read', { uri });
    assert.match(result.contents[0].text, /<!doctype html>/);
    assert(!result.contents[0].text.includes(token));
  }
  assert.equal((await rpc('server/discover')).resultType, 'complete');
  assert.deepEqual(await rpc('ping'), {});
  const res = await get('/', { ...auth, 'oai-authenticated-user-email': 'wrong' });
  assert(!(await res.text()).includes('Webhook details'));
});
test('pairing blocks a second candidate, expiry and reused approvals', async () => {
  hook = target;
  await save(env, {}, { ...seed, telegramOwner: null });
  const start = await form('check'),
    cmd = start.match(/\/setup_[a-f0-9]{24}/)[0];
  const second = { chat: { type: 'private', id: 888 }, from: { id: 888, is_bot: false } };
  for (const x of [
    { forward_date: 5 },
    { from: { id: 888, is_bot: false } },
    { date: 1 },
    { text: '/setup_invalid' },
    { date: Math.floor(now / 1000) + 9 },
  ]) {
    await incoming(801, { ...direct, text: cmd, ...x });
    assert(!(await state(env)).pair.candidate);
  }
  await incoming(810, { ...direct, text: cmd });
  await incoming(811, { ...direct, ...second, text: cmd });
  assert((await state(env)).pair.conflict);
  await form('confirm', stamp(await page()));
  assert(!(await state(env)).telegramOwner);
  await form('discard', stamp(await page()));
  advance(301000);
  assert.match(await page(), /Get pairing command/);
  assert.equal(events.length, 0);
});

test('owner pages render active and unavailable counters without side effects', async () => {
  hook = target;
  await save(env, {}, { ...seed, work: { ...work, expires: now + 500000 } });
  const profile = { id: bot, is_bot: true, username: 'ExampleDuckBot', first_name: 'Duck' };
  me = () => ok({ ...profile, can_join_groups: false, can_read_all_group_messages: true });
  const home = await page('/');
  assert.match(home, /class="state">Webhook connected/);
  assert.match(home, /Up to 64 events/);
  assert.match(await page('/activity'), /No attempts yet/);
  me = () => ok(profile);
  assert.match(await page('/'), /Visibility unknown/);
  const read=DB.fault;
  DB.fault=sql=>{if(!sql.includes('FROM directory')) throw Error('offline')};
  try {
    const html = await page('/activity');
    assert.match(await page('/'), /Activity unavailable/);
    assert.match(await page('/cache'), /Unavailable/);
    assert.match(html, /Tool activity unavailable/);
    assert.match(html, /Delivery diagnostics are unavailable/);
  } finally {
    DB.fault = read;
  }
  assert.equal(writes, 0);
});
test('settings tolerate absent defaults, channels, empty commands and a remote outage', async () => {
  hook = target;
  await save(env, {}, { ...seed });
  const route = globalThis.fetch;
  globalThis.fetch = async (url, args) => {
    if (url.endsWith('/getMyCommands')) return ok([]);
    if (url.endsWith('/getChatMenuButton')) return ok({ type: 'commands' });
    if (url.endsWith('/getMyDefaultAdministratorRights')) return ok({});
    if (url.endsWith('/getMe'))
      return ok({ id: bot, is_bot: true, username: 'DuckBot', first_name: 'Duck', active_usernames: [] });
    return route(url, args);
  };
  inspectHook = () => ok({ url: target, pending_update_count: 0 });
  const html = await page('/settings');
  assert.match(html, /No defaults/);
  assert.match(await page('/cache'), /No accessible events/);
  assert.match(html, /Telegram default/);
  me = () => new Response('bad');
  globalThis.fetch = route;
  assert.match(await page('/settings'), /Check connection/);
  assert.match(await page('/activity'), /No attempts yet/);
});
test('invalid storage, changed owner, missing token and foreign revision fail safely', async () => {
  assert.match(await form('delivery'), /connection changed/);
  assert.equal((await post('unexpected')).status, 404);
  assert.match(await form('verify', '123.wrong'), /connection changed/);
  assert.equal((await post('cache')).status, 404);
  await save(env, {}, { ...seed, owner: 'else' });
  assert.match(await form('check'), /identity mismatch/);
  assert((await card()).isError);
  const read = DB.fault;
  DB.fault = async () => {
    throw Error('storage');
  };
  try {
    assert.match(await page(), /private Relay storage/);
    assert.match(await form('check'), /private Relay storage/);
    assert((await card()).isError);
    assert.equal((await get('/avatar')).status, 404);
    const result = await worker.fetch(
      new Request(env.SITE_ORIGIN + '/setup', {
        method: 'POST',
        headers: { ...auth, origin: env.SITE_ORIGIN, 'content-type': 'application/x-www-form-urlencoded' },
        body: 'action=cache&event=' + 'a'.repeat(64),
      }),
      env
    );
    assert.match(await result.text(), /unavailable or expired/);
  } finally {
    DB.fault = read;
  }
  reset();
  await save(env, {}, { ...seed });
  env.TELEGRAM_BOT_TOKEN = bot + ':' + crypto.randomUUID();
  assert.match(await page(), /bot token changed/);
  assert.match((await call('bridge_status', {})).message, /token changed/);
  assert((await act('connect', (await card())._meta.revision)).isError);
  assert.equal(writes, 0);
});
test('MCP request framing, viewer isolation and invalid operation names', async () => {
  const request = (body, headers = auth) =>
    worker.fetch(new Request(env.SITE_ORIGIN + '/mcp', { method: 'POST', headers, body }), env);
  const rpcBody = (method, params) => JSON.stringify({ id: 1, jsonrpc: '2.0', method, params });
  assert.equal((await request('{}')).status, 400);
  assert.equal((await request(null)).status, 503);
  assert.equal((await request('x'.repeat(262145))).status, 503);
  assert.equal((await request(undefined, {})).status, 404);
  assert.equal((await request('{}', { ...auth, origin: 'https://else.example' })).status, 404);
  assert.equal((await request(JSON.stringify({ jsonrpc: '2.0', method: 'ping' }))).status, 202);
  for (const [method, params] of [['bad'], ['resources/read', { uri: 'fake' }], ['events/subscribe', {}]]) {
    const result = await request(rpcBody(method, params));
    assert((await result.json()).error.code < 0);
  }
  assert.equal((await request(rpcBody('tools/call', { name: 'not-a-tool' }))).status, 503);
  assert.equal((await request(rpcBody('tools/call', { name: 'bridge_status' }))).status, 200);
  await incoming(1, { text: '/setup_test' });
  assert.equal(events.length, 0);
});
test('pairing rechecks the destination and identifies the actual candidate', async () => {
  hook = target;
  await save(env, {}, { ...seed, telegramOwner: null });
  const begin = await form('check');
  const text = begin.match(/\/setup_[a-f0-9]{24}/)[0];
  assert.match(await form('delivery'), /No matching message/);
  const msg = { ...direct, from: { id: 777, is_bot: false, username: 'ExampleOwner' }, text };
  hook = old;
  await incoming(911, msg);
  assert(!(await state(env)).pair.candidate);
  hook = target;
  await incoming(912, msg);
  assert.match(await page(), /@ExampleOwner/);
  assert.match(await form('confirm', 'invalid'), /connection changed/);
  advance(301000);
  assert.match(await form('check'), /new command/);
});
test('stale and old approval paths never change an unrelated webhook', async () => {
  hook = old;
  const start = await card();
  const review = await act('verify', start._meta.revision);
  const s = await state(env);
  await save(env, s, { offer: s.review.fingerprint, until: s.review.until, review: null });
  assert.equal((await card()).structuredContent.step, 'replace');
  const rev = (await card())._meta.revision;
  advance(301000);
  assert.match((await act('replace',rev)).structuredContent.message, /connection changed/);
  assert.equal(writes, 0);
});
test('unpaired account cannot substitute a new hook between write and refresh', async () => {
  hook = '';
  const rev = (await act('verify',(await card())._meta.revision))._meta.revision;
  let count = 0;
  inspectHook = () => ok({ url: ++count === 3 ? old : hook, allowed_updates: groupUpdates });
  assert.match((await act('connect', rev)).structuredContent.message, /unconfirmed/);
  assert.equal(writes, 1);
});
test('missing parameters, foreign forms and expiry at the webhook confirmation boundary', async () => {
  assert.equal((await call('listDestinations')).error, 'inactive_connection');
  delete env.TELEGRAM_BOT_TOKEN;
  assert.equal((await call('sendMessage', {})).error, 'inactive_connection');
  env.TELEGRAM_BOT_TOKEN = token;
  const malformed = await worker.fetch(
    new Request(env.SITE_ORIGIN + '/setup', {
      method: 'POST',
      headers: { ...auth, origin: env.SITE_ORIGIN, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'action=cancel&action=confirm',
    }),
    env
  );
  assert.equal(malformed.status, 404);
  for (const op of ['confirm', 'verify']) assert.match(await form(op), /connection changed/);
  await act('verify',(await card())._meta.revision);
  advance(299000);
  const refreshed = await card();
  advance(2000);
  assert.match((await act('connect', refreshed._meta.revision)).structuredContent.message, /connection changed/);
  assert.equal(writes, 0);
  inspectHook = () => ok({ url: 'not a url' });
  assert.match(await page(), /Could not check/);
  assert.match(await form('check'), /Could not confirm/);
});
test('paired owner can reopen dashboard. A rejected token before pairing offers settings', async () => {
  hook = target;
  const s = await save(env, {}, { ...seed, telegramOwner: null });
  me = () => new Response(null, { status: 401 });
  assert.match(await page(), /rejected/);
  me = null;
  await save(env, s, {
    telegramOwner: 777,
    work: { ...work, started: now - 1000, expires: now + 60000 },

  });
  assert.match(await form('check'), /Overview/);
  await incoming(964, { ...direct, text: 'short snapshot' });
  assert(db.prepare('SELECT 1 FROM events WHERE payload IS NOT NULL').get());
  const { eventId } = events.at(-1);
  const detail = await worker.fetch(
    new Request(env.SITE_ORIGIN + '/setup', {
      method: 'POST',
      headers: { ...auth, origin: env.SITE_ORIGIN, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'action=cache&event=' + eventId,
    }),
    env
  );
  assert.match(await detail.text(), /short snapshot/);
});
test('owner card distinguishes pairing, Work setup, active subscription and expiry', async () => {
  hook = target;
  let s = await save(env, {}, { ...seed, telegramOwner: null });
  assert.equal((await card()).structuredContent.step, 'pair');
  s = await save(env, s, { telegramOwner: 777 });
  assert.equal((await card()).structuredContent.step, 'work');
  await save(env, s, { work: { ...work, started: now, expires: now + 1000 } });
  assert.equal((await card()).structuredContent.step, 'subscribed');
  advance(1000);
  assert.equal((await card()).structuredContent.step, 'work');
  assert.equal(writes, 0);
});

test('resume the same Relay after a saved Secret and private Site without switching the webhook', async () => {
  hook = old;
  reachable = false;
  const check = async (step, nextAction) => {
    const status = await call('bridge_status', {});
    const view = (await card()).structuredContent;
    for (const item of [status, view]) {
      assert.equal(item.step, step);
      assert.equal(item.nextAction, nextAction);
      assert(!JSON.stringify(item).includes(token));
    }
    assert.equal(writes, 0);
    return status;
  };
  delete env.TELEGRAM_BOT_TOKEN;
  await check('prepare', 'check_site_audience_and_public_probe');
  assert.doesNotMatch(await page(),/TELEGRAM_BOT_TOKEN/);
  reachable=true;
  await check('token', 'check_site_secret_and_deployment');
  assert.match(await page('/setup?lang=uk'), /«Поширити» змінює доступ/);
  env.TELEGRAM_BOT_TOKEN = 'invalid';
  await check('token', 'check_rejected_secret');
  env.TELEGRAM_BOT_TOKEN = token;
  reachable=false;
  assert.equal((await check('verify', 'verify_bot_in_card')).webhookReachable, false);
  await act('verify', (await card())._meta.revision);
  await check('access', 'check_site_audience_and_webhook_probe');
  assert.match(await page('/setup?lang=uk'), /Панель і MCP доступні лише власнику/);
  reachable = true;
  await check('replace', 'review_webhook_switch_in_card');
  await act('cancel', (await card())._meta.revision);
  await check('verify', 'verify_bot_in_card');
  assert.equal(hook, old);
});

test('preparation, intended handle and changed pending review are isolated from the binding',async()=>{
  const {progress}=await import('../plugins/dots-connect/relay/dist/server/i18n.js');
  assert.match(progress(6,x=>x),/6\/6 · Work$/);
  const prepare=intended_username=>rpc('tools/call',{name:'bridge_owner_card',arguments:{view:'onboarding',intended_username}});
  const probe=(body,headers={})=>worker.fetch(new Request(env.SITE_ORIGIN+'/setup-probe',{
    method:'POST',headers:{'content-type':'application/json',...headers},body}),env);
  assert.equal((await probe('{}')).status,404);
  assert.equal((await probe('bad')).status,404);
  assert.equal((await probe('{}',{'content-length':'100'})).status,404);
  const nonce=crypto.randomUUID();
  assert.deepEqual(await (await probe(JSON.stringify({nonce}))).json(),{nonce});
  delete env.TELEGRAM_BOT_TOKEN;
  assert.match(await form('check'),/Connect this Relay/);
  DB.fault=()=>{throw Error('offline')};
  assert.match(await page(),/private Relay storage/);
  assert.match(await form('check'),/private Relay storage/);
  DB.fault=q=>q.startsWith('INSERT INTO directory')?{success:false}:undefined;
  assert.equal((await card()).structuredContent.step,'blocked');
  DB.fault=null;
  const prior=globalThis.fetch;
  globalThis.fetch=async()=>{throw Error('offline')};
  assert.equal((await card()).structuredContent.step,'prepare');
  globalThis.fetch=prior;
  const ready=await prepare('DifferentBot');
  assert.equal(ready.structuredContent.publicReachable,true);
  env.TELEGRAM_BOT_TOKEN=token;
  const mismatch=await card();
  assert.equal(mismatch.structuredContent.mismatch,true);
  assert.match(await page(),/Intended bot · @DifferentBot/);
  assert.match(await form('check'),/Intended bot · @DifferentBot/);
  assert((await act('verify',mismatch._meta.revision)).isError);
  assert.equal((await act('choose',mismatch._meta.revision)).structuredContent.step,'cancelled');
  const match=await prepare('ExampleDuckBot');
  assert.equal(match.structuredContent.mismatch,false);
  hook=old;
  reachable=false;
  await act('verify',(await card())._meta.revision);
  for (const id of [bot,bot+1]) {
    env.TELEGRAM_BOT_TOKEN=id+':'+crypto.randomUUID();
    me=()=>ok({id,is_bot:true,username:'ExampleDuckBot',first_name:'Duck'});
    const changed=await card();
    assert.equal(changed.structuredContent.step,'choose');
    assert.match(await page(),/Secret changed during review/);
    assert.match(await form('check'),/connection changed/);
    assert((await act('verify',changed._meta.revision)).isError);
    assert.equal((await act('choose',changed._meta.revision)).structuredContent.step,'verify');
    assert.equal((await state(env)).review,null);
    assert.equal((await act('verify',(await card())._meta.revision)).structuredContent.step,'access');
  }
  assert.equal(hook,old);
  assert.equal(writes,0);
  assert((await rpc('tools/call',{name:'bridge_status',arguments:{}},{...auth,'oai-authenticated-user-id':'foreign'})).isError);
});

test('unreadable state and rejected identity never authorize reset',async()=>{
  await save(env,{},seed);
  env.TELEGRAM_BOT_TOKEN=bot+':'+crypto.randomUUID();
  assert.match(await form('check'),/token changed/);
  env.TELEGRAM_BOT_TOKEN=token;
  db.prepare("UPDATE directory SET envelope='{' WHERE k='connection'").run();
  assert.match(await page(),/Cannot unlock/);
  reset();
  await save(env,{},seed);
  const row=db.prepare("SELECT envelope FROM directory WHERE k='connection'").get();
  db.prepare("UPDATE directory SET envelope=? WHERE k='connection'").run(JSON.stringify({...JSON.parse(row.envelope),data:'AAAA'}));
  assert.match((await card()).structuredContent.message,/Cannot unlock/);
  reset();
  me=()=>new Response('',{status:401});
  DB.fault=q=>q.includes('SELECT envelope FROM directory')?Promise.reject(Error('offline')):undefined;
  assert.equal((await card()).structuredContent.step,'blocked');
  assert.equal(writes,0);
});

test('subscription reconciliation separates transport, verification, persistence and lost read-back',async()=>{
  hook=target;
  const prior=globalThis.fetch;
  const params={name:'telegram.message.received',arguments:{channel:'inbox'},delivery:{mode:'webhook',url:work.url,secret:work.secret}};
  const request=async(method='events/subscribe',payload=params)=>{
    const res=await worker.fetch(new Request(env.SITE_ORIGIN+'/mcp',{method:'POST',headers:auth,
      body:JSON.stringify({jsonrpc:'2.0',method,params:payload,id:1})}),env);
    const msg=await res.json();
    return msg.error?.data?.reason ?? msg.result?.id;
  };
  await save(env,{},{...seed,work:null});
  let stage;
  globalThis.fetch=async(url,req)=>{
    if(url!==work.url)return prior(url,req);
    if(stage==='network')throw Error('no network');
    if(stage==='http')return new Response(null,{status:503});
    if(stage==='json')return new Response('invalid');
    return Response.json({challenge:JSON.parse(req.body).challenge});
  };
  assert.equal(await request('events/subscribe',{...params,delivery:{...params.delivery,url:'broken'}}),'subscription_unknown');
  me=()=>new Response('',{status:502});
  assert.equal(await request(),'telegram_check_failed');
  me=null;
  for(const [fault,reason] of Object.entries({network:'callback_unreachable',http:'callback_rejected',json:'challenge_failed',
      storage:'subscription_state_unavailable',race:'changed',write:'subscription_persistence_failed',lost:'subscription_readback_failed'})){
    stage=fault;
    let wrote=false;
    DB.fault=q=>{
      if(fault==='storage')throw Error('storage');
      if(q.startsWith('UPDATE directory')){
        wrote=true;
        if(fault==='race')return {success:true,meta:{changes:0}};
        if(fault==='write')throw Error('offline');
      }else if(wrote && fault==='lost')throw Error('read after write failed');
    };
    assert.equal(await request(),reason);
    DB.fault=null;
    assert.equal(!!(await state(env)).work,fault==='lost');
  }
  const id=(await state(env)).work.id;
  assert.equal(await request(),id);
  DB.fault=q=>{if(q.startsWith('UPDATE directory'))throw Error('offline')};
  assert.equal(await request('events/unsubscribe'),'subscription_persistence_failed');
  DB.fault=null;
  assert.equal((await state(env)).work.id,id);
});

test('signed-in Site without a widget · preflight, saved vs live, approval, first private reply',async()=>{
  const before=messages.length;
  delete env.TELEGRAM_BOT_TOKEN;
  assert.equal((await call('getPendingMessages')).error,'inactive_connection');
  assert.match(await page('/setup?lang=uk'),/Дозволити підключення Telegram/);
  assert.match(await page(),/verified, reachable HTTPS webhook/);
  assert.doesNotMatch(await page(),/TELEGRAM_BOT_TOKEN/);
  reachable=false;
  assert.equal((await call('bridge_status',{})).step,'prepare');
  assert.match(await page(),/publication/);
  reachable=true;
  assert.equal((await call('bridge_status',{})).step,'token');
  assert.doesNotMatch(await form('cancel'),/Waiting for the running Relay/);
  const secret=await page('/setup?lang=uk');
  for(const label of ['Токен уже є','Токена ще немає','Збережіть і поверніться','Перевірити збереження',
    'features#botfather','features#bot-to-bot-communication','https://t.me/BotFather','Group Privacy'])
    assert(secret.includes(label),label);
  assert.doesNotMatch(secret,/type="password"|localStorage|sessionStorage/);
  const pending=await page('/setup?check=saved');
  assert.match(pending,/Waiting for the running Relay/);
  assert.match(pending,/Publish/);
  assert.doesNotMatch(pending,/TELEGRAM_BOT_TOKEN|value="verify"/);
  reachable=false;
  assert.doesNotMatch(await page(),/Step 1|TELEGRAM_BOT_TOKEN/);
  assert.doesNotMatch(await page('/setup?check=saved'),/Step 1|TELEGRAM_BOT_TOKEN/);
  reachable=true;
  env.TELEGRAM_BOT_TOKEN=token;
  const identity=await page('/setup?check=saved');
  assert.match(identity,/@ExampleDuckBot/);
  assert.equal((await post('verify',stamp(identity))).status,303);
  assert.equal(writes,0);
  assert.equal((await post('connect',stamp(await page()))).status,303);
  assert.equal(writes,1);
  const cmd=(await form('check')).match(/\/setup_[a-f0-9]{24}/)[0];
  await incoming(3000,{...direct,text:cmd});
  const paired=await form('confirm',stamp(await page()));
  assert.match(paired,/Awaiting approval in ChatGPT/);
  assert.match(await page(),/Copy Work request/);
  assert(!(await state(env)).work);
  const prior=globalThis.fetch;
  const approve=async path=>{
    const res=await worker.fetch(new Request(env.SITE_ORIGIN+'/mcp',{method:'POST',headers:auth,
      body:JSON.stringify({jsonrpc:'2.0',id:7,method:'events/subscribe',params:{name:'telegram.message.received',
        arguments:{channel:'inbox'},delivery:{mode:'webhook',url:work.url+path,secret:work.secret}}})}),env);
    return res.json();
  };
  globalThis.fetch=async(url,req)=>url.startsWith(work.url)?
    Response.json({challenge:JSON.parse(req.body).challenge}):prior(url,req);
  const windows=await Promise.all([approve('/1'),approve('/2')]);
  assert.equal(windows.filter(x=>x.result?.id).length,1);
  const current=(await state(env)).work;
  assert.equal(current.id,windows.find(x=>x.result).result.id);
  globalThis.fetch=async(url,req)=>url===current.url?new Response(null,{status:204}):prior(url,req);
  assert.match(await page('/setup?lang=uk'),/Підписку створено \/ очікуємо тест/);
  await incoming(3001,{text:'Reply OK'});
  await incoming(3002,{...direct,text:'Hello'});
  assert.deepEqual(await call('getPendingMessages'),{pending:[]});
  assert.equal((await call('bridge_status',{})).privateTest,'waiting');
  await incoming(3003,{...direct,text:'Reply OK'});
  assert.match(await page(),/Test received/);
  const event_id=db.prepare("SELECT id FROM events WHERE msg='owner-test'").get().id;
  const {revision}=await call('openMessage',{event_id});
  assert.equal(revision,1);
  assert.match(await page(),/Test opened · reply unconfirmed/);
  assert.equal(messages.length,before);
  assert.equal((await send({...options(event_id),text:'OK',reply_parameters:{message_id:123},revision})).sent,true);
  assert.match(await page(),/Telegram accepted the test reply/);
  assert.equal((await call('bridge_status',{})).workStatus.run,'unknown');
  assert.equal(messages.length,before+1);
  DB.fault=q=>{if(q.includes("e.msg='owner-test'"))throw Error('offline')};
  try {
    assert.equal((await call('bridge_status',{})).privateTest,'unknown');
    assert.match(await page(),/Test status unavailable/);
  } finally {DB.fault=null}
});

for(const [action,destination] of [['connect',''],['replace',old]]){
  test('widget · '+action+' discards only by separate fresh consent on the reviewed pending snapshot',async()=>{
    hook=destination;
    let pending=3;
    inspectHook=()=>ok({url:hook,allowed_updates:groupUpdates,pending_update_count:pending});
    const review=await act('verify',(await card())._meta.revision);
    assert.equal(review.structuredContent.telegram.webhook.pending_update_count,3);
    const fresh=review._meta.freshRevision;
    assert(fresh && fresh!==review._meta.revision);
    assert(!JSON.stringify(review.structuredContent).includes(fresh));
    const drop=action+'_fresh';
    assert((await act(drop,review._meta.revision)).isError);
    assert((await act(action,fresh)).isError);
    assert((await act(action==='connect'?'replace_fresh':'connect_fresh',fresh)).isError);
    pending=4;
    assert((await act(drop,fresh)).isError);
    assert.equal(writes,0);
    const prior=globalThis.fetch;
    globalThis.fetch=async (url,req)=>{
      if(!url.endsWith('/setWebhook'))return prior(url,req);
      const body=JSON.parse(req.body);
      assert.equal(body.drop_pending_updates,true);
      assert.equal(body.url,target);
      hook=body.url; pending=0; writes++;
      return ok(true);
    };
    const approval=(await card())._meta.freshRevision;
    const done=await act(drop,approval);
    assert.equal(done.structuredContent.step,'pair');
    assert(!JSON.stringify(done).includes('/setup_'));
    assert.equal(done._meta.freshRevision,undefined);
    assert((await act(drop,approval)).isError);
    assert.equal(writes,1);
  });
}
test('changed pending count under lock cancels reset and existing bots never offer it',async()=>{
  let count=8;
  inspectHook=()=>ok({url:hook,allowed_updates:groupUpdates,pending_update_count:count});
  const proof=(await act('verify',(await card())._meta.revision))._meta.freshRevision;
  inspectHook=()=>ok({url:hook,allowed_updates:groupUpdates,pending_update_count:count++});
  assert((await act('connect_fresh',proof)).isError);
  assert.equal(writes,0);
  assert.equal((await card())._meta?.freshRevision,undefined);
});
test('pending updates preserved by default and on independent Site path',async()=>{
  inspectHook=()=>ok({url:hook,allowed_updates:groupUpdates,pending_update_count:5});
  await post('verify',stamp(await page()));
  const html=await page();
  assert.match(html,/Pending updates · 5/);
  assert(!html.includes('connect_fresh'));
  assert.equal((await post('connect',stamp(html))).status,303);
  assert.equal(writes,1);
});
test('restoring delivery to the same paired bot never forces a new pairing or offers a reset',async()=>{
  await save(env,{},{...seed,connected:false});
  inspectHook=()=>ok({url:hook,pending_update_count:5,allowed_updates:groupUpdates});
  const approval=await act('verify',(await card())._meta.revision);
  assert.equal(approval._meta.freshRevision,undefined);
  assert.equal((await act('connect',approval._meta.revision)).structuredContent.step,'work');
  const saved=await state(env);
  assert.equal(saved.telegramOwner,seed.telegramOwner);
  assert.equal(saved.pair,null);
  assert.equal(writes,1);
});
test('hosting hint never proves a Secret, bypasses access or overrides a live identity',async()=>{
  const invoke=check_deployment=>rpc('tools/call',{name:'bridge_owner_card',
    arguments:{view:'onboarding',check_deployment}});
  delete env.TELEGRAM_BOT_TOKEN;
  reachable=false;
  assert.equal((await invoke(true)).structuredContent.step,'prepare');
  reachable=true;
  assert.equal(await invoke('unknown'),503);
  const blocked=await invoke(true);
  assert.equal(blocked._meta.checkDeployment,true);
  assert.equal(blocked.structuredContent.tokenState,'absent_from_runtime');
  assert.equal((await card())._meta.checkDeployment,true);
  assert.equal((await invoke(false))._meta.checkDeployment,false);
  env.TELEGRAM_BOT_TOKEN=token;
  const live=await invoke(true);
  assert.equal(live.structuredContent.step,'verify');
  assert.equal(live._meta.checkDeployment,undefined);
  assert.equal(writes,0);
});

test('WF-1 expired intent cannot silently bind a different bot on either surface',async()=>{
  const intend=intended_username=>rpc('tools/call',{name:'bridge_owner_card',arguments:{view:'onboarding',intended_username}});
  await intend('DifferentBot');
  advance(880000);
  assert((await card()).structuredContent.mismatch);
  advance(80000);
  assert.match(await page(),/Reconfirm/);
  const token=env.TELEGRAM_BOT_TOKEN;
  delete env.TELEGRAM_BOT_TOKEN;
  assert.match(await page(),/Reconfirm/);
  assert((await card()).isError);
  env.TELEGRAM_BOT_TOKEN=token;
  assert((await card()).isError);
  assert.equal((await intend('exampleduckbot')).structuredContent.mismatch,false);
  assert.equal(writes,0);
});
test('WF-1 partial webhook cannot advance by Keep',async()=>{
  inspectHook=()=>ok({url:target,allowed_updates:['message']});
  const review=await act('verify',(await card())._meta.revision);
  assert.match(JSON.stringify(await act('keep',review._meta.revision)),/Partial webhook/);
  assert.equal(writes,0);
});
