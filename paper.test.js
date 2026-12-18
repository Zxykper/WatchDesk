const test=require('node:test'),assert=require('node:assert/strict')
const {ledger,submit,match,fresh}=require('./paper')
const {resonance}=require('./workspace')
const empty=()=>({seed:1000,orders:[],fills:[]})
const buy={time:'2026-01-02T10:00',created:100,name:'AAPL',side:'buy',type:'limit',qty:10,fee:1,limit:90,tag:''}
test('limit orders reserve buying power and execute once at a valid improved price',()=>{
 const s=empty()
 submit(s,false,buy,95,'')
 assert.equal(ledger(s,false).free,99)
 assert.throws(()=>submit(s,false,buy,95,''))
 const ticks=new Map([['AAPL',{price:89,time:99}]])
 assert.equal(match(s,ticks,100,buy.time,()=>''),false)
 ticks.get('AAPL').time=101
 assert.equal(match(s,ticks,102,buy.time,()=>''),true)
 assert.equal(match(s,ticks,103,buy.time,()=>''),false)
 assert.equal(ledger(s,false).cash,109)
 const sell={...buy,side:'sell',limit:100}
 submit(s,false,sell,90,'')
 assert.equal(ledger(s,false).available.get('AAPL'),0)
 assert.throws(()=>submit(s,false,sell,90,''))
 s.orders[1].status='cancelled'
 submit(s,false,sell,101,'')
 assert.equal(ledger(s,false).realized,118)
 assert.equal(ledger(s,false).cash,1118)
 assert.equal(s.fills.length,2)
})
test('simulation rejects stale quotes, insufficient funds and shorts',()=>{
 const s=empty()
 assert.equal(fresh({price:2,time:0},91000),null)
 assert.throws(()=>submit(s,false,{...buy,type:'market'},null,''))
 assert.throws(()=>submit(s,false,{...buy,side:'sell'},110,''))
 assert.throws(()=>submit(s,false,{...buy,type:'daily'},100,''))
 assert.equal(s.fills.length,0)
})
test('resonance counts distinct periods of one indicator and direction only',()=>{
 const a={name:'MACD',signal:'水上金叉'},b={...a,signal:'死叉'}
 const groups=new Map([[15,[a,a]],[30,[b]],['D',[{name:'MA',signal:'金叉'}]],['W',[{...a,signal:'水下金叉'}]]])
 assert.equal(resonance(groups,2).length,1)
 assert.equal(resonance(groups,2,'死叉').length,0)
 assert.equal(resonance(groups,3).length,0)
 assert.deepEqual([...resonance(groups,2)[0].periods],[15,'W'])
})

test('simulated fees include minimum commission, sell tax and buy lot sizing',()=>{
 const {fees,maxBuy}=require('./paper')
 const r={min:5,rate:2.5,tax:.05}
 assert.equal(fees(10000,'buy',r),5)
 assert.equal(fees(10000,'sell',r),10)
 assert.equal(maxBuy(10004.99,100,r,100),0)
 assert.equal(maxBuy(10005,100,r,100),100)
 assert.equal(maxBuy(0,0,r,1),0)
})
test('improved limit fill recalculates the fee on the actual amount',()=>{
 const s={...empty(),seed:200000}
 submit(s,false,{...buy,qty:1000,fee:22.5,rates:{min:5,rate:2.5,tax:0}},80,'')
 assert.equal(s.fills[0].fee,20)
 assert.equal(ledger(s,false).cash,119980)
})

test('T+1 uses simulated execution day even when practice price is from an older bar',()=>{
 const s=empty()
 submit(s,true,{...buy,name:'600519.SH',type:'daily'},10,'2025-12-17 日线')
 const {events,positions}=ledger(s,true).book
 const {frozenShares}=require('./paper')
 assert.equal(frozenShares(events,positions[0],'2026-01-02'),10)
 assert.equal(frozenShares(events,positions[0],'2026-01-03'),0)
})

const zeroRates={min:0,rate:0,tax:0,t1:false}
test('attached exits reserve only once, respect T+1 and close either leg exactly once',()=>{
 for(const [price,reason] of [[85,'止损'],[97,'止盈']]){
   const s=empty(),o={...buy,id:0,name:'600519.SH',rates:{...zeroRates,t1:true},protect:true,tp:95,sl:87,fee:0}
   submit(s,true,o,90,'')
   assert.equal(ledger(s,true).available.get(o.name),0)
   const ticks=new Map([[o.name,{price,time:110}]])
   assert.equal(match(s,ticks,111,buy.time,()=>buy.time),false)
   const next='2026-01-05T10:00'
   assert.equal(match(s,ticks,111,next,()=>next),true)
   assert.equal(match(s,ticks,111,next,()=>next),false)
   assert.equal(s.fills.length,2)
   assert.ok(s.fills[1].note.startsWith(reason))
   assert.equal(ledger(s,true).cash,100+10*price)
 }
})
test('breakout waits for new quote, protects cash and uses the actual fill for percent exits',()=>{
 const s=empty(),o={...buy,id:0,fee:0,rates:zeroRates,trigger:'ge',protect:true,relative:{tp:10,sl:5}}
 submit(s,false,o,95,'')
 const run=price=>match(s,new Map([[o.name,{time:101,price}]]),102,buy.time,()=>buy.time)
 assert.equal(run(89),false)
 assert.equal(run(102),false)
 assert.equal(run(95),true)
 assert.equal(s.orders[1].tp,104.5)
 assert.equal(s.orders[1].sl,90.25)
 s.orders[1].status='cancelled'
 assert.equal(ledger(s,false).available.get(o.name),10)
})
test('MA triggers use only completed prior bars and the live quote',()=>{
 const {crossAt}=require('./paper')
 const bars=Array.from({length:20},(_,i)=>({date:'2026-01-'+String(i+1).padStart(2,'0'),c:10}))
 assert.equal(crossAt(bars,'2026-01-21',11),'gold')
 assert.equal(crossAt(bars,'2026-01-21',9),'dead')
 assert.equal(crossAt(bars,'2026-01-20',11),'')
})
