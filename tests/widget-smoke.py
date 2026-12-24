# Offline after npm run build. Requires Playwright Python and local Chromium.
from playwright.sync_api import sync_playwright
import os
import subprocess
import sys

width = int(sys.argv[1]) if len(sys.argv)>1 else 390
widget = subprocess.check_output(['node','--input-type=module','-e',
 "import html from './plugins/dots-in-telegram/relay/dist/server/widget.js'; process.stdout.write(html)"], encoding='utf-8')
host="""<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}iframe{width:100%;border:0;height:950px}</style>
<iframe src="https://widget.test/widget"></iframe><script>
const frame=document.querySelector("iframe");
window.calls=[];
window.stage='recover';
function payload(){
 return {structuredContent:{step:window.stage,username:"ExampleDuckBot",displayName:"Example",setup_url:"https://relay.example.test/setup",siteApproval:['verify','connect','keep','replace'].includes(window.stage)},_meta:{revision:"rev"}};
}
window.show=()=>frame.contentWindow.postMessage({jsonrpc:"2.0",method:"ui/notifications/tool-result",params:payload()},"*");
addEventListener('message',e=>{
 if(e.source!==frame.contentWindow)return;
 const {id,method,params}=e.data;
 calls.push([method,params?.arguments?.action||params?.name||params?.content?.[0]?.text||params?.url]);
 if(method==='ui/notifications/initialized'){show();return}
 if(id===undefined)return;
 let result=method==='ui/initialize'?{protocolVersion:params.protocolVersion,hostInfo:{name:'Test',version:'1'},hostCapabilities:{serverTools:{},message:{text:{}}},hostContext:{theme:'light',locale:'en'}}:method==='tools/call'?payload():{};
 e.source.postMessage({jsonrpc:'2.0',id,result},'*')
});
</script>"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'))
 page=b.new_page(viewport={"width":width,"height":844},is_mobile=width<768)
 page.set_default_timeout(3000)
 page.on("pageerror",lambda e:print(str(e)[:150]))
 page.route('**/*',lambda route:route.fulfill(content_type='text/html',body=host if route.request.url.startswith('https://host.test') else widget))
 page.goto('https://host.test/')
 f=page.frames[1]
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
   page.wait_for_timeout(65)
   assert f.evaluate('document.body.scrollWidth<=innerWidth'),st
   if st=='subscribed':
    f.get_by_role('button',name='Prepare Work handoff').click()
    page.wait_for_function('calls.some(a=>a[0]==="ui/message"&&a[1].includes("Do not change or delete anything"))')
    assert len([a for a in page.evaluate('calls') if a[0]=='tools/call' and a[1]=='reset_same_bot'])==1
   if st=='recover':assert button.is_disabled()
  f.get_by_role('button',name='Connect Work').click()
  page.wait_for_function('calls.some(a=>a[0]==="ui/message"&&a[1].includes("Default Work prompt")&&a[1].includes("one Operator")&&a[1].includes("off for monitoring"))')
  print(width,'PASS synthetic widget handshake, stage display, destructive button, return to Verify, Work handoff')
 finally:
  b.close()
