// Local Edge regression check. Isolated contexts and synthetic data, no account access.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
try{
server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
for(const market of ['cn','us']){
 const page=await browser.newPage({viewport:{width:1366,height:768}})
 page.setDefaultTimeout(2400)
 const errors=[]
 page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
 const url='http://127.0.0.1:'+server.address().port+'/?market='+market
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 const cn=market==='cn',name=cn?'600519.SH':'AAPL'
 await page.route('**/history?*',r=>{return r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:cn?'贵州茅台':'Apple Incorporated',venue:'NASDAQ',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:320},(_,i)=>({date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:101+i%8,h:102+i%8,l:99+i%8,c:101+i%8,v:Math.round(1e6*(2+Math.sin(i*.3)))}))}})})
 const other=cn?'000001.SZ':'MSFT'
 const key=(cn?'cn:':'')+'watchdesk.v2'
 await page.addInitScript(({key,name,other})=>window.localStorage.setItem(key,JSON.stringify([name,other])),{key,name,other})
 const click=s=>page.click('#'+s),press=k=>page.keyboard.press(k)
 await page.goto(url)
 await click('tourSkip')
 await page.waitForSelector('#list .row:nth-child(2)')
 const fire=id=>page.evaluate(id=>document.getElementById(id).click(),id)
 const close=()=>page.evaluate(()=>document.querySelector('dialog[open]').close())
 if(cn){
   await fire('cnMarket');await click('smartWatch')
   await page.waitForSelector('#pulseScores button')
   assert.match(await page.textContent('#pulseScores'),/MA20/)
   await close();await fire('cnMarket');await click('smartMatrix')
   await page.waitForSelector('#matrix')
   await close()
 }
 await fire('objects')
 await page.click('#patternBox summary')
 await page.click('#patternList button:first-child')
 assert.match(await page.textContent('#objectList'),/十字星/)
 await close()
 await page.evaluate(cn=>{
   const rows=[2025,2024].map((y,i)=>({date:y+'-12-31',profit:1e8,revenue:(2+i)*1e8,unit:'USD'}))
   compareReports(document.querySelector(cn?'#cnReports':'#usReports'),rows,cn)
 },cn)
 const box=page.locator('.financialSummary')
 assert.match(await box.textContent(),/2.00 亿/)
 await box.locator('select').evaluate(el=>{el.value='net';el.onchange()})
 assert.match(await box.textContent(),/50.00%/)
 await fire('labOpen');await click('testTab')
 await page.click('#optimizer summary')
 await click('gridRun')
 try{await page.waitForSelector('#labResults table tbody tr:nth-child(18)',{timeout:9000})}
 catch(e){console.log(await page.textContent('#labStatus'));throw e}
 await page.click('#labResults table button')
 assert.match(await page.textContent('#labStatus'),/已套用/)
 assert.deepEqual(errors,[])
 console.log(market,'patterns, reports, optimizer and available watch tools passed')
 await page.close()
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
