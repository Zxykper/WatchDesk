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
 await click('formula')
 await click('tourSkip')
 await page.route('**/reports?*',r=>r.fulfill({json:{rows:[{date:'2024-12-31',notice:'2025-01-02',profit:123}]}}))
 const draft=page.locator('#codeBox textarea')
 await click('weeklyTrend')
 await click('compatOpen')
 assert.equal(await page.locator('#compatItems button strong').evaluateAll(items=>items.filter(x=>x.textContent.includes('#')).length),4)
 await click('compatClose')
 await draft.fill(cn?'线:INDEXC+FINANCE(30)+WINNER(C);':'线:MA(C,5);')
 await page.waitForFunction(()=>document.querySelector('#validation').textContent.includes('通过'))
 await click('compatOpen')
 assert.ok(await page.locator('#compatItems button').count())
 assert.match(await page.innerText('#compatSummary'),/通过/)
 page.on('dialog',d=>d.accept())
 await page.route('https://api.deepseek.com/**',r=>r.fulfill({json:{choices:[{message:{content:JSON.stringify({formula:'新线:MA(C,5);',explanation:'mock'})}}]}}))
 await click('compatFix')
 await page.fill('#aiKey','mock-only')
 await click('aiGenerate')
 await click('aiApply')
 assert.equal(await draft.inputValue(),'新线:MA(C,5);')
 assert.deepEqual(errors,[])
 await page.close()
 console.log(market,'compatibility OK')
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
