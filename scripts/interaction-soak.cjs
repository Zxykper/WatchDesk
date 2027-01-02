// Local stress run. No live quotes, credentials or user profiles.
const {chromium}=require('playwright-core'),{server}=require('../server'),assert=require('node:assert/strict')
const heavy=process.argv.includes('--heavy')
const minutes=Number(process.argv[2]||10)
async function run(){
 const browser=await chromium.launch({channel:'msedge'})
 server.listen(0,'127.0.0.1')
 await require('node:events').once(server,'listening')
 try{
 await Promise.all([390,1366].map(async width=>{
   const page=await browser.newPage({viewport:{width,height:800},serviceWorkers:'block'})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await require('./acknowledge.cjs')(page)
   await page.addInitScript(heavy=>{
     localStorage.setItem('watchdesk.guide.1','seen')
     const symbol=i=>'W'+String.fromCharCode(65+Math.floor(i/676),65+Math.floor(i/26)%26,65+i%26)
     const names=Array.from({length:heavy?998:498},(_,i)=>heavy?symbol(i):'W'+i)
     localStorage.setItem('watchdesk.v2',JSON.stringify(['AAPL','MSFT',...names]))
   },heavy)
   const data=Array.from({length:120},(_,i)=>({date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),o:10,h:12,l:9,c:11,v:500}))
   await page.route('**/api/**',r=>{
     const u=new URL(r.request().url()),name=u.searchParams.get('q')
     if(heavy&&u.pathname.endsWith('/history'))return r.fulfill({json:{name,title:name,data,status:'fixture',fetched:Date.now()}})
     return r.fulfill({json:[]})
   })
   await page.goto('http://127.0.0.1:'+server.address().port+'/?market=us')
   if(heavy){
     await page.waitForFunction(()=>stocks.length===1000,null,{timeout:120000})
     if(width>720)for(const type of ['chart','watch']){
       await page.evaluate(()=>document.querySelector('#windowsOpen').click())
       const pop=page.waitForEvent('popup')
       await page.click('[data-pop='+type+']')
       const child=await pop
       child.on('pageerror',e=>errors.push(e.message))
       await child.waitForSelector('header')
     }
     if(width>720&&process.argv.includes('--quad')){
       await page.evaluate(()=>{
         const layout=document.getElementById('layout')
         layout.value='4';layout.dispatchEvent(new Event('change'))
       })
       await page.waitForFunction(()=>document.querySelectorAll('#boards .tile').length===3)
     }
     console.log(width,'loaded',await page.evaluate(()=>stocks.length),'stocks',page.context().pages().length,'pages')
   }
   const cdp=await page.context().newCDPSession(page)
   const start=Date.now()
   let loops=0,next=0
   const switches=[]
   do{
     if(heavy)switches.push(await page.evaluate(i=>{
       const t=performance.now();choose(stocks[i%stocks.length]);return performance.now()-t
     },loops))
     await page.evaluate(()=>{
       const d=document.querySelector('dialog[open]')
       if(d) d.close()
       document.querySelector('#cloudOpen').click()
     })
     await page.waitForSelector('#cloudPanel[open]',{timeout:5000})
     await page.click('#cloudClose',{timeout:5000})
     loops++
     if(Date.now()>=start+next){
       await cdp.send('HeapProfiler.collectGarbage')
       const heap=await cdp.send('Runtime.getHeapUsage')
       const counters=await cdp.send('Memory.getDOMCounters')
       console.log(JSON.stringify({width,loops,switchP95ms:heavy?+switches.slice().sort((a,b)=>a-b)[Math.ceil(switches.length*.95)-1].toFixed(1):null,seconds:Math.round((Date.now()-start)/1000),heapMiB:+(heap.usedSize/1048576).toFixed(2),...counters,errors:errors.length}))
       next+=30000
     }
     await page.waitForTimeout(850)
   }while(Date.now()-start<minutes*60000+1200)
   assert.deepEqual(errors,[])
 }))
 }finally{await browser.close();server.closeAllConnections();server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
