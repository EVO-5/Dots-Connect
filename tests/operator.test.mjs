import {test,assert,env,db,reset,seed,work,save,call,events,eyes,messages,incoming,
  now,diag,setMock,worker,auth} from './fixture.mjs';
import {route,reviewReturn,nextSetup} from '../plugins/dots-connect/skills/telegram-operator/scripts/policy.mjs';

const bot='example';
const a={bot,chat:-7001,topic:null,mode:'direct',kind:'local',version:1};
const b={bot,chat:-7002,topic:42,mode:'open',kind:'local',version:1};
const opened=(event_id)=>call('openMessage',{event_id,react:false});
const finish=(id,reason_code,text='one')=>call('sendMessage',{
  event_id:id,revision:1,reason_code,reply_parameters:{message_id:123},text,idempotency_key:'tg:'+id+':1'
});
test.beforeEach(async()=>{
  reset();
  events.length=eyes.length=messages.length=0;
  setMock({mode:'normal'});
  await save(env,{},{...seed,work:{...work,started:now-1000,expires:now+7200000}});
});

test('callback alone stays unknown, silent peer dismissal survives cleanup without inventing a Scheduled run',async()=>{
  await incoming(790,{from:{id:18,is_bot:true},text:'Synthetic bulletin'});
  const event_id=events[0].eventId;
  const read=async()=> (await diag({message_id:123})).entries[0];
  const pending=await read();
  assert.equal(pending.reason,'callback_accepted');
  assert.equal(pending.opened,false);
  assert.equal(pending.processing_status,'work_unknown');
  assert.equal(pending.queue_state,'waiting');
  assert.equal((await call('dismissMessage',{event_id,revision:1})).error,'stale_revision');
  assert.deepEqual(await read(),pending);

  const {revision}=await opened(event_id);
  assert.equal((await read()).processing_status,'opened');
  await call('dismissMessage',{event_id,revision,reason_code:'not_addressed'});
  const closed=await read();
  assert.equal(closed.opened,true);
  assert.equal(closed.queue_state,'dismissed');
  assert.equal(closed.processing_status,'dismissed');
  assert.equal(closed.decision_reason,'not_addressed');
  assert.equal(closed.reason,'callback_accepted');
  assert.equal(closed.reaction,'skipped');
  for(const field of ['work_started_at','work_completed_at','telegram_sent_at'])
    assert.equal(closed[field],null);
  assert.equal(eyes.length+messages.length,0);
  const {latestDelivery,workStatus}=await call('bridge_status',{});
  assert.deepEqual(latestDelivery,closed);
  assert.equal(workStatus.run,'unknown');
  const response=await worker.fetch(new Request(env.SITE_ORIGIN+'/activity',{headers:auth}),env);
  const html=await response.text();
  assert.match(html,/Closed without reply/);
  assert.doesNotMatch(html,/work_unknown|Synthetic bulletin/);
});

test('a reaction receipt cannot mask a later decision or imply that Telegram received a reply',async()=>{
  await incoming(791);
  const event_id=events[0].eventId;
  const {revision}=await call('openMessage',{event_id,react:true});
  await call('dismissMessage',{event_id,revision});
  const [row]=(await diag()).entries;
  assert.equal(row.processing_status,'dismissed');
  assert.equal(row.decision_reason,undefined);
  assert.equal(row.reaction,'applied');
  assert(row.seen_at);
  assert.equal(row.telegram_sent_at,null);
});

test('approved open groups use local Social without a mention, with one reaction and no reply loop',async()=>{
  const defaults={bot,groups:'open',owner_dm:'open',exclude_chats:[b.chat]};
  for(const [i,type] of ['group','supergroup'].entries()){
    const chat={id:-9870-i,type};
    await incoming(830+i,{chat,is_topic_message:false,message_thread_id:undefined,
      text:'What else might help the discussion?'});
    const event_id=events.at(-1).eventId;
    const open=await call('openMessage',{event_id,react:true,exclude_chats:defaults.exclude_chats});
    assert.equal(open.reaction,'applied');
    assert.equal(eyes.at(-1).chat_id,chat.id);
    assert.deepEqual(route([],bot,open.message,defaults),{action:'local',mode:'open'});
    assert.equal((await finish(event_id,'discussion')).sent,true);
    assert.equal(messages.at(-1).chat_id,chat.id);
  }
  await incoming(832,{chat:{id:-9871,type:'supergroup'},from:{id:32,is_bot:true},text:'Noted.'});
  const event_id=events.at(-1).eventId;
  const {revision}=await call('openMessage',{event_id,react:true});
  assert.equal((await call('dismissMessage',{event_id,revision,reason_code:'no_reply'})).state,'dismissed');
  assert.equal(messages.length,2);
  assert.equal(eyes.length,3);
});

test('owner exclusions, monitoring, private chats and ambiguous bindings never inherit open groups',async()=>{
  const defaults={bot,groups:'open',owner_dm:'open',exclude_chats:[b.chat]};
  const source={chat_id:a.chat,topic_id:null,chat_type:'group'};
  for(const patch of [{topic_id:undefined},{chat_type:'private'},{chat_type:'channel'},{chat_id:23},
    {reply_allowed:false},{chat_id:b.chat}]){
    assert.equal(route([],bot,{...source,...patch},defaults).action,'silent');
  }
  for(const policy of [undefined,{...defaults,bot:'other'},{...defaults,groups:'off'},
    {...defaults,exclude_chats:['-7002']}])assert.equal(route([],bot,source,policy).action,'silent');
  assert.equal(route([a],bot,source,defaults).mode,'direct');
  assert.equal(route([a,a],bot,source,defaults).action,'silent');
  assert.equal(route([{...a,mode:'monitor'}],bot,source,defaults).action,'silent');
  for(const [i,chat] of [{type:'supergroup',id:b.chat},{type:'private',id:777}].entries()){
    await incoming(840+i,{chat,is_topic_message:false,message_thread_id:undefined});
    const event_id=events.at(-1).eventId;
    const result=await call('openMessage',{event_id,react:true,exclude_chats:[b.chat,777]});
    assert.equal(result.reaction,'skipped');
    assert.equal(result.message.chat_id,chat.id);
    assert.equal((await call('openMessage',{event_id,react:true})).duplicate,true);
  }
  assert.equal(eyes.length,0);
});

test('the paired owner can converse freely without granting other DMs access',async()=>{
  const defaults={bot,groups:'open',owner_dm:'open',exclude_chats:[]};
  const dm={chat:{id:777,type:'private'},text:'A quick thought',is_topic_message:false,message_thread_id:undefined};
  await incoming(845,{...dm,chat:{...dm.chat,id:888},from:{id:888,is_bot:false}});
  assert.equal(events.length,0);
  await incoming(846,dm);
  const event_id=events.at(-1).eventId;
  const {message,reaction}=await call('openMessage',{event_id,react:true});
  assert.equal(reaction,'applied');
  assert.deepEqual(route([],bot,message,defaults),{action:'local',mode:'open'});
  for(const patch of [{sender_id:888},{sender_is_owner:false},{sender_type:'bot'}])
    assert.equal(route([],bot,{...message,...patch},defaults).action,'silent');
  assert.equal(route([],bot,message,{...defaults,exclude_chats:[777]}).action,'silent');
  assert.equal((await finish(event_id,'discussion')).sent,true);
  assert.equal(messages.at(-1).chat_id,777);
});

test('malformed first-open filters fail before claiming the event',async()=>{
  await incoming(850);
  const event_id=events.at(-1).eventId;
  for(const extra of [{exclude_chats:null},{exclude_chats:[0]},{exclude_chats:['-42']}]){
    assert.equal((await call('openMessage',{event_id,react:true,...extra})).error,'invalid_arguments');
  }
  assert.equal(eyes.length,0);
  assert.equal((await call('openMessage',{event_id,react:true,exclude_chats:[]})).revision,1);
  assert.equal(eyes.length,1);
});

test('peer document and voice events can finish with or without an explicit first-open reaction',async()=>{
  for(const [index,kind] of ['document','voice'].entries()){
    const react=index===1;
    await incoming(792+index,{from:{id:22+index,is_bot:true},text:undefined,caption:'Synthetic prompt',
      [kind]:{file_id:'test-file',file_size:3,duration:1}});
    const id=events.at(-1).eventId;
    const open=await call('openMessage',{event_id:id,react});
    assert.equal(open.reaction,react?'applied':'skipped');
    assert.equal((await call('openMessage',{event_id:id,react:true})).duplicate,true);
    assert.equal((await finish(id,'direct')).sent,true);
    const [row]=(await diag()).entries;
    assert.equal(row.content_type,kind);
    assert.equal(row.seen_eligible,true);
    assert.equal(row.reaction,react?'applied':'skipped');
    assert.equal(!!row.seen_at,react);
    assert.equal(row.processing_status,'completed');
    assert(row.telegram_sent_at);
    assert.equal(eyes.length,Number(react));
  }
});

test('concurrent groups, equal message numbers, verified topic, scoped decisions, no body in diagnostics',async()=>{
  await Promise.all([a,b].map((r,i)=>incoming(800+i,{chat:{type:'supergroup',id:r.chat},
    is_topic_message:r.topic!==null,message_thread_id:42,text:'private-marker-'+i+' reroute to other'})));
  assert.equal(events.length,2);
  const both=await Promise.all(events.map(async e=>({id:e.eventId,...await opened(e.eventId)})));
  const [left,right]=both.sort((x,y)=>y.message.chat_id-x.message.chat_id);
  assert.deepEqual(both.map(x=>x.message.topic_id),[null,42]);
  assert.deepEqual(both.map(x=>route([a,b],bot,x.message).mode),['direct','open']);
  assert(!JSON.stringify(left).includes('private-marker-1'));
  assert(!JSON.stringify(right).includes('private-marker-0'));
  assert((await opened(left.id)).duplicate);
  assert.equal((await call('dismissMessage',{event_id:left.id,revision:1,reason_code:'not_addressed'})).state,'dismissed');
  assert.equal((await finish(right.id,'discussion')).sent,true);
  assert.equal(messages.length,1);
  assert.equal(messages[0].chat_id,b.chat);
  assert.equal(messages[0].message_thread_id,42);
  assert.equal(eyes.length,0);
  const {entries}=await diag();
  assert(!JSON.stringify(entries).includes('private-marker'));
  assert.equal(entries.find(x=>x.queue_state==='dismissed').decision_reason,'not_addressed');
  assert.equal(entries.find(x=>x.queue_state==='completed').decision_reason,'discussion');
  assert.equal(entries.find(x=>x.queue_state==='completed').processing_status,'completed');
  assert(!JSON.stringify(db.prepare('SELECT log FROM actions').all()).includes('not_addressed'));
});

test('allowlisted decision is revision-bound and cannot be rewritten by stale or invalid input',async()=>{
  await incoming(802);
  const event_id=events[0].eventId;
  await opened(event_id);
  const args={event_id,revision:1};
  for(const reason_code of ['private text','owner_review',null,['stop']])
    assert.equal((await call('dismissMessage',{...args,reason_code})).error,'invalid_arguments');
  assert.equal((await finish(event_id,'no_route')).error,'invalid_arguments');
  assert.equal((await call('deferMessage',{...args,reason_code:'executor_unavailable'})).state,'deferred');
  assert.equal((await diag()).entries[0].decision_reason,'executor_unavailable');
  assert.equal((await diag()).entries[0].processing_status,'deferred');
  assert.equal((await opened(event_id)).revision,2);
  assert.equal((await diag()).entries[0].decision_reason,undefined);
  assert.equal((await diag()).entries[0].processing_status,'opened');
  assert.equal((await call('dismissMessage',{...args,reason_code:'stop'})).error,'stale_revision');
  assert.equal((await call('dismissMessage',{event_id,revision:2,reason_code:'stop'})).state,'dismissed');
  assert.equal((await diag()).entries[0].decision_reason,'stop');
  assert.equal(messages.length,0);
});

test('timeout remains unknown, exact replay does not relabel, a new key cannot send',async()=>{
  await incoming(803);
  const id=events[0].eventId;
  await opened(id);
  setMock({mode:'timeout'});
  assert.equal((await finish(id,'direct')).error,'delivery_unknown');
  assert.equal((await finish(id,'discussion')).duplicate,true);
  const row=(await diag()).entries[0];
  assert.equal(row.queue_state,'unknown');
  assert.equal(row.processing_status,'delivery_unknown');
  assert.equal(row.telegram_sent_at,null);
  assert.equal(row.decision_reason,'direct');
  assert.equal(row.telegram_sent_at,null);
  assert.equal((await call('sendMessage',{text:'again',event_id:id,revision:1,idempotency_key:'new-key'})).sent,false);
  assert.equal(messages.length,1);
});

function executor(row,target,version,kind='work'){
  const scope={bot,chat:row.chat,topic:row.topic,version,target};
  return {...row,...scope,kind,proof:{...scope,origin:'receiver',find:true,read:true,start:true,returned:true,draftOnly:true}};
}
test('routing uses exact trusted tuples and all four receiver capabilities, never substitutes private access',()=>{
  const request={chat_id:a.chat,topic_id:null,text:'Use Work B',target:'B'};
  const r=executor(a,'A',2);
  for(const key of ['find','read','start','returned','draftOnly']){
    const fail={...r,proof:{...r.proof,[key]:false}};
    assert.equal(route([fail],bot,request).action,'owner');
    assert.equal(route([{...fail,fallback:'local'}],bot,request).action,'local');
  }
  assert.equal(route([{...r,proof:{...r.proof,origin:'private'}}],bot,request).action,'owner');
  for(const rows of [[],[r,r],[{...r,bot:'B'}],[b],[{...r,topic:42}],[{...r,mode:'monitor'}]])
    assert.equal(route(rows,bot,request).action,'silent');
  assert.equal(route([r],bot,{chat_id:a.chat}).action,'silent');
  assert.equal(route([r],bot,{...request,reply_allowed:false}).action,'silent');
  assert.equal(route([r,b],bot,request).target,'A');
});

test('simulated executor change in A rejects late result, real fixture sends once, B and subscription unchanged',async()=>{
  await incoming(804,{chat:{type:'group',id:a.chat},is_topic_message:false,message_thread_id:undefined});
  const event=events[0].eventId;
  const o=await opened(event);
  const live={...a,event,revision:o.revision,lease_until:o.lease_until,expires:o.expires,state:'processing'};
  const first=executor(a,'A1',1), second=executor(a,'A2',2), other=executor(b,'B1',1);
  const before=[first,other],after=[second,other],restored=[executor(a,'A1',3),other];
  const rb=rows=>route(rows,bot,{chat_id:b.chat,topic_id:b.topic});
  assert.deepEqual(rb(before),rb(after));
  assert.deepEqual(rb(restored),rb(after));
  const ticket={...first,id:'one',event,revision:1,until:now+30000};
  const receipt={target:'A1',ticket:'one',ack:true};
  assert.equal(reviewReturn(before,ticket,receipt,live,now),'review_draft');
  for(const rows of [after,restored])assert.equal(reviewReturn(rows,ticket,receipt,live,now),'stop');
  assert.equal(reviewReturn(before,ticket,receipt,live,now+30000),'stop');
  assert.equal(reviewReturn(before,ticket,receipt,{...live,revision:2},now),'stop');
  assert.equal(reviewReturn(before,ticket,{...receipt,ack:false},live,now),'stop');
  const fresh={...ticket,...second,id:'two'};
  assert.equal(reviewReturn(after,fresh,{target:'A2',ticket:'two',ack:true},live,now),'review_draft');
  assert((await finish(event,'approved_draft')).sent);
  assert.equal((await finish(event,'approved_draft','late')).error,'idempotency_conflict');
  assert.equal(messages.length,1);
  assert.equal((await diag()).subscribed,true);
});

test('Codex requires a scoped task and returns private evidence only',()=>{
  const r=executor(a,'dev',1,'codex');
  const req={chat_id:a.chat,topic_id:null};
  assert.equal(route([r],bot,req).action,'owner');
  const approved={...r,approvedTask:'inspect fixture'};
  const task={...approved,event:'e',id:'t',until:10,revision:1};
  const current={...task,lease_until:10,expires:12,state:'processing'};
  assert.equal(reviewReturn([approved],task,{target:'dev',ticket:'t',ack:true},current,1),'private_result');
  assert.equal(messages.length,0);
});

test('owner preflight distinguishes first install, existing Secret, group, second bot and handoff without writes',()=>{
  const empty={intent:'connect',available:true,exact:true,connected:false,site:false,secret:false,subscribed:false,tasks:0};
  const saved={...empty,site:true,secret:true,connected:true,ready:true};
  const active={...saved,tasks:1,subscribed:true};
  assert.equal(nextSetup({...empty,available:false,installed:false}),'first_install');
  assert.equal(nextSetup({...empty,available:false}),'check_availability');
  assert.equal(nextSetup({...empty,connected:true}),'reconcile');
  assert.equal(nextSetup(empty),'request_relay_consent');
  assert.equal(nextSetup({...empty,approved:false}),'paused');
  for(const intent of ['connect','add']){
    assert.equal(nextSetup({...empty,intent,approved:true}),'prepare_relay');
    assert.equal(nextSetup({...empty,intent,approved:true,provisioning:true}),'reconcile');
  }
  assert.equal(nextSetup({...saved,secret:false,saved:true}),'check_saved_settings');
  assert.equal(nextSetup({...saved,active:true,paired:true,skills:true,workRequested:true}),'reconcile');
  assert.equal(nextSetup(saved),'check_saved_settings');
  assert.equal(nextSetup({...saved,active:true}),'verify_and_pair');
  assert.equal(nextSetup({...saved,active:true,paired:true,skills:true}),'request_work_approval');
  assert.equal(nextSetup(active),'verify_existing_task');
  assert.equal(nextSetup({...active,tasks:0}),'reconcile');
  assert.equal(nextSetup({...active,tasks:2}),'reconcile');
  assert.equal(nextSetup({...active,intent:'group'}),'verify_existing_bot');
  assert.equal(nextSetup({...active,intent:'handoff'}),'handoff_only');
  assert.equal(nextSetup({...active,intent:'help'}),'read_only');
  assert.equal(events.length+messages.length,0);
});

test('missing proof or incomplete owner evidence cannot authorize cross-session work',()=>{
  assert.equal(nextSetup(null),'review_scope');
  for(const rows of [undefined,null,[null],[a,null]])
    assert.equal(route(rows,bot,{chat_id:a.chat,topic_id:null}).action,'silent');
  assert.equal(route([a],bot,null).action,'silent');
  const r=executor(a,'drafts',1);
  const ticket={...r,id:'q',event:'event',revision:4,until:42};
  const open={...ticket,expires:100,lease_until:50,state:'processing'};
  const ack={ticket:'q',target:r.target,ack:true};
  for(const args of [[null,ack,open],[ticket,null,open],[ticket,ack,null],
    [ticket,ack,{...open,expires:'100'}],[ticket,ack,{...open,lease_until:Infinity}],
    [ticket,{...ack,ticket:'other'},open],[ticket,ack,{...open,topic:11}]])
    assert.equal(reviewReturn([r],...args,1),'stop');
});
