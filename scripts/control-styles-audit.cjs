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
 const check=async selector=>{
   const bad=await page.locator(selector).evaluateAll(nodes=>nodes.filter(n=>getComputedStyle(n).borderRadius!==(innerWidth<=720?'8px':'6px')).map(n=>[n.id||n.className,getComputedStyle(n).borderRadius]))
   assert.deepEqual(bad,[],selector)
 }
 await page.emulateMedia({colorScheme:cn?'dark':'light'})
 await click('formula')
 await click('tourSkip')
 const shot=async id=>{
   await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished.catch(()=>{}))))
   if(cn&&process.env.WD_CONTROL_SHOTS)await page.screenshot({path:process.env.WD_CONTROL_SHOTS+'/'+id+'-'+lang+'.png'})
 }
 await page.setViewportSize({width:390,height:844})
 await page.click('#edTabs [data-section=samples]')
 await check('#samples button,#edTabs button,#moreSamples,#apply,#closeEditor,#pane,#aiLab .aiPresets button')
 await shot('examples')
 for(const width of [320,360,375,390,430,720]){
   await page.setViewportSize({width,height:780})
   const ok=await page.locator('#samples button').evaluateAll(bs=>bs.length>=4&&bs.every(b=>parseFloat(getComputedStyle(b).borderRadius)===8&&b.scrollWidth<=b.clientWidth+1&&b.scrollHeight<=b.clientHeight+1))
   assert.ok(ok,[lang,width,'samples'].join(' '))
 }
 await click('cross')
 await click('closeEditor')
 await page.evaluate(()=>document.getElementById('settings').click())
 await click('tourSkip')
 await click('hubCombos')
 await page.setViewportSize({width:390,height:844})
 await check('#hubViews button,#hubClassic,#hubClose,#hubQuery')
 await shot('indicators')
 await page.locator('#hubCombos').focus()
 await page.keyboard.press('Shift+Tab')
 assert.ok(await page.locator('#hubBrowse').evaluate(b=>b.matches(':focus-visible')&&getComputedStyle(b).outlineStyle!=='none'))
 await page.keyboard.press('Tab')
 for(const width of [320,360,375,390,430,720]){
   await page.setViewportSize({width,height:780})
   const ok=await page.evaluate(()=>{
     const el=id=>document.getElementById(id),rect=id=>el(id).getBoundingClientRect()
     return getComputedStyle(el('hubViews')).backgroundColor==='rgba(0, 0, 0, 0)'&&
       rect('hubBrowse').right<rect('hubCombos').left&&rect('hubCombos').bottom<rect('comboHeading').top&&
       rect('hubClassic').bottom<rect('undoCombo').top&&
       ['hubBrowse','hubCombos','hubClassic','indicatorDialog'].every(id=>el(id).scrollWidth<=el(id).clientWidth+1)
   })
   assert.ok(ok,[lang,width,'indicator tabs'].join(' '))
 }
 await click('hubBrowse')
 assert.equal(await page.getAttribute('#hubBrowse','aria-pressed'),'true')
 await page.setViewportSize({width:1366,height:768})
 await check('#hubViews button,#hubClassic,#hubClose,#samples button,#pane,#periods button,#aiLab .aiPresets button,#appearanceMode')
 await page.evaluate(()=>document.querySelector('#indicatorDialog').close())
 await page.evaluate(()=>document.querySelector('#prefBackup').click())
 await page.check('#transferMode')
 await page.click('#copyHistory summary')
 for(const width of [320,390,720,721,1366]){
   await page.setViewportSize({width,height:760})
   await check('#deskBackup button,#copyList,#backupItems label')
   assert.ok(await page.locator('#deskPanel').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&
     [...el.querySelectorAll('#deskBackup button')].every(b=>!b.offsetWidth||b.scrollWidth<=b.clientWidth+1)),[lang,width,'transfer'].join(' '))
   if(width===390)await shot('transfer')
 }
 await page.evaluate(()=>window.localStorage.removeItem('watchdesk.lastMarket'))
 await require('./acknowledge.cjs')(page)
 await page.goto(new URL('/',url).href)
 await check('#language')
 await page.setViewportSize({width:390,height:844})
 await page.waitForSelector('#language')
 await check('#language')
 console.log(lang,market,'control styles OK')
 assert.deepEqual(errors,[])
 await page.close()
}
}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
