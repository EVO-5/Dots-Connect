import {test,assert,pilot,env,auth,seed,reset,save,state,work,db,events,eyes,messages,rpc,target,secret,owner,direct} from './fixture.mjs';
import {groupUpdates} from '../plugins/dots-connect/relay/dist/server/schema.js';
const original=globalThis.fetch;
const site=(path='/setup',options={})=>pilot.fetch(new Request(env.SITE_ORIGIN+path,{headers:auth,...options}),env);
const call=(name,args={})=>rpc('tools/call',{name,arguments:args},auth,pilot);
const card=()=>call('bridge_owner_card',{view:'onboarding'});
const step=(action,c)=>call('bridge_owner_step',{action,revision:c._meta.revision});
const incoming=(id,extra=direct)=>pilot.fetch(new Request(target,{method:'POST',
  headers:{'content-type':'application/json','X-Telegram-Bot-Api-Secret-Token':secret},
  body:JSON.stringify({update_id:id,message:{message_id:123,date:Math.floor(Date.now()/1000),
    from:{id:777,is_bot:false},text:'Reply OK',...extra}})}),env);
const token=env.TELEGRAM_BOT_TOKEN;
let url,types,sets;
test.beforeEach(()=>{
  reset();eyes.length=events.length=messages.length=0;
  env.TELEGRAM_INBOX_GROUPS='none';env.TELEGRAM_BOT_TOKEN=token;
  url=target;types=groupUpdates;sets=[];
  globalThis.fetch=async(u,r)=>{
    if(u===target || u.endsWith('/setup-probe'))return pilot.fetch(new Request(u,r),env);
    if(types===null && u.endsWith("/getWebhookInfo"))throw Error("timeout");
    if(u.endsWith('/getWebhookInfo'))return Response.json({ok:true,result:{url,allowed_updates:types,pending_update_count:7}});
    if(u.endsWith('/setWebhook')){const body=JSON.parse(r.body);sets.push(body);url=body.url;return Response.json({ok:true,result:true})}
    return original(u,r);
  };
});
test.afterEach(()=>{globalThis.fetch=original});
test('active pilot refuses missing and changed policy even on cold request',async()=>{
  await save(env,{},{...seed,work});
  for(const v of [undefined,'-100','', 'all']){
    const src={...env};if(v===undefined)delete src.TELEGRAM_INBOX_GROUPS;else src.TELEGRAM_INBOX_GROUPS=v;
    const response=await pilot.fetch(new Request(target,{method:'POST',headers:{'content-type':'application/json','X-Telegram-Bot-Api-Secret-Token':secret},
      body:JSON.stringify({update_id:45,message:{message_id:31,chat:{id:-100,type:'supergroup'},from:{id:123,is_bot:false},date:Math.floor(Date.now()/1000),text:'blocked'}})}),src);
    assert.equal(response.status,503);
  }
  assert.equal((await incoming(46,{chat:{id:-100,type:'supergroup'}})).status,204);
  assert.equal(db.prepare('SELECT count(*) n FROM events').get().n,0);
  assert.equal(events.length,0);
  assert.equal((await incoming(47)).status,204);
  assert.equal(events.length,1);
});
test('partial and foreign hooks block resume and new events, recover without catch-up',async()=>{
  await save(env,{},{...seed,work});
  for(const [dest,t] of [[target,['message']],['https://other.example.test',groupUpdates]]){
    url=dest;types=t;
    assert.equal((await incoming(1)).status,503);
    assert((await card()).isError);
    assert.match(await (await site()).text(),/Partial webhook/);
    assert.equal(events.length,0);
  }
  url=target;
  assert.equal((await incoming(2)).status,204);
  assert.equal(events.length,1);
});
for(const action of ['connect','replace','keep'])test('pilot widget only, no discard: '+action,async()=>{
  url=action==='connect'?'':action==='replace'?'https://old.example.test':target;
  const old=url;
  const {tools}=await rpc('tools/list',{},auth,pilot);
  const method=tools.find(t=>t.name==='bridge_owner_step');
  assert.deepEqual(method._meta.ui.visibility,['app']);
  assert(!method.inputSchema.properties.action.enum.some(x=>x.endsWith('_fresh')));
  const initial=await card();
  assert(!initial.structuredContent.siteApproval);
  assert.match(await (await site()).text(),/Blocked without the widget/);
  const post=action=>site('/setup',{method:'POST',headers:{...auth,origin:env.SITE_ORIGIN,'content-type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({action,revision:initial._meta.revision})});
  assert.equal((await post('verify')).status,404);
  assert.equal((await post('upgrade')).status,404);
  assert.equal((await post('check')).status,200);
  let review=await step('verify',initial);
  assert.equal(review.structuredContent.step,action);
  assert(!review._meta.freshRevision && !review.structuredContent.siteApproval);
  assert.equal((await post(action)).status,404);
  if(action!=='keep')assert((await step(action+'_fresh',review)).isError);
  assert.equal((await step('cancel',review)).structuredContent.step,'cancelled');
  assert.equal(url,old);assert.equal(sets.length,0);
  review=await step('verify',await card());
  const paired=await step(action,review);
  assert.equal(paired.structuredContent.step,'pair');
  assert.equal(sets.length,action==='keep'?0:1);
  for(const body of sets)assert.equal(body.drop_pending_updates,false);
  types=['message'];
  assert((await card()).isError);
  assert.match(await (await site()).text(),/Partial webhook/);
  assert(!(await state(env)).telegramOwner);
});
test('cleared pending state expires stale browser hint',async()=>{
  delete env.TELEGRAM_BOT_TOKEN;
  const hint=check_deployment=>call('bridge_owner_card',{view:'onboarding',check_deployment});
  await hint(true);
  const cookie='__Host-relay-pending=1';
  await hint(false);
  await site('/setup?check=saved',{headers:{...auth,cookie}});
  const response=await site('/setup',{headers:{...auth,cookie}});
  assert.match(response.headers.get('set-cookie'),/Max-Age=0/);
  assert.match(await response.text(),/id="key"/);
});
for(const [text,quote,expected] of [['hello',true,'reply_mismatch'],['OK',false,'reply_mismatch'],['OK',true,'reply_accepted']])
test('receipt requires exact text and original explicit reply, never native proof '+text+' '+quote,async()=>{
  await save(env,{},{...seed,work});await incoming(88);
  const event_id=events[0].eventId;
  const {revision}= (await call('openMessage',{event_id})).structuredContent;
  const result=await call('sendMessage',{event_id,revision,idempotency_key:'test_'+event_id,text,...(quote?{reply_parameters:{message_id:123}}:{})});
  assert.equal(result.structuredContent.sent,true);
  const status=(await call('bridge_status')).structuredContent;
  assert.equal(status.privateTest,expected);
  assert.equal(status.workStatus.run,'unknown');
  assert.equal(status.deliveryVerified,false);
  if(expected==='reply_mismatch')assert.match(await (await site()).text(),/Test unverified/);
});

const action=async(name,args)=>(await call(name,args)).structuredContent;
for(const kind of ['foreign','partial','unknown'])test('transport changes after open: '+kind,async()=>{
  await save(env,{},{...seed,work});await incoming(91);
  const event_id=events[0].eventId;
  const {revision}=await action('openMessage',{event_id});
  const route={event_id,revision};
  const args={...route,text:'OK',idempotency_key:'reply',reply_parameters:{message_id:123}};
  if(kind==='foreign')url='https://other.example.test';
  else types=kind==='partial'?['message']:null;
  for(const [name,a] of [
    ['sendMessage',args],
    ['sendRichMessage',{...route,idempotency_key:'rich',heading:'Hi',paragraph:'News'}],
    ['sendMedia',{...route,reply_parameters:{message_id:123},idempotency_key:'media',kind:'document',filename:'sample.pdf',base64:btoa('sample')}],
    ['setReactionStatus',{...route,state:'working'}]
  ])assert.equal((await action(name,a)).error,'transport_unverified',name);
  assert.equal(eyes.length+messages.length,0);
  url=target;types=groupUpdates;
  const send=()=>action('sendMessage',args);
  await Promise.all([send(),send()]);
  assert.equal(messages.length,1);
  types=null;
  assert((await send()).duplicate);
  assert.equal(messages.length,1);
});
test('opening reaction and standalone write recheck, preserve receipts',async()=>{
  await save(env,{},{...seed,work});await incoming(92);
  const event_id=events[0].eventId;
  const open=()=>action('openMessage',{event_id,react:true});
  url='';
  assert.equal((await open()).error,'transport_unverified');
  assert.equal(eyes.length,0);
  url=target;
  assert.equal((await open()).reaction,'applied');
  const {destination_id}=(await action('listDestinations',{})).destinations[0];
  const send=()=>action('sendMessage',{destination_id,idempotency_key:'standalone',text:'Hi'});
  types=null;
  assert.equal((await send()).error,'transport_unverified');
  types=groupUpdates;
  assert((await send()).sent);
  types=null;
  assert((await send()).duplicate);
  assert.equal(messages.length,1);
});
