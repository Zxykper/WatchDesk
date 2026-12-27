// Isolated Edge profile, synthetic prices. Pass a cycle count for a longer soak.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {server}=require('../server')
const rounds=Number(process.argv[2]||12)
assert.ok(Number.isInteger(rounds)&&rounds>=3&&rounds<=100000)
async function run(browser,width){
 const page=await browser.newPage({viewport:{width,height:800}})
 const cdp=await page.context().newCDPSession(page),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('watchdesk.guide.1','seen')
   localStorage.setItem('cn:watchdesk.v2','["600519.SH"]')
 })
 const data=Array.from({length:80},(_,i)=>({date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),o:10,h:12,l:9,c:11,v:100}))
 let serial=0
 await page.route('**/api/**',r=>{
   const u=new URL(r.request().url()),name=u.searchParams.get('q')
   if(u.pathname.endsWith('/history'))return r.fulfill({json:{name,title:name,data,status:'fixture',fetched:Date.now()}})
   if(u.pathname.endsWith('/snapshot')){
     const price=12+(++serial%7)
     return r.fulfill({json:name.split(',').map(name=>({name,price,time:Date.now(),prev:11}))})
   }
   return r.fulfill({json:[]})
 })
 await require('./acknowledge.cjs')(page)
 await page.goto('http://127.0.0.1:'+server.address().port+'/?market=cn')
 await page.waitForFunction(()=>stock.remote&&!snapshotBusy)
 if(width<=720)await page.click('[data-mobtab="watch"]')
 await page.evaluate(()=>{
   for(let i=1;i<1000;i++)stocks.push({name:(601000+i)+'.SH',data:stock.data,title:'fixture',remote:true})
   renderList()
   const list=document.querySelector('#list')
   window.newRows=0
   new MutationObserver(records=>{for(const record of records)newRows+=record.addedNodes.length}).observe(list,{childList:true})
 })
 const memory=async()=>{
   await cdp.send('HeapProfiler.collectGarbage')
   const {nodes,jsEventListeners}=await cdp.send('Memory.getDOMCounters')
   return {nodes,listeners:jsEventListeners,heapMB:+((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576).toFixed(2)}
 }
 const times=[]
 let base
 for(let i=0;i<rounds+2;i++){
   const ms=await page.evaluate(async()=>{
     queueSnapshot()
     const limit=performance.now()+10000
   while(snapshotBusy){
     if(performance.now()>limit)throw Error('Snapshot stalled')
     await new Promise(requestAnimationFrame)
   }
     const target=tickCells.get(stock.name)
     if(!target||target.cell.textContent!==fmt(ticks.get(stock.name)?.price))throw Error('stale quote')
     const start=performance.now()
     let list=document.querySelector('#list')
     while(list&&!(list.clientHeight>0&&list.scrollHeight>list.clientHeight&&/auto|scroll/.test(getComputedStyle(list).overflowY)))list=list.parentElement
     if(!list)throw Error('Missing scroll range')
     window.scroller=list.id
     list.scrollTop=list.scrollTop?0:list.scrollHeight
     await new Promise(requestAnimationFrame)
     return performance.now()-start
   })
   if(i===1)base=await memory()
   if(i>=2)times.push(ms)
 }
 const end=await memory(),newRows=await page.evaluate(()=>window.newRows)
 const scroller=await page.evaluate(()=>window.scroller)
 times.sort((a,b)=>a-b)
 console.log(JSON.stringify({width,rounds,scroller,base,end,newRows,medianFrame:times[Math.floor(rounds/2)],p95Frame:times[Math.floor(rounds*.95)]}))
 assert.equal(newRows,0,'A quote refresh rebuilt watchlist rows')
 assert.deepEqual(errors,[])
 await page.close()
}
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1')
   await require('events').once(server,'listening')
   for(const width of [390,1366])await run(browser,width)
 }finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
