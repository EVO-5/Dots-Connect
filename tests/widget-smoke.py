# Offline after npm run build. Requires Playwright Python and local Chromium.
from playwright.sync_api import sync_playwright
from pathlib import Path
import os
import subprocess
import sys

width = int(sys.argv[1]) if len(sys.argv)>1 else 390
widget = subprocess.check_output(['node','--input-type=module','-e',
 "import html from './plugins/dots-connect/relay/dist/server/widget.js'; process.stdout.write(html)"], encoding='utf-8')
host="""<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}iframe{width:100%;border:0;height:950px}</style>
<iframe src="https://widget.test/widget"></iframe><script>
const frame=document.querySelector("iframe");
window.calls=[];
window.stage='recover';window.delay=0;window.pending=false;
function payload(){
 return {structuredContent:{step:window.stage,ownerDmOnly:!!window.dm,...(!["prepare","token"].includes(stage)?{username:"ExampleDuckBot",displayName:"Example"}:{}),
   telegram:{webhook:{pending_update_count:2}},previous:"foreign.example.test",relayHost:"relay.example.test",
   can_join_groups:true,can_read_all_group_messages:false,privateTest:"waiting",setup_url:"https://relay.example.test/setup",siteApproval:['verify','connect','keep','replace'].includes(window.stage)},_meta:{revision:"rev",...(stage==="replace"?{freshRevision:"fresh"}:{}),
   ...(stage==="token"?{settingsUrl:"https://chatgpt.com/example/settings",checkDeployment:pending}:{})}};
}
window.show=()=>frame.contentWindow.postMessage({jsonrpc:"2.0",method:"ui/notifications/tool-result",params:payload()},"*");
addEventListener('message',e=>{
 if(e.source!==frame.contentWindow)return;
 const {id,method,params}=e.data;
 calls.push([method,params?.arguments?.action||params?.name||params?.content?.[0]?.text||params?.url]);
 if(method==='ui/notifications/initialized'){show();return}
 if(id===undefined)return;
 let result=method==='ui/initialize'?{protocolVersion:params.protocolVersion,hostInfo:{name:'Test',version:'1'},hostCapabilities:{serverTools:{},message:{text:{}}},hostContext:{theme:'light',locale:'en'}}:method==='tools/call'?payload():{};
 setTimeout(()=>e.source.postMessage({jsonrpc:'2.0',id,result},'*'),delay)
});
</script>"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'))
 page=b.new_page(viewport={"width":width,"height":844},is_mobile=width<768)
 page.set_default_timeout(20000)
 page.on("pageerror",lambda e:print(str(e)[:150]))
 page.route('**/*',lambda route:route.fulfill(content_type='text/html',body=host if route.request.url.startswith('https://host.test') else widget))
 page.goto('https://host.test/')
 f=page.frames[1]
 def capture(stage):
  assert f.evaluate("document.body.scrollWidth<=innerWidth"),stage
  if os.environ.get('ONBOARDING_EVIDENCE'):
   out=Path(os.environ['ONBOARDING_EVIDENCE'])
   out.mkdir(parents=True,exist_ok=True)
   f.locator("main").screenshot(path=str(out/f"widget-{width}-{stage}.png"),animations="disabled")

 try:
  button=f.get_by_role('button',name='Clear data and reconnect')
  button.wait_for()
  assert button.is_disabled()
  f.get_by_role('checkbox').check()
  assert button.is_enabled()
  page.evaluate("stage='verify'")
  button.click()
  f.get_by_role('button',name='Verify bot').wait_for()
  f.get_by_role('button',name='Open Relay').click()
  page.wait_for_function('calls.some(a=>a[0]==="ui/open-link"&&a[1]==="https://relay.example.test/setup")')
  assert not any(a==['tools/call','verify'] for a in page.evaluate('calls'))
  assert ['tools/call','reset_same_bot'] in page.evaluate('calls')
  for st in ['prepare','token','choose','access','replace','pair','work','subscribed','recover','work']:
   page.evaluate('(st)=>{stage=st;show()}',st)
   f.wait_for_function("stage=>document.querySelector('h2')?.textContent===stage", arg={
    'prepare':'Allow Telegram connection','token':'Add your bot token',
    'choose':'Review the selected bot','access':'Allow Telegram delivery',
    'replace':'Switch message delivery?','pair':'Confirm your Telegram ID','work':'Telegram connected · Work pending',
    'subscribed':'Subscription created · awaiting test','recover':'Clear data for this same bot?'}[st])
   capture(st)
   if st=='replace':
    assert "foreign.example.test" in f.locator('main').inner_text()
    assert "Pending updates · 2" in f.locator('main').inner_text()
   if st=='token':
    page.evaluate("pending=true;show()")
    f.get_by_role("button",name="Check deployment").wait_for()
    assert not f.get_by_role("button",name="Open BotFather").count()
    capture("saved")
    page.evaluate("pending=false;show()")
    f.get_by_role("button",name="Open BotFather").wait_for()
    # Foreground precedes the settings open-link acknowledgement. Refresh once.
    before=page.evaluate("calls.filter(c=>c[0]==='tools/call').length")
    page.evaluate("delay=450")
    f.get_by_role('button',name='Open Site settings').click()
    f.locator('main[aria-busy=true]').wait_for()
    f.evaluate("window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'))")
    capture("busy")
    page.wait_for_function("n=>calls.filter(c=>c[0]==='tools/call').length===n+1",arg=before)
    page.evaluate("delay=0;stage='verify';show()")
    f.get_by_role("button",name="Verify bot").wait_for()
    f.locator('main[aria-busy=false]').wait_for()
    assert f.get_by_role("button",name="Verify bot").is_visible()
   if st=='replace':
    checkbox=f.get_by_role("checkbox")
    assert not checkbox.is_checked()
    checkbox.check()
    discard=f.get_by_role('button',name="Discard pending updates and switch")
    discard.wait_for()
    capture("optional-discard")
    page.evaluate("show()")
    f.get_by_role("button",name="Replace webhook").wait_for()
    assert not checkbox.is_checked()
    assert not any(c[1]=="replace_fresh" for c in page.evaluate("calls"))

   if st=='subscribed':
    f.locator('summary').filter(has_text='Edit task').click()
    f.get_by_role('button',name='Prepare Work handoff').click()
    page.wait_for_function('calls.some(a=>a[0]==="ui/message"&&a[1].includes("Do not change or delete anything"))')
    assert len([a for a in page.evaluate('calls') if a[0]=='tools/call' and a[1]=='reset_same_bot'])==1
   if st=='recover':assert button.is_disabled()
  f.get_by_role('button',name='Connect Work').click()
  page.wait_for_function('calls.some(a=>a[0]==="ui/message"&&a[1].includes("Default Work prompt")&&a[1].includes("one Operator")&&a[1].includes("off for monitoring"))')
  page.evaluate("window.dm=true;show()")
  f.get_by_text('Paired owner DM only.',exact=False).wait_for()
  assert not f.get_by_role('button',name='Connect Work').count()
  f.get_by_role('button',name='Customize').click()
  page.wait_for_function('calls.some(a=>a[0]==="ui/message"&&a[1].includes("Exclude every group"))')
  f.get_by_role('button',name='Connect Work').click()
  page.wait_for_function('calls.some(a=>a[0]==="ui/message"&&a[1].includes("native approval for this original Work"))')
  page.evaluate("stage='replace';show()")
  f.get_by_role('button',name='Replace webhook').wait_for()
  f.get_by_role('checkbox').check()
  page.evaluate("delay=350;stage='pair'")
  confirm=f.get_by_role('button',name='Discard pending updates and switch')
  confirm.click()
  assert confirm.is_disabled()
  f.get_by_role('heading',name='Confirm your Telegram ID').wait_for()
  assert page.evaluate("calls.filter(c=>c[1]==='replace_fresh').length")==1
  print(width,'PASS synthetic widget handshake, stage display, destructive button, return to Verify, Work handoff')
 finally:
  b.close()
