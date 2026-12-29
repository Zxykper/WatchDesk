// Local stress run. No live quotes, credentials or user profiles.
const {chromium}=require('playwright-core'),{server}=require('../server'),assert=require('node:assert/strict')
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
   await page.addInitScript(()=>{
     localStorage.setItem('watchdesk.guide.1','seen')
     localStorage.setItem('watchdesk.v2',JSON.stringify(['AAPL','MSFT',...Array.from({length:498},(_,i)=>'W'+i)]))
   })
   await page.route('**/api/**',r=>r.fulfill({json:[]}))
   await page.goto('http://127.0.0.1:'+server.address().port+'/?market=us')
   const cdp=await page.context().newCDPSession(page)
   const start=Date.now()
   let loops=0,next=0
   do{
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
       console.log(JSON.stringify({width,loops,seconds:Math.round((Date.now()-start)/1000),heapMiB:+(heap.usedSize/1048576).toFixed(2),...counters,errors:errors.length}))
       next+=30000
     }
     await page.waitForTimeout(850)
   }while(Date.now()-start<minutes*60000+1200)
   assert.deepEqual(errors,[])
 }))
 }finally{await browser.close();server.closeAllConnections();server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
