// Offline Setup verification. No network fetch. Release parsing uses an offline fixture.
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const fixtureOrigin='https://example.invalid';
const check=(ok,reason)=>{if(!ok)throw Error(reason)};
const tag=/^v(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const candidate=/^v(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})-(?:dev(?:\.[1-9]\d{0,5})?|rc\.[1-9]\d{0,5})$/;
const assetName=v=>'Dots-Connect-Setup-'+v+'.zip';

export function releaseAsset(release,requested){
  const v=release.tag_name;
  check(typeof v==='string' && tag.test(v) && release.draft===false &&
    release.prerelease===false && (requested==='latest'||requested===v),'not_stable_release');
  const matches=release.assets.filter(a=>a.name===assetName(v));
  check(matches.length===1,'missing_or_ambiguous_asset');
  const a=matches[0];
  check(a.browser_download_url===fixtureOrigin+'/releases/download/'+v+'/'+a.name,
    'unexpected_source');
  check(/^sha256:[a-f0-9]{64}$/.test(a.digest),'missing_digest');
  return {tag:v,name:a.name,url:a.browser_download_url,digest:a.digest};
}

export function verifyCandidate(bytes,v,digest){
  check(typeof v==='string' && candidate.test(v),'not_candidate');
  return compare(bytes,v,digest);
}

export function verify(bytes,v,digest){
  check(typeof v==='string' && tag.test(v),'not_stable_release');
  return compare(bytes,v,digest);
}
function compare(bytes,v,digest){
  const sha='sha256:'+createHash('sha256').update(bytes).digest('hex');
  check(sha===digest,'digest_mismatch');
  return {tag:v,bytes:bytes.length,digest:sha};
}

export function checkPackage(path,v,{restore=false}={}){
  const unzip=(...args)=>execFileSync('unzip',args,{encoding:'utf8',maxBuffer:512000});
  check(!path.startsWith('-'),'bad_path');
  const names=unzip('-Z1',path).trim().split('\n');
  check(new Set(names).size===names.length && names.every(p=>
    /^[a-zA-Z0-9_.\/-]+$/.test(p)&&!p.startsWith('/')&&!p.split('/').includes('..')),'unsafe_entries');
  const m=JSON.parse(unzip('-p',path,'plugin.json'));
  check(m.name==='dots-connect'&&'v'+m.version===v&&
    m.extensions?.['com.openai']?.interface?.displayName==='Dots Connect'&&
    m.extensions?.['com.openai']?.onboardingSkill==='./skills/connect-telegram/SKILL.md','wrong_package');
  check(names.includes('relay/index.js')&&names.includes('relay/.openai/hosting.json'),'missing_relay');
  // An owner-pinned restore point may predate the current role bundle.
  if(restore){
    check(tag.test(v),'not_stable_release');
    check(names.includes('skills/connect-telegram/SKILL.md'),'missing_skill');
    return;
  }
  for(const name of ['connect-telegram','dot-space','dot-github','rollback-telegram','add-telegram-bot','upgrade-telegram','telegram-help','telegram-operator',
      'telegram-social','telegram-send-message','telegram-rich-message','telegram-media','telegram-social-test'])
    check(names.includes('skills/'+name+'/SKILL.md') && names.includes('skills/'+name+'/agents/openai.yaml'),'missing_skill');
  for(const file of ['telegram-help/references/manual.md',
    'connect-telegram/references/steps.md','connect-telegram/scripts/work.mjs',
    'upgrade-telegram/references/checks.md',
    'dot-space/references/records.md',
    'dot-space/scripts/links.mjs','upgrade-telegram/scripts/upgrade.mjs','upgrade-telegram/scripts/migrations.mjs',
      'telegram-operator/references/roles.md','telegram-operator/scripts/policy.mjs',
      'telegram-help/references/quick-start.md','telegram-help/references/quick-start.uk.md',
      'telegram-help/references/acceptance.md','telegram-help/references/changes.md'])
    check(names.includes('skills/'+file),'missing_reference');
}

export function reviewQueue(snapshot){
  const q=snapshot?.queue;
  const fields=['newest','dispatching','waiting','deferred','busy','review','standalone_unconfirmed'];
  check(snapshot?.subscribed===true && fields.every(k=>Number.isSafeInteger(q?.[k])&&q[k]>=0),
    'queue_unverified');
  if(q.review||q.standalone_unconfirmed)return 'review_without_retry';
  if(q.busy||q.dispatching)return 'wait_for_current_work';
  if(q.waiting||q.deferred)return 'finish_pending_work';
  return 'check_handoff_and_scheduled';
}

// Compose only from the reviewed target package and approved plain-text rules.
// Private rule text never goes in command-line arguments, stdout or a release.
export function compose(skill,rules){
  const matches=[...skill.matchAll(/^> (Handle each distinct .+)$/gm)];
  const base=matches[0]?.[1];
  check(matches.length===1 && base.includes('Telegram Operator') && base.includes('openMessage') && base.includes('125000 bytes'),
    'missing_current_base');
  check(typeof rules==='string' && !/markSeen|^Owner rules\s*$|telegram\.message\.received|TELEGRAM_BOT_TOKEN|whsec_|\b\d{5,20}:[\w-]{30,100}|^> Handle each distinct/im.test(rules),
    'review_owner_rules');
  const extra=rules.trim();
  return extra ? base+'\n\nOwner rules\n'+extra : base;
}

async function main([cmd,a,b,c]){
  if(cmd==='compose'){
    const skill=await readFile(new URL('../../telegram-operator/SKILL.md',import.meta.url),'utf8');
    const prompt=compose(skill,await readFile(a,'utf8'));
    await writeFile(b,prompt,{mode:0o600,flag:'wx'});
    return {prepared:true};
  }
  if(cmd==='queue')return reviewQueue(JSON.parse(await readFile(a,'utf8')));
  if(['verify','verify-candidate','verify-restore'].includes(cmd)){
    const receipt=(cmd==='verify-candidate'?verifyCandidate:verify)(await readFile(a),b,c);
    checkPackage(a,b,{restore:cmd==='verify-restore'});
    return receipt;
  }
  throw Error(cmd==='fetch'?'source_only_no_release_fetch':'expected_verify_or_queue');
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  main(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x))).catch(e=>{
    console.error(/^[a-z_]+$/.test(e.message)?e.message:'upgrade_check_failed');
    process.exitCode=1;
  });
}
