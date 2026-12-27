// Local Edge regression check. Isolated contexts and synthetic data, no account access.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
try{
server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
for(const lang of ['zh','en'])for(const market of ['cn','us']){
 const page=await browser.newPage({viewport:{width:1366,height:768}})
 page.setDefaultTimeout(6000)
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
 await page.addInitScript(l=>localStorage.setItem('watchdesk.lang',l),lang)
 await require('./acknowledge.cjs')(page)
 await page.goto(url)
 assert.equal(await page.getAttribute('html','lang'),lang==='zh'?'zh-CN':'en')
 await click('tourSkip')
 await page.waitForSelector('#list .row:nth-child(2)')
 await click('formula')
 await click('tourSkip')
 const source=require('node:fs').readFileSync(require.resolve('../tests/fixtures/tdx-wuguai.txt'),'utf8').replace(/\r/g,'').trim()
 const escaped=source.replace('<','\\<').replaceAll('*','\\*').replaceAll(';\n',';\\\n')
 for(const width of [390,320,720,721,1366]){
   await page.setViewportSize({width,height:width===390?844:660})
   const input=page.locator('#sourceBox textarea')
   if(width===390&&cn&&lang==='zh'&&process.env.WD_EDITOR_SCREEN)await page.screenshot({path:process.env.WD_EDITOR_SCREEN})
   if(width<=720){
     assert.ok(!await page.isVisible('#shelf'))
     await page.click('#edTabs [data-section=library]')
     assert.ok(await page.isVisible('#libSearch'))
     await page.click('#edTabs [data-section=code]')
   }
   await input.evaluate((el,text)=>{
     el.select()
     const data=new DataTransfer()
     data.setData('text/plain',text)
     el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,cancelable:true}))
   },escaped)
   assert.equal(await input.inputValue(),source)
   await page.waitForFunction(()=>document.querySelector('#validation').textContent.includes('✓'))
   await click('traceOpen')
   const trace=page.locator('#compat .conditionTrace')
   assert.match(await trace.innerText(),/DRAWLINE/)
   assert.ok(await trace.locator('button').count()>5)
   const row=trace.locator('button').filter({hasText:'C>五拐'}).first()
   await row.click()
   assert.equal(await input.evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd)),'C>五拐')
   const diff=await page.evaluate(()=>['editor','codeBox','edTabs'].map(id=>{const d=document.getElementById(id);return d.scrollWidth-d.clientWidth}))
   assert.ok(Math.max(...diff)<=1,[lang,market,width,diff].join(' '))
 }
 await page.setViewportSize({width:390,height:844})
 await page.setInputFiles('#txt',{name:'wuguai.txt',mimeType:'text/plain',buffer:Buffer.from(escaped)})
 await page.waitForSelector('#formulaFiles .conditionTrace')
 const preview=page.locator('#formulaFiles .importDetail textarea')
 assert.equal((await preview.inputValue()).trim(),source)
 await page.locator('#formulaFiles .conditionTrace button').filter({hasText:'C>五拐'}).first().click()
 assert.equal(await preview.evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd)),'C>五拐')
 console.log(lang,market,'diagnostics OK')
 assert.deepEqual(errors,[])
 await page.close()
}
}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
