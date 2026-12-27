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
let calls=0;await page.route('**/history?*',r=>{calls++;return r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:cn?'贵州茅台':'Apple Incorporated',venue:'NASDAQ',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:320},(_,i)=>({date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:100+i%8,h:102+i%8,l:99+i%8,c:101+i%8,v:Math.round(1e6*(2+Math.sin(i*.3)))}))}})})
 const other=cn?'000001.SZ':'MSFT'
 const key=(cn?'cn:':'')+'watchdesk.v2'
 await page.addInitScript(({key,name,other})=>window.localStorage.setItem(key,JSON.stringify([name,other])),{key,name,other})
 const click=s=>page.click('#'+s),press=k=>page.keyboard.press(k)
 await page.addInitScript(({cn,name})=>{
   const prefix=cn?'cn:':''
   window.localStorage.setItem(prefix+'watchdesk.journal.v1',JSON.stringify([{name,time:'2025-05-02T11:00',side:'buy',qty:100,price:100,fee:0,tag:'',note:''}]))
   window.localStorage.setItem(prefix+'watchdesk.risk.v1',JSON.stringify({[name]:{stop:95,enabled:true,flags:{stop:true}}}))
 },{cn,name})
 await require('./acknowledge.cjs')(page)
 await page.goto(url)
 await click('tourSkip')
 await page.waitForSelector('#list .row:nth-child(2)')
 await page.evaluate(name=>{
   ticks.set(name,{time:Date.now(),price:94,prev:100})
   localStorage.setItem('wd.strategy.19',JSON.stringify([{name:'样本策略',join:'AND',confirmed:false,groups:[{join:'AND',rules:[{...strategyKit.rule('custom'),source:'C>0'}]}]}]))
 },name)
 await page.setViewportSize({width:1100,height:760})
 await click('monitorOpen')
 await page.waitForSelector('#monRows button')
 assert.equal(await page.locator('#monRows button').count(),2)
 assert.match(await page.innerText('#monRows'),/-6.00%/)
 assert.ok(await page.locator('#monitorDesk').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
 assert.match(await page.innerText('#monRows'),/止损/)
 await page.locator('#monFilters button').last().click()
 assert.equal(await page.locator('#monRows button').count(),1)
 await page.evaluate(name=>ticks.get(name).time-=91000,name)
 await page.locator('#monFilters button').first().click()
 assert.match(await page.innerText('#monRows'),/待报价/)
 await page.selectOption('#monPlan',{label:'我的 · 样本策略'})
 await page.waitForFunction(()=>document.querySelector('#monFilters button:nth-child(4)').textContent.endsWith(' 2'))
 await page.fill('#monSearch',name)
 assert.equal(await page.locator('#monRows button').count(),1)
 await click('monitorClose')
 await press('Control+k')
 await page.fill('#featureQuery','智能盯盘')
 await page.locator('#featureItems').getByText('智能盯盘',{exact:true}).first().click()
 await page.waitForSelector('#monRows button')
 await page.locator('#monRows button').first().click()
 assert.ok(await page.isHidden('#monitorDesk'))
 assert.deepEqual(errors,[])
 console.log(market,'monitor OK')
 await page.close()
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
