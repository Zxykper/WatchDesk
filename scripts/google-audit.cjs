// Real loopback sync service and signed test assertion. No Google or real mailbox traffic.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server'),{createSyncServer}=require('../sync-server')
const {once}=require('node:events')
;(async()=>{
 const {generateKeyPair,SignJWT}=await import('jose')
 const {publicKey,privateKey}=await generateKeyPair('RS256')
 const clientId='123-browser-test.apps.googleusercontent.com'
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 let service
 try{
   server.listen(0,'127.0.0.1');await once(server,'listening')
   const base='http://127.0.0.1:'+server.address().port
   const web='https://localhost'
   let code
   service=createSyncServer({origins:[base,web],file:':memory:',accountSecret:crypto.randomUUID(),mailer:async m=>{code=m.code},googleOptions:{clientId,keys:publicKey}})
   service.listen(0,'127.0.0.1');await once(service,'listening')
   const backend='http://127.0.0.1:'+service.address().port
   for(const [lang,market] of [['en','us'],['zh','cn']]){
     const ctx=await browser.newContext({viewport:{width:390,height:740}})
     const page=await ctx.newPage(),errors=[],calls=[]
     ctx.setDefaultTimeout(7000)
     page.on('dialog',d=>d.accept())
     ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)))
     await require('./acknowledge.cjs')(page)
     await page.addInitScript(l=>localStorage.setItem('watchdesk.lang',l),lang)
     const email=crypto.randomUUID()+'@gmail.com'
     await ctx.route('https://accounts.google.com/gsi/client',route=>route.fulfill({contentType:'application/javascript',body:
       "window.google={accounts:{id:{initialize(o){this.o=o},renderButton(el){el.textContent='Test Google';el.onclick=()=>this.o.callback({credential:'mock'})}}}}"}))
     await ctx.route(base+'/api/**',async route=>{
       const request=route.request(),path=request.url().slice(base.length)
       if(!path.startsWith('/api/watchdesk-sync'))return route.fulfill({json:[]})
       let data=request.postDataJSON()
       if(data)calls.push(data.action)
       if(data?.action==='googleVerify'){
         data.credential=await new SignJWT({nonce:data.nonce,sub:market,email,email_verified:true}).setIssuedAt().setExpirationTime('5m')
           .setProtectedHeader({alg:'RS256'}).setAudience(clientId).setIssuer('https://accounts.google.com').sign(privateKey)
       }
       const response=await route.fetch({url:backend+path,headers:{...request.headers(),origin:base},...(data?{postData:JSON.stringify(data)}:{})})
       await route.fulfill({response})
     })
     await page.goto(base+'/?market='+market)
     await page.click('#tourSkip');await page.click('#cloudOpen')
     assert.equal(await page.locator('#cloudGuest').count(),0)
     assert.ok(await page.isVisible('#cloudGoogle'))
     await page.evaluate(()=>document.getElementById('cloudUrl').value=location.origin)
     async function widths(){
       for(const theme of ['light','night','carbon']){
         await page.evaluate(t=>document.body.dataset.theme=t,theme)
         for(const width of [320,390,720,721,1366,844,390]){
           await page.setViewportSize({width,height:width===844?390:630})
           assert.ok(await page.locator('#cloudPanel').evaluate(d=>[d,...d.querySelectorAll('.cloudBody,button,.cloudSyncCard')].every(b=>!b.clientWidth||b.scrollWidth<=b.clientWidth+1)),lang+' '+theme+' '+width)
         }
       }
     }
     await widths()
     async function google(button){
       const popup=page.waitForEvent('popup')
       await page.click(button)
       if(button==='#cloudLink')await page.click('#cloudLinkConfirm')
       const p=await popup
       await p.getByText('Test Google').click()
       await page.waitForSelector('#cloudPair',{state:'hidden'})
     }
     await page.fill('#cloudEmail',email)
     await page.click('#cloudEmailContinue');await page.waitForSelector('#cloudPassword')
     await page.click('#cloudSend');await page.waitForSelector('#cloudLogin:enabled')
     await page.fill('#cloudCode',code);await page.fill('#cloudPassword','A1'+crypto.randomUUID())
     await page.click('#cloudLogin');await page.waitForSelector('#cloudOpt')
     await google('#cloudLink')
     await page.waitForSelector('#cloudLogout:enabled')
     assert.ok(calls.includes('googleLink'))
     await page.click('#cloudLogout')
     await page.waitForSelector('#cloudGoogle')
     await page.setViewportSize({width:320,height:540})
     await google('#cloudGoogle')
     await page.waitForSelector('#cloudOpt')
     assert.equal(await page.textContent('#cloudIdentity'),email)
     assert.ok(await page.isChecked('#cloudOpt'))
     await widths()
     await page.check('#cloudOpt');await page.click('#cloudClose');await page.click('#cloudOpen')
     assert.ok(await page.isChecked('#cloudOpt'))
     await page.uncheck('#cloudOpt')
     assert.ok(!await page.isVisible('#cloudControls'))
     await page.click('#cloudLogout')
     await page.waitForSelector('#cloudGoogle')
     await page.evaluate(()=>{window.open=()=>null})
     await page.click('#cloudGoogle')
     const newTab=ctx.waitForEvent('page')
     await page.click('#cloudBrowser')
     const fallback=await newTab
     await fallback.getByText('Test Google').click()
     await fallback.waitForSelector('#ticket')
     await page.fill('#cloudTicket',await fallback.inputValue('#ticket'))
     await page.click('#cloudRedeem')
     await page.waitForSelector('#cloudOpt')
     assert.ok(!await page.isChecked('#cloudOpt'))
     assert.ok(!calls.some(action=>/^(push|pull)/.test(action)))
     assert.deepEqual(errors,[])
     await ctx.close()
     // Virtual HTTPS origin, real server-side grant, isolated browser cookie store.
     const privateCtx=await browser.newContext({serviceWorkers:'block',viewport:{width:lang==='zh'?320:1366,height:670}})
     privateCtx.setDefaultTimeout(8000)
     const desk=await privateCtx.newPage()
     await desk.addInitScript(()=>{
       if(window!==top)return
       window.deskFrame=true
       window.chrome.webview=Object.assign(new EventTarget(),{postMessage(){}})
     })
     await desk.addInitScript(l=>localStorage.setItem('watchdesk.lang',l),lang)
     await require('./acknowledge.cjs')(desk)
     await privateCtx.route('**/*',async route=>{
       const req=route.request(),u=new URL(req.url())
       if(u.origin==='https://accounts.google.com')return route.fulfill({contentType:'application/javascript',body:
         "window.google={accounts:{id:{initialize(o){this.o=o},renderButton(el){el.textContent='Direct Google';el.onclick=()=>this.o.callback({credential:'mock'})}}}}"})
       if(u.origin!==web)return route.abort()
       if(!u.pathname.startsWith('/api/watchdesk-sync')){
         if(u.pathname.startsWith('/api/'))return route.fulfill({json:[]})
         return route.fulfill({response:await route.fetch({url:base+u.pathname+u.search})})
       }
       const input=req.postDataJSON()
       if(input?.action==='googleVerify')input.credential=await new SignJWT({nonce:input.nonce,sub:market,email,email_verified:true}).setIssuedAt().setExpirationTime('5m')
         .setProtectedHeader({alg:'RS256'}).setAudience(clientId).setIssuer('https://accounts.google.com').sign(privateKey)
       const headers={host:u.host,origin:web,'content-type':'application/json','x-watchdesk-action':'sync-v1'}
       for(const k of ['cookie','authorization'])if(await req.headerValue(k))headers[k]=await req.headerValue(k)
       await new Promise((resolve,reject)=>{
         const proxy=require('node:http').request(backend+u.pathname+u.search,{method:req.method(),headers},res=>{
           const chunks=[]
           res.on('data',c=>chunks.push(c));res.on('end',()=>{
             const h={...res.headers}
             if(h['set-cookie'])h['set-cookie']=h['set-cookie'][0]
             delete h['transfer-encoding'];delete h.connection
             route.fulfill({status:res.statusCode,headers:h,body:Buffer.concat(chunks)}).then(resolve,reject)
           })
         })
         proxy.on('error',reject);proxy.end(input?JSON.stringify(input):undefined)
       })
     })
     await desk.goto(web+'/?market='+market)
     if(await desk.isVisible('#tourSkip'))await desk.click('#tourSkip')
     if(!await desk.isVisible('#cloudPanel'))await desk.click('#cloudOpen')
     assert.equal(await desk.locator('#cloudGuest').count(),0)
     await desk.waitForSelector('#cloudEmailContinue')
     assert.ok(!await desk.isChecked('#cloudStay'))
     await desk.check('#cloudStay')
     const direct=()=>desk.frameLocator('.cloudGoogleEmbed').getByText('Direct Google').click()
     await direct()
     await desk.waitForSelector('#cloudLogout:enabled')
     assert.equal(privateCtx.pages().length,1)
     await desk.setViewportSize({width:1870,height:1000})
     await desk.waitForSelector('#cloudPanel #deskCaption:popover-open')
     assert.ok(await desk.isVisible('body>header.framed'))
     assert.equal(await desk.locator('#deskCaption').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)')
     assert.equal(await desk.locator('#deskCaption').innerText(),'')
     assert.equal(await desk.locator('#windowKeys button').count(),3)
     await desk.setViewportSize({width:lang==='zh'?320:1366,height:670})
     assert.ok((await privateCtx.cookies()).some(c=>c.name==='__Host-wd-device'&&c.httpOnly&&c.secure))
     await desk.reload()
     await desk.waitForSelector('#cloudOpen[data-account=sync]')
     await desk.goto(web+'/?market='+(market==='us'?'cn':'us'))
     await desk.waitForSelector('#cloudOpen[data-account=sync]')
     await desk.click('#cloudOpen')
     assert.equal(await desk.textContent('#cloudIdentity'),email)
     assert.equal(await desk.textContent('#cloudLifetime'),lang==='zh'?'已开启保持登录（最长 30 天）':'Stay signed in (up to 30 days)')
     const gone=desk.waitForResponse(r=>r.request().postDataJSON()?.action==='forget')
     await desk.click('#cloudLogout');await gone
     await desk.waitForSelector('#cloudEmailContinue');await direct()
     await desk.waitForSelector('#cloudLogout:enabled')
     assert.equal(await desk.textContent('#cloudLifetime'),lang==='zh'?'仅当前页面有效':'This page only')
     assert.ok(!(await privateCtx.cookies()).some(c=>c.name==='__Host-wd-device'))
     await desk.reload();await desk.waitForSelector('#cloudOpen[data-account=out]')
     await privateCtx.close()
     console.log(market,'direct Google, secure opt-in, refresh, market switch, logout and session-only passed')
     console.log(lang,market,'Google popup, email linking, sync toggle and responsive layout passed')
   }
 }finally{
   await browser.close()
   for(const s of [server,service]){s?.closeAllConnections();s?.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
