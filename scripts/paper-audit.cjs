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
 await page.route('**/history?*',r=>{return r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:cn?'贵州茅台':'Apple Incorporated',venue:'NASDAQ',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:320},(_,i)=>({date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:100+i%8,h:102+i%8,l:99+i%8,c:101+i%8,v:Math.round(1e6*(2+Math.sin(i*.3)))}))}})})
 const key=(cn?'cn:':'')+'watchdesk.paper.v1'
 await page.addInitScript(({key,cn,name})=>{
   window.localStorage.setItem('watchdesk.guide.1','seen')
   window.localStorage.setItem((cn?'cn:':'')+'watchdesk.v2',JSON.stringify([name]))
   const fills=[['buy',400,100],['sell',100,110],['sell',100,95]].map(([side,qty,price],i)=>({
     name,side,qty,price,time:'2025-12-1'+i+'T10:00',fee:1,tag:'',note:'test'
   }))
   window.localStorage.setItem(key,JSON.stringify({seed:100000,orders:[],fills,nav:{'2025-12-10':100000,'2025-12-11':105000,'2025-12-12':94500}}))
 },{key,cn,name})
 const click=id=>page.click('#'+id)
 await page.addInitScript(ids=>{for(const id of ids)window.localStorage.setItem('watchdesk.featureGuide.1.'+id,'seen')},["paperDock"])
 await page.goto(url)
 await page.waitForSelector('#list .row')
 await click('paperOpen')
 if(await page.getAttribute('#ptFold','aria-expanded')==='false')await click('ptFold')
 await page.waitForSelector('#ptLayer b[title*="模拟卖出"]')
 await page.locator('#ptTable button',{hasText:'止盈止损'}).click()
 await page.fill('#ptExitQty','100')
 await page.fill('#ptExitTp','120')
 await page.fill('#ptExitSl','80')
 await page.click('#ptProtectionForm button[type=submit]')
 await page.waitForSelector('#ptProtection',{state:'hidden'})
 const order=()=>page.evaluate(k=>JSON.parse(window.localStorage.getItem(k)).orders[0],key)
 assert.equal((await order()).status,'pending')
 await page.locator('#ptTable button',{hasText:'撤单'}).click()
 assert.equal((await order()).status,'cancelled')
 await click('ptAccount')
 await click('ptReview')
 const cards=await page.textContent('#ptReviewCards')
 for(const str of ['497.50','50.00%','10.00%'])assert.ok(cards.includes(str),cards)
 assert.equal(await page.locator('#ptContribution tbody tr').count(),1)
 const [file]=await Promise.all([page.waitForEvent('download'),click('ptReportSave')])
 const text=require('node:fs').readFileSync(await file.path(),'utf8')
 assert.ok(text.includes(name)&&text.includes('497.50')&&text.includes(cn?'CNY':'USD'))
 await page.selectOption('#ptReviewRange','7')
 assert.match(await page.textContent('#ptContribution'),/暂无卖出/)
 await click('ptOverview')
 await click('ptConfig')
 await click('ptClose')
 assert.deepEqual(errors,[])
 console.log(market,'markers, protection, cancellation and report export passed')
 await page.close()
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
