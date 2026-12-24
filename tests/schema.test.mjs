import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,normalize,updateTypes,groupUpdates} from '../plugins/dots-in-telegram/relay/dist/server/schema.js';

const chat={id:-10001,title:'Example',type:'supergroup',is_forum:true};
const from={id:27,is_bot:false,first_name:'Jane',last_name:'Doe',language_code:'uk',username:'example'};
const file={file_id:'media',file_unique_id:'unique',file_size:42,width:140,height:129};
const message={chat,from,date:1700000000,message_id:17};
const env={TELEGRAM_BOT_TOKEN:crypto.randomUUID()};
const fixture=async(update)=>{
  const ctx=classify(update);
  assert(ctx.allowed);
  const {data}=await normalize(env,{botId:909,telegramOwner:27},update,ctx,'fixture');
  return JSON.parse(JSON.stringify(data));
};
const cases=[
 ['01','text',{text:'Hi',entities:[{offset:0,length:2,type:'bold'}]}],
 ['02','photo',{photo:[file]}],['03','photo',{photo:[file],caption:'Look',caption_entities:[]}],
 ['04','new_chat_photo',{new_chat_photo:[file]}],['05','delete_chat_photo',{delete_chat_photo:true}],
 ['06','new_chat_title',{new_chat_title:'New name'}],['07','voice',{voice:{...file,duration:10}}],
 ['08','video',{video:{...file,duration:3,thumbnail:file}}],['09','sticker',{sticker:{...file,emoji:'👋'}}],
 ['10','document',{document:{...file,file_name:'note.md',mime_type:'text/markdown'}}],
 ['11','new_chat_members',{new_chat_members:[from]}],['12','left_chat_member',{left_chat_member:from}],
 ['15','text',{text:'hi',reply_to_message:{...message,message_id:15,from:{is_bot:true,id:909},text:'hello'},quote:{text:'hello',position:0}}],
 ['16','text',{text:'forward',forward_origin:{type:'hidden_user',sender_user_name:'A',date:1690000000}}],
 ['17','text',{text:'bot',from:{...from,is_bot:true,id:91}}],
 ['19','text',{text:'topic',is_topic_message:true,message_thread_id:42}],
 ['20','photo',{photo:[file],media_group_id:'album'}],
 ['21','unknown',{future_media:{sizes:[1,true,null,{file_id:'unknown'}]}}]
];
for (const [label,type,patch] of cases) test(label+' '+type,async()=>{
  const u={update_id:5,message:{...message,...patch}}, d=await fixture(u);
  assert.equal(d.content_type,type);
  assert.equal(d.schema_version,4);
  for (const field of ['type','source','sender','content']) assert(!Object.hasOwn(d,field));
  if (label==='03') {assert.equal(d.caption,'Look');assert(!Object.hasOwn(d,'text'));}
  assert.deepEqual(d.raw_update,u);
  assert.equal(d.sender_id,u.message.from.id);
  assert.equal(d.caption,patch.caption);
  assert.equal(d.sender_is_owner,label!=='17');
  if (label==='01') assert.deepEqual([d.sender_username,d.sender_name,d.sender_language_code,d.text],['example','Jane Doe','uk','Hi']);
  if (label==='15') assert(d.reply_to_bot);
  if (label==='17') assert.equal(d.sender_type,'bot');
  if (label==='19') assert.equal(d.message_thread_id,42);
  if (label==='21') assert.deepEqual(d.unrecognized_fields,['future_media']);
});
test('13 edit uses edit time',async()=>{
  const d=await fixture({update_id:1,edited_message:{...message,edit_date:1700000001,text:'new'}});
  assert.equal(d.update_type,'edited_message');
  assert.equal(d.timestamp,new Date(1700000001000).toISOString());
});
test('14 reaction retains old and new without inventing a parent',async()=>{
  const u={update_id:9,message_reaction:{chat,user:from,date:1700000001,message_id:17,old_reaction:[],new_reaction:[{type:'emoji',emoji:'👍'}]}};
  const d=await fixture(u);
  assert.equal(d.sender_id,27);
  assert.deepEqual(d.raw_update,u);
  assert.equal(d.parent,undefined);
});
test('26 isolate foreign chat and topic, protect quoted content',async()=>{
  for (const change of [{chat:{...chat,id:-11}},{message_thread_id:3},{has_protected_content:true},{is_paid_post:true}]) {
    const d=await fixture({update_id:9,message:{...message,is_topic_message:true,message_thread_id:2,
      reply_to_message:{...message,is_topic_message:true,message_thread_id:2,...change,text:'HIDDEN'},quote:{text:'HIDDEN'}}});
    assert(d.redacted && !JSON.stringify(d).includes('HIDDEN'));
  }
});
test('29 credentials including names, URLs, nested keys and setup commands',async()=>{
  for (const text of [env.TELEGRAM_BOT_TOKEN,'/setup_'+ 'a'.repeat(24),'https://x.test/?token=HIDDEN','Bearer HIDDEN','whsec_HIDDEN']) {
    const d=await fixture({update_id:4,message:{...message,from:{...from,first_name:text},future:{token:'HIDDEN'},
      reply_to_message:{...message,text},caption:text}});
    assert(d.redacted && !JSON.stringify(d).includes(text) && !JSON.stringify(d).includes('HIDDEN'));
  }
});
test('sender_chat overrides synthetic owner identity',async()=>{
  const d=await fixture({update_id:2,message:{...message,sender_chat:chat,text:'hello'}});
  assert.equal(d.sender_type,'chat');assert(d.sender_is_anonymous && !d.sender_is_owner);
});
test('all 29 documented variants classified, unrelated sources withheld',()=>{
  assert.equal(new Set(updateTypes).size,29);
  assert(updateTypes.includes('stopped_message_generation'));
  assert(!groupUpdates.includes('stopped_message_generation'));
  for (const k of updateTypes) {
    const c=classify({update_id:1,[k]:{...message,message}});
    assert.equal(c.type,k);
    assert.equal(c.allowed,groupUpdates.includes(k));
  }
});
test('malformed updates are ignored before storage',()=>{
  for(const item of [null,{update_id:-1},{update_id:8,badKey:{}},{update_id:8,message:[]},
    {update_id:2,message:null},{update_id:3,message:{},edited_message:{}}]) assert.equal(classify(item),undefined);
});
test('sender chat attribution, hidden content, nesting and same-chat topics',async()=>{
  const anonymous=await fixture({update_id:780,message:{...message,sender_chat:chat,
    paid_media:{media:'restricted'},data:'ok',external_reply:{chat},future:[{is_paid_post:true}],
    deep:Array.from({length:52}).reduce(v=>({v}),{})}});
  assert.equal(anonymous.sender_is_anonymous,true);
  assert.equal(anonymous.sender_type,'chat');
  assert(anonymous.redaction_reasons.includes('depth_limit'));
  assert(!anonymous.raw_update.message.paid_media);
  assert(anonymous.raw_update.message.external_reply);
  const callback=await fixture({update_id:781,callback_query:{message,data:'private'}});
  assert(!callback.raw_update.callback_query.data);
  const reaction=await fixture({update_id:782,message_reaction:{chat,actor_chat:chat}});
  assert.equal(reaction.sender_type,'chat');
  const absent=await fixture({update_id:783,message:{chat,date:message.date,message_id:81}});
  assert.equal(absent.sender_type,'unknown');
  const admin=await fixture({update_id:784,message:{...message,from:{...from,is_bot:true},sender_chat:{...chat,id:-101}}});
  assert.equal(admin.sender_is_anonymous,false);
});
