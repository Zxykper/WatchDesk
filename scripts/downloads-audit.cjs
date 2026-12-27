// Isolated browser storage and synthetic quotes. No actual downloads.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {server}=require('../server')
const {once}=require('node:events')
async function check(browser,width){
 const context=await browser.newContext({viewport:{width,height:width===1366?720:640}}),page=await context.newPage()
 const calls=[],errors=[]
 // Keep the simulated request in flight while checking the background badge.
 const pending=Promise.withResolvers()
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(width=>{
   if(width===320)window.localStorage.setItem('watchdesk.lang','en')

 },width)
 const names=['600000.SH','300001.SZ','300002.SZ','688001.SH','920001.BJ','000001.SZ','300002.SZ']
 const data=Array.from({length:120},(_,i)=>({date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),o:10,h:12,l:9,c:11,v:100}))
 await page.route('**/api/**',async r=>{
   const u=new URL(r.request().url()),name=u.searchParams.get('q')
   if(u.pathname.endsWith('/history'))return r.fulfill({json:{name,title:name,data,status:'fixture',fetched:Date.now()}})
   if(u.pathname.endsWith('/universe'))return r.fulfill({json:names.map(name=>({name}))})
   if(u.pathname.endsWith('/download')){
     assert.equal(r.request().method(),'POST')
     assert.equal(r.request().headers()['x-watchdesk-action'],'download-daily')
     calls.push(name)
     if(name===names[2]&&calls.length===2){
       await pending.promise
       return r.fulfill({status:502,json:{}})
     }
     return r.fulfill({json:{name,count:60,last:'2025-06-10'}})
   }
   return r.fulfill({json:[]})
 })
 const url='http://127.0.0.1:'+server.address().port+'/?market=cn'
 await require('./acknowledge.cjs')(page)
 await page.goto(url)
 await page.click('#tourSkip')
 await page.click('#downloadChoose')
 assert.equal(calls.length,0)
 await page.check('#downloadBoards [value=growth]')
 await page.check('#downloadBoards [value=star]')
 await page.selectOption('#downloadSpeed','slow')
 await page.check('#downloadAuto')
 await page.click('#downloadRun')
 await page.waitForFunction(()=>document.querySelector('#downloadMeter').value===1)
 await page.click('#downloadRun')
 await page.waitForSelector('#downloadCancel:visible')
 await page.reload()
 await page.waitForFunction(()=>stock.remote)
 assert.equal(await page.isVisible('#downloadOffer'),false)
 await page.evaluate(()=>document.querySelector('#preferencesOpen').click())
 await page.locator(width<=720?'.prefMobRow':'#prefNav button').filter({hasText:/缓存设置|Cache settings/i}).first().click()
 await page.click('#downloadsOpen')
 assert.equal(await page.inputValue('#downloadSpeed'),'slow')
 assert.equal(await page.isChecked('#downloadAuto'),true)
 assert.equal(await page.evaluate(()=>document.querySelector('#downloadMeter').value),1)
 await page.selectOption('#downloadSpeed','normal')
 await page.click('#downloadRun')
 await page.click('#downloadClose')
 await page.click('#prefClose')
 try{await page.waitForSelector('#downloadBadge:visible')}finally{pending.resolve()}
 await page.waitForFunction(()=>document.querySelector('#downloadMeter').value===2)
 await page.reload()
 await page.waitForFunction(()=>document.querySelector('#downloadMeter').value===3)
 await page.evaluate(()=>document.querySelector('#downloadsOpen').click())
 await page.waitForSelector('#downloadFailed:visible')
 await page.click('#downloadRun')
 await page.waitForFunction(()=>document.querySelector('#downloadMeter').value===3&&document.querySelector('#downloadFailed').hidden)
 assert.deepEqual(calls,[names[1],names[2],names[3],names[2]])
 assert.ok(await page.evaluate(()=>{
   const dialog=document.querySelector('#downloadPanel'),box=dialog.getBoundingClientRect()
   return dialog.scrollWidth<=dialog.clientWidth+1&&box.bottom<=innerHeight&&document.querySelector('#downloadRun').getBoundingClientRect().bottom<=innerHeight
 }))
 await page.click('#downloadClose')
 if(width===1366){
   // A second tab must show progress without sending its own downloads.
   const other=await page.context().newPage()
   await other.route('**/api/**',r=>r.fulfill({json:[]}))
   await require('./acknowledge.cjs')(other)
   await other.goto(url)
   await page.evaluate(()=>document.querySelector('#downloadsOpen').click())
   await page.selectOption('#downloadSpeed','slow')
   await page.click('#downloadRun')
   await page.waitForFunction(()=>document.querySelector('#downloadMeter').value===1)
   await other.evaluate(()=>document.querySelector('#downloadsOpen').click())
   await other.waitForFunction(()=>document.querySelector('#downloadRun').disabled)
   assert.equal(await other.evaluate(()=>document.querySelector('#downloadMeter').value),1)
   await other.close()
   await page.evaluate(()=>Object.defineProperty(navigator,'onLine',{value:false,configurable:true}))
   await page.waitForSelector('#downloadCancel:visible')
   assert.equal(calls.length,5)
   await page.selectOption('#downloadSpeed','normal')
   await page.evaluate(()=>{
     delete navigator.onLine
     window.dispatchEvent(new Event('online'))
   })
   await page.waitForFunction(()=>document.querySelector('#downloadMeter').value===3)
   assert.deepEqual(calls.slice(4),[names[1],names[2],names[3]])
   await page.click('#downloadClose')
 }
 await require('./acknowledge.cjs')(page)
 await page.goto(url.replace('=cn','=us'))
 assert.equal(await page.isVisible('#downloadOffer'),false)
 assert.equal(await page.locator('#downloadsOpen').count(),0)
 assert.deepEqual(errors,[])
 await context.close()
 console.log(width,'passed')
}
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1')
   await once(server,'listening')
   await Promise.all([320,390,1366].map(w=>check(browser,w)))
 }finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
