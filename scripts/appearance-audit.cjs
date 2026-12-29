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
 const key=(cn?'cn:':'')+'wd7.appearance'
 await page.addInitScript(l=>{localStorage.setItem('watchdesk.lang',l);localStorage.setItem('watchdesk.guide.1','seen')},lang)
 await page.emulateMedia({colorScheme:'light'})
 await require('./acknowledge.cjs')(page)
 await page.goto(url)
 await page.waitForFunction(()=>stock.remote)
 await page.evaluate(()=>document.querySelector('#downloadLater')?.click())
 const theme=t=>page.waitForFunction(t=>document.body.dataset.theme===t&&document.documentElement.style.colorScheme===(t==='light'?'light':'dark'),t)
 const open=()=>page.evaluate(()=>document.querySelector('#appearanceBtn').click())
 await theme('light')
 const count=calls
 for(const scheme of ['dark','light']){
   await page.emulateMedia({colorScheme:scheme})
   await theme(scheme==='dark'?'night':'light')
   if(scheme==='dark')assert.equal(calls,count)
   await open()
   await page.selectOption('#appearanceMode','schedule')
   for(const width of [320,390,720,721,1024,1366]){
     await page.setViewportSize({width,height:width===1024?600:740})
     await page.locator('#applyTheme').scrollIntoViewIfNeeded()
     const overflow=await page.evaluate(()=>{
       const d=document.querySelector('#appearance'),b=d.getBoundingClientRect(),a=d.querySelector('#applyTheme').getBoundingClientRect()
       return Math.max(d.scrollWidth-d.clientWidth,-b.left,b.right-innerWidth,-b.top,b.bottom-innerHeight,a.bottom-b.bottom)
     })
     assert.ok(overflow<=1,[market,lang,width,scheme,overflow].join(' '))
   }
   await page.click('#cancelTheme')
   for(const width of [390,1366]){
     await page.setViewportSize({width,height:780})
     for(const [btn,id,close] of [['alarmBtn','alarmDialog','closeAlarm'],['settings','indicatorDialog','hubClose'],['journalOpen','journal','jClose'],['formula','editor','closeEditor']]){
       await page.evaluate(btn=>document.getElementById(btn).click(),btn)
       const bounds=await page.evaluate(id=>{
         const d=document.getElementById(id),b=d.getBoundingClientRect()
         return d.open&&b.width>0&&b.left>=-1&&b.right<=innerWidth+1&&b.top>=-1&&b.bottom<=innerHeight+1&&getComputedStyle(d).colorScheme
       },id)
       assert.equal(bounds,scheme,[lang,market,width,id].join(' '))
       await page.evaluate(btn=>document.getElementById(btn).click(),close)
     }
   }
 }
 await open()
 await page.selectOption('#theme','carbon')
 await page.selectOption('#appearanceMode','schedule')
 await page.fill('#lightAt','19:00')
 assert.ok(await page.isDisabled('#applyTheme'))
 await page.fill('#lightAt','07:00')
 const clock=async hour=>{
   await page.clock.setFixedTime(new Date(2026,1,1,hour))
   await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
 }
 await clock(19)
 await page.click('#applyTheme')
 await theme('carbon')
 await clock(7)
 await theme('light')
 for(const mode of ['dark','light']){
   await open()
   await page.selectOption('#appearanceMode',mode)
   await page.click('#applyTheme')
   await page.emulateMedia({colorScheme:mode==='dark'?'light':'dark'})
   await theme(mode==='dark'?'carbon':'light')
 }
 // A legacy preference in the other market must not override an explicit device choice.
 const opposite=(cn?'':'cn:')+'wd7.appearance'
 await page.evaluate(k=>window.localStorage.setItem(k,JSON.stringify({theme:'night',up:'#135790',down:'#024680'})),opposite)
 await page.goto(url.replace('market='+market,'market='+(cn?'us':'cn')))
 await theme('light')
 assert.equal(await page.evaluate(()=>appearanceSnapshot().up),'#135790')
 await page.evaluate(()=>saveAppearance({...appearanceSnapshot(),mode:'dark',darkTheme:'carbon'}))
 await page.goto(url)
 await theme('carbon')
 await page.evaluate(k=>{
   window.localStorage.removeItem('watchdesk.theme.v1')
   window.localStorage.setItem(k,JSON.stringify({theme:'carbon',up:'#123456',down:'#987654'}))
 },key)
 await page.emulateMedia({colorScheme:'light'})
 await page.reload()
 await theme('carbon')
 assert.equal(await page.evaluate(()=>appearanceSnapshot().up),'#123456')
 assert.deepEqual(errors,[])
 console.log(lang,market,'appearance passed')
 await page.close()
}
}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
