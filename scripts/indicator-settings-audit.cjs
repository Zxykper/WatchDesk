// Local Edge regression check. Isolated contexts and synthetic data, no account access.
// Closing the basic indicator settings returns to the indicator center with its search kept.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
try{
server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
const base='http://127.0.0.1:'+server.address().port
await Promise.all(['cn','us'].flatMap(market=>[[1366,768],[1194,715],[390,844]].map(async([width,height])=>{
 const page=await browser.newPage({viewport:{width,height}}),errors=[],where=market+' '+width
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 await page.route('**/history?*',r=>r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:'Sample',venue:'NASDAQ',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:120},(_,i)=>({date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:100+i%8,h:102+i%8,l:99+i%8,c:101+i%8,v:1e6}))}}))
 await page.addInitScript(()=>{for(const prefix of ['','cn:'])window.localStorage.setItem(prefix+'watchdesk.featureGuide.1.indicatorDialog','seen')})
 await require('./acknowledge.cjs')(page)
 await page.goto(base+'/?market='+market)
 await page.click('#tourSkip')
 await page.waitForFunction(()=>stock.remote)
 await page.evaluate(()=>document.getElementById('settings').click())
 await page.fill('#hubQuery','EMA')
 const settings=page.getByRole('dialog',{name:'指标设置',exact:true})
 for(const close of [
   ()=>page.click('#cancel'),
   ()=>page.keyboard.press('Escape'),
   async()=>{await settings.locator('input[type=number]').first().fill('30');await settings.locator('button.on').click()}
 ]){
   await page.click('#hubClassic')
   assert(await settings.isVisible(),where)
   if(process.env.SHOTS&&market==='us')await page.screenshot({path:process.env.SHOTS+'/hub-'+width+'.png'})
   await close()
   assert.equal(await settings.isVisible(),false,where)
   assert(await page.isVisible('#indicatorDialog'),where+' returns to the indicator center')
   assert.equal(await page.inputValue('#hubQuery'),'EMA',where)
 }
 assert.equal(await page.evaluate(()=>defs[0][1]),30,where)
 await page.click('#hubClose')
 assert.equal(await page.locator('dialog[open]').count(),0,where)
 assert.deepEqual(errors,[],where)
 await page.close()
})))
console.log('indicator settings audit passed')
}finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
