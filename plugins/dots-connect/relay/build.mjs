import { compile } from 'tailwindcss';
import { build, transform } from 'esbuild';
import { rmSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

if (process.versions.node.split('.')[0] !== '24') throw Error('Use Node.js 24');
const bundle = await build({
  entryPoints: ['widget.jsx'], bundle: true, write: false, outdir: 'dist',
  format: 'iife', jsx: 'automatic', minify: true, legalComments: 'inline',
  loader: { '.png': 'dataurl', '.module.css': 'local-css' }, define: { 'process.env.NODE_ENV': '"production"' }
});
const asset = suffix => bundle.outputFiles.find(f => f.path.endsWith(suffix)).text;
const styles = resolve(import.meta.dirname, 'node_modules/@openai/apps-sdk-ui/dist/es/styles');
const css = ['base', 'variables-primitive', 'variables-semantic', 'variables-components']
  .map(name => readFileSync(join(styles, name + '.css'), 'utf8')).join('\n');
const html = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'
  + (await compile(css)).build([]) + asset('.css') + '</style><body><div id="root"></div><script>'
  + asset('.js').replace(/<\/script/gi, '<\\/script') + '</script></body></html>';

rmSync('dist',{force:true,recursive:true});
mkdirSync('dist/server', { recursive: true });
for (const file of ['media.js','actions.js','chain.js','sql.js','index.js', 'i18n.js', 'activity.js', 'events.js', 'schema.js', 'retrieval.js', 'delivery.js', 'receipts.js', 'overview.js', 'peers.js', 'reactions.js', 'rich.js', 'store.js', 'outbound.js', 'pairing.js']) cpSync(file, 'dist/server/' + file);
// The Site follows the OS theme. The chat widget uses its MCP host theme.
const siteTheme = ['variables-primitive','variables-semantic']
  .map(name => readFileSync(join(styles,name+'.css'),'utf8')).join('\n')
  .replace(/:where\(\[data-theme="dark"\]\)\s*\{([^{}]*)\}/g,
    '@media (prefers-color-scheme: dark) { :where(:root) { $1 } }');
if (!siteTheme.includes('prefers-color-scheme')) throw Error('Check the Apps SDK UI theme selectors');
const theme = await transform((await compile(siteTheme)).build([]),{loader:'css',minify:true});
// Keep static artwork separate from owner-only dashboard data and the MCP widget.
const logo = readFileSync('dots-site.png').toString('base64');
const brand = 'data:image/png;base64,' + readFileSync('dots-icon.png').toString('base64');
writeFileSync('dist/server/logo.js', 'export const brand = '+JSON.stringify(brand)+';\nexport default ' + JSON.stringify(logo) + ';\n');
const setup = readFileSync('setup.js','utf8').replace('/* sdk-theme */',()=>theme.code);
writeFileSync('dist/server/setup.js',setup);
writeFileSync('dist/server/widget.js', 'export default ' + JSON.stringify(html) + ';\n');
cpSync('.openai/hosting.json', 'dist/.openai/hosting.json');

cpSync('drizzle','dist/.openai/drizzle',{recursive:true});
