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
 await page.addInitScript(list=>localStorage.setItem('cn:watchdesk.v2',JSON.stringify(list)),[name,other,...Array.from({length:12},(_,i)=>'6000'+(50+i)+'.SH')])

 await page.addInitScript(()=>{for(const id of ['alarmDialog','indicatorDialog','paperDock'])localStorage.setItem('watchdesk.featureGuide.1.'+id,'seen')})
 await page.addInitScript(()=>localStorage.setItem('cn:wd85',JSON.stringify({quoteLayout:1,cols:{live:true,close:true,change:false,spark:true}})))
 await require('./acknowledge.cjs')(page)
 await page.goto(url)
 await click('tourSkip')
 await page.waitForFunction(()=>stocks.filter(x=>x.remote).length===14)
 await page.evaluate(()=>{
   formulas.main=Array.from({length:20},(_,i)=>'均线'+(i+1)+':MA(C,'+(i+2)+');').join('')
   refresh()
 })
 const scale=await page.evaluate(()=>{
   const histogram=tdx('A:=C-REF(C,1);STICKLINE(A>0,A,0,2,0);STICKLINE(A=0,-0.5,0.3,3,0);DRAWICON(A<0,5,8);',rows)
   if(!needsVolumePane(histogram)||needsVolumePane(tdx('STICKLINE(C>O,C,O,2,0);',rows)))throw Error('incorrect price scale')
   const ticks=volumeAxis(10000000,0,160).ticks
   return [volumeUnit(100000000)[1],ticks.map(t=>t.text),volumeAxis(0,0,160),volumeAxis(100,0,26),ticks.map(t=>t.y)]
 })
 assert.deepEqual(scale.slice(0,4),['亿股',['250','500','750'],null,null])
 assert.ok(scale[4].length>=2&&scale[4].every(y=>y>=36&&y<160))
 for(const width of [1366,1100,860]){
   await page.setViewportSize({width,height:768})
   const height=await page.locator('#readings').evaluate(e=>e.offsetHeight)
   console.log(width,height)
   assert.ok(height<= (width===1366?32:58))
   assert.ok(await page.locator('#legend .reading:visible').count()>=20)
   const strip=await page.locator('#indicatorStrip').evaluate(el=>[el.offsetTop,el.offsetHeight,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight])
   console.log('indicator capsule',strip)
   assert.ok(await page.evaluate(()=>{
     showReadings({date:'2026-12-18',placeholder:true,c:100},0)
     const cells=[...document.querySelectorAll('#legend strong')]
     const empty=cells.length>=20&&cells.every(e=>e.textContent==='—')
     showReadings(rows.at(-1),rows.length-1)
     const reused=cells.every(e=>e.isConnected)&&cells.some(e=>e.textContent!=='—')
     draw()
     return empty&&reused
   }))
   assert.ok(await page.evaluate(()=>{
     const snapshot=()=>[indicatorStrip.offsetTop,indicatorStrip.offsetHeight,...Array.from(mainValues.children,c=>c.offsetLeft)]
     const before=snapshot()
     showReadings(rows[0],0)
     const after=snapshot()
     draw()
     return JSON.stringify(before)===JSON.stringify(after)
   }),'indicator positions should not shift on empty readings')
   assert.ok(strip[0]>70&&strip[1]>32&&strip[2]<=1&&strip[3]<=1)
 }
 await page.setViewportSize({width:1366,height:768})
 await page.evaluate(()=>{
   formulas.main='均价:MA(C,5);MACD死叉1:C;DIF:C;'
   formulas.layers=[{name:'MACD',code:examples.macd[1],opacity:100}]
   refresh()
 })
 assert.deepEqual(await page.evaluate(()=>lines.filter(l=>l.custom).map(l=>l.panel)),['main','main','main','sub','sub','sub'])
 assert.ok(await page.evaluate(()=>extent(lines.filter(l=>l.panel==='main'),100,300).low>90))
 await page.evaluate(()=>{
   formulas.layers=[];formulas.main='成交金额:AMOUNT;'
   rows.at(-1).amount=125
   recalculate()
 })
 assert.equal(await page.evaluate(()=>lines.find(l=>l.custom).values.at(-1)),125)
 assert.equal(await page.evaluate(()=>{
   rows.at(-1).amount=250
   recalculate()
   return lines.find(l=>l.custom).values.at(-1)
 }),250)
 await page.evaluate(()=>{formulas.layers=[];formulas.main='末价:CONST(C);';refresh()})
 assert.equal(await page.textContent('#formulaStatus'),'')
 await click('settings')
 const warning=page.locator('.formulaNotice summary').first()
 assert.match(await warning.getAttribute('title'),/重绘.*CONST/)
 await warning.click()
 assert.ok(await page.isVisible('.formulaNotice div'))
 await page.keyboard.press('Escape')
 await page.evaluate(()=>{formulas.main='';refresh()})
 await click('chartZoom')
 assert.equal(await page.getAttribute('#chartZoom','aria-pressed'),'true')
 await click('chartZoom')
 await click('resetSplit')
 assert.deepEqual(await page.locator('#deskDockBar button:visible').evaluateAll(nodes=>nodes.map(n=>n.id).slice(-3)),['windowsOpen','sizeOpen','dataImport'])
 await click('windowsOpen')
 assert.equal(await page.locator('#windowMenu[open] [data-pop]').count(),4)
 await click('windowClose')
 await click('settings')
 await click('hubCombos')
 assert.equal(await page.locator('dialog[open]').count(),1)
 assert.ok(await page.isVisible('#presetCards button'))
 await page.fill('#templateName','界面测试')
 await click('saveCombo')
 assert.match(await page.textContent('#personalCards'),/界面测试/)
 assert.ok(await page.isVisible('#hubCombos'))
 await click('hubBrowse')
 assert.ok(await page.isVisible('#hubQuery'))
 await click('hubClose')
 await page.keyboard.press('Control+k')
 await page.fill('#featureQuery','指标组合')
 await page.locator('#featureItems').getByText('指标组合',{exact:true}).first().click()
 await page.waitForSelector('#personalCards button')
 await page.locator('#personalCards button').first().click()
 assert.equal(await page.isVisible('#indicatorDialog'),false)
 await click('alarmBtn')
 for(const [width,height] of [[1366,768],[1100,760],[1024,720],[860,700]]){
   await page.setViewportSize({width,height})
   await page.waitForTimeout(100)
   for(const k of ['above','gold','linked','engine','formula']){
     await page.selectOption('#kind',k)
     const dims=await page.evaluate(()=>{
       const a=document.querySelector('#alarmDialog'),p=document.querySelector('#pens')
       return [a.offsetHeight,a.scrollHeight-a.clientHeight,a.scrollWidth-a.clientWidth,p.clientHeight,p.scrollHeight-p.clientHeight]
     })
     assert.ok(dims.slice(1,3).every(v=>v<=1)&&dims[4]<=1,[width,k,...dims].join(' '))
     await page.selectOption('#alarmScope','manual')
     const extra=await page.evaluate(()=>alarmDialog.scrollHeight-alarmDialog.clientHeight)
     assert.ok(extra<=1,[width,k,'manual',extra].join(' '))
     await page.selectOption('#alarmScope','one')
   }
   assert.ok(await page.isVisible('#addAlarm'))
 }
 await click('closeAlarm')
 await click('paperOpen')
 await page.waitForTimeout(200)
 for(const h of [175,250,320,350,400,500]){
   const railSize=await page.evaluate(async h=>{
     const rail=document.querySelector('#pens')
     rail.style.height=h+'px'
     await new Promise(r=>setTimeout(r,60))
     return [rail.clientHeight,rail.scrollHeight]
   },h)
   assert.ok(railSize[1]<=railSize[0]+1,[h,...railSize].join())
 }
 const narrow=await page.evaluate(()=>{
   const grid=document.querySelector('#watchGrid')
   grid.style.width='253px'
   const row=grid.querySelector('#list .row')
   const result=[grid.scrollWidth<=grid.clientWidth,row.querySelector('.watchQuote')?.title.includes('日收'),!grid.querySelector('[data-field="close"]')]
   grid.style.removeProperty('width')
   return result
 })
 assert.deepEqual(narrow,[true,true,true])
 const sorted=await page.evaluate(async()=>{
   const names=Array.from(tickCells.keys())
   const first=names.at(-1)
   const change=document.querySelector('#watchHead [data-field="change"]')
   change.click()
   if(!document.querySelector('#watchHead [data-field="change"]').textContent.includes('涨幅 ↓'))throw Error('change sort')
   document.querySelector('#watchHead [data-field="change"]').dispatchEvent(new MouseEvent('contextmenu',{cancelable:true}))
   const live=document.querySelector('.watchSortMenu:popover-open button')
   live.click()
   for(const [i,name] of names.entries()){
     ticks.set(name,{price:i+1,time:Date.now()})
     updateTickCell(name)
   }
   await new Promise(requestAnimationFrame)
   const cell=tickCells.get(first).cell
   return [document.querySelector('#list .row').item.name===first,cell.textContent===fmt(names.length),cell.title.includes('北京时间')]
 })
 assert.deepEqual(sorted,[true,true,true])
 // Simulate a browser without the Popover API in this isolated page.
 const fallback=await page.evaluate(()=>{
   const original=HTMLElement.prototype.showPopover
   try{
     HTMLElement.prototype.showPopover=undefined
     renderList()
     const change=document.querySelector('#watchHead [data-field="change"]')
     change.dispatchEvent(new MouseEvent('contextmenu',{cancelable:true}))
     const menu=document.querySelector('dialog.watchSortMenu[open]')
     if(!menu)return false
     menu.querySelector('button').click()
     return !menu.isConnected
   }finally{HTMLElement.prototype.showPopover=original;renderList()}
 })
 assert.ok(fallback)
 const stable=await page.evaluate(()=>{
   const cell=document.querySelector('#ohlc strong')
   showReadings(rows[0],0)
   const kept=cell===document.querySelector('#ohlc strong')&&cell.textContent===fmt(rows[0].o)
   showReadings(rows.at(-1),rows.length-1)
   return kept&&cell.textContent===fmt(rows.at(-1).o)
 })
 assert.ok(stable)
 assert.deepEqual(errors,[])
 console.log('Chart rail, indicator presets and 40 alert configurations passed')
 await page.close()
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
