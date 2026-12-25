import { App } from '@modelcontextprotocol/ext-apps';
import { Button } from '@openai/apps-sdk-ui/components/Button';
import { createRoot } from 'react-dom/client';
import { useEffect, useRef, useState } from 'react';
import icon from './dots-icon.png';
import './widget.css';
import {language,translator,progress,testLabel} from './i18n.js';

const app = new App({name:'Dots Connect',version:'0.1.33'});
const botFather = 'https://t.me/BotFather';
const prompts = {
  open: [0,'Open Relay',''],
  prepare:[1,'Allow Telegram connection','Telegram delivers updates to a verified, reachable HTTPS webhook. Anyone with the link may see sign-in. Only the owner can open the dashboard and MCP.'],
  choose:[3,'Review the selected bot','The Secret or intended bot differs. Discard only the unfinished review, then check the Secret in Settings. No existing bot will be disconnected.'],
  token: [2,'Add your bot token','Choose your bot in BotFather and copy its API token. For a new bot, use /newbot.'],
  recover: [3,'Clear data for this same bot?', 'The token changed. Pause the existing Work task first. Clearing permanently removes pairing, subscription, destinations, pending messages, logs and receipts in this Relay. Telegram chats and the Scheduled task stay intact. Verify the webhook and pair again. Do not replay old sends.'],
  verify: [3,'Is this your bot?','Compare the username with BotFather.'],
  access: [4,'Allow Telegram delivery','Ask ChatGPT to check public Site access for Telegram. Anyone can open the sign-in page. Only the owner can use the dashboard and MCP.'],
  connect: [4,'Connect this webhook?','Messages received before Work subscribes will not be replayed.'],
  keep: [4,'Keep this webhook?','This bot already points here. Its Telegram settings will stay unchanged.'],
  replace: [4,'Switch message delivery?','The previous destination will stop receiving messages.'],
  pair: [5,'Confirm your Telegram ID','Send the command privately to the bot, then return to check delivery.'],
  work: [6,'Telegram connected · Work pending','One task shares visible group messages and paired-owner DMs, including sender IDs and attachment details. By default Operator can react 👀 and join freely without a mention. Monitoring makes no Telegram writes.'],
  subscribed: [6,'Subscription created · awaiting test','Check the run in Scheduled. A subscription alone does not prove a run.'],
  cancelled: [4,'Setup paused','Your previous webhook is unchanged.'],
  blocked: [0,'Setup paused','Use the instructions in chat.'],
  waiting: [0,'Opening setup…','Use the instructions in chat.']
};

function Card() {
  const [lang,setLang]=useState(()=>language(navigator.languages?.join(',') || navigator.language));
  const t=translator(lang);
  useEffect(()=>{document.documentElement.lang=lang},[lang]);
  const [data,set] = useState({step:'waiting'});
  const [busy,lock] = useState(false);
  const [note,notify] = useState('');
  const [checkDeployment,offerCheck] = useState(false);
  const [consent,confirm]=useState(null);
  const [reviewed,review]=useState(null);
  const foreground=useRef(null);
  const active=useRef(false);
  const leaving=useRef('');
  const pendingReturn=useRef(false);
  const generation=useRef(0);
  function show(r) {
    generation.current++;
    if (!Object.hasOwn(prompts,r?.structuredContent?.step)) { set({step:'blocked'});return; }
    confirm(null);
    offerCheck(r.structuredContent.step==='token' && !!r._meta?.checkDeployment);
    set({...r.structuredContent,...r._meta});
  }
  useEffect(() => {
    const theme = ctx => { if (ctx?.locale) setLang(language(ctx.locale)); if (ctx?.theme) document.documentElement.dataset.theme = ctx.theme; };
    app.onhostcontextchanged = theme;
    app.ontoolresult = show;
    let away=document.hidden;
    const resume=()=>{
      if(document.hidden||!away)return;
      away=false;
      const source=leaving.current;
      leaving.current='';
      if(source==='botfather')return;
      if(source==='settings' && active.current)pendingReturn.current=true;
      else foreground.current?.();
    };
    addEventListener('blur',()=>{away=true});
    addEventListener('focus',resume);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)away=true;else resume()});
    addEventListener('pageshow',e=>{if(e.persisted){away=true;resume()}});
    app.connect().then(() => theme(app.getHostContext())).catch(() => set({step:'blocked',message:'Use the instructions in chat.'}));
  },[]);
  async function run(fn) {
    if (active.current) return;
    active.current=true;
    lock(true); notify('');
    try { await fn(); }
    catch { notify('Return to this Relay in ChatGPT and select Connect Telegram. Check the current step before retrying.'); }
    finally {
      active.current=false;
      lock(false);
      if(pendingReturn.current){
        pendingReturn.current=false;
        foreground.current?.();
      }
    }
  }
  function open(url) {
    return run(async () => {
      if (url !== botFather && !(url === data.settingsUrl && new URL(url).origin === 'https://chatgpt.com')) throw Error();
      leaving.current=url===botFather?'botfather':'settings';
      try {
        if ((await app.openLink({url})).isError) throw Error();
      } catch {
        leaving.current='';
        pendingReturn.current=false;
        throw Error();
      }
    });
  }
  async function follow(text) {
    const r = await app.sendMessage({role:'user',content:[{type:'text',text}]});
    if (r.isError) throw Error();
  }
  function action(name) {
    return run(async () => {
      const start=generation.current;
      const r = await app.callServerTool(name === 'refresh'
        ? {name:'bridge_owner_card',arguments:{view:'onboarding',...(checkDeployment?{check_deployment:true}:{})}}
        : {name:'bridge_owner_step',arguments:{action:name,revision:name.endsWith('_fresh')?data.freshRevision:data.revision}});
      if(start!==generation.current)return;
      show(r);
      if (name==='refresh' && step==='token' && r.structuredContent?.nextAction==='check_site_secret_and_deployment')
        offerCheck(true);
      if (r.structuredContent?.step==='work' && step==='pair')
        notify('Review the audience and choose how Work may respond.');
    });
  }
  const {step,username,displayName,settingsUrl} = data;
  foreground.current=['open','waiting'].includes(step)?null:()=>action('refresh');
  const request=text=>run(()=>follow('Connect Telegram. '+text+' This Relay: '+data.setup_url));
  const openRelay=()=>run(async()=>{
      const url=data.setup_url;
      try {
        const u=new URL(url);
        if (u.protocol!=='https:' || url!==u.origin+'/setup' || u.username || u.password) throw Error();
        if ((await app.openLink({url})).isError) throw Error();
      } catch {
        notify('Sites → this bot’s Relay → More actions → Settings');
      }
    });
  if (step==='open') {
    return <div className="app-link"><Button size="lg" onClick={openRelay} disabled={busy}>
      {t('Open')} {displayName || 'Relay'} ↗</Button>{note && <p role="status">{t(note)}</p>}</div>;
  }
  const [n,title,description] = prompts[step];
  const webhookLabel={connect:'Connect webhook',keep:'Keep webhook',replace:'Replace webhook'}[step];
  const drop=!!data.freshRevision && consent===data.freshRevision;
  const button = (label,handler,secondary=false) =>
    <Button size="lg" disabled={busy} variant={secondary?'outline':'solid'} color={secondary?'secondary':step==='replace'?'danger':'primary'} onClick={handler}>{t(label)}</Button>;
  return <main aria-busy={busy}>
    <header><img src={icon} alt="" width="32" height="32" style={{borderRadius:8}}/><b>Dots Connect</b>{n>0 && <small>{progress(n,t)}</small>}</header>
    {n>0 && <progress className="setup-progress" max="6" value={n} aria-label={progress(n,t)}/>}
    <h2 aria-live="polite" data-tone={step==='blocked'||data.rejected?'bad':step==='cancelled'?'idle':'wait'}>{t(checkDeployment?'Check saved settings':step==='subscribed'?testLabel(data.privateTest):title)}</h2>
    {username && <div className="identity"><img src={data.avatar || icon} alt="" width="40" height="40" style={{borderRadius:data.avatar?"50%":9,objectFit:"cover"}}/><strong dir="auto">{displayName}</strong> @{username}</div>}
    {data.intended && <p>Intended bot · @{data.intended}</p>}
    {username && ['verify','subscribed'].includes(step) && <div className="bot-flags">
      <div>{t('Adding to groups')} <b data-tone={data.can_join_groups===true?'good':data.can_join_groups===false?'bad':'wait'}>{t(data.can_join_groups===true?'Allowed':data.can_join_groups===false?'Blocked':'Unknown')}</b></div>
      <div>{t('Group Privacy')} <b data-tone={data.can_read_all_group_messages===true?'good':data.can_read_all_group_messages===false?'idle':'wait'}>{t(data.can_read_all_group_messages===true?'Off':data.can_read_all_group_messages===false?'On':'Unknown')}</b></div>
      {data.upgradePending!==undefined && <>
        <div>{t('Expanded events')} <b data-tone={data.upgradePending?'wait':'good'}>{t(data.upgradePending?'Update needed':'Active')}</b></div>
        <div>{t('Private messages')} <b data-tone={data.privateMessages?'good':'wait'}>{t(data.privateMessages?'Owner only':'Off')}</b></div>
      </>}
    </div>}
    {busy && <p role="status">{t('Checking this Relay…')}</p>}
    {data.message && <p role="alert">{t(data.message)}</p>}
    {checkDeployment ? <p>{t('Apply saved settings only if this Site shows pending changes. If prompted, use Publish in ChatGPT. Otherwise wait and check again. Do not paste the token again.')}</p> :
      (!['blocked','waiting'].includes(step) || !data.message) && <p>{t(data.ownerDmOnly && step==='work'?'Paired owner DM only. Groups are excluded. Review this scope before approval.':step==='subscribed' && data.privateTest==='waiting'?'Send “Reply OK” privately to this bot from your paired account. Check the result here within an hour and verify the run in Scheduled.':description)}</p>}
    {['access','connect','keep','replace'].includes(step) && data.relayHost && <p>{t('This Relay')} · <b>{data.relayHost}</b></p>}
    {['verify','connect','keep','replace'].includes(step) && <p>{t(data.ownerDmOnly?'Only paired owner DMs are in scope. Groups excluded.':'Work receives visible group events and owner DMs with sender IDs and attachment metadata. Setup commands stay private.')}</p>}
    {step==='token' && !checkDeployment && <><code>TELEGRAM_BOT_TOKEN</code>
      <p>{data.rejected?t('Telegram rejected the token. Check the saved Secret.'):t('Type the key name. Paste the token only as a Secret, never in chat.')}</p>
      <details><summary>{t('What can the bot see?')}</summary>
        {t('Group Privacy limits which group messages Telegram forwards. Keep it on to start. Optional Bot-to-Bot allows some exchanges with other bots. Work decides when to reply.')}
      </details></>}
    {webhookLabel && <p>{t('Pending updates')} · {data.telegram?.webhook?.pending_update_count??t('Unknown')}. {!drop && t('No reset. Telegram can deliver pending updates to this Relay.')}</p>}
    {webhookLabel && data.freshRevision && <label><input type="checkbox" checked={drop} disabled={busy}
      onChange={e=>confirm(e.target.checked?data.freshRevision:null)}/> {t('Fresh start for this bot only. Permanently discard all updates still queued at Telegram when it switches, including new arrivals. Cannot undo.')}</label>}
    {step==='replace' && <p>{t('Current destination')} · <b>{data.previous}</b></p>}
    <div className="actions">
      {step==='prepare' && button('Resume setup',()=>request('Verify the current Site audience, deployment, storage and access. Get approval before changing access.'))}
      {step==='choose' && button(data.reviewChanged&&!data.mismatch?'Discard review and verify this bot':'Choose another bot',()=>action('choose'))}
      {step==='cancelled' && settingsUrl && button('Open Site settings',()=>open(settingsUrl),true)}
      {step==='token' && <>
        {settingsUrl ? button('Open Site settings',()=>open(settingsUrl),checkDeployment) : button('Open Relay',openRelay,checkDeployment)}
        {!checkDeployment && button('Open BotFather',()=>open(botFather),true)}
        {checkDeployment && button('Check deployment',()=>request('Check Secret metadata only. Apply pending settings on the exact approved version once if authorized. Otherwise respect native Publish approval. Recheck bridge_status and the verified handle. Preserve access and webhook.'))}
        {button(checkDeployment?'Refresh status':'Check saved settings',()=>action('refresh'),true)}
      </>}
      {step==='access' && <>
        {button('Check Site access',()=>run(()=>follow('Connect Telegram. Check bridge_status and the existing Site audience for @'+username+'. At Access, ask for approval only if public access is needed. If already public, check reachability. Keep the webhook unchanged.')))}
        {button('Check access again',()=>action('refresh'),true)}
      </>}
      {step==='recover' && <>
        <label><input type="checkbox" checked={!!consent} disabled={busy}
          onChange={e=>confirm(e.target.checked?data.revision:null)}/> I paused any existing task and understand the data will be lost.</label>
        <Button size="lg" color="danger" disabled={busy||!consent||consent!==data.revision}
          onClick={()=>action('reset_same_bot')}>Clear data and reconnect</Button>
        {button('Cancel',()=>action('cancel'),true)}
      </>}
      {step==='verify' && (data.webhookReachable===false?button('Check Site access',()=>request('Check this approved Relay’s access and signed probe. Preserve the webhook.')):button('Verify bot',()=>action('verify')))}
      {step==='verify' && data.canChoose && button('Choose another bot',()=>action('choose'),true)}
      {['connect','keep','replace'].includes(step) && <>{button(drop?'Discard pending updates and switch':webhookLabel,()=>action(drop?step+'_fresh':step))}{button('Cancel',()=>action('cancel'),true)}</>}
      {step==='pair' && button('Open Relay',openRelay)}
      {step==='work' && <>
        {data.ownerDmOnly && reviewed!==data.setup_url+username ?
          button('Customize',()=>run(async()=>{
            await follow('Customize for paired owner DM only in this original Work. Exclude every group. Review only. Do not create a task.');
            review(data.setup_url+username);
          })) :
          button('Connect Work',()=>request(data.ownerDmOnly?'Stay in this Work. Review only paired owner DMs for @'+username+'. No groups. Require native approval for this original Work only. Reconcile Scheduled and Relay before and after native approval. Stop on unknown or duplicates. Create only if both absent.':'Review one Telegram Operator Work task for @'+username+' for visible groups and paired-owner DMs. Verify Scheduled and one Operator with Social, Send, Rich and Media guides. Preview open conversation without mentions and 👀 for current and future groups, topics and owner DMs, off for monitoring or exclusions. Read Default Work prompt from Telegram Operator. Check both Scheduled and the Relay subscription before and after approval or errors. Proceed only if both absent and no request pending. Never add a second listener. Use the latest base with reviewed Owner rules separately. Limit uploads to 125000 bytes. Require native approval.'))}
        {!data.ownerDmOnly && button('Customize',()=>request('Show separate group, owner DM and monitoring choices before Work approval.'),true)}
        {button('Not now',()=>notify('Work remains pending. Your Telegram connection is preserved.'),true)}
      </>}
      {['blocked','cancelled','pair'].includes(step) && button(step==='pair'?'Check delivery':'Refresh',()=>action('refresh'),step!=='blocked')}
      {step==='subscribed' && <details><summary>{t('Scheduled → this task → Edit task → Instructions')}</summary>
        {button('Prepare Work handoff',()=>request('Use Upgrade Telegram. Check unresolved work and uncertain sends first. Draft a private handoff with separate Owner rules for this bot only. Do not change or delete anything.'),true)}</details>}
      {['work','subscribed'].includes(step) && button('Check Work status',()=>request('Reconcile this Relay with Scheduled. Report subscription, enabled task and actual run separately. Never create on a status check.'),step!=='subscribed')}
    </div>
    {note && <p role="alert">{t(note)}</p>}
    <aside>
      {checkDeployment && <p>{t('Or do it yourself')} · {t('Sites → this bot’s Relay → More actions → Settings')}</p>}
      {step==='token' && !checkDeployment && <p>{t('Or do it yourself')} · {t('Sites → this bot’s Relay → More actions → Settings')} → {t('Environment variables')} → {t('Add variable')} → Secret → Done → {t('Save changes')}. {t('Already saved? Ask ChatGPT to check the deployment. Share changes access.')}</p>}
      {step==='access' && <p>{t('Your previous webhook is unchanged.')}</p>}
      {step==='recover' && <p>{t('Blocked without the widget')} · {t('Clear data and reconnect')}</p>}
      {data.siteApproval && button('Open Relay',openRelay,true)}
      {['blocked','cancelled','waiting'].includes(step) && <b>Connect Telegram</b>}
      {['work','subscribed'].includes(step) && <>
        <p>{t('Or do it yourself')} · Scheduled → telegram.message.received · channel=inbox</p>
        <details><summary>{t('See reports from other bots')}</summary>
          <p>{t('Check Bot-to-Bot Communication Mode in BotFather. For passive reports, the receiver also needs group admin rights or Group Privacy off in all groups. Re-add after a privacy change.')}</p>
          <p>{t('Confirm consent first. Test an unaddressed report in Scheduled.')}</p>
          {button('Open BotFather',()=>open(botFather),true)}
        </details></>}
      {(step!=='token' || checkDeployment) && <div className="path">{t('Sites → this bot’s Relay → More actions → Settings')}</div>}
    </aside>
  </main>;
}
createRoot(document.getElementById('root')).render(<Card/>);
