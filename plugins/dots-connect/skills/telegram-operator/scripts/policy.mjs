// Offline checks for trusted owner snapshots. No host access or posting authority.
const present = x => typeof x === 'string' && x.trim().length > 0;
const positive = n => Number.isSafeInteger(n) && n > 0;
const scope = (a,b) => a.bot===b.bot && a.chat===b.chat && a.topic===b.topic;
const valid = r => r && present(r.bot) && Number.isSafeInteger(r.chat) && r.chat!==0 &&
  (r.topic===null || positive(r.topic)) && positive(r.version) &&
  ['direct','open','monitor'].includes(r.mode) && ['work','local','codex'].includes(r.kind);

export function route(rows,bot,message,defaults) {
  if(!Array.isArray(rows) || !message || rows.some(r=>!r))return {action:'silent',reason:'no_route'};
  const source={bot,chat:message.chat_id,topic:message.topic_id};
  // Only an explicit, bot-bound owner policy permits local discussion without a row.
  // It grants no external route. Private access requires the paired human.
  if(defaults && (!present(bot) || defaults.bot!==bot || !Array.isArray(defaults.exclude_chats) ||
      defaults.exclude_chats.some(id=>!Number.isSafeInteger(id)||id===0) ||
      defaults.exclude_chats.includes(source.chat)))return {action:'silent',reason:'blocked'};
  const matches=rows.filter(r=>scope(r,source));
  if(!matches.length && defaults && message.reply_allowed!==false &&
      (source.topic===null || positive(source.topic))){
    const group=defaults.groups==='open' && ['group','supergroup'].includes(message.chat_type) &&
      Number.isSafeInteger(source.chat) && source.chat<0;
    const owner=defaults.owner_dm==='open' && message.chat_type==='private' && positive(source.chat) &&
      message.sender_is_owner===true && message.sender_type==='human' && message.sender_id===source.chat;
    if(group || owner)return {action:'local',mode:'open'};
  }
  if(matches.length!==1 || !valid(matches[0]))return {action:'silent',reason:'no_route'};
  const r=matches[0];
  if(r.mode==='monitor' || message.reply_allowed===false)return {action:'silent',reason:'blocked'};
  if(r.kind==='local')return {action:'local',mode:r.mode};
  const proof=r.proof;
  if(!present(r.target) || !proof || proof.origin!=='receiver' || proof.target!==r.target ||
      proof.version!==r.version || !scope(proof,r) ||
      !['find','read','start','returned','draftOnly'].every(k=>proof[k]===true) ||
      (r.kind==='codex' && !present(r.approvedTask)))
    return {action:r.kind==='work' && r.fallback==='local'?'local':'owner',mode:r.mode,reason:'executor_unavailable'};
  return {action:'request_draft',approvedTask:r.approvedTask,kind:r.kind,target:r.target,version:r.version,mode:r.mode};
}

// Compare observed evidence, never metadata supplied by the responder itself.
export function reviewReturn(rows,ticket,host,opened,now) {
  if(!ticket || !host || !opened || ![now,ticket.until,opened.lease_until,opened.expires].every(Number.isFinite) ||
      !present(ticket.id) || host.ticket!==ticket.id || host.target!==ticket.target ||
      !present(ticket.event) || opened.event!==ticket.event || !positive(ticket.revision) ||
      ticket.revision!==opened.revision || opened.state!=='processing' || host.ack!==true ||
      !(now<opened.expires && now<opened.lease_until && now<ticket.until) ||
      !scope(ticket,opened))return 'stop';
  const next=route(rows,opened.bot,{chat_id:opened.chat,topic_id:opened.topic,reply_allowed:opened.reply_allowed});
  if(next.action!=='request_draft'|| next.target!==ticket.target || next.kind!==ticket.kind ||
      (next.kind==='codex' && next.approvedTask!==ticket.approvedTask) ||
      next.version!==ticket.version)return 'stop';
  return next.kind==='codex'?'private_result':'review_draft';
}

export function nextSetup(s) {
  if(!s)return 'review_scope';
  if(s.intent==='handoff')return 'handoff_only';
  if(s.intent==='help')return 'read_only';
  if(s.intent==='group')return 'verify_existing_bot';
  if(s.intent!=='connect' && s.intent!=='add')return 'review_scope';
  if(s.available!==true)return s.available===false && s.installed===false?'first_install':'check_availability';
  if(s.exact!==true)return 'resolve_identity';
  if(s.provisioning || s.conflict || s.tasks>1)return 'reconcile';
  if(s.site===false && s.secret===false && s.connected===false && s.subscribed===false && s.tasks===0)
    return s.approved===true?'prepare_relay':s.approved===false?'paused':'request_relay_consent';
  if(s.site!==true)return 'reconcile';
  if(s.connected!==true)return 'check_mcp';
  if(s.tasks===1 && s.subscribed===true)return 'verify_existing_task';
  if(s.tasks!==0 || s.subscribed!==false)return 'reconcile';
  if(s.ready!==true)return 'check_storage_and_access';
  if((s.saved && s.active!==true) || s.applying)return 'check_saved_settings';
  if(s.secret===false)return 'add_secret';
  if(s.secret!==true || s.active!==true)return 'check_saved_settings';
  if(s.paired!==true)return 'verify_and_pair';
  if(s.workRequested)return 'reconcile';
  return s.skills===true?'request_work_approval':'check_skills';
}

// WF-1: read-only decisions from independently verified observations. No host API.
// A new native approval is never inferred from a prior task or a Relay callback.
export function workFirst(s) {
  if(!present(s?.original) || s.work!==s.original || s.privateWork!==true)return 'explain_only';
  if(s.plugin!=='dots-connect@0.2.0-dev.3')return 'check_availability';
  if(s.permissions!==true || s.inventoryKnown!==true || s.conflict!==false ||
      s.pending!==false || s.tasks!==0 && s.tasks!==1 ||
    s.subscription!==(s.tasks===1))return 'reconcile';
  // Absence is positive evidence from a current snapshot of both inventories.
  if(s.inventoryFresh!==true || s.originalTarget!==s.original)return 'reconcile';
  const exists=s.tasks===1;
  if([s.match,s.active,s.challenge,s.nativeApproved,s.enabled].some(v=>v!==exists))return 'reconcile';
  if(s.site==='absent'){
    if(s.bound!==false || s.tasks || s.secret!=='absent' || s.webhook!=='absent' ||
       s.paired!==false ||
       s.identity!==false || s.operator===true || s.mcp!==false || s.storage!==false || s.https!==false)return 'reconcile';
    return s.consent===true?'prepare_private_relay':'ask_or_stop';
  }
  if(s.bound!==true)return 'reconcile';
  if(s.site!=='verified' || s.storage!==true || s.mcp!==true || s.isolated!==true)return 'check_private_site';
  if(s.consent!==true)return 'ask_or_stop';
  if(s.https!==true)return 'check_ingress';
  if(s.secret!=='active')return s.secret==='absent' && !s.tasks?'secret_settings':'check_saved_settings';
  if(s.identity!==true || s.ownerDmOnly!==true)return 'check_identity_and_scope';
  if(s.webhook!=='complete')return 'review_webhook';
  if(s.paired!==true)return 'check_pairing';
  if(s.operator!==true || s.customized!==true)return 'review_owner_dm';
  if(!s.tasks)return 'request_native_approval';
  const id=s.privateTestId;
  return s.exactOk===true && s.originalReply===true && s.noUnknownSend===true && present(id) && s.fresh===true && [s.runs,s.opens,s.accepted].every(
    a=>Array.isArray(a) && a.length===1 && a[0]===id)?'verified':'await_evidence';
}
