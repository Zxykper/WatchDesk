const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {server}=require('../server')
const {once}=require('node:events')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1')
   await once(server,'listening')
   const page=await browser.newPage()
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.addInitScript(()=>{
     window.localStorage.setItem('watchdesk.guide.1','seen')
     window.localStorage.setItem('watchdesk.v2','["AAA","BBB","CCC"]')
     Object.defineProperty(navigator,'onLine',{get:()=>!sessionStorage.offline})
   })
   let slow=true,release,price=12
   const gate=new Promise(resolve=>release=resolve)
   await page.route('**/api/**',async r=>{
     const url=new URL(r.request().url())
     if(url.pathname!=='/api/history')return r.abort()
     const name=url.searchParams.get('q')
     if(slow&&name==='AAA')await gate
     const data=Array.from({length:200},(_,i)=>({date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),o:10,h:25,l:8,c:price,v:500}))
     await r.fulfill({json:{name,title:name,data,status:'fixture',fetched:Date.now()}})
   })
   const wait=fn=>page.waitForFunction(fn,null,{timeout:8000})
   await require('./acknowledge.cjs')(page)
   await page.goto('http://127.0.0.1:'+server.address().port+'/?market=us')
   await wait(()=>stock.remote)
   const first=await page.evaluate(()=>stock.name)
   assert.notEqual(first,'AAA')
   slow=false;release()
   await wait(()=>stocks.length===3)
   assert.equal(await page.evaluate(()=>stock.name),first)
   await wait(async()=>!!(await dailyCache.read(stock.name)))
   const anchor=await page.evaluate(()=>{
     count=50;end=102;draw();deskTools.saveLayout()
     sessionStorage.offline='yes'
     return rows[end-1].date
   })
   await page.reload()
   await wait(()=>typeof stocks!=='undefined'&&stocks.length===3&&stock.localDaily)
   assert.deepEqual(await page.evaluate(()=>[stock.name,rows[end-1].date,count,document.querySelector('#dailyBoot').hidden]),[first,anchor,50,true])
   price=21
   await page.evaluate(()=>{delete sessionStorage.offline;window.dispatchEvent(new Event('online'))})
   await wait(()=>stocks.every(s=>!s.localDaily&&s.data.at(-1).c===21))
   assert.equal(await page.evaluate(()=>rows[end-1].date),anchor)
   await page.evaluate(()=>cacheInfo(true))
   assert.equal(await page.evaluate(async()=>!!await dailyCache.read(stock.name)),false)
   await page.evaluate(()=>{sessionStorage.offline='yes'})
   await page.reload()
   await wait(()=>document.querySelector('#bootRetry')?.hidden===false)
   assert.equal(await page.evaluate(()=>document.querySelector('#name').textContent),'等待行情')
   await page.evaluate(()=>{delete sessionStorage.offline;window.dispatchEvent(new Event('online'))})
   await wait(()=>stocks.length===3&&stock.remote)
   const result=await page.evaluate(async()=>{
     const initial=dailyCache.limit()
     localStorage.setItem('watchdesk.dailyMB','8')
     await dailyCache.prune(true)
     const write=i=>dailyCache.save({name:'T'+i,data:[{date:'2026-01-01'}],padding:'x'.repeat(1048576)})
     for(let i=0;i<7;i++)await write(i)
     await write(6)
     const before=!!await dailyCache.read('T0')
     const usage=await write(7)
     const oldest=!!await dailyCache.read('T0')
     await write(8)
     return [initial,before,usage,oldest,!!await dailyCache.read('T1'),!!await dailyCache.read('T8')]
   })
   assert.deepEqual(result,[1024,true,'7 只 · 7.0 MB',false,false,true])
   const afterExpiry=await page.evaluate(async()=>{
     const db=await new Promise(resolve=>{
       const req=indexedDB.open('watchdesk-daily-'+currentMarket)
       req.onsuccess=()=>resolve(req.result)
     })
     const tx=db.transaction('days','readwrite'),store=tx.objectStore('days')
     const req=store.get('usage')
     req.onsuccess=()=>{
       store.put({at:Date.now()-8*86400000,bytes:3000000},'expired')
       store.put({used:req.result.used+3000000,count:req.result.count+1},'usage')
     }
     db.close()
     return [await dailyCache.prune(),await dailyCache.prune(),!!await dailyCache.read('T8')]
   })
   assert.deepEqual(afterExpiry,['7 只 · 7.0 MB','7 只 · 7.0 MB',true])
   assert.deepEqual(errors,[])
   console.log('Slow primary, offline daily cache, viewport, reconnect and clear passed')
 }finally{await browser.close();server.closeAllConnections();server.close()}
})()
