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
 await page.selectOption('#smartType','high')
 await page.selectOption('#highWindow','60')
 await click('addAlarm')
 assert.deepEqual((await saved())[0].smart.tests,['high'])
 assert.equal((await saved())[0].smart.highWindow,60)
 assert.ok(await page.evaluate(()=>alarmDialog.scrollWidth<=alarmDialog.clientWidth+1))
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
 await page.locator('#historyList details summary').first().click()
 assert.ok(await page.locator('#historyList article[data-day]').count())
 assert.equal(await page.locator('#historyList article').first().locator('.alertReplay button').count(),2)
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
   await page.fill('#moveLimit','1.7')
   await page.locator('#moveLimit').blur()
   assert.equal(await page.inputValue('#moveLimit'),'1.7')
   await page.check('#pulseCombo')
   assert.equal(await page.inputValue('#notifyKind'),'快速')
   assert.equal(await page.isDisabled('#notifyKind'),true)
   await page.uncheck('#pulseCombo')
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
   d.events[0].snapshot.bars=[{period:'D',date:'2025-05-01',o:100,h:102,l:99,c:101,v:1000},
     {period:15,date:'2025-05-01 10:00'},{period:30,date:'2024-05-01 10:00'}]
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
 await page.evaluate(()=>{
   const show=dashboard.locateSignal
   dashboard.locateSignal=s=>{window.reviewed=s.stamp;show(s)}
 })
 await page.route('**/minutes?*',r=>{
   const u=new URL(r.request().url()),scale=cn?Number(u.searchParams.get('scale')):1
   const start=Date.parse('2025-05-01T09:30:00'+(cn?'+08:00':'-04:00'))/1000
   return r.fulfill({json:{name:u.searchParams.get('q'),scale,china:cn,fetched:Date.now(),
     periods:[{start,end:start+7200,session:'regular'}],
     data:Array.from({length:120/scale},(_,i)=>({t:start+i*60*scale,o:100,h:102,l:99,c:101,v:1000}))}})
 })
 const buttons=page.locator('#reportBody article').first().locator('.alertReplay button')
 await buttons.nth(2).click()
 await page.waitForFunction(()=>document.querySelector('#reportBody .alertReplay small').textContent.includes('触发时间'))
 assert.equal(await page.evaluate(()=>mode),'D')
 await buttons.nth(1).click()
 await page.waitForFunction(()=>window.reviewed==='2025-05-01 10:00'&&!alarmDialog.open)
 assert.equal(await page.evaluate(()=>mode),15)
 await page.setViewportSize({width:1366,height:768})
 await page.evaluate(()=>document.querySelector('#alarmBtn').click())
 await page.click('[data-alarm=monitorReports]')
 await page.selectOption('#reportDay','2025-05-01')
 await buttons.first().click()
 await page.waitForFunction(()=>window.reviewed==='2025-05-01'&&!alarmDialog.open)
 assert.equal(await page.evaluate(()=>mode),'D')
 await page.evaluate(()=>window.localStorage.setItem('watchdesk.lang','en'))
 await page.reload()
 await page.waitForSelector('#list .row:nth-child(2)',{state:'attached'})
 await page.evaluate(()=>document.querySelector('#alarmBtn').click())
 await page.selectOption('#kind','smart')
 await page.selectOption('#smartType','high')
 await page.setViewportSize({width:320,height:640})
 await page.waitForFunction(()=>highWindow.options[4].text.includes('loaded'))
 assert.ok(await page.evaluate(()=>alarmDialog.scrollWidth<=alarmDialog.clientWidth+1))
 await page.click('[data-alarm=historyList]')
 assert.match(await page.locator('.alertReplay button').first().textContent(),/View bar/)
 assert.ok(await page.evaluate(()=>historyList.scrollWidth<=historyList.clientWidth+1))
 assert.deepEqual(errors,[])
 console.log(market,'smart alerts OK')
 await page.close()
 // Exercise the real scheduler callback under a controlled exchange clock.
 const live=await browser.newPage({viewport:{width:cn?390:1366,height:760}})
 live.setDefaultTimeout(6000)
 const start=Date.parse('2025-05-06T10:00:00'+(cn?'+08:00':'-04:00'))
 await live.clock.setFixedTime(new Date(start))
 await require('./acknowledge.cjs')(live)
 await live.addInitScript(({key,name})=>{
   window.localStorage.setItem(key,JSON.stringify([name]))
   window.localStorage.setItem('watchdesk.guide.1','seen')
   const schedule=window.setInterval
   window.setInterval=(fn,ms,...args)=>{
     if(fn.name==='monitorSmart')window.pollAlerts=fn
     return schedule(fn,ms,...args)
   }
 },{key,name})
 let close=100
 await live.route('**/api/**',r=>{
   const u=new URL(r.request().url())
   if(!u.pathname.endsWith('/history'))return r.fulfill({json:[]})
   const data=Array.from({length:80},(_,i)=>({date:new Date(Date.UTC(2025,4,6-79+i)).toISOString().slice(0,10),
     o:100,h:i===79?110:101,l:99,c:i===79?close:100,v:200}))
   return r.fulfill({json:{name:u.searchParams.get('q'),title:name,data,status:'fixture',fetched:start}})
 })
 await live.goto(url)
 await live.waitForFunction(()=>stock.remote)
 await live.evaluate(()=>document.querySelector('#alarmBtn').click())
 if(await live.isVisible('#tourSkip'))await live.click('#tourSkip')
 await live.selectOption('#kind','smart')
 await live.selectOption('#smartType','high')
 await live.uncheck('#smartPeriods [value="15"]')
 await live.check('#smartPeriods [value=D]')
 await live.selectOption('#ruleCooldown','5')
 await live.click('#addAlarm')
 await live.waitForFunction(()=>!activeQuotes&&!quoteQueue.length)
 const poll=async(min,value)=>{
   close=value
   await live.clock.setFixedTime(new Date(start+min*60000))
   await live.evaluate(()=>window.pollAlerts())
 }
 await poll(2,102)
 await poll(9,100)
 await poll(11,103)
 const day=await live.evaluate(()=>JSON.parse(localStorage.getItem('wd5.monitorDays'))?.['2025-05-06'])
 assert.equal(day?.total,1)
 assert.equal(day.events[0].snapshot.bars[0].c,102)
 await live.clock.setFixedTime(new Date(start+7*3600000))
 await live.click('[data-alarm=monitorReports]')
 assert.match(await live.innerText('#reportBody'),/突破新高/)
 await live.click('[data-alarm=historyList]')
 await live.locator('#historyList .alertReplay button').first().click()
 await live.waitForFunction(()=>!alarmDialog.open&&mode==='D')
 await live.close()
 console.log(market,'breakout, duplicate suppression and close report OK')
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
