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
 await page.addInitScript(ids=>{for(const id of ids)window.localStorage.setItem('watchdesk.featureGuide.1.'+id,'seen')},["paperDock","lab"])
 await require('./acknowledge.cjs')(page)
 await page.goto(url)
 await click('tourSkip')
 await page.waitForSelector('#list .row:nth-child(2)')

 const tab=async key=>{await page.click('#insightTabs [data-tab="'+key+'"]');await page.waitForSelector('#insightList tbody')}
 const row={change:2.3,net:30000000,large:15000000,huge:15000000,medium:-23000000,small:-7000000,amount:1234567890,rise:30,fall:23,flat:2,week:3,month:2,price:50,relative:1,series:[46,50,48,49,50]}
 await page.route('**/api/overview?*',r=>{
   const scope=new URL(r.request().url()).searchParams.get('q')
   const rows=scope==='us'?[{...row,title:'标普 500',symbol:'SPY',sector:false},{...row,title:'信息技术',symbol:'XLK',sector:true}]:
    scope==='sectors'?Array.from({length:32},(_,i)=>({...row,title:'行业样本'+i,symbol:'BK'+(1000+i),net:row.net-i,leader:'贵州茅台',leaderCode:name})):
    scope==='breadth'?[{...row,title:'上证指数',symbol:'000001'}]:
    [{...row,title:'贵州茅台',symbol:name,reason:'<img src=x onerror=alert(1)>',buy:35000000,sell:5000000}]
   return r.fulfill({json:{version:1,scope,day:'2026-12-18',rows,source:'样本',fetched:Date.now()}})
 })
 await click('cnMarket')
 await page.waitForSelector('#marketPanel[open]')
 await click('marketClose')
 await press('Control+k')
 await page.fill('#featureQuery','行情中心')
 await page.locator('#featureItems').getByText('行情中心',{exact:true}).first().click()
 await page.waitForSelector('#marketPanel[open]')
 for(const width of [1366,860]){
   await page.setViewportSize({width,height:740})
   await tab('sector')
   if(cn){
     await click('insightNext')
     await page.click('#insightList tbody button >> nth=0')
     await page.waitForSelector('#insightBack:visible')
     await click('insightBack')
     await page.waitForSelector('#insightList tbody')
     assert.match(await page.textContent('#insightPage'),/2 \/ 4/)
     await tab('flow')
     await page.fill('#insightSearch','BK1003')
     assert.equal(await page.locator('#insightList tbody tr').count(),1)
     await tab('bill')
     assert.equal(await page.locator('#insightList img').count(),0)
     const refreshScope=async(action,scope)=>{
       const request=page.waitForRequest(r=>r.url().includes('/api/overview?'))
       await action()
       assert.equal(new URL((await request).url()).searchParams.get('q'),scope)
       await page.waitForSelector('#insightRefresh:enabled')
     }
     await refreshScope(()=>click('insightRefresh'),'billboard')
     await refreshScope(()=>page.fill('#insightDate','2026-12-17'),'billboard:2026-12-17')
     await refreshScope(()=>click('insightLatest'),'billboard')
   }else{
     await tab('base')
     await tab('watch')
     assert.match(await page.textContent('#insightList'),/AAPL/)
   }
   await tab('mood')
   assert.ok(await page.isVisible('.insightBar'))
   assert.ok(await page.locator('#marketPanel').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
 }
 assert.deepEqual(errors,[])
 console.log(market,'market tabs and responsive layout passed')
 await page.close()
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
