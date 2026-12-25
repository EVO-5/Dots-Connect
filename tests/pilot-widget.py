"""Run real packaged approval UI against local WF-1 MCP. Host and Telegram are synthetic."""
import json
import os
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright

driver = r"""
import {pilot,env,auth,rpc,reset,target,assert} from './tests/fixture.mjs';
import {groupUpdates} from './plugins/dots-connect/relay/dist/server/schema.js';
import {createInterface} from 'node:readline';
env.TELEGRAM_INBOX_GROUPS='none';
const mock=globalThis.fetch;
let url,writes;
globalThis.fetch=async(u,r)=>{
  if(u===target)return pilot.fetch(new Request(u,r),env);
  if(u.endsWith('/getWebhookInfo'))return Response.json({ok:true,result:{url,allowed_updates:groupUpdates,pending_update_count:9}});
  if(u.endsWith('/setWebhook')){
    const body=JSON.parse(r.body);
    assert.equal(body.drop_pending_updates,false);
    url=body.url;writes++;
  }
  return mock(u,r);
};
for await(const line of createInterface({input:process.stdin})){
  const data=JSON.parse(line);
  if(data.start){
    reset();writes=0;
    url=data.start==='Replace'?'https://old.example.test':data.start==='Keep'?target:'';
    console.log('{}');continue;
  }
  if(data.status){console.log(JSON.stringify({writes,ours:url===target}));continue}
  const res=await rpc('tools/call',{name:data.name,arguments:data.arguments},auth,pilot);
  assert(!res.isError && !res._meta.siteApproval && !res._meta.freshRevision && !res.structuredContent.siteApproval);
  console.log(JSON.stringify(res));
}
"""
host = """<iframe src="https://widget.test/" style="width:100%;height:900px;border:none"></iframe>
<script>
const frame=document.querySelector('iframe');
addEventListener('message',async e=>{
 if(e.source!==frame.contentWindow)return;
 const {id,method,params}=e.data;
 const send=value=>e.source.postMessage({jsonrpc:"2.0",...value},"*");
 if(method==="ui/notifications/initialized"){
   send({method:"ui/notifications/tool-result",params:await invoke({name:"bridge_owner_card",arguments:{view:"onboarding"}})});
   return;
 }
 if(id===undefined)return;
 const result=method==="ui/initialize"?{protocolVersion:params.protocolVersion,hostInfo:{name:"Mock",version:"1"},
  hostCapabilities:{serverTools:{},message:{text:{}}},hostContext:{theme:"light",locale:"en"}}:
  method==="tools/call"?await invoke(params):{};
 send({id,result});
});
</script>"""
widget=subprocess.check_output(['node','--input-type=module','-e',
 "import html from './plugins/dots-connect/relay/dist/server/widget.js';process.stdout.write(html)"],text=True)
proc=subprocess.Popen(['node','--input-type=module','-e',driver],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
def invoke(data):
    proc.stdin.write(json.dumps(data)+'\n')
    proc.stdin.flush()
    return json.loads(proc.stdout.readline())
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'))
        for width,action in [(320,'Connect'),(390,'Replace'),(1280,'Keep')]:
            invoke(dict(start=action))
            page=browser.new_page(viewport={'width':width,'height':900})
            page.set_default_timeout(20000)
            page.expose_function('invoke',invoke)
            page.route('**/*',lambda r:r.fulfill(content_type='text/html',body=host if r.request.url=='https://host.test/' else widget))
            def button(text):
                return page.frame_locator('iframe').get_by_role('button',name=text,exact=True)
            for i in range(2 if action=='Replace' else 1):
                page.goto('https://host.test/')
                button('Verify bot').click()
                button(action+' webhook').wait_for()
                assert not button('Open Relay').count()
                assert not page.frame_locator('iframe').get_by_role('checkbox').count()
                if os.getenv('ONBOARDING_EVIDENCE'):
                    page.screenshot(path=str(Path(os.environ['ONBOARDING_EVIDENCE'])/f'wf1-{action}-{width}.png'))
                if action=='Replace' and i==0:
                    button('Cancel').click()
                    button('Refresh').wait_for()
                    assert invoke(dict(status=True))==dict(writes=0,ours=False)
                    continue
                button(action+' webhook').click()
                button('Open Relay').wait_for()
                assert invoke(dict(status=True))==dict(writes=int(action!='Keep'),ours=True)
            print(width,action,'PASS',4 if action=='Replace' else 2,'widget clicks, queue preserved')
            page.close()
        browser.close()
finally:
    proc.stdin.close()
    proc.wait(timeout=10)
