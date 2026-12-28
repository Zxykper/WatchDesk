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
 const cn=market==='cn',name=cn?'600519.SH':'AAPL',other=cn?'000001.SZ':'MSFT'
 const data=Array.from({length:100},(_,i)=>({date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),o:10,h:12,l:9,c:11,v:100}))
 const repaired=[]
 let proxyCalls=0,freeze=false,release
 const gate=new Promise(resolve=>release=resolve)
 await page.route('**/api/**',async r=>{
   const u=new URL(r.request().url()),q=u.searchParams.get('q')
   if(q==='PROXY'){proxyCalls++;return r.fulfill({status:502,contentType:'text/html',body:'bad'})}
   let json=[]
   if(u.pathname.endsWith('quote-health'))json=[{id:cn?'cn-east-day':'us-yahoo1',phase:'cooling',badGateway:2,ms:200,total:3,failed:2,score:27,cooldown:30,lag:100,avg:225}]
   if(u.pathname.endsWith('quote-events'))json=['cooling','recovered'].map((kind,i)=>({id:cn?'cn-east-day':'us-yahoo1',at:Date.now(),kind,status:i?0:502,count:1}))
   if(u.pathname.endsWith('/minutes')){
     const start=Date.parse(cn?'2025-04-09T01:30:00Z':'2025-04-09T13:30:00Z')/1000
     const bars=data.map((b,i)=>({...b,t:start+i*60}))
     json={name:q,china:cn,scale:cn?1:undefined,fetched:Date.now(),periods:[{start,end:start+7200,session:'regular'}],
       data:u.searchParams.has('refresh')?bars:bars.filter((_,i)=>i!==12)}
   }
   if(u.pathname.endsWith('/history')){
     const batch=u.searchParams.has('refresh')
     if(batch){repaired.push(q);if(freeze)await gate}
     const gap=[name,other].includes(q)&&(!batch||q===other&&!freeze)
     json={name:q,title:q,status:'fixture',remote:true,fetched:Date.now(),data:gap?data.filter(x=>x.date!=='2025-03-05'):data}
   }
   if(u.pathname.endsWith('/verify')){
     const time=Date.now()
     json=cn?{ticks:[{time,price:11},{time,price:12}],status:'同秒价格有差异'}:[{name:q,data},{name:q,data}]
   }
   return r.fulfill({json})
 })
 const key=(cn?'cn:':'')+'watchdesk.v2'
 await page.addInitScript(({key,name,other,lang})=>{
   localStorage.setItem(key,JSON.stringify([name,other]))
   localStorage.setItem('watchdesk.lang',lang)
   localStorage.setItem('watchdesk.guide.1','seen')
 },{key,name,other,lang})
 await require('./acknowledge.cjs')(page)
 await page.goto(url)
 await page.waitForFunction(()=>stocks.length===2&&stock.remote)
 await page.evaluate(async()=>{for(let i=0;i<2;i++)await api('spark?q=PROXY').catch(()=>{})})
 assert.equal(proxyCalls,3)
 await page.evaluate(()=>requestMinutes(1))
 assert.equal(await page.evaluate(()=>stock.minutes.data.length),99)
 for(const width of [320,390,720,721,1366]){
   await page.setViewportSize({width,height:768})
   const dot=await page.locator('#qualityBtn').evaluate(btn=>{
     const style=getComputedStyle(btn,'::before')
     return [style.position,style.width,style.height,style.marginLeft===style.marginRight,style.marginTop===style.marginBottom,style.backgroundColor===style.color]
   })
   if(width<=720)assert.deepEqual(dot,['absolute','9px','9px',true,true,true])
   else assert.equal(dot[0],'static')
 }
 await page.click('#qualityBtn')
 await page.click('#healthOpen')
 await page.waitForSelector('#healthItems details')
 assert.match(await page.innerText('#healthChannels'),/502/)
 assert.equal(await page.locator('#healthItems details').count(),2)
 await page.click('#runtimePanel summary')
 await page.click('#faultPanel summary')
 await page.waitForFunction(()=>document.querySelector('#faultLog').textContent.includes('502'))
 assert.match(await page.innerText('#runtimeStats'),/JS/)
 await page.setViewportSize({width:320,height:640})
 await page.click('#minuteRepair')
 await page.waitForFunction(()=>stock.minutes.data.length===100)
 assert.equal(await page.evaluate(()=>stock.minutes.data[12].restored),true)
 assert.ok(await page.isDisabled('#minuteRepair'))
 for(const width of [320,390,720,721,1100,1366]){
   await page.setViewportSize({width,height:width===1100?600:760})
   assert.ok(await page.locator('#healthCenter').evaluate(d=>[d,d.querySelector('.healthBody')].every(x=>x.scrollWidth<=x.clientWidth+1)),[lang,market,width].join(' '))
   if(width===390&&process.env.WD_HEALTH_SHOTS&&cn)await page.screenshot({path:process.env.WD_HEALTH_SHOTS+'/'+lang+'.png'})
 }
 await page.click('#healthVerify')
 await page.waitForFunction(()=>!document.getElementById('healthVerify').disabled)
 if(cn)assert.ok(await page.evaluate(()=>quoteHolds.has(stock.name)&&!ticks.has(stock.name)))
 else assert.match(await page.innerText('#healthComparison'),/0.000%/)
 await page.click('#healthRepair')
 await page.waitForFunction(()=>document.getElementById('healthStop').hidden)
 assert.equal(await page.locator('#healthItems details').count(),1)
 assert.deepEqual(repaired.sort(),[name,other].sort())
 assert.equal(await page.evaluate(()=>stock.data.length),100)
 freeze=true
 await page.click('#healthRepair')
 await page.click('#healthStop')
 release()
 await page.waitForFunction(()=>!activeQuotes)
 assert.equal(await page.evaluate(()=>stock.data.length),100)
 assert.equal(await page.evaluate(q=>stocks.find(s=>s.name===q).data.length,other),99)
 await page.click('#healthClose')
 await page.click('#qualityClose')
 const isolated=await page.evaluate(()=>{
   const name=stock.name,time=Date.now()+1000
   const valid={name,price:11,time}
   if(!acceptQuote(valid))return false
   ticks.set(name,valid)
   const held=!acceptQuote({...valid,price:50,time:time+100})&&!ticks.has(name)&&quoteHolds.has(name)
   return held&&acceptQuote({...valid,time:time+200})&&!quoteHolds.has(name)
 })
 assert.ok(isolated)
 assert.deepEqual(errors,[])
 console.log(lang,market,'health passed')
 await page.close()
}
}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
