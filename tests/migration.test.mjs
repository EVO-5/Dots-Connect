import {respond} from './fixture.mjs';
import {summary} from './fixture.mjs';
import {test,assert,env,bot,group,owner,seed,direct,work,post,incoming,events,eyes,options,send,seen,list,call,save,state,messages} from './fixture.mjs';
const real=globalThis.fetch;
let response, attempts=[];
globalThis.fetch=async(url,req)=>{
 const method=url.split('/').at(-1);
 if(['sendMessage','sendRichMessage','setMessageReaction'].includes(method)){
   const body=JSON.parse(req.body); attempts.push(body);
   const intercept=response?.(body);
   if(intercept)return intercept;
 }
 return real(url,req);
};
const reject=(code,to)=>Response.json({ok:false,error_code:code,parameters:{migrate_to_chat_id:to}},{status:code});
let seq=6200;
async function emit(id,fields={},type='group'){
 const res=await incoming(++seq,{message_id:179,chat:{id,type},is_topic_message:false,message_thread_id:undefined,...fields});
 assert.equal(res,204);return events.at(-1).eventId
}
const exact=id=>({...options(id),reply_parameters:{message_id:179}});
const first=-999, next=-1000000029001;
test('new side first, duplicate, late old side, exact reply, collision, seen, saved posts and canonical directory',async()=>{
 const id=await emit(first);
 const saved=(await list({chat:String(first)})).destinations[0];
 const raw={message_id:1,text:undefined,migrate_from_chat_id:first};
 const m=await emit(next,raw,'supergroup');
 assert.equal((await summary(events.at(-1))).reply_block_reason,'chat_migrated');
 assert.equal((await send(options(m))).error,'event_unavailable');
 assert.equal((await seen(id)).reaction,'chat_migrated');assert.equal(attempts.length,0);
 const args=exact(id);assert((await send(args)).sent);assert.equal(attempts[0].chat_id,next);
 assert.deepEqual(attempts[0].reply_parameters,{chat_id:first,message_id:179,allow_sending_without_reply:false});
 await emit(first,{message_id:180,text:undefined,migrate_to_chat_id:next});
 assert((await send(args)).duplicate);assert.equal(attempts.length,1);
 assert.equal((await send({...args,text:'changed'})).error,'idempotency_conflict');
 const newer=await emit(next,{},'supergroup');
 assert((await send(exact(newer))).sent);
 assert.deepEqual(attempts.at(-1).reply_parameters,{message_id:179,allow_sending_without_reply:false});
 assert.equal((await seen(newer)).error,'event_unavailable');
 assert((await send({destination_id:saved.destination_id,text:'scheduled',idempotency_key:'scheduled'})).sent);
 assert.equal(attempts.at(-1).chat_id,next);assert(!attempts.at(-1).reply_parameters);
 assert.equal((await list({chat:String(first)})).destinations[0].chat_id,String(next));
 assert.equal((await list()).destinations.filter(d=>[String(first),String(next)].includes(d.chat_id)).length,1);
});
test('old side first, confirmed rejection of exact reply never downgrades or retries',async()=>{
 const from=-23,to=-1000000000234,id=await emit(from);
 await emit(from,{message_id:180,text:undefined,migrate_to_chat_id:to});
 const n=attempts.length;response=()=>reject(400);
 const r=await send(exact(id));assert.equal(r.error,'migrated_reply_rejected');
 assert.equal(attempts.length,n+1);assert.equal(attempts.at(-1).chat_id,to);
 assert.equal(attempts.at(-1).reply_parameters.chat_id,from);response=null;
});
test('Bot API response only, same-key concurrent rich calls, exact old chat target',async()=>{
 const from=-34,to=-1000000056789,id=await emit(from);
 const n=attempts.length;response=b=>b.chat_id===from?reject(400,to):null;
 const a={event_id:id,reply_parameters:{message_id:179},idempotency_key:'race',heading:'Hello',paragraph:'Demo'};
 await Promise.all(Array.from({length:5},()=>respond('sendRichMessage',a)));
 const r=await respond('sendRichMessage',a);assert(r.sent&&r.duplicate&&r.migrated);
 assert.equal(attempts.length,n+2);assert.equal(attempts.at(-1).chat_id,to);
 assert.equal(attempts.at(-1).reply_parameters.chat_id,from);
 response=null;
});
test('ignore nested fields and untrusted updates, generic or invalid errors and ambiguous transport',async()=>{
 const from=-45,to=-1000000500023,id=await emit(from,{reply_to_message:{chat:{type:'group',id:from},message_id:41,migrate_to_chat_id:to}});
 await incoming(++seq,{chat:{id:from,type:'group'},migrate_to_chat_id:to},'bad');
 for(const [code,redirect] of [[400,undefined],[400,777],[400,from],[400,String(to)],[400,2**53],[403,to],[429,to],[500,to],[0,to]]){
  const n=attempts.length;
  response=()=>{if(!code)throw Error('timeout');return reject(code,redirect)};
  const a={...exact(redirect===undefined&&code===400?id:await emit(from)),idempotency_key:'case'+n};
  const r=await send(a);
  assert(!r.sent);assert((await send(a)).duplicate);assert.equal(attempts.length,n+1);
  assert.equal(attempts.at(-1).chat_id,from);
 }
 response=null;
});
test('migration discovered on reaction, never react at new ID',async()=>{
 const from=-56,to=-1000000500056,id=await emit(from);
 let n=attempts.length;response=()=>reject(400,to);
 assert.equal((await seen(id)).reaction,'chat_migrated');assert.equal(attempts.length,n+1);
 assert.equal(attempts.at(-1).chat_id,from);
 response=null;
 assert((await send(exact(id))).sent);assert.equal(attempts.at(-1).chat_id,to);
});
test('a second API migration error or a timeout cannot cause a third send',async()=>{
 for (const timeout of [true,false]){
 const from=timeout?-70:-71,to=-1000000001000+from,id=await emit(from);
 let n=attempts.length;
 response=b=>{if(b.chat_id===from)return reject(400,to);if(timeout)throw Error('timeout');return reject(400,to-10)};
 const r=await send(exact(id));assert(!r.sent);assert((await send(exact(id))).duplicate);
 assert.equal(attempts.length,n+2);response=null;
 }
});
test('malformed, conflicting and duplicated service updates never redirect a second time',async()=>{
 const from=-81,to=-1000055000101,id=await emit(from);
 const service={chat:{id:from,type:'group'},message_id:180,text:undefined,is_topic_message:false,message_thread_id:undefined,migrate_to_chat_id:to};
 const count=events.length;
 for(const bad of [777,'x',from,0,-(2**52),-1.2])await incoming(++seq,{...service,migrate_to_chat_id:bad});
 await incoming(++seq,{...service,migrate_from_chat_id:-99});
 await incoming(++seq,{...service,chat:{type:'supergroup',id:from}});
 assert.equal(events.length,count);
 const current=++seq;
 await incoming(current,service);await incoming(current,service);
 await incoming(++seq,{...service,migrate_to_chat_id:to-1});
 assert.equal(events.length,count+1);
 assert((await send(exact(id))).sent);
 assert.equal(attempts.at(-1).chat_id,to);
});
test('old peer event stays a direct reply and consumes one peer allowance',async()=>{
 const from=-82,to=-1000055000102,id=await emit(from,{from:{id:788,is_bot:true}});
 await emit(to,{migrate_from_chat_id:from,text:undefined,message_id:1},'supergroup');
 assert.equal((await send(options(id))).error,'peer_reply_required');
 assert((await send(exact(id))).sent);assert.equal(attempts.at(-1).reply_parameters.chat_id,from);
 assert.equal((await send({...exact(id),idempotency_key:'otherkey'})).error,'event_unavailable');
});
test('topic and private events cannot be moved by a Telegram error',async()=>{
 for(const item of [{},direct]){
  await incoming(++seq,item);
  const id=events.at(-1).eventId,n=attempts.length;
  response=()=>reject(400,-1000000456456);assert.equal((await send(options(id))).error,'telegram_rejected');
  assert.equal(attempts.length,n+1);response=null;
 }
});
