import {test,assert,worker,env,auth,db,DB,reset,totals,owner,seed,work,save,state,events,seen,send,
  incoming,options,advance,diag,list,call,callback,group,messages,eyes} from './fixture.mjs';
import {remember} from '../plugins/dots-in-telegram/relay/dist/server/outbound.js';
import {sweep} from '../plugins/dots-in-telegram/relay/dist/server/sql.js';
test.beforeEach(async()=>{
  reset();
  callback(204);
  await save(env,{},{...seed,work:{...work,started:Date.now()-1000,expires:Date.now()+7200000}});
});
const view=async path=>(await worker.fetch(new Request(env.SITE_ORIGIN+path,{headers:auth}),env)).text();
const accept=async i=>{
  assert.equal(await incoming(i,{message_id:i}),204);
  return events.at(-1).eventId;
};
test('SQL retains pending events through bursts and drops successfully answered bodies',async()=>{
  const first=await accept(1000);
  for(let i=1001;i<=1100;i++)await accept(i);
  const id=events.at(-1).eventId;

  assert((await send({...options(id),reply_parameters:{message_id:1100}})).sent);
  assert.match(await view('/cache'),/Event references · 100/);

  assert.equal((await seen(id)).error,'event_unavailable');
  const n=events.length;
  await incoming(1000);
  assert.equal(events.length,n);
  assert.equal((await seen(first)).reaction,'applied');
  assert.equal(db.prepare("SELECT count(*) AS n FROM events WHERE payload IS NOT NULL").get().n,100);
});
test('one page of eight destinations uses one directory query without per-item reads',async()=>{
  const s=await state(env);
  for(let i=0;i<9;i++)await remember(env,s,group-i);
  totals();
  const page=await list();
  assert(page.next_cursor);
  assert.deepEqual(totals(),['r','r','w']);
  assert.equal((await list({cursor:page.next_cursor})).destinations.length,1);
});
test('warm human delivery, acknowledgement and reply use at most 13 database calls',async()=>{
  await accept(50);
  totals();
  const id=await accept(51);
  assert.equal((await seen(id)).reaction,'applied');
  assert((await call('sendMessage',{...options(id),revision:1,reply_parameters:{message_id:51}})).sent);
  assert(totals().length<=13);
  await view('/');
  assert.equal(totals().length,3); // binding, bounded activity, private test evidence
  await view('/cache');
  assert.equal(totals().length,2);
  await view('/activity');
  assert.equal(totals().length,3);
});
test('loss of acknowledgement or send result never authorizes a second write',async()=>{
  const n=messages.length,m=eyes.length;
  const id=await accept(71);
  DB.fault=q=>{if(q.startsWith('UPDATE actions SET at')||q.startsWith('INSERT INTO actions(k,scope,event,at,kind,log'))throw Error('offline')};
  await seen(id);
  await send(options(id));
  DB.fault=null;
  assert.equal((await seen(id)).duplicate,true);
  assert.equal((await send(options(id))).error,'delivery_unknown');
  assert.equal(messages.length,n+1);
  assert.equal(eyes.length,m+1);
});
test('SQL reservation prevents parallel dispatch, different messages do not collide',async()=>{
  const n=events.length;
  const status=await Promise.all([incoming(1),incoming(1),incoming(257),incoming(513)]);
  assert(status.every(code=>[204,503].includes(code)));
  assert.equal(events.length,n+3);
  assert.equal((await diag()).entries.length,3);
  assert.equal((await call('bridge_status',{})).recentActivity.duplicates,1);
});
test('expiry clears previews and disallows reading even without a scheduler',async()=>{
  const id=await accept(11);
  await seen(id);
  await send({...options(id),reply_parameters:{message_id:11}});
  advance(3600000);
  assert.match(await view('/cache'),/Event references · 0/);
  assert.equal((await call('getReplyChain',{event_id:id})).error,'event_unavailable');
  await accept(12);
  await sweep(env,Date.now());
  assert.equal(db.prepare('SELECT count(*) AS n FROM actions WHERE preview IS NOT NULL OR log IS NOT NULL').get().n,0);
  advance(48*3600000);
  await sweep(env,Date.now());
  assert.equal(db.prepare('SELECT count(*) AS n FROM events').get().n,0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM actions WHERE kind='send'").get().n,1);
});
