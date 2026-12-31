// Exercise matrix paging, studies and saved combinations in both markets, without live data.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
try{
server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
const base='http://127.0.0.1:'+server.address().port,problems=[]
for(const market of ['us','cn']){
 const width=1366,height=768
 const page=await browser.newPage({viewport:{width,height},hasTouch:true})
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>{console.error(e.message);problems.push(market+' '+e.stack)})
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 await page.route('**/history?*',r=>r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:'Sample',venue:'NASDAQ',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:320},(_,i)=>{const c=100+12*Math.sin(i/9);return {date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:c-1,h:c+2,l:c-2,c,v:1e6}})}}))
 await page.addInitScript(()=>window.localStorage.setItem('watchdesk.featureGuide.1.paperDock','seen'))
 if(market==='us')await page.addInitScript(()=>window.localStorage.setItem('watchdesk.lang','en'))
 await require('./acknowledge.cjs')(page)
 await page.route(/\/(minutes|trend)\?/,r=>{
   const name=new URL(r.request().url()).searchParams.get('q')
   const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(Date.now())
   const start=Date.UTC(2025,10,3,14,30)/1000
   return r.fulfill({json:r.request().url().includes('/trend?')?{name,day,prev:99,points:[{time:'09:30',price:100},{time:'10:00',price:102}]}:
     {name,china:market==='cn',scale:5,fetched:Date.now(),periods:[{start,end:start+23400,session:'regular'}],data:[100,102].map((c,i)=>({t:start+i*60,o:c,h:c,l:c,c,v:100}))}})
 })
 await page.addInitScript(m=>{
   const names=Array.from({length:15},(_,i)=>m==='cn'?(600000+i)+'.SH':'WD'+i)
   window.localStorage.setItem((m==='cn'?'cn:':'')+'watchdesk.v2',JSON.stringify(names))
 },market)
 await page.goto(base+'/?market='+market)
 await page.click('#tourSkip')
 await page.waitForFunction(()=>stock.remote)
 await page.waitForFunction(()=>stocks.length>=15)
 await page.evaluate(()=>document.querySelector('#wcOpen').click())
 await page.click('#wcMatrix')
 await page.waitForSelector('#mmGrid canvas')
 await page.selectOption('#mmSize','12')
 assert.equal(await page.locator('#mmGrid canvas').count(),12)
 await page.click('#mmNext')
 assert.equal(await page.locator('#mmGrid canvas').count(),3)
 await page.click('#mmPrev')
 await page.evaluate(()=>{
   const name=stocks[0].name
   ticks.set(name,{price:101,prev:100,time:Date.now()})
   deskWidgets.updateMatrixTick(name)
 })
 await page.waitForFunction(()=>document.querySelector('#mmGrid').innerText.includes('+1.00%'))
 const titles=()=>page.locator('#mmGrid strong').allTextContents()
 const original=await titles()
 await page.selectOption('#mmZoom','30')
 await page.locator('#mmGrid canvas').first().hover()
 await page.waitForFunction(()=>document.querySelectorAll('#mmGrid [data-cursor]').length>=2)
 await page.click('#mmLink')
 assert.equal(await page.locator('[data-cursor]').count(),0)
 await page.click('#mmLink')
 await page.click('#mmSwap')
 await page.locator('#mmGrid strong').first().click()
 await page.locator('#mmGrid strong').nth(1).click()
 await page.waitForFunction(t=>document.querySelector('#mmGrid strong').textContent===t,original[1])
 assert.deepEqual((await titles()).slice(0,2),[original[1],original[0]])
 await page.evaluate(()=>{
   const now=Date.now()
   for(const [i,price] of [104,96].entries()){
     const name=stocks[i].name
     for(const [j,value] of [100,price,price].entries()){
       ticks.set(name,{price:value,prev:100,time:now+j*1000})
       deskWidgets.updateMatrixTick(name)
     }
   }
 })
 await page.waitForFunction(()=>document.querySelectorAll('#mmGrid [data-move]').length===2)
 assert.equal(await page.locator('#mmSignals option').count(),3)
 await page.selectOption('#mmSort','1')
 await page.waitForFunction(()=>document.querySelector('#mmGrid .mmQuote').textContent.includes('+4.00%'))
 await page.selectOption('#mmSignals','0')
 assert.equal(await page.locator('#mmGrid canvas').count(),1)
 await page.keyboard.press('Escape')
 await page.selectOption('#mmStudy','MA20')
 await page.selectOption('#mmPeriod','W')
 await page.waitForFunction(()=>document.querySelector('#mmGrid small').textContent.includes('2025'))
 await page.click('#mmGrid strong')
 assert.equal(await page.locator('#mmGrid canvas').count(),1)
 await page.keyboard.press('Escape')
 assert.ok(await page.locator('#mmGrid canvas').count()>1)
 await page.selectOption('#mmPeriod','time')
 await page.waitForFunction(()=>document.querySelector('#mmGrid small').textContent.includes('102'))
 await page.selectOption('#mmPeriod','5m')
 await page.waitForFunction(()=>document.querySelector('#mmGrid small').textContent.includes('102')&&document.querySelector('#mmGrid small').textContent.includes('2025'))
 await page.selectOption('#mmPeriod','60')
 await page.locator('#mmGrid select').first().selectOption('M')
 assert.equal(await page.locator('#mmGrid select').nth(1).inputValue(),'60')
 page.once('dialog',d=>d.accept('Saved'))
 await page.click('#mmSave')
 assert.equal(await page.inputValue('#mmSets'),'0')
 for(const w of [320,390,720,721,1024,1366]){
   await page.setViewportSize({width:w,height:700})
   await page.waitForTimeout(100)
   const overflow=await page.evaluate(()=>['#miniMatrix','#mmGrid','.mmTools'].map(s=>{const el=document.querySelector(s);return el.scrollWidth-el.clientWidth}))
   assert.ok(overflow.every(n=>n<=1),w+' '+overflow)
   if(w===320||w===721||w===1366){
     const grid=page.locator('#mmGrid')
     const before=(await grid.boundingBox()).height
     await page.click('#mmFold')
     assert.ok((await grid.boundingBox()).height>before)
     assert.equal(await page.getAttribute('#mmFold','aria-expanded'),'false')
     await page.click('#mmFold')
   }
   if(w===390){
     await page.tap('#mmSwap')
     await page.locator('#mmGrid strong').first().tap()
     await page.locator('#mmGrid strong').nth(1).tap()
     assert.equal(await page.getAttribute('#mmSwap','aria-pressed'),'false')
     await page.locator('#mmGrid strong').first().tap()
     assert.equal(await page.locator('#mmGrid canvas').count(),1)
     await page.locator('#mmGrid strong').first().tap()
   }
 }
 await page.click('#mmClose')
 await page.click('#wcMatrix')
 await page.selectOption('#mmSets','0')
 await page.waitForFunction(()=>document.querySelector('#mmGrid select').value==='M')
 assert.equal(await page.locator('#mmGrid canvas').count(),12)
 await page.click('#mmClose')
 await page.click('#wcClose')
 await page.setViewportSize({width,height})
 await page.close()
}
assert.deepEqual(problems,[])
console.log('matrix audit passed')
}finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
