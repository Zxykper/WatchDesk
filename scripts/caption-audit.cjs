// Isolated WebView2 bridge simulation. Native geometry is checked by --smoke-test.
const {chromium}=require('playwright-core'),{server}=require('../server'),assert=require('node:assert/strict')
;(async()=>{
 server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
 const browser=await chromium.launch({channel:'msedge'})
 try{
  for(const [lang,market] of [['en','us'],['zh','cn']])for(const step of ['privacy','welcome','login','chart']){
   const page=await browser.newPage({colorScheme:lang==='zh'?'dark':'light',viewport:{width:1218,height:650}})
   page.setDefaultTimeout(3500)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.addInitScript(({step,lang})=>{
    window.deskFrame=true;window.watchDeskNativeNotifications=true;window.otaCalls=[]
    const events=new EventTarget()
    window.chrome.webview=Object.assign(events,{postMessage(m){if(m.startsWith('frame:'))window.lastFrame=m;if(m.startsWith('watchdesk-ota:'))window.otaCalls.push(m)}})
    localStorage.setItem('watchdesk.lang',lang)
    if(step!=='privacy')localStorage.setItem('watchdesk.privacy','terms:1.0|privacy:1.8|disclaimer:1.0')
    if(step==='chart')localStorage.setItem('watchdesk.entryMode.v1','guest')
   },{step,lang})
   await page.route('**/api/**',r=>r.fulfill({json:[]}))
   await page.goto('http://127.0.0.1:'+server.address().port+(['chart','login'].includes(step)?'/?market='+market:'/'))
   if(step==='chart'&&await page.isVisible('#tourSkip'))await page.click('#tourSkip')
   if(step==='privacy'){
     assert.deepEqual(await page.evaluate(()=>window.otaCalls),[])
     await page.click('#privacyUpdate')
     assert.deepEqual(await page.evaluate(()=>window.otaCalls),['watchdesk-ota:check'])
     assert.ok(await page.isDisabled('#privacyPrimary'))
     await page.locator('#privacyChoice').click()
     assert.equal(await page.getAttribute('#privacyChoice','aria-pressed'),'true')
     await page.click('#disclaimerChoice')
     await page.click('#termsChoice')
     await page.locator('#privacyText h3').first().dblclick()
     assert.equal(await page.evaluate(()=>window.lastFrame),'frame:ready')
     await page.hover('#privacyText')
     await page.mouse.wheel(0,30000)
     await page.waitForFunction(()=>!document.querySelector('#legalConsent').disabled,null,{timeout:15000})
     await page.check('#legalConsent')
     assert.ok(await page.isEnabled('#privacyPrimary'))
     await page.uncheck('#legalConsent')
     assert.ok(await page.isDisabled('#privacyPrimary'))
     assert.equal(await page.evaluate(()=>window.lastFrame),'frame:ready')
     await page.mouse.dblclick(250,18)
     assert.equal(await page.evaluate(()=>window.lastFrame),'frame:toggle')
   }
   for(const action of ['close','toggle','min']){
    await page.click('#windowKeys [data-action='+action+']')
    assert.equal(await page.evaluate(()=>window.lastFrame),'frame:'+action)
   }
   const frame=data=>page.evaluate(data=>chrome.webview.dispatchEvent(new MessageEvent('message',{data})),data)
   await frame('frame:max')
   assert.equal(await page.getAttribute('#windowKeys [data-action=toggle]','title'),lang==='zh'?'还原':'Restore')
   await frame('frame:full')
   assert.ok(!await page.isVisible('#windowKeys'))
   await frame('frame:normal')
   if(step==='chart')for(const width of [1920,1440,1371,1218,1171,1100,1031,960,851,780,721,720,1218]){
    await page.setViewportSize({width,height:680})
    await page.waitForFunction(w=>document.documentElement.classList.contains('deskNative')===(w>720),width)
    if(width<=720)continue
    const gap=await page.evaluate(()=>{
     const keys=document.querySelector('#windowKeys')
     return keys.getBoundingClientRect().left-Math.max(...Array.from(keys.parentElement.children).filter(c=>c!==keys&&!c.matches('.deskEdge')).map(c=>c.getBoundingClientRect().right))
    })
    assert.ok(gap>=0,lang+' '+width+' gap '+gap)
   }
   assert.deepEqual(errors,[])
   console.log(lang,step,'passed')
   await page.close()
  }
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
