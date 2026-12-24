import {test,assert,env,db,reset,seed,work,save,call,rpc,events,eyes,messages,seen,incoming,options,
  now,advance,setMock,diag,DB,auth} from './fixture.mjs';

test.beforeEach(async()=>{
  reset();
  eyes.length=messages.length=0;
  setMock({mode:'normal',reactionCode:200});
  await save(env,{},{...seed,work:{...work,started:now-1000,expires:now+7200000}});
});
async function receive(extra={}){
  await incoming(532,{text:'Питання',...extra});
  return events.at(-1).eventId;
}
const item=()=>db.prepare('SELECT * FROM events').get();
const list=async()=> (await call('getPendingMessages',{})).pending;
const op=(event_id,revision=1)=>({event_id,revision});
const reply=(id,rev=1)=>call('sendMessage',{...options(id),revision:rev});
function cleared(state){
  const r=item();
  assert.equal(r.work_state,state);
  for(const k of ['route','payload','preview'])assert.equal(r[k],null);
  assert.equal(db.prepare('SELECT count(*) n FROM buffer').get().n,0);
  assert.deepEqual(db.prepare('SELECT preview FROM actions WHERE preview IS NOT NULL').all(),[]);
}
test('wire carries only a ping, open reads one copy, media is opt-in, diagnostics never include content',async()=>{
  const file_id='private_reference';
  const event_id=await receive({document:{file_id,file_size:3,mime_type:'application/pdf'}});
  const payload=events.at(-1);
  assert.deepEqual(payload.data,{channel:'inbox',event_id});
  assert(!JSON.stringify(payload).includes('Питання'));
  assert.equal(eyes.length,0);
  const r=await rpc('tools/call',{name:'openMessage',arguments:{event_id}});
  assert.equal(r.structuredContent.message.text,'Питання');
  assert(!JSON.stringify(r.content).includes('Питання'));
  assert(!JSON.stringify(r).includes(file_id));
  assert.deepEqual(r.structuredContent.message.attachments,[{index:0,kind:'document',size:3,mime_type:'application/pdf'}]);
  const file=await rpc('tools/call',{name:'getAttachment',arguments:{event_id,attachment_index:0}});
  assert.equal(file.structuredContent.content,'YWJj');
  assert(!JSON.stringify(file.content).includes('YWJj'));
  assert.equal(eyes.length,0);
  assert.deepEqual(await call('dismissMessage',op(event_id)),{state:'dismissed'});
  cleared('dismissed');
  assert.equal((await call('getAttachment',{event_id,attachment_index:0})).error,'event_unavailable');
  const row=(await diag()).entries[0];
  assert.equal(row.queue_state,'dismissed');
  assert(!JSON.stringify(row).includes('Питання'));
});
test('one opener in a burst, one terminal receipt even with distinct keys',async()=>{
  const id=await receive();
  const opened=await Promise.all(Array.from({length:12},()=>seen(id)));
  assert.equal(opened.filter(r=>r.message).length,1);
  assert.equal(eyes.length,1);
  const writes=await Promise.all(['one','two'].map(idempotency_key=>call('sendMessage',{...options(id),idempotency_key,revision:1})));
  assert.equal(messages.length,1);
  assert.equal(writes.filter(r=>r.sent===true).length,1);
  cleared('completed');
  assert.equal((await seen(id)).error,'event_unavailable');
  assert.equal((await reply(id)).error,'event_unavailable');
});
test('defer, release, reacquire, reject stale workers, keep original expiry and first seen',async()=>{
  const id=await receive();
  assert.equal((await reply(id)).error,'stale_revision');
  assert.equal((await reply(id,-1)).error,'invalid_arguments');
  const opened=await seen(id);
  assert.equal(opened.revision,1);
  assert.deepEqual(await list(),[]);
  assert.equal((await call('deferMessage',op(id))).state,'deferred');
  assert.equal((await call('dismissMessage',op(id))).error,'stale_revision');
  assert.deepEqual(await list(),[{event_id:id,expires:opened.expires}]);
  const second=await seen(id);
  assert.equal(second.revision,2);
  assert.equal((await reply(id)).error,'stale_revision');
  assert.deepEqual(await list(),[]);
  advance(600000);
  assert.equal((await list())[0].event_id,id);
  assert.equal((await reply(id,2)).error,'stale_revision');
  const third=await seen(id);
  assert.equal(third.revision,3);
  assert.equal(third.expires,opened.expires);
  assert.equal(eyes.length,1);
  assert((await reply(id,3)).sent);
  assert((await reply(id,3)).duplicate);
  cleared('completed');
});
test('progress changes without clearing first, rejects stale, repeated and out of order reactions',async()=>{
  const id=await receive();
  const react=(state,r=1)=>call('setReactionStatus',{...op(id,r),state});
  await seen(id);
  assert.equal((await react('working',2)).error,'stale_revision');
  const results=await Promise.all([react('working'),react('working')]);
  assert.equal(results.filter(r=>r.reaction==='applied').length,1);
  assert.equal((await react('working')).duplicate,true);
  assert.equal((await react('read')).reaction,'applied');
  assert.equal((await react('working')).error,'stale_revision');
  assert.equal((await react('clear')).reaction,'applied');
  assert.deepEqual(eyes.map(e=>e.reaction[0]?.emoji),['👀','🤔','👌',undefined]);
  assert.deepEqual(eyes.at(-1).reaction,[]);
  assert.equal((await react('unavailable')).error,'stale_revision');
  assert.equal((await diag()).entries[0].reaction,'applied');
});
test('untrusted parameters, restricted content, failed emoji and lost send',async()=>{
  const id=await receive({has_protected_content:true});
  assert.equal((await seen(id)).reaction,'skipped');
  for(const args of [{...op(id),state:'__proto__'},op(id,0),[],{...op(id),state:'read',chat_id:10}])
    assert.equal((await call('setReactionStatus',args)).error,'invalid_arguments');
  assert.equal((await call('openMessage',{event_id:id,react:'true'})).error,'invalid_arguments');
  assert.equal((await call('setReactionStatus',{...op(id),state:'working'})).error,'not_eligible');
  assert.equal(eyes.length,0);
  assert.equal((await call('getPendingMessages',{}, {...auth,'oai-authenticated-user-id':'someone'})).error,'event_unavailable');
  await incoming(534);
  const other=events.at(-1).eventId;
  setMock({reactionCode:403,mode:'timeout'});
  assert.equal((await seen(other)).message.message_id,123);
  assert.equal((await call('setReactionStatus',{...op(other),state:'unavailable'})).reaction,'forbidden');
  assert.equal((await reply(other)).error,'delivery_unknown');
  assert.equal((await seen(other)).state,'unknown');
  assert.equal((await call('sendMessage',{...options(other),revision:1,idempotency_key:'other'})).error,'stale_revision');
  assert.equal(messages.length,1);
});
test('deferred entries expire without a scheduler and rejected sends keep their diagnosis',async()=>{
  const id=await receive();
  await seen(id);
  setMock({mode:'denied'});
  assert.equal((await reply(id)).sent,false);
  assert.equal(item().work_state,'failed');
  assert.equal((await diag()).entries[0].processing_status,'send_rejected');
  await incoming(533);
  const another=events.at(-1).eventId;
  await seen(another);
  await call('deferMessage',op(another));
  advance(3600000);
  assert.deepEqual(await list(),[]);
  assert.equal((await seen(another)).error,'event_unavailable');
});

test('an unclaimed ping can be recovered in a later batch without polling or a second callback',async()=>{
  const id=await receive();
  assert.deepEqual(await list(),[]);
  advance(600000);
  assert.equal((await list())[0].event_id,id);
  assert.equal((await seen(id)).revision,1);
  assert.deepEqual(await list(),[]);
});
test('128 KiB byte limit is independent of the event, oversized metadata never downloads',async()=>{
  const id=await receive({document:{file_id:'a',file_size:131072}});
  await seen(id);
  const get=()=>call('getAttachment',{event_id:id,attachment_index:0});
  setMock({fileSize:131072,fileBytes:'a'.repeat(131072)});
  assert.equal(Buffer.from((await get()).content,'base64').length,131072);
  setMock({fileSize:131073});
  assert.equal((await get()).error,'file_size_limit');
});

test('diagnostics can prove opening without claiming a reaction, task or Social run',async()=>{
  const event_id=await receive();
  assert.equal((await diag()).entries[0].opened,false);
  const item=await call('openMessage',{event_id,react:false});
  assert(item.message);
  const {recentActivity,workStatus}=await call('bridge_status',{});
  assert.equal(recentActivity.opened,1);
  assert.equal(recentActivity.replied,0);
  assert.equal(workStatus.run,'unknown');
  assert.equal(workStatus.social,'unknown');
  assert.equal(eyes.length,0);
});

test('Upgrade check is scoped, complete beyond the latest 64 and independent of reaction or read status',async()=>{
  const check=async()=> (await diag({upgrade_check:true})).queue;
  const empty=await check();
  assert.deepEqual(empty,{newest:0,dispatching:0,waiting:0,deferred:0,busy:0,review:0,standalone_unconfirmed:0});
  for(const args of [{upgrade_check:false},{upgrade_check:true,limit:1},{upgrade_check:1}])
    assert.equal((await diag(args)).error,'invalid_arguments');
  for(let i=0;i<65;i++)await incoming(2000+i);
  const q=await check();
  assert.equal(q.waiting,65);
  const id=events.at(-1).eventId;
  await call('openMessage',{event_id:id,react:true});
  assert.equal((await check()).busy,1);
  await call('deferMessage',op(id));
  assert.equal((await check()).deferred,1);
  const {revision}=await call('openMessage',{event_id:id});
  await call('dismissMessage',op(id,revision));
  assert.deepEqual(await check(),{...q,waiting:64});
  db.exec("UPDATE events SET work_state='unknown' WHERE work_state='waiting'");
  assert.equal((await check()).review,64);
  db.exec("UPDATE events SET scope='other'");
  assert.deepEqual(await check(),empty);
  db.prepare("INSERT INTO actions(k,scope,at,kind) SELECT 'a',scope,?,'send' FROM events LIMIT 1").run(now);
  assert.deepEqual(await check(),empty);
  await incoming(4000);
  db.exec("UPDATE actions SET scope=(SELECT scope FROM events WHERE scope!='other' LIMIT 1) WHERE k='a'");
  assert.equal((await check()).standalone_unconfirmed,1);
  advance(3600001);
  assert.deepEqual(await check(),{...empty,standalone_unconfirmed:1});
});
