const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
try{
server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
const base='http://127.0.0.1:'+server.address().port
await Promise.all(['cn','us'].flatMap(market=>[[390,844],[1366,768]].map(async([width,height])=>{
 const page=await browser.newPage({viewport:{width,height}}),errors=[],where=market+' '+width
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 await page.route('**/history?*',r=>r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:'Sample',venue:'NASDAQ',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:120},(_,i)=>({date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:100+i%8,h:102+i%8,l:99+i%8,c:101+i%8,v:1e6}))}}))
 await page.addInitScript(()=>{for(const prefix of ['','cn:'])window.localStorage.setItem(prefix+'watchdesk.featureGuide.1.indicatorDialog','seen')})
 if(market==='us')await page.addInitScript(()=>localStorage.setItem('watchdesk.lang','en'))
 await require('./acknowledge.cjs')(page)
 await page.goto(base+'/?market='+market)
 await page.click('#tourSkip')
 await page.waitForFunction(()=>stock.remote)
 await page.evaluate(()=>document.getElementById('learnAuto').checked=false)
 for(const id of ['chart','settings','featuresBtn','preferencesOpen','alarmBtn','journalOpen','cnMarket','formula','labOpen']){
   if(id!=='chart')await page.evaluate(id=>document.getElementById(id).click(),id)
   await page.waitForTimeout(170)
   const sizes=width>720?[721,1100,1366]:[320,390,720]
   for(const w of sizes){
     await page.setViewportSize({width:w,height})
     for(const theme of ['night','light','carbon']){
       const result=await page.evaluate(async theme=>{
         setAppearance({mode:theme==='light'?'light':'dark',darkTheme:theme})
         await new Promise(requestAnimationFrame)
         const d=document.querySelector('dialog[open]')
         const buttons=[...document.querySelectorAll('#periods button')].filter(b=>b.getClientRects().length)
         const rects=buttons.map(b=>b.getBoundingClientRect())
         const gaps=rects.slice(1).map((r,i)=>r.left-rects[i].left)
         const bar=document.querySelector('#timeBar').getBoundingClientRect()
         const active=buttons.find(b=>b.classList.contains('on'))?.getBoundingClientRect()
         return {dialog:d?.id,overflow:d?d.scrollWidth-d.clientWidth:0,
           modes:buttons.map(b=>b.dataset.mode||b.id).join(','),delta:Math.max(...gaps)-Math.min(...gaps),
           visible:active?.left>=bar.left-1&&active?.right<=bar.right+1}
       },theme)
       const tag=[market,id,w,theme,JSON.stringify(result)].join(' ')
       if(id!=='chart')assert.ok(result.dialog&&result.overflow<=1,tag)
       else if(w<=720){
         assert.equal(result.modes,(market==='cn'?'cnTrend,':'')+'1,5,15,30,60,D,W,M',tag)
         assert.ok(result.delta<=1&&result.visible,tag)
       }
     }
   }
   await page.setViewportSize({width,height})
   if(id==='settings'){
     await page.locator('#hubCats button').last().click()
     await page.waitForSelector('#hubCats button.on[aria-pressed=true]')
     await page.locator('#hubCats button').first().click()
   }
   if(width===390&&process.env.WD_SHOTS)await page.screenshot({path:process.env.TEMP+'/wd46'+market+id+'.png',clip:{x:0,y:0,width:390,height:330}})
   await page.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()))
 }
 console.log(where,'menus passed')
 await page.close()
 assert.deepEqual(errors,[])
})))
}finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
