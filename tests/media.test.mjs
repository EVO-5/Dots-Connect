import {test,assert,env,reset,seed,work,save,call,rpc,events,eyes,messages,incoming,group,topic,now,setMock,calls,list,send} from './fixture.mjs';

test.beforeEach(async()=>{
  reset();
  events.length=messages.length=eyes.length=calls.length=0;
  setMock({mode:'normal'});
  await save(env,{},{...seed,work:{...work,started:now-1000,expires:now+7200000}});
});
const file={kind:'document',filename:'огляд.pdf',base64:btoa('sample'),idempotency_key:'payload'};
const upload=args=>call('sendMedia',args);
async function open(){
  await incoming(10);
  const event_id=events.at(-1).eventId;
  const {revision}=await call('openMessage',{event_id,react:true});
  return {event_id,revision,reply_parameters:{message_id:123}};
}
test('Media tool discovery and Telegram multipart identity, size and caption offsets',async()=>{
  assert((await rpc('tools/list',{})).tools.find(t=>t.name==='sendMedia').annotations.destructiveHint);
  const route=await open();
  const bytes=Buffer.alloc(125000,250);
  const a={...route,...file,base64:bytes.toString('base64'),caption:'🦆 тест',caption_bold:'тест'};
  assert.equal((await upload({...a,reply_parameters:undefined})).error,'media_reply_required');
  assert.equal((await upload(a)).sent,true);
  const m=messages[0];
  assert.equal(m.document.name,file.filename);
  assert.equal(m.document.type,'application/pdf');
  assert.deepEqual(Buffer.from(await m.document.arrayBuffer()),bytes);
  assert.deepEqual(m.caption_entities,[{type:'bold',offset:3,length:4}]);
  assert.equal(m.chat_id,group);
  assert.equal(m.message_thread_id,topic);
  assert.deepEqual(m.reply_parameters,{message_id:123,allow_sending_without_reply:false});
  assert((await upload(a)).duplicate);
  for(const patch of [{base64:file.base64},{filename:'other.pdf'},{caption:'тест'}])
    assert.equal((await upload({...a,...patch})).error,'idempotency_conflict');
  assert.equal(messages.length,1);
});
test('Standalone media uses typed Telegram methods, one authorized destination and one key per file',async()=>{
  const [{destination_id}]=(await list({chat:'@examplegroup'})).destinations;
  for(const [kind,ext] of [['photo','png'],['audio','mp3'],['voice','ogg'],['video','mp4'],['document','txt']]){
    const result=await upload({...file,kind,destination_id,filename:'test.'+ext,idempotency_key:kind});
    assert.equal(result.sent,true);
    assert.equal(messages.at(-1)[kind].size,6);
    assert.equal(calls.at(-1),'send'+kind[0].toUpperCase()+kind.slice(1));
  }
});
test('Media rejects invalid, oversized, ambiguous or untrusted inputs before Telegram',async()=>{
  const a={...file,...await open()};
  for(const patch of [{kind:1},{kind:'constructor'},{kind:'photo'},{filename:2},{filename:'../x.pdf'},
    {filename:'a'},{filename:'a.constructor'},{base64:''},{base64:null},{base64:'!!!'},{base64:'AA'},
    {base64:btoa(env.TELEGRAM_BOT_TOKEN)},{file_id:'123'},{url:'https://example.org/file.pdf'},
    {caption:1},{caption:'  '},{caption:'a'.repeat(1025)},{caption:'\ud800'},
    {caption_bold:1},{caption_bold:' '},{caption_bold:'x'.repeat(161)},{caption_bold:'\ud800'},
    {caption_bold:'x'},{caption:'foo',caption_bold:'bar'},{caption:'foofoo',caption_bold:'foo'}])
    assert.equal((await upload({...a,...patch})).error,'invalid_arguments',JSON.stringify(Object.keys(patch)));
  for(const n of [125001,125002,131072,131073])
    assert.equal((await upload({...a,base64:Buffer.alloc(n).toString('base64')})).error,'file_size_limit');
  assert.equal(messages.length,0);
  assert.equal((await upload({...a,caption:'ок'})).sent,true);
});
test('One media claim across concurrent writes, no retry after uncertain Telegram delivery',async()=>{
  const a={...file,...await open()};
  setMock({mode:'timeout'});
  const all=await Promise.all(Array.from({length:32},()=>upload(a)));
  assert(all.every(x=>!x.sent));
  assert.equal(messages.length,1);
  assert.equal((await upload(a)).error,'delivery_unknown');
  assert.equal(messages.length,1);
});
test('Native table and links validate dimensions, HTTPS and exact single-send routing',async()=>{
  const b={label:'Docs',url:'https://core.telegram.org/bots/api'};
  const a={...await open(),idempotency_key:'rich',heading:'Звіт',paragraph:'Пілот',buttons:[b,{...b,label:'Review'}],table:[['Bot','State'],['Duck','Ready']]};
  const rich=patch=>call('sendRichMessage',{...a,...patch});
  for(const table of [null,[],Array(11).fill(['a']),[0,0],[[],[]],[Array(6).fill('z'),[]],[['a'],['a','b']],[['x'],['<>']]])
    assert.equal((await rich({table})).error,'invalid_arguments');
  for(const buttons of [null,[],[b,b,b,b],[b,{...b,url:'http://example.org'}]])
    assert.equal((await rich({buttons})).error,'invalid_arguments');
  assert.equal((await rich({button:b})).error,'invalid_arguments');
  assert.equal((await rich({})).sent,true);
  const [, ,table,row]=messages[0].rich_message.blocks;
  assert.equal(table.cells[0][1].is_header,true);
  assert.equal(table.cells[1][0].text,'Duck');
  assert.equal(row.buttons.length,2);
});
