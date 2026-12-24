import {summary} from './fixture.mjs';
import {test,assert,env,db,DB,reset,seed,work,group,topic,save,state,events,owner,seen,send,
  incoming,options,advance,diag,call,callback,now,setMock,list} from './fixture.mjs';
import {scopeOf,query,rows,change,pack,unpack} from '../plugins/dots-in-telegram/relay/dist/server/sql.js';
import {getReplyChain} from '../plugins/dots-in-telegram/relay/dist/server/chain.js';
import {readEvent,peerRoutes} from '../plugins/dots-in-telegram/relay/dist/server/receipts.js';
import {ownerCached} from '../plugins/dots-in-telegram/relay/dist/server/retrieval.js';
import {claimAction,replay,commitAction} from '../plugins/dots-in-telegram/relay/dist/server/actions.js';
import {writeRecord,resetSameBot,recoveryState} from '../plugins/dots-in-telegram/relay/dist/server/store.js';
import {admitPeer} from '../plugins/dots-in-telegram/relay/dist/server/peers.js';
import {trace} from '../plugins/dots-in-telegram/relay/dist/server/delivery.js';

let s;
test.beforeEach(async()=>{
  reset();
  callback(204);
  s=await save(env,{},{...seed,work:{...work,started:Date.now()-1000,expires:Date.now()+7200000}});
});
test('D1 errors cannot authorize delivery or clear unverified or stale state',async()=>{
  DB.fault=()=>({success:false});
  await assert.rejects(rows(query(env,'SELECT 1')),/storage/);
  await assert.rejects(change(query(env,'DELETE FROM buffer')),/storage/);
  await assert.rejects(save(env,s,{}),/storage/);
  DB.fault=q=>q.includes('SELECT k,envelope')?{success:false}:undefined;
  assert.equal((await list()).error,'verification_failed');
  DB.fault=null;
  const rotated={...env,TELEGRAM_BOT_TOKEN:s.botId+':'+crypto.randomUUID()};
  const pending=await state(rotated).catch(e=>recoveryState(rotated,s.owner,e));
  await assert.rejects(resetSameBot(rotated,{...pending,recovery:{iv:'invalid'}}),/identity/);
  await assert.rejects(resetSameBot({...rotated,DB:{...DB,batch:async()=>{throw Error()}}},pending),/storage/);
  await save(env,s,{connected:false});
  await assert.rejects(resetSameBot(rotated,pending),/changed/);
  await assert.rejects(resetSameBot(rotated,pending,true),/changed/);
  assert.equal((await state(env)).connected,false);
});
test('late and missing actions, lost claim and failed preview',async()=>{
  const local={...env};
  assert.equal(await claimAction(local,{...s,work:null},'gone','k','send','s'),false);
  assert.equal((await replay(local,'missing','sig')).error,'delivery_unknown');
  local.claim={k:'gone',route:{chat:group,message:9}};
  await assert.rejects(commitAction(local,s,{reply_parameters:{message_id:9},text:'x'},
    {sent:true,message_id:12},{at:new Date(now).toISOString()}),/lost_claim/);
  await incoming(300);
  const id=events.at(-1).eventId;
  const {revision}=await seen(id);
  assert((await call('sendMessage',{...options(id),revision,reply_parameters:{message_id:123}})).sent);
  assert.equal(db.prepare('SELECT count(*) AS n FROM actions WHERE preview IS NOT NULL').get().n,0);
  assert.deepEqual(await readEvent(env,{...s,connected:false},id),{});
  assert.deepEqual(await peerRoutes(env,{...s,work:null},group,group),[]);
  assert.equal(await ownerCached(env,owner,'invalid'),undefined);
});
test('tampered SQL projections fail closed even for a valid event ID',async()=>{
  await incoming(345);
  const id=events.at(-1).eventId,scope=await scopeOf(env,s);
  const row=db.prepare('SELECT * FROM events WHERE id=?').get(id);
  const bodyKey=scope+'/body/'+id;
  const payload=await unpack(env,bodyKey,row.payload);
  db.prepare('UPDATE events SET payload=?').run(await pack(env,bodyKey,{...payload,chat:group-1}));
  assert.equal(await ownerCached(env,owner,id),undefined);
  db.exec("UPDATE events SET parent='corrupt'");
  await assert.rejects(getReplyChain(env,s,{event_id:id}),/chain_mismatch/);
  await writeRecord(env,row.chat,{chat:group-2,thread:null});
  await assert.rejects(readEvent(env,s,id),/migration_conflict/);
  db.exec("UPDATE events SET chat='wrong'");
  await assert.rejects(readEvent(env,s,id),/chat_binding/);
  db.exec("UPDATE events SET expires=expires+1");
  assert.deepEqual(await readEvent(env,s,id),{});
  db.exec("UPDATE events SET status='pending'");
  const reading=readEvent(env,s,id);
  await save(env,s,{work:null});
  assert.deepEqual(await reading,{});
});
test('retryable peer delivery, rate decision race and callback network failure',async()=>{
  const from={id:92,is_bot:true};
  callback('network');
  assert.equal(await incoming(400,{from}),503);
  advance(2500);callback(204);
  assert.equal(await incoming(400,{from}),204);
  assert.equal((await summary(events.at(-1))).reply_target_available,true);
  DB.fault=q=>q.includes('INSERT INTO peer_limits')?{success:true,meta:{changes:0}}:undefined;
  assert.equal(await admitPeer(env,s,'p','new','in',now),'peer_budget_unavailable');
  DB.fault=q=>{if(q.includes('peer_limits'))throw Error('offline')};
  await incoming(401,{from});
  assert.equal((await summary(events.at(-1))).reply_block_reason,'peer_budget_unavailable');
  DB.fault=null;
  await save(env,s,{work:{...s.work,secret:'invalid'}});
  assert.equal(await incoming(402),200);
});
test('a stale lease cannot finalize another delivery and cleanup errors are nonfatal',async()=>{
  const ctx={m:{chat:{id:group}}};
  db.exec("INSERT INTO sqlite_sequence(name,seq) SELECT 'events',63 WHERE NOT EXISTS(SELECT 1 FROM sqlite_sequence WHERE name='events')");
  const local={...env,DB:{...DB,batch:async()=>{throw Error('offline')}}};
  const pending=await trace(local,s,{},'a',now,ctx);
  db.exec("UPDATE events SET lease='replaced'");
  assert.equal(await pending.finish('accepted','late'),503);
});
test('reaction timeout cannot authorize a second reaction',async()=>{
  await incoming(500);
  const id=events.at(-1).eventId;
  setMock({reactionCode:0});
  const hold=setTimeout(()=>{},4000);
  try{
    assert.equal((await seen(id)).reaction,'timeout');
    assert((await seen(id)).duplicate);
  }finally{clearTimeout(hold);setMock({reactionCode:200})}
});
test('impossible topics and pre-subscription updates never reach Work',async()=>{
  const n=events.length;
  await incoming(890,{message_thread_id:-5});
  await incoming(891,{date:Math.floor(now/1000)-100});
  assert.equal(events.length,n);
  assert.deepEqual((await diag()).entries.map(r=>r.reason),['before_subscription','invalid_topic']);
});
test('an unexpected Telegram recipient makes the result uncertain',async()=>{
  await incoming(892);
  const p=options(events.at(-1).eventId),original=globalThis.fetch;
  let count=0;
  globalThis.fetch=async()=>{count++;return Response.json({ok:true,result:{message_id:42,chat:{id:group-1}}})};
  try{
    assert.equal((await send(p)).error,'delivery_unknown');
    assert((await send(p)).duplicate);
    assert.equal(count,1);
  }finally{globalThis.fetch=original}
});
test('a failed optional preview still records the send result',async()=>{
  const local={...env};
  const route={chat:group,message:1, get chatKey(){throw Error('no projection')}};
  assert(await claimAction(local,s,null,'test-key','send','test-signature',route));
  await commitAction(local,s,{reply_parameters:{message_id:1},text:'Hello'},{sent:true,message_id:2},{at:new Date(now).toISOString()});
  assert.equal((await replay(local,'test-key','test-signature')).sent,true);
  assert.equal(db.prepare('SELECT count(*) n FROM buffer').get().n,0);
});
