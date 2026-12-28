const test=require('node:test'),assert=require('node:assert/strict')
const {createMonitor}=require('../src/quote-engine')
const {checkUS}=require('../server')
require('../src/market')
const a='cn-tencent-tick',b='cn-sina-tick'
test('two 502s switch, single probe, failed probe backs off, success restores priority',async()=>{
 let now=100
 const m=createMonitor(()=>now)
 const bad=()=>assert.rejects(m.measure(a,async()=>{throw Object.assign(Error('gateway'),{status:502})}))
 await m.measure(b,async()=>1)
 await bad()
 assert.equal(m.preferBackup(a,b),false)
 await bad()
 assert.equal(m.preferBackup(a,b),true)
 const state=()=>m.report(true).find(x=>x.id===a)
 assert.equal(state().badGateway,2)
 assert.equal(state().cooldown,30)
 now+=30001
 assert.equal(state().phase,'ready')
 assert.equal(m.preferBackup(a,b),false)
 assert.equal(m.preferBackup(a,b),true)
 await bad()
 assert.equal(state().cooldown,60)
 now+=60001
 assert.equal(m.preferBackup(a,b),false)
 await m.measure(a,async()=>42)
 assert.equal(state().phase,'recovered')
 assert.equal(state().badGateway,0)
 assert.equal(m.preferBackup(a,b),false)
 assert.equal(state().score,100)
})
test('an old in-flight success cannot cancel an outage, unrelated errors do not trip the circuit',async()=>{
 let finish
 const m=createMonitor()
 const early=m.measure(a,()=>new Promise(res=>finish=res))
 for(const status of [404,403,502,502])await assert.rejects(m.measure(a,()=>{throw Object.assign(Error(),{status})}))
 finish(1);await early
 assert.ok(m.cooling(a))
 assert.equal(m.report(true)[0].badGateway,2)
})
const bars=[3,4,5,6,7].map(d=>({date:'2025-03-0'+d,o:10,h:12,c:11,l:9,v:100}))
const saved={name:'AAPL',data:bars.filter((_,i)=>i!==2)}
test('coverage is limited to the reference overlap and excludes weekends',()=>{
 const audit=market.coverageScore(saved.data,bars)
 assert.equal(audit.score,80)
 assert.deepEqual(audit.missing,['2025-03-05'])
 assert.equal(market.coverageScore(bars.slice(0,1),bars),null)
 assert.equal(market.coverageScore(bars,bars).score,100)
})
test('batch requires same symbol and a full, validated replacement with traded missing dates',()=>{
 const gain=patch=>market.repairGain(saved,{name:'AAPL',data:bars,...patch},['2025-03-05'])
 assert.equal(gain({}),1)
 for(const bad of [{name:'SPY'},{stale:true},{data:bars.slice(1)},{data:bars.toReversed()},{data:saved.data}])assert.equal(gain(bad),0)
 for(const bad of [{v:0},{l:15},{v:NaN},{estimated:true}])assert.equal(gain({data:bars.map((x,i)=>i===2?{...x,...bad}:x)}),0)
})
test('historical checks skip today, different symbols, splits, stale or missing sources',()=>{
 const pair={name:'AAPL',data:bars}
 const compare=b=>market.compareClose(pair,b,'2025-03-07')
 assert.equal(compare(pair).date,'2025-03-06')
 assert.equal(compare({...pair,data:bars.map(x=>({...x,split:true}))}),null)
 assert.equal(compare({...pair,name:'SPY'}),null)
 assert.equal(compare({...pair,stale:true}),null)
 assert.equal(compare(null),null)
})
test('US verification reads distinct Yahoo gateways and reports a missing side as unavailable',async()=>{
 const calls=[]
 const result=await checkUS('AAPL',async(path,avoid)=>{
   calls.push(avoid)
   if(avoid==='us-yahoo1')throw Error()
   return {gateway:'us-yahoo1',chart:{result:[{meta:{symbol:'AAPL',currency:'USD',instrumentType:'EQUITY',exchangeName:'NMS'},timestamp:[1738593000,1738679400],indicators:{quote:[{open:[1,1],close:[1,1],high:[1,1],low:[1,1],volume:[1,1]}]}}]}}
 })
 assert.deepEqual(calls,['us-yahoo2','us-yahoo1'])
 assert.equal(result[0].gateway,'us-yahoo1')
 assert.equal(result[1],null)
})
test('short spikes and impossible ranges are isolated, ordinary and overnight moves remain eligible',()=>{
 const last={time:1000,price:10}
 assert.ok(market.tickAnomaly({time:1100,price:20},last))
 assert.ok(market.tickAnomaly({time:1100,price:10,high:9},last))
 assert.equal(market.tickAnomaly({time:1100,price:10.4},last),'')
 assert.equal(market.tickAnomaly({time:86401000,price:20},last),'')
})

test('incident history excludes upstream details, respects recovery, retention and bounds',async()=>{
 let now=0
 const m=createMonitor(()=>now)
 const fail=(id,status)=>assert.rejects(m.measure(id,async()=>{throw Object.assign(Error('private detail'),{status})}))
 await fail(a,403)
 assert.deepEqual(m.history(),[])
 await fail(a,502);await fail(a,502)
 assert.equal(m.history()[0].until,30000)
 now=31000
 await m.measure(a,async()=>1)
 assert.deepEqual(m.history().map(e=>e.kind),['recovered','cooling','failed'])
 assert.ok(!JSON.stringify(m.history()).includes('private detail'))
 for(let i=0;i<210;i++){now+=61000;await fail(b,503)}
 assert.equal(m.history().length,200)
 now+=86400000
 assert.deepEqual(m.history(),[])
})
test('manual minute repair checks scale, period, source, OHLCV and both closed edges',()=>{
 const bars=[0,300,600,900].map(t=>({t,o:2,c:3,h:4,l:1,v:10}))
 const full={name:'TEST',scale:5,provider:'A',periods:[{start:0,end:1200,session:'regular'}],data:bars}
 const gap={...full,data:[bars[0],bars[2],bars[3]]}
 const restore=change=>market.restoreMinutes({...full,...change},gap,true)
 assert.equal(restore({}).data[1].restored,true)
 for(const change of [{provider:'B'},{scale:1},{stale:true},{data:bars.slice(0,3)},
   {data:[bars[0],bars[1],{...bars[2],c:2},bars[3]]},{data:[...bars,bars[3]]}])assert.equal(restore(change),gap)
 for(const change of [{v:0},{h:1},{v:Infinity},{synthetic:true},{estimated:true},{placeholder:true}]){
   assert.equal(restore({data:[bars[0],{...bars[1],...change},...bars.slice(2)]}),gap)
 }
 const pre={...full,periods:[{start:0,end:1200,session:'pre'}]}
 const prior={...gap,periods:pre.periods}
 assert.equal(market.restoreMinutes(pre,prior,true),prior)
})
test('foreground sampler stays bounded over eight hours and ignores background sleep',()=>{
 const js=require('node:fs').readFileSync(require.resolve('../src/quotes'),'utf8')
 const code=js.slice(js.indexOf(' const samples=[],runtime='),js.indexOf(' async function events(){'))
 let now=0,visibility,callback
 const document={hidden:false,addEventListener(type,fn){visibility=fn}}
 const context={document,performance:{now:()=>now},panel:{open:false},$:()=>({}),activeQuotes:2,quoteQueue:[{}],
   setTimeout(fn){assert.ok(!callback);callback=fn},clearTimeout(){callback=null}}
 require('node:vm').runInNewContext(code+';this.history=samples',context)
 for(let i=0;i<1920;i++){now+=15000;const fn=callback;callback=null;fn()}
 assert.equal(context.history.length,240)
 assert.equal(context.history.at(-1).delay,0)
 document.hidden=true;visibility()
 assert.equal(callback,null)
 now+=7200000;document.hidden=false;visibility()
 assert.equal(context.history.length,1)
 assert.equal(context.history[0].delay,0)
 assert.equal(context.history[0].streak,0)
})

test('24 virtual hours of concurrent reads, recurring outages and bounded monitoring',async()=>{
 const {singleFlight}=require('../src/quote-engine')
 let clock=0,reads=0,backups=0
 const m=createMonitor(()=>clock),run=singleFlight()
 for(let i=0;i<5760;i++){
   clock=i*15000
   const get=()=>run('chart',async()=>{
     reads++
     const backup=m.preferBackup(a,b)
     if(backup)backups++
     return m.measure(backup?b:a,()=>{
       if(!backup&&i%48<2)throw Object.assign(Error('gateway'),{status:502})
       return i
     })
   })
   const results=await Promise.allSettled([get(),get(),get()])
   assert.ok(results.every(r=>r.status===results[0].status&&r.value===results[0].value))
   if(i%48===47)assert.equal(m.preferBackup(a,b),false)
 }
 assert.equal(reads,5760)
 assert.ok(backups>=120)
 assert.equal(m.history().length,200)
 assert.ok(m.report(true).every(r=>r.total<=20))
 clock+=86400000
 assert.deepEqual(m.history(),[])
 assert.deepEqual(m.report(true),[])
})
