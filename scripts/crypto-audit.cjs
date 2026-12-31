const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
   const base='http://127.0.0.1:'+server.address().port
   for(const lang of ['zh','en']){
     const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1366,height:800},hasTouch:true,isMobile:true}),errors=[]
     page.setDefaultTimeout(5500)
     page.on('pageerror',e=>errors.push(e.message))
     await require('./acknowledge.cjs')(page)
     const list=['BTCUSD','ETHUSD']
     await page.addInitScript(({lang,list})=>{
       localStorage.setItem('watchdesk.lang',lang)
       if(!localStorage.getItem('watchdesk.crypto.v1')){
         localStorage.setItem('watchdesk.crypto.v1',JSON.stringify({venue:'binance',binance:{watch:list.map(n=>n+"T"),formula:'FAST:MA(C,5);'}}))
         localStorage.setItem('watchdesk.v2','["AAPL"]')
       }
       window.WebSocket=class{constructor(){window.mock=this}close(){}}
     },{lang,list})
     await page.route('**/api/crypto/**',route=>{
       const u=new URL(route.request().url()),venue=u.searchParams.get('venue'),quote='USD'
       const rows=['BTC','ETH','SOL'].map((base,i)=>({base,quote,id:base+quote,rate:1,sourceId:base+"USDT",sourceQuote:"USDT",expires:Date.now()+60000,price:100+i,change:i?1:-1,amount:12345678}))
       const minutes=+u.searchParams.get('minutes')
       const bars=Array.from({length:330},(_,i)=>{
         const t=Date.UTC(2026,0,1)+i*minutes*60000
         return {date:new Date(t).toISOString().slice(0,minutes>=1440?10:16).replace('T',' '),t,o:100,h:110,l:90,c:101,v:50}
       })
       return route.fulfill({json:{venue,received:Date.now(),rows,bars,minutes,sourceId:u.searchParams.get('q')+'T',id:u.searchParams.get('q')}})
     })
     await page.goto(base+'/?market=crypto')
     await page.click('#tourSkip')
     await page.evaluate(()=>document.querySelector('#learnAuto').checked=false)
     await page.waitForFunction(()=>stock.remote&&stocks.length===2)
     assert.equal(await page.innerText('[data-market=crypto]'),lang==='zh'?'虚拟货币':'Crypto')
     assert.equal(await page.evaluate(()=>formulas.main),'FAST:MA(C,5);')
     const close=()=>page.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()))
     for(const [id,target] of Object.entries({settings:'indicatorDialog',formula:'editor',preferencesOpen:'preferences',cloudOpen:'cloudPanel',featuresBtn:'features',cnMarket:'spot-panel'})){
       await page.click('#'+id)
       await page.waitForSelector('#'+target+'[open]')
       await close()
     }
     await page.click('#paperOpen')
     await page.click('#ptMarket')
     await page.fill('#ptQty','0.125')
     await page.click('#ptSend')
     await page.waitForFunction(()=>JSON.parse(window.localStorage.getItem('crypto:binance:watchdesk.paper.v1.USD'))?.fills[0]?.qty===.125)
     await page.click('#paperOpen')
     await page.click('#cnMarket')
     await page.fill('#spot-threshold','101');await page.click('#spot-add')
     await page.check('#spot-live')
     await page.evaluate(()=>mock.onmessage({data:'{"c":102}'}))
     assert.match(await page.innerText('#spot-events'),/BTC/)
     await close()
     for(const period of ['5','30','240','720','spotLine','W','M','D']){
       await page.click('[data-mode="'+period+'"]')
       await page.waitForFunction(v=>String(mode)===v,period)
     }
     await page.click('.penGroup[data-group=lines] .penTrigger')
     await page.click('[data-tool=flat]')
     const point=await page.evaluate(()=>{const r=cv.getBoundingClientRect();return [r.left+r.width*.4,r.top+r.height*.3]})
     await page.mouse.click(...point)
     await page.waitForFunction(()=>localStorage.getItem('wd5.drawings')?.includes('flat'))
     await page.click('#cursorTool')
     await page.fill('#query','SOLUSD');await page.press('#query','Enter')
     await page.waitForFunction(()=>stock.name==='SOLUSD')
     await page.click('#spot-star')
     assert.equal(await page.evaluate(()=>stocks.length),3)
     await page.click('#spot-star')
     assert.equal(await page.evaluate(()=>stocks.length),2)
     await page.fill('#query','BTCUSD');await page.press('#query','Enter')
     await page.waitForFunction(()=>stock.name==='BTCUSD')
     assert.equal(await page.evaluate(()=>window.localStorage.getItem('watchdesk.v2')),'["AAPL"]')
     for(const width of [320,390,720,721,1024,1440]){
       await page.setViewportSize({width,height:800})
       for(const theme of ['light','night','carbon']){
         const overflow=await page.evaluate(theme=>{
           document.body.dataset.theme=theme
           const h=document.querySelector('header')
           return Math.max(h.scrollWidth-h.clientWidth,document.documentElement.scrollWidth-innerWidth)
         },theme)
         assert.ok(overflow<=1,lang+' '+width+' '+theme+' overflow '+overflow)
       }
     }
     await page.setViewportSize({width:390,height:844})
     await page.waitForFunction(()=>document.body.dataset.mobTab==='chart'&&cv.clientHeight>100)
     await page.click('[data-mobtab=paper]')
     await page.click('#ptSell')
     await page.click('#ptMarket')
     await page.fill('#ptQty','0.025')
     await page.click('#ptSend')
     await page.waitForFunction(()=>JSON.parse(window.localStorage.getItem('crypto:binance:watchdesk.paper.v1.USD')).fills.length===2)
     await page.click('[data-mobtab=watch]')
     await page.waitForSelector('#list .row')
     await page.click('[data-mobtab=chart]')
     await page.click('#mobDrawBtn')
     await page.waitForSelector('#cursorTool')
     await page.click('#mobDrawBtn')
     await page.waitForTimeout(200)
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
     await page.click('[data-mobtab=market]')
     await page.selectOption('#spot-venue','kraken')
     await page.waitForFunction(()=>typeof stock!=='undefined'&&stock.name==='BTCUSD')
     assert.equal(await page.evaluate(()=>stocks.length),0)
     assert.equal(await page.evaluate(()=>localStorage.getItem('wd5.drawings')?.includes('flat')||false),false)
     assert.deepEqual(errors,[])
     console.log(lang,'shared shell, studies, drawing, watchlists, mobile gestures and venue isolation passed')
     await page.close()
   }
 }finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
