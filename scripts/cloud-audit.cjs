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
     await desk.click('#cloudLogin');await desk.waitForSelector('#cloudOpt')
     assert.ok(await desk.isChecked('#cloudOpt'))
     assert.ok(await desk.isVisible('#cloudBackup'))
     await desk.uncheck('#cloudOpt')
     assert.equal(await desk.inputValue('#cloudPassword'),'')
     assert.equal(await desk.getAttribute('#cloudOpen','data-account'),'online')
     assert.ok(!await desk.isVisible('#cloudRisk'))
     await desk.click('#cloudLater')
     assert.ok(await desk.isVisible('#cloudRisk'))
     await desk.click('#cloudClose')
     await desk.click('#prefCloud')
     assert.ok(await desk.isVisible('#cloudLogout'))
     assert.equal(await desk.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.paper.v1')).seed),456789)
     await desk.check('#cloudOpt')
     assert.equal(await desk.getAttribute('#cloudOpen','data-account'),'sync')
     const push=async p=>{
       assert.equal(await p.locator('select#cloudScope').count(),0)
       await p.click('#cloudPush')
       await p.waitForSelector('#cloudPush:enabled')
       assert.match(await p.innerText('#cloudStatus'),/上传完成|Upload complete/)
     }
     const prefix=market==='cn'?'':'cn:'
     const foreign=market==='cn'?'TSLA':'600000.SH'
     await desk.evaluate(({prefix,foreign})=>{
       window.localStorage.setItem(prefix+'watchdesk.v2',JSON.stringify([foreign]))
       window.localStorage.setItem(prefix+'wd5.layout',JSON.stringify({size:1,companions:[],periods:[],indicators:[]}))
       for(const key of ['watchdesk.paper.v1','watchdesk.paper.v1.2','watchdesk.paper.v1.3']){
         window.localStorage.setItem(prefix+key,JSON.stringify({seed:15321,orders:[],fills:[]}))
       }
     },{prefix,foreign})
     await push(desk)
     await desk.click('#cloudPull')
     await desk.waitForSelector('#cloudItems details summary')
     assert.equal(await desk.isVisible('#cloudRestore'),false)
     await desk.click('#cloudItems summary')
     assert.ok(await desk.isVisible('#cloudItems details strong:first-of-type'))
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
       await phone.click('#cloudLogin');await phone.waitForSelector('#cloudOpt:enabled');assert.ok(await phone.isChecked('#cloudOpt'))
       assert.ok(await phone.isVisible('#cloudBackup'))
     }
     await login()
     for(const width of [320,390,720,721]){
       await phone.setViewportSize({width,height:560})
       assert.ok(await phone.locator('#cloudPanel').evaluate(d=>[d,...d.querySelectorAll('button,select,.cloudBody')].every(b=>!b.clientWidth||b.scrollWidth<=b.clientWidth+1)))
     }
     const pull=async p=>{
       await p.click('#cloudPull')
       await p.waitForSelector('#cloudPull:enabled')
       assert.ok(await p.isVisible('#cloudPreview'),await p.innerText('#cloudStatus'))
     }
     // A damaged envelope must never reach the restore path.
     await phone.route(path,async route=>{
       const response=await route.fetch()
       const body=await response.json()
       if(body.rows?.length)body.rows[0].data='!'+body.rows[0].data.slice(1)
       await route.fulfill({response,json:body})
     })
     await phone.click('#cloudPull');await phone.waitForSelector('#cloudPull:enabled')
     assert.match(await phone.innerText('#cloudStatus'),/unverifiable/)
     assert.ok(!await phone.isVisible('#cloudRestore'))
     await phone.unroute(path)
     // Server commits, but the client loses the acknowledgement. Never replay a blind write.
     await setup(phone,other,10000)
     await phone.evaluate(()=>localStorage.setItem('watchdesk.paper.v1.2',JSON.stringify({seed:7777,orders:[],fills:[]})))
     await pull(phone)
     await phone.route(path,async r=>{await r.fetch();await r.abort('failed')},{times:1})
     await phone.click('#cloudPush');await phone.waitForSelector('#cloudPull:enabled')
     assert.match(await phone.innerText('#cloudStatus'),/outcome unknown/)
     assert.ok(await phone.isDisabled('#cloudPush'))
     assert.ok(!await phone.isVisible('#cloudRestore'))
     await pull(phone)
     assert.match(await phone.innerText('#cloudItems'),/revision 1/i)
     await phone.context().setOffline(true)
     await phone.click('#cloudPull');await phone.waitForSelector('#cloudPull:enabled')
     assert.ok(!await phone.isVisible('#cloudRestore'))
     await phone.context().setOffline(false)
     await pull(phone)
     assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.paper.v1.2')).seed),7777)
     await pull(phone);await pull(desk)
     await push(desk)
     await phone.click('#cloudPush')
     await phone.waitForSelector('#cloudPull:enabled')
     assert.match(await phone.innerText('#cloudStatus'),/changed/)
     assert.equal(await phone.getAttribute('#cloudOpen','data-account'),'conflict')
     assert.ok(await phone.isDisabled('#cloudPush'))
     await desk.evaluate(()=>localStorage.setItem('wd5.geometry','{"side":333}'))
     await pull(desk);await push(desk)
     await pull(phone)
     // Turn sync off from another tab while restore is rechecking cloud revisions.
     const sibling=await phone.context().newPage()
     await sibling.route(app+'/sync-test',r=>r.fulfill({contentType:'text/html',body:'<title>sync test</title>'}))
     await sibling.goto(app+'/sync-test')
     const toggle=value=>sibling.evaluate(v=>localStorage.setItem('watchdesk.manualSync.v1',v),value)
     const original=()=>phone.evaluate(()=>Object.fromEntries(Object.entries(window.localStorage).filter(([k])=>/watchdesk\.v2|watchdesk\.paper|wd5\.geometry|wd5\.layout/.test(k))))
     const saved=await original()
     let release,started
     const gate=new Promise(resolve=>release=resolve),checking=new Promise(resolve=>started=resolve)
     await phone.route(path,async r=>{const response=await r.fetch();started();await gate;await r.fulfill({response}).catch(()=>{})},{times:1})
     await phone.click('#cloudRestore')
     await Promise.race([checking,new Promise((_,reject)=>setTimeout(()=>reject(Error("No restore verification")),9000).unref())])
     try{await toggle('off');await phone.waitForSelector('#cloudOpt:not(:checked)')}finally{release()}
     assert.deepEqual(await original(),saved)
     await toggle('on');await phone.waitForSelector('#cloudOpt:checked')
     await sibling.close()
     await pull(phone)
     // Force a mid-write quota failure, then retry with the same verified preview.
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
     await phone.click('#cloudRestore')
     await phone.waitForSelector('#cloudRestore:enabled')
     assert.match(await phone.innerText('#cloudStatus'),/Storage unavailable/)
     assert.deepEqual(await original(),saved)
     await Promise.all([phone.waitForEvent('load'),phone.click('#cloudRestore')])
     await phone.waitForSelector('#preferencesOpen',{state:'attached'})
     assert.equal(await phone.evaluate(()=>localStorage.getItem('watchdesk.journal.v1')),'private-test')
     assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.v2'))[0]),stock)
     assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.paper.v1')).seed),456789)
     assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('wd5.geometry')).side),333)
     assert.equal(await phone.evaluate(p=>JSON.parse(window.localStorage.getItem(p+'watchdesk.v2'))[0],prefix),foreign)
     assert.equal(await phone.evaluate(p=>JSON.parse(window.localStorage.getItem(p+'watchdesk.paper.v1.3')).seed,prefix),15321)
     assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.paper.v1.2')).seed),7777)
     await login()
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
     assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.paper.v1')).seed),456789)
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
     await desk.click('#cloudPull');await desk.waitForSelector('#cloudEmail')
     await phone.fill('#cloudPassword',next);await phone.click('#cloudLogin')
     await phone.waitForSelector('#cloudOpt:enabled');assert.ok(await phone.isChecked('#cloudOpt'))
     await pull(phone)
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
