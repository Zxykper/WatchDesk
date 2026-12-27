// Local Edge regression check. Isolated contexts and synthetic data, no account access.
// Bottom panels stay inside the window on short screens, and hidden footer tools stay reachable.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
try{
server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
const base='http://127.0.0.1:'+server.address().port,problems=[]
await Promise.all([[970,548],[970,500],[1194,674],[1366,768]].map(async([width,height])=>{
 const page=await browser.newPage({viewport:{width,height}})
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>problems.push(width+'x'+height+' '+e.message))
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 await page.route('**/history?*',r=>r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:'Sample',venue:'NASDAQ',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:320},(_,i)=>{const c=100+12*Math.sin(i/9);return {date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:c-1,h:c+2,l:c-2,c,v:1e6}})}}))
 await page.addInitScript(()=>window.localStorage.setItem('watchdesk.featureGuide.1.paperDock','seen'))
 await require('./acknowledge.cjs')(page)
 await page.goto(base+'/?market=us')
 await page.click('#tourSkip')
 await page.waitForFunction(()=>stock.remote)
 await page.evaluate(()=>{formulas.main="A:MA(C,5);B:MA(C,20);DRAWTEXT(CROSS(A,B),L,'金叉');DRAWTEXT(CROSS(B,A),H,'死叉');";refresh()})
 const check=async(name,panel)=>{
   await page.waitForTimeout(200)
   const found=await page.evaluate(panel=>{
     const box=document.querySelector(panel).getBoundingClientRect(),section=document.querySelector('main>section')
     return {top:box.top,bottom:box.bottom,height:box.height,chart:document.querySelector('#studio').clientHeight,extra:section.scrollHeight-section.clientHeight,window:innerHeight}
   },panel)
   if(found.bottom>found.window+1||found.extra>1||found.height<50||found.chart<140)problems.push(width+'x'+height+' '+name+' '+JSON.stringify(found))
 }
 const dock=zone=>page.evaluate(zone=>deskWidgets.dockTo('eventBox',zone),zone)
 await dock('bottom');await check('signals','#events')
 await dock('right')
 await page.click('#paperOpen')
 await page.evaluate(()=>document.querySelector('#paperDock').classList.remove('ptFold'))
 await check('positions','#ptScroll')
 await dock('bottom');await check('signals and positions','#events')
 await page.focus('.wdBottomTab[data-tab=paper]');await page.keyboard.press('Enter')
 await check('positions tab','#ptScroll')
 // The widget manager opens inside the window even while its footer button is hidden.
 await page.evaluate(()=>document.getElementById('widgetMenuBtn').click())
 await page.waitForSelector('#widgetPopover:not([hidden])')
 const popup=await page.locator('#widgetPopover').boundingBox()
 if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/popup-'+height+'.png'})
 if(popup.x<0||popup.y<0||popup.x+popup.width>width+1||popup.y+popup.height>height+1)problems.push(width+'x'+height+' widget manager '+JSON.stringify(popup))
 await page.close()
}))
for(const text of problems)console.log(text)
assert.equal(problems.length,0,problems.length+' problems')
console.log('bottom dock audit passed')
}finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})
