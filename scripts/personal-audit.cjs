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
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:cn?'Asia/Shanghai':'America/New_York'}).format(new Date())
 if(cn)await page.route('**/cn/trend?*',r=>{
   const name=new URL(r.request().url()).searchParams.get('q')
   return r.fulfill({json:{name,day:name==='000688.SH'?'2000-01-01':day,points:[100,101,99].map((price,i)=>({time:['09:30','11:30','13:30'][i],price}))}})
 })
 else await page.route('**/minutes?*',r=>{
   const prior=new URL(r.request().url()).searchParams.get('q')==='MSFT'
   const t=Date.parse(day+'T14:30:00Z')/1000-(prior?3*86400:0)
   return r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),periods:[{start:t-86400,end:t-86100,session:'regular'},{start:t,end:t+23400,session:'regular'},{start:t+23400,end:t+26000,session:'post'}],data:[-86400,0,60,prior?23340:11640,24000].map((dt,i)=>({t:t+dt,c:100+i}))}})
 })
 await require('./acknowledge.cjs')(page)
 await page.goto(url)
 const checkSpotlight=async()=>{
   const colors=await page.locator('#tour[open]').evaluate(t=>{
     const original=document.body.dataset.theme
     try{
       return [original,'carbon','light'].map(theme=>{
         document.body.dataset.theme=theme
         return [getComputedStyle(t).backgroundColor,getComputedStyle(t,'::backdrop').backgroundColor]
       })
     }finally{document.body.dataset.theme=original}
   })
   assert.ok(colors.flat().every(color=>color==='rgba(0, 0, 0, 0)'))
   assert.ok(await page.isVisible('#tourRing'))
 }
 assert.equal(await page.locator('#chartToolbar #appearanceBtn').count(),0)
 await click('appearanceBtn')
 const preview=()=>page.locator('#themePreview').evaluate(c=>c.toDataURL())
 const originalPreview=await preview()
 await page.selectOption('#appearanceMode','light')
 assert.notEqual(await preview(),originalPreview)
 await click('cancelTheme')
 await click('appearanceBtn')
 assert.equal(await preview(),originalPreview)
 await page.selectOption('#appearanceMode','dark')
 await page.selectOption('#theme','carbon')
 const carbon=await preview()
 await click('reverseColors')
 assert.notEqual(await preview(),carbon)
 await click('applyTheme')
 assert.equal(await page.getAttribute('body','data-theme'),'carbon')
 assert.ok(await page.isVisible('#welcomeColors'))
 await click('tourNext')
 await checkSpotlight()
 await click('tourSkip')
 await press('Control+k')
 await page.locator('[data-target="appearanceBtn"]:visible').first().click()
 await click('cancelTheme')
 await page.waitForSelector('#list .row:nth-child(2)')
 await page.waitForSelector('#list polyline')
 const xs=await page.locator('#list polyline').first().evaluate(line=>Array.from(line.points,p=>p.x))
 assert.equal(xs.length,3)
 if(cn)assert.equal(xs[1],30)
 assert.equal(xs[2],cn?37.25:30)
 assert.equal(await page.locator('#columns,#columnBtn,[data-open="columns"]').count(),0)
 if(!cn){
   const prior=page.locator('#list .row').filter({hasText:'MSFT'}).locator('.watchSpark')
   await prior.locator('polyline').waitFor()
   const priorDay=new Date(Date.parse(day+'T14:30:00Z')-3*86400000).toISOString().slice(0,10)
   assert.ok((await prior.getAttribute('title')).includes(priorDay))
   assert.equal(await prior.locator('polyline').evaluate(el=>el.points[el.points.length-1].x),59)
 }
 const washes=await page.evaluate(()=>Array.from(tickCells.keys(),(name,i)=>{
   ticks.set(name,{price:i?98:101,prev:100,time:Date.now()})
   updateTickCell(name)
   return tickCells.get(name).cell.closest('.row').style.getPropertyValue('--watch-tint')
 }))
 assert.deepEqual(washes.slice(0,2),await page.evaluate(()=>[up,down]))
 if(cn){
   const states=await page.evaluate(()=>{
     const [name,target]=tickCells.entries().next().value,row=target.cell.closest('.row')
     return [100,100.5,103,106,110,90].map(price=>{
       ticks.set(name,{time:Date.now(),prev:100,price,upper:110,lower:90})
       updateTickCell(name)
       return [row.style.getPropertyValue('--watch-tint'),row.style.getPropertyValue('--wash-strength'),row.classList.contains('atLimit')]
     })
   })
   assert.equal(states[0][0],'transparent')
   assert.deepEqual(states.slice(1,4).map(s=>s[1]),['4%','11%','15%'])
   assert.deepEqual(states.map(s=>s[2]),[false,false,false,false,true,true])
   assert.ok(await page.locator('#list .watchSpark svg polygon').count())
 }
 if(cn){
   const indices=['000300.SH','000001.SH','399001.SZ','000688.SH'].map(name=>({name,title:name,index:true}))
   await page.route('**/cn/search?*',r=>r.fulfill({json:indices}))
   await page.route('**/cn/snapshot?*',r=>r.fulfill({json:[...indices.slice(0,3),{name}].map(({name},i)=>({name,prev:100,price:[99.95,101,100,99][i],time:Date.now()}))}))
   await click('cnMarket')
   await page.waitForSelector('#indexCards button:first-child polyline')
   await page.waitForFunction(()=>document.querySelectorAll('#indexCards polyline').length===3)
   assert.equal(await page.locator('#indexCards button:last-child .sparkSlot').innerText(),'—')
   assert.equal(await page.locator('#indexCards polyline').first().getAttribute('points').then(v=>v.split(' ').length),3)
   assert.equal(await page.locator('#indexCards button:first-child polyline').evaluate(e=>getComputedStyle(e).stroke),await page.locator('#indexCards button:first-child circle').last().evaluate(e=>getComputedStyle(e).fill))
   await click('marketClose')
 }
 await click('guideOpen')
 await page.click('[data-lesson=restartGuide]')
 await page.mouse.click(8,8)
 await press('Escape')
 assert.ok(await page.isVisible('#tour'))
 await click('kgFromTour')
 await press('ArrowDown')
 assert.match(await page.textContent('#kgFeedback'),/下一只/)
 await press('Shift+s')
 assert.match(await page.textContent('#kgFeedback'),/数据源/)
 await press('Alt+l')
 assert.equal(await page.locator('#deskPanel[open]').count(),0)
 await press('Control+k')
 assert.match(await page.textContent('#kgFeedback'),/全部功能/)
 await click('kgNext')
 await page.waitForSelector('#learn[open]')
 await page.click('[data-lesson=restartGuide]')
 for(let step=1;step<=7;step++){
   await click('tourNext')
   await page.mouse.click(8,750)
   await checkSpotlight()
 }
 await click('tourSkip')

 await press('Control+k')
 await page.fill('#featureQuery','导入前诊断')
 assert.match(await page.innerText('#featureItems'),/公式编辑器/)
 await click('featuresClose')
 if(await page.isVisible('#downloadLater'))await click('downloadLater')
 for(const [open,id,close] of [
   ['paperOpen','paperDock','paperOpen'],['alarmBtn','alarmDialog','closeAlarm'],
   ['settings','indicatorDialog','hubClose'],['labOpen','lab','labClose'],
   ['journalOpen','journal','jClose'],['formula','editor','closeEditor']
 ]){
   const launch=()=>page.evaluate(id=>document.getElementById(id).click(),open)
   await launch()
   await page.waitForSelector('#tour[open]')
   const count=await page.locator('#tourDots i').count()
   console.log(market,id,count)
   assert.ok(count>=2)
   for(let i=0;i<count;i++){
     await checkSpotlight()
     const ring=await page.locator('#tourRing').boundingBox()
     assert.ok(ring.y>=-5&&ring.y+ring.height<=773,JSON.stringify(ring))
     await click('tourNext')
   }
   await page.waitForSelector('#tour[open]',{state:'detached'})
   await page.waitForFunction(id=>window.localStorage.getItem('watchdesk.featureGuide.1.'+id)==='seen',id)
   if(id==='paperDock'){
     assert.equal(await page.locator('#ptBar .ptBadge + .featureHelp + #ptSummary').count(),1)
     await click('ptWatch')
   }
   await page.locator('#'+id+' .featureHelp').click()
   assert.ok(await page.isVisible('#tour'))
   if(id==='paperDock')assert.equal(await page.locator('#tourDots i').count(),6)
   await click('tourSkip')
   await page.evaluate(id=>document.getElementById(id).click(),close)
   await launch()
   assert.equal(await page.locator('#tour[open]').count(),0)
   await page.evaluate(id=>document.getElementById(id).click(),close)
 }
 await click('formula')
 const source=Array.from({length:50},(_,i)=>'X'+i+':=MA(C,5);').join('\n')+'\nTEST:X49;'
 await page.setInputFiles('#txt',{name:'test.txt',mimeType:'text/plain',buffer:Buffer.from(source)})
 await page.locator('#formulaFileList button').filter({hasText:'载入编辑器'}).click()
 await page.waitForFunction(()=>document.querySelector('#edLegend').textContent.includes('TEST'))
 for(const [width,height] of [[1920,1200],[1100,720],[1394,790],[1024,600],[721,660],[390,844],[1366,768]]){
   await page.setViewportSize({width,height})
   const metrics=await page.evaluate(()=>{
     const rect=id=>document.querySelector(id).getBoundingClientRect()
     return [rect('#editor').width,rect('#codeBox').height,rect('#edChart').height,rect('#edLegend').bottom,rect('.edBottom').top, ...['#editor','.edWork'].map(s=>{const el=document.querySelector(s);return el.scrollHeight-el.clientHeight})]
   })
   const [w,code,preview,end,footer,dialogOverflow,workOverflow]=metrics
   assert.ok((width<=720||w>=Math.min(1080,width*.94))&&code>=2*preview&&preview>=80&&end<=footer+1,metrics.join(','))
   assert.ok(dialogOverflow<=1&&workOverflow<=1,metrics.join(','))
   await page.locator('#sourceBox textarea').press('Control+End')
   await page.waitForFunction(()=>{const t=document.querySelector('#sourceBox textarea');return t.scrollTop>0&&Math.abs(t.scrollTop-document.querySelector('#gutter').scrollTop)<2})
 }
 await click('cancelEdit')
 const before=await page.evaluate(()=>stock.name)
 await press('ArrowDown')
 assert.notEqual(await page.evaluate(()=>stock.name),before)
 await press('w')
 assert.equal(await page.evaluate(()=>mode),'W')
 await press('Alt+l')
 await page.click('#moduleRows input')
 await page.click('#moduleRows div:first-child button:last-child')
 await page.fill('#deskName','测试')
 await click('deskSave')
 const moduleOrder=()=>page.evaluate(()=>[...document.querySelectorAll('#watchSidebar>:is(#eventBox,#dataInfo,#cnBook)')].map(x=>x.id))
 const original=await moduleOrder()
 await click('moduleReset')
 assert.notDeepEqual(await moduleOrder(),original)
 await page.click('#deskList b')
 assert.deepEqual(await moduleOrder(),original)
 assert.equal(await page.locator('#watchSidebar .moduleOff').count(),1)
 await press('Alt+l')
 await click('keyboardSettings')
 await page.click('#keyRows button')
 await press('w')
 assert.match(await page.textContent('#keyStatus'),/周线/)
 await press('j')
 await page.locator('#keyRows button').nth(1).click()
 await press('Backspace')
 await click('kgFromSettings')
 await press('ArrowUp')
 assert.match(await page.textContent('#kgFeedback'),/上一只/)
 await press('Escape')
 await click('keyApply')
 await click('deskClose')
 await press('Shift+/')
 assert.match(await page.textContent('#kgList'),/未设置/)
 assert.match(await page.textContent('#kgProgress'),/19$/)
 await press('j')
 assert.match(await page.textContent('#kgFeedback'),/上一只/)
 assert.notEqual(await page.evaluate(()=>stock.name),before)
 await click('kgReset')
 assert.match(await page.textContent('#kgProgress'),/ 0 /)
 await click('kgClose')
 await press('j')
 assert.equal(await page.evaluate(()=>stock.name),before)
 await press('s')
 await press('j')
 assert.equal(await page.inputValue('#query'),'j')
 await page.reload()
 await page.waitForSelector('#list .row:nth-child(2)')
 assert.equal(await page.locator('#tour[open]').count(),0)
 assert.equal(await page.locator('#watchSidebar .moduleOff').count(),1)
 const prior=await page.evaluate(()=>stock.name)
 await press('j')
 assert.notEqual(await page.evaluate(()=>stock.name),prior)
 const requested=calls
 assert.ok(await page.evaluate(async name=>{
   const [a,b]=await Promise.all([api('history?q='+name),api('history?q='+name)])
   return a!==b&&a.data!==b.data
 },name))
 assert.equal(calls,requested+1)
 await page.evaluate(()=>document.getElementById('feedSummary').click())
 if(cn){
   await page.selectOption('#dayFirst','tencent')
   await page.selectOption('#tickFirst','sina')
 }else{
   await page.route('**/opend/probe',r=>r.fulfill({json:{version:'mock',port:11111}}))
   await page.route('**/opend/history?*',r=>r.fulfill({status:502,json:{error:'offline'}}))
   await page.check('input[value=futu]')
   await page.check('#usBackup')
 }
 await Promise.all([page.waitForRequest(r=>r.url().includes('/history?')&&(cn?r.url().includes('prefer=tencent'):!r.url().includes('/opend/'))),click('providerSave')])
 await page.waitForSelector('#list .row')
 if(!cn)await page.waitForFunction(()=>stock.fallback&&document.getElementById('source').textContent.includes('Yahoo'))
 assert.deepEqual(errors,[])
 console.log(market,'tour, modules, keyboard, deduplication and routing passed')
 await page.close()
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
