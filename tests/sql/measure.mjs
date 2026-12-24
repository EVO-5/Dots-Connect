import {accept,engine,totals,close} from './harness.mjs';
import {assert,env,auth,worker,advance,events,calls,send,seen,options} from '../fixture.mjs';
const samples={};
async function measure(label,fn){
  totals();
  const t=performance.now(),mc=events.length,tc=calls.length;
  await fn();
  const ms=performance.now()-t,ops=totals();
  (samples[label]??=[]).push({ms,ops:ops.length,writes:ops.filter(x=>x==='w').length,mcp:events.length-mc,tg:calls.length-tc});
}
async function cycle(i,label,peer=false){
  advance(peer?65001:1000);
  await measure(label,async()=>{
    const id=await accept(i,{from:{is_bot:peer,id:peer?51:777},text:'sample text'});
    assert.equal((await seen(id)).reaction,'applied');
    assert.equal((await send({...options(id),revision:1,reply_parameters:{message_id:i}})).sent,true);
  });
}
try{
  for(let i=1;i<=224;i++)await cycle(i,'warm');
  delete samples.warm;
  for(let i=225;i<=256;i++)await cycle(i,'first');
  for(let i=257;i<=288;i++)await cycle(i,'reused');
  for(let i=289;i<=291;i++)await cycle(i,'peer',true);
  for(const path of ['/','/activity','/cache'])await measure(path,async()=>{
    const r=await worker.fetch(new Request(env.SITE_ORIGIN+path,{headers:auth}),env);
    assert.equal(r.status,200);
    const html=await r.text();
    assert(!html.includes(env.TELEGRAM_BOT_TOKEN));
    assert(html.includes(path==='/cache'?'Event references':path==='/activity'?'Delivery records':'Medians · Relay → open → reply'));
  });
  console.log(JSON.stringify({engine,samples}));
}finally{await close()}
