// Check source trees with or without Git metadata.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {posix as path} from 'node:path';

function* walk(dir) {
  for (const e of readdirSync(dir,{withFileTypes:true})) {
    if (['.git','node_modules','output','dist'].includes(e.name)) continue;
    const file=path.join(dir,e.name);
    if (e.isDirectory()) yield* walk(file);
    else if (e.isFile()) yield file;
  }
}
const files = new Set(walk('.'));
const docs = [...files].filter(p=>p.endsWith('.md'));
const body = p=>readFileSync(p,'utf8');
const index = 'docs/README.md';
const plugin = 'plugins/dots-connect/';
const readmes = ['README.md','README.uk.md'];
const logos = ['dots-icon','dots-site'].map(n=>plugin+'relay/'+n+'.png');
const graphics = [...files].filter(p=>/\.(?:png|svg|jpe?g|webp|gif|ico|pdf|zip|avif)$/i.test(p));
assert.deepEqual(graphics.sort(),logos);
const repo='https://github.com/EVO-5/Dots-Connect';
const metadata=JSON.parse(body(plugin+'plugin.json'));
const ui=metadata.extensions['com.openai'].interface;
assert.equal(metadata.repository,repo);
assert.equal(metadata.homepage,repo+'#readme');
assert.equal(ui.websiteURL,metadata.homepage);
assert.equal(ui.supportURL,repo+'/issues');
assert.equal(ui.displayName,'Dots Connect');
assert.equal(metadata.name,'dots-connect');
assert.equal(metadata.version,'0.2.0-dev.3');
const marketplace=JSON.parse(body('.agents/plugins/marketplace.json'));
assert.equal(marketplace.plugins.length,1);
assert.equal(marketplace.plugins[0].name,metadata.name);
assert.equal(marketplace.plugins[0].source.path,'./'+plugin.slice(0,-1));
const release=repo+'/releases/tag/v'+metadata.version;
const targets = new Map(docs.map(p=>[p,new Set()]));
const anchors = new Map();
const parsed = new Map();
for (const p of docs) {
  const text = body(p).replace(/^\x60\x60\x60.*?^\x60\x60\x60/gms,'');
  parsed.set(p,text);
  const ids = new Set([...text.matchAll(/<a id="([^"]+)"/g)].map(m=>m[1]));
  for (const [,h] of text.matchAll(/^#{1,6} +(.+)$/gm))
    ids.add(h.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu,'').replaceAll(' ','-'));
  anchors.set(p,ids);
}
let checked=0;
for (const [p,text] of parsed) {
  for (const [,href] of text.matchAll(/(?:\]\(|<img src=")([^")\s]+)/g)) {
    if (/^https?:/.test(href)) {
      if (href.startsWith(repo.slice(0,repo.lastIndexOf('/')+1))) assert([repo,repo+'/issues'].includes(href),p);
      assert(!href.includes('/releases/') && !href.includes('/issues/'),p);
      continue;
    }
    const [file,hash]=href.split('#').map(decodeURIComponent);
    const to=file?path.join(path.dirname(p),file):p;
    const ok=files.has(to)||(to.endsWith('/') && [...files].some(f=>f.startsWith(to)));
    assert(ok,p+' → '+href);
    if (hash && anchors.has(to)) assert(anchors.get(to).has(hash),p+' → '+href);
    if (p!==to && targets.has(to)) targets.get(p).add(to);
    checked++;
  }
}
for (const p of docs) {
  if(p===index) continue;
  assert(targets.get(index).has(p),'Missing from index: '+p);
  // Bundled skills must also work without this repository or the private owner tools.
  if (p.startsWith(plugin)) {
    const peers=[...targets.get(p)].filter(t=>t.startsWith(plugin)&&targets.get(t).has(p));
    assert(peers.length,'No local return path: '+p);
  } else assert(targets.get(p).has(index),'No index link: '+p);
}
for(const p of readmes) {
  const s=body(p);
  for (const value of ['SHA256SUMS','sha256sum -c SHA256SUMS','output/Dots-Connect-Setup-v0.2.0-dev.3.zip',
    'npm ci','npm run build','npm test','npm run coverage','npm run check:package',
    '# Dots Connect',':Duck','v0.2.0-dev.3','dots-connect','0.1.33','ChatGPT Sites',repo,repo+'/issues','Dots Connect',logos[0],'Free','Go','telegram.message.received'])
    assert(s.includes(value),p+' missing '+value);
  assert(!s.includes('git rev-parse')&&!s.includes(release)&&s.includes('](#build)'));
  assert(targets.get(p).has(readmes.find(t=>t!==p)));
}
// Normalize the two intentional language switches before comparing the guides.
const outline=p=>({
  headings:[...body(p).matchAll(/^(#+) /gm)].map(m=>m[1]),
  diagrams:body(p).split('\x60\x60\x60mermaid').length-1,
  destinations:[...parsed.get(p).matchAll(/\]\(([^)]+)\)/g)]
    .map(m=>m[1].replace(/(README|quick-start)\.uk\.md$/, '$1.md')).sort()
});
assert.deepEqual(outline(readmes[0]),outline(readmes[1]));
const flow=body('docs/onboarding/README.md');
assert(flow.includes('\x60\x60\x60mermaid') && flow.includes('Work task'));
console.log(docs.length,'indexed Markdown files,',checked,'relative links and anchors checked');
