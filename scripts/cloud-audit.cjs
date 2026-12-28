// Isolated Edge profiles with synthetic data and a real ephemeral loopback service.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server'),{createSyncServer}=require('../sync-server')
const {once}=require('node:events')
const live=process.env.WD_TEST_ENDPOINT
if(live&&(!process.env.WD_TEST_INVITE||new URL(live).origin!==live||!live.startsWith('https://')))throw Error('Expected test HTTPS origin and invitation')
const invite=live?process.env.WD_TEST_INVITE:'isolated-browser-test-invite'
async function listen(s){
 s.listen(live?8765:0,'127.0.0.1');await once(s,'listening')
 return 'http://127.0.0.1:'+s.address().port
}
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 let service
 try{
   const app=await listen(server)
   if(!live)service=createSyncServer({file:':memory:',databaseUrl:process.env.WD_TEST_PG,origins:[app],invite})
   const endpoint=live||await listen(service),errors=[],traffic=[]
   service?.on('request',req=>req.on('data',b=>traffic.push(b.toString())))
   for(const market of ['cn','us']){
     const stock=market==='cn'?'600519.SH':'AAPL',other=market==='cn'?'000001.SZ':'MSFT'
     const url=app+'/?market='+market
     const start=async(width,lang)=>{
       const p=await browser.newPage({viewport:{width,height:740}})
       p.setDefaultTimeout(live?95000:6000)
       if(live)p.on('request',r=>{if(r.url()===live+'/api/watchdesk-sync')traffic.push(r.postData()||'')})
       p.on('pageerror',e=>errors.push(e.message))
       p.on('dialog',d=>d.accept())
       await require('./acknowledge.cjs')(p)
       await p.addInitScript(lang=>window.localStorage.setItem('watchdesk.lang',lang),lang)
       const site=live&&width<=720?live:app
       if(site===live)await p.addInitScript(origin=>{
         if(location.origin===origin)window.localStorage.setItem('watchdesk.privacy','terms:1.0|privacy:1.2|disclaimer:1.0')
       },site)
       await p.route(site+'/api/**',r=>r.request().url()===endpoint+'/api/watchdesk-sync'?r.continue():r.fulfill({json:[]}))
       await p.goto(site===app?url:site+'/?market='+market)
       if(site===live)await p.click('#cloudContinue')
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
       if(await p.isVisible('#cloudSignIn'))await p.click('#cloudSignIn')
       await p.fill('#cloudUrl',endpoint)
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
     await open(desk);await desk.click('#cloudNew')
     assert.equal(traffic.length,n)
     const secret=await desk.inputValue('#cloudKey')
     await desk.fill('#cloudInvite',invite);await desk.check('#cloudSaved')
     await desk.click('#cloudRegister');await desk.waitForSelector('#cloudOpt')
     assert.ok(!await desk.isChecked('#cloudOpt'))
     assert.equal(await desk.inputValue('#cloudKey'),'')
     assert.equal(await desk.getAttribute('#cloudOpen','data-account'),'online')
     await desk.click('#cloudLater')
     await desk.click('#prefCloud')
     assert.ok(await desk.isVisible('#cloudLogout'))
     assert.equal(await desk.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.paper.v1')).seed),456789)
     await desk.check('#cloudOpt')
     assert.equal(await desk.getAttribute('#cloudOpen','data-account'),'sync')
     const push=async(p,scope)=>{
       if(await p.inputValue('#cloudScope')!==scope)await p.selectOption('#cloudScope',scope)
       await p.click('#cloudPush')
       await p.waitForSelector('#cloudPush:enabled')
       assert.match(await p.innerText('#cloudStatus'),/上传完成|Upload complete/)
     }
     for(const t of ['watch','layout','paper1'])await push(desk,t)
     const login=async()=>{
       await open(phone)
       await phone.fill('#cloudKey',secret)
       await phone.click('#cloudLogin');await phone.check('#cloudOpt')
     }
     await login()
     for(const width of [320,390,720,721]){
       await phone.setViewportSize({width,height:560})
       assert.ok(await phone.locator('#cloudPanel').evaluate(d=>[d,...d.querySelectorAll('button,select,.cloudBody')].every(b=>!b.clientWidth||b.scrollWidth<=b.clientWidth+1)))
     }
     const pull=async(p,scope)=>{
       if(await p.inputValue('#cloudScope')!==scope)await p.selectOption('#cloudScope',scope)
       await p.click('#cloudPull')
       await p.waitForSelector('#cloudPull:enabled')
       assert.ok(await p.isVisible('#cloudPreview'),await p.innerText('#cloudStatus'))
     }
     // A damaged envelope must never reach the restore path.
     const path=endpoint+'/api/watchdesk-sync'
     await phone.route(path,async route=>{
       const response=await route.fetch()
       const body=await response.json()
       if(body.data)body.data=(body.data[0]==='A'?'B':'A')+body.data.slice(1)
       await route.fulfill({response,json:body})
     })
     await phone.click('#cloudPull');await phone.waitForSelector('#cloudPull:enabled')
     assert.match(await phone.innerText('#cloudStatus'),/unverifiable/)
     assert.ok(!await phone.isVisible('#cloudRestore'))
     await phone.unroute(path)
     // Server commits, but the client loses the acknowledgement. Never replay a blind write.
     await setup(phone,other,10000)
     await phone.selectOption('#cloudScope','paper2')
     await phone.evaluate(()=>localStorage.setItem('watchdesk.paper.v1.2',JSON.stringify({seed:7777,orders:[],fills:[]})))
     await phone.route(path,async r=>{await r.fetch();await r.abort('failed')},{times:1})
     await phone.click('#cloudPush');await phone.waitForSelector('#cloudPush:enabled')
     assert.match(await phone.innerText('#cloudStatus'),/outcome unknown/)
     await pull(phone,'paper2')
     assert.match(await phone.innerText('#cloudStatus'),/revision 1/i)
     await phone.context().setOffline(true)
     await phone.click('#cloudPull');await phone.waitForSelector('#cloudPull:enabled')
     assert.ok(!await phone.isVisible('#cloudRestore'))
     await phone.context().setOffline(false)
     await pull(phone,'paper2')
     assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.paper.v1.2')).seed),7777)
     await pull(phone,'watch');await pull(desk,'watch')
     await push(desk,'watch')
     await phone.click('#cloudPush')
     await phone.waitForSelector('#cloudPush:enabled')
     assert.match(await phone.innerText('#cloudStatus'),/changed/)
     assert.equal(await phone.getAttribute('#cloudOpen','data-account'),'conflict')
     for(const t of ['watch','paper1','layout']){
       if(t==='layout')await desk.evaluate(()=>localStorage.setItem('wd5.geometry','{"side":333}'))
       if(t==='layout'){await pull(desk,t);await push(desk,t)}
       await pull(phone,t)
       await Promise.all([phone.waitForEvent('load'),phone.click('#cloudRestore')])
       await phone.waitForSelector('#preferencesOpen',{state:'attached'})
       assert.equal(await phone.evaluate(()=>localStorage.getItem('watchdesk.journal.v1')),'private-test')
       if(t==='watch')assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.v2'))[0]),stock)
       if(t==='paper1')assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.paper.v1')).seed),456789)
       if(t==='layout')assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('wd5.geometry')).side),333)
       await login()
     }
     assert.ok(!traffic.some(s=>s.includes(secret)||s.includes('private-test')||s.includes('watchdesk.v2')||s.includes('456789')))
     assert.ok(!await phone.evaluate(s=>JSON.stringify(window.localStorage).includes(s),secret))
     await phone.click('#cloudClose')
     assert.equal(await phone.inputValue('#cloudKey'),'')
     await phone.click('#prefCloud')
     await phone.click('#cloudLogout')
     assert.equal(await phone.getAttribute('#cloudOpen','data-account'),'guest')
     assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('watchdesk.paper.v1')).seed),456789)
     await desk.click('#cloudDelete');await desk.waitForSelector('#cloudSignIn')
     await desk.close();await phone.close()
     console.log(market,'cloud transfer, scope isolation, stale write rejection, deletion passed')
   }
   assert.deepEqual(errors,[])
 }finally{
   await browser.close()
   for(const s of [server,service]){s?.closeAllConnections();s?.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
