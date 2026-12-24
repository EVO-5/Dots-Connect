const {accept,chain,close,totals}=await import('./harness.mjs');
const {assert,group,topic,options,send,seen,diag,auth,worker,env,post,now,call}=await import('../fixture.mjs');
try{
  const id=await accept(11,{text:'test',from:{is_bot:true,id:51}});
  assert.equal((await seen(id)).reaction,'applied');
  const result=await send({...options(id),revision:1,reason_code:'direct',reply_parameters:{message_id:11}});
  assert(result.sent);
  const b=await accept(12,{reply_to_message:{chat:{type:'supergroup',id:group},message_id:result.message_id,is_topic_message:true,message_thread_id:topic}});
  totals();
  const data=await chain(b);
  assert.deepEqual(data.ancestors.map(x=>x.sender),[]);
  assert.equal(totals().length,2);
  assert((await diag()).entries.some(e=>e.reaction==='applied'&&e.decision_reason==='direct'&&e.telegram_sent_at&&e.processing_status==='completed'));
  const silent=await accept(16,{from:{is_bot:true,id:52}});
  const receipt=async()=> (await diag({message_id:16})).entries[0];
  assert.equal((await receipt()).processing_status,'work_unknown');
  const {revision}=await call('openMessage',{event_id:silent,react:false});
  await call('dismissMessage',{event_id:silent,revision,reason_code:'not_addressed'});
  const row=await receipt();
  assert.equal(row.processing_status,'dismissed');
  assert.equal(row.wait_ms,0);
  assert.equal(row.open_to_reply_ms,undefined);
  assert.equal(row.reaction,'skipped');
  assert.equal(row.telegram_sent_at,null);
  const edit={chat:{type:'supergroup',id:group},message_id:11,from:{id:51,is_bot:true},
    message_thread_id:topic,is_topic_message:true,date:Math.floor(now/1000),edit_date:Math.floor(now/1000)};
  for(const update_id of [14,13])assert.equal(await post({update_id,edited_message:{...edit,text:'edit '+update_id}}),204);
  assert.equal((await chain(await accept(15,{reply_to_message:edit}))).ancestors.at(-1).text,'edit 14');
  const stats=await (await worker.fetch(new Request(env.SITE_ORIGIN+'/storage',{headers:auth}),env)).text();
  assert.match(stats,/SQL storage/);
  assert.match(stats,/peer_limits/);
  const home=async()=> (await worker.fetch(new Request(env.SITE_ORIGIN+'/',{headers:auth}),env)).text();
  const action=async(page,name)=>{
    const revision=page.match(new RegExp('name="revision" value="([^"]+)">\\s*<button name="action" value="'+name+'"'))[1];
    return worker.fetch(new Request(env.SITE_ORIGIN+'/setup',{method:'POST',
      headers:{...auth,origin:env.SITE_ORIGIN,'content-type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({action:name,revision})}),env);
  };
  assert.equal((await action(await home(),'mark')).status,303);
  const confirm=await action(await home(),'review_clear');
  assert.equal((await action(await confirm.text(),'clear')).status,303);
  assert.equal((await seen(b)).error,'event_unavailable');
  const {advance,save,state}=await import('../fixture.mjs');
  const {emulator}=await import('./harness.mjs');
  const db=emulator();
  const usage=async()=>db.prepare('SELECT items,bytes FROM inbox_usage').first();
  assert.equal((await usage()).items,0);
  env.TELEGRAM_INBOX_GROUPS=String(group);
  const daily=await accept(900);
  const pending=await usage();
  assert.equal(pending.items,1);
  assert(pending.bytes>0);
  const s=await state(env);
  await save(env,s,{work:{...s.work,expires:now+48*3600000}});
  advance(25*3600000);
  assert.equal((await call('getPendingMessages',{})).pending[0].event_id,daily);
  const mail=await seen(daily);
  assert.equal(mail.reaction,'stale');
  await call('dismissMessage',{event_id:daily,revision:mail.revision});
  assert.equal((await usage()).bytes,0);
  console.log('D1 daily mail, no stale reaction and accounting release passed');
  console.log('Owner inbox, local mark and confirmed clear passed in D1 emulator');
  console.log('MCP reply, direct ancestry, timing, decision and reaction confirmed locally');
}finally{await close()}
