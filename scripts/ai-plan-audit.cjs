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
 await page.evaluate(()=>document.getElementById('labOpen').click())
 await click('tourSkip')
 await click('aiOpen')
 const lines=['收盘站上五日线','成交量超过150万']
 const conditions=[{formula:'C>MA(C,5)',explanation:'收盘价站上五日线'},{formula:'V>1500000',explanation:'成交量条件'}]
 await page.route('https://api.deepseek.com/**',r=>{
   assert.deepEqual(JSON.parse(r.request().postDataJSON().messages[1].content),lines)
   return r.fulfill({json:{choices:[{message:{content:JSON.stringify({conditions})}}]}})
 })
 await page.fill('#aiPrompt',lines.join('\n'))
 await page.fill('#aiKey','mock-secret')
 await page.selectOption('#aiJoin','OR')
 await click('aiGenerate')
 await page.waitForSelector('#aiResult')
 assert.equal(await page.locator('#aiBreakdown>div').count(),2)
 const expr='(C>MA(C,5)) OR (V>1500000)'
 assert.equal(await page.inputValue('#aiCode'),expr)
 await page.fill('#aiStrategyName','多条件示例')
 await page.selectOption('#aiJoin','AND')
 assert.equal(await page.inputValue('#aiCode'),expr.replace(' OR ',' AND '))
 await page.selectOption('#aiJoin','OR')
 assert.equal(await page.inputValue('#aiStrategyName'),'多条件示例')
 await click('aiSave')
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('wd.strategy.19')))
 assert.equal(saved[0].groups[0].join,'OR')
 assert.deepEqual(saved[0].groups[0].rules.map(x=>x.source),conditions.map(x=>x.formula))
 assert.ok(!JSON.stringify(saved).includes('mock-secret'))
 await click('aiTest')
 await page.waitForFunction(()=>document.querySelector('#labStatus').textContent.includes('交易日'))
 assert.equal(await page.inputValue('#buyRule'),expr)
 assert.equal(await page.inputValue('#testScope'),'one')
 assert.equal(await page.inputValue('#aiKey'),'')
 await click('screenTab')
 await click('aiOpen')
 lines[0]='周线：收盘站上五周均线'
 lines[1]='月线：成交量超过150万'
 await page.fill('#aiPrompt',lines.join('\n'))
 await page.fill('#aiKey','mock-secret')
 await click('aiGenerate')
 await page.waitForSelector('#aiResult')
 assert.ok(await page.isHidden('#aiCode'))
 await page.fill('#aiStrategyName','跨周期示例')
 await click('aiSave')
 const merged=await page.evaluate(()=>JSON.parse(localStorage.getItem('wd.strategy.19')).at(-1))
 assert.deepEqual(merged.groups[0].rules.map(x=>x.period),['W','M'])
 await click('aiTest')
 await page.waitForFunction(()=>document.querySelector('#labStatus').textContent.includes('交易日'))
 assert.match(await page.innerText('#btSource'),/周线.*月线/)
 await click('screenTab')
 await click('aiOpen')
 await page.fill('#aiPrompt',lines.join('\n'))
 await page.fill('#aiKey','mock-secret')
 await click('aiGenerate')
 await click('aiApply')
 await page.waitForSelector('#mixPanel')
 assert.deepEqual(await page.locator('#mixPanel select[aria-label="周期"]').evaluateAll(xs=>xs.map(x=>x.value)),['W','M'])
 assert.deepEqual(errors,[])
 console.log(market,'AI plan OK')
 await page.close()
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
