// Local Edge regression check. Isolated contexts and synthetic data, no account access.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
try{
server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
 const market='cn'
 const page=await browser.newPage({viewport:{width:1366,height:768}})
 page.setDefaultTimeout(5400)
 const errors=[]
 page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
 const url='http://127.0.0.1:'+server.address().port+'/?market='+market
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 const name='600519.SH',other='000001.SZ',click=s=>page.click('#'+s)
 await page.route('**/history?*',r=>{
   const symbol=new URL(r.request().url()).searchParams.get('q')
   const data=Array.from({length:320},(_,i)=>({date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:100,h:102,l:99,c:101,v:1000000}))
   return r.fulfill({json:{name:symbol,title:symbol===name?'贵州茅台':'平安银行',remote:true,status:'样本',fetched:Date.now(),data}})
 })
 await page.addInitScript(list=>localStorage.setItem('cn:watchdesk.v2',JSON.stringify(list)),[name,other])
 await page.addInitScript(name=>{
   localStorage.setItem('watchdesk.featureGuide.1.alarmDialog','seen')
   localStorage.setItem('cn:wd5.lists',JSON.stringify({groups:[{name:'动态测试',names:[name]}],selected:'动态测试',order:[]}))
 },name)
 await page.route('**/verify?*',r=>r.fulfill({json:{ticks:[{time:1800000000000,price:100},{time:1800000000000,price:101}],status:'同秒价格有差异'}}))
 await require('./acknowledge.cjs')(page)
 await page.goto(url)
 await click('tourSkip')
 await page.waitForFunction(()=>stocks.filter(x=>x.remote).length===2)
 // A delayed, mislabelled or empty history must not overwrite an existing chart.
 for(const kind of ['mismatch','empty','older']){
   await page.route('**/history?*',r=>r.fulfill({json:{
     name:kind==='mismatch'?other:name,remote:true,status:'样本',fetched:Date.now(),
     data:kind==='empty'?[]:[{date:kind==='older'?'2020-01-01':'2026-12-18',o:5,h:5,l:5,c:5,v:10}]
   }}),{times:1})
   assert.ok(await page.evaluate(async symbol=>{
     const existing=stocks.find(s=>s.name===symbol),prior=existing.data
     await load(symbol,true)
     return existing.name===symbol&&existing.data===prior
   },name))
 }
 await click('qualityBtn')
 await click('verifyTick')
 await page.waitForFunction(()=>document.querySelector('#verifyStatus').textContent.includes('同秒价格有差异'))
 await click('qualityClose')
 await click('alarmBtn')
 await page.selectOption('#alarmScope','group')
 await page.check('#followGroup')
 await page.selectOption('#kind','above')
 await page.fill('#level','120')
 await click('addAlarm')
 await page.locator('[data-alarm="ruleList"]').click()
 await page.waitForSelector('#followList button')
 const linked=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('wd5.rules')).filter(r=>r.follow).map(r=>r.name))
 assert.deepEqual(await linked(),[name])
 await page.evaluate(other=>deskTools.addToGroup('动态测试',[other]),other)
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('wd5.rules')).filter(r=>r.follow).length===2,null,{timeout:10000})
 assert.deepEqual(await linked(),[name,other])
 page.once('dialog',d=>d.accept())
 await page.click('#followList button')
 assert.deepEqual(await linked(),[])
 assert.deepEqual(errors,[])
 console.log('quote verification and dynamic alerts passed')
 await page.close()
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
