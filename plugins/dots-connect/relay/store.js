const bytes = s => new TextEncoder().encode(s);
const hex = data => Array.from(new Uint8Array(data), b => b.toString(16).padStart(2, '0')).join('');
export const hash = async s => hex(await crypto.subtle.digest('SHA-256', bytes(s)));
export function equal(a, b) {
  if (!a || !b || typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; ++i) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export async function mac(key, value) {
  const hmac = await crypto.subtle.importKey('raw', key, {name:'HMAC', hash:'SHA-256'}, false, ['sign']);
  return crypto.subtle.sign('HMAC', hmac, bytes(value));
}
const deriveBytes = (env, label) =>
  mac(bytes(env.TELEGRAM_BOT_TOKEN), JSON.stringify(['dots-v1', env.SITE_ORIGIN, env.OWNER_EMAIL, label]));
export const derive = async (env, label) => hex(await deriveBytes(env, label));

// Bind ciphertext to the exact record key.
async function storageKey(env) {
  return crypto.subtle.importKey('raw', await deriveBytes(env,'state'), 'AES-GCM', false, ['encrypt','decrypt']);
}
// One base64 envelope for every record, including the connection.
function encode(bytes) {
  let binary = '';
  for (let i=0;i<bytes.length;i+=8192)
    binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
}
function decode(value) {
  return Uint8Array.from(atob(value),c=>c.charCodeAt(0));
}
const binding = (env,owner,bot) => hash(JSON.stringify(['binding-v1',env.SITE_ORIGIN,env.OWNER_EMAIL,owner,bot]));
const checksum = ({iv,data,binding,keyTag}) => hash(JSON.stringify([iv,data,binding,keyTag]));
const keyTag = env => derive(env,'connection-key-check');
const params = (name,iv) => ({name:'AES-GCM',iv,additionalData:bytes(name)});

async function seal(env,name,record) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const data=await crypto.subtle.encrypt(params(name,iv),await storageKey(env),bytes(JSON.stringify(record)));
  return {iv:encode(iv),data:encode(new Uint8Array(data))};
}
async function openRecord(env,name,{iv,data}) {
  const plain=await crypto.subtle.decrypt(params(name,decode(iv)),await storageKey(env),decode(data));
  return JSON.parse(new TextDecoder().decode(plain));
}
export {seal,openRecord};
export async function loadRecord(env,name) {
  const file = await env.DB.prepare('SELECT revision,envelope FROM directory WHERE k=?').bind(name).first();
  if (!file) return null;
  let envelope;
  try { envelope=JSON.parse(file.envelope); }
  catch { throw Error('unreadable'); }
  if (typeof envelope?.data!=='string' || typeof envelope.iv!=='string') throw Error('unreadable');
  if (name==='connection' && envelope.keyTag && envelope.keyTag!==await keyTag(env)) {
    if (envelope.digest!==await checksum(envelope)) throw Error('unreadable');
    throw Object.assign(Error('rotated'),{revisionId:file.revision,envelope});
  }
  const record=await openRecord(env,name,envelope).catch(()=>{throw Error('unreadable')});
  return {...record,revisionId:file.revision};
}

// Conditional create or compare-and-swap. Never overwrite on a lost race.
async function serialized(env,name,record) {
  const envelope=await seal(env,name,record);
  if (name==='connection' && (record.owner && record.botId || record.reviewOwner)) {
    // Only an unbound, explicitly whitelisted review can be replaced after token change.
    const pending=record.reviewOwner && Object.keys(record).every(k=>['reviewOwner','review','offer','until'].includes(k));
    envelope.binding=pending ? await binding(env,record.reviewOwner,'pending') :
      await binding(env,record.owner,record.botId);
    envelope.keyTag=await keyTag(env);
    envelope.digest=await checksum(envelope);
  }
  return JSON.stringify(envelope);
}
export async function writeRecord(env,name,{revisionId,...record}) {
  const revision=crypto.randomUUID();
  const body=await serialized(env,name,record);
  const stmt=revisionId
    ? env.DB.prepare('UPDATE directory SET revision=?,envelope=? WHERE k=? AND revision=?').bind(revision,body,name,revisionId)
    : env.DB.prepare('INSERT INTO directory(k,revision,envelope) VALUES(?,?,?) ON CONFLICT(k) DO NOTHING').bind(name,revision,body);
  const {success,meta}=await stmt.run();
  if(!success)throw Error('storage');
  return meta.changes ? {...record,revisionId:revision} : null;
}
export async function state(env) {
  return await loadRecord(env,'connection') ?? {};
}
export async function save(env,s,patch) {
  const next = await writeRecord(env,'connection',{...s,...patch});
  if (!next) throw Error('changed');
  return next;
}

// The owner must explicitly confirm the same bot in the authenticated card.
// Never infer recovery from a database error, corrupt record, or another identity.
export async function recoveryState(env,owner,problem) {
  const botId=Number(env.TELEGRAM_BOT_TOKEN.split(':')[0]);
  if (problem.message!=='rotated') throw Error(problem.message==='unreadable'?'unreadable':'storage');
  if (problem.envelope.binding===await binding(env,owner,'pending'))
    return {revisionId:problem.revisionId,reviewOwner:owner,pendingChange:true};
  if (problem.envelope.binding!==await binding(env,owner,botId)) throw Error('different_bot');
  return {revisionId:problem.revisionId,owner,botId,recovery:problem.envelope};
}
// D1 batch is transactional. Each delete depends on the same unchanged
// binding. The last statement replaces it with a clean, unpaired connection.
export async function resetSameBot(env,s,cancel=false) {
  const {owner,botId,revisionId,recovery}=s;
  if(!owner || String(botId)!==env.TELEGRAM_BOT_TOKEN.split(':')[0] ||
      recovery?.binding!==await binding(env,owner,botId) || recovery.digest!==await checksum(recovery) ||
      recovery.keyTag===await keyTag(env))throw Error('identity');
  const old=JSON.stringify(recovery), rev=crypto.randomUUID();
  const match="k='connection' AND revision=? AND envelope=?";
  if(cancel) {
    // Invalidate all outstanding approvals while keeping the old ciphertext intact.
    const res=await env.DB.prepare('UPDATE directory SET revision=? WHERE '+match).bind(rev,revisionId,old).run();
    if(res.meta.changes!==1)throw Error('changed');
    return s;
  }
  const clean={owner,botId,connected:false};
  const body=await serialized(env,'connection',clean);
  const wipe=['events','buffer','actions','peer_limits','directory'].map(table=>{
    const except=table==='directory'?"k<>'connection' AND ":'';
    return env.DB.prepare('DELETE FROM '+table+' WHERE '+except+'EXISTS (SELECT 1 FROM directory WHERE '+match+')')
      .bind(revisionId,old);
  });
  const bind=env.DB.prepare('UPDATE directory SET revision=?,envelope=? WHERE '+match).bind(rev,body,revisionId,old);
  const result=await env.DB.batch([...wipe,bind]).catch(()=>{throw Error('storage')});
  if(result.at(-1).meta.changes!==1)throw Error('changed');
  return {...clean,revisionId:rev};
}
