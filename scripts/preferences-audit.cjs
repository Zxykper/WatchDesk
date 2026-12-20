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
 const gap='2025-11-03'
 if(cn)await page.route('**/adjusted?*',r=>r.fulfill({json:{name,data:[{date:gap,v:200}]}}))
 let calls=0;await page.route('**/history?*',r=>{calls++;return r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:cn?'贵州茅台':'Apple Incorporated',venue:'NASDAQ',remote:true,status:'样本',gapDates:cn?[gap]:[],fetched:Date.now(),data:Array.from({length:320},(_,i)=>({date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:100+i%8,h:102+i%8,l:99+i%8,c:101+i%8,v:Math.round(1e6*(2+Math.sin(i*.3)))})).filter(b=>!cn||b.date!==gap)}})})
 const other=cn?'000001.SZ':'MSFT'
 const key=(cn?'cn:':'')+'watchdesk.v2'
 await page.addInitScript(({key,name,other})=>window.localStorage.setItem(key,JSON.stringify([name,other])),{key,name,other})
 const click=s=>page.click('#'+s),press=k=>page.keyboard.press(k)
 await page.goto(url)
 await click('tourSkip')
 await page.waitForSelector('#list .row:nth-child(2)')
 const tab=i=>page.locator('#prefNav button').nth(i).click()
 const launch=id=>page.click('#prefContent [data-open="'+id+'"]')
 if(cn){
   await click('preferencesOpen')
   await tab(2)
   await page.check('#estimateDaily')
   await page.waitForFunction(()=>document.querySelector('#estimateStatus').textContent.includes('推算 1 根'))
   assert.deepEqual(await page.evaluate(()=>[rows.length,stock.data.length,dailyView().bars.length,dailyView().bars.find(b=>b.estimated).date]),[319,319,320,gap])
   await click('prefClose')
   const point=await page.evaluate(()=>{
     const rect=cv.getBoundingClientRect(),view=dailyView()
     return [rect.left+(view.bars.findIndex(b=>b.estimated)-view.slots[end-Math.min(count,rows.length)]+.5)*step,rect.top+100]
   })
   await page.mouse.move(...point)
   await page.waitForFunction(()=>document.querySelector('#ohlc').textContent.includes('虚线推算'))
   await click('preferencesOpen')
   await tab(2)
   await page.uncheck('#estimateDaily')
   assert.equal(await page.evaluate(()=>dailyView()),null)
   await click('prefClose')
 }
 await page.setViewportSize({width:866,height:1250})
 await press('Control+k')
 for(const [q,id] of [['HQZX','cnMarket'],['hang qing zhong xin','cnMarket'],['yj','alarmBtn'],['monipan','paperOpen'],['gsbjq','formula'],['celueku','strategiesOpen'],['zhibiaozhongxin','settings']]){
   await page.fill('#featureQuery',q)
   assert.equal(await page.locator('#featureItems button[data-target]').first().getAttribute('data-target'),id,q)
 }
 await click('featuresClose')
 await click('preferencesOpen')
 await tab(4)
 const size=await page.locator('#preferences').evaluate(d=>[d.offsetHeight,d.getBoundingClientRect().bottom-d.querySelector('.prefBody').getBoundingClientRect().bottom])
 assert.ok(size[0]<=590&&size[1]<6,JSON.stringify(size))
 for(const q of ['zhangdiese','ZDS','shen hai lan']){
   await page.fill('#prefSearch',q)
   assert.ok(await page.locator('#prefContent [data-open="appearanceBtn"]').isVisible(),q)
 }
 await click('prefClose')
 for(const width of [1366,1100,980,640]){
   await page.setViewportSize({width,height:760})
   await click('preferencesOpen')
   for(let i=0;i<6;i++){
     await tab(i)
     if(cn&&i===2){
       const checks=await page.locator('#dailyIntegrity label').evaluateAll(labels=>labels.map(label=>{
         const range=document.createRange()
         range.selectNodeContents(label.firstChild)
         return [range.getClientRects().length,label.querySelector('input').getBoundingClientRect().right]
       }))
       assert.deepEqual(checks.map(([lines])=>lines),[1,1],String(width))
       assert.equal(checks[0][1],checks[1][1])
     }
     assert.equal(await page.locator('.prefPage:visible').count(),1)
     assert.ok(await page.locator('#prefContent').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
   }
   await click('prefClose')
 }
 await page.setViewportSize({width:1100,height:760})
 await press('Control+k')
 await page.fill('#featureQuery','设置中心')
 await page.locator('#featureItems').getByText('设置中心',{exact:true}).first().click()
 await tab(0)
 for(const [index,id] of [[0,'rulesButton'],[0,'markButton'],[0,'paneMenu'],[1,'keyboardSettings'],[1,'columns'],[1,'deskOpen']]){
   await tab(index)
   await launch(id)
   await page.waitForSelector('dialog[open]:not(#preferences)')
   await press('Escape')
   await page.waitForSelector('#preferences[open]')
 }
 await tab(0)
 await page.fill('#prefSearch','涨跌色')
 assert.equal(await page.locator('#prefContent [data-open]:visible').count(),1)
 await page.fill('#prefSearch','不存在的选项')
 assert.ok(await page.isVisible('#prefEmpty'))
 await press('Escape')
 assert.ok(await page.isVisible('#preferences'))
 await page.fill('#prefSearch','备份')
 assert.ok(await page.isVisible('#prefBackup'))
 await tab(0)
 await page.click('[data-theme-pick="carbon"]')
   assert.equal(await page.getAttribute('body','data-theme'),'carbon')
   await page.click('[data-theme-pick="night"]')
   assert.equal(await page.getAttribute('body','data-theme'),'night')
   await launch('appearanceBtn')
 await page.selectOption('#theme','light')
 await click('applyTheme')
 await page.waitForFunction(()=>document.querySelector('#prefPalette').textContent.includes('浅色'))
 await tab(2)
 await launch('feedSummary')
 await click('providerClose')
 await click('prefBackup')
 await page.waitForSelector('#backupSave')
 await click('deskClose')
 await tab(3)
 assert.equal(await page.innerText('#prefToggle'),await page.textContent('#desktopToggle'))
 await tab(4)
 await page.selectOption('#prefProvider','Ollama')
 await page.fill('#prefModel','local-demo')
 await click('prefApply')
 await click('prefClose')
 await page.evaluate(()=>document.querySelector('#aiOpen').click())
 assert.equal(await page.inputValue('#aiModel'),'local-demo')
 assert.equal(await page.inputValue('#aiProvider'),'Ollama')
 assert.equal(await page.inputValue('#aiKey'),'')
 await click('aiClose')
 const modelKey=(cn?'cn:':'')+'watchdesk.ai.model.v1'
 const saved=()=>page.evaluate(k=>JSON.parse(window.localStorage.getItem(k)),modelKey)
 assert.equal(await saved(),null)
 await click('preferencesOpen')
 await tab(4)
 await page.fill('#prefModel','sk-do-not-save')
 await click('prefSaveModel')
 assert.equal(await saved(),null)
 await page.fill('#prefModel','qwen3:8b')
 await click('prefSaveModel')
 assert.deepEqual(await saved(),{service:'Ollama',model:'qwen3:8b'})
 await page.selectOption('#prefProvider','custom')
 assert.ok(await page.isDisabled('#prefSaveModel'))
 await page.reload()
 await page.waitForSelector('#list .row:nth-child(2)')
 assert.equal(await page.inputValue('#aiModel'),'qwen3:8b')
 assert.equal(await page.inputValue('#aiProvider'),'Ollama')
 await click('preferencesOpen')
 await tab(4)
 await click('prefResetModel')
 assert.equal(await saved(),null)
 assert.equal(await page.inputValue('#aiProvider'),'DeepSeek')
 assert.deepEqual(errors,[])
 console.log(market,'settings OK')
 await page.close()
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
