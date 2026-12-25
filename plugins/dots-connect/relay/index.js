import { inboxSnapshot, closeInbox, privateTest, describeTelegram, overview, recentActivity, summarize } from './overview.js';
import { languages } from './i18n.js';
import { page as renderPage } from './setup.js';
import { acceptPairing, pairing, proof, challenge } from './pairing.js';
import logo, { brand } from './logo.js';
import widget from './widget.js';
import { storageUsage } from './sql.js';
import { routeView } from './receipts.js';
import { deliveryStatus, diagnostics, upgradeSnapshot } from './delivery.js';
import { active, event, receive, subscribe } from './events.js';
import { derive, equal, hash, save, state, recoveryState, resetSameBot } from './store.js';
import {attachmentLimit,fileLimit} from './media.js';
import { messaging, messagingTools } from './outbound.js';

import { recordAction } from './activity.js';
import { reads, retrieve, ownerCached, avatar, profilePhoto } from './retrieval.js';
import { groupUpdates, updateTypes } from './schema.js';
import { inbox, inboxTools } from './reactions.js';
import { limits } from './peers.js';

const relayVersion = '0.1.33';
const resource = {uri:'ui://dots-connect/'+relayVersion+'/setup.html',name:'Telegram setup',mimeType:'text/html;profile=mcp-app'};
const linkResource = {...resource,uri:'ui://dots-connect/'+relayVersion+'/open.html',name:'Open Relay'};
const component = ({uri},visibility) => ({ui:{resourceUri:uri,visibility},'openai/outputTemplate':uri});
const schema = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const read = {readOnlyHint:true,destructiveHint:false,openWorldHint:true};
const tools = [
  ...messagingTools, ...inboxTools, ...reads,
  {name:'bridge_open_relay',title:'Open Relay',description:'Show a single Open button for this Relay. Do not attach a Site, screenshot, preview or duplicate link.',
    inputSchema:schema({}),annotations:read,_meta:component(linkResource,['model'])},
  {name:'bridge_status',description:'Resume owner setup from step and nextAction. A missing runtime token requires a Site Secret and deployment check. Public Site access for Telegram is separate. Read live Telegram group settings, webhook health, recent event counts and this Relay’s bot, subscription, peer event support, latest delivery attempt and last recorded delivery error. No message text.',
    inputSchema:schema({}),annotations:read},
  {name:'bridge_diagnostics',title:'Check Telegram delivery',
    description:'Owner only. Use upgrade_check=true alone for full active queue counts before handoff. Otherwise match recent events by time, chat_ref and message_id. Check opened, queue_state, optional decision_reason, reaction, peer suppression and telegram_sent_at separately. Dismissed means closed without reply. Verify actual runs in Scheduled. Callback acceptance does not confirm a Work run. No message text.',
    inputSchema:{...schema({upgrade_check:{type:'boolean',enum:[true]},limit:{type:'integer',minimum:1,maximum:64},message_id:{type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER}}),required:[]},
    annotations:{...read,openWorldHint:false}},
  {name:'bridge_owner_card',title:'Connect Telegram',description:'Guide the current onboarding step and request explicit confirmation. Use bridge_open_relay for a link alone.',
    inputSchema:{...schema({view:{type:'string',enum:['onboarding']},check_deployment:{type:'boolean',description:'False only after the owner confirms no saved Secret. When Secret metadata is saved or uncertain, show deployment checks instead of another paste. UI hint only.'},intended_username:{type:'string',pattern:'^[A-Za-z0-9_]{5,32}$'}}),required:['view']},annotations:read,
    _meta:component(resource,['model','app'])},
  {name:'bridge_owner_step',title:'Confirm Telegram setup',description:'Apply a single explicit owner action on the current card.',
    inputSchema:schema({action:{type:'string',enum:['choose','reset_same_bot','verify','connect','keep','replace','cancel','connect_fresh','replace_fresh']},revision:{type:'string',maxLength:96}}),
    annotations:{readOnlyHint:false,destructiveHint:true,openWorldHint:true,idempotentHint:false},
    _meta:{ui:{visibility:['app']}}}
];
const no = () => new Response(null,{status:404});
const json = value => Response.json(value,{headers:{'cache-control':'no-store'}});
const validToken = token => /^\d{5,20}:[\w-]{30,100}$/.test(token ?? '');
const only = (a,keys) => a && typeof a === 'object' && !Array.isArray(a) &&
  Object.keys(a).length === keys.length && keys.every(k => Object.hasOwn(a,k));
const path = async env => '/telegram/' + (await derive(env,'endpoint')).slice(0,32);
const secret = env => derive(env,'webhook');
const result = (data,meta={}) => ({content:[{type:'text',text:data.message&&data.revision?'Opened. Read structuredContent.message.':data.encoding==='base64'?'Attachment bytes in structuredContent.content.':data.payload_json?'Update in structuredContent.payload_json.':JSON.stringify(data)}],structuredContent:data,_meta:meta});

async function telegram(env, method, params={},signal=AbortSignal.timeout(8000)) {
  const res = await fetch('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/'+method,
    {method:'POST',redirect:'manual',signal,
      ...(params instanceof FormData ? {body:params} :
        {headers:{'Content-Type':'application/json'},body:JSON.stringify(params)})}).catch(() => { throw Error('network'); });
  if (res.status >= 300 && res.status < 400) throw Error('redirect');
  if (method === 'getMe' && [401,404].includes(res.status)) throw Error('token');
  const body = await res.json().catch(() => { throw Error('response'); });
  if (!res.ok || !body.ok) {
    const error = Error('telegram');
    if (body.ok === false && Number.isSafeInteger(body.error_code)) {
      error.code = body.error_code;
      // Only a definitive Bot API rejection can authorize a second attempt.
      if (res.status===400 && error.code===400 && Number.isSafeInteger(body.parameters?.migrate_to_chat_id))
        error.migrateTo = body.parameters.migrate_to_chat_id;
      error.denied = error.code === 403 || /not enough rights|write_forbidden|send_messages_forbidden|not allowed to send/i.test(body.description);
    }
    throw error;
  }
  return body.result;
}
// Never cache transport evidence between opening and writing. Recheck the
// connection after network I/O, before claiming a send or changing a reaction.
async function transportReady(env,s){
  try {
    await inspect(env,s.owner,s);
    return (await state(env)).revisionId===s.revisionId;
  } catch {return false}
}
async function inspect(env, owner, s) {
  const me = await telegram(env,'getMe');
  if (!me?.is_bot || !Number.isSafeInteger(me.id) || String(me.id) !== env.TELEGRAM_BOT_TOKEN.split(':')[0] ||
      !/^[a-zA-Z0-9_]{5,32}$/.test(me.username) || (s.botId && s.botId !== me.id)) throw Error('identity');
  const hook = await telegram(env,'getWebhookInfo');
  const {url,allowed_updates,max_connections,has_custom_certificate} = hook;
  const updates=allowed_updates?.length ? allowed_updates : updateTypes.filter(
    k=>!['chat_member','message_reaction','message_reaction_count'].includes(k));
  const expanded=Array.isArray(updates) && groupUpdates.every(k=>updates.includes(k));
  if(env.pilot && s.connected && (!expanded || url!==env.SITE_ORIGIN+await path(env)))throw Error('partial');
  if (typeof url !== 'string') throw Error('telegram');
  const target = env.SITE_ORIGIN + await path(env);
  const mode = !url ? 'missing' : url === target ? 'ours' : 'other';
  // Keep URL paths and query strings out of both the widget and the model.
  const previous = mode === 'other' ? new URL(url).hostname : null;
  const fingerprint = await hash(JSON.stringify([owner,me.id,me.username,me.first_name,url,target]));
  const name = String(me.first_name || '').replace(/[\p{Cc}\p{Bidi_Control}]/gu,'').trim();
  if (!name || /\d{5,}:[\w-]{30,}/.test(name)) throw Error('identity');
  return {telegram:describeTelegram(me,hook),placeholder:me.inline_query_placeholder,checkedAt:Date.now(),mode,previous,target,fingerprint,updates,expanded,max_connections,has_custom_certificate,botId:me.id,name,username:me.username};
}
async function revision(env,s,v,step,time=Date.now()) {
  return time+'.'+await derive(env,[s.revisionId ?? '',v.fingerprint,step==='recover'?'reset_same_bot':step,time]);
}
// Both owner views share the same short-lived approval for this exact destination.
const webhookAction = v => ({other:'replace',missing:'connect',ours:'keep'})[v.mode];
function reviewed(s,v) {
  return (s.review?.fingerprint===v.fingerprint && s.review.until>Date.now()) ||
    (v.mode==='other' && s.offer===v.fingerprint && s.until>Date.now());
}
function stage(s,v) {
  if (s.recovery) return 'recover';
  if (s.pendingChange) return 'choose';
  if (s.connected && v.mode === 'ours') {
    if (!s.telegramOwner) return 'pair';
    return active(s) ? 'subscribed' : 'work';
  }
  if (reviewed(s,v)) return webhookAction(v);
  return 'verify';
}
async function apply(env,owner,s,v,args,scope='') {
  const step = stage(s,v);
  // Destructive opt-in is available only on a reviewed, unbound widget.
  // A distinct approval signs the displayed backlog and cannot act as a normal revision.
  const fresh=args.action===step+'_fresh' && !scope && !env.pilot && canDrop(s,v,step);
  if(fresh)scope='fresh/'+v.telegram.webhook.pending_update_count+'/';
  const time = Number(args.revision.split('.')[0]);
  if (!Number.isSafeInteger(time) || time>Date.now() || Date.now()-time > 300000 ||
      !equal(args.revision,await revision(env,s,v,scope+step,time))) throw Error('changed');
  if (args.action==='choose' && !s.owner && !s.botId && !s.connected && !s.work && !s.telegramOwner && !s.pair &&
      Object.keys(s).every(k=>['revisionId','pendingChange','reviewOwner','review','offer','until'].includes(k))) {
    return save(env,{revisionId:s.revisionId},{reviewOwner:owner,review:null});
  }
  if (step==='recover') {
    if (!['cancel','reset_same_bot'].includes(args.action) || s.botId!==v.botId) throw Error('changed');
    return resetSameBot(env,s,args.action==='cancel');
  }
  if (args.action === 'cancel' && ['connect','keep','replace'].includes(step)) {
    return save(env,s,{offer:null,until:0,review:null});
  }
  if (!fresh && (step !== args.action || !['verify','connect','keep','replace'].includes(step))) throw Error('changed');
  if (step === 'verify') {
    // One short-lived identity confirmation, shared with the Site, across access changes.
    return save(env,s,{...(!s.owner?{reviewOwner:owner}:{}),offer:null,until:0,review:{fingerprint:v.fingerprint,until:Date.now()+300000}});
  }
  return connectWebhook(env,owner,s,v,fresh);
}

// No bot secret is needed to test anonymous reachability. The host must check
// the actual Site audience and obtain consent independently before setup.
async function reachable(env) {
  const nonce=crypto.randomUUID();
  try {
    const response=await fetch(env.SITE_ORIGIN+'/setup-probe',{method:'POST',redirect:'manual',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({nonce}),signal:AbortSignal.timeout(4000)});
    return response.ok && (await response.json()).nonce===nonce;
  } catch { return false; }
}

// Short-lived UI evidence only. Never use this record to authorize a webhook.
async function preparation(env,owner,refresh=false,intended,hint) {
  const key='setup/'+await hash(JSON.stringify([env.SITE_ORIGIN,owner,relayVersion]));
  const read=await env.DB.prepare('SELECT envelope FROM directory WHERE k=?').bind(key).first();
  const prev=read && JSON.parse(read.envelope);
  const fresh=prev?.until>Date.now();
  const pending=hint ?? !!prev?.pending;
  const intentUntil=intended ? Date.now()+900000 : prev?.intentUntil ?? prev?.until;
  if(!intended && prev?.username && intentUntil<=Date.now())throw Error('reconfirm');
  const username=intended ?? prev?.username;
  const ready=refresh ? await reachable(env) : fresh && prev.ready;
  const cleared=hint===undefined?prev?.cleared:hint===false;
  if(refresh && (!fresh || cleared!==prev.cleared || pending!==prev.pending || intentUntil!==prev.intentUntil || prev.ready!==ready || username!==prev.username || prev.until<Date.now()+60000)){
    // Also verify the current schema before requesting a credential.
    await env.DB.prepare('SELECT work_state,revision,hold_until,reaction,items,bytes FROM events CROSS JOIN inbox_usage LIMIT 1').first();
    const write=await env.DB.prepare('INSERT INTO directory(k,revision,envelope) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET envelope=excluded.envelope, revision=excluded.revision')
      .bind(key,crypto.randomUUID(),JSON.stringify({username,ready,pending,cleared,intentUntil,until:Date.now()+900000})).run();
    if(!write.success)throw Error('storage');
  }
  return {pending,cleared:prev?.cleared,ready:!!ready,intended:username,seen:refresh || !!fresh};
}
async function setupConnection(env,owner) {
  const s=await state(env).catch(e=>recoveryState(env,owner,e));
  if(s.reviewOwner && s.reviewOwner!==owner)throw Error('identity');
  return s;
}
async function checkAccess(env,v) {
  // A private Site may reject Telegram. Never disconnect a previous destination on a failed probe.
  const probe = crypto.randomUUID(), token = await secret(env);
  try {
    const res = await fetch(v.target,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(6000),
      headers:{'Content-Type':'application/json','X-Telegram-Bot-Api-Secret-Token':token},body:JSON.stringify({probe})});
    return res.ok && (await res.json()).probe === probe;
  } catch { return false; }
}

// Both owner interfaces use the same reachability, concurrency and read-back checks.
const canDrop=(s,v,step)=>['connect','replace'].includes(step) &&
  !s.owner && !s.botId && !s.work && !s.telegramOwner && v.telegram.webhook.pending_update_count>0;
async function connectWebhook(env,owner,s,v,fresh) {
  const binding = {owner,botId:v.botId,offer:null,until:0,review:null,pair:null};
  if (!await checkAccess(env,v)) throw Error('ingress');
  const finish=verified=>({connected:true,pair:s.telegramOwner?null:challenge(verified.fingerprint)});
  if (v.mode==='ours' && !v.expanded) throw Error('partial');
  if (v.mode === 'ours') return save(env,s,{...binding,...finish(v)});
  const token=await secret(env);
  const lock = await save(env,s,{...binding,connected:false});
  const latest=await inspect(env,owner,lock);
  if (latest.fingerprint !== v.fingerprint ||
      (fresh && latest.telegram.webhook.pending_update_count!==v.telegram.webhook.pending_update_count)) throw Error('changed');
  try {
    await telegram(env,'setWebhook',{url:v.target,secret_token:token,allowed_updates:groupUpdates,
      max_connections:1,drop_pending_updates:fresh});
  } catch { /* Reconcile the actual destination. Never repeat a write blindly. */ }
  const applied=await inspect(env,owner,lock);
  if (applied.mode!=='ours' || !applied.expanded) throw Error('unconfirmed');
  return save(env,lock,finish(applied));
}
function settings(env) {
  if (!env.SECRET_SETTINGS_URL || !URL.canParse(env.SECRET_SETTINGS_URL)) return {};
  const u = new URL(env.SECRET_SETTINGS_URL);
  return u.origin === 'https://chatgpt.com' && !u.username && !u.password && !u.search && !u.hash && u.pathname !== '/'
    ? {settingsUrl:u.href} : {};
}
const issues = {
  partial:'Partial webhook coverage. Review allowed updates before connecting. Nothing changed.',
  reconfirm:'Reconfirm the intended bot in Setup before continuing.',
  different_bot:'This Relay belongs to another bot. Restore its original Secret. Use a separate Relay for the new bot.',
  unreadable:'Cannot unlock the saved connection. Restore the original Secret before continuing. No data was reset.',
  rotated:'The bot token changed. Pause the existing task. Review Clear data and reconnect in Connect Telegram. All Relay data will be erased only if you confirm. Blocked without the widget.',
  storage:'Could not read the private Relay storage. Check the D1 DB binding.',
  redirect:'Telegram API redirect blocked. No credentials were forwarded.',
  network:'The Relay could not reach the Telegram Bot API.',
  response:'The Telegram Bot API request returned a non-JSON response.',
  changed:'This confirmation expired or the connection changed. Check the bot again.',
  unconfirmed:'Webhook change unconfirmed. Refresh before trying again.',
  ingress:'The Relay could not confirm external delivery. Check Site access. Telegram needs a public webhook. Your existing destination is unchanged.',
  identity:'Bot identity mismatch. Check this Relay’s Secret.',
  telegram:'Telegram verification failed. Check the connection and try again.'
};
// Guidance for the owner chat. These are hints, never authorization to execute a step.
const nextAction = {
  choose: 'review_changed_bot',
  verify: 'verify_bot_in_card',
  recover: 'review_same_bot_reset_in_card',
  access: 'check_site_audience_and_webhook_probe',
  connect: 'confirm_connection_in_card',
  keep: 'confirm_current_webhook_in_card',
  replace: 'review_webhook_switch_in_card',
  pair: 'pair_privately_in_telegram',
  work: 'check_existing_work_task',
  subscribed: 'verify_subscription_in_scheduled'
};
async function call(env,owner,p,connection) {
  if(inboxTools.some(t=>t.name===p.name)){
    const data=connection ? await inbox(env,owner,p.name,p.arguments??{},telegram,connection)
      .catch(()=>({error:'inbox_unavailable'})) : {error:'inactive_connection'};
    return {...result(data),...(data.error?{isError:true}:{})};
  }
  if (p.name === 'bridge_diagnostics') {
    const error = error => ({...result({error}),isError:true});
    const args = p.arguments ?? {};
    if (typeof args!=='object' || Array.isArray(args) || Object.keys(args).some(k=>
        k==='upgrade_check' ? args[k]!==true || Object.keys(args).length!==1 :
        !['limit','message_id'].includes(k) ||
        !Number.isSafeInteger(args[k]) || args[k]<1) || args.limit>64) return error('invalid_arguments');
    if (!validToken(env.TELEGRAM_BOT_TOKEN)) return error('inactive_connection');
    try {
      const s = await state(env);
      if (s.owner!==owner || !s.connected || !s.telegramOwner || String(s.botId)!==env.TELEGRAM_BOT_TOKEN.split(':')[0])
        return error('inactive_connection');
      return result({relayVersion,subscribed:!!active(s),...await (args.upgrade_check ? upgradeSnapshot(env,s) : diagnostics(env,s,args))});
    } catch { return error('diagnostics_unavailable'); }
  }
  if (reads.some(t=>t.name===p.name)) {
    const data=validToken(env.TELEGRAM_BOT_TOKEN)
      ? await retrieve(env,owner,p.name,p.arguments??{},telegram,connection).catch(()=>({error:'retrieval_unavailable'}))
      : {error:'inactive_connection'};
    return {...result(data),...(data.error?{isError:true}:{})};
  }
  if (messagingTools.some(t=>t.name===p.name)) {
    const data = validToken(env.TELEGRAM_BOT_TOKEN)
      ? await messaging(env,owner,p.name,p.arguments??{},telegram,connection) : {error:'inactive_connection'};
    return {...result(data),...(data.error?{isError:true}:{})};
  }
  // The authenticated request origin was matched to this Site before RPC dispatch.
  const setup_url = new URL('/setup',env.SITE_ORIGIN).href;
  if (p.name==='bridge_open_relay') {
    if (!only(p.arguments??{},[])) throw Error('changed');
    const s = validToken(env.TELEGRAM_BOT_TOKEN) ? await setupConnection(env,owner) : {};
    if (s.owner && s.owner!==owner) throw Error('identity');
    let displayName='';
    if (validToken(env.TELEGRAM_BOT_TOKEN)) {
      try { displayName=(await inspect(env,owner,s)).name; } catch { /* The owner can still open setup. */ }
    }
    return result({step:'open',displayName},{setup_url});
  }
  const args = p.arguments ?? {}, card = p.name === 'bridge_owner_card', status = p.name === 'bridge_status';
  if (!(card && args.view==='onboarding' && (only(args,['view']) ||
    (typeof args.check_deployment==='boolean' && only(args,['view','check_deployment'])) ||
    only(args,['view','intended_username']) && typeof args.intended_username==='string' && /^[A-Za-z0-9_]{5,32}$/.test(args.intended_username)) || status && only(args,[]) ||
    p.name === 'bridge_owner_step' && only(args,['action','revision']) && typeof args.revision === 'string'))
    throw Error('changed');
  const meta = settings(env);
  const missing = (rejected,pending) => result({
    step:'token',setup_url,relayVersion,connected:false,subscribed:false,rejected,
    tokenState:rejected?'rejected':'absent_from_runtime',publicReachable:true,storageReady:true,
    nextAction:rejected?'check_rejected_secret':'check_site_secret_and_deployment'
  },{...meta,checkDeployment:!rejected && pending});
  const prepare=async rejected=>{
    const pre=await preparation(env,owner,true,args.intended_username,args.check_deployment).catch(e=>{throw Error(e.message==='reconfirm'?'reconfirm':'storage')});
    if(!pre.ready)return result({step:'prepare',relayVersion,setup_url,storageReady:true,
      publicReachable:false,nextAction:'check_site_audience_and_public_probe'},meta);
    return missing(rejected,pre.pending);
  };
  try {
    if(!validToken(env.TELEGRAM_BOT_TOKEN))return await prepare(!!env.TELEGRAM_BOT_TOKEN);
    let s=await setupConnection(env,owner);
    if (s.owner && s.owner !== owner) throw Error('identity');
    let v = await inspect(env,owner,s);
    const intended=!s.owner && (await preparation(env,owner,!!args.intended_username,args.intended_username)).intended;
    const mismatch=!!intended && intended.toLowerCase()!==v.username.toLowerCase();
    const changedDuringReview=!!s.pendingChange;
    let denied=false;
    if (!card && !status) {
      if(mismatch && !['cancel','choose'].includes(args.action))throw Error('identity');
      try { s = await apply(env,owner,s,v,args); }
      catch (e) {
        if (e.message!=='ingress') throw e;
        denied=true;
      }
      if (args.action==='choose' && (!changedDuringReview || mismatch)) return result({step:'cancelled',setup_url,displayName:v.name,username:v.username,
        message:'Review the saved Secret for the intended bot. Return here after applying settings.',connected:false,subscribed:false},meta);
      if (args.action === 'cancel') return result({step:'cancelled',setup_url,connected:false,subscribed:false});
      v = await inspect(env,owner,s);
    }
    const current=stage(s,v);
    // A signed nonce tests the same public endpoint. No Telegram update or Work event.
    const reachable=denied ? false : ['verify','connect','keep','replace'].includes(current) ? await checkAccess(env,v) : undefined;
    const step = mismatch?'choose':reachable===false && current!=='verify' ? 'access' : current;
    const connected = step === 'work' || step === 'subscribed';
    const info = {step,ownerDmOnly:env.TELEGRAM_INBOX_GROUPS==='none',reviewChanged:!!s.pendingChange,intended:intended||undefined,mismatch,canChoose:!s.owner,tokenState:'verified',nextAction:nextAction[step],setup_url,relayVersion,webhookReachable:reachable,connected,sendMethod:'sendMessage',destinationsMethod:'listDestinations',paired:connected,webhookConnected:connected || step === 'pair',subscribed:connected && !!active(s),verified:!['verify','recover','choose'].includes(step),
      username:v.username,displayName:v.name,previous:v.previous,relayHost:new URL(env.SITE_ORIGIN).hostname,
      can_join_groups:v.telegram.can_join_groups,can_read_all_group_messages:v.telegram.can_read_all_group_messages,
      telegram:v.telegram,checkedAt:new Date(v.checkedAt).toISOString()};
    // Older Relays require the widget. Advertise the fallback only for supported steps.
    if (!env.pilot && ['verify','connect','keep','replace'].includes(step)) info.siteApproval=true;
    if(!status && !env.pilot && canDrop(s,v,step))
      meta.freshRevision=await revision(env,s,v,'fresh/'+v.telegram.webhook.pending_update_count+'/'+step);
    if (s.recovery && status) info.message=issues.rotated;
    if (s.connected && s.telegramOwner) {
      info.eventSchemaVersion=4;
      info.privateMessages=!!s.telegramOwner;
      info.ownerOnlyDM=true;
      info.webhookExpanded=v.expanded;
      info.upgradePending=!v.expanded;
      if (info.upgradePending && connected) info.nextAction='review_update_selection';
    }
    if(connected) {
      if(active(s))info.privateTest=await privateTest(env,s).catch(()=>'unknown');
      info.deliveryVerified=false;
      info.workStatus={paired:true,subscription:!!active(s),task:'unknown',run:'unknown',social:'unknown',outcome:'unknown'};
    }
    if (card && connected) {
      const photo=await profilePhoto(env,s,telegram);
      info.avatarStatus=photo.status;
      if (photo.reason) info.avatarReason=photo.reason;
      if (photo.src) meta.avatar=photo.src;
    }
    if (status && s.connected && s.telegramOwner) {
      info.diagnosticsMethod = 'bridge_diagnostics';
      info.visibilityMethod = 'bridge_group_visibility';
      info.peerEvents = true;
      info.receivedReaction = '👀';
      info.seenMethod='openMessage'; info.contextMethod='getReplyChain';
      info.reactionStage='work_acknowledgement';
      info.richMessages = true;
      info.mediaMethod='sendMedia';
      info.mediaLimitBytes=fileLimit;
      info.attachmentLimitBytes=attachmentLimit;
      info.richFeatures=['heading','paragraph','bold','table','https_buttons'];
      info.peerLimits = limits;
      try {
        const {entries,latest,lastDeliveryError} = await deliveryStatus(env,s);
        info.recentActivity=summarize(entries);
        info.recentActivity.opened=entries.filter(e=>e.opened).length;
        info.recentActivity.replied=entries.filter(e=>e.telegram_sent_at).length;
        info.cache_url=new URL('/cache',env.SITE_ORIGIN).href;
        info.latestDelivery = latest;
        info.lastDeliveryError = lastDeliveryError;
      } catch { info.diagnosticsError = 'diagnostics_unavailable'; }
    }
    return result(info,status ? {} : {...meta,revision:await revision(env,s,v,mismatch?current:step)});
  } catch (e) {
    if (e.message === 'token') return prepare(true).catch(()=>({...result({step:'blocked',setup_url,message:issues.storage},meta),isError:true}));
    return {...result({step:'blocked',setup_url,relayVersion,message:issues[e.message] ?? 'Could not verify this Relay. Check the saved Secret and hosting configuration.'},meta),isError:true};
  }
}

// The Site never accepts a token. Only the authenticated owner can use these forms.
function cacheView(s,{routes,eventRefs,total,next}) {
  const visible=r=>r.chat<0 || r.chat===s.telegramOwner;
  return {total,next,routes:routes.filter(visible),refs:eventRefs.filter(visible)};
}

async function completedPage(page,path,env,s,v) {
  const expanded=path==='/settings';
  const upgrade=!v.fault && (!v.expanded);
  const [info,photo,box]=await Promise.all([
    overview(env,s,v,telegram,expanded),profilePhoto(env,s,telegram),
    active(s)?inboxSnapshot(env,s).catch(()=>null):null
  ]);
  if(box?.count){
    if(box.unmarked)box.mark=await revision(env,s,box,'site/mark');
    box.review=await revision(env,s,box,'site/review_clear');
  }
  return page('done',{...info,photo,box,test:box?.test??(box?'waiting':'unknown'),expanded,fault:v.fault,blocked:v.blocked,privateMessages:!!s.telegramOwner,webhookExpanded:v.expanded,started:s.work?.started,relayVersion,name:v.name,username:v.username,subscribed:!!active(s),upgrade,
    revision:upgrade ? await revision(env,s,v,'site/upgrade') : null});
}

async function setup(req,env,owner) {
  const choice = new URL(req.url).searchParams.get('lang');
  const saved = req.headers.get('cookie')?.match(/(?:^|; *)__Host-relay-lang=(en|uk|pl|de|fr)(?:;|$)/)?.[1];
  const page = (view,data) => {
    const response=renderPage(view,{...data,ownerDmOnly:env.TELEGRAM_INBOX_GROUPS==='none'},choice || saved || req.headers.get('accept-language'));
    if (choice) response.headers.append('Set-Cookie','__Host-relay-lang='+choice+'; Path=/; Secure; HttpOnly; SameSite=Lax');
    return response;
  };
  const done = (...args)=>completedPage(page,new URL(req.url).pathname,...args);
  const ready = validToken(env.TELEGRAM_BOT_TOKEN);
  const home = extra => page('token',{ready, ...settings(env), ...extra});
  // Only a signed-in MCP read proves the connection. A return from Settings
  // is a reason to check the runtime, never a signal to assume a saved token.
  const prerequisites=async checked=>{
    try {
      const pre=await preparation(env,owner);
      if(!pre.ready || !await reachable(env))return page('prepare',{seen:pre.seen,paused:checked||pre.ready});
      const saved=/(?:^|; *)__Host-relay-pending=1(?:;|$)/.test(req.headers.get('cookie'));
      const response=home({rejected:!!env.TELEGRAM_BOT_TOKEN,checked:checked||pre.pending||(!pre.cleared && saved)});
      if(pre.cleared && saved && !checked)response.headers.append('Set-Cookie','__Host-relay-pending=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0');
      if(checked)response.headers.append('Set-Cookie','__Host-relay-pending=1; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400');
      return response;
    } catch(e){return page('retry',{error:issues[e.message]??issues.storage})}
  };
  const intendedBot = async s => !s.owner && (await preparation(env,owner)).intended;
  const differs = (intended,v) => intended && intended.toLowerCase()!==v.username.toLowerCase();
  const review = async (s,v) => {
    if(env.pilot)return page('retry',{error:'Blocked without the widget. Return to Setup in the original Work for bot and webhook approval.'});
    const intended=await intendedBot(s);
    const mismatch=differs(intended,v);
    const next = mismatch ? 'verify' : stage(s,v);
    if (next!=='verify' && !await checkAccess(env,v))
      return page('access',{name:v.name,username:v.username,host:new URL(env.SITE_ORIGIN).hostname});
    return page(next==='verify'?'bot':'hook',{
      name:v.name,username:v.username,telegram:v.telegram,previous:v.previous,host:new URL(env.SITE_ORIGIN).hostname,
      next,intended,revision:mismatch ? null : await revision(env,s,v,'site/'+next)
    });
  };
  if (req.method === 'GET') {
    // Resume an existing connection without ever writing on a page load.
    if (!ready)return prerequisites(new URL(req.url).searchParams.has('check'));
    try {
      const s=await setupConnection(env,owner);
      if(s.recovery)throw Error('rotated');
      if(s.pendingChange)return page('retry',{error:'The Secret changed during review. Choose another bot in the setup widget. Your webhook is unchanged.'});
      if (s.owner && s.owner !== owner) return no();
      const path = new URL(req.url).pathname;
      if (path==='/activity' || path==='/cache' || path==='/storage') {
        if (!s.connected || s.owner!==owner || !s.telegramOwner ||
            String(s.botId)!==env.TELEGRAM_BOT_TOKEN.split(':')[0]) return no();
        if (path==='/activity') return page('done',{...await recentActivity(env,s),details:'activity'});
        if (path==='/storage') {
          const usage=await storageUsage(env).catch(()=>null);
          return page('done',{details:'storage',usage});
        }
        const before=Number(new URL(req.url).searchParams.get('before')??Number.MAX_SAFE_INTEGER);
        if(!Number.isSafeInteger(before) || before<1)return no();
        const view=await routeView(env,s,before).catch(()=>null);
        const cache=view ? cacheView(s,view) : {refs:[],cacheUnavailable:true};
        return page('done',{...cache,details:'cache'});
      }
      let v;
      try {
        v=await inspect(env,owner,s);
        if (!s.connected || v.mode!=='ours') return await review(s,v);
      } catch(e) {
        if (e.message==='token' && !s.connected) return home({ready:false,rejected:true});
        if (!s.connected || !s.telegramOwner || String(s.botId)!==env.TELEGRAM_BOT_TOKEN.split(':')[0]) throw e;
        // Preserve access to the paired owner's diagnostics during Telegram failures.
        // A failed inspection must never produce an upgrade form or a new binding.
        return await done(env,s,{fault:issues[e.message]??issues.telegram,
          blocked:e.denied || ['token','identity'].includes(e.message),name:'Telegram bot',
          telegram:describeTelegram({},{}),checkedAt:Date.now()});
      }
      if (s.telegramOwner) return await done(env,s,v);
      if (s.pair?.until > Date.now() && s.pair.fingerprint === v.fingerprint)
        return page('pair',{username:v.username,...await proof(env,s),revision:await revision(env,s,v,'site/pair')});
      return page('startPair',{username:v.username});
    } catch (error) {
      if (error.message==='token') return home({ready:false,rejected:true});
      return page('retry',{error:issues[error.message] ?? 'Could not check the current connection.'});
    }
  }
  const form = new URLSearchParams(await readBody(req,512));
  const action = form.get('action');
  if (action==='cache') {
    if (!ready || form.size!==2 || !form.has('event')) return no();
    const entry=await ownerCached(env,owner,form.get('event')).catch(()=>null);
    if (!entry) return page('cache',{});
    const {json,snapshot,summary,ids,until}=entry.cached;
    const raw=json||snapshot;
    const body=raw && JSON.stringify({normalized:summary,raw_update:JSON.parse(raw)},(key,value)=>
      ['file_id','file_unique_id','file_path'].includes(key.toLowerCase())?'[hidden]':value,2);
    return page('cache',{item:{json:body,files:ids.length,until}});
  }
  if (form.size > 2 || [...form.keys()].some(k => !['action','revision'].includes(k)) ||
      form.getAll('action').length !== 1) return no();
  if (!ready)return prerequisites(action==='check');
  try {
    let s=await setupConnection(env,owner);
    if(s.recovery)throw Error('rotated');
    if(s.pendingChange)throw Error('changed');
    if (s.owner && s.owner !== owner) throw Error('identity');
    if(['mark','review_clear','clear'].includes(action)){
      if(!active(s) || !s.telegramOwner || s.owner!==owner || String(s.botId)!==env.TELEGRAM_BOT_TOKEN.split(':')[0])return no();
      const box=await inboxSnapshot(env,s),stamp=form.get('revision')??'',time=Number(stamp.split('.')[0]);
      if(!box.count || (action==='mark' && !box.unmarked) || !Number.isSafeInteger(time) || time>box.now || box.now-time>300000 ||
          !equal(stamp,await revision(env,s,box,'site/'+action,time)))throw Error('changed');
      if(action==='review_clear')return page('confirmClear',{count:box.count,bot:s.botId,
        revision:await revision(env,s,box,'site/clear')});
      await closeInbox(env,s,box,action);
      return Response.redirect(env.SITE_ORIGIN+'/setup',303);
    }
    const approval=['verify','replace','connect','keep','cancel'].includes(action);
    if(env.pilot && (approval || action==='upgrade'))return no();
    if (!approval && !['check','upgrade','confirm','discard','delivery'].includes(action)) return no();
    let v = await inspect(env,owner,s);
    if (approval) {
      if (differs(await intendedBot(s),v)) throw Error('identity');
      // Bind the form to this surface. The widget's proof cannot authorize a Site POST.
      await apply(env,owner,s,v,{action,revision:form.get('revision')??''},'site/');
      if (action==='cancel') return home({cancelled:true});
      // Reopen the current step with GET. Refreshing must never repeat an approval.
      return Response.redirect(env.SITE_ORIGIN+'/setup',303);
    }
    if (action==='upgrade') {
      const stamp=form.get('revision')??'', time=Number(stamp.split('.')[0]);
      if (!s.connected || !s.telegramOwner || v.mode!=='ours' || !Number.isSafeInteger(time) ||
          time>Date.now() || Date.now()-time>300000 ||
          !equal(stamp,await revision(env,s,v,'site/upgrade',time))) throw Error('changed');
      if (!v.expanded) {
        if (v.has_custom_certificate) throw Error('unconfirmed');
        const updates=[...new Set([...v.updates,...groupUpdates])];
        await telegram(env,'setWebhook',{url:v.target,secret_token:await secret(env),
          allowed_updates:updates,max_connections:v.max_connections??1,drop_pending_updates:false});
        v=await inspect(env,owner,s);
        if (v.mode!=='ours' || !updates.every(k=>v.updates.includes(k))) throw Error('unconfirmed');
      }
      return await done(env,s,v);
    }
    const paired = async () => {
      if (s.telegramOwner) return done(env,s,v);
      const previous = s.pair?.id;
      s = await pairing(env,s,v,action);
      if (s.telegramOwner) return done(env,s,v);
      return page('pair',{username:v.username,checked:action==='delivery',renewed:previous && previous!==s.pair.id,...await proof(env,s),
        revision:await revision(env,s,v,'site/pair')});
    };
    const decision = action === 'confirm' || action === 'discard';
    if (decision) {
      const value = form.get('revision') ?? '', when = Number(value.split('.')[0]);
      if (!s.connected || v.mode !== 'ours' || !s.pair || s.telegramOwner ||
          !Number.isSafeInteger(when) || when > Date.now() || Date.now()-when > 300000 ||
          !equal(value,await revision(env,s,v,'site/pair',when))) throw Error('changed');
    }
    if (s.connected && v.mode === 'ours') return await paired();
    if (action !== 'check') throw Error('changed');
    return await review(s,v);
  } catch (err) {
    if (err.message === 'token') return home({ready:false,rejected:true});
    return page('retry',{error:issues[err.message] ?? 'Could not confirm the result. Check the current status before trying again.'});
  }
}

async function rpc(env,owner,q) {
  if (q?.jsonrpc !== '2.0' || typeof q.method !== 'string') return new Response(null,{status:400});
  if (!Object.hasOwn(q,'id')) return new Response(null,{status:202});
  const ok = result => json({jsonrpc:'2.0',id:q.id,result});
  const fail = (code,message,data) => json({jsonrpc:'2.0',id:q.id,error:{code,message,data}});
  const p = q.params ?? {}, capabilities = {tools:{},resources:{},events:{}};
  switch(q.method) {
    case 'server/discover': return ok({resultType:'complete',supportedVersions:['2026-07-28'],capabilities});
    case 'initialize': return ok({protocolVersion:['2025-03-26','2025-06-18','2025-11-25'].includes(p.protocolVersion)
      ? p.protocolVersion : '2025-11-25',serverInfo:{name:'dots-connect-relay',version:relayVersion,
        icons:[{src:brand,mimeType:'image/png',sizes:['256x256']}]},capabilities});
    case 'ping': return ok({});
    case 'tools/list': {
      if(!env.pilot)return ok({tools});
      const exposed=structuredClone(tools);
      const action=exposed.find(t=>t.name==='bridge_owner_step').inputSchema.properties.action;
      action.enum=action.enum.filter(name=>!name.endsWith('_fresh'));
      return ok({tools:exposed});
    }
    case 'tools/call': {
      const start=Date.now();
      // Share a single connection read within this call. Never cache across
      // requests. Approval and subscription changes always re-read state.
      const tracked=inboxTools.some(t=>t.name===p.name) || messagingTools.some(t=>t.name===p.name) || reads.some(t=>t.name===p.name);
      const connection=tracked && validToken(env.TELEGRAM_BOT_TOKEN) ? state(env) : null;
      let response;
      try {
        response=await call(env,owner,p,connection);
      } finally {
        // Status refreshes and onboarding are reads of current state. Keep the last
        // actions visible even when the owner repeatedly checks diagnostics.
        if (connection && p.name!=='getReplyChain') await connection.then(s=>
          recordAction(env,s,owner,p.name,p.arguments,response,start)).catch(()=>{
            // A failed local receipt must never invite a second Telegram call.
            if (env.claim?.kind==='send' && response) response=result({...response.structuredContent,
              receipt_persisted:false,reconciliation_required:true});
          });
      }
      return ok(response);
    }
    case 'resources/list': return ok({resources:[resource,linkResource]});
    case 'resources/templates/list': return ok({resourceTemplates:[]});
    case 'resources/read': {
      const found=[resource,linkResource].find(x=>x.uri===p.uri);
      if (!found) return fail(-32002,'Unknown resource');
      return ok({contents:[{...found,text:widget,
        _meta:{ui:{prefersBorder:found===resource,csp:{connectDomains:[],resourceDomains:[],frameDomains:[]}}}}]});
    }
    case 'events/list': return ok({events:[event]});
    case 'events/subscribe':
    case 'events/unsubscribe': {
      try {
        const s = await state(env).catch(()=>{throw Error('subscription_state_unavailable')});
        if (s.owner !== owner) return fail(-32015,'Verify this bot first');
        const stop = q.method === 'events/unsubscribe';
        if (!stop && !s.telegramOwner) return fail(-32015,'Confirm your Telegram ID in this Relay first');
        if (!stop) {
          const current=await inspect(env,owner,s).catch(()=>{throw Error('telegram_check_failed')});
          if(current.mode!=='ours')return fail(-32015,'Webhook changed');
          if(!current.expanded)return fail(-32015,issues.partial);
        }
        return ok(await subscribe(env,s,p,stop));
      } catch (e) {
        const reason = ['invalid_callback','invalid_trigger','invalid_secret','different_task','changed','challenge_failed',
          'callback_unreachable','callback_rejected','subscription_state_unavailable','telegram_check_failed',
          'subscription_persistence_failed','subscription_readback_failed'].includes(e.message)
          ? e.message : 'subscription_unknown';
        return fail(-32015,'Subscription unavailable',{reason});
      }
    }
    default: return fail(-32601,'Unknown method');
  }
}
async function readBody(req,limit) {
  if (!req.body) throw Error();
  const reader = req.body.getReader(), decoder = new TextDecoder('utf-8',{fatal:true});
  let n = 0, text = '';
  for (;;) {
    const {done,value} = await reader.read();
    if (done) return text+decoder.decode();
    n += value.length;
    if (n > limit) { await reader.cancel(); throw Error(); }
    text += decoder.decode(value,{stream:true});
  }
}
async function body(req) { return JSON.parse(await readBody(req,262144)); }
// WF-1 is a build boundary. Runtime settings cannot switch this export to group mode.
export default createRelay(true);
export function createRelay(pilot) { return {
  async fetch(req,src) {
    try {
      // Isolate outbound claims to one request, even on a reused Worker.
      const env={pilot,transportReady:pilot?transportReady:null,DB:src.DB,SECRET_SETTINGS_URL:src.SECRET_SETTINGS_URL,SITE_ORIGIN:src.SITE_ORIGIN,
        TELEGRAM_INBOX_GROUPS:src.TELEGRAM_INBOX_GROUPS,
        OWNER_EMAIL:src.OWNER_EMAIL,TELEGRAM_BOT_TOKEN:src.TELEGRAM_BOT_TOKEN};
      const u = new URL(req.url), h = req.headers;
      const localeRequest = u.pathname==='/setup' && req.method==='GET' &&
        u.searchParams.size===1 && (Object.hasOwn(languages,u.searchParams.get('lang')) || u.searchParams.get('check')==='saved');
      const older=u.pathname==='/cache' && req.method==='GET' && u.searchParams.size===1 && u.searchParams.has('before');
      if (u.origin !== env.SITE_ORIGIN || u.protocol !== 'https:' || (u.search && !localeRequest && !older) ||
          !env.OWNER_EMAIL || !env.DB) return no();
      if (u.pathname === '/dots.png' && req.method === 'GET') {
        return new Response(Uint8Array.from(atob(logo), c => c.charCodeAt(0)), {headers:{
          'Content-Type':'image/png', 'Cache-Control':'public, max-age=86400', 'X-Content-Type-Options':'nosniff'
        }});
      }
      if(pilot && env.TELEGRAM_INBOX_GROUPS!=='none')return new Response('WF-1 paused. Restore TELEGRAM_INBOX_GROUPS=none.',{status:503});
      const owner = h.get('oai-authenticated-user-id');
      const authorized = owner && h.get('oai-authenticated-user-email')?.toLowerCase() === env.OWNER_EMAIL.toLowerCase();
      if (u.pathname==='/avatar' && req.method==='GET' && authorized)
        return await avatar(env,owner,telegram).catch(()=>null) ?? no();
      if (['/','/setup','/settings','/activity','/cache','/storage'].includes(u.pathname) && req.method === 'GET')
        return authorized ? await setup(req,env,owner) : renderPage(owner ? 'denied' : 'login',{},h.get('accept-language'));
      if (req.method !== 'POST') return no();
      if (u.pathname === '/setup') {
        if (!authorized || h.get('origin') !== u.origin ||
            (h.has('sec-fetch-site') && h.get('sec-fetch-site') !== 'same-origin') ||
            !/^application\/x-www-form-urlencoded(?:;|$)/i.test(h.get('content-type') ?? '') ||
            Number(h.get('content-length'))>512) return no();
        return await setup(req,env,owner);
      }
      if (!/^application\/json(?:;|$)/i.test(h.get('content-type') ?? '')) return no();
      if (u.pathname==='/setup-probe') {
        if(Number(h.get('content-length'))>64)return no();
        const probe=await readBody(req,64).then(JSON.parse).catch(()=>null);
        return only(probe,['nonce']) && typeof probe.nonce==='string' && /^[a-f0-9-]{36}$/.test(probe.nonce)
          ? json({nonce:probe.nonce}) : no();
      }
      if (u.pathname === '/mcp') {
        if (!authorized || (h.has('origin') && h.get('origin') !== u.origin)) return no();
        return await rpc(env,owner,await body(req));
      }
      if (!validToken(env.TELEGRAM_BOT_TOKEN) || u.pathname !== await path(env) ||
          !equal(h.get('X-Telegram-Bot-Api-Secret-Token'),await secret(env))) return no();
      const update = await body(req);
      if (only(update,['probe']) && typeof update.probe === 'string') return json({probe:update.probe});
      const message=update?.message??update?.edited_message;
      if (/^\/setup(?:_|@|\s|$)/i.test(message?.text??'')) {
        if (update?.message?.chat?.type==='private')
          return new Response(null,{status:await acceptPairing(env,update,inspect)});
        return new Response(null,{status:204});
      }
      try { return new Response(null,{status:await receive(env,update,pilot?inspect:null)}); }
      catch {
        console.error('Relay could not process authenticated Telegram update');
        return new Response(null,{status:503});
      }
    } catch { return new Response(null,{status:503}); }
  }
};
}
