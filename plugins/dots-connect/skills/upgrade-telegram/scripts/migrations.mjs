// Prepare a new migration folder in scratch. Never edit the installed history.
import {readFile,writeFile,cp,mkdir} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';

const read=async(d,file)=>JSON.parse(await readFile(join(d,'meta',file),'utf8'));
const save=(d,file,value)=>writeFile(join(d,'meta',file),JSON.stringify(value,null,2)+'\n');
const number=n=>String(n).padStart(4,'0');
const snapshot=(d,n)=>read(d,number(n)+'_snapshot.json');
const journal='_journal.json';
const valid=entries=>entries.length>0 && entries.every((e,i)=>e.idx===i &&
  /^\d{4}_[a-z0-9_]+$/.test(e.tag) && e.tag.startsWith(number(i)+'_') &&
  Number.isSafeInteger(e.when) && (!i||e.when>entries[i-1].when));

export async function stageHistory(installed,release,output){
  if([installed,release].some(p=>(resolve(output)+sep).startsWith(resolve(p)+sep)))
    throw Error('use_fresh_output');
  const current=await read(installed,journal),target=await read(release,journal);
  if(current.dialect!=='sqlite'||target.dialect!=='sqlite'||
     !valid(current.entries)||!valid(target.entries))throw Error('invalid_journal');
  const last=current.entries.at(-1);
  const base=await snapshot(installed,last.idx);
  const match=target.entries.find(e=>e.when===last.when);
  if(!match)throw Error('unknown_migration');
  const expected=await snapshot(release,match.idx);
  if(!isDeepStrictEqual({...base,prevId:null},{...expected,prevId:null}))
    throw Error('schema_conflict');
  const sql=(d,e)=>readFile(join(d,e.tag+'.sql'));
  if(!(await sql(installed,last)).equals(await sql(release,match)))throw Error('sql_conflict');
  await mkdir(output);
  await cp(installed,output,{recursive:true});
  let parent=base.id;
  const appended=[];
  for(const change of target.entries.slice(match.idx+1)){
    const next=await snapshot(release,change.idx);
    if(next.prevId!==parent)throw Error('broken_chain');
    const idx=current.entries.length;
    const tag=number(idx)+change.tag.slice(4);
    await writeFile(join(output,tag+'.sql'),await sql(release,change),{flag:'wx'});
    await save(output,number(idx)+'_snapshot.json',next);
    current.entries.push({...change,idx,tag});
    appended.push(tag);
    parent=next.id;
  }
  await save(output,journal,current);
  return appended;
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  stageHistory(...process.argv.slice(2)).then(tags=>console.log(JSON.stringify(tags)))
    .catch(()=>{console.error('migration_review_required');process.exitCode=1});
}
