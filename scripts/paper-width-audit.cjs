// Local Edge regression check. Isolated contexts and synthetic data, no account access.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
try{
server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
const issues=[]
for(const lang of ['zh','en'])for(const market of ['cn','us']){
 const page=await browser.newPage({viewport:{width:1366,height:768}})
 page.setDefaultTimeout(2400)
 const errors=[]
 page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
 const url='http://127.0.0.1:'+server.address().port+'/?market='+market
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 const cn=market==='cn',name=cn?'600519.SH':'AAPL'
await page.route('**/history?*',r=>r.fulfill({json:{name,title:cn?'贵州茅台':'Apple Incorporated',venue:'NASDAQ',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:320},(_,i)=>({date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:100+i%8,h:102+i%8,l:99+i%8,c:101+i%8,v:Math.round(1e6*(2+Math.sin(i*.3)))}))}}))
 await page.addInitScript(({name,cn})=>{
 window.localStorage.setItem((cn?'cn:':'')+'watchdesk.shortcuts.v1',JSON.stringify({ids:['alarmBtn','manageGroups','settings','labOpen','paperOpen','journalOpen','sizeOpen','formula','deskOpen','columns','sideToggle']}))
 window.localStorage.setItem('watchdesk.guide.1','seen')
 window.localStorage.setItem((cn?'cn:':'')+'watchdesk.v2',JSON.stringify([name]))
 },{name,cn})
 await page.addInitScript(ids=>{for(const id of ids)window.localStorage.setItem('watchdesk.featureGuide.1.'+id,'seen')},["paperDock","indicatorDialog","alarmDialog","lab","journal","editor"])
 await page.addInitScript(l=>localStorage.setItem('watchdesk.lang',l),lang)
 await require('./acknowledge.cjs')(page)
 await page.goto(url)
 const click=s=>page.click('#'+s)
 await page.waitForSelector('#list .row')
 await click('paperOpen')
 if(await page.getAttribute('#ptFold','aria-expanded')==='false')await click('ptFold')
 assert.equal(await page.getAttribute('html','lang'),lang==='zh'?'zh-CN':'en')
 for(const width of [2560,1920,1600,1491,1490,1440,1366,1280,1200,1181,1180,1140,1120,1100,1080,1024,1000,980,960,920,900,860,851,850,800,768,721,720,430,390,360,320]){
   await page.setViewportSize({width,height:width<=720?844:width<=1000?600:768})
   const overflow=await page.evaluate(()=>{
     const h=document.querySelector('body>header'),a=document.querySelector('#cloudOpen'),s=document.querySelector('#preferencesOpen')
     const b=a.getBoundingClientRect(),c=s.getBoundingClientRect()
     return [h.scrollWidth-h.clientWidth,b.width,b.right>c.left,Math.abs(b.top-c.top),c.right-innerWidth]
   })
   if(overflow[0]>1||!overflow[1]||overflow[2]||overflow[3]>1||overflow[4]>0)issues.push([lang,market,width,'header',...overflow].join(' '))
   if(width===720){
     await page.click('[data-mobtab="paper"]')
     await page.click('[data-mobpaper="positions"]')
   }
   await page.waitForTimeout(80)
   await page.locator('#ptBar').scrollIntoViewIfNeeded()
   const r=await page.evaluate(mobile=>{
     const bar=document.querySelector('#ptBar')
     const amounts=bar.querySelectorAll('#ptSummary b')
     amounts[2].textContent='−12,345.67 (−12.35%)'
     const bounds=bar.getBoundingClientRect()
     const summary=bar.querySelector('#ptSummary')
     const clipped=[...bar.querySelectorAll('button')].filter(b=>{
       const rect=b.getBoundingClientRect()
       return rect.width&&(rect.right>bounds.right+1||rect.bottom>bounds.bottom+1||!b.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)))
     }).map(b=>b.id||b.className)
     return [bar.clientWidth,Math.max(bar.scrollWidth-bar.clientWidth,mobile?0:summary.scrollWidth-summary.clientWidth),clipped.join(',')]
   },width<=720)
   if(r[1]>1||r[2])issues.push([lang,market,width,...r].join(' '))
   if(width===1100){
     await click('ptFold')
     assert.equal(await page.getAttribute('#ptFold','aria-expanded'),'false')
     await click('ptFold')
     assert.equal(await page.getAttribute('#ptFold','aria-expanded'),'true')
   }
 }
 assert.deepEqual(errors,[])
 await page.close()
}
console.log(issues.join('\n'))
assert.equal(issues.length,0)
console.log('paper width audit passed')
}finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
