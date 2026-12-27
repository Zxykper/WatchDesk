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
 const readExport=async selector=>{
   const [download]=await Promise.all([page.waitForEvent('download'),page.click(selector)])
   return JSON.parse(await require('node:fs/promises').readFile(await download.path(),'utf8'))
 }
 const original='Keep:MA(C,5);'
 await draft.fill(original)
 const file=(name,source)=>({name,mimeType:'text/plain',buffer:Buffer.from(source)})
 const text='A:MA(C,2);\r\nB:BAD(C)+BAD(O);\r\nF:FINANCE ( 999 );'
 for(const width of [320,390,720,721,1366]){
   await page.setViewportSize({width,height:690})
   await page.setInputFiles('#txt',file('price.tdx','PX:C;'))
   await page.waitForSelector('#formulaFiles[open]')
   const samples=await readExport('#batchTools button:nth-last-child(2)')
   assert.equal(samples[0].expected.length,20)
   await click('closeFiles')
   const {date,value}=samples[0].expected[0]
   await page.setInputFiles('#txt',[file('price.csv','日期,PX\n'+date+','+value),file('price.tdx','PX:C;')])
   await page.waitForSelector('#formulaFiles[open]')
   const [paired]=await readExport('#batchTools button:last-child')
   assert.equal(paired.diagnostic.comparison.matched,1)
   await click('closeFiles')
   for(const delta of [0,1]){
     samples[0].expected[0].value+=delta
     await page.setInputFiles('#txt',file('values.json',JSON.stringify(samples)))
     await page.waitForSelector('#formulaFiles[open]')
     assert.equal(await page.locator('#formulaFileList input[type=checkbox]').count(),1-delta)
     const [report]=await readExport('#batchTools button:last-child')
     assert.equal(report.diagnostic.comparison.matched,20-delta)
     if(delta)await page.waitForSelector('.importDetail pre')
     assert.ok(await page.locator('#formulaFiles').evaluate(x=>x.scrollWidth<=x.clientWidth+1))
     await click('closeFiles')
   }
   await page.setInputFiles('#txt',file('bad.txt',text))
   await page.waitForSelector('#formulaFiles[open] .diagnosticRows')
   assert.equal(await draft.inputValue(),original)
   assert.equal(await page.locator('#formulaFileList input[type=checkbox]').count(),0)
   const ref=page.locator('.diagnosticRows button').filter({hasText:'BAD × 2'})
   await ref.click()
   const selected=()=>page.locator('.importDetail textarea').evaluate(x=>[x.selectionStart,x.value.slice(x.selectionStart,x.selectionEnd)])
   assert.deepEqual(await selected(),[13,'BAD'])
   await ref.click()
   assert.deepEqual(await selected(),[20,'BAD'])
   assert.ok(await page.locator('#formulaFiles').evaluate(x=>x.scrollWidth<=x.clientWidth+1))
   await click('fileDirectory')
   await page.fill('#fnQuery','FINANCE(46)')
   assert.equal(await page.locator('#fnRows>div').count(),1)
   assert.ok(await page.locator('#fnBrowser').evaluate(x=>x.scrollWidth<=x.clientWidth+1))
   if(width===390){
     await page.selectOption('#fnFilter','依赖数据')
     await page.selectOption('#fnGroup','财务与动态行情')
     assert.deepEqual((await readExport('#fnExport')).map(x=>x.name),['FINANCE(46)'])
   }
   await click('fnExit')
   await click('closeFiles')
 }
 await page.setInputFiles('#txt',[file('bad.txt',text),file('ok.tdx','GOOD:MA(C,3);')])
 await page.waitForSelector('#formulaFiles[open]')
 assert.equal(await page.locator('#formulaFileList input[type=checkbox]').count(),1)
 const summary=await readExport('#batchTools button:last-child')
 assert.equal(summary[0].diagnostic.error.line,2)
 assert.equal(summary[1].diagnostic.passed,true)
 assert.ok(!JSON.stringify(summary).includes('GOOD:MA'))
 await page.locator('#formulaFileList button').filter({hasText:'载入编辑器'}).first().click()
 assert.equal(await draft.evaluate(x=>x.value.slice(x.selectionStart,x.selectionEnd)),'BAD')
 assert.deepEqual(errors,[])
 await page.close()
 console.log(market,'import diagnostics OK')
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
