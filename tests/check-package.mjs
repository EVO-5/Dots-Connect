import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const root='plugins/dots-connect';
const zip='output/Dots-Connect-Setup-v0.2.0-dev.3.zip';
const first=readFileSync(zip);
const paths=execFileSync('unzip',['-Z1',zip],{encoding:'utf8'}).trim().split('\n');
const archivePath=(...parts)=>join(...parts).replaceAll('\\','/');
assert(paths.includes('LICENSE'));
assert.equal(new Set(paths).size,paths.length);
assert(!paths.some(p=>/(^|\/)(experiments|transition\.js|records\.js|tests|output|coverage|.*\.(?:zip|bak|log))($|\/)/.test(p)));
for (const entry of JSON.parse(readFileSync(root+'/relay/drizzle/meta/_journal.json')).entries) {
  assert(paths.includes('relay/drizzle/'+entry.tag+'.sql'));
  assert(paths.includes('relay/drizzle/meta/'+String(entry.idx).padStart(4,'0')+'_snapshot.json'));
}

const manifest=JSON.parse(readFileSync(join(root,'plugin.json')));
for (const field of ['logo','logoDark','composerIcon','composerIconDark'])
  assert(paths.includes(manifest.extensions['com.openai'].interface[field].slice(2)));
assert.deepEqual(paths.filter(p=>p.endsWith('.png')),['relay/dots-icon.png','relay/dots-site.png']);
const skill=manifest.extensions['com.openai'].onboardingSkill;
assert(paths.includes(skill.replace(/^\.\//,'')));
for (const path of paths) {
  assert(/^[\w./-]+$/.test(path) && !path.startsWith('/') && !path.includes('..'));
  assert(!/(^|\/)(node_modules|dist|\.git|\.env|mcp\.json)(\/|$)/.test(path));
  const body=execFileSync('unzip',['-p',zip,path]);
  assert.deepEqual(body,readFileSync(path==='LICENSE'?path:join(root,path)),path);
  if (path==='relay/.openai/hosting.json') assert.deepEqual(JSON.parse(body),{capabilities:['mcp'],d1:'DB',r2:null});
  if (path.endsWith('.png')) {
    const size=[body.readUInt32BE(16),body.readUInt32BE(20)];
    assert(!path.startsWith('skills/'));
    assert.deepEqual(size,path.endsWith('site.png')?[512,512]:[256,256]);
    if (!path.endsWith('site.png')) assert(body.length<=10000);
  }
}
const skills=['dot-space','dot-github','rollback-telegram','telegram-operator','telegram-help','telegram-social-test','upgrade-telegram','telegram-media','connect-telegram','add-telegram-bot','telegram-social','telegram-send-message','telegram-rich-message'];
assert.deepEqual(paths.filter(p=>p.endsWith('SKILL.md')).sort(),skills.map(s=>'skills/'+s+'/SKILL.md').sort());
assert(paths.includes('skills/upgrade-telegram/scripts/upgrade.mjs'));
assert(readFileSync(join(root,'skills/telegram-social-test/agents/openai.yaml'),'utf8').includes('allow_implicit_invocation: false'));
assert.equal(skill,'./skills/connect-telegram/SKILL.md');
for (const name of skills) {
  const path='skills/'+name+'/SKILL.md';
  const body=readFileSync(join(root,path),'utf8');
  assert(body.startsWith('---\nname: '+name+'\ndescription: '));
  assert(paths.includes('skills/'+name+'/agents/openai.yaml'));
  for (const [,target] of body.matchAll(/\]\((\.\.\/[^)#]+SKILL\.md)/g))
    assert(paths.includes(archivePath('skills',name,target)),target);
  for (const [,target,anchor] of body.matchAll(/\]\((\.\.\/[^)#]+SKILL\.md)?#([\w-]+)\)/g)) {
    const source=target ? readFileSync(join(root,'skills',name,target),'utf8') : body;
    const headings=Array.from(source.matchAll(/^## (.+)$/gm), m=>m[1].toLowerCase().replaceAll(' ','-'));
    assert(headings.includes(anchor),`${path} references missing section #${anchor}`);
  }
}
const sender=readFileSync(join(root,'skills/telegram-send-message/SKILL.md'),'utf8');
assert(sender.includes('../telegram-social/SKILL.md#group-opinions'));
const social=readFileSync(join(root,'skills/telegram-social/SKILL.md'),'utf8');
assert(!social.includes('## Default Work prompt'));
const operator=readFileSync(join(root,'skills/telegram-operator/SKILL.md'),'utf8');
const prompt=operator.match(/^> Handle each distinct .*$/m)?.[0];
assert(prompt?.includes('Reply OK') && prompt.includes('only when replies are allowed'));
assert(prompt?.includes('125000 bytes') && !prompt.includes('markSeen'));
assert(prompt?.includes('openMessage') && prompt.includes('revision') && prompt.includes('Telegram Social'));
assert(readFileSync(join(root,skill),'utf8').includes('../telegram-operator/SKILL.md#default-work-prompt'));
assert(first.length<=250000);
for(const path of paths.filter(p=>p.endsWith('.md'))){
  const body=readFileSync(join(root,path),'utf8');
  for(const [,link] of body.matchAll(/\]\(([^)]+)\)/g)){
    if(link.startsWith('https://') || link.startsWith('#'))continue;
    const target=archivePath(path,'..',link.split('#')[0]);
    assert(paths.some(p=>target.endsWith('/')?p.startsWith(target):p===target),path+' missing '+link);
  }
}
for(const doc of ['README.md','README.uk.md']) assert(readFileSync(doc,'utf8').includes(prompt),doc);
execFileSync(process.execPath,['tests/check-docs.mjs'],{stdio:'inherit'});
const readJSON=path=>JSON.parse(readFileSync(path));
const relay=readJSON(root+'/relay/package.json');
assert.equal(manifest.name,'dots-connect');
assert.equal(manifest.version,'0.2.0-dev.3');
assert.equal(relay.version,'0.1.33');
for(const [dir,name,version] of [['','dots-connect-setup',manifest.version],[root+'/relay/','dots-connect-relay',relay.version]]){
  const lock=readJSON(dir+'package-lock.json');
  for(const pkg of [readJSON(dir+'package.json'),lock,lock.packages['']]){
    assert.equal(pkg.name,name);
    assert.equal(pkg.version,version);
  }
}
for (const path of ['relay/widget.jsx','relay/index.js'])
  assert(readFileSync(join(root,path),'utf8').includes("'"+relay.version+"'"));
execFileSync(process.execPath,['build.mjs'],{stdio:'inherit',env:{...process.env,TZ:'Europe/Kyiv'}});
const second=readFileSync(zip);
assert(first.equals(second),'ZIP is not reproducible');
const digest=createHash('sha256').update(first).digest('hex');
for(const doc of ['README.md','README.uk.md','CHANGELOG.md'])
  assert(readFileSync(doc,'utf8').includes(digest),doc+' Setup SHA-256 mismatch');
console.log(manifest.version,paths.length,first.length,digest);
