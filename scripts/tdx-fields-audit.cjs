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
 for(const [route,row] of Object.entries({equity:{total:1000,listed:700,free:450},reports:{revenue:100,industry:'银行',board:'BK0475'},balance:{assets:400,equity:100,debtRatio:30,currentAssets:200,currentDebt:100},cash:{operatingCash:10},flow:{net:10000,large:0,huge:10000}})){
   await page.route('**/'+route+'?*',r=>r.fulfill({json:{name,rows:[{date:route==='flow'?'2025-12-17':'2024-12-31',notice:'2025-01-02',...row}]}}))
 }
 if(cn)await page.evaluate(()=>{
   const time=Date.parse(rows.at(-1).date+'T14:00:00+08:00')
   snapshotFailed=false
   ticks.set(stock.name,{name:stock.name,time,price:11,prev:10,low:9,high:12})
 })
 for(const width of [320,360,720,721,1366]){
   await page.setViewportSize({width,height:620})
   for(const [key,label] of Object.entries({pivotLine:'连线',sarPrice:'PSAR',sarFlip:'TURNING',periodBreak:'上周高',moneyIndex:'MFI',...(cn?{liveMove:'MOVE',watchRank:'RANKX',equityFloat:'EQUITYPC',balanceTest:'DEBT',boardTest:'MAINBOARD',costWindow:'近期',cashQuality:'现金营收比',orderFlow:'MAIN'}:{})})){
     if(width<=720)await page.click('#edTabs [data-section=samples]')
     const box=await page.locator('#moreSamples').boundingBox()
     await page.selectOption('#moreSamples',key)
     try{
       await page.waitForFunction(label=>document.querySelector('#validation').textContent.includes('✓')&&document.querySelector('#edLegend').textContent.includes(label),label)
     }catch(e){console.error(width,key,await page.innerText('#validation'),await page.innerText('#error'),await page.innerText('#edLegend'));throw e}

     assert.ok(box&&box.x>=0&&box.x+box.width<=width,JSON.stringify(box))
   }
   const input=page.locator('#sourceBox textarea')
   if(cn){
     await input.fill('TOTALX:FINANCE(1);LISTEDX:FINANCE(7);FREEX:FINANCE(46);')
     await page.waitForFunction(()=>document.querySelector('#edLegend').textContent.includes('FREEX')&&document.querySelector('#validation').textContent.includes('✓'))
   }
   await page.selectOption('#pane','main')
   await input.fill('AVGX:MA(C,5);QTYX:VOL;HISTX:MACD.MACD,COLORSTICK;')
   await page.waitForFunction(()=>document.querySelector('#edLegend').textContent.includes('AVGX')&&/非价格|non-price/i.test(document.querySelector('#previewInfo').textContent))
   assert.ok(await page.evaluate(()=>document.querySelector('#editor').scrollWidth<=document.querySelector('#editor').clientWidth+1))
   console.log(lang,market,width,'OK')
 }
 assert.deepEqual(errors,[])
 await page.close()
}
}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
