const {chromium}=require('playwright-core')
const {catalog}=require('../src/indicators')
const {server}=require('../server')
const {once}=require('node:events')
const ids='MA EMA WMA SMA HMA MACD KDJ WR Stochastic ROC MOM CCI VOL VMA RVOL DC STD HV BBW %B'.split(' ')
const stress=process.argv.includes('--stress')
if(stress)ids.push('RSI','BOLL','ATR','OBV')
async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true})
 try{
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 await page.route('**/api/**',route=>route.abort())
 await page.addInitScript(studies=>{
   localStorage.setItem('watchdesk.guide.1','seen')
   localStorage.setItem('watchdesk.v2','[]')
   localStorage.setItem('watchdesk.indicators.v1',JSON.stringify({active:studies,recent:[],stars:[]}))
 },ids.map((id,i)=>{
   const d=catalog.find(d=>d.id===id)
   return {id,p:d.params.map(x=>x[1]),panel:d.main?'main':['sub','sub2','sub3'][i%3],color:'#ffbf62',style:0,width:1.5}
 }))
 await require('./acknowledge.cjs')(page)
 await page.goto('http://127.0.0.1:'+server.address().port+'/?market=us')
 const result=await page.evaluate(async stress=>{
   const data=Array.from({length:50000},(_,i)=>{
     const c=100+Math.sin(i*.01)*10+Math.sin(i)
     return {date:new Date(Date.UTC(1880,0,1+i)).toISOString().slice(0,10),o:c-.1,c,h:c+2,l:c-2,v:1000+i%19}
   })
   stocks.length=0
   for(const name of ['AAA','BBB','CCC','DDD'])stocks.push({name,remote:true,data,status:'fixture',fetched:Date.now()})
   stock=stocks[0];mode='D';count=400;refresh()
   if(lines.filter(l=>l.hub).length<20)throw Error('Indicators not loaded')
   const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
   const measure=(n,fn)=>{
     const times=[]
     for(let i=0;i<n;i++){const t=performance.now();fn(i);times.push(performance.now()-t)}
     return +times.sort((a,b)=>a-b)[Math.floor(n/2)].toFixed(2)
   }
   const output={}
   output.full=measure(5,i=>{rows[1].c+=.001;recalculate()})
   output.tail=measure(7,i=>{rows.at(-1).c+=.001;recalculate()})
   if(stress){
     const timings=[]
     for(let i=0;i<40;i++){
       const t=performance.now()
       rows.at(-1).c+=.001;rows.at(-1).v++;recalculate()
       timings.push(performance.now()-t)
     }
     timings.sort((a,b)=>a-b)
     output.refresh40={median:timings[19],p95:timings[37]}
     output.unchanged=measure(7,()=>recalculate())
     const before=lines.filter(l=>l.hub)
     const originalClose=rows[1].c;rows[1].c-=1;recalculate()
     rows[1].c=originalClose;recalculate()
     const after=lines.filter(l=>l.hub)
     if(before.length!==after.length||before.some((l,i)=>l.values.some((v,j)=>!Object.is(v,after[i].values[j]))))throw Error('Tail differs from full calculation')
     output.verifiedLines=after.length
   }
   for(const size of ['1','4']){
     $('#layout').value=size;$('#layout').onchange()
     await frame();await frame()
     if(document.querySelectorAll('.tile').length!==Number(size)-1)throw Error('Invalid layout')
     output['draw'+size]=measure(21,i=>{hover={x:100+i*7,y:80};draw()})
     if(size==='4'){
       output.sameCursor=measure(21,()=>deskTools.redrawTiles())
       const snapshot=()=>Array.from(document.querySelectorAll('.tile canvas'),c=>c.toDataURL())
       const cached=snapshot(),saved=hover
       hover=null;draw();hover=saved;draw()
       if(JSON.stringify(snapshot())!==JSON.stringify(cached))throw Error('Stale tile on cursor restore')
     }
     const original=deskTools.overlay
     let paints=0
     deskTools.overlay=(...args)=>{paints++;return original(...args)}
     const start=performance.now()
     for(let i=0;i<60;i++)cv.onpointermove({offsetX:40+i*5,offsetY:80})
     await frame()
     if(paints!==1||hover.x!==335)throw Error('Expected one paint at latest pointer')
     output['burst'+size]={paints,ms:+(performance.now()-start).toFixed(2)}
     deskTools.overlay=original
   }
   // Read the backing layer separately so the moving cursor cannot affect it.
   const pixels=()=>chartLayer.canvas.getContext('2d').getImageData(0,0,cv.width,cv.height).data
   for(const zoom of [140,250]){
     const prior=chartLayer
     count=zoom
     hover={x:60,y:155};draw()
     if(!chartLayer||chartLayer===prior)throw Error('Zoom failed to invalidate the layer')
     const layer=chartLayer
     hover={x:202,y:110};draw()
     if(layer!==chartLayer)throw Error('Cursor movement invalidated a static chart')
     const cached=pixels()
     chartLayer=null;draw()
     const fresh=pixels()
     // Allow small GPU rasterization differences, but no displaced candles.
     let changed=0
     for(let i=0;i<cached.length;i++)if(Math.abs(cached[i]-fresh[i])>4)changed++
     if(changed>cached.length*0.001)throw Error('Stale chart layer at zoom '+zoom)
   }
   return output
 },stress)
 if(process.argv.includes('--soak')){
   const session=await page.context().newCDPSession(page)
   result.soak=[]
   for(let round=0;round<6;round++){
     await page.evaluate(round=>{
       for(let i=0;i<100;i++){
         if(i%20===0){
           $('#layout').value=(i/20+round)%2?'4':'1'
           $('#layout').onchange()
         }
         if(i%10===0){stock=stocks[(i/10+round)%stocks.length];refresh()}
         hover={x:50+i*3,y:70};draw()
       }
       for(let i=0;i<500;i++){
         const name='TEST'+(round*500+i)
         acceptQuote({name,time:Date.now(),price:10})
         acceptQuote({name,time:Date.now(),price:0})
       }
       if(acceptedTimes.size>2048||quoteRejects.size>2048)throw Error('Quote state exceeded limit')
     },round)
     await session.send('HeapProfiler.collectGarbage')
     const {usedSize}=await session.send('Runtime.getHeapUsage')
     result.soak.push({frames:(round+1)*100,heapMiB:+(usedSize/1048576).toFixed(1)})
   }
   await session.detach()
 }
 if(errors.length)throw Error(errors.join(', '))
 console.log(JSON.stringify(result))
 }finally{server.close();await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
