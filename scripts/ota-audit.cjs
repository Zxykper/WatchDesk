const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
   for(const [lang,desktop] of [['zh',true],['en',true],['zh',false]]){
     const page=await browser.newPage({viewport:{width:1100,height:700}})
     const errors=[]
     page.on('pageerror',e=>errors.push(e.message))
     await page.addInitScript(({lang,desktop})=>{
       localStorage.setItem('watchdesk.guide.1','seen')
       localStorage.setItem('watchdesk.lang',lang)
       window.messages=[]
       if(desktop){
         window.watchDeskNativeNotifications=true
         const bridge=new EventTarget()
         bridge.postMessage=s=>{
           messages.push(s)
           if(s==='watchdesk-ota:download-on')bridge.dispatchEvent(new MessageEvent('message',{data:'ota:download-on'}))
           if(s==='watchdesk-ota:off')bridge.dispatchEvent(new MessageEvent('message',{data:'ota:off'}))
         }
         window.chrome.webview=bridge
       }
     },{lang,desktop})
     await page.route('**/api/**',r=>r.fulfill({json:[]}))
     await require('./acknowledge.cjs')(page)
     await page.goto('http://127.0.0.1:'+server.address().port+'/?market=us')
     assert.equal(await page.locator('#otaCheck').count(),Number(desktop))
     assert.equal(await page.locator('#otaCenter').count(),Number(desktop))
     if(desktop){
       await page.evaluate(()=>document.getElementById('preferencesOpen').click())
       await page.fill('#prefSearch','OTA')
       await page.evaluate(()=>chrome.webview.dispatchEvent(new MessageEvent('message',{data:'ota:available:1.6.0'})))
       assert.equal(await page.locator('.otaAvailable').count(),3)
       assert.match(await page.innerText('#otaCenter'),/1\.6\.0/)
       await page.evaluate(()=>chrome.webview.dispatchEvent(new MessageEvent('message',{data:'ota:available:'})))
       assert.equal(await page.locator('.otaAvailable').count(),0)
       assert.equal(await page.getAttribute('#otaDownload','aria-pressed'),'false')
       await page.click('#otaDownload',{timeout:4000})
       assert.equal(await page.getAttribute('#otaDownload','aria-pressed'),'true')
       await page.click('#otaCenter')
       assert.match(await page.innerText('#otaCenter'),lang==='zh'?/更新管理中心/:/Update center/)
       await page.click('#otaAuto',{timeout:4000})
       assert.equal(await page.getAttribute('#otaAuto','aria-pressed'),'false')
       await page.click('#otaCheck')
       assert.match(await page.innerText('#otaCheck'),lang==='zh'?/检查 Windows 更新/:/Check for Windows updates/)
       assert.deepEqual(await page.evaluate(()=>messages.filter(s=>s.startsWith('watchdesk-ota:'))),
         ['watchdesk-ota:ready','watchdesk-ota:download-on','watchdesk-ota:center','watchdesk-ota:off','watchdesk-ota:check'])
     }
     assert.deepEqual(errors,[])
     await page.close()
     console.log(lang,desktop?'native bridge fixture':'browser','passed')
   }
 }finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
