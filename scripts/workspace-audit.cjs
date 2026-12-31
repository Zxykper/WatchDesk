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
await page.route('**/history?*',r=>r.fulfill({json:{name,title:cn?'贵州茅台':'Apple Incorporated',venue:'NASDAQ',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:320},(_,i)=>({date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:100+i%8,h:102+i%8,l:99+i%8,c:101+i%8,v:Math.round(1e6*(2+Math.sin(i*.3)))}))}}))


 await page.addInitScript(({name,cn})=>{
 window.localStorage.setItem((cn?'cn:':'')+'watchdesk.shortcuts.v1',JSON.stringify({ids:['alarmBtn','manageGroups','settings','labOpen','paperOpen','journalOpen','sizeOpen','formula','deskOpen','columns','sideToggle']}))
 window.localStorage.setItem('watchdesk.guide.1','seen')
 window.localStorage.setItem((cn?'cn:':'')+'watchdesk.v2',JSON.stringify([name]))
 },{name,cn})
 await page.addInitScript(ids=>{for(const id of ids)window.localStorage.setItem('watchdesk.featureGuide.1.'+id,'seen')},["paperDock","indicatorDialog","alarmDialog","lab","journal","editor"])
 await require('./acknowledge.cjs')(page)
 await page.goto(url)
 const click=s=>page.click('#'+s)


 await page.waitForSelector('#list .row')
 await click('paperOpen')
 if(await page.getAttribute('#ptFold','aria-expanded')==='false')await click('ptFold')
 for(const [width,height,theme] of [[2560,1440,'night'],[1920,1080,'carbon'],[1440,900,'night'],[1366,768,'light'],[1280,720,'carbon'],[1100,760,'light'],[1024,720,'night'],[960,720,'light'],[860,700,'carbon']]){
 await page.setViewportSize({width,height})
 await page.evaluate(theme=>{
   document.querySelector('#appearanceBtn').click()
   document.querySelector('#appearanceMode').value=theme==='light'?'light':'dark'
   if(theme!=='light')document.querySelector('#theme').value=theme
   document.querySelector('#applyTheme').click()
   if(document.body.style.getPropertyValue('--paper-buy')!==contrast(up))throw Error('stale paper color')
 },theme)
 await page.waitForTimeout(80)
 if(await page.getAttribute('#ptFold','aria-expanded')==='false')await click('ptFold')
 if(width<=1100)await page.evaluate(()=>{
 const amounts=document.querySelectorAll('#ptSummary b')
 if(amounts.length)amounts[2].textContent='−12,345.67 (−12.35%)'
 })
 await page.waitForTimeout(100)
 const measurement=await page.evaluate(()=>{
 const info=[]
 for(const s of ['header','#appActions','#chartToolbar','#ptBar','main>section','#deskShortcuts','#groupbar','#watchSidebar','#ticket','body']){
 const el=document.querySelector(s)
 if(el.offsetWidth&&el.scrollWidth>el.clientWidth+2)info.push(s+'+'+(el.scrollWidth-el.clientWidth))
 }
 for(const s of ['#miniCurrent','#fullView','#ptFold','#guideOpen','#ptAccount','#shortcutRight']){
 const el=document.querySelector(s),r=el.getBoundingClientRect()
 if(el.offsetWidth&&(!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))||r.right>innerWidth))info.push(s+' clipped')
 }
 return [info,Math.round(plot.getBoundingClientRect().height),Math.round(paperDock.getBoundingClientRect().bottom-innerHeight)]
 })
 console.log(market,width,JSON.stringify(measurement))
 assert.deepEqual(measurement[0],[],market+' '+width+' clipped controls')
 assert(measurement[1]>100&&measurement[2]<=0)
 }
 await page.setViewportSize({width:1100,height:760})
 await click('paperOpen')
 for(const id of ['featuresBtn','settings','alarmBtn','labOpen','journalOpen','formula','rulesButton','deskOpen','manageGroups','appearanceBtn']){
 const result=await page.evaluate(id=>{
 document.getElementById(id).click()
 const box=document.querySelector('dialog[open]')
 if(!box)return 'missing'
 const overflow=box.scrollWidth-box.clientWidth
 box.close()
 return overflow
 },id)
 assert.equal(result,0,market+' '+id+' overflow')
 }
 const times=await page.evaluate(()=>{
 const runs=[]
 for(let i=0;i<18;i++){
 const start=performance.now()
 featuresBtn.click()
 void featureItems.offsetHeight
 features.close()
 if(i>=3)runs.push(performance.now()-start)
 }
 return runs.sort((a,b)=>a-b)[7]
 })
 console.log('Directory open/layout/close median (ms)',times.toFixed(1))
 assert.deepEqual(errors,[])
 await page.close()
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()