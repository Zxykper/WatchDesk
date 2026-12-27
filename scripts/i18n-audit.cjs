// Local Edge regression check. Isolated contexts and synthetic data, no account access.
// Opens every dialog in English and fails on Chinese text other than names and formulas.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
const allowed=/贵州茅台|平安银行|趋势\.快线|动态 · 选股|简体中文|信号:|选股:|均线:|东方财富/g
;(async()=>{
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
try{
server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
const base='http://127.0.0.1:'+server.address().port
const left=new Map(),problems=[]
await Promise.all(['cn','us'].map(async market=>{
 const cn=market==='cn',names=cn?['600519.SH','000001.SZ']:['AAPL','MSFT']
 const context=await browser.newContext({viewport:{width:1366,height:768}})
 const page=await context.newPage(),errors=[]
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>errors.push(e.message))
 const questions=[]
 page.on('dialog',d=>{questions.push(d.message());d.accept()})
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 await page.route('**/history?*',r=>{const name=new URL(r.request().url()).searchParams.get('q');return r.fulfill({json:{name,title:cn?(name===names[0]?'贵州茅台':'平安银行'):'Sample '+name,venue:cn?'上交所':'NASDAQ',remote:true,status:'已更新',fetched:Date.now(),
   data:Array.from({length:320},(_,i)=>({date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:100+i%8,h:103+i%8,l:98+i%8,c:101+(i*3)%8,v:1e6+i*1e4,adj:101+(i*3)%8}))}})})
 // Language is one shared preference. Watchlists stay separate for each market.
 await page.addInitScript(({key,names})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(names))},{key:(cn?'cn:':'')+'watchdesk.v2',names})
 await require('./acknowledge.cjs')(page)
 await page.goto(base+'/?market='+market)
 assert.equal(await page.evaluate(()=>document.documentElement.lang),'zh-CN')
 await page.click('#tourSkip')
 await page.waitForSelector('#list .row:nth-child(2)',{state:'attached'})
 const stored=()=>page.evaluate(()=>JSON.stringify(Object.entries(window.localStorage).filter(([k])=>/watchdesk\.v2|wd5\.lists/.test(k)).sort()))
 const before=await stored()
 assert.match(before,cn?/600519/:/AAPL/)
 await page.click('#preferencesOpen')
 await page.fill('#prefSearch','english')
 await Promise.all([page.waitForEvent('load'),page.click('[data-lang=en]')])
 await page.waitForSelector('#list .row:nth-child(2)',{state:'attached'})
 assert.match(questions[0],/切换语言/)
 assert.equal(await page.evaluate(()=>document.documentElement.lang),'en')
 assert.equal(await page.evaluate(()=>window.localStorage.getItem('watchdesk.lang')),'en')
 assert.equal(await stored(),before)
 if(cn)assert.match(await page.textContent('#list'),/贵州茅台/)
 const scan=async where=>{
   const found=await page.evaluate(()=>{
     const out=[],skip='script,style,textarea,pre,code,[translate="no"]',han=/[\u3400-\u9fff]/
     for(const el of document.querySelectorAll('body *')){
       if(el.closest(skip))continue
       for(const n of el.childNodes)if(n.nodeType===3&&han.test(n.data))out.push(n.data.trim())
       for(const a of ['title','placeholder','aria-label'])if(han.test(el.getAttribute(a)||''))out.push('@'+el.getAttribute(a))
     }
     return out
   })
   for(const text of found)if(/[\u3400-\u9fff]/.test(text.replace(allowed,'')))if(!left.has(text))left.set(text,market+' '+where)
 }
 const clipped=[]
 for(const width of [1920,1536,1440,1366,1280,1100]){
   await page.setViewportSize({width,height:768})
   await page.waitForTimeout(80)
   clipped.push(...await page.evaluate(width=>['header','#tickerHero','#chartToolbar'].flatMap(q=>{
     const root=document.querySelector(q),box=root.getBoundingClientRect()
     return [...root.querySelectorAll('button,select,input')].filter(b=>b.offsetWidth&&b.checkVisibility({visibilityProperty:true})).map(b=>[b.id||b.textContent.trim(),Math.round(b.getBoundingClientRect().right-box.right)]).filter(x=>x[1]>1).map(x=>width+' '+q+' '+x.join('+'))
   }),width))
 }
 await page.setViewportSize({width:1366,height:768})
 await scan('main')
 if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+market+'-main.png'})
 await page.keyboard.press('Control+k')
 await page.waitForSelector('#featureItems [data-target]')
 const targets=await page.evaluate(()=>[...document.querySelectorAll('#featureItems [data-target]')].map(b=>b.dataset.target))
 assert(targets.length>20)
 const closeAll=()=>page.evaluate(()=>{for(const d of [...document.querySelectorAll('dialog[open]')].reverse())d.close()})
 for(const id of targets){
   if(['usMarket','cnMarket','keyModeBtn','resetSplit','fullView','upload','planImport','chartPng','replay','sideToggle'].includes(id))continue
   await closeAll()
   await page.evaluate(id=>document.getElementById(id)?.click(),id)
   await page.waitForTimeout(120)
   await scan(id)
   if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+market+'-'+id+'.png'})
   clipped.push(...await page.evaluate(id=>[...document.querySelectorAll('dialog[open]')].filter(d=>d.scrollWidth>d.clientWidth+1).map(d=>id+' #'+d.id),id))
 }
 await closeAll()
 // English and pinyin both find features and settings.
 await page.keyboard.press('Control+k')
 for(const q of ['price alerts','xuangu','paper trading']){
   await page.fill('#featureQuery',q)
   assert(await page.locator('#featureItems button[data-target]').count()>0,q)
 }
 await closeAll()
 await page.click('#preferencesOpen')
 for(const q of ['theme','zhuti','Backup']){
   await page.fill('#prefSearch',q)
   assert.equal(await page.isVisible('#prefEmpty'),false,q)
 }
 for(const button of await page.locator('#prefNav button').all()){await button.click();await scan('settings')}
 await page.fill('#prefSearch','english')
 await Promise.all([page.waitForEvent('load'),page.click('[data-lang=zh]')])
 assert.match(questions[1],/^Switching the language/)
 await page.waitForSelector('#list .row:nth-child(2)',{state:'attached'})
 assert.equal(await page.textContent('#labOpen'),'选股')
 assert.equal(await stored(),before)
 problems.push(...clipped,...errors)
 await context.close()
}))
const page=await browser.newPage()
await require('./acknowledge.cjs')(page)
await page.goto(base)
await Promise.all([page.waitForEvent('load'),page.click('#language')])
assert.equal(await page.textContent('h1'),'Choose a market')
assert.equal(await page.textContent('#language'),'简体中文')
for(const text of problems)console.log(text)
for(const [text,where] of left)console.log(where,JSON.stringify(text))
assert.deepEqual(problems,[])
assert.equal(left.size,0,left.size+' untranslated texts')
console.log('i18n audit passed')
}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
