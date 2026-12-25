// Offline identity boundary check. Pass the locally built v0.1.0 preview or v0.1.1 ZIP.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {checkPackage,verifyCandidate} from '../plugins/dots-connect/skills/upgrade-telegram/scripts/upgrade.mjs';

const prior=resolve(process.argv[2]);
const current='output/Dots-Connect-Setup-v0.2.0-dev.3.zip';
const sha=path=>'sha256:'+createHash('sha256').update(readFileSync(path)).digest('hex');
const original=sha(prior);
const sameId=original==='sha256:ca8b9a0b3b3c93fc8012add902767b6a03fd81cd0dd49ae270fdabb8ae088ee2';
if(sameId){
  checkPackage(prior,'v0.1.1');
  assert.throws(()=>checkPackage(prior,'v0.2.0-dev.3'),/wrong_package/);
}else{
  assert.equal(original,'sha256:6dcac66769c2ca5f6e4b5b07d87ce9845f8f148d33dba27c0c1db911cadab5ad');
  assert.throws(()=>checkPackage(prior,'v0.1.29',{restore:true}),/wrong_package/);
}
const tag='v'+JSON.parse(readFileSync('package.json')).version;
checkPackage(current,tag);
const receipt=verifyCandidate(readFileSync(current),tag,sha(current));
assert.equal(sha(prior),original);
console.log('Prior artifact distinguished, original preserved. Fresh Setup only.',receipt);
