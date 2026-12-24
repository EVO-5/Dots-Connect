// Stage one self-contained skill from the verified Setup tree. No host writes.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join,posix,resolve} from 'node:path';
import {realpathSync} from 'node:fs';

const root=resolve(import.meta.dirname,'../..');
const files=new Map(['SKILL.md','agents/openai.yaml','scripts/policy.mjs','references/roles.md']
  .map(file=>['telegram-operator/'+file,file]));
for(const name of ['social','send-message','rich-message','media'])
  files.set('telegram-'+name+'/SKILL.md','references/'+name+'.md');

export function stageWork(folder){
  const bundle=[];
  for(const [src,dest] of files){
    let body=readFileSync(join(root,src),'utf8');
    if(dest.endsWith('.md')){
      body=body.replaceAll('\r\n','\n');
      if(dest!=='SKILL.md')body=body.replace(/^---\n[\s\S]*?\n---\n+/,'');
      body=body.replace(/\]\(([^)#]+)(#[^)]+)?\)/g,(_,href,anchor='')=>{
        // These keys and Markdown links use slashes even on a Windows checkout.
        const target=files.get(posix.join(posix.dirname(src),href));
        if(!target)throw Error('Unexpected Work dependency: '+href);
        return ']('+posix.relative(posix.dirname(dest),target)+anchor+')';
      });
    }
    bundle.push([dest,body]);
  }
  const out=join(folder,'telegram-operator');
  mkdirSync(out);
  for(const [dest,body] of bundle){
    mkdirSync(dirname(join(out,dest)),{recursive:true});
    writeFileSync(join(out,dest),body,{flag:'wx'});
  }
}
// Node resolves symlinks for the main module, but argv can still say /tmp.
if(import.meta.main ?? (process.argv[1] && realpathSync(process.argv[1])===realpathSync(import.meta.filename)))
  stageWork(process.argv[2]);
