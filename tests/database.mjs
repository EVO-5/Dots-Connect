import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

export const server=resolve('plugins/dots-in-telegram/relay/dist/server');
const migrations=resolve(server,'../.openai/drizzle');
const read=f=>readFileSync(resolve(migrations,f),'utf8');
const schema=JSON.parse(read('meta/_journal.json')).entries.map(({tag})=>read(tag+'.sql')).join('\n');
export const db=new DatabaseSync(':memory:');
db.exec(schema);
let mf,binding,ops=[],rowsRead=0,rowsWritten=0;
if(process.env.MINIFLARE){
  const {Miniflare}=createRequire(import.meta.url)(process.env.MINIFLARE);
  mf=new Miniflare({cf:false,host:'127.0.0.1',modules:true,script:'export default {fetch(){return new Response()}}',d1Databases:['DB']});
  binding=await mf.getD1Database('DB');
  for(const sql of schema.split('--> statement-breakpoint').map(x=>x.trim()).filter(Boolean))
    await binding.prepare(sql).run();
}
export const emulator=()=>binding;
export async function close(){await mf?.dispose()}
export const totals=()=>ops.splice(0);
export function usage(){
  const stats={rowsRead,rowsWritten};
  rowsRead=rowsWritten=0;
  return stats;
}
const tables=['directory','buffer','events','actions','peer_limits'];
export const snapshot=()=>tables.map(t=>db.prepare('SELECT * FROM '+t).all());
export function reset(){
  for(const table of tables)db.exec('DELETE FROM '+table);
  db.exec('DELETE FROM sqlite_sequence');
  DB.fault=null;
  totals();
}

function execute(text,params,mode){
  const q=db.prepare(text);
  const args=/\?\d/.test(text)?[Object.fromEntries(params.map((p,i)=>[String(i+1),p]))]:params;
  if(mode==='first')return q.get(...args)??null;
  if(mode==='all')return {success:true,results:q.all(...args)};
  return {success:true,meta:q.run(...args)};
}
export const DB={
  prepare(text){
    const build=params=>{
      const raw=binding && (params.length?binding.prepare(text).bind(...params):binding.prepare(text));
      async function run(mode){
        ops.push(/^\s*(SELECT|WITH RECURSIVE)/i.test(text)?'r':'w');
        const fake=DB.fault?.(text,params);
        if(fake!==undefined)return fake;
        if(!raw)return execute(text,params,mode);
        const res=await (mode==='run'?raw.run():raw.all());
        rowsRead+=res.meta.rows_read;rowsWritten+=res.meta.rows_written;
        return mode==='first'?(res.results[0]??null):res;
      }
      return {raw,text,params,bind:(...args)=>build(args),first:()=>run('first'),all:()=>run('all'),run:()=>run('run')};
    };
    return build([]);
  },
  async batch(statements){
    ops.push('batch');
    if(binding)return binding.batch(statements.map(s=>s.raw));
    db.exec('BEGIN');
    try{
      const results=statements.map(s=>execute(s.text,s.params,'run'));
      db.exec('COMMIT');
      return results;
    }catch(e){db.exec('ROLLBACK');throw e}
  }
};
