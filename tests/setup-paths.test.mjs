// Conditional UX lower bounds. No host APIs are simulated by this graph.
// Each edge has one cost per explicit control, text/paste or app return.
// Actions fulfilled by a verified capability cost zero. Native dialogs add
// their own cost and the number of physical taps depends on the client.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

function model({start='web',bot='existing',hook='connect',reuse=false,manual=false,
  settings=false,setup=true,publish=false,decision='approve',native=0}={}){
  const edges=[];
  const path=(from,to,...list)=>{
    const steps=list.map(raw=>{
      const kind=({'+':'control','=':'text','~':'switch','!':'native','*':'automatic'})[raw[0]];
      assert(kind);
      return {kind,action:raw.slice(1),cost:Number(kind!=='automatic')};
    });
    edges.push({from,to,steps,cost:steps.reduce((n,s)=>n+s.cost,0)});
  };
  path('web','plugin','*verified ZIP already available','+Plugins','+Add','+Upload plugin archive',
    '+file area','+choose ZIP','+Add plugin','*match account, package, version','+Connect');
  if(setup)path('plugin','intent','+Setup');
  path('plugin','intent','+Maybe later','~return to original private Work','+select Dots Connect','=Connect Telegram','+send');
  if(decision==='deny')path('intent','stopped','+decline');
  else path('intent','site','*reconcile exact resources','+approve scoped Relay',
    ...Array.from({length:native},(_,i)=>'!host approval '+(i+1)),'*deploy privately','*check owner MCP and D1',
    '*apply approved HTTPS','*read back reachability and isolation');
  path('site','secret','*confirm missing Secret','+Open BotFather', '+Mini App',
    ...(bot==='new'?['+New Bot','=name','=username','+Create']:['+select existing bot']),
    '+copy token','~return to ChatGPT',
    ...(settings?['+Sites','+this Relay','+More actions','+Settings']:['+Open Site settings']),
    '+Environment variables','+Add variable','+Secret','=TELEGRAM_BOT_TOKEN','=paste protected value',
    '+Done','+Save changes','+Back');
  path('secret','identity',...(publish?['!Publish']:[]),'*verify applied version and getMe');
  path('identity','review','+Verify bot','*re-read destination and signed probe');
  if(decision==='cancel')path('review','stopped','+Cancel');
  else path('review','pair','*preserve pending updates','+'+hook+' webhook',
    '*verify exact destination','*prepare one-time command','+Open Relay');
  path('pair','paired','+Copy command','+Open bot','=paste command','+send','~return to Relay',
    '*check sender','+Confirm my ID');
  if(reuse)path('paired','subscribed','*match original Work and approved active subscription');
  if(!manual)path('paired','work','~return to Setup');
  path('paired','work','+expand copy fallback','+Copy Work request','~return to Setup','=paste request','+send');
  path('work','subscribed','*reconcile both absent','*verify ownerDmOnly','+Customize','+Connect Work','!approve one Work task','*challenge and read back both');
  path('subscribed','sent','+open bot','=Reply OK','+send');
  path('sent','proven','*one correlated Scheduled run','*openMessage','*one accepted reply');
  const best=new Map([[start,{steps:[],cost:0}]]),queue=[start];
  while(queue.length){
    const from=queue.shift(),current=best.get(from);
    for(const e of edges.filter(e=>e.from===from)){
      const cost=current.cost+e.cost;
      if((best.get(e.to)?.cost??Infinity)<=cost)continue;
      best.set(e.to,{steps:current.steps.concat(e.steps),cost});
      queue.push(e.to);
    }
  }
  const end=decision==='approve'?'proven':'stopped';
  const {steps,cost}=best.get(end);
  const counts=Object.fromEntries(['control','text','switch','native','automatic'].map(k=>[k,steps.filter(s=>s.kind===k).length]));
  assert.equal(cost,counts.control+counts.text+counts.switch+counts.native);
  return {start,end,cost,...counts,steps};
}
const paths={
  existing:model(), new:model({bot:'new'}), foreign:model({hook:'replace'}),
  afterPlugin:model({start:'plugin'}), work:model({start:'intent'}),
  maybeLater:model({setup:false}), pending:model({start:'secret',publish:true}),
  site:model({start:'site'}), active:model({start:'identity'}), keep:model({start:'identity',hook:'keep'}),
  cancel:model({start:'review',decision:'cancel'}),deny:model({start:'intent',decision:'deny'}),
  reuse:model({start:'paired',reuse:true}), manual:model({manual:true,settings:true}),
  paired:model({start:'paired'}), subscribed:model({start:'subscribed'})
};
test('onboarding graph counts human actions separately, skips completed stages and cannot bypass approval',()=>{
  const p=paths;
  assert.equal(p.existing.cost,39);
  assert.equal(p.new.cost-p.existing.cost,3);
  assert.equal(p.maybeLater.cost-p.existing.cost,4);
  assert.equal(p.manual.cost-p.existing.cost,7);
  assert.equal(p.reuse.cost,p.subscribed.cost);
  assert.equal(p.foreign.cost,p.existing.cost);
  assert.equal(p.pending.cost-p.active.cost,1);
  assert.equal(model({native:2}).cost-p.existing.cost,2);
  assert.equal(p.active.cost,p.keep.cost);
  assert.equal(p.paired.cost,7);
  assert.equal(p.subscribed.cost,3);
  assert(p.site.cost<p.existing.cost && p.active.cost<p.site.cost);
  for(const article of [p.deny,p.cancel]){
    assert.equal(article.end,'stopped');
    assert.equal(article.cost,1);
    assert(!article.steps.some(s=>s.action.includes('Work')));
  }
  for(const article of Object.values(p).filter(p=>p.end==='proven')){
    const names=article.steps.map(s=>s.action);
    assert.deepEqual(names.slice(-5),['Reply OK','send','one correlated Scheduled run','openMessage','one accepted reply']);
    assert(names.indexOf('approve one Work task')<names.indexOf('Reply OK'));
    if(article.start!=='subscribed' && article!==p.reuse){
      assert(names.includes('approve one Work task'));
      assert(names.indexOf('Customize')>=0 && names.indexOf('Customize')<names.indexOf('Connect Work'));
      assert(names.indexOf('Connect Work')<names.indexOf('approve one Work task'));
    }
  }
  if(process.env.ONBOARDING_EVIDENCE)
    writeFileSync(join(process.env.ONBOARDING_EVIDENCE,'paths.json'),JSON.stringify(paths,null,2));
});
test('installed instructions keep approval before creation and metadata before BotFather',()=>{
  const root='plugins/dots-connect/skills/';
  const steps=readFileSync(root+'connect-telegram/references/steps.md','utf8');
  for(const seq of [
    ['ask once, before creation','Deploy reviewed Relay','Connect this Relay','enable public HTTPS','protected Secret metadata','If absent, use [BotFather]','Verify bot','Connect webhook','Copy command','Confirm my ID'],
    ['Before creation, after approval and on errors','only if absent on both sides','Subscription created · awaiting test','“Reply OK”','one real Scheduled run','Edit task']
  ]){
    let pos=-1;
    for(const label of seq){
      const next=steps.indexOf(label,pos+1);
      assert(next>pos,label);
      pos=next;
    }
  }
  for(const file of ['quick-start.md','quick-start.uk.md']){
    const text=readFileSync(root+'telegram-help/references/'+file,'utf8');
    for(const word of ['Maybe later','Upload plugin archive','Done','Save changes','Reply OK','Connect Work'])
      assert(text.includes(word));
  }
});

import {workFirst} from '../plugins/dots-connect/skills/telegram-operator/scripts/policy.mjs';
test('WF-1 simulated host snapshots require original Work, approvals and joined receipts',()=>{
  const s={original:'w',work:'w',privateWork:true,plugin:'dots-connect@0.2.0-dev.3',bound:false,inventoryFresh:true,originalTarget:'w',match:false,active:false,challenge:false,permissions:true,inventoryKnown:true,conflict:false,secret:'absent',webhook:'absent',
    paired:false,nativeApproved:false,enabled:false,identity:false,mcp:false,storage:false,https:false,
    pending:false,tasks:0,subscription:false,site:'absent'};
  const expect=(patch,result)=>{Object.assign(s,patch);assert.equal(workFirst(s),result)};
  expect({},'ask_or_stop');
  expect({consent:true},'prepare_private_relay');
  for(const bad of [{bound:true},{active:true},{match:true},{secret:'active'},{permissions:null},{subscription:true},{nativeApproved:true},
    {enabled:true},{paired:true},{identity:true},{mcp:true},{inventoryKnown:false},{conflict:true}]){
    assert.equal(workFirst({...s,...bad}),'reconcile');
  }
  expect({site:'verified',bound:true,secret:undefined},'check_private_site');
  expect({storage:true,mcp:true,isolated:true},'check_ingress');
  expect({https:true},'check_saved_settings');
  expect({secret:'absent'},'secret_settings');
  expect({secret:'saved'},'check_saved_settings');
  expect({secret:'active'},'check_identity_and_scope');
  expect({identity:true,ownerDmOnly:true},'review_webhook');
  expect({webhook:'complete'},'check_pairing');
  expect({paired:true},'review_owner_dm');
  expect({operator:true,customized:true},'request_native_approval');
  for(const tasks of [0,1]){
    const flags=['subscription','match','active','challenge','nativeApproved','enabled'];
    const valid={...s,tasks,...Object.fromEntries(flags.map(k=>[k,!!tasks]))};
    for(let mask=0;mask<64;mask++){
      const fields=Object.fromEntries(flags.map((k,i)=>[k,!!(mask & (1<<i))]));
      assert.equal(workFirst({...valid,...fields}),mask!==63*tasks?'reconcile':
        tasks?'await_evidence':'request_native_approval');
    }
    for(const k of [...flags,'inventoryFresh','inventoryKnown','originalTarget','pending','conflict','permissions','tasks']){
      for(const value of [undefined,null,'unknown',k==='tasks'?2:!valid[k]]){
        assert.equal(workFirst({...valid,[k]:value}),'reconcile',k);
      }
    }
    assert.equal(workFirst({...valid,originalTarget:'other'}),'reconcile');
  }
  expect({pending:true},'reconcile');
  expect({pending:false,tasks:1},'reconcile');
  expect({subscription:true,active:true,match:true,enabled:true,challenge:true,nativeApproved:true,originalTarget:'w'},'await_evidence');
  expect({privateTestId:'e',fresh:true,opens:['e'],accepted:['e']},'await_evidence');
  expect({runs:['e']},'await_evidence');
  expect({exactOk:true,originalReply:true,noUnknownSend:true},'verified');
  for(const patch of [{work:'z'},{privateWork:false},{plugin:null},{bound:false},{tasks:2},
    {nativeApproved:false},{nativeApproved:undefined},{permissions:null},{originalTarget:'z'},{originalReply:false},{noUnknownSend:false},{match:null},{enabled:false},{challenge:false},{fresh:false},{runs:['old']},{accepted:['e','e']},
    {ownerDmOnly:false},{webhook:'partial'},{consent:false},{secret:'absent'},{isolated:false}]){
    assert(!['verified','request_native_approval','prepare_private_relay','secret_settings'].includes(workFirst({...s,...patch})));
  }
});
