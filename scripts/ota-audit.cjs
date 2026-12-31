const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
   for(const [lang,desktop,safe=false] of [['zh',true,true],['zh',true],['en',true],['zh',false]]){
     const page=await browser.newPage({viewport:{width:1100,height:700}})
     page.setDefaultTimeout(4500)
     const errors=[]
     page.on('pageerror',e=>errors.push(e.message))
     await page.addInitScript(({lang,desktop,safe})=>{
       localStorage.setItem('watchdesk.guide.1','seen')
       localStorage.setItem('watchdesk.lang',lang)
       window.messages=[]
       if(desktop){
         window.watchDeskNativeNotifications=true;window.watchDeskOtaSafe=safe
         const bridge=new EventTarget()
         bridge.postMessage=s=>{
           messages.push(s)
           if(s==='watchdesk-ota:download-on')bridge.dispatchEvent(new MessageEvent('message',{data:'ota:download-on'}))
           if(s==='watchdesk-ota:off')bridge.dispatchEvent(new MessageEvent('message',{data:'ota:off'}))
         }
         window.chrome.webview=bridge
       }
     },{lang,desktop,safe})
     await page.route('**/api/**',r=>r.fulfill({json:[]}))
     await require('./acknowledge.cjs')(page)
     await page.goto('http://127.0.0.1:'+server.address().port+'/?market=us')
     assert.equal(await page.locator('#otaCheck').count(),Number(desktop))
     assert.equal(await page.locator('#otaCenter').count(),Number(desktop))
     if(desktop){
       const post=data=>page.evaluate(data=>chrome.webview.dispatchEvent(new MessageEvent('message',{data})),data)
       await page.click('#preferencesOpen')
       assert.equal(await page.locator('#aboutDesk #otaCheck').count(),0)
       assert.equal(await page.locator('#otaCheck').innerText(),lang==='en'?'Check for updates':'检查更新')
       assert.equal(await page.innerText('#otaNav'),lang==='zh'?'更新设置':'Update settings')
       await page.click('#otaNav')
       assert.ok(await page.isVisible('#otaCheck'))
       await post('ota:available:1.7.0.1')
       assert.match(await page.innerText('#otaBadge'),/1\.7\.0\.1/)
       await post('ota:available:1.7.0')
       assert.match(await page.innerText('#otaBadge'),/1\.7\.0/)
       assert.equal(await page.locator('#aboutDesk.otaAvailable').count(),0)
       const offer=(id,install=false)=>post('ota:offer:'+JSON.stringify({id,version:'1.7.0',mode:'Lite',size:'1.4MB',notes:'新增自选；优化行情；修复布局 <b>ok</b> / New list; Faster quotes; Layout <b>ok</b>',install}))
       await offer('test')
       if(safe)assert.equal(await page.locator('#otaNotice').count(),0)
       else{
         assert.equal(await page.locator('#otaNotice li').count(),3)
         assert.equal(await page.innerText('#otaNotice small'),'1.4MB')
         assert.equal(await page.locator('#otaNotice b').count(),0)
         await page.click('#otaNotice div button:last-child')
         assert.ok(await page.evaluate(()=>messages.includes('watchdesk-ota:reply:test:later')))
         assert.match(await page.innerText('#otaBadge'),/1\.7\.0/)
         await offer('download')
         await page.click('#otaNotice .on')
         assert.ok(await page.evaluate(()=>messages.includes('watchdesk-ota:reply:download:accept')))
         await offer('restart',true)
         await post('ota:dismiss:download')
         assert.equal(await page.innerText('#otaNotice .on'),lang==='zh'?'安装并重启':'Install and restart')
         await page.click('#otaNotice .on')
         assert.ok(await page.evaluate(()=>messages.includes('watchdesk-ota:reply:restart:accept')))
         await offer('old')
         await post('ota:dismiss:old')
         assert.equal(await page.locator('#otaNotice').count(),0)
       }
       await post('ota:available:')
       await page.click('#otaDownload')
       assert.equal(await page.getAttribute('#otaDownload','aria-pressed'),'true')
       await page.click('#otaAuto')
       assert.equal(await page.getAttribute('#otaAuto','aria-pressed'),'false')
       await page.click('#otaCheck')
       await page.click('#otaCenter')
       if(safe){
         assert.ok(await page.evaluate(()=>messages.includes('watchdesk-ota:center')&&!messages.includes('watchdesk-ota:embedded')))
       }else{
         await post('ota:state:'+JSON.stringify({current:'1.6.27.2',checking:true,percent:42,rate:'1 MiB/s · ~12 s',status:'42%',notes:'<b>Notes</b>'}))
         assert.equal(await page.locator('#otaMeter').getAttribute('value'),'42')
         assert.equal(await page.locator('#otaNotes b').count(),0)
         assert.ok(await page.isDisabled('#otaCheck'))
         assert.equal(await page.innerText('#otaVersion'),'v1.6.27.2')
         assert.match(await page.locator('.brandVer').first().textContent(),/\d+\.\d+\.\d+$/)
         assert.doesNotMatch(await page.locator('.brandVer').first().textContent(),/\d+\.\d+\.\d+\.\d+/)
         await post('ota:state:'+JSON.stringify({current:'1.6.27',checking:false,percent:0,status:lang==='zh'?'当前已是最新版本。':'Up to date.'}))
         const entry={date:'2026-12-30 10:41',from:'1.6.26',to:'1.6.27',size:'1.5 MiB',older:true}
         await post('ota:catalog:'+JSON.stringify({token:'test',backups:[{...entry,protect:true},entry],history:[{...entry,action:lang==='zh'?'升级成功':'Installed'}],files:['2026-12-30 · 78 KiB','2026-12-25 · 60 KiB'],snapshots:'138 KiB',programs:'3 MiB'}))
         if(process.env.WD_CAPTURE&&lang==='zh'){
           const html=await page.evaluate(()=>document.getElementById('preferences').outerHTML)
           const css=require('fs').readFileSync('src/style.css','utf8')
           require('fs').writeFileSync(process.env.WD_CAPTURE,'<!doctype html><meta charset=utf-8><style>'+css+'</style><body data-theme="night">'+html)
         }
         for(const [view,op] of [['backups','rollback'],['files','restore']]){
           await page.click('[data-view="'+view+'"]')
           const first=page.locator('#otaRows article').first()
           assert.equal(await first.locator('button').count(),1)
           await first.locator('button').click()
           assert.ok(await page.evaluate(op=>messages.includes('watchdesk-ota:action:'+op+':test:0'),op))
         }
         for(const theme of ['light','night','carbon']){
           await page.evaluate(t=>document.body.dataset.theme=t,theme)
           for(const width of [320,390,720,721,1100,1440]){
             await page.setViewportSize({width,height:620})
             await post('ota:open')
             await offer('card')
             const box=await page.locator('#otaNotice').boundingBox()
             assert.ok(box&&box.x>=0&&box.y>=0&&Math.abs(width-box.x-box.width-18)<2&&Math.abs(620-box.y-box.height-18)<2,JSON.stringify(box))
             await page.click('#otaNotice>button')
             for(const view of ['history','backups','files']){
               await page.click('[data-view="'+view+'"]')
               assert.ok(await page.evaluate(()=>[preferences,prefContent,otaPage,otaViews,otaRows].every(el=>el.clientWidth>0&&el.scrollWidth<=el.clientWidth+1)),[lang,width,theme,view].join(' '))
             }
           }
         }
         await page.fill('#prefSearch','OTA')
         assert.ok(await page.isVisible('#otaCheck'))
         assert.ok(await page.evaluate(()=>messages.includes('watchdesk-ota:catalog')&&messages.includes('watchdesk-ota:check')&&!messages.includes('watchdesk-ota:center')))
         await page.evaluate(()=>preferences.close())
         await offer('bench')
         await page.click('#preferencesOpen')
         await page.click('#otaNotice>button')
         assert.ok(await page.evaluate(()=>messages.includes('watchdesk-ota:reply:bench:later')))
       }
     }
     assert.deepEqual(errors,[])
     await page.close()
     console.log(lang,desktop?'native bridge fixture':'browser','passed')
   }
 }finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
