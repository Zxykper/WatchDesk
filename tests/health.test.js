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
