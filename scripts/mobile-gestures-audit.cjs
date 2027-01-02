const {chromium}=require('playwright-core')
const {server}=require('../server')
const assert=require('node:assert/strict')
const {once}=require('node:events')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1')
   await once(server,'listening')
   for(const market of ['us','cn']){
     const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'})
     const errors=[]
     page.on('pageerror',e=>errors.push(e.message))
     page.setDefaultTimeout(4500)
     const cn=market==='cn',list=cn?['600519.SH','000001.SZ']:['AAPL','MSFT']
     await page.addInitScript(({cn,list})=>{
       localStorage.setItem((cn?'cn:':'')+'watchdesk.v2',JSON.stringify(list))
       if(!cn)localStorage.setItem('watchdesk.lang','en')
       localStorage.setItem('watchdesk.guide.1','seen')
     },{cn,list})
     let reads=0
     const data=Array.from({length:320},(_,i)=>({date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),o:10,h:12,l:9,c:11,v:500}))
     await page.route('**/api/**',r=>{
       const u=new URL(r.request().url()),name=u.searchParams.get('q')
       if(u.pathname.endsWith('/history'))reads++
       if(u.pathname.endsWith('/history'))return r.fulfill({json:{name,title:name,data,status:'fixture',fetched:Date.now()}})
       if(u.pathname.endsWith('/overview'))return r.fulfill({json:{rows:[{symbol:'SPY',title:'ETF',price:10,change:2,day:'2026-01-01'}]}})
       if(u.pathname.endsWith('/search'))return r.fulfill({json:[{name:'000001.SH',title:'上证指数'}]})
       if(name==='000001.SH')return r.fulfill({json:[{name,price:10,prev:9,time:Date.now()}]})
       return r.fulfill({json:[]})
     })
     await require('./acknowledge.cjs')(page)
     await page.goto('http://127.0.0.1:'+server.address().port+'/?market='+market)
     await page.waitForFunction(()=>stocks.length===2)
     await page.waitForFunction(()=>stock.remote&&document.body.dataset.mobTab==='chart'&&cv.clientHeight>100)
     const header=await page.evaluate(()=>{
       const buttons=[...document.querySelectorAll('#periods button')].filter(b=>b.offsetWidth)
       return {title:document.querySelector('#name').textContent,code:stock.name,
         clipped:buttons.filter(b=>b.scrollWidth>b.clientWidth+1).map(b=>b.textContent)}
     })
     assert.equal(header.title,header.code)
     assert.deepEqual(header.clipped,[])
     const cdp=await page.context().newCDPSession(page)
     const y=await page.evaluate(()=>cv.getBoundingClientRect().top+cv.clientHeight*.35)
     const touch=(type,...xs)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:xs.map((x,id)=>({id:id+1,x,y}))})
     const swipe=async(a,b)=>{
       await touch('touchStart',a)
       await touch('touchMove',b)
       await touch('touchEnd')
     }
     await swipe(265,95)
     await page.waitForFunction(n=>stock.name===n,list[1])
     await swipe(95,265)
     await page.waitForFunction(n=>stock.name===n,list[0])
     await touch('touchStart',120)
     await page.waitForTimeout(460)
     await touch('touchMove',194)
     await touch('touchEnd')
     assert.ok(await page.evaluate(()=>heldCursor&&hover.x>160&&end===rows.length))
     await page.touchscreen.tap(120,y)
     assert.ok(await page.evaluate(()=>!heldCursor&&!hover))
     await touch('touchStart',92)
     await touch('touchMove',110)
     await page.waitForTimeout(300)
     await touch('touchMove',250)
     await touch('touchEnd')
     assert.ok(await page.evaluate(()=>end<rows.length))
     await swipe(90,250)
     const before=await page.evaluate(()=>count)
     await touch('touchStart',120,210)
     await touch('touchMove',80,270)
     await touch('touchEnd')
     assert.ok(await page.evaluate(n=>count<n,before))
     assert.equal(await page.evaluate(()=>stock.name),list[0])
     await touch('touchStart',120)
     await touch('touchCancel')
     await page.waitForTimeout(410)
     assert.ok(await page.evaluate(()=>!heldCursor&&!touchPts.size&&!drag))
     const prior=reads
     await page.evaluate(()=>{
       Object.defineProperty(navigator,'connection',{value:{effectiveType:'2g'},configurable:true})
       dispatchEvent(new Event('offline'))
       dispatchEvent(new Event('online'))
       dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
       dispatchEvent(new Event('online'))
     })
     await page.waitForTimeout(1100)
     assert.equal(reads-prior,1)
     assert.ok(await page.evaluate(()=>mobileConstrained()&&savingPower()))
     if(!cn){
       await page.evaluate(()=>{
         window.streams=[]
         window.EventSource=class{constructor(){this.readyState=1;streams.push(this)}close(){this.readyState=2}}
         subscribed='';subscribe()
         Object.defineProperty(document,'hidden',{configurable:true,value:true})
         document.dispatchEvent(new Event('visibilitychange'))
       })
       assert.ok(await page.evaluate(()=>streams.length===1&&streams[0].readyState===2))
       await page.evaluate(()=>{
         delete document.hidden
         document.dispatchEvent(new Event('visibilitychange'))
         dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
       })
       await page.waitForFunction(()=>streams.length===2)
       await page.waitForTimeout(500)
       assert.ok(await page.evaluate(()=>streams.length===2&&streams[1].readyState===1))
     }
     await require('./pro-checks.cjs')(page,true)
     assert.deepEqual(errors,[])
     await page.close()
     console.log(market,'mobile chart gestures and recovery OK')
   }
 }finally{await browser.close();server.close();server.closeAllConnections()}
})().catch(e=>{console.error(e);process.exitCode=1})
