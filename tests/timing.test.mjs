import {test,assert,worker,env,auth,work,save,state,events,seen,send,incoming,options,advance,diag,DB,
  db,call,reset,seed,now,eyes,totals} from './fixture.mjs';

const home=async()=> (await worker.fetch(new Request(env.SITE_ORIGIN+'/',{headers:auth}),env)).text();
test('peer and human reply routes use original one-hour cache deadline',async()=>{
  await save(env,await state(env),{work:{...work,expires:Date.now()+7200000}});
  const ids=[];
  for (let i=0;i<4;i++) {
    await incoming(100+i,{message_id:100+i,...(i===3?{}:{from:{id:51,is_bot:true}})});
    ids.push(events.at(-1).eventId);
  }
  const reply=(i,key)=>send({...options(ids[i]),reply_parameters:{message_id:100+i},idempotency_key:'test_timing_'+key});
  advance(900000);
  assert.equal((await seen(ids[0])).reaction,'applied');
  advance(5000);
  assert((await reply(0,1)).sent);
  advance(300001);
  assert.equal((await reply(0,2)).error,'event_unavailable');
  assert.equal((await seen(ids[1])).reaction,'applied');
  const metrics=(await diag()).entries.find(e=>e.message_id===100);
  assert.equal(metrics.wait_ms,900000);
  assert.equal(metrics.open_to_reply_ms,5000);
  assert.equal(metrics.reply_ms,905000);
  const html=await home();
  assert.match(html,/17:33/);
  assert.match(html,/15:05/);
  assert.match(html,/Wait <small>n=2/);
  assert.match(html,/Reply <small>n=1.*?>5 s<\/dd>/);
  assert.match(html,/Total <small>n=1/);
  const get=DB.fault;
  try {
    DB.fault=sql=>{if(sql.includes('SELECT e.work_state,e.id,e.detail'))throw Error('offline')};
    assert.match(await home(),/Wait <small>n=0.*Reply <small>n=0.*Total <small>n=0/);
  } finally {DB.fault=get}
  advance(3599999-1205001);
  const reopened=await seen(ids[1]);
  assert.equal(reopened.reaction,'skipped');
  assert((await send({...options(ids[1]),revision:reopened.revision,reply_parameters:{message_id:101}})).sent);
  advance(1);
  for(const i of [2,3]) assert.equal((await reply(i,4+i)).error,'event_expired');
  assert.equal((await seen(ids[2])).error,'event_unavailable');
});

test('first silent open splits timing across duplicate, deferral and reclaim without extra writes',async()=>{
  reset();
  const n=eyes.length;
  await save(env,{},{...seed,work:{...work,started:now-1000,expires:now+7200000}});
  const start=now;
  await incoming(611);
  const event_id=events.at(-1).eventId;
  const open=()=>call('openMessage',{event_id,react:false});
  const read=async()=> (await diag()).entries[0];
  assert.equal((await read()).wait_ms,undefined);
  advance(12000);
  totals();
  const first=await open();
  assert.equal(totals().filter(x=>x==='w').length,2);
  advance(700);
  assert((await open()).duplicate);
  await call('deferMessage',{event_id,revision:first.revision});
  advance(3000);
  const next=await open();
  assert.equal(next.revision,2);
  advance(200);
  assert((await send({...options(event_id),revision:next.revision})).sent);
  const row=await read();
  assert.equal(row.first_opened_at,new Date(start+12000).toISOString());
  assert.equal(row.wait_ms,12000);
  assert.equal(row.open_to_reply_ms,3900);
  assert.equal(row.reply_ms,15900);
  assert.equal(row.seen_at,undefined);
  assert.equal(row.work_started_at,null);
  assert.equal(eyes.length,n);
  const html=await home();
  assert.match(html,/Wait <small>n=1<\/small><\/dt><dd>12 s/);
  assert.match(html,/Reply <small>n=1<\/small><\/dt><dd>3.9 s/);
  assert.match(html,/Total <small>n=1<\/small><\/dt><dd>15.9 s/);
  const activity=await (await worker.fetch(new Request(env.SITE_ORIGIN+'/activity',{headers:auth}),env)).text();
  assert.match(activity,/openMessage → Telegram reply.*?3.9 s/);

  // Simulate a clock inconsistency, then a pre-fix event without a timestamp.
  db.prepare("UPDATE actions SET at=? WHERE kind='open'").run(now+1);
  assert.equal((await read()).wait_ms,undefined);
  db.exec("DELETE FROM actions WHERE kind='open'");
  const old=await read();
  assert.equal(old.processing_status,'completed');
  assert.equal(old.reaction,null);
  assert.equal(old.wait_ms,undefined);
  assert.equal(old.open_to_reply_ms,undefined);
  assert.equal(old.reply_ms,15900);
});

test('silent dismissal contributes only to wait and zero duration is a real sample',async()=>{
  reset();
  await save(env,{},{...seed,work:{...work,started:now-1000,expires:now+7200000}});
  await incoming(612);
  const event_id=events.at(-1).eventId;
  const {revision}=await call('openMessage',{event_id});
  await call('dismissMessage',{event_id,revision});
  const [row]=(await diag()).entries;
  assert.equal(row.wait_ms,0);
  assert.equal(row.open_to_reply_ms,undefined);
  assert.equal(row.reply_ms,undefined);
  assert.match(await home(),/Wait <small>n=1.*Reply <small>n=0.*Total <small>n=0/);
});
