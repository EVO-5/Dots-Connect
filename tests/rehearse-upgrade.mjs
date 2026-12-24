// Local copy rehearsal only. Usage after build: node tests/rehearse-upgrade.mjs <official-0.1.28.zip>
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,readdirSync,renameSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {stageHistory} from '../plugins/dots-in-telegram/skills/upgrade-telegram/scripts/migrations.mjs';

const prior=resolve(process.argv[2]);
const digest='sha256:d1d2f64ef095a85f2c98e9326d912dc827070556da07089eef6d50e50a2a69a3';
const current='output/Dots-in-Telegram-Setup.zip';
const helper='plugins/dots-in-telegram/skills/upgrade-telegram/scripts/upgrade.mjs';
const sha=path=>'sha256:'+createHash('sha256').update(readFileSync(path)).digest('hex');
const version=JSON.parse(readFileSync('package.json')).version;
const check=(op,file,tag,hash)=>JSON.parse(execFileSync(process.execPath,[helper,op,file,'v'+tag,hash]));
assert.equal(check('verify-restore',prior,'0.1.28',digest).digest,digest);
assert.equal(check(version.includes('-rc.')?'verify-candidate':'verify',current,version,sha(current)).digest,sha(current));
const tmp=mkdtempSync(join(tmpdir(),'dots-rehearsal-'));
const active=join(tmp,'active'), backup=join(tmp,'backup'), next=join(tmp,'next');
const files=dir=>Object.fromEntries(readdirSync(dir,{recursive:true,withFileTypes:true})
  .filter(item=>item.isFile()).map(item=>{
    const file=join(item.parentPath,item.name);
    return [file.slice(dir.length+1),sha(file)];
  }));
try {
  for(const [zip,dir] of [[prior,active],[current,next]])execFileSync('unzip',['-q',zip,'-d',dir]);
  const base=files(active),target=files(next);
  const sql=dir=>join(dir,'relay/drizzle');
  assert.deepEqual(await stageHistory(sql(active),sql(next),join(tmp,'staged')),[]);
  assert.deepEqual(files(sql(active)),files(sql(next)));
  assert(!base['skills/telegram-operator/SKILL.md']);
  assert(target['skills/telegram-operator/SKILL.md']);
  renameSync(active,backup);
  renameSync(next,active);
  assert.deepEqual(files(active),target);
  renameSync(active,next);
  renameSync(backup,active);
  assert.deepEqual(files(active),base);
  console.log('Local only',Object.keys(base).length,'→',Object.keys(target).length,'→',Object.keys(base).length,'files, identical SQL and restored bytes');
} finally {
  rmSync(tmp,{recursive:true,force:true});
}
