// Local Edge regression check. Isolated contexts and synthetic data, no account access.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('./server')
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
 await page.goto(url)
 await click('tourSkip')
 await page.waitForSelector('#list .row:nth-child(2)')
 await click('guideOpen')
 await click('tourNext')
 await click('tourSkip')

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
 await click('keyApply')
 await click('deskClose')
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
