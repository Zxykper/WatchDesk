// Synthetic bars only, isolated browser. Usage: node formula-benchmark.cjs [rounds]
const {chromium}=require('playwright-core')
const {once}=require('node:events')
const {server}=require('../server')
const rounds=Number(process.argv[2]||10)
const fixture={
 main:"DIFF:=EMA(CLOSE,12)-EMA(CLOSE,26);DEA:=EMA(DIFF,9);MACD:=(DIFF-DEA)*2;A:=REF(MACD,1)<0 AND MACD>=0.01;STICKLINE(A,C,O,2,0),COLORFF66E0;DRAWTEXT(A,C*0.93,'↑飞'),COLORYELLOW;",
 sub:"DIF:MACD.DIF;DEA:MACD.DEA;柱:MACD.MACD,COLORSTICK;DRAWICON(CROSS(DIF,DEA),DEA,1);",
 sub2:"低:=LLV(L,9);差:=HHV(H,9)-低;R:=IF(差=0,50,(C-低)/差*100);K:SMA(R,3,1);D:SMA(K,3,1);J:3*K-2*D;",
 sub3:"短:MA(C,5);长:MA(C,20);突破:CROSS(MA(C,5),MA(C,20)) AND V>MA(V,5);"
}
async function run(){
 if(!Number.isInteger(rounds)||rounds<1||rounds>2400)throw Error('Use 1 to 2400 rounds')
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1')
   await once(server,'listening')
   const page=await browser.newPage({viewport:{width:1366,height:850}})
   const cdp=await page.context().newCDPSession(page)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.route('**/api/**',r=>r.abort())
   await page.addInitScript(f=>{
     localStorage.setItem('watchdesk.v2','[]')
     localStorage.setItem('watchdesk.guide.1','seen')
     localStorage.setItem('watchdesk.formulas.v3',JSON.stringify(f))
   },fixture)
   await require('./acknowledge.cjs')(page)
   await page.goto('http://127.0.0.1:'+server.address().port+'/?market=us')
   const speed=await page.evaluate(f=>{
     const make=(n,offset)=>Array.from({length:n},(_,i)=>{
       const c=100+offset+Math.sin(i/7)*6
       return {date:new Date(Date.UTC(1880,0,i+1)).toISOString().slice(0,10),o:c+.1,c,h:c+1,l:c-1,v:i+100}
     })
     const bars=make(50000,0),times=[]
     for(let i=0;i<10;i++){
       bars.at(-1).c+=.01
       const t=performance.now()
       for(const code of Object.values(f))tdx(code,bars)
       if(i)times.push(performance.now()-t)
     }
     stocks.length=0
     for(let i=0;i<4;i++)stocks.push({name:'DEMO'+i,local:true,data:make(5000,i)})
     stock=stocks[0];mode='D';refresh()
     if(lines.filter(l=>l.custom).length!==12)throw Error('Formula setup failed: '+document.querySelector('#formulaStatus').textContent)
     return times.sort((a,b)=>a-b)[4]
   },fixture)
   console.log('50k median ms',speed)
   const started=Date.now()
   for(let i=0;i<=rounds;i++){
     if(i&&process.argv.includes('--day'))await new Promise(resolve=>setTimeout(resolve,Math.max(0,started+86400000*i/rounds-Date.now())))
     const ms=await page.evaluate(async round=>{
       const start=performance.now()
       for(let j=0;j<100;j++){
         if(j%25===0){stock=stocks[(stocks.indexOf(stock)+1)%4];refresh()}
         const last=stock.data.at(-1)
         last.c+=.001;last.h=Math.max(last.h,last.c)
         recalculate()
         if(j%5===0){hover={x:160+j,y:80};draw()}
         if(j%10===0)await new Promise(resolve=>requestAnimationFrame(resolve))
       }
       const elapsed=Math.round(performance.now()-start)
       if(lines.filter(l=>l.custom).length!==12||rows.at(-1).c!==stock.data.at(-1).c)throw Error('Stale data or missing formula output')
       // Rotate sources to exercise eviction, without timing it as part of the refresh loop.
       for(let k=0;k<4;k++)tdx('测试:MA(C,'+(2+round*4+k)+');',rows.slice(-50))
       return elapsed
     },i)
     if(rounds>20&&i%10!==0&&i!==rounds)continue
     await cdp.send('HeapProfiler.collectGarbage')
     const heap=await cdp.send('Runtime.getHeapUsage')
     const {nodes,jsEventListeners}=await cdp.send('Memory.getDOMCounters')
     if(errors.length)throw Error(errors.join(', '))
     console.log(JSON.stringify({round:i,ms,heapMB:+(heap.usedSize/1048576).toFixed(2),nodes,jsEventListeners,seconds:Math.round((Date.now()-started)/1000)}))
   }
 }finally{server.closeAllConnections();server.close();await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
