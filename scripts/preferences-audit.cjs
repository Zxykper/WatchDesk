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
 await page.goto(url)
 await click('tourSkip')
 await page.waitForSelector('#list .row:nth-child(2)')
 const tab=i=>page.locator('#prefNav button').nth(i).click()
 const launch=id=>page.click('#prefContent [data-open="'+id+'"]')
 for(const width of [1366,1100,980,640]){
   await page.setViewportSize({width,height:760})
   await click('preferencesOpen')
   for(let i=0;i<6;i++){
     await tab(i)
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
 assert.deepEqual(errors,[])
 console.log(market,'settings OK')
 await page.close()
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
