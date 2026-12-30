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
     const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,isMobile:true,serviceWorkers:'block'})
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
     await page.waitForFunction(()=>stock.remote&&cv.clientHeight>100)

     const panes=()=>page.evaluate(()=>({
       watch:watchModule.offsetHeight,book:cnBook.offsetHeight,signals:eventBox.offsetHeight,
       grips:watchSidebar.querySelectorAll('.wdSideSplit').length,
       free:watchSidebar.scrollHeight-watchSidebar.clientHeight
     }))
     const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))
     const ready=async()=>{
       await page.waitForFunction(()=>stock.remote&&stocks.length===2)
       await page.evaluate(()=>{
         document.querySelector('#downloadLater')?.click()
         eventBox.hidden=false
       })
       await settle()
     }
     const grip=page.locator('#watchSidebar>.wdSideSplit')
     const drag=async(n,dy)=>{
       const rect=await grip.nth(n).boundingBox()
       const x=rect.x+rect.width/2,y=rect.y+rect.height/2
       await page.mouse.move(x,y)
       await page.mouse.down()
       await page.mouse.move(x,y+dy,{steps:6})
       await page.mouse.up()
       await settle()
     }
     await ready()
     const original=await panes()
     assert.equal(original.grips,cn?2:1)
     await drag(0,115)
     const sized=await panes()
     assert.ok(Math.abs(sized.watch-original.watch-115)<=3,JSON.stringify({sized,original}))
     if(cn){
       await drag(1,95)
       assert.ok((await panes()).book>=sized.book+90)
     }
     const saved=await panes()
     await page.evaluate(()=>window.snapshotTest=deskWidgets.snapshot())
     await grip.first().dblclick()
     await settle()
     assert.ok(Math.abs((await panes()).watch-original.watch)<3)
     await page.evaluate(()=>deskWidgets.apply(snapshotTest))
     await ready()
     assert.ok(Math.abs((await panes()).watch-saved.watch)<3)
     await page.reload()
     await ready()
     assert.ok(Math.abs((await panes()).watch-saved.watch)<3)
     await page.click('.wdSignalFold')
     if(cn)await page.click('#cnBook summary .wdInlineTitle')
     await settle()
     assert.equal((await panes()).grips,0)
     assert.ok((await panes()).watch>saved.watch+50)
     await page.reload()
     await ready()
     assert.equal((await panes()).grips,0)
     await page.setViewportSize({width:720,height:800})
     await settle()
     assert.equal(await page.locator('.wdSideSplit:visible,.wdSignalFold:visible').count(),0)
     await page.setViewportSize({width:1440,height:900})
     await ready()
     await page.click('.wdSignalFold')
     if(cn)await page.click('#cnBook summary .wdInlineTitle')
     await settle()
     assert.ok(Math.abs((await panes()).watch-saved.watch)<3,JSON.stringify(await panes()))
     await page.evaluate(()=>deskWidgets.float('watch'))
     await settle()
     assert.equal(await page.locator('.wdWidget .wdSideSplit').count(),0)
     await page.evaluate(()=>deskWidgets.dockTo('watch','right'))
     await ready()
     assert.ok(Math.abs((await panes()).watch-saved.watch)<3)
     await grip.first().press('ArrowDown')
     await settle()
     assert.ok((await panes()).watch>=saved.watch+9)
     await grip.first().press('Enter')
     await settle()
     assert.ok(Math.abs((await panes()).watch-original.watch)<3)
     assert.deepEqual(errors,[])
     console.log(market,original,saved,'split, reset, reload, folds, phone and redock OK')
     await page.close()
   }
 }finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
