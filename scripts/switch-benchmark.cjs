// Isolated synthetic history, fixed delays. Optional path selects another checkout.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const {server}=require(require('node:path').resolve(process.argv[2]||__dirname+'/..','server.js'))
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1');await require('node:events').once(server,'listening')
   const page=await browser.newPage({viewport:{width:1440,height:900}})
   const names=Array.from({length:24},(_,i)=>'TEST'+i),errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.addInitScript(list=>{
     localStorage.setItem('watchdesk.guide.1','seen')
     localStorage.setItem('watchdesk.v2',JSON.stringify(list))
   },names)
   const data=Array.from({length:120},(_,i)=>({date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),o:10,c:11,h:12,l:9,v:120}))
   let active=0,peak=0
   await page.route('**/api/**',async route=>{
     const u=new URL(route.request().url())
     if(!u.pathname.endsWith('/history'))return route.abort()
     const name=u.searchParams.get('q')
     peak=Math.max(peak,++active)
     await new Promise(done=>setTimeout(done,40+Number(name.slice(4))%3*15))
     active--
     await route.fulfill({json:{name,title:name,data,fetched:Date.now(),status:'fixture'}})
   })
   const start=Date.now()
   await require('./acknowledge.cjs')(page)
   await page.goto('http://127.0.0.1:'+server.address().port+'/?market=us')
   await page.waitForFunction(()=>stock.name==='TEST0')
   const first=Date.now()-start
   await page.waitForFunction(()=>stocks.length===24&&document.querySelectorAll('#list .row').length===24)
   const all=Date.now()-start
   assert.deepEqual(await page.evaluate(()=>stocks.map(s=>s.name)),names)
   const ms=await page.evaluate(()=>{
     for(let i=0;i<300;i++)stocks.push({...stocks[0],name:'EX'+i})
     renderList()
     const times=[]
     for(let i=1;i<=20;i++){
       const t=performance.now()
       choose(stocks[i])
       if(document.querySelector('#list .active')?.item!==stocks[i])throw Error('wrong selection')
       times.push(performance.now()-t)
     }
     return times.sort((a,b)=>a-b)[10]
   })
   assert.deepEqual(errors,[])
   console.log({first,all,peak,switchMedian:ms})
 }finally{await browser.close();server.closeAllConnections();server.close()}
})()
