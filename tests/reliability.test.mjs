import {test,assert,worker,env,bot,auth,group,work,seed,DB,db,reset,snapshot,call,rpc,seen,send,incoming,post,options,state,save,events,calls,eyes,messages,advance,callback} from './fixture.mjs';

test.beforeEach(async()=>{
  reset();
  callback(204);
  await save(env,{},{...seed,work:{...work,started:Date.now()-1000,expires:Date.now()+7200000}});
});
test('delayed human reply survives bursts in other groups and closes after confirmation', async()=>{
  await incoming(20000);
  const id=events.at(-1).eventId;
  for(let i=1;i<=65;i++){
    advance(1000);
    await incoming(20000+i,{chat:{type:'supergroup',id:group-i}});

  }

  assert.equal((await seen(id)).reaction,'applied');
  for(let i=66;i<=100;i++)await incoming(20000+i);
  assert((await send(options(id))).sent);
  assert.equal(messages.at(-1).chat_id,group);
  assert.equal((await seen(id)).error,'event_unavailable');
});
test('a storage outage in connection after MCP acceptance cannot lose the reply',async()=>{
  const count=events.length;
  callback(204,()=>{DB.fault=sql=>{if(sql.startsWith('UPDATE directory'))throw Error('busy')}});
  try { assert.equal(await incoming(21000),204); } finally {DB.fault=null}
  await incoming(21000);
  assert.equal(events.length,count+1);
  const id=events.at(-1).eventId;
  assert.equal((await seen(id)).reaction,'applied');
  assert((await send(options(id))).sent);
});
test('early Work acknowledgement overlaps callback, performs one reaction after success',async()=>{
  let early;
  const n=eyes.length;
  callback(204,async()=>{
    early=seen(events.at(-1).eventId);
    await new Promise(resolve=>setTimeout(resolve,25));
    assert.equal(eyes.length,n);
  });
  await incoming(22000);
  assert.equal((await early).reaction,'applied');
  assert.equal(eyes.length,n+1);
});
test('even an early Work action cannot acknowledge a rejected callback',async()=>{
  const n=eyes.length;
  let early;
  callback(413,()=>{ early=seen(events.at(-1).eventId) });
  assert.equal(await incoming(22001),200);
  assert.equal((await early).error,'event_unavailable');
  assert.equal((await send(options(events.at(-1).eventId))).error,'event_unavailable');
  assert.equal(eyes.length,n);
});
test('member removal invalidates old replies and cache together',async()=>{
  await incoming(23000);
  const id=events.at(-1).eventId;
  await post({update_id:23001,my_chat_member:{from:{id:777},chat:{type:'supergroup',id:group},date:Math.floor(Date.now()/1000),new_chat_member:{status:'left'}}});
  assert.equal((await seen(id)).error,'event_unavailable');
  assert.equal((await send(options(id))).error,'event_unavailable');
});
test('rotated token requires explicit re-pair, stale approval cannot overwrite state',async()=>{
  const original=env.TELEGRAM_BOT_TOKEN;
  const card=()=>rpc('tools/call',{name:'bridge_owner_card',arguments:{view:'onboarding'}});
  const act=(action,revision)=>rpc('tools/call',{name:'bridge_owner_step',arguments:{action,revision}});
  await incoming(20301);
  const before=snapshot(), count=calls.length;
  try {
    env.TELEGRAM_BOT_TOKEN=bot+':'+crypto.randomUUID();
    const r=await card();
    assert.equal(r.structuredContent.step,'recover');
    assert.equal((await act('cancel',r._meta.revision)).structuredContent.step,'cancelled');
    const after=snapshot();
    const saved=before[0].find(x=>x.k==='connection');
    assert.notEqual(after[0].find(x=>x.k==='connection').revision,saved.revision);
    saved.revision=after[0].find(x=>x.k==='connection').revision;
    assert.deepEqual(after,before);
    assert((await act('reset_same_bot',r._meta.revision)).isError);
    assert((await act('recover',(await card())._meta.revision)).isError);
    assert.equal((await act('reset_same_bot','0.invalid')).isError,true);
    const approval=(await card())._meta.revision;
    const next=await act('reset_same_bot',approval);
    assert.equal(next.structuredContent.step,'verify');
    const s=await state(env);
    assert.equal(s.connected,false);
    assert(!s.telegramOwner && !s.work);
    assert.equal((await act('reset_same_bot',approval)).isError,true);
    assert(!calls.slice(count).includes('setWebhook'));
    assert.deepEqual(snapshot().map(x=>x.length),[1,0,0,0,0]);
  } finally {env.TELEGRAM_BOT_TOKEN=original}
});

test('reject obsolete array envelopes without a rewrite, callback or reply', async()=>{
  const record={
    get body(){return db.prepare("SELECT envelope FROM directory WHERE k='connection'").get().envelope},
    set body(value){db.prepare("UPDATE directory SET envelope=? WHERE k='connection'").run(value)}
  };
  const before=JSON.parse(record.body);
  assert.equal(typeof before.data,'string');
  const obsolete=JSON.stringify({...before,data:[...Buffer.from(before.data,'base64')]});
  record.body=obsolete;
  const n=events.length;
  await assert.rejects(state(env),/unreadable/);
  assert.equal(await incoming(25000),503);
  assert.equal(events.length,n);
  assert.equal(record.body,obsolete);
  record.body=JSON.stringify({...before,iv:[],keyTag:'other'});
  await assert.rejects(state(env),/unreadable/);
});
test('failed SQL staging can retry only after backoff',async()=>{
  const n=events.length;
  DB.fault=q=>{if(q.startsWith('UPDATE events SET route='))throw Error('busy')};
  try {assert.equal(await incoming(25100),503)} finally {DB.fault=null}
  assert.equal(events.length,n);
  assert.equal(await incoming(25100),503);
  advance(1001);
  assert.equal(await incoming(25100),204);
  assert.equal(events.length,n+1);
});
test('lost acceptance cannot authorize a reply and redelivery uses the same ID',async()=>{
  DB.fault=q=>{if(q.startsWith('UPDATE events SET status=?'))throw Error('busy')};
  try {assert.equal(await incoming(25101),503)} finally {DB.fault=null}
  const id=events.at(-1).eventId;
  assert.deepEqual(await seen(id),{error:'event_pending',retry_after_ms:1000});
  assert.equal(await incoming(25101),503);
  advance(30001);
  assert.equal(await incoming(25101),204);
  assert.equal(events.at(-1).eventId,id);
  assert((await send(options(id))).sent);
});
test('old subscription results cannot grant new generation access', async()=>{
  await incoming(25200);
  const id=events.at(-1).eventId, s=await state(env);
  await save(env,s,{work:{...s.work,started:s.work.started+1}});
  assert.equal((await seen(id)).error,'event_unavailable');
  assert.equal((await send(options(id))).error,'event_unavailable');
});
test('expired and foreign recovery approvals fail closed',async()=>{
  const original=env.TELEGRAM_BOT_TOKEN,before=snapshot();
  try {
    env.TELEGRAM_BOT_TOKEN=bot+':'+crypto.randomUUID();
    const card=()=>rpc('tools/call',{name:'bridge_owner_card',arguments:{view:'onboarding'}});
    const approval=await card();
    assert.equal(approval.structuredContent.step,'recover');
    advance(300001);
    const invalid=await rpc('tools/call',{name:'bridge_owner_step',arguments:{action:'reset_same_bot',revision:approval._meta.revision}});
    assert(invalid.isError);
    env.TELEGRAM_BOT_TOKEN='456789:'+crypto.randomUUID();
    assert.equal((await card()).structuredContent.step,'blocked');
    assert.deepEqual(snapshot(),before);
  } finally {env.TELEGRAM_BOT_TOKEN=original}
});
test('challenge, renewal, token rollover and unsubscribe via the native MCP endpoint', async()=>{
  await save(env,await state(env),{work:null});
  const prior=globalThis.fetch;
  const params={name:'telegram.message.received',arguments:{channel:'inbox'},ttlMs:90000,
    delivery:{mode:'webhook',url:work.url,secret:work.secret}};
  let calls=0;
  globalThis.fetch=async(url,req)=>{
    if(url!==work.url)return prior(url,req);
    const body=JSON.parse(req.body);
    assert.equal(body.type,'verification');
    assert.equal(req.redirect,'manual');
    assert.equal(req.headers['webhook-signature'].split(' ').length,++calls);
    return Response.json({challenge:body.challenge});
  };
  try {
    const x=await rpc('events/subscribe',params);
    assert(x.id && x.refreshBefore);
    assert.equal((await rpc('events/subscribe',params)).id,x.id);
    assert.equal(calls,1);
    params.delivery.secret='whsec_'+btoa(crypto.randomUUID());
    assert.equal((await rpc('events/subscribe',params)).id,x.id);
    assert.equal(calls,2);
    await rpc('events/unsubscribe',params);
    assert.equal((await state(env)).work,null);
  } finally {globalThis.fetch=prior}
});
test('an accepted event stays deduplicated after diagnostic eviction and lease expiry',async()=>{
  const n=events.length;
  for(let i=0;i<6;i++) await incoming(26000+8*i);
  advance(31000);
  await incoming(26000);
  assert.equal(events.length,n+6);
});

test('WF-1 incomplete types block subscription and two concurrent requests commit once',async()=>{
  const {setMock}=await import('./fixture.mjs');
  const {groupUpdates}=await import('../plugins/dots-connect/relay/dist/server/schema.js');
  await save(env,await state(env),{work:null});
  const prior=globalThis.fetch;
  const request=async()=>{
    const params={name:'telegram.message.received',arguments:{channel:'inbox'},
      delivery:{mode:'webhook',url:work.url,secret:work.secret}};
    const reply=await worker.fetch(new Request(env.SITE_ORIGIN+'/mcp',{method:'POST',headers:auth,
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'events/subscribe',params})}),env);
    const {result,error}=await reply.json();
    return result??error;
  };
  let count=0,release;
  const both=new Promise(r=>{release=r});
  try{
    setMock({allowed:['message']});
    assert.match((await request()).message,/Partial webhook/);
    assert(!(await state(env)).work);
    setMock({allowed:groupUpdates});
    globalThis.fetch=async(url,req)=>{
      if(url!==work.url)return prior(url,req);
      if(++count===2)release();
      await both;
      return Response.json({challenge:JSON.parse(req.body).challenge});
    };
    const responses=await Promise.all([request(),request()]);
    assert.equal(responses.filter(r=>r.id).length,1);
    assert.equal((await state(env)).work.id,responses.find(r=>r.id).id);
  }finally{globalThis.fetch=prior;setMock({allowed:groupUpdates})}
});
