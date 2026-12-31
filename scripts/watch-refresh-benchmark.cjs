// Isolated Edge profile, synthetic prices. Optional arguments: rounds, checkout directory.
// Five synchronous selections per burst. Measure to the next animation callback,
// not GPU presentation. Heap samples are post-GC and exclude canvas/GPU memory.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {server}=require(require('node:path').resolve(process.argv[3]||__dirname+'/..','server.js'))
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
     const price=12+(++serial%7)/100
     return r.fulfill({json:name.split(',').map(name=>({name,price,time:Date.now(),prev:11}))})
   }
   return r.fulfill({json:[]})
 })
 await require('./acknowledge.cjs')(page)
 await page.goto('http://127.0.0.1:'+server.address().port+'/?market=cn')
 await page.waitForFunction(()=>stock.remote&&!snapshotBusy)
 if(width<=720)await page.click('[data-mobtab="watch"]')
 await page.evaluate(()=>{
   for(let i=1;i<1000;i++)stocks.push({name:(601000+i)+'.SH',data:stock.data.map(b=>({...b})),fetched:Date.now(),status:'fixture',title:'fixture',remote:true})
   renderList()
   const list=document.querySelector('#list')
   window.newRows=0
   new MutationObserver(records=>{for(const record of records)newRows+=record.addedNodes.length}).observe(list,{childList:true})
 })
 const rotation=await page.evaluate(()=>{
   const saved=watchOffset,seen=new Set()
   for(let i=0;i<100;i++){
     const {base,extra,rotationStep}=quoteCoverage()
     if(!base.includes(stock.name)||base.length>30||extra.length>30)throw Error('subscription budget')
     for(const name of [...base,...extra])seen.add(name)
     watchOffset=(watchOffset+rotationStep)%stocks.length
   }
   watchOffset=saved
   return seen.size
 })
 assert.equal(rotation,1000)
 const memory=async()=>{
   await cdp.send('HeapProfiler.collectGarbage')
   const {nodes,jsEventListeners}=await cdp.send('Memory.getDOMCounters')
   return {nodes,listeners:jsEventListeners,heapMB:+((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576).toFixed(2)}
 }
 if(width>720){
   const count=await page.evaluate(()=>{
     window.pinnedMiniName=stock.name
     for(const id of ['watch','miniK','eventBox','alerts','cnBook'])deskWidgets.float(id)
     return document.querySelectorAll('.wdWidget').length
   })
   assert.ok(count>=5)
 }
 const times=[],switches=[],paints=[]
 const profile=process.env.WD_PROFILE==='1'
 if(profile){await cdp.send('Profiler.enable');await cdp.send('Profiler.start')}
 const before=await memory()
 let base
 const checkpoints=[]
 for(let i=0;i<rounds+2;i++){
   const result=await page.evaluate(async i=>{
     const costs=[],begin=performance.now()
     for(let j=0;j<5;j++){
       const item=stocks[(i*5+j+1)%stocks.length],start=performance.now()
       choose(item)
       costs.push(performance.now()-start)
       if(stock!==item||document.querySelector('#list .active')?.item!==item)throw Error('wrong selection')
     }
     await new Promise(requestAnimationFrame)
     const elapsed=performance.now()-begin
     const label=document.querySelector('#miniKPanel strong')
     if(label&&!label.textContent.includes(window.pinnedMiniName))throw Error('mini K followed main selection')
     return {costs,elapsed}
   },i)
   switches.push(...result.costs)
   paints.push(result.elapsed)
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
   if(i>1&&(i-1)%100===0)checkpoints.push({round:i-1,...await memory()})
   if(i>=2)times.push(ms)
 }
 if(profile){
   const {profile:p}=await cdp.send('Profiler.stop')
   const counts={}
   for(const n of p.nodes){
     const f=n.callFrame,k=f.functionName+' '+f.url.split('/').pop()+':'+(f.lineNumber+1)
     counts[k]=(counts[k]||0)+n.hitCount
   }
   console.log(Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,10))
 }
 paints.sort((a,b)=>a-b)
 switches.sort((a,b)=>a-b)
 const end=await memory(),newRows=await page.evaluate(()=>window.newRows)
 const scroller=await page.evaluate(()=>window.scroller)
 times.sort((a,b)=>a-b)
 console.log(JSON.stringify({width,rounds,burstToFrame:paints[Math.floor(paints.length/2)],switchMedian:switches[Math.floor(switches.length*.5)],switchP95:switches[Math.floor(switches.length*.95)],scroller,before,base,checkpoints,end,newRows,medianFrame:times[Math.floor(rounds/2)],p95Frame:times[Math.floor(rounds*.95)]}))
 assert.ok(end.listeners<=base.listeners+10,'listener growth')
 assert.equal(newRows,0,'A quote refresh rebuilt watchlist rows')
 await page.evaluate(async()=>{
   const q=document.querySelector('#watchTerm')
   q.value='601998';q.oninput()
   const matches=document.querySelectorAll('#list .row:not([hidden])')
   if(matches.length!==1||matches[0].item.name!=='601998.SH'||!matches[0].offsetHeight)throw Error('watch filter')
   q.value='';q.oninput()
   const rows=document.querySelectorAll('#list .row'),dataTransfer=new DataTransfer()
   const source=rows[999],target=rows[1]
   source.querySelector('b').click()
   if(stock!==source.item)throw Error('watch selection')
   for(const type of ['dragstart','dragover','drop']){
     const row=type==='dragstart'?source:target
     row.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer}))
   }
   if(document.querySelectorAll('#list .row')[1].item!==source.item)throw Error('watch reorder')
   document.querySelector('#watchHead [data-field=symbol]').click()
   const items=[...document.querySelectorAll('#list .row')].map(row=>row.item.name)
   if(items.length!==1000||new Set(items).size!==1000||items[0]!=='601999.SH')throw Error('watch sort '+items[0])
   if(innerWidth>720){
     deskWidgets.dockTo('watch','bottom')
     await new Promise(requestAnimationFrame)
     deskWidgets.float('watch')
     deskWidgets.reset()
     if(document.querySelectorAll('.wdWidget').length)throw Error('widget teardown')
   }
 })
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
