const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
   const base='http://127.0.0.1:'+server.address().port
   for(const lang of ['zh','en']){
     const page=await browser.newPage({serviceWorkers:'block'}),errors=[]
     page.setDefaultTimeout(4500)
     page.on('pageerror',e=>errors.push(e.message))
     await require('./acknowledge.cjs')(page)
     await page.addInitScript(lang=>{
       localStorage.setItem('watchdesk.lang',lang)
       window.WebSocket=class{constructor(){window.mock=this}close(){}}
     },lang)
     await page.route('**/api/crypto/**',route=>{
       const url=new URL(route.request().url()),venue=url.searchParams.get('venue'),quote=venue==='binance'?'USDT':'USD'
       const rows=['BTC','ETH'].map((base,i)=>({base,quote,id:base+quote,price:100+i,change:i?1:-1,amount:12345678}))
       const bars=Array.from({length:75},(_,i)=>({date:'2026-01-01',t:1767225600000+i*86400000,o:100,h:110,l:90,c:101,v:50}))
       return route.fulfill({json:{venue,received:Date.now(),rows,bars}})
     })
     await page.goto(base+'/?market=crypto')
     await page.waitForFunction(()=>document.querySelector('#readout').textContent.includes('MA20'))
     for(const width of [320,390,720,721,1024,1440]){
       await page.setViewportSize({width,height:800})
       for(const theme of ['light','night','carbon']){
         const overflow=await page.evaluate(theme=>{
           document.documentElement.dataset.theme=theme
           return document.documentElement.scrollWidth-innerWidth
         },theme)
         assert.ok(overflow<=1,lang+' '+width+' '+theme+' overflow '+overflow)
       }
     }
     await page.click('#star')
     await page.click('#formula');await page.click('#apply')
     assert.match(await page.innerText('#readout'),/FAST/)
     await page.fill('#threshold','101');await page.click('#add');await page.check('#live')
     await page.evaluate(()=>mock.onmessage({data:'{"c":102}'}))
     assert.match(await page.innerText('#events'),/BTC/)
     await page.click('#periods button:first-child')
     await page.fill('#search','ETH');await page.click('#list button')
     assert.equal(await page.innerText('#pair'),'ETH/USDT')
     await page.selectOption('#venue','kraken')
     await page.waitForFunction(()=>document.querySelector('#pair').textContent==='BTC/USD')
     assert.equal(await page.innerText('#rules'),'')
     await page.selectOption('#venue','binance')
     await page.click('#tabs [value=watch]')
     await page.waitForSelector('#list button')
     assert.match(await page.innerText('#list'),/BTC/)
     assert.deepEqual(errors,[])
     console.log(lang,'6 widths, 3 themes, formula, alerts and venue isolation passed')
     await page.close()
   }
 }finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
