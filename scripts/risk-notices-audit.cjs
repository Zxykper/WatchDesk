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
 await page.addInitScript(()=>localStorage.setItem('watchdesk.featureGuide.1.paperDock','seen'))
 await page.goto(url)
 assert.equal(await page.getAttribute('html','lang'),lang==='zh'?'zh-CN':'en')
 await click('tourSkip')
 await page.waitForSelector('#list .row:nth-child(2)')
 const open=id=>page.evaluate(id=>document.getElementById(id).click(),id)
 const verify=async id=>{
   const hint=page.locator('#'+id)
   await hint.waitFor({state:'visible'})
   await hint.scrollIntoViewIfNeeded()
   const info=await hint.evaluate(el=>{
     const r=el.getBoundingClientRect()
     return [el.innerText,el.scrollWidth-el.clientWidth,r.x,r.right-innerWidth,r.bottom-innerHeight]
   })
   assert.equal(/[\u3400-\u9fff]/.test(info[0]),lang==='zh',info[0])
   assert.ok(info[0]&&info[1]<=1&&info[2]>=-1&&info[3]<=1&&info[4]<=1,JSON.stringify([market,lang,id,info]))
 }
 for(const [button,id,close] of [['qualityBtn','quoteRisk','qualityClose'],['cnMarket','marketRisk','marketClose'],['aiReviewOpen','researchRisk','aiClose']]){
   await open(button)
   for(const width of [1366,390,320,720,1100]){
     await page.setViewportSize({width,height:740})
     await verify(id)
   }
   await open(close)
 }
 await open('paperOpen')
 await open('ptTrade')
 await verify('paperRisk')
 await open('ptAccount')
 await verify('returnsRisk')
 await page.setViewportSize({width:390,height:790})
 await verify('returnsRisk')
 await open('ptClose')
 await page.click('#mobileNav [data-mobtab=paper]')
 await page.click('[data-mobpaper=order]')
 await verify('paperRisk')
 await page.locator('#ptSend').scrollIntoViewIfNeeded()
 assert.ok(await page.locator('#ptSend').isVisible())
 console.log(lang,market,'risk notices OK')
 assert.deepEqual(errors,[])
 await page.close()
}
}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
