// Hold the chart bundle until history has started. No live quote requests.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {server}=require('../server')
const {once}=require('node:events')

async function check(browser,market){
 const cn=market==='cn'
 const list=cn?['600519.SH','000001.SZ','920001.BJ','601398.SH']:['AAPL','MSFT','SPY','NVDA']
 const page=await browser.newPage()
 const errors=[],requests=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(({cn,list})=>{
   const put=(key,value)=>window.localStorage.setItem((cn?'cn:':'')+key,JSON.stringify(value))
   put('watchdesk.v2',list)
   put('wd5.layout',{name:list[3]})
   put('watchdesk.sources',{day:'tencent'})
   if(!cn)window.localStorage.setItem('watchdesk.feed','futu')
 },{cn,list})
 let resume
 const gate=new Promise(resolve=>resume=resolve)
 // Model a still-running server with the old asset allowlist.
 await page.route('**/startup.js',route=>route.fulfill({status:404,body:'Not found'}))
 await page.route('**/app.js',async route=>{await gate;await route.continue()})
 const data=Array.from({length:100},(_,i)=>({date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),o:10,h:12,l:9,c:11,v:100}))
 await page.route('**/api/**',route=>{
   const url=new URL(route.request().url())
   if(url.pathname.endsWith('/search'))return route.fulfill({json:[{name:list[0],title:'贵州茅台'}]})
   if(url.pathname.endsWith('/catalog'))return route.fulfill({json:[{name:list[0],fetched:123,last:'2026-01-01',bytes:2048}]})
   if(!url.pathname.endsWith('/history'))return route.abort()
   requests.push(url)
   return route.fulfill({json:{name:url.searchParams.get('q'),title:cn&&url.searchParams.get('q')===list[0]?'XD贵州茅':'测试',data,status:'fixture',fetched:Date.now()}})
 })
 const names=()=>requests.map(u=>u.searchParams.get('q'))
 await require('./acknowledge.cjs')(page)
 await page.goto('http://127.0.0.1:'+server.address().port+'/?market='+market,{waitUntil:'commit'})
 try{
   await page.waitForFunction(()=>typeof startupWatch!=='undefined'&&startupWatch.pending.size===3&&!quoteRequests.size,null,{timeout:5000})
   assert.equal(await page.evaluate(()=>document.readyState),'loading')
   assert.deepEqual(names().sort(),[list[3],list[0],list[1]].sort())
   for(const u of requests){
     assert.equal(u.pathname,cn?'/api/cn/history':'/api/opend/history')
     if(cn){
       assert.equal(u.searchParams.get('prefer'),'tencent')
       assert.equal(u.searchParams.has('repair'),u.searchParams.get('q')===list[3])
     }
   }
 }finally{resume()}
 await page.waitForFunction(()=>typeof stocks!=='undefined'&&stocks.length===4,null,{timeout:5000})
 assert.equal(await page.evaluate(()=>stock.name),list[3])
 assert.deepEqual(names().sort(),list.slice().sort())
 await page.reload({waitUntil:'commit'})
 await page.waitForFunction(()=>typeof stocks!=='undefined'&&stocks.length===4&&stock.remote,null,{timeout:8000})
 assert.equal(await page.evaluate(()=>currentMarket),market)
 assert.deepEqual(await page.evaluate(()=>stocks.map(s=>s.name).sort()),list.slice().sort())
 if(cn){
   await page.waitForFunction(()=>stocks.find(s=>s.name==='600519.SH')?.title==='贵州茅台')
   const labels=await page.evaluate(()=>{
     const item=stocks.find(s=>s.name==='600519.SH')
     choose(item)
     const badge=()=>document.querySelector('#stockIdentity .exBadge')?.textContent
     const result=[badge()||'',document.querySelector('#name').firstChild.textContent]
     item.exDay=etStamp(Date.now()).slice(0,10)
     for(const code of ['XD','XR','DR']){
       item.exCode=code
       quoteStatus();renderList()
       result.push(badge(),document.querySelector('#list .active .exBadge')?.textContent)
     }
     return result
   })
   assert.deepEqual(labels,['','贵州茅台','XD 除息','XD','XR 除权','XR','DR 除权除息','DR'])
   await page.evaluate(()=>document.querySelector('#qualityBtn').click())
   await page.waitForFunction(()=>document.querySelector('#scanUsage').textContent.includes('2.0 KB'))
   await page.evaluate(()=>{
     document.querySelector('#dailySettings').open=true
     document.querySelector('#dailyLimit').value='custom'
     document.querySelector('#dailyLimit').dispatchEvent(new Event('change'))
     document.querySelector('#dailyMB').value='300'
     document.querySelector('#dailyApply').click()
     document.querySelector('#dailyClear').click()
     document.querySelector('#scanManage').click()
   })
   assert.equal(await page.evaluate(()=>dailyCache.limit()),300)
   await page.waitForSelector('#dbRows tbody button')
   page.once('dialog',box=>box.dismiss())
   await page.locator('#dbRows button').last().click()
   assert.equal(await page.locator('#dbRows tbody tr').count(),1)
 }
 assert.deepEqual(errors,[])
 await page.close()
 console.log(market,'early history, preferred symbol, source and deduplication passed')
}
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1')
   await once(server,'listening')
   for(const m of ['cn','us'])await check(browser,m)
 }finally{await browser.close();server.closeAllConnections();server.close()}
})()
