"""Synthetic Site and MCP, no browser requests leave the intercepted test origin."""
import base64
import json
import time
from pathlib import Path
import os
import subprocess
from playwright.sync_api import sync_playwright

driver = r"""
import {worker,env,auth,call,incoming,direct,reset,rpc,state,work,target,options,send,events,assert,messages} from './tests/fixture.mjs';
import {groupUpdates} from './plugins/dots-connect/relay/dist/server/schema.js';
import {createInterface} from 'node:readline';
reset();
// General non-pilot regression for the signed Site POST and redirect.
const token=env.TELEGRAM_BOT_TOKEN, original=globalThis.fetch;
delete env.TELEGRAM_BOT_TOKEN;
let url='',allowed_updates, writes=0, reachable=true, bad=false, revision;
const callback=work.url+'/setup';
const check=async expected=>{
  const s=await call('bridge_status',{});
  assert.equal(s.deliveryVerified,false);
  assert.equal(s.privateTest,expected);
  assert.equal(s.workStatus.run,'unknown');
};
globalThis.fetch=async (u,r)=>{
  if (u===callback){
    const data=JSON.parse(r.body);
    if(data.challenge)return Response.json({challenge:data.challenge});
    assert.equal(data.data.channel,'inbox');
    assert.equal(data.eventId,data.data.event_id);
    events.push(data);
    return new Response(null,{status:204});
  }
  if(!reachable && u===env.SITE_ORIGIN+'/setup-probe')return new Response(null,{status:403});
  if(bad && u.endsWith('/getMe'))throw Error('unavailable');
  if (u===target||u===env.SITE_ORIGIN+'/setup-probe')return worker.fetch(new Request(u,r),env);
  if (u.endsWith('/getWebhookInfo'))return Response.json({ok:true,result:{url,allowed_updates,pending_update_count:2}});
  if (u.endsWith('/setWebhook')){
    const body=JSON.parse(r.body);
    assert.equal(body.drop_pending_updates,false);
    ({url,allowed_updates}=body);
    writes++;
  }
  return original(u,r);
};
for await (const line of createInterface({input:process.stdin})){
  const a=JSON.parse(line);
  if(a.cmd==='preflight')await call('bridge_status',{});
  if(a.cmd==='live')env.TELEGRAM_BOT_TOKEN=token;
  if(a.cmd==='pair')await incoming(71,{...direct,text:a.text});
  if(a.cmd==='denied')reachable=false;
  if(a.cmd==='granted')reachable=true;
  if(a.cmd==='fail')bad=true;
  if(a.cmd==='recover')bad=false;
  if(a.cmd==='foreign')url='https://foreign.example.test/hidden';
  if(a.cmd==='ours'){url=target;allowed_updates=groupUpdates;}
  if(a.cmd==='unchanged'){
    assert.equal(writes,0);
    assert(!(await state(env)).work);
  }
  if(a.cmd==='approved'){
    assert.equal(writes,a.writes);
    assert(!(await state(env)).work);
    const subscription=await rpc('events/subscribe',{name:'telegram.message.received',
      arguments:{channel:'inbox'},delivery:{mode:'webhook',url:callback,secret:work.secret}});
    assert(subscription.id);
    assert.equal((await state(env)).work.id,subscription.id);
    await check('waiting');
  }
  if(a.cmd==='test'){
    await incoming(72,{...direct,text:'Reply OK'});
    await incoming(72,{...direct,text:'Reply OK'});
    assert.equal(events.length,1);
    await check('received');
  }
  if(a.cmd==='open'){
    ({revision}=await call('openMessage',{event_id:events[0].eventId}));
    assert.equal(revision,1);
    assert.equal(messages.length,0);
    await check('opened');
  }
  if(a.cmd==='send'){
    const args={...options(events[0].eventId),text:'OK',reply_parameters:{message_id:123},revision};
    assert((await send(args)).sent);
    await send(args);
    assert.equal(messages.length,1);
    await check('reply_accepted');
    await incoming(73,direct);
  }
  if(a.cmd){console.log('{}');continue}
  const response=await worker.fetch(new Request(a.url,{method:a.method,body:a.body??undefined,
    headers:{...auth,cookie:a.cookie,'accept-language':a.lang,origin:env.SITE_ORIGIN,'content-type':'application/x-www-form-urlencoded'}}),env);
  console.log(JSON.stringify({status:response.status,headers:Object.fromEntries(response.headers),
    body:a.url.endsWith('.png')?Buffer.from(await response.arrayBuffer()).toString('base64'):await response.text()}));
}
"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium"))
    output = os.environ.get('ONBOARDING_EVIDENCE')
    if output:
        Path(output).mkdir(parents=True, exist_ok=True)
    for width, lang, case in [(320,"uk","new"), (390,"en","foreign"), (1280,"uk","existing"),
                              (390,"en","resume"), (390,"en","keep")]:
        name = f"{case}-{width}-{lang}"
        records = []
        presses = 0
        def start():
            global moment
            moment = time.perf_counter()
        def record(label,selector,action):
            check(selector)
            delay=round((time.perf_counter()-moment)*1000)
            row=dict(label=label,action=action,clicks=presses,ms=delay)
            if output:
                row["frame"]=f"{name}-{len(records)+1:02}-{label}.png"
                page.screenshot(path=str(Path(output)/row['frame']),full_page=True,animations="disabled",
                                mask=[page.locator('#command,.sender')])
            records.append(row)
        def tap(selector):
            global presses
            start()
            page.locator(selector).first.click()
            presses+=1
        def back():
            page.bring_to_front()
            page.wait_for_function("!document.hidden && document.readyState === 'complete'")
            start()
            with page.expect_navigation(wait_until="domcontentloaded",timeout=20000):
                page.evaluate("window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'))")

        proc = subprocess.Popen(["node","--input-type=module","-e",driver],
                                stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
        def relay(**data):
            proc.stdin.write(json.dumps(data)+"\n")
            proc.stdin.flush()
            return json.loads(proc.stdout.readline())
        page = browser.new_page(viewport={"width":width,"height":844},is_mobile=width<768)
        page.set_default_timeout(20000)
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        origin="https://relay.example.test"
        redirects=[]
        # Intercept every hop. Playwright route() can bypass redirected GETs.
        def intercept(tab):
            session=tab.context.new_cdp_session(tab)
            def handle(event):
                req=event["request"]
                url,method=req["url"],req["method"]
                assert url.startswith(origin+"/")
                cookie=next((v for k,v in req["headers"].items() if k.lower()=="cookie"),"")
                response=relay(cookie=cookie,url=url,method=method,body=req.get("postData"),lang=lang)
                body=response["body"]
                raw=base64.b64decode(body) if url.endswith(".png") else body.encode()
                if response['status']==303:
                    assert method=='POST' and response['headers']['location']==origin+'/setup'
                    assert not redirects or redirects[-1]=='GET'
                    redirects.append(method)
                elif redirects and redirects[-1]=='POST' and url==origin+'/setup':
                    assert method=='GET'
                    redirects.append(method)
                session.send("Fetch.fulfillRequest",{
                    "requestId":event["requestId"],"responseCode":response["status"],
                    "responseHeaders":[{"name":k,"value":v} for k,v in response["headers"].items()],
                    "body":base64.b64encode(raw).decode()})
            session.on("Fetch.requestPaused",handle)
            session.send("Fetch.enable",{"patterns":[{"urlPattern":"*"}]})
        intercept(page)
        def check(selector):
            page.locator(selector).first.wait_for()
            assert page.locator("html").get_attribute("lang")==lang
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),(width,selector)
            assert not page.locator('input:not([type="hidden"])').count()
            assert page.evaluate("Array.from(document.images).every(el=>!el.complete || el.naturalWidth>0)")
            assert not errors, errors
        def click(action):
            el='button[value="'+action+'"]'
            check(el)
            tap(el)
        try:
            start()
            page.goto(origin+"/setup")
            record("private","code.command","open before authenticated MCP")
            if case=="new":
                relay(cmd="denied")
                relay(cmd="preflight")
                back()
                record("denied","code.command","mock access denied")
                assert not page.locator("#key").count()
                relay(cmd="unchanged")
                relay(cmd="granted")
            if case in ("existing","keep"):
                relay(cmd="live")
            if case=="foreign":
                relay(cmd="foreign")
            if case=="keep":
                relay(cmd="ours")
            relay(cmd="preflight")
            back()
            if case not in ("existing","keep"):
                record("secret","#key","mock MCP ready, return")
                if case=="resume":
                    start()
                    page.goto(origin+"/setup")
                    record("resumed","#key","resume with same Site")
                    back()
                    record("pending","p[role=status]","mock saved but runtime pending")
                    assert "Publish" in page.locator("main").inner_text()
                    assert not page.locator("#key").count()
                    page.goto(origin+'/setup')
                    record("pending-direct","p[role=status]","direct resume during deployment")
                    assert not page.locator("#key").count()
                    relay(cmd="fail")
                relay(cmd="live")
                back()
                if case=="resume":
                    record("failed","p[role=alert]","mock getMe unavailable")
                    relay(cmd="recover")
                    tap(".primary")
            record("identity","button[value=verify]","mock active Secret, verify screen")
            assert not page.locator("#key").count()
            assert 'ExampleDuckBot' in page.locator("main").inner_text()
            click("verify")
            action={"foreign":"replace","keep":"keep"}.get(case,"connect")
            record(action,"button[value="+action+"]","Verify bot")
            assert redirects==['POST','GET'],redirects
            if case=="foreign":
                assert "foreign.example.test" in page.locator("main").inner_text()
                assert "/hidden" not in page.content()
                stale=browser.new_page(viewport={"width":width,"height":844})
                stale.set_default_timeout(20000)
                intercept(stale)
                stale.goto(origin+"/setup")
                click("cancel")
                record("cancel","a.primary","Cancel")
                relay(cmd="unchanged")
                stale.locator("button[value=replace]").click()  # separate stale tab, excluded from primary count
                stale.locator("p[role=alert]").wait_for()
                relay(cmd="unchanged")
                if output:
                    stale.screenshot(path=str(Path(output)/(name+"-stale.png")),full_page=True)
                stale.close()
                tap(".primary")
                record("retry","button[value=verify]","Resume setup")
                click("verify")
                record("replace-reviewed","button[value=replace]","Verify bot again after cancel")
            click(action)
            record("pair","#command",action+" webhook")
            tap("#copy")
            relay(cmd="pair",text=page.locator("#command").inner_text())
            back()
            record("sender","button[value=confirm]","Copy command, mock private delivery and return")
            assert not page.locator("#command").count()
            click("confirm")
            record("work","#work summary","Confirm my ID")
            assert page.locator("#handoff").is_hidden()

            relay(cmd="approved",writes=0 if case=="keep" else 1)
            back()
            record("waiting","#work .primary","mock platform invokes events/subscribe")
            assert "Reply OK" in page.locator("#work").inner_text()
            states=set()
            for event in ("test","open","send"):
                relay(cmd=event)
                back()
                record(event,"#work h2", "mock "+event+" and return")
                states.add(page.locator("#work h2").inner_text())
            assert len(states)==3
            assert presses=={"foreign":7,"resume":5}.get(case,4)
            assert ("прийняв" if lang=="uk" else "accepted") in page.locator("#work").inner_text()
            assert "Edit task" in page.locator("#work").inner_text()
            if output:
                (Path(output)/(name+".json")).write_text(json.dumps(records,indent=2))
            print(name,"steps",len(records),"Relay clicks",presses,"PASS")
            page.locator('#inbox summary').last.click()
            click('mark')
            check('#inbox')
            page.locator('#inbox summary').first.click()
            check('#inbox details[open]')
            page.locator('#inbox summary').last.click()
            click('review_clear')
            check('button[value="clear"]')
            click('clear')
            check('#inbox')
            assert not page.locator('button[value="mark"],button[value="review_clear"]').count()
            print(width,lang,"PASS inbox mark & clear")
            print(width,lang,"PASS general non-pilot Site without widget, focus return, private test")
        finally:
            page.close()
            proc.stdin.close()
            proc.wait(timeout=5)
    browser.close()
