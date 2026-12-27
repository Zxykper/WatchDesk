// Isolated Chromium contexts and synthetic daily bars. No live data or user storage.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {server}=require('../server')
async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1')
   await once(server,'listening')
   for(const market of ['us','cn']){
     const page=await browser.newPage()
     const errors=[]
     page.on('pageerror',e=>errors.push(e.message))
     await page.route('**/api/**',r=>r.fulfill({json:[]}))
     const local={name:'600519.SH',title:'样本',last:'2025-12-17'}
     await page.route('**/universe?*',r=>r.fulfill({json:[local]}))
     await page.route('**/local?*',r=>r.fulfill({json:[{...local,data:Array.from({length:100},(_,i)=>({date:String(i),c:100+i,o:100,h:220,l:90,v:100}))}]}))
     await page.addInitScript(()=>{
       localStorage.setItem('watchdesk.guide.1','seen')
       localStorage.setItem('watchdesk.featureGuide.1.lab','seen')
       localStorage.setItem('watchdesk.v2','[]')
       localStorage.setItem('cn:watchdesk.v2','[]')
       window.RealWorker=Worker
       window.replies=0
       window.enableWorker=()=>{window.Worker=class extends RealWorker{
         constructor(url){
           super(url)
           this.addEventListener('message',()=>window.replies++)
           this.addEventListener('error',e=>console.error(e.message))
         }
       }}
     })
     await require('./acknowledge.cjs')(page)
     await page.goto('http://127.0.0.1:'+server.address().port+'/?market='+market)
     const report=await page.evaluate(async cn=>{
       const data=Array.from({length:3000},(_,i)=>{
         const c=100+Math.sin(i/7)*10
         return {date:new Date(Date.UTC(2016,0,1+i)).toISOString().slice(0,10),o:c+.5,c,h:c+1,l:c-1,v:i*10}
       })
       stocks.length=0
       for(let i=0;i<32;i++)stocks.push({name:'S'+i,local:true,data,status:'fixture'})
       stock=stocks[0]
       const el=id=>document.getElementById(id)
       window.enableWorker()
       el('labOpen').click()
       await new Promise(resolve=>setTimeout(resolve,250))
       const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
       async function measure(){
         window.localStorage.removeItem((cn?'cn:':'')+'watchdesk.cn.scans')
         let gap=0,last=performance.now()
         const pulse=setInterval(()=>{const t=performance.now();gap=Math.max(gap,t-last);last=t},5)
         await sleep(15)
         const begin=performance.now()
         await el('labRun').onclick()
         const ms=performance.now()-begin
         await sleep(20);clearInterval(pulse)
         return {text:el('labResults').innerText,status:el('labStatus').textContent,ms:Math.round(ms),gap:Math.round(gap)}
       }
       const samples={}
       async function pair(label){
         window.Worker=undefined
         const a=await measure()
         window.enableWorker()
         const before=window.replies,b=await measure()
         if(before===window.replies)throw Error('Worker failed: '+label+' '+b.status)
         if(!b.text||a.text!==b.text||a.status!==b.status)throw Error('Mismatch '+label+': '+a.status+' / '+b.status)
         if(b.status.includes('无法计算 32')||b.text.includes('未定义'))throw Error(b.status)
         samples[label]={fallbackMs:a.ms,workerMs:b.ms,mainGapBefore:a.gap,mainGapAfter:b.gap}
       }
       el('strategy').value='custom'
       el('strategy').dispatchEvent(new Event('change'))
       el('screenRule').value='选股:C>MA(C,20) OR C>0;'
       await pair('watchCold')
       await pair('watch')
       el('strategy').value='engine'
       el('strategy').dispatchEvent(new Event('change'))
       await pair('signal')
       el('strategy').value='highVolume'
       el('strategy').dispatchEvent(new Event('change'))
       await pair('volume')
       el('strategy').value='custom'
       el('strategy').dispatchEvent(new Event('change'))
       el('screenRule').value='选股:C>0;'
       if(cn){
         el('cnRange').value='all'
         el('cnRange').dispatchEvent(new Event('change'))
         await pair('local')
         el('scanTime').value='15:30'
         el('scanSave').click()
         await el('scanNow').onclick()
         if(!el('scanInfo').textContent.includes('实算 1'))throw Error(el('scanInfo').textContent)
         el('scanOff').click()
         el('cnRange').value='watch'
         el('cnRange').dispatchEvent(new Event('change'))
       }
       el('openMix').click()
       await pair('mix')
       el('useScreen').click()
       await pair('multiPeriod')
       el('detachRule').click()
       el('testTab').click()
       el('strategy').value='ma'
       el('strategy').dispatchEvent(new Event('change'))
       el('testScope').value='group'
       await pair('backtest')
       const start=performance.now()
       const pending=el('labRun').onclick()
       await sleep(15)
       el('btCancel').click()
       await pending
       samples.cancelMs=Math.round(performance.now()-start)
       if(!el('labStatus').textContent.includes('已取消')||el('labRun').disabled)throw Error('Cancellation failed')
       // A new scan after cancellation must not receive stale backtest replies.
       el('screenTab').click()
       el('strategy').value='custom'
       el('strategy').dispatchEvent(new Event('change'))
       el('screenRule').value='选股:C<0;'
       const earlier=el('labRun').onclick()
       el('btCancel').click()
       el('screenRule').value='选股:C>0;'
       const later=el('labRun').onclick()
       await Promise.all([earlier,later])
       await sleep(80)
       if(!el('labStatus').textContent.includes('命中 32 / 32'))throw Error('Stale scan after cancellation: '+el('labStatus').textContent)
       return samples
     },market==='cn')
     console.log(market,JSON.stringify(report))
     assert.deepEqual(errors,[])
     await page.close()
   }
 }finally{server.closeAllConnections();server.close();await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
