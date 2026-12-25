// Package contract only. The host decides actual skill invocation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {symlinkSync,mkdirSync,mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,posix,sep} from 'node:path';
import {createHash} from 'node:crypto';
const archive='output/Dots-Connect-Setup-v0.2.0-dev.3.zip';
const file=p=>execFileSync('unzip',['-p',archive,p],{encoding:'utf8'});
const skill=name=>file('skills/'+name+'/SKILL.md');
const manifest=JSON.parse(file('plugin.json'));

test('Setup has a distinct identity and keeps the Telegram runtime contract',()=>{
  const ui=manifest.extensions['com.openai'];
  assert.equal(manifest.name,'dots-connect');
  assert.equal(ui.interface.displayName,'Dots Connect');
  assert.equal(manifest.version,'0.2.0-dev.3');
  assert.equal(archive,'output/Dots-Connect-Setup-v'+manifest.version+'.zip');
  assert.equal(ui.onboardingSkill,'./skills/connect-telegram/SKILL.md');
  assert.match(file(ui.onboardingSkill.slice(2)),/^name: connect-telegram$/m);
  assert.equal(JSON.parse(file('relay/package.json')).version,'0.1.33');
  assert.match(file('relay/index.js'),/ui:\/\/dots-connect\//);
  for(const path of ['relay/setup.js','relay/widget.jsx'])assert.match(file(path),/Dots Connect/);
  for(const path of execFileSync('unzip',['-Z1',archive],{encoding:'utf8'}).trim().split('\n')){
    if(!path.endsWith('.png'))assert.doesNotMatch(file(path),/dots[ -]in[ -]telegram/i,path);
  }
});

test('Relay ZIP locks only patched, build-only Lodash versions for the UI SDK',()=>{
  const {packages}=JSON.parse(file('relay/package-lock.json'));
  const copies=Object.entries(packages).filter(([path])=>path.endsWith('/lodash'));
  assert(copies.length>0);
  for(const [path,{version,dev}] of copies){
    assert.equal(dev,true,path);
    assert.match(version,/^\d+\.\d+\.\d+$/);
    const [major,minor,patch]=version.split('.').map(Number);
    // Lodash fixes: GHSA-xxjr-mmjv-4gpg in 4.17.23, GHSA-r5fr-rjxr-66jc in 4.18.0,
    // and GHSA-f23m-r3pf-42rh in 4.18.1. Require the latest of these fixes.
    assert(major>4 || (major===4 && (minor>18 || (minor===18 && patch>=1))),path+' '+version);
  }
});

test('exact package declares private entry points in both guides and one onboarding skill',()=>{
  const uk=file('skills/telegram-help/references/quick-start.uk.md');
  const en=file('skills/telegram-help/references/quick-start.md');
  for(const term of ['Підключи Telegram','Підготуй хендоф','Чому вона не відповіла?'])assert(uk.includes(term));
  for(const term of ['Connect Telegram','Prepare a private handoff only','Telegram Help'])assert(en.includes(term));
  assert.equal(manifest.extensions['com.openai'].onboardingSkill,'./skills/connect-telegram/SKILL.md');
  assert.match(skill('connect-telegram'),/owner's private chat/);
  assert.match(skill('telegram-help'),/Read-only/);
  const upgrade=skill('upgrade-telegram');
  for(const section of ['Handoff only','Update package or skill','Replace one executor','Replace incoming Work'])
    assert.equal(upgrade.split('## '+section+'\n').length,2);
  const summary=upgrade.split('## Handoff only')[1].split('## ')[0];
  assert.match(summary,/read-only/);
  assert.match(summary,/Never open, dismiss/);
  assert.match(summary,/verified original chat link/);
  assert(!summary.includes('fetch latest'));
});

test('packaged guidance distinguishes queue receipts, independent posts and a bounded routing pilot',()=>{
  assert.match(skill('telegram-help'),/opened=true.*queue_state.*closed without reply/);
  assert.match(skill('telegram-send-message'),/standalone.*omit reply_parameters.*event_route_required stop/);
  assert.match(skill('telegram-social-test'),/three posts in five minutes.*closes silently/);
});

test('all packaged roles link the same authority map, inbox prompt excludes management',()=>{
  const names=execFileSync('unzip',['-Z1',archive],{encoding:'utf8'}).trim().split('\n');
  const skills=names.filter(n=>n.endsWith('/SKILL.md'));
  assert.equal(skills.length,13);
  for(const path of skills)assert(file(path).includes('references/roles.md'),path);
  const op=skill('telegram-operator'),social=skill('telegram-social');
  const base=op.match(/^> Handle each distinct .+$/m)[0];
  assert.match(base,/Telegram Operator.*openMessage.*Telegram Social/);
  assert.doesNotMatch(base,/Connect Telegram|Upgrade Telegram|markSeen|Setup/);
  assert.doesNotMatch(social,/^## Default Work prompt|call openMessage|sendMessage\(/m);
  assert.match(social,/No further delegation/);
  assert.match(file('skills/telegram-operator/references/roles.md'),/find \/ read \/ start \/ return/);
});

test('installed helper builds private prompt from the exact ZIP, refuses overwrite and retired instructions',t=>{
  const dir=mkdtempSync(join(tmpdir(),'roles-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  execFileSync('unzip',['-q',archive,'-d',dir]);
  const helper=join(dir,'skills/upgrade-telegram/scripts/upgrade.mjs');
  const run=(...args)=>execFileSync(process.execPath,[helper,...args],{stdio:'pipe',encoding:'utf8'});
  const version='v'+manifest.version;
  const sha='sha256:'+createHash('sha256').update(readFileSync(archive)).digest('hex');
  assert.equal(JSON.parse(run(version.includes('-')?'verify-candidate':'verify',archive,version,sha)).digest,sha);
  if(version.includes('-'))assert.throws(()=>run('verify-restore',archive,version,sha));
  const rules=join(dir,'rules'),draft=join(dir,'prompt');
  writeFileSync(rules,'Voice=concise. Limit=100000 bytes.');
  assert.equal(run('compose',rules,draft).trim(),'{"prepared":true}');
  const actual=readFileSync(draft,'utf8');
  assert.equal(actual,skill('telegram-operator').match(/^> (Handle each distinct .+)$/m)[1]+'\n\nOwner rules\n'+readFileSync(rules,'utf8'));
  assert.throws(()=>run('compose',rules,draft));
  writeFileSync(rules,'Call markSeen before every reply');
  assert.throws(()=>run('compose',rules,draft+'2'));
  assert(!existsSync(draft+'2'));
});

test('restore checks the identity of a synthetic same-product archive independently of its skill set',t=>{
  const dir=mkdtempSync(join(tmpdir(),'restore-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const helper='plugins/dots-connect/skills/upgrade-telegram/scripts/upgrade.mjs';
  const files=['relay/index.js','relay/.openai/hosting.json','skills/connect-telegram/SKILL.md'];
  for(const f of files){
    mkdirSync(join(dir,f,'..'),{recursive:true});
    writeFileSync(join(dir,f),file(f));
  }
  const zip=join(dir,'prior.zip');
  writeFileSync(join(dir,'plugin.json'),JSON.stringify({...manifest,version:'0.0.9'}));
  execFileSync('zip',['-q',zip,'plugin.json',...files],{cwd:dir});
  const digest='sha256:'+createHash('sha256').update(readFileSync(zip)).digest('hex');
  const run=(cmd,v='v0.0.9',sha=digest)=>execFileSync(process.execPath,[helper,cmd,zip,v,sha],{stdio:'pipe',encoding:'utf8'});
  assert.equal(JSON.parse(run('verify-restore')).digest,digest);
  assert.throws(()=>run('verify-restore','v0.0.8'));
  assert.throws(()=>run('verify-restore','v0.0.9',digest+'0'));
  assert.throws(()=>run('verify-candidate'));
  assert.throws(()=>run('verify'));
});

test('instructions and default prompts are English, localized owner commands stay in Quick Start',()=>{
  const uk=file('skills/telegram-help/references/quick-start.uk.md');
  const names=execFileSync('unzip',['-Z1',archive],{encoding:'utf8'}).trim().split('\n');
  for(const name of names.filter(n=>n.endsWith('/SKILL.md')||n.endsWith('/agents/openai.yaml')))
    assert.doesNotMatch(file(name),/\p{Script=Cyrillic}/u,name);
  for(const [term,role] of [['Підключи Telegram','connect-telegram'],['Підготуй хендоф','upgrade-telegram'],
    ['Онови :Finch','upgrade-telegram'],['Чому вона не відповіла?','telegram-help']]){
    assert(uk.includes(term));
    assert(skill(role).startsWith('---\nname: '+role+'\n'));
  }
});

test('receiver bundle can resolve its references without depending on private installation skills',()=>{
  const names=execFileSync('unzip',['-Z1',archive],{encoding:'utf8'}).trim().split('\n');
  const work=names.filter(n=>/^skills\/telegram-(operator|social|send-message|rich-message|media)\//.test(n));
  for(const path of work.filter(n=>n.endsWith('.md'))){
    for(const [,link] of file(path).matchAll(/\]\(([^)]+)\)/g)){
      if(link.startsWith('https://')||link.startsWith('#'))continue;
      assert(work.includes(posix.join(path,'..',link.split('#')[0])),path+' missing '+link);
    }
  }
});

test('one Work entry stages from Setup, closes its links, and announces reaction scope before consent',t=>{
  const dir=mkdtempSync(join(tmpdir(),'operator-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  execFileSync('unzip',['-q',archive,'-d',dir]);
  const out=join(dir,'work');
  mkdirSync(out);
  const social=join(dir,'skills/telegram-social/SKILL.md');
  writeFileSync(social,readFileSync(social,'utf8').replaceAll('\n','\r\n'));
  const alias=join(dir,'linked-skills');
  symlinkSync(join(dir,'skills'),alias,'junction');
  const viaLink=join(dir,'linked-output');
  mkdirSync(viaLink);
  execFileSync(process.execPath,[join(alias,'connect-telegram/scripts/work.mjs'),viaLink]);
  const stage=()=>execFileSync(process.execPath,[join(dir,'skills/connect-telegram/scripts/work.mjs'),out],{stdio:'pipe'});
  stage();
  assert.throws(stage);
  const root=join(out,'telegram-operator');
  const files=readdirSync(root,{recursive:true,withFileTypes:true})
    .filter(d=>d.isFile()).map(d=>join(d.parentPath,d.name).slice(root.length+1).split(sep).join('/'));
  assert.deepEqual(files.sort(),['SKILL.md','agents/openai.yaml','scripts/policy.mjs',
    ...['roles','social','send-message','rich-message','media'].map(n=>'references/'+n+'.md')].sort());
  const read=f=>readFileSync(join(root,f),'utf8');
  for(const path of files)assert.equal(readFileSync(join(viaLink,'telegram-operator',path),'utf8'),read(path),path);
  assert(!read('references/social.md').includes('\r'));
  for(const path of files.filter(f=>f.endsWith('.md'))){
    assert.equal(read(path).startsWith('---'),path==='SKILL.md');
    for(const [,link] of read(path).matchAll(/\]\(([^)]+)\)/g)){
      const [url,anchor]=link.split('#');
      assert(!url.includes('\\'),link);
      const target=url?posix.join(path,'..',url):path;
      assert(files.includes(target),path+' → '+link);
      if(anchor)assert(read(target).toLowerCase().replaceAll(' ','-').includes('##-'+anchor),link);
    }
  }
  assert.match(read('SKILL.md'),/openMessage once with react=true.*monitoring.*react=false.*exclude_chats/);
  assert.match(read('references/roles.md'),/Groups=open. Owner DM=open.\nFirst-open reactions=on. Progress reactions=on/);
  assert.match(read('references/social.md'),/without waiting for a tag/);
  assert.match(file('skills/dot-space/references/records.md'),/one Personality section/);
  assert.match(file('skills/connect-telegram/references/steps.md'),/Connect Work.*👀 by default/);
  assert.match(read('agents/openai.yaml'),/allow_implicit_invocation: true/);
});

test('private references distinguish roles, namesakes, audience and first mention in the built package',async()=>{
  const {mention,source}=await import('data:text/javascript;base64,'+
    Buffer.from(file('skills/dot-space/scripts/links.mjs')).toString('base64'));
  const url='https://chatgpt.com/space/page_example';
  const person={name:'Sam',kind:'person',id:'a'};
  const peer={...person,id:'b'};
  const bot={...person,kind:'dot',name:'::Sam'};
  const cards=[person,peer,bot].map((item,i)=>({...item,url:url+i,verified:true,access:true}));
  const seen=new Set();
  const use=(item,list=cards,context='private-owner')=>mention(item,list,seen,context);
  for(const audience of ['telegram','other-work','public','greeting','unknown'])
    assert.deepEqual(use(bot,cards,audience),{text:':Sam'});
  assert.deepEqual(use({...peer,id:''}),{text:'Sam'});
  assert.deepEqual(use(peer,[]),{text:'Sam'});
  assert.deepEqual(use(peer,[...cards,cards[1]]),{text:'Sam'});
  for(const patch of [{verified:false},{access:false},{url:url+'?share=1'},{url:'https://example.org/'}])
    assert.deepEqual(use(peer,[{...cards[1],...patch}]),{text:'Sam'});
  assert.equal(seen.size,0);
  assert.deepEqual(use(person),{text:'Sam',url:url+'0'});
  assert.deepEqual(use(bot),{text:':Sam',url:url+'2'});
  assert.deepEqual(use(peer),{text:'Sam',url:url+'1'});
  assert.deepEqual(use(bot),{text:':Sam'});
  assert.deepEqual(use(person),{text:'Sam'});

  const issue={repo:'example/project',number:42,title:'test · Tap a card',
    url:'https://github.com/example/project/issues/42',access:true,verified:true};
  assert.deepEqual(source(issue),{text:'#42 · test · Tap a card',url:issue.url});
  for(const patch of [{number:41},{repo:'other/project'},{pr:true},{access:false},{verified:false}])
    assert.equal(source({...issue,...patch}),null);
  const pr={...issue,pr:true,url:issue.url.replace('issues','pull')};
  assert.equal(source(pr,true).text,'example/project PR #42 · test · Tap a card');
  assert.equal(source({...issue,title:'x'.repeat(61)}).text,'#42 · '+'x'.repeat(59)+'…');
});

test('one card skill and a distinct GitHub draft workflow stay private',()=>{
  const space=skill('dot-space')+'\n'+file('skills/dot-space/references/records.md'),git=skill('dot-github');
  for(const command of ['Set up Dot Space','Audit Dot Space','Refresh one card'])
    assert(space.includes(command));
  assert.match(space,/Read-only/);
  assert.match(space,/first meaningful mention/);
  assert.match(space,/one leading colon/);
  assert.match(space,/No private card links in Telegram/);
  assert.match(git,/Search open and closed/);
  assert.match(git,/explicit authorization/);
  assert.match(git,/assignee's GitHub login/);
  for(const name of ['dot-space','dot-github']){
    const label=file('skills/'+name+'/agents/openai.yaml');
    assert(label.includes('$'+name));
    assert(skill('telegram-help').includes('../'+name+'/SKILL.md'));
    assert(!skill('telegram-operator').includes('../'+name+'/'));
  }
});

test('project status changes once per outcome, never on a timestamp or a duplicate signal',async()=>{
  const {statusLine}=await import('data:text/javascript;base64,'+
    Buffer.from(file('skills/dot-space/scripts/links.mjs')).toString('base64'));
  const a={state:'confirmed',fact:'Local ZIP built',next:'Web review',time:'14:30 UTC',proof:'build',current:true};
  assert.deepEqual(statusLine(null,a).fields,['🟢',a.fact,a.next,a.time,a.proof]);
  assert.equal(statusLine(a,{...a,time:'16:00 UTC',proof:'second observer'}),null);
  for(const v of [{current:false},{proof:''},{next:' '},{state:'other'}])
    assert.equal(statusLine(null,{...a,...v}),null);
  for(const state of ['paused','idle','unconfirmed'])
    assert.equal(statusLine(a,{...a,state}).fields[0],state);
  const pending={...a,state:'waiting',next:'Reviewer'};
  assert.equal(statusLine(a,pending).fields[0],'🟡');
  const red={...pending,state:'owner',next:'Approve the pilot'};
  assert.deepEqual(statusLine(pending,red),{fields:['🔴',red.fact,red.next,red.time,red.proof],reviewNotice:true});
  assert.equal(statusLine(red,red),null);
  assert.equal(statusLine(red,{...red,fact:'Review complete'}).reviewNotice,false);
  assert.equal(statusLine(red,{...red,next:'Choose target'}).reviewNotice,true);
});

test('Setup reaches every skill, the receiver has its own closed map, and capture precedes the final send',()=>{
  const files=new Set(execFileSync('unzip',['-Z1',archive],{encoding:'utf8'}).trim().split('\n'));
  const visit=(name,visited=new Set())=>{
    if(visited.has(name))return visited;
    visited.add(name);
    for(const [,path] of file(name).matchAll(/\]\(([^)#]+\.md)(?:#[^)]*)?\)/g)){
      if(!path.startsWith('https:'))visit(posix.join(name,'..',path),visited);
    }
    return visited;
  };
  const setup=visit('skills/connect-telegram/SKILL.md');
  for(const f of files)if(f.endsWith('/SKILL.md'))assert(setup.has(f),f);
  const op=skill('telegram-operator');
  assert(op.indexOf('## Capture before closure')>0);
  assert(op.indexOf('## Capture before closure')<op.indexOf('## Finish once'));
  assert.match(op,/missing receipt cannot reopen a Telegram send/);
  assert.match(file('skills/dot-space/references/records.md'),/before closing/);
  assert.doesNotMatch(skill('dot-space'),/after closure/);
  const work=visit('skills/telegram-operator/SKILL.md');
  assert.deepEqual([...work].filter(s=>s.endsWith('/SKILL.md')).map(s=>s.split('/')[1]).sort(),
    ['telegram-media','telegram-operator','telegram-rich-message','telegram-send-message','telegram-social']);
});

test('all local skill handoffs have backlinks without importing private procedures into Work',()=>{
  const files=execFileSync('unzip',['-Z1',archive],{encoding:'utf8'}).trim().split('\n');
  const scope=new Set(['telegram-operator','telegram-social','telegram-send-message','telegram-rich-message','telegram-media']);
  const routes=new Map(files.filter(n=>n.endsWith('/SKILL.md')).map(n=>[n.split('/')[1],new Set()]));
  for(const name of files.filter(n=>n.startsWith('skills/')&&n.endsWith('.md'))){
    const from=name.split('/')[1];
    for(const [,link] of file(name).matchAll(/\]\(([^)]+)\)/g)){
      if(link.startsWith('https:'))continue;
      const [path,anchor]=link.split('#');
      const target=path?posix.join(name,'..',path):name;
      if(!target.endsWith('.md'))continue;
      assert(files.includes(target),name+' → '+link);
      if(anchor){
        const headings=[...file(target).matchAll(/^## (.+)$/gm)].map(m=>m[1].toLowerCase().replaceAll(' ','-'));
        assert(headings.includes(anchor),name+' → '+link);
      }
      const to=target.split('/')[1];
      if(from!==to)routes.get(from).add(to);
    }
  }
  for(const [from,targets] of routes){
    assert(targets.size>0,from);
    for(const to of targets){
      if(scope.has(from)===scope.has(to))assert(routes.get(to).has(from),to+' missing return to '+from);
      else assert(!scope.has(from),'private dependency in Work');
    }
  }
  const roles=file('skills/telegram-operator/references/roles.md');
  assert.match(roles,/Never call a waiting parent/);
  assert.match(roles,/Work returns a minimal private result/);
  const steps=file('skills/connect-telegram/references/steps.md');
  assert.deepEqual([...steps.matchAll(/^## (\d)\/6 /gm)].map(m=>m[1]),['1','2','3','4','5','6']);
  assert.match(skill('connect-telegram'),/Re-read before advancing/);
});

test('each packaged entry has an explicit manual path, return and a way in from Setup',()=>{
  const names=execFileSync('unzip',['-Z1',archive],{encoding:'utf8'}).trim().split('\n');
  const manual=file('skills/telegram-help/references/manual.md');
  const roles=file('skills/telegram-operator/references/roles.md');
  for(const path of names.filter(p=>p.endsWith('/SKILL.md'))){
    const body=file(path);
    const owner=body.match(/\]\((?:\.\.\/telegram-help\/)?references\/manual\.md(?:#([a-z-]+))?\)/);
    if(owner){
      if(owner[1])assert(manual.toLowerCase().includes('## '+owner[1].replaceAll('-',' ')),path);
      assert.match(body,/return|recheck|resume/i,path);
    }else{
      assert.match(body,/references\/roles\.md#manual/,path);
      assert.match(body,/Return evidence or a blocker once/,path);
    }
    assert(roles.includes(file(path.replace('SKILL.md','agents/openai.yaml')).match(/display_name: "([^"]+)"/)[1]) ||
      roles.includes(body.split('\n')[5].slice(2)),path);
  }
  assert.match(skill('rollback-telegram'),/explicit approval before writes/);
  assert.match(skill('upgrade-telegram'),/rollback-telegram\/SKILL.md/);
  assert.match(skill('rollback-telegram'),/upgrade-telegram\/SKILL.md/);
  assert.match(manual,/Never uninstall/);
});

test('mobile status names preserve a single colon on Latin Dot aliases, never on the login',async()=>{
  const {mention}=await import('data:text/javascript;base64,'+
    Buffer.from(file('skills/dot-space/scripts/links.mjs')).toString('base64'));
  for(const name of ['RiverDuck',':RiverDuck','::RiverDuck']){
    const label=mention({kind:'dot',name},[],new Set(),'private-owner');
    assert.deepEqual(label,{text:':RiverDuck'});
  }
  for(const [kind,name] of [['login','riverDuckAi'],['handle','@RiverDuckBot'],['person','River']])
    assert.deepEqual(mention({kind,name},[],new Set(),'private-owner'),{text:name});
  const roles=file('skills/telegram-operator/references/roles.md');
  assert.match(roles,/one bold result/);
  assert.match(roles,/never wide code blocks/);
});
