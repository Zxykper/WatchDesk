// Optional browser regression test. Run with the same playwright-core setup as benchmark.cjs.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {server}=require('../server')
const {once}=require('node:events')
async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1')
   await once(server,'listening')
   const root='http://127.0.0.1:'+server.address().port+'/'
   const context=await browser.newContext()
   const errors=[],requests=[]
   context.on('page',page=>page.on('pageerror',e=>errors.push(e.message)))
   await context.route('**/api/**',route=>{requests.push(route.request().url());return route.abort()})
   let page=await context.newPage()
   const active=async market=>{
     await page.waitForSelector('[data-market="'+market+'"][aria-pressed=true]',{timeout:5000})
     assert.equal(await page.evaluate(()=>window.localStorage.getItem('watchdesk.lastMarket')),market)
   }
   await require('./acknowledge.cjs')(page)
   await page.goto(root)
   assert.equal(requests.length,0)
   await page.evaluate(()=>{
     localStorage.setItem('watchdesk.v2','[]')
     localStorage.setItem('cn:watchdesk.v2','[]')
   })
   await page.click('a[href="/?market=cn"]')
   await active('cn')
   await page.click('#tourSkip')
   await page.waitForFunction(()=>window.localStorage.getItem('watchdesk.guide.1')==='seen')
   await page.reload({waitUntil:'commit'})
   await active('cn')
   for(const market of ['us','cn']){
     const navigations=[]
     page.on('request',r=>{if(r.isNavigationRequest())navigations.push(r.url())})
     await page.click('[data-market="'+market+'"]')
     await active(market)
     assert.deepEqual(navigations,[root+'?market='+market])
     await page.close()
     page=await context.newPage()
     await require('./acknowledge.cjs')(page)
     await page.goto(root,{waitUntil:'commit'})
     await active(market)
   }
   await page.evaluate(()=>window.localStorage.setItem('watchdesk.lastMarket','invalid'))
   await page.reload()
   assert.equal(await page.locator('nav a').count(),2)
   assert.deepEqual(errors,[])
   console.log('Market switch and restore passed')
 }finally{server.close();await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
