// Import stock, fully mocked HTTP endpoints and a synthetic :memory: database only.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
const get=p=>import(pathToFileURL(resolve(p)));
import {worker,auth,call,env,save,work,seed,reset,events,incoming,advance,eyes,
 messages,diag,db,callback,setMock,calls,DB} from './fixture.mjs';
beforeEach(async()=>{
 reset(); for(const a of [events,messages,eyes,calls])a.length=0;
 setMock({code:204,mode:'normal',mutate:undefined,reactionCode:200});
 await save(env,{},{...seed,work:{...work,started:Date.now()-3000,expires:Date.now()+86400000}});
});
const open=(event_id,react=false)=>call('openMessage',{event_id,react});
const ping=async(i,params={})=>{assert.equal(await incoming(i,{message_id:i,...params}),204);return events.at(-1).eventId};
const args=(id,i,r=1)=>({event_id:id,idempotency_key:'tg:'+id+':1',text:'OK',revision:r,reason_code:'direct',reply_parameters:{message_id:i}});
const snap=async()=> (await diag({upgrade_check:true})).queue;
test('A04 unknown stops second attempt, visible preflight window',async()=>{
 const id=await ping(4);await open(id);setMock({mode:'timeout'});const p=args(id,4);
 assert.equal((await call('sendMessage',p)).sent,null);
 assert.equal((await call('sendMessage',p)).duplicate,true);
 assert.notEqual((await call('sendMessage',{...p,idempotency_key:'other'})).sent,true);assert.equal(messages.length,1);
 assert.equal((await snap()).review,1);advance(3600001);assert.equal((await snap()).review,1);
 advance(48*3600000);db.exec('DELETE FROM events');assert.equal((await snap()).review,1);
 assert.equal(db.prepare("SELECT count(*) n FROM actions WHERE kind='send' AND sent IS NULL").get().n,1);
});
test('A06 accepted reference racing callback commit',async()=>{
 let first;callback(204,async()=>{first=await open(events.at(-1).eventId)});
 const id=await ping(6);const row=(await diag()).entries[0];
 assert.equal(first.error,'event_pending');assert.equal(row.queue_state,'waiting');
 assert.equal((await open(id)).revision,1);
});
test('A07 human reply binding is enforced for older clients',async()=>{
 const id=await ping(7);await open(id);const a=args(id,7);delete a.reply_parameters;
 const x=await call('sendMessage',a);
 assert.equal(x.sent,true);assert.equal(messages[0].reply_parameters.message_id,7);
 assert.equal(messages[0].reply_parameters.allow_sending_without_reply,false);
});
test('A13 lost receipt on local SQL error after successful external call',async()=>{
 const id=await ping(13);await open(id);
 DB.fault=sql=>{if(sql.includes('UPDATE actions SET at='))throw Error('synthetic I/O')};
 const p=args(id,13),r=await call('sendMessage',p);DB.fault=null;
 const row=(await diag()).entries[0],replay=await call('sendMessage',p);
 assert.equal(r.receipt_persisted,false);assert.equal(r.reconciliation_required,true);
 assert.equal((await snap()).review,1);
 assert.equal(r.sent,true);assert.equal(row.queue_state,'sending');assert.equal(row.telegram_sent_at,null);assert.equal(replay.error,'delivery_unknown');assert.equal(messages.length,1);
});
test('A19 reaction status write vs diagnostics',async()=>{
 const id=await ping(19);const opened=await open(id,true);
 const last=await call('setReactionStatus',{event_id:id,revision:opened.revision,state:'read'});
 assert.equal(last.reaction,'applied');assert.equal(eyes.at(-1).reaction[0].emoji,'👌');
 const row=(await diag()).entries[0];assert.equal(row.last_progress.state,'read');assert.equal(row.last_progress.outcome,'applied');assert.equal(row.reaction,'applied');
});


test('A20 retry count vs dashboard',async()=>{
 callback(503);await incoming(20);advance(1100);callback(204);await ping(20);
 const row=(await diag()).entries[0];const status=await call('bridge_status',{});
 assert.equal(row.attempt,2);assert.equal(status.recentActivity.retained,1);
});
test('A21 upgrade queue helper after TTL',async()=>{
 const {reviewQueue}=await get('plugins/dots-in-telegram/skills/upgrade-telegram/scripts/upgrade.mjs');
 const id=await ping(21);await open(id);setMock({mode:'timeout'});await call('sendMessage',args(id,21));
 const action=async()=>reviewQueue(await diag({upgrade_check:true}));
 assert.equal(await action(),'review_without_retry');advance(3600010);
 const r=await action();
 assert.equal(r,'review_without_retry');
});

test('Panel distinguishes first-open eyes from confirmed and refused progress',async()=>{
 const page=async()=> (await worker.fetch(new Request(env.SITE_ORIGIN+'/activity',{headers:auth}),env)).text();
 const id=await ping(901);
 await open(id,true);
 const progress=state=>call('setReactionStatus',{event_id:id,revision:1,state});
 assert.equal((await progress('working')).reaction,'applied');
 assert.match(await page(),/working · applied/);
 setMock({reactionCode:403});
 assert.equal((await progress('read')).reaction,'forbidden');
 const row=(await diag()).entries[0];
 assert.equal(row.reaction,'applied');
 assert.equal(row.last_progress.outcome,'forbidden');
 assert.match(await page(),/read · forbidden/);
});
