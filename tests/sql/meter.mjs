import {accept,engine,totals,close,usage} from './harness.mjs';
import {assert,advance,send,options,seen} from '../fixture.mjs';
assert(process.env.MINIFLARE);
const samples=[];
try{
  for(let i=100;i<133;i++){
    advance(1000);totals();usage();
    const t=performance.now();
    const id=await accept(i);
    assert.equal((await seen(id)).reaction,'applied');
    assert.equal((await send({...options(id),revision:1,reply_parameters:{message_id:i}})).sent,true);
    if(i>100)samples.push({ops:totals().length,ms:performance.now()-t,...usage()});
  }
  console.log(JSON.stringify({engine,samples}));
}finally{await close()}
