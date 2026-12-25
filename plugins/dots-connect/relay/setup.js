import {untilClosed} from './sql.js';
import { language, languages, translator, progress, testLabel } from './i18n.js';
import { summarize } from './overview.js';
// Server-rendered owner view. No credential inputs. The copy helper has no network access.
const safe = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

const css = `
/* sdk-theme */
:root{color-scheme:light dark;--bg:var(--color-surface-secondary);--paper:var(--color-surface);--ink:var(--color-text);--sub:var(--color-text-secondary);--line:var(--color-border-strong);--wash:var(--color-surface-secondary);--brand:var(--green);--mint:var(--green-bg);--button:var(--color-background-primary-solid);--on:var(--color-text-primary-solid);--alert:var(--color-text-warning-surface);--warn:var(--color-background-warning-surface);--danger:var(--color-background-danger-solid)}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:1rem/1.5 var(--font-sans);min-height:100svh;display:grid;grid-template-columns:minmax(0,1fr);place-items:center;padding:32px 16px}main{width:min(100%,490px);min-width:0;overflow-wrap:anywhere}header,footer,.pair,.account,.brand,.row{display:flex;align-items:center}header,footer,.row{justify-content:space-between;gap:12px}header{margin:0 5px 20px}.brand{gap:9px;font-weight:670;letter-spacing:-.45px}header span,footer,small{font-size:13px;color:var(--sub)}section{border:1px solid var(--line);border-radius:var(--radius-4xl);padding:32px;background:var(--paper);box-shadow:0 12px 38px #0c303909,0 2px 5px #0c303905}
h1{font-size:clamp(24px,5vw,30px);line-height:1.15;letter-spacing:-1px;margin:0 0 10px}p{margin:0 0 22px;color:var(--sub);text-wrap:pretty}b,strong{color:var(--ink);font-weight:630}a{color:var(--ink);font-weight:570;text-underline-offset:3px}
.hero{text-align:center;padding-block:38px}.hero p{max-width:340px;margin:0 auto 26px}.pair{justify-content:center;gap:9px;margin:0 auto 25px}.pair>svg:first-child{filter:drop-shadow(0 5px 9px #189fd329)}.mark{display:grid;place-items:center;width:62px;height:62px;border-radius:18px;background:var(--wash);border:1px solid var(--line)}
.icon{background:var(--mint);color:var(--brand);border:0}
.panel{background:var(--wash);border-radius:var(--radius-2xl);padding:16px;margin:18px 0}.account{gap:12px}.account div{min-width:0}.account strong,.account small{display:block} .account small{font-size:14px}.icon{width:42px;height:42px;border-radius:14px;display:grid;place-items:center;flex:none}.panel code{font:550 14px var(--font-mono)}details,footer{margin:18px 4px 0}details{font-size:14px;color:var(--sub)}details p{margin:9px 0}summary{cursor:pointer;color:var(--sub);font-weight:550}
.row{display:grid;grid-template-columns:74px 1fr;font-size:14px}.row+.row{padding-top:12px;margin-top:12px;border-top:1px solid var(--line)}.notice{padding-left:12px;border-left:3px solid var(--yellow);font-size:14px;color:var(--ink);margin:14px 0}.positive{border-color:var(--green)}.stage{font-size:.85rem;margin:0 0 12px;font-weight:600}.locale{display:flex;justify-content:center;gap:10px;align-items:center;flex-wrap:wrap;margin-top:18px}.locale button,.locale select{font:inherit;font-size:14px;color:var(--ink);background:var(--paper);border:1px solid var(--line);border-radius:16px;width:auto;padding:6px 12px;min-height:40px}.metrics dt,.row,.fact,.counts div,header{overflow-wrap:anywhere}.metrics div{min-width:0}.actions{display:grid;grid-template-columns:minmax(0,1fr);margin-top:22px;gap:10px}button,.primary{font:600 1rem/1.25 var(--font-sans);color:var(--on);background:var(--button);border:1px solid transparent;border-radius:999px;display:flex;align-items:center;justify-content:center;min-height:50px;padding:12px 18px;text-align:center;text-decoration:none;cursor:pointer;width:100%}button:hover,.primary:hover{opacity:.9}.secondary{background:transparent;color:var(--ink);border-color:var(--line)}.danger{background:var(--danger);color:var(--color-text-danger-solid)}button:focus-visible,a:focus-visible,summary:focus-visible{outline:3px solid var(--color-ring);outline-offset:3px}footer{justify-content:center;font-size:12px}footer svg{margin-right:-6px}.hint{font-size:14px;margin:16px 0 0} .done{margin-bottom:18px}
.command{display:block;width:100%;font:600 15px/1.55 var(--font-mono);text-align:center;padding:16px 6px;border-radius:var(--radius-xl);background:var(--wash);user-select:all;-webkit-user-select:all;white-space:normal;overflow-wrap:anywhere;direction:ltr}.copy{font-size:14px;min-height:44px;margin-top:6px;background:transparent;color:var(--brand);padding:5px}.copy:disabled{color:var(--sub)}.sender{margin-top:14px}.sender small,.sender strong{display:block}.sender strong{font-size:19px;line-height:1.5}.positive b{color:inherit}.pair-help{font-size:14px;margin-bottom:14px} [hidden]{display:none}
/* Owner overview. Use semantic labels as well as colour. */
:root{--green:#116743;--green-bg:#e0f6e9;--yellow:#815600;--yellow-bg:#fff1bc;--red:#ad242b;--red-bg:#ffe8e6;--gray:#555963;--gray-bg:#eff0f3}
@media(prefers-color-scheme:dark){
 :root{--green:#79e6ac;--green-bg:#123927;--yellow:#ffda67;--yellow-bg:#40330f;--red:#ff999a;--red-bg:#4c2027;--gray:#c0c3c9;--gray-bg:#313338}
}
.board{width:min(100%,960px);align-self:start}
.board header{margin:0 2px 18px}
.board .brand{font-size:1.12rem}
.cards{display:grid;gap:18px;grid-template-columns:minmax(0,1fr)}
.cards section{padding:24px;min-width:0;border-radius:26px}
.shortcuts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:8px;margin:8px 0 16px}
.shortcuts a,.settings-link{display:flex;align-items:center;gap:10px;min-height:46px;padding:10px 14px;border:1px solid var(--line);border-radius:14px;background:var(--wash);font-size:.925rem;line-height:1.35;font-weight:570;text-decoration:none;color:var(--ink)}
.shortcuts svg{width:18px;height:18px;flex:none;color:var(--sub)}
.shortcuts a::after,.settings-link::after{content:"";margin-inline-start:auto;width:7px;height:7px;flex:none;border-top:1.7px solid currentColor;border-right:1.7px solid currentColor;transform:rotate(45deg);color:var(--sub)}
.settings-link{width:fit-content;max-width:100%;margin-top:12px;gap:14px}
.cards>.settings-link{margin:0}
.cards>.settings-link::after{display:none}
.cards>.settings-link::before{content:"";width:7px;height:7px;border-left:1.7px solid currentColor;border-bottom:1.7px solid currentColor;transform:rotate(45deg)}
.shortcuts a:hover,.settings-link:hover{border-color:var(--sub)}
.shortcuts a:active,.settings-link:active{background:var(--paper)}
:where(a,button,select,summary):focus-visible{outline:3px solid var(--ink);outline-offset:3px}
.overview{max-width:100%;overflow-wrap:anywhere}
.overview h1{margin:0;font-size:1.58rem;letter-spacing:-.045em}
.overview h2,.overview h3{margin:0;letter-spacing:-.035em;color:var(--ink)}
.overview h2{font-size:1.2rem}
.overview h3{font-size:1rem;margin:18px 0 6px}
.overview p{font-size:1rem;line-height:1.45;margin:9px 0 15px}
.overview .hint,.asof,.when{color:var(--sub);font-size:.86rem;font-variant-numeric:tabular-nums}

.snapshot{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);align-items:center;gap:20px;margin:8px 0 22px}
.profile{display:flex;align-items:center;gap:15px;min-width:0}
.profile .identity{min-width:0}
.portrait{position:relative;flex:none}

.state{display:block;color:var(--tone);font-weight:620;font-size:.84rem;margin-top:4px}
.overview .bio{font-size:.92rem;white-space:pre-line;margin:0 0 15px}
.metrics{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));margin:0;align-items:center}
.metrics div{display:flex;flex-direction:column-reverse;align-items:center;gap:4px;border-left:1px solid var(--line)}
.metrics dt{font-size:.85rem;color:var(--sub)}
.metrics dd{white-space:nowrap;font-size:clamp(1rem,2vw,1.45rem);font-weight:640;font-variant-numeric:tabular-nums;line-height:1.18;color:var(--tone);margin:0}
.metrics .total{--tone:var(--ink)}
.overview .window{font-size:.8rem;color:var(--sub);margin:0 0 12px;text-align:right}
.avatar{display:block;width:72px;height:72px;border-radius:50%;object-fit:cover;background:var(--wash);box-shadow:0 0 0 1px #8882}
.avatar.brand-fallback{border-radius:24%}

.topline,.fact{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:.91rem}
.fact{padding:9px 0;color:var(--sub)}
.fact strong{text-align:end;max-width:64%;font-size:.88rem;font-variant-numeric:tabular-nums}
.fact+.fact,.connections .access{border-top:1px solid var(--line)}
.connections{margin-bottom:10px}
.t-good{--tone:var(--green);--tint:var(--green-bg)}
.t-wait{--tone:var(--yellow);--tint:var(--yellow-bg)}
.t-bad{--tone:var(--red);--tint:var(--red-bg)}
.t-idle{--tone:var(--gray);--tint:var(--gray-bg)}
.pill,.fact .pill{display:inline-flex;align-items:center;gap:6px;font-weight:610;border-radius:999px;background:var(--tint);color:var(--tone);padding:4px 10px;font-size:.83rem;line-height:1.45}
.pill:before{content:"";width:7px;height:7px;flex:none;border-radius:50%;background:currentColor}
.counts{display:grid;grid-auto-columns:1fr;grid-auto-flow:column;gap:8px;margin:18px 0 10px}
.counts div{display:grid;border-radius:15px;padding:13px 3px;min-width:0;font-size:.84rem;background:var(--tint);color:var(--tone);text-align:center}
.counts b{font-size:1.6rem;letter-spacing:-.04em;line-height:1.2;font-variant-numeric:tabular-nums;color:inherit}
.fold{margin:0;border-top:1px solid var(--line);padding:0 2px}
.fold summary{padding:13px 0;color:var(--ink);font-weight:570;cursor:pointer}
.fold .fold summary{font-size:.87rem}
.fold .fact{flex-wrap:wrap;gap:4px}
.fold .fact strong{max-width:100%}
.fold form{padding-bottom:15px}
.fold summary .pill{margin-inline-start:6px}
.overview pre{font:13px/1.6 var(--font-mono);white-space:pre-wrap;overflow-wrap:anywhere;max-height:55svh;overflow:auto;background:var(--wash);padding:12px;border-radius:12px}
.overview .actions{margin:0 0 18px}
.overview .secondary,.board .refresh{background:var(--wash);font-size:.91rem;color:var(--ink);border-color:var(--line);min-height:44px}
.board .refresh{width:auto;margin-top:8px}
button.attention{background:#ffda5b;color:#332407}
.notice[role=alert]{border-color:var(--red)}
@media(max-width:800px){
.board{max-width:580px}.shortcuts{grid-template-columns:minmax(0,1fr)}
.snapshot{grid-template-columns:minmax(0,1fr) minmax(0,1.23fr);gap:14px;margin:0 0 18px}
.profile{flex-direction:column;gap:10px;text-align:center}
.profile .identity{max-width:100%}
.overview h1{font-size:1.32rem}
.metrics{grid-template-columns:minmax(0,1fr);gap:5px}
.metrics div{flex-direction:row;justify-content:space-between;gap:4px;border:0}
.metrics dd{padding:3px 6px;min-width:2.25em;font-size:1rem;border-radius:9px;text-align:center;background:var(--tint)}
.metrics .total{--tint:var(--wash)}
.overview .window{text-align:left;margin:0 0 7px}
.totals{border-left:1px solid var(--line);padding-left:clamp(10px,4vw,22px)}
}
@media(max-width:359px){
.snapshot{gap:7px;grid-template-columns:minmax(0,1fr) minmax(0,1.38fr)}
.metrics dt,.overview .window,.profile .when{font-size:.76rem}
.metrics dd{font-size:.91rem}
.totals{padding-left:9px}
}
@media(max-width:460px){.cards section{padding:19px 17px}.avatar{width:66px;height:66px}.topline{flex-wrap:wrap}.board header .brand{font-size:1rem}.counts div{font-size:.78rem}.board .fact{font-size:.86rem}.pill,.fact .pill{font-size:.8rem}}
@media(max-width:365px){.command{font-size:12px}}
@media(max-width:460px){body{padding:22px 12px}section{padding:23px 20px;border-radius:var(--radius-3xl)}.hero{padding-block:30px}button{font-size:15px;padding-inline:13px}.row{grid-template-columns:1fr;gap:2px}.panel code{font-size:12px}header{margin-bottom:14px}}
`;
const dots = n => `<img src="/dots.png" width="${n}" height="${n}" alt="" style="border-radius:24%">`;
const icons = {
  lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  bot:'<rect x="3" y="7" width="18" height="14" rx="5"/><path d="M12 7V3M9 3h6M8.5 13v2m7-2v2"/>',
  tick:'<path d="m5 12 4 4 10-10"/>'
};
const icon = (name,n=22) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const pair = `<div class="pair" aria-hidden="true"><svg width="62" height="62" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="#229ed9"/><path fill="white" d="M14 31 48 17c2-1 3 0 2.6 2.4l-5 27c-.4 2.5-2 3-4 1.8L29 39c-1.3-1-1.1-2 .1-3l13-12c.6-.6-.2-1-1-.5L24 34.8c-1.1.8-2.5.9-4 .4L14 33c-2-.5-2-1.3 0-2Z"/></svg><svg width="68" height="28" viewBox="0 0 68 28"><path d="M3 15C18-11 48 41 65 13" fill="none" stroke="#51aeae" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="1 7"/></svg><span class="mark">${dots(60)}</span></div>`;
export function page(view,data={},header='en') {
  const lang=language(header), tr=translator(lang);
  const submit = (action,title,revision='',style='') =>
    `<form class="actions" method="post" action="/setup">${revision?'<input type="hidden" name="revision" value="'+safe(revision)+'">':''}
    <button name="action" value="${action}" class="${style}">${title}</button></form>`;
  const identity = v => `<div class="panel account"><span class="icon">${icon('bot')}</span><div><strong><bdi>${safe(v.name)}</bdi></strong><small>@${safe(v.username)}</small></div></div>`;
  const external=(url,label)=>'<a href="'+safe(url)+'" target="_blank" rel="noopener noreferrer">'+safe(label)+'</a>';
  const paths = v => '<details open><summary>'+tr('I have a token')+'</summary>'+
    '<p>'+tr('Sites → this bot’s Relay → More actions → Settings')+' → '+tr('Environment variables')+' → '+tr('Add variable')+' → <b>Secret</b> → Done → '+tr('Save changes')+'</p>'+
    '<p>'+tr('Type the key name. Paste the token only as a Secret, never in chat.')+'</p>'+
    (v.settingsUrl?external(v.settingsUrl,tr('Open Site settings')):'')+'</details>'+
    details(tr('I need a token'),'<p>'+tr('Choose your bot in BotFather and copy its API token. For a new bot, use /newbot.')+'</p>'+
      external('https://core.telegram.org/bots/features#botfather',tr('BotFather guide'))+' · '+external('https://t.me/BotFather',tr('Open BotFather')))+
    details(tr('What can the bot see?'),'<p>'+tr('Group Privacy limits which group messages Telegram forwards. Keep it on to start. Optional Bot-to-Bot allows some exchanges with other bots. Work decides when to reply.')+'</p>'+
      external('https://core.telegram.org/bots/features#bot-to-bot-communication','Bot-to-Bot'));
  const copyScript = `
  const command = document.getElementById('command'), copy = document.getElementById('copy');
  const expires = Date.now() + Number(document.getElementById('proof').dataset.remaining);
  function expire(){
    if(command)command.textContent = ${JSON.stringify(tr('Command expired'))};
    if(copy)copy.hidden = true;
    document.getElementById('proof').hidden = true;
    document.getElementById('expired').hidden = false;
  }
  setTimeout(expire, Math.max(0,expires-Date.now()));
  addEventListener('pageshow',()=>{if(Date.now()>=expires)expire()});
  addEventListener('visibilitychange',()=>{if(Date.now()>=expires)expire()});
  copy?.addEventListener('click',async()=>{
    if(Date.now()>=expires) return expire();
    try{await navigator.clipboard.writeText(command.textContent);copy.textContent=${JSON.stringify(tr('Copied'))}}
    catch{
      const r=document.createRange();r.selectNodeContents(command);
      const sel=getSelection();sel.removeAllRanges();sel.addRange(r);
      copy.textContent=${JSON.stringify(tr('Select the text and copy it manually'))};
    }
  });`;
  function pairScreen(v) {
    if (v.conflict) return '<h1>'+tr('Two senders detected')+'</h1><p>'+tr('No account linked. Send a new command privately to the bot.')+'</p>'+submit('discard',tr('New command'),v.revision);
    const person = v.candidate;
    const snippet = '<code class="command" id="command" data-remaining="'+v.remaining+'">'+safe(v.command)+'</code>'+
      '<button type="button" class="copy" id="copy">'+(person?tr('Copy message'):tr('Copy command'))+'</button>';
    const content = person ?
      '<h1>'+tr('Is this your account?')+'</h1><p class="notice positive" role="status"><b>@'+safe(v.username)+'</b> · '+tr('Private command received')+'</p>'+
      '<div class="panel sender"><small>'+tr('Sender’s Telegram ID')+'</small><strong>'+safe(person.id)+'</strong>'+
      (person.username?'<bdi>@'+safe(person.username)+'</bdi>':'<small>'+tr('No Telegram username')+'</small>')+'</div>'+
      '<p class="pair-help">'+tr('Confirm only your own ID. Otherwise discard and restart.')+'</p>'+
      '<form class="actions" method="post" action="/setup"><input type="hidden" name="revision" value="'+safe(v.revision)+'"><button name="action" value="confirm">'+tr('Confirm my ID')+'</button><button class="secondary" name="action" value="discard">'+tr('Discard')+'</button></form>'
      : '<h1>'+tr('Confirm your Telegram ID')+'</h1>'+
        (v.renewed?'<p class="notice" role="status">'+tr('Use the new command below.')+'</p>':v.checked?'<p role="status" class="notice">'+tr('No matching message yet.')+'</p>':'')+
        '<p>'+tr('Send the command privately to the bot, then return to check delivery.')+' <a target="_blank" rel="noopener noreferrer" href="https://t.me/'+safe(v.username)+'">@'+safe(v.username)+'</a></p>'+
        snippet+'<p class="hint">'+tr('Valid for 5 minutes. Never share it in a group. The bot won’t reply.')+'</p>'+submit('delivery',tr('Check delivery'));
    return '<div id="proof" data-remaining="'+v.remaining+'">'+content+'</div><div hidden id="expired"><h1>'+tr('Command expired')+'</h1><p>'+tr('Your previous webhook is unchanged.')+'</p>'+submit('check',tr('New command'))+'</div>';
  }
  const stamp = time => time===untilClosed?tr('Until closed'):time && Number.isFinite(new Date(time).getTime()) ? new Date(time).toISOString().slice(0,19).replace('T',' ')+' UTC' : '—';
  const valueText = value => value===null || value===undefined ? tr('Unknown') :
    value===true ? tr('Yes') : value===false ? tr('No') : value==='' ? tr('Not set') : value;
  const line=(label,value,tone)=> {
    tone??=typeof value==='boolean'?(value?'good':'idle'):value==null?'wait':'';
    return '<div class="fact"><span>'+safe(label)+'</span><strong dir="auto"'+
      (tone?' class="pill t-'+tone+'"':'')+'>'+safe(valueText(value))+'</strong></div>';
  };
  const details = (label,html) => '<details class="fold"><summary>'+safe(label)+'</summary>'+html+'</details>';
  const groupSettings = t => '<div class="access">'+
    line(tr('Adding to groups'), t.can_join_groups===true?tr('Allowed'):t.can_join_groups===false?tr('Blocked'):tr('Unknown'),t.can_join_groups===true?'good':t.can_join_groups===false?'bad':'wait')+
    line(tr('Group Privacy'), t.can_read_all_group_messages===true?tr('Off'):t.can_read_all_group_messages===false?tr('On'):tr('Unknown'),t.can_read_all_group_messages==null?'wait':t.can_read_all_group_messages?'good':'idle')+'</div>';
  const list = a => a===null?tr('Unknown'):a.join(', ')||tr('None');
  function settingsPanel(v) {
    const {active_usernames,webhook:w,can_join_groups,can_read_all_group_messages,...flags}=v.telegram;
    const p=v.profile;
    const rights=a=>a===null?tr('Unavailable'):a.map(([k,b])=>line(k,b)).join('')||tr('No defaults');
    const commands=p.commands===null?tr('Unavailable'):p.commands.map(([name,text])=>line('/'+name,text)).join('')||tr('None');
    return details(tr('Telegram capabilities'),
      '<p>'+tr('Telegram controls group visibility. Admins may receive more messages.')+'</p>'+
      Object.entries(flags).map(([k,b])=>line(k,b)).join('')+
      line(tr('Inline placeholder'),p.placeholder??tr('Not set'))+
      '<p>'+tr('Check other modes in BotFather.')+'</p>')+
      details(tr('Profile & commands'),line(tr('Active usernames'),list(active_usernames))+line(tr('Default name'),p.name)+
        line(tr('Short description'),p.shortDescription)+line(tr('Description'),p.description)+line(tr('Menu button'),p.menu??tr('Unavailable'),p.menu==null?'wait':'')+
        '<h3>'+tr('Default commands')+'</h3>'+commands+'<p>'+tr('Default scope and language only.')+'</p>')+
      details(tr('Default admin rights'),'<p>'+tr('Rights vary by chat.')+'</p><h3>'+tr('Groups')+'</h3>'+
        rights(p.groups)+'<h3>'+tr('Channels')+'</h3>'+rights(p.channels))+
      details(tr('Webhook details'),line(tr('Pending updates'),w.pending_update_count,w.pending_update_count===0?'good':'wait')+line(tr('Max connections'),w.max_connections)+
        line(tr('Custom certificate'),w.has_custom_certificate)+line(tr('Update types'),v.fault?tr('Unknown'):w.allowed_updates?.length?list(w.allowed_updates):tr('Telegram default'))+
        line(tr('Last error'),stamp(w.last_error_date*1000))+line(tr('Last sync error'),stamp(w.last_synchronization_error_date*1000))+
        '<p>'+tr('Endpoint, IP and provider error text are hidden.')+'</p>');
  }
  const chip=(value,tone)=>'<span class="pill t-'+tone+'">'+safe(value)+'</span>';
  const tile=(label,n,tone='idle')=>'<div class="t-'+tone+'"><b>'+safe(n)+'</b>'+safe(label)+'</div>';
  const severity=x=>x==='error'?'bad':x==='accepted'||x==='success'?'good':x==='skipped'?'wait':'idle';
  const heading=(text,meta)=>'<div class="topline"><h2>'+safe(text)+'</h2>'+meta+'</div>';
  const dump=x=>'<pre dir="auto">'+safe(JSON.stringify(x,null,2))+'</pre>';
  const inspectButton=(id)=>'<form action="/setup" method="post"><input type="hidden" name="action" value="cache">'+
    '<button class="secondary" name="event" value="'+safe(id)+'">'+tr('View cached data')+'</button></form>';
  function elapsed(start,end) {
    const ms=Date.parse(end)-Date.parse(start);
    if (!Number.isFinite(ms) || ms<0) return '—';
    return ms<1000 ? ms+' ms' : (ms/1000).toFixed(2)+' s';
  }
  function recentPanel(v) {
    const recent=v.log?.entries;
    const ops=v.ops;

    const records=(rows,action=false)=>rows.map(e=>{
      const ref=e.event_ref;
      const label=action?e.method:[e.update_type,e.content_type,e.message_id?'#'+e.message_id:null].filter(Boolean).join(' · ');
      return '<details class="fold"><summary>'+safe(label)+chip(e.outcome,severity(e.outcome))+
        '<br><span class="when">'+safe(stamp(e.at??e.received_at))+'</span></summary>'+
        (!action?line(tr('Sender'),e.sender??tr('Unknown'))+
          (e.error_code?line(tr('Error'),e.error_code,'bad'):'')+
          (e.reply_block_reason?line(tr('Reply blocked'),e.reply_block_reason,'wait'):'')+
          line(tr('Relay → MCP accepted'),elapsed(e.relay_received_at,e.mcp_accepted_at))+
          line(tr('Queue'),e.queue_state??'—')+
          (e.decision_reason?line(tr('Decision'),tr(e.decision_reason)):'')+
          line('openMessage',e.opened?tr('Opened'):tr('Not confirmed'),e.opened?'good':'idle')+
          line('MCP → openMessage',elapsed(e.mcp_accepted_at,e.first_opened_at))+
          line('Relay → openMessage',compact(e.wait_ms))+
          line('openMessage → '+tr('Telegram reply'),compact(e.open_to_reply_ms))+
          line('Relay → '+tr('Telegram reply'),compact(e.reply_ms))+
          line(tr('Seen action'),e.seen_at?stamp(e.seen_at):e.reaction!=='skipped' && e.seen_eligible && e.mcp_accepted_at?tr('Not confirmed'):'—',e.reaction==='applied'?'good':e.seen_at?'wait':'idle')+
          line('Telegram 👀',e.reaction??tr('Not confirmed'),e.reaction==='applied'?'good':e.reaction?'wait':'idle')+
          (e.last_progress?line(tr('Last reaction update'),e.last_progress.state+' · '+e.last_progress.outcome,e.last_progress.outcome==='applied'?'good':'wait'):'')+
          line(tr('Telegram reply'),e.telegram_sent_at?stamp(e.telegram_sent_at):
            e.processing_status==='dismissed'?tr('Closed without reply'):tr('Not confirmed'),e.telegram_sent_at?'good':'idle')+
          line('Callback',e.callback_status??tr('No response'),e.callback_status>=200&&e.callback_status<300?'good':e.callback_status?'bad':'idle')+
          line(tr('Event details'),ref??tr('Unavailable')):'')+
        dump(e)+(ref?'<a class="settings-link" href="/cache#event-'+safe(ref)+'">'+tr('Temporary data')+'</a>':'')+'</details>';
    }).join('');
    return heading(tr('Recent activity'),'')+
      (recent?line(tr('Latest attempt'),stamp(recent[0]?.attempt_started_at??recent[0]?.received_at))+
        line(tr('Skipped'),summarize(recent).skipped)+line(tr('Duplicates'),summarize(recent).duplicates)+
        '<p class="hint">'+tr('Accepted means MCP received the event. Check Scheduled for the actual Work run. MCP → openMessage includes time waiting for Work and time before the tool call.')+'</p>'+
        details(tr('Delivery records')+' · '+recent.length,records(recent)||'<p>'+tr('No attempts yet.')+'</p>'):
        '<p class="notice">'+tr('Delivery diagnostics are unavailable.')+'</p>')+
      (ops?details(tr('Tool activity')+' · '+ops.length,'<p class="hint">'+tr('Up to 128 operations within one hour. No request bodies or credentials.')+'</p>'+
        (records(ops,true)||'<p>'+tr('No recent tool calls.')+'</p>')):'<p class="notice">'+tr('Tool activity unavailable.')+'</p>');
  }
  function connectionStatus(v) {
    if (v.blocked) return [tr('Blocked'),'bad'];
    if (v.fault) return [tr('Check connection'),'wait'];
    if (!v.subscribed) return [tr('Work pending'),'wait'];
    if (!v.webhookExpanded || !v.privateMessages) return [tr('Partial setup'),'wait'];
    if (v.telegram.can_read_all_group_messages!==true)
      return [v.telegram.can_read_all_group_messages===false?tr('Group Privacy on'):tr('Visibility unknown'),'wait'];
    return [tr('Webhook connected'),'good'];
  }
  function compact(ms) {
    if (!Number.isFinite(ms) || ms<0) return '—';
    const seconds=Math.round(ms/1000);
    if (seconds<60) return (ms/1000).toLocaleString(lang,{maximumFractionDigits:1})+' s';
    return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  }
  function metrics(log) {
    const median=key=>{
      const values=(log?.entries??[]).map(e=>e[key]).filter(n=>Number.isFinite(n) && n>=0).sort((a,b)=>a-b);
      const n=values.length;
      return {n,value:compact((values[(n-1)>>1]+values[n>>1])/2)};
    };
    const wait=median('wait_ms'),reply=median('open_to_reply_ms'),total=median('reply_ms');
    const a=log && summarize(log.entries);
    const metric=(label,n,tone,count)=>'<div class="'+tone+'"><dt>'+label+
      (count==null?'':' <small>n='+count+'</small>')+'</dt><dd>'+safe(n??'—')+'</dd></div>';
    return '<div class="totals"><p class="window">'+(a?tr('Up to 64 events'):tr('Activity unavailable'))+'</p>'+
      '<dl class="metrics" aria-label="'+tr('Recent delivery events')+'">'+
      metric(tr('Events'),a?.retained,'total')+
      metric(tr('Accepted'),a?.accepted,a?.accepted?'t-good':'t-idle')+
      metric(tr('Failed'),a?.errors,a?.errors?'t-bad':'t-idle')+
      metric(tr('Wait'),wait.value,'t-idle',wait.n)+
      metric(tr('Reply'),reply.value,'t-idle',reply.n)+
      metric(tr('Total'),total.value,'t-idle',total.n)+'</dl>'+
      '<p class="window">'+tr('Medians · Relay → open → reply')+'</p></div>';
  }
  // Native links keep browser history, keyboard and in-app navigation intact.
  function shortcut(href,label,path) {
    return '<a href="'+href+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>'+
      '<span>'+tr(label)+'</span></a>';
  }
  function workPanel(v){
    if(v.fault||v.expanded||!v.username)return '';
    const test=v.test==='reply_accepted',pending=v.test==='waiting';
    return '<section id="work"><p class="stage">'+progress(6,tr)+' · @'+safe(v.username)+'</p>'+
      (v.subscribed?'<h2 role="status">'+tr(testLabel(v.test))+'</h2><p>'+
        tr(pending?'Send “Reply OK” privately to this bot from your paired account. Check the result here within an hour and verify the run in Scheduled.':'Check the run in Scheduled. A subscription alone does not prove a run.')+'</p>'+
        (pending?external('https://t.me/'+v.username,'@'+v.username):'')+
        (test?'<p>'+tr('Scheduled → this task → Edit task → Instructions')+'</p>':'<a class="primary" href="/setup">'+tr('Check test')+'</a>'):
        '<h2>'+tr('Awaiting approval in ChatGPT')+'</h2><p>'+(v.ownerDmOnly?'Return to the original Work. Customize → paired owner DM only. Check Scheduled and this Relay first.':tr('Return to the same private Setup in ChatGPT. Select Connect Work. Check Scheduled and this Relay first. Copy only if you cannot resume.'))+'</p>'+
        details(tr('Copy Work request'),'<button type="button" id="handoff" data-dm="'+v.ownerDmOnly+'" data-bot="'+safe(v.username)+'">'+tr('Copy Work request')+'</button><p role="status" id="result"></p>')+
        '<a href="/setup">'+tr('Check subscription')+'</a>')+'</section>';
  }
  function inboxPanel(b){
    const title='<section id="inbox"><h2>'+tr('Inbox')+'</h2>';
    if(!b)return title+'<p role="status">'+tr('Unavailable')+'</p></section>';
    const count=(key,label)=>line(tr(label),b[key],b[key] && ['declined','uncertain','failed'].includes(key)?'wait':'');
    const full=b.used>=b.limit || b.bytes>=b.byteLimit;
    return title+(full || b.declined?'<p class="notice" role="alert">'+tr(full?'Inbox full. Review or clear eligible mail.':'Some arrivals were blocked by capacity. Check both limits.')+'</p>':'')+
      count('unopened','Unopened')+count('deferred','Deferred')+count('claimed','In progress')+
      line(tr('Oldest pending'),b.oldest==null?'—':(b.now-b.oldest>=3600000?Math.floor((b.now-b.oldest)/3600000)+' h '+Math.floor((b.now-b.oldest)%3600000/60000)+' min':compact(b.now-b.oldest)))+
      details(tr('Inbox details'),count('sending','Sending')+count('handled','Answered or dismissed')+count('marked','Marked locally')+
      count('cleared','Cleared locally')+count('uncertain','Delivery unknown')+count('failed','Failed')+
      count('expired','Expired')+count('expired_unopened','Expired before opening')+count('declined','Declined at capacity')+
      line(tr('Occupied slots'),b.used+' / '+b.limit,b.used>=b.limit?'bad':'')+
      line(tr('Mailbox bytes'),b.bytes+' / '+b.byteLimit,full?'bad':'')+
      count('acknowledged','👀 confirmed by Telegram')+
      count('temporary','Temporary only · 1 h'))+
      '<p class="hint">'+tr(b.restricted?'Only listed groups admitted. Approved mail stays until closed.':'Group mail lasts 1 h. Approve groups in Site settings for daily review.')+'</p>'+
      '<p class="hint">'+tr('Active mail · recent outcomes 48 h · refreshed')+' '+stamp(b.now)+'</p>'+
      (b.count?details(tr('Manage inbox')+' · '+b.count,
        '<p>'+tr('Mark stops processing unopened and deferred mail locally. Clear removes its content, including marked items.')+'</p>'+
        (b.mark?submit('mark',tr('Mark as read')+' · '+b.unmarked,b.mark,'secondary'):'')+
        submit('review_clear',tr('Clear inbox')+' · '+b.count,b.review,'secondary')):'')+'</section>';
  }
  function overviewPanel(v) {
    if (v.details) return '<div class="cards"><a class="settings-link" href="/">'+tr('Overview')+'</a>'+
      '<section>'+(v.details==='activity'?recentPanel(v):v.details==='storage'?storagePanel(v.usage):cachePanel(v))+'</section></div>';
    const [label,tone]=connectionStatus(v);
    const bio=v.profile.shortDescription||v.profile.description;
    const waiting=!v.privateMessages || !v.webhookExpanded;
    const work=workPanel(v);
    if(work && !v.subscribed)return '<div class="cards">'+work+'</div>';
    return '<div class="cards">'+(v.subscribed?inboxPanel(v.box):'')+work+'<section id="status" aria-label="'+tr('Bot status')+'">'+
      '<div class="snapshot"><div class="profile t-'+tone+'"><div class="portrait">'+
      '<img class="avatar'+(v.photo?.src?'':' brand-fallback')+'" width="72" height="72" alt="'+
        (v.photo?.src?tr('Telegram profile photo'):'Dots Connect')+'" src="'+safe(v.photo?.src || '/dots.png')+'"></div>'+
      '<div class="identity"><h1 dir="auto">'+safe(v.name)+'</h1><span class="when">'+(v.username?'@'+safe(v.username):tr('Profile unavailable'))+'</span>'+
      '<span class="state">'+safe(label)+'</span></div></div>'+metrics(v.log)+'</div>'+
      (bio?'<p dir="auto" class="bio">'+safe(bio)+'</p>':'')+
      (v.fault?'<p class="notice" role="alert">'+safe(tr(v.fault))+'</p>':'')+
      details(tr('Connection details'),'<div class="connections">'+line('Telegram API',v.fault?tr('Unverified'):tr('Verified'),v.fault?'bad':'good')+
      line(tr('Profile photo'),v.photo?.src?'Telegram':v.photo?.status==='empty'?tr('No photo · Dots logo'):tr('Unavailable · Dots logo'),v.photo?.src?'good':'wait')+
      (v.photo?.reason?line(tr('Photo check'),v.photo.reason,'wait'):'')+
      line(tr('Webhook'),v.fault?tr('Check required'):tr('Connected'),v.fault?'bad':'good')+
      line(tr('Telegram owner'),tr('Paired'),'good')+line(tr('Work subscription'),v.subscribed?tr('Active'):tr('Inactive'),v.subscribed?'good':'wait')+
      line(tr('Private messages'),v.privateMessages?tr('Owner only'):tr('Off'),v.privateMessages?'good':'wait')+
      line(tr('Expanded events'),v.fault?tr('Unknown'):waiting?tr('Update needed'):tr('Active'),waiting?'wait':'good')+
      groupSettings(v.telegram)+'</div>')+
      (v.upgrade?'<p class="notice">'+tr('Edits, reactions, membership events and owner DMs share one Work context with all groups.')+'</p>'+
        submit('upgrade',tr('Enable expanded events'),v.revision,'attention'):'')+
      details(tr('Setup progress'),line(tr('Bot token'),v.fault?tr('Check required'):tr('Verified'),v.fault?'wait':'good')+line(tr('Webhook'),v.fault?tr('Unverified'):tr('Connected'),v.fault?'bad':'good')+
        line(tr('Telegram owner'),tr('Confirmed'),'good')+line('Work',v.subscribed?tr('Subscribed'):tr('Pending'),v.subscribed?'good':'wait')+
        line('Task enabled','Check Scheduled')+line('Work run','Check Scheduled')+
        line('Operator + Social','Check in Work')+
        line('Recent events',v.log?.entries.some(e=>e.mcp_accepted_at)?'MCP accepted':'Unknown')+
        line('openMessage',v.log?.entries.some(e=>e.opened)?tr('Opened'):tr('Not confirmed'))+
        line(tr('Telegram reply'),v.log?.entries.some(e=>e.telegram_sent_at)?tr('Confirmed'):tr('Not confirmed'))+
        line(tr('Subscription start'),stamp(v.started))+line(tr('Last MCP acceptance'),stamp(v.log?.entries.find(e=>e.mcp_accepted_at)?.mcp_accepted_at))+
        line(tr('Expanded webhook'),v.fault?tr('Unknown'):v.webhookExpanded?tr('Active'):tr('Pending'),v.webhookExpanded?'good':'wait')+
        '<p>'+tr('Edits, reactions, membership events and owner DMs share one Work context with all groups.')+'</p>')+
      (v.expanded
        ? '<details id="settings" class="fold" open><summary>'+tr('Bot settings')+'</summary><p>'+
          tr('Read directly from Telegram on refresh. These defaults are not stored.')+'</p>'+settingsPanel(v)+'</details>'
        : '')+
      peerHelp()+
      '<div class="shortcuts">'+
        (v.expanded?'':shortcut('/settings#settings','Bot settings','M3 7h5m4 0h9M3 17h9m4 0h5M8 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m4 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0'))+
        shortcut('/activity','Recent activity','M2 12h5l3-8 4 16 3-8h5')+
        shortcut('/cache','Temporary data','M4 6a8 3 0 0 0 16 0 8 3 0 0 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0')+
      '</div>'+
      '<p class="hint">'+tr('Sites → this bot’s Relay → More actions → Settings')+'</p>'+
      '<div class="topline"><span class="when">Relay '+safe(v.relayVersion)+'<br>'+safe(stamp(v.checkedAt))+'</span>'+
      '<a class="primary refresh" href="/">'+tr('Refresh status')+'</a></div></section></div>';
  }
  function storagePanel(usage) {
    return heading(tr('SQL storage'),'')+
      (usage?line(tr('Database size'),Number.isSafeInteger(usage.bytes)?usage.bytes.toLocaleString(lang)+' B':'—')+
        '<p class="hint">'+tr('Row counts include expired metadata and send receipts.')+'</p>'+
        Object.entries(usage.rows).map(([table,count])=>line(table,count)).join(''):
        '<p class="notice">'+tr('Unavailable')+'</p>')+
      '<a class="settings-link" href="/cache">'+tr('Back to cache')+'</a>';
  }
  function cachePanel(v) {
    if (v.cacheUnavailable) return heading(tr('Temporary data'),'')+'<p class="notice">'+tr('Unavailable')+'</p>';
    const n=v.refs.length,occupied=v.total??n;
    const files=v.refs.reduce((total,r)=>total+(r.files||0),0);
    const known=v.refs.filter(r=>Number.isFinite(r.bytes));
    const bytes=known.reduce((total,r)=>total+r.bytes,0);
    return heading(tr('Temporary data'),'<span class="when">'+tr('Approved mail stays until closed')+'</span>')+
      '<div class="counts">'+tile(tr('Events'),n,n?'good':'idle')+
        tile(tr('Routes'),v.routes.length)+tile(tr('File refs'),v.refs.every(r=>r.files!=null)?files:'—')+'</div>'+
      '<a class="settings-link" href="/storage">'+tr('SQL storage')+'</a>'+
      line(tr('Buffer usage'),String(occupied),'idle')+
      line(tr('Sanitized updates'),known.length===n?bytes.toLocaleString(lang)+' B':tr('Partial data'))+
      line(tr('Next expiry'),n?stamp(Math.min(...v.refs.map(r=>r.until))):'—')+
      '<p class="hint">'+tr('Select an event to inspect its sanitized update and Work fields. Files are referenced only.')+'</p>'+
      details(tr('Event references')+' · '+n,v.refs.map(r=>'<div id="event-'+safe(r.id.slice(0,20))+'">'+details((r.type||tr('Event'))+(r.kind?' · '+r.kind:'')+' · '+r.id.slice(0,12)+'…',
        line(tr('Source'),r.chat>0?tr('Owner DM'):tr('Group'))+line(tr('Received'),stamp(r.received))+
        line(tr('Payload'),r.bytes==null?tr('Unknown'):r.bytes+' B')+line(tr('Redacted'),r.redacted,r.redacted?'wait':'idle')+
        line(tr('Access expires'),stamp(r.until))+inspectButton(r.id))+'</div>').join('')||'<p>'+tr('No accessible events.')+'</p>')+
      (v.next?'<a class="settings-link" href="/cache?before='+v.next+'">'+tr('Older mail')+'</a>':'')+
      details(tr('Reply routes')+' · '+v.routes.length,v.routes.map(r=>line(r.id.slice(0,16)+'…',stamp(r.until))).join('')||'<p>'+tr('No active reply routes.')+'</p>')+
      '<p class="hint">'+tr('Review pending mail before replacing Work. A new subscription cannot open this inbox.')+'</p>';
  }
  function cachePage(v) {
    return '<h1>'+tr('Temporary data')+'</h1>'+
      (v.item?line(tr('Access expires'),stamp(v.item.until))+line(tr('Attachment references'),v.item.files)+
        '<p>'+tr('No downloads. File identifiers and known secrets are hidden.')+'</p>'+
        (v.item.json?'<pre dir="auto">'+safe(v.item.json)+'</pre>':'<p>'+tr('Only attachment references are cached for this event.')+'</p>'):
        '<p>'+tr('This entry is unavailable or expired.')+'</p>')+'<a class="primary" href="/cache">'+tr('Back to cache')+'</a>';
  }

  function screen(view,v) {
    if(view==='confirmClear')return '<h1>'+tr('Clear inbox')+' · '+v.count+'</h1>'+
      '<p>Bot '+safe(v.bot)+' · '+tr('Current subscription, all chats. Remove unopened, deferred and marked items? This cannot be undone.')+'</p>'+
      '<p>'+tr('No messages, reactions or replays. In-flight items and delivery receipts stay intact.')+'</p>'+
      submit('clear',tr('Confirm clearing')+' · '+v.count,v.revision,'attention')+
      '<a class="primary" href="/setup">'+tr('Cancel')+'</a>';
    if(view==='login'||view==='denied') return pair+'<h1>'+tr('Connect Telegram')+'</h1><p>'+
      tr(tr('Use the ChatGPT account that owns this Relay.'))+
      '</p><a class="primary" href="/signin-with-chatgpt" target="_top">'+tr('Sign in with ChatGPT')+'</a>';
    if(view==='retry') return '<h1>'+tr('Check your connection')+'</h1><p class="notice" role="alert">'+safe(tr(v.error))+'</p><a class="primary" href="/setup">'+tr('Refresh status')+'</a>';
    if(view==='startPair') return '<h1>'+tr('Confirm your Telegram ID')+'</h1><p><b>@'+safe(v.username)+'</b> · '+tr('Connected')+'</p>'+submit('check',tr('Get pairing command'));
    if(view==='prepare') return '<h1>'+tr(v.paused?'Check connection':'Allow Telegram connection')+'</h1><p>'+
      tr('Telegram delivers updates to a verified, reachable HTTPS webhook. Anyone with the link may see sign-in. Only the owner can open the dashboard and MCP.')+'</p><p>'+
      tr(v.seen?'Ask ChatGPT to check this Site’s access and publication. Approve any required changes in ChatGPT.':'Connect this Relay in ChatGPT. Open Plugins and choose Install or Connect for this Relay if offered.')+
      '</p><code class="command">Connect Telegram</code><a class="primary" href="'+(v.paused?'/setup?check=saved':'/setup')+'">'+tr('Check connection')+'</a>';
    if(view==='token'){
      if(v.ready)return '<h1>'+tr('Setup paused')+'</h1><p role="status">'+tr('Cancelled. Your webhook was left unchanged.')+'</p><a class="primary" href="/setup">'+tr('Resume setup')+'</a>';
      const pending=v.checked && !v.rejected;
      return '<h1>'+tr(v.rejected?'Check your bot token':pending?'Waiting for the running Relay to see the Secret':'Add your bot token')+'</h1>'+
        (v.error?'<p role="alert" class="notice">'+safe(tr(v.error))+'</p>':'')+
        (v.rejected?'<p class="notice" role="alert">'+tr('Telegram rejected the token. Check the saved Secret.')+'</p>':'')+
        (pending?'<p role="status">'+tr('Apply saved settings only if this Site shows pending changes. If prompted, use Publish in ChatGPT. Otherwise wait and check again. Do not paste the token again.')+'</p>'+
          '<p>'+tr('Already saved? Ask ChatGPT to check the deployment. Share changes access.')+'</p>'+
          (v.settingsUrl?external(v.settingsUrl,tr('Open Site settings')):'') :
          '<div class="panel account"><span class="icon">'+icon('lock')+'</span><div><code>TELEGRAM_BOT_TOKEN</code><small id="key">'+tr('Keep the token on your clipboard. Type this key.')+'</small></div></div>'+
          paths(v)+'<p>'+tr('Save and return')+'. '+tr('Already saved? Ask ChatGPT to check the deployment. Share changes access.')+'</p>')+
        '<a href="/setup?check=saved" class="primary">'+tr('Check saved settings')+'</a>';
    }
    if(view==='bot') return '<h1>'+tr('Is this your bot?')+'</h1>'+identity(v)+
      '<p role="status" class="notice positive">'+tr('Telegram accepted your token.')+'</p>'+
      (v.previous?'<p>'+tr('Current webhook')+' · <bdi>'+safe(v.previous)+'</bdi></p>':'')+groupSettings(v.telegram)+
      '<p>'+tr('Compare the username with BotFather.')+'</p>'+
      (v.intended?'<p>Intended bot · @'+safe(v.intended)+'</p>':'')+
      (v.revision?submit('verify',tr('Verify bot'),v.revision):
        '<p class="notice" role="alert">'+tr('Bot identity mismatch. Check this Relay’s Secret.')+'</p>');
    if(view==='access') return '<h1>'+tr('Allow Telegram delivery')+'</h1>'+identity(v)+
      '<p class="notice">'+tr('Telegram needs a public HTTPS endpoint.')+'</p>'+
      '<p><bdi>'+safe(v.host)+'</bdi> · '+tr('Ask ChatGPT to check public Site access for Telegram. Anyone can open the sign-in page. Only the owner can use the dashboard and MCP.')+'</p>'+
      '<a href="/setup" class="primary">'+tr('Check access again')+'</a>';
    if(view==='hook') {
      const replace=v.next==='replace',keep=v.next==='keep';
      const title=replace?tr('Switch message delivery?'):keep?tr('Keep this webhook?'):tr('Connect this webhook?');
      return '<h1>'+title+'</h1>'+
        '<p class="notice positive">'+tr('Webhook reachable · Owner-only dashboard')+'</p>'+
        '<p><b>@'+safe(v.username)+'</b> → '+tr('This Relay')+'</p>'+
        '<div class="panel">'+(replace?'<div class="row"><small>'+tr('Current')+'</small><bdi>'+safe(v.previous)+'</bdi></div>':'')+
        '<div class="row"><small>'+tr('This Relay')+'</small><strong>'+safe(v.host)+'</strong></div></div>'+
        '<p>'+tr('Pending updates')+' · '+(v.telegram.webhook.pending_update_count??tr('Unknown'))+'. '+
          tr('No reset. Telegram can deliver pending updates to this Relay.')+'</p>'+
        (keep?'<p>'+tr('This bot already points here. Its Telegram settings will stay unchanged.')+'</p>':
        '<p class="notice">'+(replace?tr('The previous destination will stop receiving messages.')+' ':'')+tr('Messages received before Work subscribes will not be replayed.')+'</p>')+
        (v.ownerDmOnly?'<p>Paired owner DM only. Groups excluded.</p>':keep?'':'<p>'+tr('Work receives visible group events and owner DMs with sender IDs and attachment metadata. Setup commands stay private.')+'</p>')+
        submit(v.next,replace?tr('Replace webhook'):keep?tr('Keep webhook'):tr('Connect webhook'),v.revision,replace?'attention':'')+
        submit('cancel',tr('Cancel'),v.revision,'secondary');
    }
    if(view==='pair') return pairScreen(v);
    if(view==='cache') return cachePage(v);
    return overviewPanel(v);
  }
  function peerHelp(){
    return '<details class="fold"><summary>'+tr('See reports from other bots')+'</summary>'+
      '<p>'+tr('Check Bot-to-Bot Communication Mode in BotFather. For passive reports, the receiver also needs group admin rights or Group Privacy off in all groups. Re-add after a privacy change.')+'</p>'+
      '<a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer">'+tr('Open BotFather')+'</a>'+
      '<p>'+tr('Confirm consent first. Test an unaddressed report in Scheduled.')+'</p></details>';
  }

  const guest=view==='login'||view==='denied';
  const n={prepare:1,token:2,bot:3,access:4,hook:4,startPair:5,pair:5}[view];
  const stage=n && !data.paused?'<p class="stage">'+progress(n,tr)+'</p>':'';
  const selector=!guest && view!=='cache'?`<form class="locale" method="get" action="/setup"><select name="lang" aria-label="Language">${Object.entries(languages).map(([code,name])=>'<option value="'+code+'"'+(code===lang?' selected':'')+'>'+name+'</option>').join('')}</select><button type="submit">OK</button></form>`:'';
  const resume=['prepare','token','access','bot','hook','startPair','pair','retry'].includes(view) ||
    (view==='done' && data.username && !data.details && !data.expanded && data.test!=='reply_accepted' && !data.fault);
  const nonce=resume ? crypto.randomUUID().replaceAll('-','') : null;
  const script=resume?`
    // Never replay a confirmation POST or fetch in a loop.
    let left=document.hidden,checking=false,guide=false;
    // Returning from BotFather or help is not a Save. Stay on the key step.
    document.querySelectorAll('a[target="_blank"]').forEach(link=>link.addEventListener('click',()=>{
      guide=${JSON.stringify(view==='token')} && link.origin!=='https://chatgpt.com';
    }));
    function working(){
      document.getElementById('checking').hidden=false;
      document.querySelector('main').setAttribute('aria-busy','true');
    }
    document.addEventListener('submit',e=>{
      if(checking){e.preventDefault();return}
      checking=true;
      working();
    });
    function resume(){
      if(!left || document.hidden || checking)return;
      left=false;
      if(guide){guide=false;return}
      checking=true;
      working();
      location.replace(${JSON.stringify(view==='token'||data.paused?'/setup?check=saved':'/setup')});
    }
    addEventListener('blur',()=>{left=true});
    addEventListener('focus',resume);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)left=true;else resume()});
    addEventListener('pageshow',e=>{if(e.persisted){checking=false;left=true;resume()}});
    if(document.getElementById('inbox') && location.pathname==='/setup')
      document.getElementById('work')?.scrollIntoView();
    const handoff=document.getElementById('handoff');
    if(handoff)handoff.onclick=async()=>{
      const request='Connect Telegram. Review Connect Work for @'+handoff.dataset.bot+' on '+location.origin+'. Reuse this exact Relay and Scheduled task. Never create if either side is active or unknown. Require native approval. Verify Scheduled and one Operator with Social, Send, Rich and Media guides. '+(handoff.dataset.dm==='true'?'Original Work only. Customize for paired owner DM only. Exclude all groups.':'Preview open conversation and 👀 for current and future groups, topics and owner DMs before approval.');
      const result=document.getElementById('result');
      try{await navigator.clipboard.writeText(request);result.textContent=${JSON.stringify(tr('Copied'))}}
      catch{result.textContent=request}
    };
  `+(view==='pair' && data.command?copyScript:''):'';
  const html=`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,nosnippet,max-image-preview:none"><link rel="icon" type="image/png" href="/dots.png"><title>${tr("Connect Telegram")} · Dots Connect</title><style>${css}</style></head>
  <body><main class="${view==='done'?'board overview':''}"><header><div class="brand">${dots(36)}Dots Connect</div><span>${tr(view==='done'?'Overview':view==='cache'?'Temporary data':'Bot setup')}</span></header>
  ${resume?'<div hidden role="status" id="checking">'+tr('Checking this Relay…')+'</div>':''}${view==='done'?screen(view,data):'<section class="'+(guest?'hero':view==='cache'?'overview':'')+'">'+stage+screen(view,data)+'</section>'}<footer>${icon('lock',15)}${tr('Only the Relay owner can manage this connection.')}</footer>${!guest && view!=='done' && view!=='cache'?'<footer>'+tr('Sites → this bot’s Relay → More actions → Settings')+'</footer>':''}${selector}</main>${nonce?'<script nonce="'+nonce+'">'+script+'</script>':''}</body></html>`;
  return new Response(html,{status:view==='denied'?403:200,headers:{
    'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Content-Language':lang,'Vary':'Cookie, Accept-Language','X-Robots-Tag':'noindex, nofollow, nosnippet, max-image-preview:none',
    'Content-Security-Policy':`default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; script-src ${nonce?"'nonce-"+nonce+"'":"'none'"}; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
    'Referrer-Policy':'same-origin','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'
  }});
}
