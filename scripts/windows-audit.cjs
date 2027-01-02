const {chromium}=require('playwright-core')
const {server}=require('../server')
const assert=require('node:assert/strict')
const {once}=require('node:events')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1')
   await once(server,'listening')
   for(const native of [false,true])for(const market of ['us','cn']){
     const page=await browser.newPage()
     const errors=[]
     page.on('pageerror',e=>errors.push(e.message))
     page.setDefaultTimeout(4500)
     const cn=market==='cn',list=cn?['600519.SH','000001.SZ']:['AAPL','MSFT']
     await page.addInitScript(({cn,list})=>{
       localStorage.setItem((cn?'cn:':'')+'watchdesk.v2',JSON.stringify(list))
       if(cn)localStorage.setItem('watchdesk.lang','en')
       localStorage.setItem('watchdesk.guide.1','seen')
     },{cn,list})
     if(native)await page.addInitScript(cn=>{
       window.watchDeskWindows=true
       window.chrome||={}
       const bridge=window.chrome.webview=new EventTarget()
       window.sent=[]
       bridge.postMessage=data=>{
         sent.push(data)
         const [,type,cmd]=data.split(':')
         if(['state','pin','next'].includes(cmd))bridge.dispatchEvent(new MessageEvent('message',{data:'deskpop:'+type+':'+(cmd==='pin'?0:1)+':2'}))
       }
       if(!cn)localStorage.setItem('watchdesk.lang','en')
     },cn)
     let reads=0
     const data=Array.from({length:120},(_,i)=>({date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),o:10,h:12,l:9,c:11,v:500}))
     await page.route('**/api/**',r=>{
       const u=new URL(r.request().url()),name=u.searchParams.get('q')
       if(u.pathname.endsWith('/history'))reads++
       if(u.pathname.endsWith('/history'))return r.fulfill({json:{name,title:name,data,status:'fixture',fetched:Date.now()}})
       if(u.pathname.endsWith('/overview'))return r.fulfill({json:{rows:[{symbol:'SPY',title:'ETF',price:10,change:2,day:'2026-01-01'}]}})
       if(u.pathname.endsWith('/search'))return r.fulfill({json:[{name:'000001.SH',title:'上证指数'}]})
       if(name==='000001.SH')return r.fulfill({json:[{name,price:10,prev:9,time:Date.now()}]})
       return r.fulfill({json:[]})
     })
     await require('./acknowledge.cjs')(page)
     await page.goto('http://127.0.0.1:'+server.address().port+'/?market='+market)
     await page.waitForFunction(()=>stocks.length===2)
     const launch=async type=>{
       await page.evaluate(()=>document.querySelector('#windowsOpen').click())
       const pop=page.waitForEvent('popup')
       await page.click('[data-pop='+type+']')
       const child=await pop
       child.setDefaultTimeout(4000)
       await child.waitForSelector('header')
       return child
     }
     if(native){
       const mini=await launch('mini')
       await mini.setViewportSize({width:320,height:140})
       await mini.waitForFunction(name=>document.querySelector('.name')?.textContent.includes(name),list[0])
       assert.equal(await mini.innerText('.quote b'),'11.00')
       assert.ok(await mini.evaluate(()=>document.body.scrollWidth<=innerWidth&&document.body.scrollHeight<=innerHeight))
       await mini.click('button[aria-pressed=true]')
       await mini.waitForSelector('button[aria-pressed=false]')
       await mini.locator('header button').nth(1).click()
       await mini.locator('header button').last().click()
       await page.waitForFunction(name=>stock.name===name,list[1])
       await mini.waitForFunction(name=>document.querySelector('.name').textContent.includes(name),list[1])
       await page.evaluate(()=>document.querySelector('#windowsOpen').click())
       await page.click('.popGrid button:not([data-pop])')
       assert.ok(await page.evaluate(()=>['deskpop:mini:next','deskpop:mini:pin','deskpop:collect'].every(k=>sent.includes(k))))
       assert.ok(await page.evaluate(()=>{
         Object.defineProperty(document,'hidden',{configurable:true,value:true})
         return quotesVisible()
       }))
       const before=reads
       await page.evaluate(()=>{for(let i=0;i<2;i++)chrome.webview.dispatchEvent(new MessageEvent('message',{data:'deskpop:wake'}))})
       await page.waitForTimeout(1600)
       assert.equal(reads-before,1)
       await mini.close()
       await page.waitForTimeout(850)
       assert.ok(await page.evaluate(()=>!quotesVisible()))
       await page.close()
       assert.deepEqual(errors,[])
       console.log(market,'mini controls and resume passed (simulated bridge)')
       continue
     }
     const chart=await launch('chart'),watch=await launch('watch')
     await chart.click('button')
     await watch.evaluate(()=>{window.headRow=document.querySelector('tr[data-id]')})
     await watch.click('tr[data-id="'+list[1]+'"] button')
     await watch.waitForSelector('tr.active[data-id="'+list[1]+'"]')
     assert.ok(await watch.evaluate(()=>headRow===document.querySelector('tr[data-id]')))
     await page.waitForFunction(name=>stock.name===name,list[1])
     assert.ok((await chart.innerText('header')).includes(list[0]))
     await chart.click('button')
     assert.ok((await chart.innerText('header')).includes(list[1]))
     const overview=await launch('market'),paper=await launch('paper')
     await overview.waitForSelector('tr[data-id]')
     assert.equal(await paper.locator('button').count(),0)
     await page.evaluate(()=>document.querySelector('#windowsOpen').click())
     await page.click('[data-pop=chart]')
     assert.equal(page.context().pages().length,5)
     await page.reload()
     await page.waitForFunction(()=>stocks.length===2)
     assert.equal(page.context().pages().length,1)
     assert.deepEqual(errors,[])
     await require('./pro-checks.cjs')(page,false)
     assert.deepEqual(errors,[])
     console.log(market,'linked windows passed')
     await page.close()
   }
 }finally{await browser.close();server.closeAllConnections();server.close()}
})()
