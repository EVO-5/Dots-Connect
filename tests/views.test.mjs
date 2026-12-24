import { test, assert, env, seed, work, bot, owner, save, now } from './fixture.mjs';
import { page } from '../plugins/dots-in-telegram/relay/dist/server/setup.js';
import { profilePhoto, avatar } from '../plugins/dots-in-telegram/relay/dist/server/retrieval.js';
import { describeTelegram } from '../plugins/dots-in-telegram/relay/dist/server/overview.js';
test('partial diagnostics keep IDs escaped, mark expired or absent entries', async () => {
  const sample = {
    started: '',
    details: 'activity',
    telegram: describeTelegram({}, {}),
    profile: { shortDescription: '', name: '', description: '', commands: [], channels: [], groups: [] },
    expanded: true,
    ops: [],
    routes: [],
    refs: [
      { id: 'f'.repeat(64), chat: 777, diagnostic: true, redacted: true, received: now, until: now + 1000 },
    ],
    log: {
      entries: [
        { outcome: 'accepted', opened:true, queue_state:'dismissed', processing_status:'dismissed',
          decision_reason:'not_addressed', reply_block_reason: '<test>', received_at: new Date(now).toISOString() },
        {
          outcome: 'error',
          callback_status: 503,
          reaction: 'timeout',
          seen_eligible: true,
          mcp_accepted_at: 'unknown',
        },
        { outcome: 'duplicate', callback_status: 400,relay_received_at:new Date(now).toISOString(),mcp_accepted_at:new Date(now+2000).toISOString() },
      ],
    },
  };
  const html = await page('done', sample).text() + await page('done',{...sample,details:'cache'}).text();
  assert.match(html,/Decision/);
  // Exercise both badges directly, independent of which records reach the activity view.
  const activity=await page('done',{...sample,ops:[
    {method:'getEvent',outcome:'success',at:now},
    {method:'openMessage',outcome:'skipped',at:now}
  ]}).text();
  assert.match(activity,/t-good">success<\/span>/);
  assert.match(activity,/t-wait">skipped<\/span>/);
  const uk = await page('done',sample,'uk').text();
  assert.match(uk,/Без прямого звернення/);
  assert.match(uk,/Закрито без відповіді/);
  assert.match(uk,/Відкрито/);
  assert.match(html,/2\.00 s/);
  assert.match(await page('done', { ...sample, details: false }).text(), /Not set/);
  for (const value of [
    'Partial data',
    'Owner DM',
    '&lt;test&gt;',
    'No active reply routes',
    'Unavailable',
    'Not confirmed',
  ])
    assert(html.includes(value), value);
  assert(!html.includes('<test>'));
  assert.match(await page('cache', { item: { files: 1, until: now } }).text(), /Only attachment references/);
});
test('bot photo falls back safely and supports PNG and WebP', async () => {
  const s = { ...seed, work };
  assert.equal((await profilePhoto(env, {}, null)).status, 'unavailable');
  assert.equal(await avatar(env, owner, async () => ({ total_count: 0 })), undefined);
  for (const [signature, type] of [
    ['89504e470d0a1a0a', 'png'],
    ['524946460000000057454250', 'webp'],
    ['deadbeef', 'unknown'],
  ]) {
    const bytes = Buffer.from(signature, 'hex');
    globalThis.fetch = async () => new Response(bytes);
    const api = async (env, method) => {
      if (method === 'getUserProfilePhotos')
        return {
          photos: [
            [
              { file_id: 'b', width: 32 },
              { file_id: 'a', width: 16 },
            ],
          ],
        };
      if (method === 'getFile') return { file_id: 'a', file_path: 'photos/a.jpg', file_size: bytes.length };
      throw Error('unavailable');
    };
    const photo = await profilePhoto(env, s, api);
    if (type === 'unknown') assert.equal(photo.status, 'unavailable');
    else assert(photo.src.startsWith('data:image/' + type + ';'));
  }
});
