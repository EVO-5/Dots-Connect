import {respond} from './fixture.mjs';
import {summary} from './fixture.mjs';
import {test,assert,worker,env,bot,auth,owner,group,topic,work,seed,DB,db,reset,snapshot,call,rpc,seen,send,list,
  incoming,post,options,state,save,loadRecord,events,calls,eyes,messages,direct,latest,advance,setMock,
  now,config,allowed,fileBytes,fileDownloads,privacy,target,secret,order,diag,json,derive} from './fixture.mjs';

test('18 self echo, unauthorized webhook, channels and unpaired DMs never delivered',async()=>{
  await incoming(1,{from:{id:bot,is_bot:true}});
  await incoming(2,{chat:{id:-8,type:'channel'}});
  await save(env,await state(env),{telegramOwner:null});
  await incoming(3,direct);
  await save(env,await state(env),{telegramOwner:777});
  assert.equal(await incoming(4,{},'wrong'),404);
  assert.equal(events.length,0);assert.equal(eyes.length,0);
});
test('22 oversized data is readable in parts and survives Unicode',async()=>{
  const big='🦆'.repeat(16000);
  assert.equal(await incoming(5,{future:big}),204);
  const d=(await summary(events.at(-1)));
  assert(d.payload_truncated && !d.raw_update);
  const a={event_id:d.event_id};
  assert.equal(await call('getEvent',a,json),404);
  assert.equal((await call('getEvent',a,{...auth,'oai-authenticated-user-id':'else'})).error,'event_unavailable');
  let all='',offset=0;
  do {
    const r=await call('getEvent',{...a,offset});
    assert(!r.error);
    all+=r.payload_json;
    offset=r.next_offset;
  } while(offset!==null);
  assert.equal(JSON.parse(all).message.future,big);
  assert.equal(Buffer.byteLength(all),d.payload_size);
});
test('23 replay and a concurrent delivery produce one callback',async()=>{
  const n=events.length;
  await Promise.all([incoming(6),incoming(6)]);
  await incoming(6);
  assert.equal(events.length,n+1);
});
test('24 only owner and existing local route, no arbitrary private destination',async()=>{
  assert.equal((await send({destination_id:'dst_'+'a'.repeat(32),text:'no',idempotency_key:'x'})).error,'unauthorized_destination');
  assert.equal(await call('sendMessage',options(events.at(-1).eventId),json),404);
  assert.equal((await list({chat:'777'})).error,'invalid_arguments');
});
test('25 deliver reactions for analysis, no event send, no reaction loop',async()=>{
  const n=eyes.length;
  await post({update_id:7,message_reaction:{chat:{id:group,type:'supergroup'},user:{id:777,is_bot:false},
    message_id:17,date:Math.floor(now/1000),old_reaction:[],new_reaction:[]}});
  const d=(await summary(events.at(-1)));
  assert.equal(d.reply_allowed,false);assert.equal(d.reply_block_reason,'not_message');
  assert.equal((await seen(d.event_id)).reaction,'skipped');
  assert.equal((await send(options(d.event_id))).error,'event_unavailable');
  assert.equal(eyes.length,n);
});
test('27 edits out of order retain update ID and event time',async()=>{
  const date=Math.floor(now/1000)-1000;
  for (const id of [11,10]) {
    const edit_date=date+990+id;
    await post({update_id:id,edited_message:{chat:{type:'group',id:group},message_id:12,from:{id:777,is_bot:false},text:'edit',date,edit_date}});
    assert.equal((await summary(events.at(-1))).update_id,id);
    assert.equal(Date.parse(events.at(-1).timestamp),edit_date*1000);
  }
});
test('28 callback failure/backoff, retry with same ID, one receipt',async()=>{
  const n=eyes.length;
  advance(100);setMock({code:503});assert.equal(await incoming(12,{message_id:12}),503);
  assert.equal((await latest()).error_code,'callback_transient');
  const id=events.at(-1).eventId;
  setMock({code:204});advance(3000);assert.equal(await incoming(12,{message_id:12}),204);
  assert.equal(events.at(-1).eventId,id);assert.equal(eyes.length,n);
  assert.equal((await latest()).reaction,null);
  assert.equal((await seen(id)).reaction,'applied');
  assert.equal(eyes.length,n+1);
  const row=await latest();
  assert(row.mcp_accepted_at && row.mcp_dispatched_at && row.relay_processed_at && row.telegram_event_at);
  assert.equal(row.processing_status,'acknowledged');assert(row.seen_at);
  assert.equal(row.retry_count,1);assert.equal(row.work_started_at,null);
});
test('30 signed webhook repair preserves destination, work and pending updates',async()=>{
  setMock({allowed:['message','poll']});
  const before=await state(env);
  const page=await worker.fetch(new Request(env.SITE_ORIGIN+'/setup',{headers:auth}),env);
  const html=await page.text();
  assert(html.includes('Enable expanded events'));
  const revision=html.match(/name="revision" value="([^"]+)">\s*<button name="action" value="upgrade"/)[1];
  const upgrade=rev=>worker.fetch(new Request(env.SITE_ORIGIN+'/setup',{method:'POST',
    headers:{...auth,origin:env.SITE_ORIGIN,'content-type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({action:'upgrade',revision:rev})}),env);
  await upgrade('bad');assert(!config);
  await upgrade(revision);
  assert.equal(config.url,target);assert.equal(config.secret_token,secret);assert.equal(config.max_connections,3);
  assert.equal(config.drop_pending_updates,false);
  for(const type of ['poll','message','message_reaction','message_reaction_count','chat_member','edited_message']) assert(allowed.includes(type));
  const after=await state(env);
  for(const key of ['work','owner','botId','telegramOwner']) assert.deepEqual(after[key],before[key]);
  assert.equal((await call('bridge_status',{})).upgradePending,false);
});
test('DM setup never leaks. Plain, rich, replay, and standalone use the same chat without permissions preflight',async()=>{
  const n=events.length;
  await incoming(13,{...direct,text:'/setup_'+'0'.repeat(24)});
  assert.equal(events.length,n);
  await incoming(14,{...direct,message_id:14});
  const d=(await summary(events.at(-1)));
  assert.equal(d.chat_type,'private');assert(d.sender_is_owner);assert.equal(d.reply_allowed,null);
  assert.equal((await seen(d.event_id)).reaction,'applied');
  assert.equal(eyes.at(-1).chat_id,777);
  const a=options(d.event_id);
  calls.length=0;
  assert((await send(a)).sent);
  assert((await send(a)).duplicate);
  assert.equal((await respond('sendRichMessage',{event_id:d.event_id,idempotency_key:'rich',heading:'Hi',paragraph:'News'})).error,'event_unavailable');
  await incoming(14000,{...direct,message_id:14000});
  assert((await respond('sendRichMessage',{event_id:events.at(-1).eventId,idempotency_key:'rich',heading:'Hi',paragraph:'News'})).sent);
  assert.deepEqual(calls,['sendMessage','sendRichMessage']);
  assert((await diag({message_id:14})).entries[0].telegram_sent_at);
  const dm=(await list()).destinations.find(d=>d.chat_type==='private');
  calls.length=0;
  assert((await send({destination_id:dm.destination_id,text:'hi',idempotency_key:'standalone'})).sent);
  assert.equal(messages.at(-1).chat_id,777);assert.deepEqual(calls,['sendMessage']);
});
test('five separate replies, Telegram 403, no second lookup, no fallback',async()=>{
  advance(3000);
  await incoming(15,{message_id:15});
  const a=options(events.at(-1).eventId);
  calls.length=0;
  for (let i=0;i<5;i++) {
    await incoming(15000+i,{message_id:15000+i});
    assert((await send({...options(events.at(-1).eventId),idempotency_key:'part'+i,reply_parameters:{message_id:15000+i}})).sent);
  }
  setMock({mode:'denied'});
  const r=await send(a);setMock({mode:'normal'});
  assert.equal(r.error_code,403);assert.equal(r.error,'telegram_write_denied');
  assert.deepEqual(calls,Array(6).fill('sendMessage'));
});
test('attachment scoped by event, size, path, response, expiry and connection',async()=>{
  await incoming(16,{message_id:16,photo:[{file_id:'hello',file_unique_id:'photo'}],text:undefined});
  const d=(await summary(events.at(-1)));
  assert(!calls.includes('getFile'));assert.equal(d.attachment_count,1);
  const a={event_id:d.event_id,attachment_index:0}, file=()=>call('getAttachment',a);
  assert.equal((await file()).content,btoa('abc'));
  assert((await call('getAttachment',{...a,file_id:'arbitrary'})).error);
  setMock({fileSize:140000});assert.equal((await file()).error,'file_size_limit');
  setMock({fileSize:2});assert.equal((await file()).error,'file_size_limit');
  setMock({fileSize:3});setMock({filePath:'../other.jpg'});assert.equal((await file()).error,'file_unavailable');
  setMock({filePath:'photos/a.jpg'});setMock({fileBytes:env.TELEGRAM_BOT_TOKEN});setMock({fileSize:fileBytes.length});
  assert.equal((await file()).error,'file_unavailable');
  advance(3600001);
  await save(env,await state(env),{work:{...work,expires:now+99999}});
  assert.equal((await file()).error,'event_unavailable');
  assert.equal((await seen(d.event_id)).error,'event_unavailable');
  advance(-3600001);
});
test('peer burst remains visible, loop controls bound replies',async()=>{
  const n=events.length;
  for(let i=0;i<11;i++) await incoming(100+i,{message_id:100+i,from:{id:51,is_bot:true}});
  assert.equal(events.length,n+11);
  assert.equal((await summary(events.at(-1))).reply_block_reason,'peer_cooldown');
  const reply=i=>send({...options(events[n+i].eventId),reply_parameters:{message_id:100+i}});
  assert((await reply(0)).sent);
  assert.equal((await reply(1)).error,'peer_cooldown');
});
test('413 is terminal and rejected events cannot be acknowledged',async()=>{
  const n=events.length;
  setMock({reactionCode:403});setMock({code:413});advance(3000);
  assert.equal(await incoming(999,{message_id:999}),200);
  const row=await latest();
  assert.equal(row.reaction,null);assert.equal((await seen(events.at(-1).eventId)).error,'event_unavailable');assert.equal(row.error_code,'payload_too_large');
  await incoming(999,{message_id:999});
  assert.equal(events.length,n+1);setMock({code:204});setMock({reactionCode:200});
});
test('only the Work action marks the message, even with concurrent calls',async()=>{
  const n=eyes.length;
  advance(2000);calls.length=0;
  await incoming(1001,{message_id:1001});
  assert.deepEqual(calls,[]);
  const id=events.at(-1).eventId;
  assert.equal(await call('openMessage',{event_id:id},json),404);
  assert((await call('openMessage',{event_id:id},{...auth,'oai-authenticated-user-id':'else'})).error);
  assert.equal((await call('openMessage',{event_id:id,chat_id:777})).error,'invalid_arguments');
  assert.equal((await seen('0'.repeat(64))).error,'event_unavailable');
  assert.equal(eyes.length,n);
  const results=await Promise.all([seen(id),seen(id)]);
  assert(results.some(x=>x.reaction==='applied'));
  assert.equal((await seen(id)).duplicate,true);
  assert.deepEqual(eyes.at(-1),{chat_id:group,message_id:1001,reaction:[{type:'emoji',emoji:'👀'}],is_big:false});
  assert.deepEqual(calls,['setMessageReaction']);
  assert.equal(eyes.length,n+1);assert.equal((await latest()).reaction,'applied');
});
test('batch of silent peer reports is acknowledged by event ID without sending any replies',async()=>{
  const n=eyes.length,before=messages.length;
  const ids=[];
  for (const i of [4111,4112]) {
    advance(100);
    await incoming(i,{message_id:i,from:{id:654,is_bot:true},text:'Routine report'});
    assert((await summary(events.at(-1))).seen_eligible);
    ids.push(events.at(-1).eventId);
  }
  assert.equal(eyes.length,n);
  for(const id of ids) assert.equal((await seen(id)).reaction,'applied');
  assert.deepEqual(eyes.slice(n).map(x=>x.message_id),[4111,4112]);
  assert.equal(messages.length,before);
});
test('failed eyes do not block a real reply and a repeated call never retries Telegram',async()=>{
  for (const [err,outcome] of [[403,'forbidden'],[429,'rate_limited']]) {
    advance(200);setMock({reactionCode:err});
    await incoming(4200+err,{message_id:4200+err});
    const id=events.at(-1).eventId,n=eyes.length;
    assert.equal((await seen(id)).reaction,outcome);
    assert.equal((await seen(id)).duplicate,true);
    assert.equal(eyes.length,n+1);
    assert((await send(options(id))).sent);
    const row=await latest();
    assert(row.seen_at && row.telegram_sent_at && row.reaction===outcome);
    assert.equal(row.work_started_at,null);
  }
  setMock({reactionCode:200});
});
test('non-owner DMs stop before any trace, storage, callback, reaction or destination',async()=>{
  const before=snapshot(),count=events.length,api=calls.length;
  const me={id:777,is_bot:false},other={id:886,is_bot:false,username:'owner'};
  const dm={chat:direct.chat,from:me,text:'private sentinel',date:Math.floor(now/1000),message_id:1002};
  const fake={...dm,chat:{type:'private',id:other.id},from:other,forward_origin:{type:'user',sender_user:me}};
  for (const update of [
    {message:fake},{edited_message:{...fake,edit_date:dm.date}},
    {message:{...dm,from:other}},{message:{...fake,from:me}},
    {message:{...dm,from:{...me,id:'777'},chat:{type:'private',id:'777'}}},
    {message:{...dm,from:{...me,is_bot:true}}},{message:{...dm,sender_chat:{id:777}}},
    {message:{...dm,via_bot:{id:55}}},{message:{...dm,from:undefined}},
    {callback_query:{message:dm,from:other}},{message_reaction:{chat:dm.chat,user:other,date:dm.date}},
    {message_reaction_count:{chat:dm.chat,date:dm.date}},{my_chat_member:{chat:dm.chat,from:other}}
  ]) assert.equal(await post({update_id:1002,...update}),204);
  assert.equal(events.length,count);assert.equal(calls.length,api);
  assert.deepEqual(snapshot(),before);
});
test('Telegram removing the bot revokes cached reads without a getChatMember probe',async()=>{
  await incoming(1003,{message_id:1003,long_field:'x'.repeat(30000)});
  const a={event_id:events.at(-1).eventId};
  assert(!(await call('getEvent',a)).error);
  await post({update_id:1004,my_chat_member:{chat:{type:'supergroup',id:group},from:{id:777,is_bot:false},
    date:Math.floor(now/1000),new_chat_member:{user:{id:bot,is_bot:true},status:'left'}}});
  assert.equal((await call('getEvent',a)).error,'event_unavailable');
  assert.equal((await seen(a.event_id)).error,'event_unavailable');
  assert(!calls.includes('getChatMember'));
});
test('D1 stores no plaintext update, owner diagnostics contain no DM text or credentials',async()=>{
  const text='example secret body for test';
  await incoming(1005,{...direct,text,message_id:1005});
  const records=JSON.stringify(snapshot());
  const trace=JSON.stringify(await diag({limit:32}));
  for(const x of [text,env.TELEGRAM_BOT_TOKEN,work.secret,work.url]) {
    assert(!records.includes(x));assert(!trace.includes(x));
  }
});
test('human and bot loop controls, rich message replay, wrong thread target and blocked links',async()=>{
  const event_id=events.at(-1).eventId;
  const arg={event_id,heading:'Check',paragraph:'Test only',idempotency_key:'card_one'};
  assert((await respond('sendRichMessage',{...arg,button:{url:'http://localhost',label:'x'}})).error);
  assert.equal((await send({...options(event_id),reply_parameters:{message_id:8}})).error,'reply_target_mismatch');
  const count=messages.length;
  assert((await respond('sendRichMessage',arg)).sent);assert((await respond('sendRichMessage',arg)).duplicate);
  assert.equal(messages.length,count+1);
  assert.equal((await respond('sendRichMessage',{...arg,heading:'changed'})).error,'idempotency_conflict');
  for (let i=1;i<=3;i++) {
    advance(61000);
    await incoming(2000+i,{from:{id:51,is_bot:true},message_id:2000+i});
    const r=await send({...options(events.at(-1).eventId),reply_parameters:{message_id:2000+i}});
    if(i===3) assert.equal(r.error,'peer_depth_limit');else assert(r.sent);
  }
});
test('signed event schema, capability list, renewal, stale 410, direct status, no accidental unsubscribe',async()=>{
  const [event]=(await rpc('events/list',{})).events;
  assert.equal(event.name,'telegram.message.received');
  const schema=event.payloadSchema;
  for (const {data} of events) {
    for (const k of schema.required) assert(Object.hasOwn(data,k),k);
    for (const [k,v] of Object.entries(data)) {
      const field=schema.properties[k];assert(field,k);
      const type=v===null?'null':Array.isArray(v)?'array':Number.isInteger(v)?'integer':typeof v;
      assert([field.type].flat().includes(type),k);
    }
  }
  const names=(await rpc('tools/list',{})).tools.map(x=>x.name);
  for(const name of ['openMessage','bridge_status','getAttachment','getEvent','sendMessage','sendRichMessage','listDestinations']) assert(names.includes(name));
  const visibility=await call('bridge_group_visibility',{chat:String(group)});
  assert.equal(visibility.membership,'member');
  const old=await state(env);
  setMock({code:410});
  setMock({mutate:async()=>save(env,await state(env),{work:{...old.work,expires:now+500000}})});
  await incoming(2190,{message_id:2190});
  assert.equal((await state(env)).work.id,old.work.id);
  setMock({code:204});setMock({mutate:null});
});
test('DM and group events stay on their original routes. A silent service policy is a Work decision',async()=>{
  const a=events.length;
  await incoming(3100,{...direct,message_id:3100});
  await incoming(3101,{new_chat_title:'Renamed',message_id:3101,text:undefined});
  assert.equal((await summary(events[a+1])).content_type,'new_chat_title');
  assert((await summary(events[a+1])).is_service && (await summary(events[a+1])).reply_target_available);
  assert.equal((await seen(events[a+1].eventId)).reaction,'skipped');
  assert((await send(options(events[a].eventId))).sent);
  assert.equal(messages.at(-1).chat_id,777);
  assert((await send(options(events[a+1].eventId))).sent);
  assert.equal(messages.at(-1).chat_id,group);
});
test('owner-approved proactive news, GitHub and simultaneous Gmail deliveries',async()=>{
  const destination_id=(await list({chat:'@examplegroup'})).destinations[0].destination_id;
  const a={destination_id,text:'Release news'};
  const start=messages.length;
  for (const idempotency_key of ['news:task:slot:1','gh:task:delivery:1']) assert((await send({...a,idempotency_key})).sent);
  const retries=await Promise.all(Array.from({length:12},()=>send({...a,idempotency_key:'gmail:task:mail:1'})));
  assert.equal(retries.filter(r=>r.sent && !r.duplicate).length,1);
  assert.equal(messages.length,start+3);
});

test('private pairing via Site still works once before binding and never reaches Work',async()=>{
  reset();await save(env,{},{owner,botId:bot,connected:true,eventsV2:true});
  const n=events.length,e=eyes.length;
  const form=async(action,revision)=> (await worker.fetch(new Request(env.SITE_ORIGIN+'/setup',{
    method:'POST',headers:{...auth,origin:env.SITE_ORIGIN,'content-type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({action,...(revision?{revision}:{})})}),env)).text();
  const command=(await form('check')).match(/\/setup_[a-f0-9]{24}/)?.[0];
  assert(command);
  await incoming(7000,direct);assert(!(await state(env)).pair.candidate);
  await incoming(7001,{...direct,text:command});
  assert.equal((await state(env)).pair.candidate.id,777);
  const rev=(await form('delivery')).match(/name="revision" value="([^"]+)"/)[1];
  await form('confirm',rev);
  const s=await state(env);assert.equal(s.telegramOwner,777);assert.equal(s.pair,null);
  await save(env,s,{work});
  const before=snapshot();
  await incoming(7002,{...direct,text:command});
  assert.equal(events.length,n);assert.equal(eyes.length,e);assert.deepEqual(snapshot(),before);
});

test('owner home, MCP onboarding and live settings use safe reads and survive partial Telegram errors',async()=>{
  reset();await save(env,{},{...seed,work:{...work,started:now-1000,expires:now+500000}});
  const before=snapshot(),start=calls.length;
  const get=headers=>worker.fetch(new Request(env.SITE_ORIGIN+'/',{headers}),env);
  const page=await get(auth),html=await page.text();
  assert.match(page.headers.get('cache-control'),/no-store/);
  assert(html.includes('href="/settings#settings"'));
  assert(!calls.slice(start).includes('getMyDefaultAdministratorRights'));
  assert(!calls.slice(start).includes('getMyCommands'));
  assert(html.includes('A friendly bot'));
  const detail=await worker.fetch(new Request(env.SITE_ORIGIN+'/settings',{headers:auth}),env);
  const full=await detail.text();
  assert.match(detail.headers.get('cache-control'),/no-store/);
  assert(!(await (await worker.fetch(new Request(env.SITE_ORIGIN+'/settings'),env)).text()).includes('/help'));
  for(const label of ['Overview','Setup progress','Profile &lt;duck&gt;','/help','Work subscription','Unavailable',
    'Group Privacy','Adding to groups','Webhook details','Temporary data','Recent activity','can_pin_messages'])
    assert(full.includes(label),label);
  for(const val of [env.TELEGRAM_BOT_TOKEN,target,work.secret,'<duck>','Enable expanded events'])
    assert(!html.includes(val) && !full.includes(val));
  const card=await call('bridge_owner_card',{view:'onboarding'});
  assert.equal(card.step,'subscribed');assert.equal(card.can_join_groups,true);
  const info=await call('bridge_status',{});
  assert.equal(info.telegram.webhook.pending_update_count,7);
  assert.equal(info.can_read_all_group_messages,privacy);
  assert(info.ownerOnlyDM && info.privateMessages && info.richMessages);
  assert.equal(info.telegram.has_main_web_app,null);
  assert(!(await (await get({})).text()).includes('Profile &lt;duck&gt;'));
  assert(calls.slice(start).every(m=>m.startsWith('get')));
  assert.deepEqual(snapshot(),before);
});
test('owner temporary view is scoped, escaped and expires without an attachment download',async()=>{
  const downloads=fileDownloads;
  await incoming(8300,{...direct,message_id:8300,text:'<b>sample</b>',extra:'x'.repeat(30000),
    document:{file_id:'FILE_TOKEN',file_unique_id:'UNIQUE_TOKEN'}});
  const id=events.at(-1).eventId;
  const form=(h=auth,origin=env.SITE_ORIGIN)=>worker.fetch(new Request(env.SITE_ORIGIN+'/setup',{
    method:'POST',headers:{...h,origin,'content-type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({action:'cache',event:id})}),env);
  const info=await call('bridge_status',{});
  assert.equal(info.eventSchemaVersion,4);
  assert.equal(info.cache_url,env.SITE_ORIGIN+'/cache');
  const cache=await worker.fetch(new Request(info.cache_url,{headers:auth}),env);
  assert.match(await cache.text(),/Event references · 1/);
  const html=await (await form()).text();
  assert(html.includes('&lt;b&gt;sample&lt;/b&gt;'));
  assert(!html.includes('FILE_TOKEN') && !html.includes('UNIQUE_TOKEN'));
  assert.equal((await form({})).status,404);
  assert.equal((await form(auth,'https://other.example')).status,404);
  assert(!(await (await form({...auth,'oai-authenticated-user-id':'other'})).text()).includes('sample'));
  assert.equal(fileDownloads,downloads);
  advance(3600001);
  assert((await (await form()).text()).includes('expired'));
});
test('non-owner DM destinations are neither listed nor sendable',async()=>{
  const {remember}=await import('../plugins/dots-connect/relay/dist/server/outbound.js');
  const d=await remember(env,await state(env),888);
  const n=messages.length;
  assert(!(await list()).destinations.some(x=>x.destination_id===d.id));
  assert.equal((await send({destination_id:d.id,idempotency_key:'old-route-fixture',text:'test'})).error,'unauthorized_destination');
  assert.equal(messages.length,n);
});

test('a paused listener gets no eyes or new events',async()=>{
  const before=await state(env),n=eyes.length,count=events.length;
  await save(env,before,{work:null});
  try {
    advance(500);
    await incoming(6100,{message_id:6100});
    assert.equal((await latest()).error_code,'no_subscription');
    assert.equal(eyes.length,n);
    assert.equal(events.length,count);
  } finally { await save(env,await state(env),{work:before.work}); }
});

test('profile in owner dashboard and card uses bot photo only, no extra credential or stored data',async()=>{
  reset(); await save(env,{},{...seed,work:{...work,started:now-1000,expires:now+500000}});
  const before=snapshot(), prior=fileBytes;
  const get=(path,h=auth)=>worker.fetch(new Request(env.SITE_ORIGIN+path,{headers:h}),env);
  const card=()=>rpc('tools/call',{name:'bridge_owner_card',arguments:{view:'onboarding'}});
  try {
    setMock({profileMode:'photo'});
    setMock({fileBytes:Uint8Array.of(255,216,255,217)});
    const start=fileDownloads;
    assert.equal((await get('/avatar',{})).status,404);
    assert.equal((await get('/avatar',{...auth,'oai-authenticated-user-id':'wrong'})).status,404);
    assert.equal(fileDownloads,start);
    const res=await get('/avatar');
    assert.equal(res.headers.get('content-type'),'image/jpeg');
    assert.match(res.headers.get('cache-control'),/no-store/);
    const html=await (await get('/')).text();
    assert(html.includes('<img class="avatar"') && html.includes('data:image/jpeg;base64,/9j/2Q=='));
    assert(!html.includes('photos/test.jpg') && !html.includes(env.TELEGRAM_BOT_TOKEN));
    const c=await card();
    assert.equal(c.structuredContent.avatarStatus,'telegram');
    assert.equal(c._meta.avatar,'data:image/jpeg;base64,/9j/2Q==');
    assert(!JSON.stringify(c.structuredContent).includes('base64'));
    setMock({profileMode:'redirect'});
    const failed=await card();
    assert.equal(failed.structuredContent.avatarReason,'file_http_302');
    assert.equal(failed._meta.avatar,undefined);
    setMock({profileMode:'chat'});
    assert.equal((await card()).structuredContent.avatarStatus,'telegram');
    setMock({profileMode:'none'});
    assert.match(await (await get('/')).text(),/No photo · Dots logo/);
    setMock({profileMode:'failure'});
    assert.match(await (await get('/')).text(),/Unavailable · Dots logo/);
    setMock({profileMode:'photo'});
    for (const invalid of ['<svg/>',new Uint8Array(140000),env.TELEGRAM_BOT_TOKEN]) {
      setMock({fileBytes:invalid});
      assert.equal((await card())._meta.avatar,undefined);
    }
    assert.deepEqual(snapshot(),before);
  } finally { setMock({profileMode:'none'});setMock({fileBytes:prior}); }
});

test('MCP advertises packaged Dots art without disclosing bot profile',async()=>{
  const {serverInfo}=await rpc('initialize',{protocolVersion:'2025-11-25'});
  const {readFileSync}=await import('node:fs');
  assert.equal(serverInfo.icons[0].src,'data:image/png;base64,'+readFileSync('plugins/dots-connect/relay/dots-icon.png','base64'));
  assert(!JSON.stringify(serverInfo).includes(env.TELEGRAM_BOT_TOKEN));
});
