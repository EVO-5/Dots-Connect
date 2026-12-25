import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,cp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {compose,checkPackage,releaseAsset,reviewQueue,verify,verifyCandidate} from '../plugins/dots-connect/skills/upgrade-telegram/scripts/upgrade.mjs';
import {stageHistory} from '../plugins/dots-connect/skills/upgrade-telegram/scripts/migrations.mjs';

test('Offline parser pins a single stable fixture and checks actual ZIP bytes and identity',async()=>{
  const path='output/Dots-Connect-Setup-v0.2.0-dev.3.zip';
  const data=await readFile(path);
  const version=JSON.parse(await readFile('package.json')).version;
  const actual='v'+version;
  const v=actual.split('-')[0];
  const name='Dots-Connect-Setup-'+v+'.zip';
  const digest='sha256:'+createHash('sha256').update(data).digest('hex');
  const asset={name,digest,browser_download_url:'https://example.invalid/releases/download/'+v+'/'+name};
  const release={tag_name:v,prerelease:false,draft:false,assets:[asset]};
  assert.equal(releaseAsset(release,'latest').digest,digest);
  assert.equal(releaseAsset(release,v).name,name);
  for(const patch of [{draft:true},{prerelease:true},{tag_name:v+'-rc.2'},{assets:[]},
    {assets:[asset,asset]},{assets:[{...asset,digest:null}]},{assets:[{...asset,browser_download_url:'https://example.org/'}]}])
    assert.throws(()=>releaseAsset({...release,...patch},'latest'));
  assert.throws(()=>releaseAsset(release,'v1.0.0'));
  assert.throws(()=>verify(data.subarray(1),v,digest));
  assert.equal(verify(data,v,digest).bytes,data.length);
  const preview=v+'-rc.1';
  assert.throws(()=>verify(data,preview,digest),/not_stable_release/);
  assert.throws(()=>verifyCandidate(data,v,digest),/not_candidate/);
  assert.throws(()=>verifyCandidate(data.subarray(1),preview,digest),/digest_mismatch/);
  assert.equal(verifyCandidate(data,preview,digest).bytes,data.length);
  checkPackage(path,actual);
  assert.equal('Dots-Connect-Setup-'+actual+'.zip',path.split('/').at(-1));
  assert.equal(verifyCandidate(data,actual,digest).bytes,data.length);
  assert.throws(()=>verify(data,actual,digest),/not_stable_release/);
  assert.throws(()=>checkPackage(path,'v1.0.0'),/wrong_package/);
});

test('No silent upgrade on an old, incomplete, unconfirmed or busy queue',()=>{
  const queue={newest:15,dispatching:0,waiting:0,deferred:0,busy:0,review:0,standalone_unconfirmed:0};
  const decide=patch=>reviewQueue({subscribed:true,queue:{...queue,...patch}});
  assert.throws(()=>reviewQueue({subscribed:false,queue}));
  assert.throws(()=>reviewQueue({subscribed:true}));
  assert.throws(()=>decide({busy:null}));
  assert.equal(decide({}),'check_handoff_and_scheduled');
  for(const key of ['waiting','deferred'])assert.equal(decide({[key]:1}),'finish_pending_work');
  for(const key of ['busy','dispatching'])assert.equal(decide({[key]:1}),'wait_for_current_work');
  for(const key of ['review','standalone_unconfirmed'])assert.equal(decide({[key]:1}),'review_without_retry');
});

test('Stage a fresh migration once, preserve history and stop before conflicts',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'upgrade-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const release='plugins/dots-connect/relay/drizzle';
  const old=join(dir,'old'),out=join(dir,'staged');
  await cp(release,old,{recursive:true});
  const journal=join(old,'meta/_journal.json');
  const history=JSON.parse(await readFile(journal));
  const tail=history.entries.pop();
  const sql=join(old,history.entries.at(-1).tag+'.sql');
  await rm(join(old,tail.tag+'.sql'));
  await rm(join(old,'meta',String(tail.idx).padStart(4,'0')+'_snapshot.json'));
  await writeFile(journal,JSON.stringify(history));
  assert.deepEqual(await stageHistory(old,release,out),[tail.tag]);
  assert.deepEqual(JSON.parse(await readFile(journal)),history);
  assert.deepEqual(await stageHistory(out,release,join(dir,'same')),[]);
  await assert.rejects(stageHistory(old,release,old),/fresh_output/);
  await writeFile(sql,'SELECT 1');
  await assert.rejects(stageHistory(old,release,join(dir,'conflict')),/sql_conflict/);
});

test('Compose from the incoming Operator base and carry only reviewed preferences',async()=>{
  const skill=await readFile('plugins/dots-connect/skills/telegram-operator/SKILL.md','utf8');
  const base=compose(skill,'');
  assert.match(base,/125000 bytes/);
  assert.equal(compose(skill,'  Reply in Ukrainian.  '),base+'\n\nOwner rules\nReply in Ukrainian.');
  for(const rule of ['Call markSeen',base,'TELEGRAM_BOT_TOKEN'])assert.throws(()=>compose(skill,rule));
  assert.throws(()=>compose(skill+skill,''));
});

test('The standalone source refuses remote release lookup',async()=>{
  const {spawnSync}=await import('node:child_process');
  const helper='plugins/dots-connect/skills/upgrade-telegram/scripts/upgrade.mjs';
  const body=await readFile(helper,'utf8');
  assert.doesNotMatch(body,/\bfetch\s*\(/);
  for(const target of ['latest','v1.2.3']){
    const p=spawnSync(process.execPath,[helper,'fetch',target],{encoding:'utf8'});
    assert.equal(p.status,1);
    assert.equal(p.stderr.trim(),'source_only_no_release_fetch');
    assert.equal(p.stdout,'');
  }
});

test('a legacy Setup with a matching version and recomputed hash still fails identity validation',async t=>{
  const {execFileSync}=await import('node:child_process');
  const dir=await mkdtemp(join(tmpdir(),'identity-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const path=join(dir,'legacy.zip');
  await cp('output/Dots-Connect-Setup-v0.2.0-dev.3.zip',path);
  const m=JSON.parse(await readFile('plugins/dots-connect/plugin.json'));
  for(const [name,label] of [['dots-in-telegram','Dots Connect'],['dots-connect','Dots in Telegram']]){
    m.name=name;
    m.extensions['com.openai'].interface.displayName=label;
    await writeFile(join(dir,'plugin.json'),JSON.stringify(m));
    execFileSync('zip',['-q',path,'plugin.json'],{cwd:dir});
    const bytes=await readFile(path);
    const digest='sha256:'+createHash('sha256').update(bytes).digest('hex');
    const tag='v'+m.version;
    assert.equal(verifyCandidate(bytes,tag,digest).bytes,bytes.length);
    assert.throws(()=>checkPackage(path,tag),/wrong_package/);
    assert.throws(()=>checkPackage(path,tag,{restore:true}),/wrong_package/);
  }
});
