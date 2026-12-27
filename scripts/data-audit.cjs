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
 await page.evaluate(()=>document.getElementById('profileOpen').click())
 const profile=cn?'#stockProfile':'#usProfile'
 await page.waitForSelector(profile+'[open]')
 assert.equal(await page.locator(profile+' .diagnosisGrid strong').count(),4)
 await page.evaluate(s=>document.querySelector(s).close(),profile)
 await press('Alt+l')
 await page.click('#deskPanel .deskOptions:first-of-type summary')
 await page.selectOption('#deskDock','left')
 await page.locator('#deskWidth').fill('360')
 const sidebar=()=>page.locator('#watchSidebar').boundingBox()
 assert.ok((await sidebar()).x<10,JSON.stringify(await sidebar()))
 await page.fill('#deskName','左侧布局')
 await click('deskSave')
 await page.click('#deskBackup summary')
 const wait=page.waitForEvent('download')
 await click('backupSave')
 const file=await (await wait).path()
 const backup=JSON.parse(require('fs').readFileSync(file,'utf8'))
 assert.ok(backup.payload.items['wd5.geometry'])
 assert.ok(backup.payload.items['wd5.workspaces.v1'])
 for(const [width,height] of [[1366,768],[1100,720],[1024,650],[860,640]]){
   await page.setViewportSize({width,height})
   assert.ok(await page.locator('#deskPanel').evaluate(d=>d.scrollHeight<=d.clientHeight+1&&d.scrollWidth<=d.clientWidth+1))
 }
 await page.setViewportSize({width:1366,height:768})
 await page.click('#deskBackup summary')
 await page.selectOption('#deskDock','right')
 await page.click('#deskBackup summary')
 const upload=data=>page.setInputFiles('#backupFile',{name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
 await upload({...backup,checksum:'bad'})
 await page.waitForFunction(()=>document.querySelector('#backupStatus').textContent.includes('失败'))
 assert.ok((await sidebar()).x>300)
 await upload(backup)
 await page.waitForSelector('#backupApply')
 page.once('dialog',d=>d.accept())
 await Promise.all([page.waitForEvent('load'),click('backupApply')])
 await page.waitForSelector('#list .row:nth-child(2)')
 assert.ok((await sidebar()).x<10)
 assert.deepEqual(errors,[])
 console.log(market,'diagnosis, layout, corrupt backup rejection and restore passed')
 await page.close()
}
}finally{await browser.close();server.closeAllConnections();server.close()}
})()
