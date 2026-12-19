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
 const payloads=[]
 await page.route('https://api.deepseek.com/**',r=>{
   payloads.push(r.request().postDataJSON().messages[1].content)
   const report={trend:'趋势样本',volume:'量价样本',signals:'信号样本',position:'持仓样本',limits:'<b>风险</b>'}
   return r.fulfill({json:{choices:[{message:{content:JSON.stringify(report)}}]}})
 })
 await page.evaluate(name=>localStorage.setItem('watchdesk.journal.v1',JSON.stringify([{name,time:'2025-05-02T11:00',side:'buy',qty:123456,price:88.25,fee:0,tag:'private',note:'private'}])),name)
 await click('profileOpen')
 await page.click((cn?'#cnDiagnosis':'#usDiagnosis')+' button')
 const initial=await page.textContent('#aiReviewPreview')
 assert.ok(initial.includes(name)&&initial.includes('RSI14'))
 assert.equal(await page.inputValue('#aiReviewBook'),'')
 await page.fill('#aiKey','mock-secret')
 assert.equal(payloads.length,0)
 await click('aiGenerate')
 await page.waitForSelector('#aiReviewReport')
 assert.deepEqual(payloads,[initial])
 assert.doesNotMatch(initial,/持仓|private|mock-secret/)
 assert.doesNotMatch(await page.innerText('#aiReviewReport'),/持仓样本/)
 assert.equal(await page.locator('#aiReviewReport b').count(),0)
 await page.selectOption('#aiReviewBook','journal')
 const next=await page.textContent('#aiReviewPreview')
 assert.equal(next,initial+'\n交易日志 · 当前持仓成本均价 88.25')
 await click('aiGenerate')
 await page.waitForSelector('#aiReviewReport')
 assert.deepEqual(payloads,[initial,next])
 assert.match(await page.innerText('#aiReviewReport'),/持仓样本/)
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#aiReviewReport').getByRole('button',{name:/^导出报告/}).click()])
 const file=require('node:fs').readFileSync(await download.path(),'utf8')
 assert.match(file,/成本均价 88.25/)
 assert.doesNotMatch(file,/mock-secret|private/)
 await page.selectOption('#aiReviewBook','paper')
 assert.equal(await page.textContent('#aiReviewPreview'),initial)
 await click('aiClose')
 await press('Escape')
 await press('Control+k')
 await page.fill('#featureQuery','AI 智能复盘')
 await page.locator('#featureItems').getByText('AI 智能复盘',{exact:true}).first().click()
 assert.equal(await page.inputValue('#aiKey'),'')
 assert.equal(await page.inputValue('#aiReviewBook'),'')
 assert.equal(await page.textContent('#aiReviewPreview'),initial)
 await click('aiClose')
 assert.deepEqual(errors,[])
 console.log(market,'AI review OK')
 await page.close()
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
