// Run each mode in a fresh process with the native entry point. No real Telegram.
import {pathToFileURL} from 'node:url';
import {accept,chain,db,totals,server,view,close} from './harness.mjs';
import {assert,auth,callback,events,messages,eyes,group,topic,work,advance,post,now,
  seen,send,incoming,options,env,rpc,diag,direct,call} from '../fixture.mjs';
const sql=(q,...args)=>db.prepare(q).get(...args);
const count=t=>sql('SELECT count(*) AS n FROM '+t).n;
const parent=(id,chat=group,thread=topic)=>({reply_to_message:{
  message_id:id,chat:{id:chat,type:'supergroup'},is_topic_message:true,message_thread_id:thread}});
const answer=(id,n)=>send({...options(id),reply_parameters:{message_id:n}});
const mode=process.argv[2]??'context';
const {state,save}=await import(pathToFileURL(server+'/store.js'));
const repeat=(n,f)=>Promise.all(Array.from({length:n},(_,i)=>f(i)));
try{
if(mode==='context'){
  assert((await rpc('tools/list',{})).tools.some(t=>t.name==='getReplyChain'));
  const a=await accept(21,{text:'root text'});
  assert.deepEqual((await chain(a)).ancestors,[]);
  await accept(22,{text:'sibling',...parent(21)});
  await accept(23,{message_id:21,chat:{type:'supergroup',id:group-1},text:'other group'});
  await accept(24,{message_id:21,message_thread_id:topic+1,text:'other topic'});
  const b=await accept(25,{...parent(21),text:undefined,caption:'caption',document:{file_id:'sensitive_file'}});
  const child=await accept(525,parent(25));
  assert.deepEqual((await chain(child)).ancestors.map(x=>x.text),['caption','root text']);
  assert.equal((await chain(child,{limit:1})).stop,'limit');
  const reply=await answer(b,25);
  assert(reply.sent);
  const c=await accept(26,{...parent(reply.message_id),text:'last'});
  totals();
  const result=await chain(c);
  assert.deepEqual(totals(),['r','r']);
  assert.deepEqual(result,{ancestors:[],stop:'unavailable'});
  assert.equal((await chain(c,{chat_id:group-1})).error,'invalid_arguments');
  assert.equal((await chain(c,{limit:13})).error,'invalid_arguments');
  assert.equal((await chain(c,{}, {...auth,'oai-authenticated-user-id':'stranger'})).error,'inactive_connection');
  for(const bad of [parent(21,group-1),parent(21,group,topic+1),parent(404)]){
    const key=await accept(30+events.length,bad);
    if (bad.reply_to_message.message_id===404)assert.deepEqual(await chain(key),{ancestors:[],stop:"unavailable"});
    else assert.equal((await chain(key)).error,"event_unavailable");
  }
  const dm=await accept(50,{...direct,text:'private'});
  assert.equal((await chain(dm)).error,'event_unavailable');
  const before=count('events');
  await incoming(51,{...direct,chat:{id:778,type:'private'},from:{id:778,is_bot:false}});
  assert.equal(count('events'),before);
  await accept(52,{text:'token=hidden'});
  assert.deepEqual((await chain(await accept(53,parent(52)))).ancestors,[]);
  await accept(54,{text:'do not expose',has_protected_content:true});
  assert.deepEqual((await chain(await accept(55,parent(54)))).ancestors,[]);
  for(const t of ['actions','events','directory'])assert(!/root text|sensitive_file|token=hidden|other group/.test(JSON.stringify(db.prepare('SELECT * FROM '+t).all())));
  const {chainSQL}=await import(pathToFileURL(server+'/chain.js'));
  const plan=db.prepare('EXPLAIN QUERY PLAN '+chainSQL).all({'?1':'x','?2':'y','?3':now,'?4':6}).map(r=>r.detail);
  for(const idx of ['event_identity','event_context'])assert(plan.some(x=>x.includes(idx)),idx);
  const edited={message_id:21,chat:{type:'supergroup',id:group},date:Math.floor(now/1000),edit_date:Math.floor(now/1000),
    message_thread_id:topic,is_topic_message:true,from:{id:777,is_bot:false},text:'edited'};
  assert.equal(await post({update_id:56,edited_message:edited}),204);
  assert.equal((await chain(await accept(955,parent(21)))).ancestors.at(-1).text,'edited');
  const seq=await accept(57,{...parent(57),text:'loop'});
  assert.equal((await chain(seq)).stop,'cycle');
  await post({update_id:58,my_chat_member:{chat:{type:'supergroup',id:group},date:Math.floor(now/1000),
    new_chat_member:{status:'left'}}});
  assert.equal((await chain(c)).error,'event_unavailable');
  assert.equal((await answer(a,21)).error,'event_unavailable');
  const newId=await accept(59,parent(25));
  assert.deepEqual((await chain(newId)).ancestors,[]);
  await save(view,await state(view),{work:{...work,started:now-1000}});
  assert.equal((await chain(newId)).error,'event_unavailable');
  console.log(JSON.stringify({mode,plan}));
}else if(mode==='capacity'){
  const first=await accept(1000);
  const second=await accept(1001);
  for(let i=1002;i<1100;i++)await accept(i);
  assert.equal(count('buffer'),100);
  assert.equal((await chain(first)).stop,'root');
  const answered=await accept(1100);
  assert.equal(count('buffer'),101);
  assert.equal((await chain(first)).stop,'root');
  assert.equal((await chain(second)).stop,'root');
  assert((await answer(answered,1100)).sent);
  assert.equal(sql('SELECT payload FROM events WHERE id=?',answered).payload,null);
  assert.equal(count('buffer'),100);
  const last=second;
  advance(3599999);
  assert.equal((await chain(last)).stop,'root');
  advance(1);
  assert.equal((await chain(last)).error,'event_unavailable');
  assert.equal((await seen(last)).error,'event_unavailable');
  assert.equal((await send({...options(last),idempotency_key:'late_reply'})).error,'event_expired');
  assert.equal(count('buffer'),100);
  await accept(1101);
  assert.equal(count('buffer'),1);
  assert.equal(sql('SELECT count(*) n FROM events WHERE payload IS NOT NULL').n,1);
  assert.equal(sql('SELECT count(*) n FROM actions WHERE preview IS NOT NULL').n,0);
  console.log(JSON.stringify({mode,limit:null,logicalExpiryMs:3600000,afterNext:1}));
}else if(mode==='serial'){
  const all=[];
  for(let i=2000;i<2100;i++){
    advance(1000);
    all.push(await accept(i,{text:'note '+i,...(i>2000?parent(i-1):{})}));
  }
  assert.equal(count('buffer'),100);
  assert.equal((await chain(all[0])).stop,'root');
  for(let i=2000;i<2100;i++)assert.equal(await incoming(i,{message_id:i}),204);
  assert.equal(events.length,100);
  const summary=[];
  for(const limit of [1,6,12]){
    const samples=[];
    for(let j=0;j<20;j++){
      totals();
      const t=performance.now();
      const result=await chain(all.at(-1),{limit});
      samples.push(performance.now()-t);
      assert.deepEqual(totals(),['r','r']);
      assert.equal(result.stop,'limit');
      assert.deepEqual(result.ancestors.map(x=>x.text),Array.from({length:limit},(_,i)=>'note '+(2098-i)));
    }
    summary.push({limit,samples});
  }
  assert.equal((await answer(all[0],2000)).sent,true);
  assert.equal((await chain(all[0])).error,'event_unavailable');
  assert.equal((await answer(all.at(-1),2099)).sent,true);
  advance(3600000);
  assert.equal((await chain(all.at(-1))).error,'event_unavailable');
  console.log(JSON.stringify({accepted:all.length,callbacks:events.length,summary}));
}else if(mode==='race'){
  const started=performance.now();
  const results=[];
  let next=1000;
  for(const n of [16,32,64,128,256,512]){
    const base=next;next+=n;
    const run=()=>repeat(n,i=>incoming(base+i,{message_id:base+i}));
    const begin=events.length,t=performance.now(),statuses=await run();
    assert.equal(events.length-begin,n);
    assert(statuses.every(x=>x===204));
    results.push({n,ms:performance.now()-t});
    await run();
    assert.equal(events.length-begin,n);
  }
  assert.equal(count('buffer'),1008);
  const burst=32;
  const deliveries=await repeat(burst,()=>incoming(9999));
  assert(deliveries.includes(204) && deliveries.every(status=>status===204 || status===503));
  const retries=deliveries.filter(status=>status===503).length;
  assert((await repeat(retries,()=>incoming(9999))).every(status=>status===204));
  const id=events.at(-1).eventId;
  assert.equal(events.length,1009);
  const opens=await repeat(burst,()=>seen(id));
  const winners=opens.filter(r=>r.message);
  assert.equal(winners.length,1);
  assert.equal(opens.filter(r=>r.duplicate).length,burst-1);
  const request={...options(id),revision:winners[0].revision};
  const sends=await repeat(burst,()=>send(request));
  assert.equal(sends.filter(r=>r.sent&&!r.duplicate).length,1);
  assert.equal(eyes.length,1);assert.equal(messages.length,1);
  assert.equal((await send(options(id))).duplicate,true);
  assert.equal((await send({...options(id),text:'changed'})).error,'idempotency_conflict');
  console.log(JSON.stringify({mode,results,elapsed:performance.now()-started,unique:1009,callbacks:events.length,burst,retries,opens:winners.length,duplicates:opens.filter(r=>r.duplicate).length,eyes:eyes.length,sends:messages.length}));
}else if(mode==='retry'){
  callback(503);
  assert.equal(await incoming(71),503);
  const id=events.at(-1).eventId;
  assert.equal((await chain(id)).error,'event_unavailable');
  assert.equal((await seen(id)).error,'event_unavailable');
  assert.equal(await incoming(71),503);
  assert.equal(events.length,1);
  advance(1100);callback(204);
  assert.equal(await incoming(71),204);
  assert.equal(events.at(-1).eventId,id);
  await incoming(71);
  assert.equal(events.length,2);
  const peer=i=>accept(i,{from:{is_bot:true,id:51}});
  const a=await peer(73),b=await peer(74);
  assert.equal((await send(options(a))).error,'peer_reply_required');
  assert((await answer(a,73)).sent);
  assert.equal((await answer(b,74)).error,'peer_cooldown');
  advance(61000);assert((await answer(b,74)).sent);
  advance(61000);assert((await answer(await peer(75),75)).sent);
  advance(61000);const d=await peer(76);
  assert.equal((await answer(d,76)).error,'peer_depth_limit');
  advance(300001);assert((await answer(d,76)).sent);
  assert.equal((await send({...options(a),reply_parameters:{message_id:73},idempotency_key:'second_try'})).error,'event_unavailable');
  assert((await diag()).entries.some(r=>r.telegram_sent_at));
  console.log(JSON.stringify({mode,ok:true}));
}else throw Error('unknown mode');
}finally{await close()}
