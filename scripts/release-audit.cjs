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
 const fire=id=>page.evaluate(id=>document.getElementById(id).click(),id)
 const close=()=>page.evaluate(()=>document.querySelector('dialog[open]').close())
 if(cn){
   await fire('cnMarket');await click('smartWatch')
   await page.waitForSelector('#pulseScores button')
   assert.match(await page.textContent('#pulseScores'),/MA20/)
   await close();await fire('cnMarket');await click('smartMatrix')
   await page.waitForSelector('#matrix')
   await page.waitForFunction(()=>document.querySelector('#mxStatus').textContent.includes('检查于'))
   await page.setViewportSize({width:1024,height:640})
   await page.evaluate(()=>{
     const body=document.querySelector('#mxGrid tbody')
     while(body.rows.length<10)body.append(body.rows[0].cloneNode(true))
     for(const row of body.rows){
       row.signalPeriods=new Map([15,30,'M'].map(p=>[p,[{name:'KDJ',signal:'金叉'},{name:'MACD',signal:'死叉'}]]))
     }
     document.querySelector('#mxMin').dispatchEvent(new Event('change'))
   })
   await page.waitForSelector('#mxMore')
   for(const id of ['#alarmDialog','#mxGrid'])assert(await page.locator(id).evaluate(e=>e.scrollHeight<=e.clientHeight&&e.scrollWidth<=e.clientWidth))
   assert.equal(await page.locator('#mxGrid td:nth-child(2) small b').nth(2).textContent(),'月线')
   const first=await page.textContent('#mxRange')
   await click('mxMore')
   assert.notEqual(await page.textContent('#mxRange'),first)
   await click('mxBack')
   assert.equal(await page.textContent('#mxRange'),first)
   await page.setViewportSize({width:1366,height:768})
   await close()
 }
 await fire('objects')
 await page.click('#patternBox summary')
 await page.click('#patternList button:first-child')
 assert.match(await page.textContent('#objectList'),/十字星/)
 await close()
 await page.evaluate(cn=>{
   const rows=Array.from({length:12},(_,i)=>2025-i).map((y,i)=>({date:y+'-12-31',profit:1e8,revenue:(2+i)*1e8,unit:'USD'}))
   compareReports(document.querySelector(cn?'#cnReports':'#usReports'),rows,cn)
 },cn)
 const box=page.locator('.financialSummary')
 assert.match(await box.textContent(),/2.00 亿/)
 await box.locator('select').evaluate(el=>{el.value='net';el.onchange()})
 assert.match(await box.textContent(),/50.00%/)
 const profile=page.locator(cn?'#stockProfile':'#usProfile')
 await profile.evaluate(d=>d.showModal())
 const reports=profile.locator('.reportCompare'),toggle=reports.locator('.reportToggle')
 assert.equal(await reports.locator('table').isVisible(),false)
 assert.equal(await reports.locator('.financialSummary b').count(),3)
 await toggle.click()
 assert.equal(await reports.locator('table tr').count(),13)
 assert.equal(await reports.locator('.financialSummary b').count(),6)
 assert.ok(await reports.locator('table').isVisible())
 const viewport=page.viewportSize()
 for(const width of [1280,1100,960]){
   await page.setViewportSize({width,height:760})
   const last=reports.locator('table tr').last()
   await last.scrollIntoViewIfNeeded()
   assert.ok(await reports.evaluate(e=>[e,e.querySelector('.reportScroll')].every(n=>n.scrollHeight<=n.clientHeight+1)))
   assert.ok(await profile.evaluate(d=>d.scrollWidth<=d.clientWidth+1),market+' '+width+' profile overflow')
   assert.ok(await last.evaluate(row=>row.getBoundingClientRect().bottom<=row.closest('dialog').getBoundingClientRect().bottom+1))
 }
 await page.setViewportSize(viewport)
 await toggle.click()
 assert.equal(await reports.locator('select').inputValue(),'net')
 assert.equal(await reports.locator('table').isVisible(),false)
 await profile.evaluate(d=>d.close())
 await fire('paperOpen')
 if(await page.locator('#paperDock.ptFold').count())await click('ptFold')
 for(const button of await page.locator('#ptViews button').all()){
   await button.click()
   const span=await page.locator('#ptTable').evaluate(t=>[t.rows[0].cells.length,t.rows[1].cells[0].colSpan,t.rows[0].offsetWidth,t.rows[1].cells[0].offsetWidth])
   if(span[1]>1){assert.equal(span[0],span[1]);assert.ok(Math.abs(span[2]-span[3])<2)}
 }
 await fire('paperOpen')
 const secret='test-key-12345'
 let calls=0
 await page.route('https://api.deepseek.com/**',async route=>{
   calls++
   const request=route.request()
   assert.equal(request.headers().authorization,'Bearer '+secret)
   assert.ok(!request.postData().includes(secret))
   await route.fulfill({json:{choices:[{message:{content:JSON.stringify({formula:'C>MA(C,20)',explanation:'收盘价站上20日均线'})}}]}})
 })
 await fire('labOpen')
 await click('aiOpen')
 await page.fill('#aiKey',secret)
 await page.fill('#aiPrompt','站上20日线')
 assert.equal(calls,0)
 await click('aiGenerate')
 await page.waitForSelector('#aiResult')
 assert.match(await page.textContent('#aiState'),/已通过/)
 await page.fill('#aiCode','C>REF(C,-1)')
 await click('aiApply')
 assert.match(await page.textContent('#aiState'),/未通过/)
 await page.fill('#aiCode','C>MA(C,20)')
 await click('aiApply')
 assert.equal(await page.inputValue('#screenRule'),'C>MA(C,20)')
 await click('aiOpen')
 assert.equal(await page.inputValue('#aiKey'),'')
 await page.fill('#aiKey',secret)
 await page.selectOption('#aiProvider','Ollama')
 assert.equal(await page.inputValue('#aiKey'),'')
 await page.selectOption('#aiProvider','DeepSeek')
 await page.fill('#aiKey',secret)
 await page.fill('#aiPrompt','站上20日线')
 await click('aiGenerate')
 await click('aiDraft')
 await page.locator('#mixPanel button',{hasText:'保存策略'}).click()
 assert.ok(await page.evaluate(()=>localStorage.getItem('wd.strategy.19').includes('C>MA(C,20)')))
 assert.ok(!await page.evaluate(s=>JSON.stringify([localStorage,sessionStorage]).includes(s),secret))
 await click('screenTab')
 await click('testTab')
 const originalSize=page.viewportSize()
 for(const [width,height] of [[1366,768],[1100,720],[1024,640],[860,760],[800,600],[768,720]]){
   await page.setViewportSize({width,height})
   const layout=await page.evaluate(()=>{
     const lab=document.querySelector('#lab'),run=document.querySelector('#labRun')
     const bounds=lab.getBoundingClientRect(),button=run.getBoundingClientRect()
     return [lab.scrollWidth-lab.clientWidth,lab.scrollHeight-lab.clientHeight,
       button.height>0&&button.bottom<=Math.min(innerHeight,bounds.bottom)&&button.top>=bounds.top]
   })
   assert.deepEqual(layout,[0,0,true],market+' '+width+'x'+height+' '+layout)
 }
 await page.setViewportSize(originalSize)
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
