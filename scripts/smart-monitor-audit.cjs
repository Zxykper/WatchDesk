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

 await require('./acknowledge.cjs')(page)
 await page.goto(url)
 await click('tourSkip')
 await page.waitForSelector('#list .row:nth-child(2)')
 await page.evaluate(()=>document.querySelector('#alarmBtn').click())
 await click('tourSkip')
 await page.selectOption('#kind','smart')
 await page.check('#smartTests [value=volume]')
 await page.check('#smartPeriods [value=D]')
 await click('addAlarm')
 const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('wd5.rules')||'[]'))
 assert.deepEqual((await saved())[0]?.smart.periods,[15,'D'])
 await page.setViewportSize({width:360,height:640})
 await page.selectOption('#smartType','rapid')
 await click('addAlarm')
 assert.equal((await saved())[0].smart.type,'rapid')
 await page.evaluate(({cn,name})=>{
   const now=Date.now()
   for(const [time,price] of [[now-2000,100],[now-1000,103],[now,104]]){
     const tick={name,time,price}
     if(cn)deskTools.cnTick(tick)
     else deskTools.checkAlerts(stock,tick)
   }
 },{cn,name:(await saved())[0].name})
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('wd5.alarms')||'[]').filter(x=>x.includes('急涨急跌')).length),1)
 await page.selectOption('#smartType','line')
 await click('addAlarm')
 assert.match(await page.textContent('#alarmError'),/画线/)
 assert.ok(await page.evaluate(()=>alarmDialog.scrollWidth<=alarmDialog.clientWidth+1))
 await page.evaluate(({market,name})=>{
   const a={date:'2025-05-01',price:101}
   localStorage.setItem('wd5.drawings',JSON.stringify({[market+'/'+name+'/D/close']:[{tool:'flat',a,b:a}]}))
 },{market,name})
 await page.reload()
 await page.waitForSelector('#list .row:nth-child(2)',{state:'attached'})
 await page.evaluate(()=>{basis.value='close';document.querySelector('#alarmBtn').click()})
 await page.selectOption('#kind','smart')
 await page.selectOption('#smartType','line')
 await click('addAlarm')
 assert.equal((await saved())[0]?.smart.line?.a.price,101)
 await page.evaluate(({cn,name})=>{
   const now=Date.now()
   for(const [time,price] of [[now-1000,100],[now,101]]){
     const tick={name,time,price}
     if(cn)deskTools.cnTick(tick)
     else deskTools.checkAlerts(stock,tick)
   }
 },{cn,name})
 assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('wd5.alarms')||'[]').some(x=>x.includes('↔'))))
 await page.click('[data-alarm=historyList]')
 await page.click('#historyList details summary')
 assert.match(await page.textContent('#historyList details'),/101/)
 assert.ok((await saved())[0].smart.link.id)
 await click('closeAlarm')
 await page.evaluate(()=>document.querySelector('#objects').click())
 if(await page.isVisible('#tourSkip'))await click('tourSkip')
 await page.locator('#objectList button').filter({hasText:'编辑'}).first().click()
 await page.fill('#priceA','105')
 await click('applyShape')
 assert.equal((await saved())[0].smart.line.a.price,105)
 await page.evaluate(()=>document.querySelector('#objects').click())
 await page.locator('#objectList button').filter({hasText:'删除'}).first().click()
 assert.equal((await saved())[0].missing,true)
 await page.evaluate(()=>document.querySelector('#objectManager').close())
 if(cn){
   await page.evaluate(()=>document.querySelector('#pulseOpen').click())
   if(await page.isVisible('#tourSkip'))await click('tourSkip')
   await click('pulseWatch')
   await page.selectOption('#pulseType','smart')
   assert.match(await page.textContent('#pulseList'),/↔/)
   await click('pulseSmart')
   assert.equal(await page.inputValue('#kind'),'smart')
   await page.selectOption('#smartType','volume')
   await click('addAlarm')
   assert.deepEqual((await saved())[0].smart.tests,['volume'])
 }
 await page.evaluate(()=>{
   const book=JSON.parse(localStorage.getItem('wd5.monitorDays'))
   const day=Object.keys(book).sort().at(-1)
   const d=book[day]
   delete d.closed
   localStorage.setItem('wd5.monitorDays',JSON.stringify({'2025-05-01':d}))
 })
 await page.reload()
 await page.waitForSelector('#list .row:nth-child(2)',{state:'attached'})
 await page.evaluate(()=>document.querySelector('#alarmBtn').click())
 await page.click('[data-alarm=monitorReports]')
 await page.selectOption('#reportDay','2025-05-01')
 await page.locator('#reportBody summary').first().click()
 assert.match(await page.textContent('#reportBody'),/101/)
 assert.ok(await page.evaluate(()=>alarmDialog.scrollWidth<=alarmDialog.clientWidth+1))
 for(const width of [720,721,1100,1366,360]){
   await page.setViewportSize({width,height:690})
   await page.waitForTimeout(120)
   assert.ok(await page.evaluate(()=>alarmDialog.scrollWidth<=alarmDialog.clientWidth+1&&monitorReports.scrollWidth<=monitorReports.clientWidth+1),market+' '+width)
 }
 assert.deepEqual(errors,[])
 console.log(market,'smart alerts OK')
 await page.close()
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
