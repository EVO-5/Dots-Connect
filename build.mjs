// Package exactly the files that GitHub marketplace users receive.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, utimesSync, chmodSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = import.meta.dirname;
const plugin = join(root, 'plugins/dots-connect');
const relay = join(plugin, 'relay');
const manifest = JSON.parse(readFileSync(join(plugin, 'plugin.json')));
if (manifest.name !== 'dots-connect' || manifest.version !== JSON.parse(readFileSync(join(root, 'package.json'))).version)
  throw Error('Unexpected Dots Connect Setup identity');
const asset = 'Dots-Connect-Setup-v' + manifest.version + '.zip';
if (process.versions.node.split('.')[0] !== '24') throw Error('Use Node.js 24');
// npm.cmd is a shell script on Windows. Run the calling npm CLI under this Node instead.
const npm = process.env.npm_execpath;
for (const args of [['ci'], ['run', 'build']]) {
  execFileSync(npm ? process.execPath : 'npm', npm ? [npm,...args] : args, { cwd: relay, stdio: 'inherit' });
}

const out = join(root, 'output');
mkdirSync(out, { recursive: true });
const dir = mkdtempSync(join(out, '.package-'));
try {
  const archive = join(dir, 'Setup.zip');
  const files = ['LICENSE','plugin.json', 'relay/media.js', 'relay/dots-icon.png', 'relay/dots-site.png',
    ...['add-telegram-bot','dot-space','dot-github','rollback-telegram','connect-telegram','telegram-help','upgrade-telegram','telegram-operator',
        'telegram-social','telegram-send-message','telegram-media','telegram-rich-message','telegram-social-test']
      .flatMap(name=>['SKILL.md','agents/openai.yaml'].map(path=>'skills/'+name+'/'+path)),
    'skills/telegram-help/references/manual.md',
    'skills/connect-telegram/references/steps.md','skills/connect-telegram/scripts/work.mjs',
    'skills/upgrade-telegram/references/checks.md',
    'skills/dot-space/references/records.md',
    'skills/dot-space/scripts/links.mjs','skills/upgrade-telegram/scripts/upgrade.mjs','skills/upgrade-telegram/scripts/migrations.mjs',
    'skills/telegram-operator/scripts/policy.mjs','skills/telegram-operator/references/roles.md',
    ...['quick-start.md','quick-start.uk.md','acceptance.md','changes.md'].map(path=>'skills/telegram-help/references/'+path),
    'relay/.openai/hosting.json', 'relay/package.json', 'relay/package-lock.json',
    'relay/actions.js','relay/chain.js','relay/sql.js',
    'relay/drizzle/0003_mailbox.sql','relay/drizzle/meta/0003_snapshot.json',
    'relay/drizzle/0002_work_queue.sql','relay/drizzle/meta/0002_snapshot.json',
    'relay/drizzle/0001_event_order.sql','relay/drizzle/meta/0001_snapshot.json',
    'relay/drizzle/0000_relay_sql.sql','relay/drizzle/meta/0000_snapshot.json','relay/drizzle/meta/_journal.json',
    'relay/index.js', 'relay/activity.js', 'relay/setup.js', 'relay/i18n.js', 'relay/pairing.js', 'relay/events.js', 'relay/schema.js', 'relay/retrieval.js', 'relay/delivery.js', 'relay/receipts.js', 'relay/overview.js', 'relay/peers.js', 'relay/reactions.js', 'relay/rich.js', 'relay/store.js', 'relay/outbound.js', 'relay/build.mjs', 'relay/widget.jsx', 'relay/widget.css'
  ].sort();
  // Normalize only staging copies. Rebuilding a checkout must not touch sources.
  const epoch = new Date('2000-01-01T00:00:00Z');
  for (const file of files) {
    const copy = join(dir, file);
    mkdirSync(dirname(copy), {recursive:true});
    writeFileSync(copy,readFileSync(join(file==='LICENSE'?root:plugin,file)),{mode:0o644});
    chmodSync(copy,0o644);
    utimesSync(copy,epoch,epoch);
  }
  execFileSync('zip', ['-qX9', archive, ...files], {cwd:dir, env:{...process.env,TZ:'UTC',ZIPOPT:''}});
  const bytes = readFileSync(archive).length;
  if (bytes > 250000) throw Error('Setup ZIP exceeds 250 kB');
  if (bytes > 200000) console.warn('Setup ZIP above 200 kB target:',bytes);
  execFileSync('unzip', ['-tqq',archive]);
  renameSync(archive, join(out, asset));
} finally {
  rmSync(dir, { recursive:true, force:true });
}
