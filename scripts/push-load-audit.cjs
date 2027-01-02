// Deterministic offline push load, independent of exchange availability.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),{server}=require('../server')
;(async()=>{
 const browser=await chromium.launch({channel:'msedge'})
 try{
   server.listen(0,'127.0.0.1')
   await require('events').once(server,'listening')
   for(const width of [1366,390]){
     const p=await browser.newPage({viewport:{width,height:820},serviceWorkers:'block'})
     const errors=[]
     p.on('pageerror',e=>errors.push(e.message))
     await require('./acknowledge.cjs')(p)
     const list=['BTC','ETH',...Array.from({length:30},(_,i)=>'X'+i)]
     await p.addInitScript(({list,width})=>{
       localStorage.setItem('watchdesk.crypto.v1',JSON.stringify({venue:'binance',binance:{watch:list.map(s=>s+'USD')}}))
       if(width===390)localStorage.setItem('watchdesk.mobilePower.v1','on')
       window.sockets=[]
       window.WebSocket=class{constructor(url){this.url=url;sockets.push(this)}close(){this.closed=true}}
     },{list,width})
     let boards=0,bars=0,peak=0,inflight=0
     const reads=new Map()
     await p.route('**/api/**',async route=>{
       const u=new URL(route.request().url()),id=u.searchParams.get('q'),minutes=Number(u.searchParams.get('minutes'))
       if(!u.pathname.startsWith('/api/crypto/'))return route.fulfill({json:{}})
       if(minutes){
         bars++
         const key=id+'/'+minutes
         reads.set(key,(reads.get(key)||0)+1)
         peak=Math.max(peak,++inflight)
         await new Promise(r=>setTimeout(r,35))
         inflight--
       }else boards++
       const now=Date.now()
       return route.fulfill({json:{id,minutes,venue:'binance',received:now,sourceId:id+'T',
         rows:list.map(base=>({base,id:base+'USD',quote:'USD',sourceQuote:'USDT',sourceId:base+'USDT',price:100,change:0,rate:1,expires:now+60000})),
         bars:Array.from({length:90},(_,i)=>{const t=now-(89-i)*minutes*60000;return {date:new Date(t).toISOString().slice(0,minutes===1440?10:16),t,o:99,h:101,l:98,c:100,v:20}})
       }})
     })
     await p.goto('http://127.0.0.1:'+server.address().port+'/?market=crypto')
     await p.click('#tourSkip')
     await p.waitForFunction(()=>stock.remote&&stocks.length===32)
     await p.evaluate(()=>{const b=document.getElementById('spot-live');if(!b.checked)b.click()})
     const ids=list.slice(0,12).map(s=>s+'USD')
     await p.evaluate(ids=>Promise.all([...ids,...ids].map(id=>spotDesk.candles(id,15))).then(()=>true),ids)
     for(const id of ids)assert.equal(reads.get(id+'/15'),1)
     if(width>720){
       await p.evaluate(()=>deskWidgets.matrix(stocks))
       await p.selectOption('#mmSize','12')
       await p.selectOption('#mmPeriod','15m')
       await p.waitForFunction(()=>document.querySelectorAll('#mmGrid canvas').length===12)
       await p.waitForFunction(()=>[...document.querySelectorAll('#mmGrid .miniKPanel small')].some(el=>/100/.test(el.textContent)))
       await p.keyboard.press('Escape')
       await p.evaluate(()=>{
         const layout=document.getElementById('layout')
         layout.value='4';layout.dispatchEvent(new Event('change'))
         for(const s of document.querySelectorAll('.tilePeriod')){s.value='15';s.dispatchEvent(new Event('change'))}
       })
       await p.waitForFunction(()=>document.querySelectorAll('.tilePeriod').length===3)
       for(const id of ids)assert.equal(reads.get(id+'/15'),1)
     }
     const cdp=await p.context().newCDPSession(p)
     await cdp.send('Performance.enable')
     const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]))
     const sample=async label=>{
       const start=await metrics(),before=boards
       await p.waitForTimeout(45000)
       const end=await metrics()
       console.log(label,JSON.stringify({duration:45,boardReads:boards-before,
         taskMs:Math.round(1000*(end.TaskDuration-start.TaskDuration)),
         scriptMs:Math.round(1000*(end.ScriptDuration-start.ScriptDuration)),
         layouts:end.LayoutCount-start.LayoutCount}))
     }
     if(width===390&&process.argv.includes('--energy')){
       await p.evaluate(()=>{
         window.sim=setInterval(()=>{
           const ws=sockets.at(-1)
           for(const s of ws.watchKey.split(','))ws.onmessage({data:JSON.stringify({data:{s,E:Date.now(),c:100}})})
         },1000)
       })
       await sample('visible-1Hz')
       await p.evaluate(()=>clearInterval(window.sim))
       await p.waitForTimeout(450)
     }
     const result=await p.evaluate(async()=>{
       const ws=sockets.at(-1),ids=ws.watchKey.split(','),node=document.getElementById('tickPrice')
       let writes=0
       const observer=new MutationObserver(r=>writes+=r.length)
       observer.observe(node,{childList:true})
       const start=performance.now()
       for(let i=0;i<2400;i++)ws.onmessage({data:JSON.stringify({data:{s:ids[i%ids.length],E:Date.now(),c:100+i%7}})})
       const ms=Math.round(performance.now()-start)
       await new Promise(r=>setTimeout(r,400))
       observer.disconnect()
       for(const [i,id] of ids.entries()){
         const index=2400-ids.length+i
         if(ticks.get(id.slice(0,-1)).price!==100+index%7)throw Error('lost tick')
       }
       Object.defineProperty(document,'hidden',{configurable:true,value:true})
       document.dispatchEvent(new Event('visibilitychange'))
       return {ms,writes,subscriptions:ids.length,active:sockets.filter(s=>!s.closed).length}
     })
     const prior=boards,priorBars=bars
     if(width===390&&(process.argv.includes('--standby')||process.argv.includes('--energy'))){
       await sample('hidden')
       console.log('45s hidden: boards',boards-prior,'candles',bars-priorBars)
       assert.equal(bars,priorBars)
     }else await p.waitForTimeout(500)
     assert.equal(boards,prior)
     await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('pageshow'))})
     await p.waitForFunction(()=>sockets.filter(s=>!s.closed).length===1)
     console.log({width,boards,bars,peak,...result})
     assert.equal(result.writes,1)
     assert.ok(peak<=(width===390?2:4))
     assert.equal(boards,prior+1)
     assert.equal(result.active,0)
     assert.equal(result.subscriptions,width===390?4:16)
     assert.deepEqual(errors,[])
     await p.close()
   }
 }finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
