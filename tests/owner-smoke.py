"""Synthetic Site and MCP, no browser requests leave the intercepted test origin."""
import json
import os
import subprocess
from playwright.sync_api import sync_playwright

driver = r"""
import {worker,env,auth,call,incoming,direct,reset,save,state,work,now,target,options,send,events} from './tests/fixture.mjs';
import {createInterface} from 'node:readline';
reset();
const token=env.TELEGRAM_BOT_TOKEN, original=globalThis.fetch;
delete env.TELEGRAM_BOT_TOKEN;
let url='',allowed_updates;
globalThis.fetch=async (u,r)=>{
  if (u===target||u===env.SITE_ORIGIN+'/setup-probe')return worker.fetch(new Request(u,r),env);
  if (u.endsWith('/getWebhookInfo'))return Response.json({ok:true,result:{url,allowed_updates}});
  if (u.endsWith('/setWebhook'))({url,allowed_updates}=JSON.parse(r.body));
  return original(u,r);
};
for await (const line of createInterface({input:process.stdin})){
  const a=JSON.parse(line);
  if(a.cmd==='preflight')await call('bridge_status',{});
  if(a.cmd==='live')env.TELEGRAM_BOT_TOKEN=token;
  if(a.cmd==='pair')await incoming(71,{...direct,text:a.text});
  // Simulate native approval at the platform boundary. The RPC race runs in setup.test.
  if(a.cmd==='approved')await save(env,await state(env),{work:{...work,started:now-100}});
  if(a.cmd==='test'){
    await incoming(72,{...direct,text:'Reply OK'});
    await send(options(events.at(-1).eventId));
    await incoming(73);
  }
  if(a.cmd){console.log('{}');continue}
  const response=await worker.fetch(new Request(a.url,{method:a.method,body:a.body??undefined,
    headers:{...auth,'accept-language':a.lang,origin:env.SITE_ORIGIN,'content-type':'application/x-www-form-urlencoded'}}),env);
  console.log(JSON.stringify({status:response.status,headers:Object.fromEntries(response.headers),
    body:a.url.endsWith('.png')?'':await response.text()}));
}
"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium"))
    for width, lang in [(320,"uk"), (390,"en"), (1280,"uk")]:
        proc = subprocess.Popen(["node","--input-type=module","-e",driver],
                                stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
        def relay(**data):
            proc.stdin.write(json.dumps(data)+"\n")
            proc.stdin.flush()
            return json.loads(proc.stdout.readline())
        page = browser.new_page(viewport={"width":width,"height":844},is_mobile=width<768)
        page.set_default_timeout(5500)
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        origin="https://relay.example.test"
        def handle(route):
            req=route.request
            assert req.url.startswith(origin+"/")
            route.fulfill(**relay(url=req.url,method=req.method,body=req.post_data,lang=lang))
        page.route("**/*",handle)
        def check(selector):
            page.locator(selector).first.wait_for()
            assert page.locator("html").get_attribute("lang")==lang
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),(width,selector)
            assert not page.locator('input:not([type="hidden"])').count()
            assert not errors, errors
        def click(action):
            el='button[value="'+action+'"]'
            check(el)
            page.locator(el).first.click()
        try:
            page.goto(origin+"/setup")
            check("code.command")
            relay(cmd="preflight")
            page.locator(".primary").click()
            check("#key")
            with page.expect_navigation():
                page.evaluate("window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'))")
            check("p[role=status]")
            assert "Publish" in page.locator("main").inner_text()
            relay(cmd="live")
            page.locator(".primary").click()
            click("verify")
            click("connect")
            click("check")
            check("#command")
            relay(cmd="pair",text=page.locator("#command").inner_text())
            click("delivery")
            click("confirm")
            check("#handoff")
            relay(cmd="approved")
            page.locator("#work a").click()
            check("#inbox")
            check("#work .primary")
            assert "Reply OK" in page.locator("#work").inner_text()
            relay(cmd="test")
            page.locator("#work .primary").click()
            check("#work")
            assert ("прийняв" if lang=="uk" else "accepted") in page.locator("#work").inner_text()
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
            print(width,lang,"PASS signed-in Site without widget, focus return, private test")
        finally:
            page.close()
            proc.stdin.close()
            proc.wait(timeout=5)
    browser.close()
