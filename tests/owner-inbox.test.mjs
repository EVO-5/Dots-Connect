import {test,assert,env,worker,rpc,auth,save,state,seed,work,now,advance,reset,db,DB,post,group,direct,
  incoming,events,messages,eyes,calls,call,options,setMock,diag} from './fixture.mjs';

import {sweep,inboxBytes} from '../plugins/dots-connect/relay/dist/server/sql.js';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';

const usage=()=>{
  const expected=db.prepare(`SELECT count(*) items,coalesce(sum(length(CAST(payload AS BLOB))+
    length(CAST(route AS BLOB))+coalesce(length(CAST(preview AS BLOB)),0)),0) bytes
    FROM events WHERE payload IS NOT NULL`).get();
  assert.deepEqual(db.prepare('SELECT items,bytes FROM inbox_usage').get(),expected);
  assert(expected.items<=2048 && expected.bytes<=inboxBytes);
  return expected;
};
const hour=3600000, origin=env.SITE_ORIGIN;
test.beforeEach(async()=>{
  reset();
  events.length=messages.length=eyes.length=calls.length=0;
  setMock({mode:'normal',reactionCode:200});
  env.TELEGRAM_INBOX_GROUPS=String(group);
  await save(env,{},{...seed,work:{...work,started:now-3000,expires:now+72*hour}});
});
const read=async(headers=auth,path='/')=>(await worker.fetch(new Request(origin+path,{headers}),env)).text();
const token=(html,action)=>html.match(new RegExp('name="revision" value="([^"]+)">\\s*<button name="action" value="'+action+'"'))[1];
const click=(action,revision,headers=auth)=>worker.fetch(new Request(origin+'/setup',{method:'POST',
  headers:{...headers,origin,'content-type':'application/x-www-form-urlencoded'},
  body:new URLSearchParams({action,...(revision?{revision}:{})})}),env);
const event=async(i,extra={})=>{
  assert.equal(await incoming(i,{message_id:i,...extra}),204);
  return events.at(-1).eventId;
};
const item=id=>db.prepare('SELECT * FROM events WHERE id=?').get(id);
const open=(event_id,react=false)=>call('openMessage',{event_id,react});
const defer=event_id=>call('deferMessage',{event_id,revision:1,reason_code:'owner_review'});
const send=event_id=>call('sendMessage',{...options(event_id),revision:1});
const count=(html,label,n)=>assert.match(html,new RegExp('<span>'+label+'</span><strong[^>]*>'+n+'</strong>'));
const snapshot=()=>db.prepare("SELECT * FROM actions WHERE kind='send'").all();

test('signed owner inbox counts all states, separate confirmed eyes, and closes only eligible rows',async()=>{
  const first=await event(1);
  await open(first,true);
  await defer(first);
  const claimed=await event(2);
  await open(claimed);
  const done=await event(3);
  await open(done);
  assert.equal((await send(done)).sent,true);
  const uncertain=await event(4);
  setMock({mode:'timeout',reactionCode:403});
  await open(uncertain,true);
  assert.equal((await send(uncertain)).error,'delivery_unknown');
  const receipts=snapshot();
  for(let i=5;i<=74;i++)await event(i);
  advance(120000);
  const html=await read();
  for(const [label,n] of Object.entries({Unopened:70,Deferred:1,'In progress':1,'Answered or dismissed':1,
    'Delivery unknown':1,'👀 confirmed by Telegram':1,'Oldest pending':'2:00','Occupied slots':'73 / 2048'}))
    count(html,label,n);
  assert.match(html,/48 h · refreshed .* UTC/);
  assert.doesNotMatch(html,new RegExp(first+'|'+claimed+'|'+uncertain));
  assert.doesNotMatch(await read({}),/id="inbox"/);
  const uk=await read(auth,'/setup?lang=uk');
  for(const label of ['Вхідні','Позначити прочитаними','Очистити вхідні'])assert(uk.includes(label));
  const review=token(html,'review_clear');
  assert.equal((await click('mark',review,{})).status,404);
  assert.notEqual((await click('clear',review)).status,303);
  const confirm=await (await click('review_clear',review)).text();
  assert.match(confirm,/Confirm clearing · 71/);
  assert.match(confirm,/Bot 123456.*all chats/);
  assert.match(confirm,/href="\/setup">Cancel/);
  assert(item(first).payload);
  const before=[messages.length,eyes.length,calls.length,events.length];
  const proof=token(confirm,'clear');
  assert.equal((await click('clear',proof)).status,303);
  assert.notEqual((await click('clear',proof)).status,303);
  assert.deepEqual([messages.length,eyes.length,calls.length,events.length],before);
  for(const k of ['payload','route','preview'])assert.equal(item(first)[k],null);
  assert.equal(item(first).work_state,'cleared');
  assert.equal(item(claimed).work_state,'processing');
  assert.equal(item(uncertain).work_state,'unknown');
  assert.deepEqual(snapshot(),receipts);
  count(await read(),'Cleared locally',71);
  assert.equal((await open(first)).error,'event_unavailable');
});

test('local mark is not an open or a reaction, confirmation is bound to its exact set, revision and time',async()=>{
  const a=await event(101),b=await event(102);
  const form=await read();
  const confirm=token(await (await click('review_clear',token(form,'review_clear'))).text(),'clear');
  await open(a);
  await event(103);
  assert.notEqual((await click('clear',confirm)).status,303);
  assert(item(b).payload);
  assert.notEqual((await click('mark')).status,303);
  const proof=token(await read(),'mark');
  advance(300001);
  assert.notEqual((await click('mark',proof)).status,303);
  const current=token(await read(),'mark');
  const before=calls.length;
  assert.equal((await click('mark',current)).status,303);
  assert.equal(calls.length,before);
  assert.equal(item(a).work_state,'processing');
  assert.equal(item(b).work_state,'marked');
  assert(item(b).payload);
  assert.equal(eyes.length+messages.length,0);
  const row=(await diag()).entries.find(r=>r.message_id===102);
  assert.equal(row.opened,false);
  assert.equal(row.processing_status,'marked');
  const marked=await read();
  count(marked,'Marked locally',2);
  assert.doesNotMatch(marked,/value="mark"/);
  assert.notEqual((await click('mark',current)).status,303);
  assert.equal((await open(b)).duplicate,true);
  const clear=await (await click('review_clear',token(marked,'review_clear'))).text();
  assert.equal((await click('clear',token(clear,'clear'))).status,303);
  assert.equal(item(b).payload,null);
  assert(item(a).payload);
});

test('open between preview and SQL write aborts the whole action, inactive subscription cannot mutate',async()=>{
  const a=await event(111),b=await event(112);
  const proof=token(await read(),'mark');
  const batch=DB.batch;
  DB.batch=async function(statements){
    await open(a);
    return batch.call(this,statements);
  };
  try{assert.notEqual((await click('mark',proof)).status,303)}finally{DB.batch=batch}
  assert.equal(item(a).work_state,'processing');
  assert.equal(item(b).work_state,'waiting');
  await save(env,await state(env),{work:null});
  assert.equal((await click('mark',proof)).status,404);
  assert(item(b).payload);
});

test('approved waiting and deferred plain text outlive freshness, stale catch-up cannot react or send',async()=>{
  const a=await event(200),b=await event(201,direct),c=await event(202,{document:{file_id:'sample'}});
  const d=await event(203,{text:'test',has_protected_content:true});
  await open(a);
  await defer(a);
  advance(hour+1);
  assert.deepEqual((await call('getPendingMessages',{})).pending.map(r=>r.event_id),[a,b,c]);
  assert.equal((await diag()).entries.length,0);
  const html=await read();
  count(html,'Expired',1);
  count(html,'Expired before opening',1);
  count(html,'Deferred',1);
  count(html,'Unopened',2);
  assert.equal((await open(d)).error,'event_unavailable');
  const opened=await open(b,true);
  assert.equal(opened.reaction,'stale');
  assert.equal(opened.message.reply_allowed,false);
  assert.equal(opened.message.reply_block_reason,'stale_event');
  assert.equal((await send(b)).sent,false);
  assert.equal((await call('setReactionStatus',{event_id:b,revision:1,state:'working'})).error,'not_eligible');
  assert.equal((await open(a)).revision,2);
  assert.equal(eyes.length+messages.length,0);
  advance(24*hour);
  assert.equal((await call('getPendingMessages',{})).pending.length,3);
  const file=await open(c);
  assert.equal(file.message.attachments[0].kind,'document');
  assert.equal(file.expires,null);
  await event(204);
  assert(item(a).payload);
  count(await read(),'Expired',1);
});

test('exclude before persistence, revoke even after restriction, isolate subscriptions and limit group reads',async()=>{
  env.TELEGRAM_INBOX_GROUPS=group+', invalid';
  await incoming(301);
  await incoming(302,{...direct,chat:{type:'private',id:42},from:{id:42,is_bot:false}});
  assert.equal(db.prepare('SELECT count(*) n FROM events').get().n,0);
  env.TELEGRAM_INBOX_GROUPS=group+', -999';
  const a=await event(303);
  assert.equal((await call('getReplyChain',{event_id:a})).stop,'root');
  env.TELEGRAM_INBOX_GROUPS='-999';
  assert.equal((await open(a)).error,'event_unavailable');
  assert.equal((await call('getReplyChain',{event_id:a})).error,'event_unavailable');
  await post({update_id:304,my_chat_member:{from:{id:777},chat:{type:'supergroup',id:group},
    date:Math.floor(now/1000),new_chat_member:{status:'left'}}});
  assert.equal(item(a).payload,null);
  env.TELEGRAM_INBOX_GROUPS=String(group);
  const b=await event(305);
  delete env.TELEGRAM_INBOX_GROUPS;
  advance(hour+1);
  assert.equal((await open(b)).error,'event_unavailable');
  assert.deepEqual((await call('getPendingMessages',{})).pending,[]);
  await save(env,await state(env),{work:{...work,id:'another',started:now,expires:now+hour}});
  count(await read(),'Unopened',0);
  assert.doesNotMatch(await read(),/value="mark"/);
});

test('pressure is visible beyond the last 64, declines retain no body or routing and never ping',async()=>{
  const a=await event(1000);
  for(let i=1001;i<3040;i+=32)
    await Promise.all(Array.from({length:Math.min(32,3040-i)},(_,n)=>event(i+n)));
  const burst=await Promise.all(Array.from({length:32},(_,n)=>incoming(3040+n)));
  assert.equal(burst.filter(code=>code===204).length,8);
  assert.equal(burst.filter(code=>code===200).length,24);
  assert.equal(events.length,2048);
  assert.equal(await incoming(3072),200);
  assert.equal((await diag()).entries[0].reason,'inbox_full');
  const html=await read();
  count(html,'Occupied slots','2048 / 2048');
  count(html,'Declined at capacity',25);
  count(html,'Unopened',2048);
  assert(item(a).payload);
  const row=db.prepare("SELECT * FROM events WHERE work_state='declined'").get();
  for(const k of ['route','payload','preview'])assert.equal(row[k],null);
  assert.equal((await open(a)).revision,1);
  assert.equal(usage().items,2048);
  assert.match(html,/Inbox full/);
  const proof=token(html,'review_clear');
  const confirm=await (await click('review_clear',proof)).text();
  assert.doesNotMatch(confirm,/value="clear"/);
  assert.equal((await call('dismissMessage',{event_id:a,revision:1})).state,'dismissed');
  assert.equal(usage().items,2047);
  assert.equal(await incoming(3073),204);
  const atLimit=usage();
  console.log('Slot ceiling',atLimit.items,'encrypted bytes',atLimit.bytes);
  const clear=await (await click('review_clear',token(await read(),'review_clear'))).text();
  assert.equal((await click('clear',token(clear,'clear'))).status,303);
  assert.equal(usage().bytes,0);
});

test('recovery batches continue after a gap without admitting a removed group or replaying updates',async()=>{
  const blocked=[];
  for(let i=401;i<=421;i++)blocked.push(await event(i));
  env.TELEGRAM_INBOX_GROUPS='-77777';
  const allowed=[];
  for(let i=422;i<=445;i++)allowed.push(await event(i,{chat:{type:'supergroup',id:-77777}}));
  advance(hour+100);
  assert.equal((await open(blocked[0])).error,'event_unavailable');
  const latest=await event(446,direct);
  for(const ids of [allowed.slice(0,20),allowed.slice(20)]){
    const {pending}=await call('getPendingMessages',{});
    assert.deepEqual(pending.map(r=>r.event_id),ids);
    for(const event_id of ids){
      const opened=await open(event_id);
      assert.equal(opened.message.reply_block_reason,'stale_event');
      await call('dismissMessage',{event_id,revision:opened.revision});
    }
  }
  assert.deepEqual((await call('getPendingMessages',{})).pending,[]);
  assert.equal(item(latest).work_state,'waiting');
  assert.equal(events.length,46);
  assert.equal(eyes.length+messages.length,0);
});

test('a migration does not authorize a new group or an automatic retry there',async()=>{
  const original=globalThis.fetch;
  const plain={chat:{type:'group',id:group},is_topic_message:false,message_thread_id:undefined};
  const a=await event(510,plain);
  await open(a);
  let writes=0;
  try {
    globalThis.fetch=async()=>{
      writes++;
      return Response.json({ok:false,error_code:400,parameters:{migrate_to_chat_id:-99000}},{status:400});
    };
    assert.equal((await send(a)).error,'telegram_rejected');
    assert.equal(writes,1);
  } finally {globalThis.fetch=original}
  const b=await event(511,plain);
  await open(b);
  await incoming(512,{...plain,migrate_to_chat_id:-99000});
  assert.equal((await diag()).entries[0].reason,'invalid_migration');
  env.TELEGRAM_INBOX_GROUPS=group+',-99000';
  await incoming(513,{...plain,migrate_to_chat_id:-99000});
  env.TELEGRAM_INBOX_GROUPS=String(group);
  assert.equal((await send(b)).error,'unauthorized_destination');
  assert.equal(messages.length,0);
});

test('daily triage after 25 and 50 hours preserves unread, deferred and uncertain outcomes across cleanup',async()=>{
  const unread=await event(601,{text:'Daily review'}),later=await event(602,direct);
  await open(later);
  await defer(later);
  const unknown=await event(603);
  await open(unknown);
  setMock({mode:'timeout'});
  assert.equal((await send(unknown)).error,'delivery_unknown');
  const sent=snapshot();
  const before=usage();
  for(const h of [25,25]){
    advance(h*hour);
    await sweep(env,now);
    assert.deepEqual(usage(),before);
    const view=await read();
    count(view,'Unopened',1);
    count(view,'Deferred',1);
    count(view,'Delivery unknown',1);
    const pending=(await call('getPendingMessages',{})).pending;
    assert.deepEqual(pending,[{event_id:unread,expires:null},{event_id:later,expires:null}]);
  }
  const old=await open(unread,true);
  assert.equal(old.message.text,'Daily review');
  assert.equal(old.message.reply_allowed,false);
  assert.equal(old.reaction,'stale');
  assert.equal((await send(unread)).sent,false);
  await call('dismissMessage',{event_id:unread,revision:old.revision});
  assert.equal(item(unread).payload,null);
  assert.equal(usage().items,2);
  const clear=await (await click('review_clear',token(await read(),'review_clear'))).text();
  assert.match(clear,/Confirm clearing · 1/);
  assert.equal((await click('clear',token(clear,'clear'))).status,303);
  assert.equal(usage().items,1);
  assert.equal(item(later).payload,null);
  assert.equal(item(unknown).work_state,'unknown');
  assert.equal(snapshot()[0].k,sent[0].k);
  assert.equal(snapshot()[0].result,sent[0].result);
  assert.equal((await send(unknown)).error,'delivery_unknown');
  assert.equal(eyes.length,0);
  assert.equal(messages.length,1);
});

test('actual encrypted bytes bind before the slot ceiling, including concurrent staging and receipt cleanup',async()=>{
  const text='⚙'.repeat(3900);
  const a=await event(4000,{text});
  const bytes=usage().bytes;
  const n=Math.floor(inboxBytes/bytes);
  assert(n>1 && n<2000);
  for(let i=1;i<n-3;i+=20)
    await Promise.all(Array.from({length:Math.min(20,n-3-i)},(_,j)=>event(4000+i+j,{text})));
  const burst=await Promise.all(Array.from({length:16},(_,i)=>incoming(6000+i,{message_id:6000+i,text})));
  assert(burst.includes(200) && burst.includes(204));
  const full=usage();
  assert(full.bytes<=inboxBytes && full.bytes+bytes>inboxBytes);
  assert.equal(events.length,full.items);
  assert.match(await read(),/blocked by capacity/);
  assert.equal((await open(a)).message.text,text);
  assert.equal((await send(a)).sent,true);
  assert.equal(usage().items,full.items-1);
  await event(6020,{text});
  assert.equal(usage().items,full.items);
  console.log('Byte ceiling',full.bytes,'items',full.items);
});

test('owner can reach older daily mail across stable cursor pages and cannot inject a different scope',async()=>{
  const first=await event(7000);
  for(let i=1;i<=100;i++)await event(7000+i);
  advance(25*hour);
  const page=await read(auth,'/cache');
  assert(!page.includes(first));
  const href=page.match(/href="(\/cache\?before=\d+)"/)[1];
  await event(7101);
  const past=await read(auth,href);
  assert(past.includes(first));
  assert(!past.includes('9999-12-31'));
  assert.match(past,/Until closed/);
  assert(!(await read({},href)).includes(first));
  assert.equal((await worker.fetch(new Request(origin+'/cache?before=-1',{headers:auth}),env)).status,404);
  const result=await worker.fetch(new Request(origin+'/setup',{method:'POST',
    headers:{...auth,origin,'content-type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({action:'cache',event:first})}),env);
  assert.match(await result.text(),/ExampleDuckBot hello/);
  assert.equal(eyes.length+messages.length,0);
});

test('mailbox migration backfills existing envelopes and preserves original expiry, including UTF-8 byte counting',()=>{
  const old=new DatabaseSync(':memory:');
  const migration=name=>readFileSync('plugins/dots-connect/relay/drizzle/'+name+'.sql','utf8');
  try{
    for(const name of ['0000_relay_sql','0001_event_order','0002_work_queue'])old.exec(migration(name));
    old.exec("INSERT INTO events(scope,id,chat,topic,received,expires,status,payload,route) VALUES ('one','a','c','t',1,2,'pending','abc','є')");
    old.exec(migration('0003_mailbox'));
    assert.equal(old.prepare('SELECT expires FROM events').get().expires,2);
    assert.equal(old.prepare('SELECT bytes FROM inbox_usage').get().bytes,5);
    old.exec("UPDATE events SET status='accepted'");
    old.exec("UPDATE events SET work_state='dismissed'");
    assert.equal(old.prepare('SELECT bytes FROM inbox_usage').get().bytes,0);
    assert.equal(old.prepare('SELECT items FROM inbox_usage').get().items,0);
  }finally{old.close()}
});

test('renewing the same native subscription before its 24 h limit preserves daily access, replacement cannot inherit it',async()=>{
  await save(env,await state(env),{work:null});
  const original=globalThis.fetch;
  const url=work.url+'/inbox';
  const subscribe=()=>rpc('events/subscribe',{name:'telegram.message.received',arguments:{channel:'inbox'},
    delivery:{mode:'webhook',url,secret:work.secret}});
  const accepted=[];
  globalThis.fetch=async(u,req)=>{
    if(u!==url)return original(u,req);
    const body=JSON.parse(req.body);
    if(body.type==='verification')return Response.json({challenge:body.challenge});
    accepted.push(body.eventId);
    return new Response(null,{status:204});
  };
  try {
    const sub=await subscribe(),first=(await state(env)).work;
    assert.equal(first.expires-now,24*hour);
    await incoming(9001,{text:'Read tomorrow'});
    advance(23*hour);
    assert.equal((await subscribe()).id,sub.id);
    assert.equal((await state(env)).work.started,first.started);
    advance(2*hour);
    const row=await open(accepted[0],true);
    assert.equal(row.message.text,'Read tomorrow');
    assert.equal(row.reaction,'stale');
    await defer(accepted[0]);
    assert.equal(accepted.length,1);
    assert.equal(messages.length+eyes.length,0);
    advance(23*hour);
    assert.equal((await open(accepted[0])).error,'event_unavailable');
    await subscribe();
    assert.notEqual((await state(env)).work.started,first.started);
    assert.equal((await open(accepted[0])).error,'event_unavailable');
    assert(item(accepted[0]).payload);
  }finally{globalThis.fetch=original}
});

test('WF-1 owner-only admission excludes groups and foreign DMs before storage',async()=>{
  env.TELEGRAM_INBOX_GROUPS='none';
  assert.equal((await call('bridge_status',{})).ownerDmOnly,true);
  await incoming(501);
  await incoming(502,{...direct,from:{id:111,is_bot:false}});
  assert.equal(usage().items,0);
  assert.equal(events.length,0);
  await incoming(503,{...direct,text:'Reply OK'});
  assert.equal(events.length,1);
  assert.equal(usage().items,1);
});
