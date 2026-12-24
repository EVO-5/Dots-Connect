import {totals,db,close,server,emulator,usage} from '../database.mjs';
import {assert,env,save,state,work,auth,call,events,incoming} from '../fixture.mjs';
export {totals,db,close,server,emulator,usage,env as view};
export const engine='sql';
await save(env,await state(env),{work:{...work,expires:Date.now()+86400000}});
totals();
export const chain=(id,opts={},headers=auth)=>call('getReplyChain',{event_id:id,...opts},headers);
export async function accept(i,extra={}){
  const before=events.length;
  assert.equal(await incoming(i,{message_id:i,...extra}),204);
  assert.equal(events.length,before+1);
  return events.at(-1).eventId;
}
