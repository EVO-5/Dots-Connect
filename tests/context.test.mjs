import test from 'node:test';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
// Each run exercises the built Worker with a fresh in-memory database.
for (const mode of ['context','retry','capacity','race','serial']) {
  test('SQL invariants · '+mode,()=>{
    const run=spawnSync(process.execPath,['tests/sql/verify.mjs',mode],{encoding:'utf8'});
    assert.equal(run.status,0,run.stderr);
    assert(JSON.parse(run.stdout));
  });
}
