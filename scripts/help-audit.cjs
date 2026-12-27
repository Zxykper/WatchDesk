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
 await require('./acknowledge.cjs')(page)
 await page.goto(url)
 const click=id=>page.click('#'+id)
 await click('tourSkip')
 await page.waitForFunction(()=>stock.remote)
 await click('guideOpen')
 const ids=await page.locator('[data-lesson]').evaluateAll(nodes=>nodes.map(n=>n.dataset.lesson))
 assert.equal(ids.length,new Set(ids).size)
 assert.ok(ids.length>40)
 console.log(market,ids.length,'lessons')
 for(const width of [400,820,1100]){
   await page.setViewportSize({width,height:720})
   await page.waitForTimeout(100)
   for(const id of ['learn','learnList','learnNav']){
     assert.ok(await page.locator('#'+id).evaluate(n=>n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1),id+' '+width)
   }
   assert.equal(await page.isVisible('#learnTry'),false)
   if(width===400)await page.selectOption('#learnCategory','常见问题')
   else await page.click('#learnNav button:has-text("常见问题")')
   assert.equal(await page.locator('[data-lesson]:visible').count(),3)
   if(width===400)await page.selectOption('#learnCategory','全部')
   else await page.click('#learnNav button:has-text("全部")')
 }
 for(const q of ['模拟盘','monipan','mnp']){
   await page.fill('#learnFind',q)
   assert.ok(await page.isVisible('[data-lesson=paperDock]'),q)
 }
 await page.fill('#learnFind','')
 await page.uncheck('#learnAuto')
 for(const id of ids){
   if(!await page.isVisible('#learn'))await click('guideOpen')
   const target=page.locator('[data-lesson="'+id+'"]')
   while(!await target.isVisible()&&await page.isEnabled('#learnNext'))await page.evaluate(()=>document.getElementById('learnNext').click())
   await target.click()
   if(id.startsWith('try')){
     for(const label of [['MA5 上穿 MA20','样本自选组','运行选股'],['均线:MA(C,5);','主图','试算公式'],['模拟买入','100 股','核对预计金额']][+id.at(-1)]){
       await page.locator('#tryContent').getByText(label,{exact:true}).click()
     }
     assert.match(await page.innerText('#tryContent'),/命中 1 只|10.20|1000 元/)
     await click('tryBack');continue
   }
   if(id==='kgFromTour'){
     while(await page.isVisible('#keyGuide'))await click('kgNext')
     await page.waitForSelector('#learn[open]')
     continue
   }
   await page.waitForSelector('#tour[open]')
   if(['timeBar','restartGuide','editor'].includes(id)){
     while(await page.isVisible('#tour'))await click('tourNext')
     await page.waitForSelector('#learn[open]')
     assert.ok(await target.isVisible(),id)
     assert.equal(await page.locator('dialog[open]').count(),1)
     continue
   }else await click('tourSkip')
   await page.evaluate(()=>{for(const dlg of document.querySelectorAll('dialog[open]'))dlg.close()})
   await page.waitForTimeout(30)
 }
 assert.equal(await page.locator('#learnMeter').evaluate(n=>n.value),7)
 await page.fill('#learnFind','公式编辑器')
 await page.click('[data-lesson=editor]')
 await page.waitForSelector('#tour[open]')
 while(await page.isVisible('#tour'))await click('tourNext')
 await page.waitForSelector('#learn[open]')
 assert.equal(await page.inputValue('#learnFind'),'公式编辑器')
 await click('learnClose')
 await click('preferencesOpen')
 await page.click('#prefNav button:has-text("关于观澜")')
 assert.match(await page.innerText('#aboutDesk'),/zxy[\s\S]+watchdesk.dev@gmail.com/)
 await click('prefClose')
 assert.deepEqual(errors,[])
 await page.close()
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
