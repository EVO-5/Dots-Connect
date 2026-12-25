import test from 'node:test';
import {createHmac} from 'node:crypto';
// Every network call is intercepted. Fixtures contain no live credentials.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const dir = resolve('plugins/dots-connect/relay/dist/server');
const {default:pilot,createRelay} = await import(pathToFileURL(dir+'/index.js'));
export {pilot};
const worker=createRelay(false);
const {derive,save,state,loadRecord} = await import(pathToFileURL(dir+'/store.js'));
import {DB,db,reset,snapshot,totals} from './database.mjs';
let fileDownloads=0,profileMode='none';
const bot=123456,owner='test-owner',group=-10101,topic=27;
const env={SITE_ORIGIN:'https://relay.example.test',DB,OWNER_EMAIL:'owner@example.test',
  TELEGRAM_BOT_TOKEN:bot+':'+crypto.randomUUID()};
const messages=[],events=[],calls=[],eyes=[],order=[];
let reactionCode=200;
let status='member',canPost=true,mode='normal';
const target=env.SITE_ORIGIN+'/telegram/'+(await derive(env,'endpoint')).slice(0,32);
const secret=await derive(env,'webhook');
const work={id:'sub_fixture',url:'https://connectors.api.openai.com/test',secret:'whsec_'+btoa(crypto.randomUUID()),
  started:Date.now()-3000,expires:Date.now()+500000,verified:Date.now()+500000};
globalThis.fetch=async(url,req)=>{
  if(url.startsWith('https://api.telegram.org/file/bot'+env.TELEGRAM_BOT_TOKEN+'/')) {
    fileDownloads++;
    assert.equal(req.redirect,'manual');
    if (profileMode==='redirect') return new Response(null,{status:302,headers:{location:'https://example.invalid/'}});
    return new Response(fileBytes);
  }
  const form=req.body instanceof FormData;
  const a=form?Object.fromEntries(req.body):JSON.parse(req.body);
  if(form){
    assert.equal(req.headers?.['Content-Type'],undefined);
    for(const field of ['chat_id','message_thread_id','reply_parameters','caption_entities'])
      if(field in a)a[field]=JSON.parse(a[field]);
  }
  if (url===work.url) {
    const h=req.headers;
    const signature=createHmac('sha256',Buffer.from(work.secret.slice(6),'base64'))
      .update([h['webhook-id'],h['webhook-timestamp'],req.body].join('.')).digest('base64');
    assert(h['webhook-signature'].split(' ').includes('v1,'+signature));
    assert.equal(a.eventId,h['webhook-id']);
    assert.equal(req.headers['X-MCP-Subscription-Id'],work.id);
    assert.deepEqual(a.data,{channel:'inbox',event_id:a.eventId});
    assert(Buffer.byteLength(req.body)<=512);
    order.push('work');events.push(a); return mock(req);
  }
  assert(url.startsWith('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/'));
  const method=url.split('/').at(-1);
  calls.push(method);
  const yes=result=>Response.json({ok:true,result});
  if(method==='setMessageReaction'){
    eyes.push(a);order.push('eyes');
    if(reactionCode===0) return new Promise(()=>{});
    if(reactionCode!==200)return Response.json({ok:false,error_code:reactionCode},{status:reactionCode});
    return yes(true);
  }
  if (method==='getMe') return yes({id:bot,can_join_groups:true,can_read_all_group_messages:privacy,username:'ExampleDuckBot',first_name:'Duck',is_bot:true});
  if (method==='getMyName') return yes({name:'Profile <duck>'});
  if (method==='getMyDescription') return yes({description:'Hidden '+env.TELEGRAM_BOT_TOKEN});
  if (method==='getMyShortDescription') return yes({short_description:'A friendly bot'});
  if (method==='getMyCommands') return yes([{command:'help',description:'Get help'}]);
  if (method==='getMyDefaultAdministratorRights') return yes({can_pin_messages:!a.for_channels});
  if (method==='getWebhookInfo') return yes({url:target,allowed_updates:allowed,max_connections:3,pending_update_count:7});
  if (method==='setWebhook') { config=a; allowed=a.allowed_updates;return yes(true); }
  if (method==='getUserProfilePhotos') {
    assert.deepEqual(a,{user_id:bot,limit:1});
    if (profileMode==='failure') throw Error('network');
    return yes(['photo','redirect'].includes(profileMode) ? {total_count:1,photos:[[
      {width:640,file_id:'large',file_size:160000},{width:160,file_id:'avatar',file_unique_id:'same'}]]}
      : {total_count:0,photos:[]});
  }
  if (method==='getChat' && a.chat_id===bot && profileMode==='chat')
    return yes({id:bot,type:'private',photo:{small_file_id:'avatar',small_file_unique_id:'same'}});
  if (method==='getFile' && a.file_id==='avatar') return yes({file_id:'rotated',file_unique_id:'same',file_path:'photos/test.jpg'});
  if (method==='getFile') return yes({file_id:a.file_id,file_size:fileSize,file_path:filePath});
  if (method==='getChat') return yes({id:a.chat_id==='@examplegroup'?group:a.chat_id,title:'Demo',type:'supergroup',
    is_forum:true,permissions:{can_send_messages:canPost}});
  if (method==='getChatMember') {
    assert.equal(a.user_id,bot);
    return yes({status:a.chat_id===group?status:'left',user:{id:bot,is_bot:true},is_member:true,can_send_messages:canPost});
  }
  if (['sendMessage','sendRichMessage','sendPhoto','sendAudio','sendDocument','sendVideo','sendVoice'].includes(method)) {
    messages.push(a);
    if (mode==='timeout') throw Error('timeout');
    if (mode==='denied') return Response.json({ok:false,error_code:403},{status:403});
    return yes({chat:{id:a.chat_id},message_id:messages.length});
  }
  throw Error('Unexpected network operation');
};
const json={'content-type':'application/json'};
const auth={...json,'oai-authenticated-user-id':owner,'oai-authenticated-user-email':env.OWNER_EMAIL};
async function rpc(method,params,h=auth,server=worker) {
  const req=new Request(env.SITE_ORIGIN+'/mcp',{method:'POST',headers:h,body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
  const r=await server.fetch(req,env);
  if(r.status!==200) return r.status;
  const v=await r.json(); assert(!v.error);return v.result;
}
async function call(name,args,h) {
  const r=await rpc('tools/call',{name,arguments:args},h);
  if(typeof r==='number')return r;
  assert.equal(!!r.isError,!!r.structuredContent.error);
  return r.structuredContent;
}
const seen=event_id=>call('openMessage',{event_id,react:true});
// Inspect the stored projection separately from the public callback contract.
export async function summary(event){
  const {ownerCached}=await import(pathToFileURL(dir+'/retrieval.js'));
  return (await ownerCached(env,owner,event.eventId)).cached.summary;
}
// Run the normal open-then-reply flow in routing tests. Raw call() bypasses
// this helper for wire-contract, stale revision, replay and concurrency tests.
export async function respond(name,a,h) {
  if(a.event_id && !a.revision && !h){
    const opened=await call('openMessage',{event_id:a.event_id});
    a={...a,revision:opened.revision??1};
  }
  return call(name,a,h);
}
const send=a=>respond('sendMessage',a);
const list=(a={})=>call('listDestinations',a);
async function incoming(update_id,extra={},token=secret) {
  const message={chat:{type:'supergroup',id:group},from:{id:777,is_bot:false},date:Math.floor(Date.now()/1000),
    message_id:123,text:'@ExampleDuckBot hello',is_topic_message:true,message_thread_id:topic,...extra};
  const req=new Request(target,{method:'POST',headers:{...json,'X-Telegram-Bot-Api-Secret-Token':token},
    body:JSON.stringify({message,update_id})});
  return (await worker.fetch(req,env)).status;
}
const seed={owner,botId:bot,telegramOwner:777,connected:true};
await save(env,{},{...seed,work});
let now=Date.now(),code=204,after=null,mutate;
Date.now=()=>now;
const headers=[];
async function mock(req) {
 headers.push(req.headers);
 if (mutate) await mutate();
 if(code==='timeout')throw new DOMException('raw error must be hidden','TimeoutError');
 if(code==='network')throw Error(work.url);
 return new Response(null,{status:code,headers:after?{'Retry-After':after}:{}});
}
const diag=(a={},h)=>call('bridge_diagnostics',a,h);
const latest=async()=>(await diag()).entries[0];
import {groupUpdates} from '../plugins/dots-connect/relay/dist/server/schema.js';
let allowed=groupUpdates,config,privacy=false,fileSize=3,fileBytes='abc',filePath='photos/a.jpg';
const direct={chat:{type:'private',id:777},is_topic_message:false,message_thread_id:undefined};
const options=id=>({event_id:id,idempotency_key:'key_'+id,text:'hello'});
async function post(update,server=worker) {
  return (await server.fetch(new Request(target,{method:'POST',headers:{...json,'X-Telegram-Bot-Api-Secret-Token':secret},
    body:JSON.stringify(update)}),env)).status;
}
export { test,assert,worker,env,bot,owner,auth,group,topic,work,seed,DB,db,reset,snapshot,totals,call,rpc,seen,send,list,incoming,post,options,state,save,loadRecord,events,calls,eyes,messages,direct,latest };
export const advance = ms => now+=ms;
export function callback(status,fn) { code=status; mutate=fn; }

export {now,config,allowed,fileBytes,fileDownloads,privacy,target,secret,order,diag,json,derive};
export function setMock(patch) {
  ({allowed, profileMode, fileBytes, code, mutate, reactionCode, mode, fileSize, filePath} =
    {allowed, profileMode, fileBytes, code, mutate, reactionCode, mode, fileSize, filePath, ...patch});
}
