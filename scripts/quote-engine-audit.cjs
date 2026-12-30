// Exercise the shared browser/PWA loader without any live market traffic.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {server}=require('../server')

async function check(browser,market,width){
 const page=await browser.newPage({viewport:{width,height:width===1024?600:800}})
 page.setDefaultTimeout(6000)
 const errors=[],cn=market==='cn',names=cn?['600519.SH','000001.SZ']:['AAPL','MSFT']
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(({names,cn,width})=>{
   if(width===320||width===1024)window.localStorage.setItem('watchdesk.lang','en')
   window.localStorage.setItem('watchdesk.guide.1','seen')
   window.localStorage.setItem((cn?'cn:':'')+'watchdesk.v2',JSON.stringify(names))
 },{names,cn,width})
 const data=Array.from({length:80},(_,i)=>({date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),o:10,h:12,l:9,c:11,v:100}))
 const calls=[]
 let delay=false,release,failOnce=true
 const gate=new Promise(resolve=>release=resolve)
 await page.route('**/api/**',async r=>{
   const u=new URL(r.request().url())
   if(u.pathname==='/api/quote-health')return r.fulfill({json:[
     {id:cn?'cn-east-day':'us-yahoo1',ok:false,ms:1725,p50:100,p95:148,maxMs:148,total:4,failed:2,avg:124,cooldown:22,score:37,lag:106},
     {id:cn?'cn-tencent-day':'us-yahoo2',ok:true,ms:65,total:8,failed:0,avg:72,cooldown:0}
   ]})
   if(!u.pathname.endsWith('/history'))return r.fulfill({json:[]})
   const name=u.searchParams.get('q')
   calls.push(name)
   if(name===names[0]&&failOnce){failOnce=false
     return r.fulfill({status:502,contentType:'text/html',body:'bad gateway'})}
   if(delay&&name===names[0])await gate
   const series=names.includes(name)?data.filter(row=>row.date!=='2025-01-14'):data
   return r.fulfill({json:{name,title:name,data:series,status:'fixture',fetched:Date.now()}})
 })
 await require('./acknowledge.cjs')(page)
 await page.goto('http://127.0.0.1:'+server.address().port+'/?market='+market)
 await page.waitForFunction(n=>stock.name===n&&stocks.length===2,names[0])
 assert.equal(calls.filter(n=>n===names[0]).length,2)
 calls.length=0
 const isolated=await page.evaluate(async name=>{
   const [first,second]=await Promise.all([api('history?q='+name+'&refresh=1'),api('history?refresh=1&q='+name)])
   first.data[0].c=42
   return second.data[0].c
 },names[0])
 assert.equal(isolated,11)
 assert.equal(calls.length,1)
 delay=true
 await page.evaluate(names=>{
   window.lateRead=load(names[0],true)
   choose(stocks.find(item=>item.name===names[1]))
 },names)
 release()
 await page.evaluate(()=>window.lateRead)
 assert.equal(await page.evaluate(()=>stock.name),names[1])
 calls.length=0
 await page.evaluate(()=>{
   stock.fetched=1
   document.dispatchEvent(new Event('visibilitychange'))
   document.dispatchEvent(new Event('visibilitychange'))
 })
 await page.waitForFunction(()=>stock.fetched>1)
 assert.deepEqual(calls,[names[1]])
 // A network transition must refresh the active chart without reloading healthy peers.
 calls.length=0
 await page.context().setOffline(true)
 await page.waitForFunction(()=>!navigator.onLine)
 await page.evaluate(()=>{stock.fetched=1})
 await page.context().setOffline(false)
 await page.waitForFunction(()=>navigator.onLine&&stock.fetched>1)
 assert.deepEqual(calls,[names[1]])
 assert.equal(await page.evaluate(()=>stock.name),names[1])
 await page.click('#qualityBtn')
 assert.equal(await page.isVisible('#mobilePower'),width<=720)
 if(width<=720){
   await page.check('#mobilePower')
   assert.ok(await page.evaluate(()=>savingPower()&&window.localStorage.getItem('watchdesk.mobilePower.v1')==='on'))
   await page.uncheck('#mobilePower')
 }
 assert.ok(await page.innerText('#exchangeSchedule'))
 await page.click('#sourceHealth summary')
 await page.waitForSelector('#sourceRows [data-warn=true]')
 assert.match(await page.innerText('#sourceRows'),/1725 ms/)
 assert.match(await page.innerText('#sourceRows'),/P50 100 .*P95 148/)
 assert.match(await page.innerText('#sourceRows'),/37\/100.*106 s/)
 assert.equal(await page.locator('#sourceRows>div').count(),2)
 await page.click('#checkHistory')
 await page.waitForSelector('#historyDates')
 assert.equal(await page.innerText('#historyDates'),'2025-01-14')
 assert.equal(await page.evaluate(()=>stock.data.length),79)
 assert.equal(await page.evaluate(()=>document.querySelector('#qualityPanel .qualityGrid').scrollWidth<=document.querySelector('#qualityPanel .qualityGrid').clientWidth+1),true)
 await page.click('#qualityClose')
 const queue=await page.evaluate(async()=>{
   // Measure this burst only after the initial chart and thumbnails have settled.
   const deadline=performance.now()+5000
   while(activeQuotes||quoteQueue.length||snapshotBusy){
     if(performance.now()>deadline)throw Error('Quote queue did not drain')
     await new Promise(requestAnimationFrame)
   }
   const jobs=Array.from({length:9},(_,i)=>api('reports?q=QUEUE'+i))
   const before=activeQuotes
   jobs.push(api('reports?q=QUEUE8',undefined,2))
   const during=activeQuotes,waiting=quoteQueue.filter(t=>t.key.includes('QUEUE')).length
   await Promise.all(jobs)
   return {before,during,waiting}
 })
 assert.deepEqual(queue,{before:4,during:5,waiting:4})
 const burst=await page.evaluate(async()=>{
   const name=stock.name,target=tickCells.get(name),cell=target.cell
   let paints=0
   const old=dashboard.paintTick
   dashboard.paintTick=(...args)=>{if(args[0]===cell)paints++;old(...args)}
   try{
     for(let i=0;i<2000;i++){
       ticks.set(name,{name,price:12+i,prev:11,time:Date.now()})
       scheduleTickCell(name)
     }
     await new Promise(requestAnimationFrame)
     const result=[paints,cell.textContent,dirtyTicks.size]
     pruneTicks(new Set())
     result.push(cell.textContent===fmt(stock.data.at(-1).c),cell.classList.contains('dailyRef'))
     return result
   }finally{dashboard.paintTick=old}
 })
 assert.deepEqual(burst,[1,'2011.00',0,true,true])
 const coverage=await page.evaluate(()=>{
   const length=stocks.length,original=positionRisk.names
   const slot=document.createElement('div')
   const name=i=>chinaMarket?(601000+i)+'.SH':'TEST'+i
   try{
     for(let i=0;i<80;i++)stocks.push({name:name(i),remote:true})
     positionRisk.names=()=>[name(79)]
     slot.dayTrend={name:name(70)}
     document.body.append(slot);visibleWatch.add(slot)
     const {base,extra,missing}=quoteCoverage()
     return [base.length,base[0]===stock.name,base.includes(name(70)),[...base,...extra].includes(name(79)),missing.length]
   }finally{
     positionRisk.names=original;visibleWatch.delete(slot);slot.remove();stocks.length=length
   }
 })
 assert.deepEqual(coverage,[30,true,true,true,0])
 if(cn){
   const waiting=Promise.withResolvers()
   await page.route('**/snapshot?*',async r=>{
     await waiting.promise
     await r.fulfill({json:[]})
   })
   try{
     await page.evaluate(()=>queueSnapshot())
     await page.waitForFunction(()=>!!activeSnapshot)
     assert.ok(await page.evaluate(()=>{
       const id=snapshotId
       for(let i=0;i<50;i++)queueSnapshot()
       return snapshotId===id
     }))
   }finally{waiting.resolve()}
 }
 await page.waitForFunction(()=>!snapshotBusy&&!quoteRequests.size&&!activeQuotes&&!quoteQueue.length)
 assert.deepEqual(errors,[])
 await page.close()
 console.log(market,width,'passed')
}
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1')
   await once(server,'listening')
   for(const market of ['cn','us'])for(const width of [320,390,1024,1366])await check(browser,market,width)
 }finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
