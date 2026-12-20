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
   if(!url.pathname.endsWith('/history'))return route.abort()
   requests.push(url)
   return route.fulfill({json:{name:url.searchParams.get('q'),data,status:'fixture',fetched:Date.now()}})
 })
 const names=()=>requests.map(u=>u.searchParams.get('q'))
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
