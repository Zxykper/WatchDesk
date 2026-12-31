// Isolated Edge profiles with synthetic data and a real ephemeral loopback service.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server'),{createSyncServer}=require('../sync-server')
const {once}=require('node:events')
let now=Date.now(),otp
async function listen(s){
 s.listen(0,'127.0.0.1');await once(s,'listening')
 return 'http://127.0.0.1:'+s.address().port
}
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 let service
 try{
   const app=await listen(server)
   if(process.env.WD_TEST_PG)assert.equal(new URL(process.env.WD_TEST_PG).hostname,'127.0.0.1')
   service=createSyncServer({file:':memory:',databaseUrl:process.env.WD_TEST_PG,origins:[app],accountSecret:crypto.randomUUID(),mailer:async m=>{otp=m.code},now:()=>now})
   const endpoint=await listen(service),errors=[],traffic=[]
   service?.on('request',req=>req.on('data',b=>traffic.push(b.toString())))
   for(const market of ['cn','us']){
     const stock=market==='cn'?'600519.SH':'AAPL',other=market==='cn'?'000001.SZ':'MSFT'
     const url=app+'/?market='+market
     const start=async(width,lang)=>{
       const p=await (await browser.newContext({viewport:{width,height:740}})).newPage()
       p.setDefaultTimeout(9000)
       p.on('pageerror',e=>errors.push(e.message))
       p.on('dialog',d=>d.accept())
       await require('./acknowledge.cjs')(p)
       await p.addInitScript(lang=>window.localStorage.setItem('watchdesk.lang',lang),lang)
       await p.route(app+'/api/**',r=>r.fulfill({json:[]}))
       await p.goto(url)
       await p.click('#tourSkip')
       return p
     }
     const open=async p=>{
       await p.click('#preferencesOpen')
       const tab=p.locator('#prefNav button').nth(2)
       if(p.viewportSize().width>720)await tab.click()
       else await p.locator('#prefMobMenu .prefMobRow').getByText(await tab.textContent(),{exact:true}).first().click()
       const aligned=await p.evaluate(()=>{
         const a=document.querySelector('#prefCloud'),b=document.querySelector('#prefBackup')
         return a.offsetWidth===b.offsetWidth&&a.offsetLeft===b.offsetLeft&&getComputedStyle(a).textAlign==='left'&&getComputedStyle(a,'::after').content===getComputedStyle(b,'::after').content
       })
       assert.ok(aligned)
       await p.click('#prefCloud')
       assert.equal(await p.locator('#cloudGuest').count(),0)
       await p.waitForSelector('#cloudEmailContinue')
       await p.locator('#cloudUrl').evaluate((input,url)=>{input.value=url},endpoint)
     }
     const setup=async(p,name,seed)=>p.evaluate(({name,seed})=>{
       localStorage.setItem('watchdesk.v2',JSON.stringify([name]))
       localStorage.setItem('watchdesk.paper.v1',JSON.stringify({seed,orders:[],fills:[]}))
       localStorage.setItem('watchdesk.journal.v1','private-test')
     },{name,seed})
     const desk=await start(1366,'zh'),phone=await start(390,'en')
     for(const p of [desk,phone]){
       await p.click('#cloudOpen')
       await p.waitForSelector('#cloudPanel[open]')
       await p.click('#cloudClose')
     }
     await setup(desk,stock,456789);await setup(phone,other,10000)
     await desk.evaluate(()=>localStorage.setItem('watchdesk.paper.v1.2',JSON.stringify({seed:7777,orders:[],fills:[]})))
     const n=traffic.length
     const email=crypto.randomUUID()+'@example.test',secret='A1'+crypto.randomUUID().slice(0,6)
     const checkLayout=async(p,label)=>{
       const size=p.viewportSize()
       const original=await p.evaluate(()=>document.body.dataset.theme)
       for(const theme of ['light','night','carbon']){
         await p.evaluate(t=>document.body.dataset.theme=t,theme)
         for(const width of [320,390,720,721,1366]){
           await p.setViewportSize({width,height:650})
           assert.ok(await p.locator('#cloudPanel').evaluate(d=>[d,...d.querySelectorAll('.cloudBody,.cloudStrengthRules,.cloudEmailChip,.cloudGuestHint,button')].every(b=>!b.clientWidth||b.scrollWidth<=b.clientWidth+1)),label+' '+theme+' '+width)
         }
       }
       await p.evaluate(t=>{if(t)document.body.dataset.theme=t;else delete document.body.dataset.theme},original)
       await p.setViewportSize(size)
     }
     const assertDetailClean=async p=>{
       for(const sel of ['#cloudProviders','#cloudGoogle','#cloudDivider','#cloudGuestHint','#cloudContinue','#cloudBackup'])
         assert.equal(await p.locator(sel).isVisible(),false,sel+' should be hidden on step 2')
     }
     await open(desk)
     assert.equal(traffic.length,n)
     assert.ok(await desk.isVisible('#cloudGoogle'))
     assert.ok(await desk.isVisible('#cloudDivider'))
     assert.ok(await desk.isVisible('#cloudEmailContinue'))
     assert.ok(await desk.isVisible('#cloudGuestHint'))
     assert.ok(await desk.isVisible('#cloudContinue'))
     assert.equal(await desk.isVisible('#cloudBackup'),false)
     await checkLayout(desk,'entry-zh')
     // Failed/rate-limited lookup stays on the entry step with status feedback.
     const path=endpoint+'/api/watchdesk-sync'
     await desk.fill('#cloudEmail',email)
     await desk.route(path,r=>r.fulfill({status:429,contentType:'application/json',body:'{}'}),{times:1})
     await desk.click('#cloudEmailContinue')
     await desk.waitForSelector('#cloudEmailContinue:enabled')
     assert.ok(await desk.isVisible('#cloudEmailContinue'))
     assert.equal(await desk.isVisible('#cloudDetailFields'),false)
     assert.match(await desk.innerText('#cloudStatus'),/请求过多/)
     // Closing the panel aborts an in-flight lookup and discards any stale response.
     let releaseLookup
     await desk.route(path,async r=>{await new Promise(res=>{releaseLookup=res});await r.fulfill({status:200,contentType:'application/json',body:'{"exists":false}'})},{times:1})
     await desk.click('#cloudEmailContinue')
     await desk.waitForFunction(()=>document.getElementById('cloudEmailContinue').disabled)
     await desk.click('#cloudClose')
     releaseLookup?.()
     await desk.waitForTimeout(80)
     assert.equal(await desk.isVisible('#cloudPanel'),false)
     await desk.click('#prefCloud')
     assert.ok(await desk.isVisible('#cloudEmailContinue'))
     // New email -> registration step (Enter key submits entry).
     await desk.fill('#cloudEmail',email)
     await desk.press('#cloudEmail','Enter')
     await desk.waitForSelector('#cloudPassword')
     assert.equal(await desk.inputValue('#cloudMode'),'register')
     assert.equal(await desk.textContent('#cloudEmailDisplay'),email)
     await assertDetailClean(desk)
     // Return to change email keeps the email and clears password and code.
     await desk.fill('#cloudPassword','TempPass123')
     await desk.fill('#cloudCode','123456')
     await desk.click('#cloudEmailChange')
     await desk.waitForSelector('#cloudEmailContinue')
     assert.equal(await desk.inputValue('#cloudEmail'),email)
     assert.equal(await desk.inputValue('#cloudPassword'),'')
     assert.equal(await desk.inputValue('#cloudCode'),'')
     assert.ok(await desk.isVisible('#cloudGoogle'))
     await desk.click('#cloudEmailContinue')
     await desk.waitForSelector('#cloudPassword')
     await checkLayout(desk,'register-zh')
     await phone.click('#cloudOpen')
     assert.equal(await phone.locator('#cloudGuest').count(),0)
     assert.ok(await phone.isVisible('#cloudEmailContinue'))
     await phone.locator('#cloudUrl').evaluate((input,url)=>{input.value=url},endpoint)
     await checkLayout(phone,'entry-en')
     await phone.fill('#cloudEmail',crypto.randomUUID()+'@example.test')
     await phone.click('#cloudEmailContinue');await phone.waitForSelector('#cloudPassword')
     await assertDetailClean(phone)
     await checkLayout(phone,'register-en')
     await phone.click('#cloudClose')
     await desk.click('#cloudSend');await desk.waitForSelector('#cloudLogin:enabled')
     assert.match(await desk.innerText('#cloudDelivery'),/垃圾邮件/)
     await desk.fill('#cloudCode',otp)
     await desk.fill('#cloudPassword','abcdefgh!')
     await desk.click('#cloudLogin')
     assert.equal(await desk.getAttribute('#cloudRuleSym','data-ok'),'false')
     assert.match(await desk.innerText('#cloudStatus'),/英文字母和数字/)
     await desk.fill('#cloudPassword',secret)
     await desk.evaluate(()=>localStorage.setItem('watchdesk.manualSync.v1','off'))
     await desk.click('#cloudLogin');await desk.waitForSelector('#cloudLogout:enabled')
     assert.equal(await desk.locator('#cloudOpt').count(),0)
     assert.ok(await desk.isVisible('#cloudBackup'))
     assert.equal(await desk.inputValue('#cloudPassword'),'')
     assert.equal(await desk.getAttribute('#cloudOpen','data-account'),'sync')
     assert.equal(await desk.locator('#cloudScope,#cloudPull,#cloudPush,#cloudLater').count(),0)
     await desk.waitForFunction(()=>document.querySelector('#cloudState').textContent==='已自动同步')
     await desk.click('#cloudClose')
     await desk.click('#prefCloud')
     assert.ok(await desk.isVisible('#cloudLogout'))
     assert.equal(await desk.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.paper.v1')).seed),456789)
     assert.equal(await desk.getAttribute('#cloudOpen','data-account'),'sync')
     const prefix=market==='cn'?'':'cn:'
     const foreign=market==='cn'?'TSLA':'600000.SH'
     await desk.evaluate(({prefix,foreign})=>{
       window.localStorage.setItem('crypto:binance:watchdesk.v2','["BTCUSD"]')
       window.localStorage.setItem('crypto:binance:watchdesk.paper.v1.USD',JSON.stringify({seed:44556,spot:'binance',unit:'USD',orders:[],fills:[]}))
       window.localStorage.setItem(prefix+'watchdesk.v2',JSON.stringify([foreign]))
       window.localStorage.setItem(prefix+'wd5.layout',JSON.stringify({size:1,companions:[],periods:[],indicators:[]}))
       for(const key of ['watchdesk.paper.v1','watchdesk.paper.v1.2','watchdesk.paper.v1.3']){
         window.localStorage.setItem(prefix+key,JSON.stringify({seed:15321,orders:[],fills:[]}))
       }
     },{prefix,foreign})
     const wake=p=>p.evaluate(()=>window.dispatchEvent(new Event('online')))
     await wake(desk)
     await desk.waitForFunction(m=>Object.keys(JSON.parse(window.localStorage.getItem('watchdesk.syncBase.v1'))).filter(k=>!k.startsWith(m+'/')).length===7,market)
     let usedCode=false
     const login=async()=>{
       await open(phone)
       await phone.fill('#cloudEmail',email)
       await phone.click('#cloudEmailContinue')
       await phone.waitForSelector('#cloudLogin')
       assert.equal(await phone.inputValue('#cloudMode'),'otp')
       assert.equal(await phone.textContent('#cloudEmailDisplay'),email)
       await assertDetailClean(phone)
       if(!usedCode){
         await checkLayout(phone,'login-en')
         now+=61000
         await phone.click('#cloudSend');await phone.waitForSelector('#cloudLogin:enabled')
         await phone.fill('#cloudCode',otp)
         usedCode=true
       }else{
         await phone.click('[data-auth-tab="password"]')
         await phone.fill('#cloudPassword',secret)
       }
       await phone.click('#cloudLogin');await phone.waitForSelector('#cloudLogout:enabled');assert.equal(await phone.locator('#cloudOpt').count(),0)
       assert.ok(await phone.isVisible('#cloudBackup'))
     }
     const original=()=>phone.evaluate(()=>Object.fromEntries(Object.entries(window.localStorage).filter(([k])=>/watchdesk.v2|watchdesk.paper|wd5.geometry|wd5.layout/.test(k))))
     const saved=await original()
     const damage=async route=>{
       if(route.request().postDataJSON().action!=='pullAll')return route.continue()
       const response=await route.fetch()
       const body=await response.json()
       body.rows[0].data='!'+body.rows[0].data.slice(1)
       await route.fulfill({response,json:body})
     }
     await phone.route(path,damage)
     await login()
     await phone.waitForFunction(()=>document.querySelector('#cloudState').textContent.includes('Invalid'))
     await phone.unroute(path,damage)
     assert.deepEqual(await original(),saved)
     assert.equal(await phone.locator('#cloudConflict,#cloudKeep,#cloudTake').count(),0)
     await desk.evaluate(()=>localStorage.setItem('watchdesk.paper.v1',JSON.stringify({seed:456790,orders:[],fills:[]})))
     await wake(desk)
     await desk.waitForFunction(m=>JSON.parse(window.localStorage.getItem('watchdesk.syncBase.v1'))[m+'/paper1'].rev===2,market)
     await phone.evaluate(()=>{
       const put=Storage.prototype.setItem
       let count=0
       Storage.prototype.setItem=function(k,v){
         if(this===window.localStorage&&++count===2){
           Storage.prototype.setItem=put
           throw new DOMException('quota','QuotaExceededError')
         }
         return put.call(this,k,v)
       }
     })
     await wake(phone)
     await phone.waitForFunction(()=>document.querySelector('#cloudState').textContent.includes('Storage unavailable'))
     assert.deepEqual(await original(),saved)
     await wake(phone)
     await phone.waitForFunction(()=>document.querySelector('#cloudState').textContent==='Synced')
     assert.ok(!await phone.isVisible('#cloudRefresh'))
     assert.ok(await phone.isVisible('#cloudLogout'))
     assert.equal(await phone.evaluate(()=>savedNames[0]),stock)
     await phone.waitForSelector('#preferencesOpen',{state:'attached'})
     assert.equal(await phone.evaluate(()=>localStorage.getItem('watchdesk.journal.v1')),'private-test')
     assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.v2'))[0]),stock)
     assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.paper.v1')).seed),456790)
     assert.equal(await phone.evaluate(p=>JSON.parse(window.localStorage.getItem(p+'watchdesk.v2'))[0],prefix),foreign)
     assert.equal(await phone.evaluate(p=>JSON.parse(window.localStorage.getItem(p+'watchdesk.paper.v1.3')).seed,prefix),15321)
     assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.paper.v1.2')).seed),7777)
     assert.equal(await phone.evaluate(()=>JSON.parse(window.localStorage.getItem('crypto:binance:watchdesk.paper.v1.USD')).seed),44556)
     assert.equal(await phone.evaluate(()=>window.localStorage.getItem('crypto:binance:watchdesk.v2')),'["BTCUSD"]')
     await phone.reload();await login()
     // Lose the acknowledgement after a real commit. Reconnect must read, not replay.
     let dropped=false
     const loseAck=async route=>{
       if(route.request().postDataJSON().action!=='pushAll'||dropped)return route.continue()
       await route.fetch()
       dropped=true
       await route.abort()
     }
     await desk.route(path,loseAck)
     await desk.evaluate(()=>localStorage.setItem('watchdesk.paper.v1',JSON.stringify({seed:456791,orders:[],fills:[]})))
     await wake(desk)
     await desk.waitForFunction(()=>document.querySelector('#cloudState').textContent.includes('上传结果未知'))
     await desk.unroute(path,loseAck)
     await wake(desk)
     const revision=(p,rev)=>p.waitForFunction(({market,rev})=>JSON.parse(window.localStorage.getItem('watchdesk.syncBase.v1'))[market+'/paper1'].rev===rev,{market,rev})
     await revision(desk,3)
     await phone.evaluate(()=>localStorage.setItem('watchdesk.paper.v1',JSON.stringify({seed:456792,orders:[],fills:[]})))
     await wake(phone)
     await revision(phone,3)
     await phone.waitForFunction(()=>document.querySelector('#cloudState').textContent==='Synced')
     assert.ok(!await phone.isVisible('#cloudRefresh'))
     assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.paper.v1')).seed),456791)
     const backup=await phone.evaluate(m=>new Promise((resolve,reject)=>{
       const db=indexedDB.open('WatchDesk.preferences.history')
       db.onerror=reject
       db.onsuccess=()=>{
         const get=db.result.transaction('copies').objectStore('copies').get(m)
         get.onsuccess=()=>{resolve(get.result[0].payload.items['watchdesk.paper.v1']);db.result.close()}
       }
     }),market)
     assert.equal(JSON.parse(backup).seed,456792)
     assert.ok(!traffic.filter(s=>s.includes('"slot"')).some(s=>s.includes(secret)||s.includes('private-test')||s.includes('watchdesk.v2')||s.includes('456789')))
     assert.ok(!await phone.evaluate(s=>JSON.stringify(window.localStorage).includes(s),secret))
     await phone.click('#cloudClose')
     assert.equal(await phone.inputValue('#cloudPassword'),'')
     await phone.click('#prefCloud')
     await phone.click('#cloudLogout')
     assert.equal(await phone.getAttribute('#cloudOpen','data-account'),'guest')
     assert.ok(await phone.isVisible('#cloudEmailContinue'))
     assert.ok(await phone.isVisible('#cloudGoogle'))
     assert.ok(await phone.isVisible('#cloudGuestHint'))
     assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.paper.v1')).seed),456791)
     await phone.locator('#cloudUrl').evaluate((input,url)=>{input.value=url},endpoint)
     await phone.fill('#cloudEmail',email)
     await phone.click('#cloudEmailContinue');await phone.waitForSelector('#cloudLogin')
     await phone.click('[data-auth-tab="password"]')
     await phone.click('#cloudForgot')
     assert.equal(await phone.textContent('#cloudEmailDisplay'),email)
     await phone.click('#cloudResetBack')
     assert.equal(await phone.inputValue('#cloudMode'),'password')
     await phone.click('#cloudForgot')
     await phone.setViewportSize({width:320,height:520})
     assert.ok(await phone.locator('.cloudBody').evaluate(b=>b.scrollWidth<=b.clientWidth+1))
     now+=61000
     await phone.click('#cloudSend');await phone.waitForSelector('#cloudLogin:enabled')
     assert.match(await phone.innerText('#cloudDelivery'),/spam or junk/)
     assert.ok(await phone.locator('.cloudBody').evaluate(b=>b.scrollWidth<=b.clientWidth+1))
     const next='x2!'+crypto.randomUUID().slice(0,5)
     await phone.fill('#cloudCode',otp)
     await phone.fill('#cloudPassword','12345678')
     await phone.click('#cloudLogin')
     assert.match(await phone.innerText('#cloudStatus'),/digit/)
     await phone.fill('#cloudPassword',next)
     await phone.click('#cloudLogin');await phone.waitForSelector('#cloudLogin:enabled')
     assert.equal(await phone.inputValue('#cloudMode'),'password')
     await desk.click('#cloudLogout');await desk.waitForSelector('#cloudEmail')
     await phone.fill('#cloudPassword',next);await phone.click('#cloudLogin')
     await phone.waitForSelector('#cloudLogout:enabled');assert.equal(await phone.locator('#cloudOpt').count(),0)
     await phone.waitForSelector('#cloudDelete:enabled')
     await phone.click('#cloudDelete');await phone.waitForSelector('#cloudEmailContinue')
     assert.ok(await phone.isVisible('#cloudGoogle'))
     await desk.context().close();await phone.context().close()
     console.log(market,'cloud transfer, scope isolation, stale write rejection, deletion passed')
   }
   assert.deepEqual(errors,[])
 }finally{
   await browser.close()
   for(const s of [server,service]){s?.closeAllConnections();s?.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
