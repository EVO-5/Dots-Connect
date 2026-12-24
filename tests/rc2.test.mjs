import {test,assert,advance,now,post,events,group,topic,callback,incoming,latest,
  setMock,seen,send,options,env,auth,DB,worker,reset,work,save,seed,db,totals} from './fixture.mjs';
import {accept,chain} from './sql/harness.mjs';
import {sweep} from '../plugins/dots-in-telegram/relay/dist/server/sql.js';

test.beforeEach(async()=>{
  reset();
  callback(204);
  setMock({reactionCode:200});
  await save(env,{},{...seed,work:{...work,started:now-100000,expires:now+90000000}});
});

const thread={chat:{id:group,type:'supergroup'},is_topic_message:true,message_thread_id:topic};
const activity=async()=> (await worker.fetch(new Request(env.SITE_ORIGIN+'/activity',{headers:auth}),env)).text();
const parent=id=>({reply_to_message:{...thread,message_id:id}});
const edit=(id,text,age=0)=>post({update_id:id,edited_message:{
  ...thread,from:{id:777,is_bot:false},date:Math.floor(now/1000)-80,
  edit_date:Math.floor(now/1000)-age,text,message_id:20}});

test('newest Telegram edit wins across late originals, reordered edits and equal timestamps',async()=>{
  await edit(22,'second',4);
  await edit(21,'first',5);
  await accept(20,{text:'original'});
  assert.equal((await chain(await accept(23,parent(20)))).ancestors[0].text,'second');
  await edit(25,'latest',1);
  await edit(24,'older',1);
  assert.equal((await chain(await accept(26,parent(20)))).ancestors[0].text,'latest');
  await edit(29,'token=hidden');
  await edit(28,'late');
  assert.deepEqual(await chain(await accept(30,parent(20))),{ancestors:[],stop:'unavailable'});
});

test('retry metrics start with the original ingress, even after 12.5 seconds',async()=>{
  const start=now;
  callback(503);
  assert.equal(await incoming(40),503);
  advance(12500);
  callback(204);
  assert.equal(await incoming(40),204);
  const id=events.at(-1).eventId;
  advance(300);
  await seen(id);
  advance(500);
  await send(options(id));
  const row=await latest();
  assert.equal(Date.parse(row.attempt_started_at),start+12500);
  assert.equal(Date.parse(row.relay_received_at),start);
  assert.equal(row.wait_ms,12800);
  assert.equal(row.open_to_reply_ms,500);
  assert.equal(row.reply_ms,13300);
});

test('a rejected reaction does not confirm seen',async()=>{
  const id=await accept(41);
  advance(1400);
  setMock({reactionCode:400});
  assert.equal((await seen(id)).reaction,'rejected');
  const row=await latest();
  assert.equal(row.processing_status,'reaction_unconfirmed');
  assert.equal(row.wait_ms,1400);
  assert.equal(row.open_to_reply_ms,undefined);
  assert.match(await activity(),/rejected/);
});

for (const seconds of [3599,3600,3601]) test('redelivery at '+seconds+' seconds',async()=>{
  callback(503);
  assert.equal(await incoming(42),503);
  const before=events.length;
  advance(seconds*1000);
  callback(204);
  assert.equal(await incoming(42),204);
  const row=await latest();
  if(seconds<3600){
    assert.equal(events.length,before+1);
    assert.equal(row.outcome,'accepted');
    advance(1000);
    assert.equal((await seen(events.at(-1).eventId)).error,'event_unavailable');
  }else{
    assert.equal(events.length,before);
    assert.equal(row.reason,'retry_window_exceeded');
    assert.equal(row.message_id,undefined);
    const record=db.prepare('SELECT * FROM events').get();
    assert.equal(record.status,'retry_expired');
    for(const key of ['route','payload','preview','lease','retry'])assert.equal(record[key],null);
    advance(86400000-seconds*1000);
    assert.equal(await latest(),undefined);
  }
});

test('a scheduled retry cannot cross the original access deadline',async()=>{
  callback(503);
  assert.equal(await incoming(43),503);
  advance(3599000);
  assert.equal(await incoming(43),200);
  assert.equal((await latest()).reason,'retry_window_exceeded');
  assert.equal((await latest()).retry_at,undefined);
  assert.match(await activity(),/retry_window_exceeded/);
  advance(1100);
  assert.equal((await latest()).reason,'retry_window_exceeded');
});

test('storage failure near expiry is terminal and cleanup preserves overdue error visibility',async()=>{
  callback(503);
  await incoming(44);
  await incoming(45);
  advance(3599500);
  DB.fault=q=>{if(q.includes('SET route='))throw Error('offline')};
  assert.equal(await incoming(45),200);
  DB.fault=null;
  assert.equal((await latest()).reason,'retry_window_exceeded');
  advance(1000);
  await sweep(env,now);
  assert.equal((await latest()).reason,'retry_window_exceeded');
  assert.equal(db.prepare("SELECT count(*) n FROM events WHERE status='retry_expired'").get().n,2);
});

test('owner-only SQL counts and size are optional and contain no payloads',async()=>{
  const read=async(headers=auth)=>worker.fetch(new Request(env.SITE_ORIGIN+'/storage',{headers}),env);
  await accept(46,{text:'never render this'});
  totals();
  const other=await read({...auth,'oai-authenticated-user-id':'foreign'});
  assert.equal(other.status,404);
  totals();
  const html=await (await read()).text();
  assert.equal(totals().length,2);
  assert.match(html,/SQL storage/);
  assert.match(html,/peer_limits/);
  assert(!html.includes('never render this'));
  DB.fault=q=>q.includes('AS peer_limits')?{results:[{buffer:1}],meta:{size_after:8192}}:undefined;
  assert.match(await (await read()).text(),/8,192 B/);
  DB.fault=q=>{if(q.includes('AS peer_limits'))throw Error('offline')};
  assert.match(await (await read()).text(),/Unavailable/);
});

test('missing edit date cannot become a valid edit',async()=>{
  assert.equal(await post({update_id:99,edited_message:{...thread,message_id:88,
    from:{id:777,is_bot:false},text:'incomplete'}}),204);
  assert.equal((await latest()).reason,'invalid_message');
});

test('overview has the private test and dashboard and three native shortcuts without fetching secondary pages',async()=>{
  const read=async path=>(await worker.fetch(new Request(env.SITE_ORIGIN+path,{headers:auth}),env)).text();
  totals();
  const html=await read('/');
  assert.equal(totals().length,3);
  assert.match(html,/Subscription created · awaiting test/);
  assert.equal(html.match(/<section\b/g).length,3);
  assert.match(html,/<div class="cards"><section id="inbox">/);
  const shortcuts=html.match(/<div class="shortcuts">(.*?)<\/div>/s)[1];
  assert.deepEqual([...shortcuts.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),['/settings#settings','/activity','/cache']);
  assert.equal(shortcuts.match(/aria-hidden="true"/g).length,3);
  assert(!(await read('/settings')).includes('href="/settings#settings"'));
  assert.match(await read('/cache'),/href="\/storage"/);
});
