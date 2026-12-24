import { derive } from './store.js';

// Snapshot of https://core.telegram.org/bots/api#update and #message.
// Recognition does not authorize an additional Telegram source.
const words = s => s.trim().split(/\s+/);
export const updateTypes = words(`message edited_message channel_post edited_channel_post business_connection business_message
edited_business_message deleted_business_messages guest_message message_reaction
message_reaction_count inline_query chosen_inline_result callback_query widget_query
shared_widget_query shipping_query pre_checkout_query purchased_paid_media poll poll_answer
my_chat_member chat_member chat_join_request chat_boost removed_chat_boost managed_bot
subscription stopped_message_generation`);
export const groupUpdates = words(`message edited_message message_reaction message_reaction_count
callback_query widget_query my_chat_member chat_member chat_join_request chat_boost removed_chat_boost`);
const metadata = words(`message_id message_thread_id direct_messages_topic from sender_chat sender_boost_count
sender_business_bot sender_tag receiver_user ephemeral_message_id date guest_query_id
business_connection_id chat forward_origin is_topic_message is_automatic_forward
reply_to_message external_reply quote reply_to_story reply_to_checklist_task_id
reply_to_poll_option_id via_bot guest_bot_caller_user guest_bot_caller_chat edit_date
has_protected_content is_from_offline is_paid_post media_group_id author_signature
paid_star_count
entities link_preview_options suggested_post_info effect_id caption caption_entities
show_caption_above_media has_media_spoiler reply_markup`);
// Telegram also populates document for animation, photo for live photos and location for venue.
const media = words(`rich_message live_photo animation audio document paid_media photo sticker story
video video_note voice widget checklist contact dice game poll venue location text`);
const service = words(`new_chat_members left_chat_member chat_owner_left chat_owner_changed new_chat_title
new_chat_photo delete_chat_photo group_chat_created supergroup_chat_created
channel_chat_created message_auto_delete_timer_changed migrate_to_chat_id migrate_from_chat_id
pinned_message invoice successful_payment refunded_payment users_shared chat_shared gift
unique_gift gift_upgrade_sent connected_website write_access_allowed passport_data
proximity_alert_triggered boost_added chat_background_set checklist_tasks_done
checklist_tasks_added community_chat_added community_chat_joined community_chat_removed
direct_message_price_changed forum_topic_created forum_topic_edited forum_topic_closed
forum_topic_reopened general_forum_topic_hidden general_forum_topic_unhidden giveaway_created
giveaway giveaway_winners giveaway_completed managed_bot_created paid_message_price_changed
paid_messages_waived poll_option_added poll_option_deleted suggested_post_approved
suggested_post_approval_failed suggested_post_declined suggested_post_paid
suggested_post_refunded ton_wallet_transfer video_chat_scheduled video_chat_started
video_chat_ended video_chat_participants_invited web_app_data`);
const known = new Set([...metadata,...media,...service]);
const kind = m => [...service,...media].find(k=>Object.hasOwn(m,k)) ?? 'unknown';
const positive = n => Number.isSafeInteger(n) && n>0;
const iso = seconds => positive(seconds) && seconds<=8640000000000 ? new Date(seconds*1000).toISOString() : undefined;

export function classify(update) {
  if (!Number.isSafeInteger(update?.update_id) || update.update_id<0) return;
  const keys=Object.keys(update).filter(k=>k!=='update_id');
  if (keys.length!==1 || !/^[a-z][a-z0-9_]{0,63}$/.test(keys[0])) return;
  const type=keys[0], body=update[type];
  if (!body || typeof body!=='object' || Array.isArray(body)) return;
  const message=['message','edited_message','channel_post','edited_channel_post','guest_message',
    'business_message','edited_business_message'].includes(type);
  const m=type==='callback_query' ? body.message : body;
  const chat=m?.chat;
  const direct=chat?.type==='private' && positive(chat.id) && (message ? body.from?.id===chat.id : true);
  const group=['group','supergroup'].includes(chat?.type) && Number.isSafeInteger(chat.id) && chat.id<0;
  const allowed=groupUpdates.includes(type) && (group || direct) && !m.business_connection_id && !m.guest_query_id;
  const at=type==='edited_message' ? m.edit_date : type==='chat_boost' ? body.boost?.add_date :
    type==='removed_chat_boost' ? body.remove_date : body.date;
  return {type,body,m,chat,message,allowed,at,timestamp:iso(at),
    content:message ? kind(m) : updateTypes.includes(type) ? type : 'unknown'};
}

const forbidden = /(?:^|_)(?:secret|secret_token|password|passwd|passcode|token|access_token|authorization|credentials?|cookie|api_?key|private_key|webhook_url|personal_access_token|client_secret|accessToken|refreshToken|secretToken|botToken|clientSecret|privateKey|invite_link|user_chat_id|passport_data|successful_payment|refunded_payment|invoice_payload|paid_media|web_app_data|login_url|callback_data|webhook|auth|otp)$/i;
export function secretText(str,secrets) {
  return secrets.some(v=>v && str.includes(v)) ||
    /\d{5,}:[\w-]{30,}|\/setup(?:_|\s|@|$)|whsec_|\b(?:sk-|gh[pousr]_|github_pat_|xox[baprs]-)[\w-]{12,}|bearer\s+\S+|-----BEGIN .*PRIVATE KEY|\beyJ[\w-]+\.[\w-]+\.[\w-]+|(?:password|token|secret|api[_-]?key|otp)\s*[:=]|https?:\/\/[^/\s]+:[^/\s]+@|t\.me\/(?:\+|joinchat\/)|\/telegram\/[a-f0-9]{32}/i.test(str);
}
export async function credentials(env,s) {
  const [header,path]=await Promise.all([derive(env,'webhook'),derive(env,'endpoint')]);
  return [env.TELEGRAM_BOT_TOKEN,header,path.slice(0,32),
    s.work?.url,s.work?.secret,s.work?.previous];
}

// Produce a single safe copy. Never reconstruct normalized text from the original.
function sanitize(input,ctx,secrets) {
  const reasons=new Set();
  const omit=reason=>{ reasons.add(reason); return undefined; };
  let depth=0;
  function visit(value,n,key) {
    if (n>48) return omit('depth_limit');
    depth=Math.max(depth,n);
    if (typeof value==='string') return secretText(value,secrets) ? omit('credential') : value;
    if (!value || typeof value!=='object') return value;
    if (value.has_protected_content || value.is_paid_post) return omit('protected_content');
    if (Array.isArray(value)) return value.map(v=>visit(v,n+1,key)??null);
    const out=Object.create(null);
    const cross=p=>p && (p.chat?.id!==ctx.chat.id || p.chat.type!==ctx.chat.type ||
      (p.is_topic_message || ctx.m.is_topic_message) && p.message_thread_id!==ctx.m.message_thread_id);
    for (const [k,v] of Object.entries(value)) {
      if (k==='paid_media') { omit('protected_content'); continue; }
      if (forbidden.test(k) || secretText(k,secrets) || ['__proto__','constructor','prototype'].includes(k) ||
          (k==='data' && ['callback_query','widget_query'].includes(key))) {
        omit('sensitive_field'); continue;
      }
      if ((['reply_to_message','pinned_message'].includes(k) && cross(v)) ||
          (k==='quote' && (cross(value.reply_to_message) || value.reply_to_message?.has_protected_content ||
            value.reply_to_message?.is_paid_post || value.reply_to_message?.paid_media || value.external_reply)) ||
          (k==='external_reply' && (v?.chat?.id!==ctx.chat.id || ctx.m.is_topic_message))) {
        omit('outside_context'); continue;
      }
      const x=visit(v,n+1,k);
      if (x!==undefined) out[k]=x;
    }
    return out;
  }
  return {raw:visit(input,0,''),reasons:[...reasons],depth};
}

export async function normalize(env,s,update,ctx,id) {
  const {type,content,chat,message,timestamp}=ctx;
  const {raw,reasons,depth}=sanitize(update,ctx,await credentials(env,s));
  const body=raw[type], m=type==='callback_query'?body?.message:body;
  const actor=body?.sender_chat ?? body?.actor_chat;
  const user=actor ? undefined : body?.from ?? body?.user ?? body?.boost?.source?.user ?? body?.source?.user;
  const who=actor??user;
  const sender=actor?'chat':user?.is_bot===true?'bot':user?.is_bot===false?'human':'unknown';
  const self=(sender==='bot' && who.id===s.botId) || (!ctx.body.sender_chat && ctx.body.from?.id===s.botId);
  const owner=sender==='human' && who.id===s.telegramOwner && !body?.via_bot && !body?.sender_business_bot;
  const unknown=message && m ? Object.keys(m).filter(k=>!known.has(k)) : [];
  const p=message && m?.reply_to_message;
  const parent=p && positive(p.message_id) ? {message_id:p.message_id,
    sender:p.sender_chat?'chat':p.from?.id===s.botId?'self':p.from?.is_bot?'bot':p.from?'human':'unknown',
    content:kind(p),text:(p.text??p.caption)?.slice(0,1024).toWellFormed()} : undefined;
  const data={
    schema_version:4,event_id:id,update_id:update.update_id,update_type:type,content_type:content,
    channel:'inbox',timestamp,
    message_id:positive(m?.message_id)?m.message_id:undefined,message_thread_id:m?.message_thread_id,
    chat_id:chat.id,chat_type:chat.type,chat_title:m?.chat?.title,chat_username:m?.chat?.username,
    chat_is_forum:m?.chat?.is_forum,is_topic_message:m?.is_topic_message,
    sender_type:sender,sender_id:who?.id,sender_username:who?.username,sender_first_name:user?.first_name,
    sender_last_name:user?.last_name,sender_name:actor?.title||[user?.first_name,user?.last_name].filter(Boolean).join(' ')||undefined,
    sender_language_code:user?.language_code,sender_is_bot:user?.is_bot,sender_is_self:self,sender_is_owner:owner,
    sender_is_anonymous:actor ? actor.id===chat.id : user ? false : undefined,
    text:message ? m?.text : undefined,caption:message ? m?.caption : undefined,
    parent,reply_to_bot:parent?.sender==='self',is_service:service.includes(content),
    has_attachment:false,unrecognized_fields:unknown,unrecognized:content==='unknown'||unknown.length>0,
    redacted:!!reasons.length,redaction_reasons:reasons,raw_update:raw,
    // null means Telegram has not ruled on a send. No permissions preflight.
    reply_allowed:null,reply_target_available:false
  };
  return {data,depth};
}

export const payloadSchema={
  type:'object',additionalProperties:false,required:['channel','event_id'],
  properties:{channel:{type:'string',const:'inbox'},event_id:{type:'string',pattern:'^[0-9a-f]{64}$'}}
};
