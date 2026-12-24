// Exercise the real D1 emulator's cascading triggers with synthetic rows.
// The separate capacity check uses only webhook entry points.
const {accept,chain,emulator,close}=await import('./harness.mjs');
const {assert,advance}=await import('../fixture.mjs');
try{
  const db=emulator();
  const first=await accept(100);
  await db.prepare(`WITH RECURSIVE seq(n) AS (VALUES (1) UNION ALL SELECT n+1 FROM seq WHERE n<99)
    INSERT INTO events(scope,id,chat,topic,received,expires,status,route,payload)
    SELECT 'fixture',n,'c','t',?1,?2,'pending','stub','stub' FROM seq`).bind(Date.now(),Date.now()+3600000).run();
  await db.prepare("UPDATE events SET status='accepted' WHERE scope='fixture'").run();
  const count=async()=> (await db.prepare('SELECT count(*) AS n FROM buffer').first()).n;
  assert.equal(await count(),100);
  assert.equal((await chain(first)).stop,'root');
  const last=await accept(101);
  assert.equal(await count(),101);
  assert.equal((await chain(first)).stop,'root');
  advance(3600000);
  assert.equal((await chain(last)).error,'event_unavailable');
  await accept(102);
  assert.equal(await count(),1);
  assert.equal((await db.prepare("SELECT count(*) AS n FROM events WHERE payload IS NOT NULL").first()).n,1);
  console.log('D1 emulator: no eviction above 100, idle expiry, next-event cleanup passed');
}finally{await close()}
