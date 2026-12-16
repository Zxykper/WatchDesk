const test=require('node:test')
const assert=require('node:assert/strict')
const {minutes,parseMinutes,decode}=require('./intraday')
require('./market')
const epoch=s=>Date.parse(s)/1000
const open=epoch('2026-11-27T14:30:00Z'), close=open+210*60
function raw(){
 const timestamp=[open-60,open,open+60,open+120,close-60,close,close+60,close+75]
 const a=[11,12,13,14,15,16,17,18]
 return {chart:{result:[{
   meta:{symbol:'TEST',currency:'USD',exchangeTimezoneName:'America/New_York',
     dataGranularity:'1m',instrumentType:'EQUITY',tradingPeriods:{
       pre:[[{start:open-3600,end:open}]],regular:[[{start:open,end:close}]],
       post:[[{start:close,end:close+3600}]]}},
   timestamp,indicators:{quote:[{open:a,close:a,high:a,low:a,volume:[1,2,3,4,5,6,7,999]}]}
 }]}}
}
const fixture=()=>parseMinutes(raw(),'TEST')
test('deduplicate final quote and preserve actual bar volume',()=>{
 const bars=fixture().data
 assert.equal(bars.length,7)
 assert.deepEqual(bars.at(-1),{t:close+60,o:17,h:18,l:17,c:18,v:7})
})
test('separate premarket and early close, no synthetic gap fill',()=>{
 for(const n of [1,5,15,30,60]){
   const a=market.intraday(fixture(),n,false)
   assert.equal(a[0].date,'2026-11-27 09:30')
   assert.equal(a.at(-1).c,15)
   assert.ok(a.every(x=>x.session==='regular'))
   assert.equal(a.reduce((sum,r)=>sum+r.v,0),14)
   const b=market.intraday(fixture(),n,true)
   assert.equal(b[0].session,'pre')
   assert.equal(b.find(x=>x.session==='post').date,'2026-11-27 13:00')
 }
 const hours=market.intraday(fixture(),60,false)
 assert.equal(hours.length,2)
 assert.equal(hours.at(-1).date,'2026-11-27 12:30')
 assert.deepEqual([hours[0].o,hours[0].h,hours[0].l,hours[0].c],[12,14,12,14])
})
test('summer session starts at 09:30 ET',()=>{
 const t=epoch('2026-07-01T13:30:00Z')
 const input={periods:[{session:'regular',start:t,end:t+3600}],data:[{t,c:5}]}
 assert.equal(market.intraday(input,5,false)[0].date,'2026-07-01 09:30')
})
test('stream price patches active candle without inflating volume',()=>{
 const snap=fixture()
 const send=(seconds,price,name='TEST')=>market.addTick(snap,{name,time:(close+seconds)*1000,price})
 assert.equal(send(10,2),false)
 assert.equal(send(75,19,'WRONG'),false)
 assert.equal(send(85,19),true)
 assert.equal(send(90,16),true)
 assert.deepEqual(snap.data.at(-1),{t:close+60,o:17,h:19,l:16,c:16,v:7})
 assert.equal(send(123,20),true)
 assert.equal(snap.data.length,8)
 assert.equal(snap.data.at(-1).v,0)
 assert.equal(send(3601,20),false)
})
test('pricing stream decodes ticker, timestamp and float, rejects incomplete frames',()=>{
 const tick=decode('CgROVkRBFUhh60IY4KPbw89oKgNOTVMwCDgCRYJEpL9lANfDv9gBBPUCkMK9wP0Cr4CZwA==')
 assert.equal(tick.name,'NVDA')
 assert.equal(tick.time,1797380598000)
 assert.equal(tick.price.toFixed(2),'117.69')
 assert.throws(()=>decode('CA=='))
})
test('cache fallback on outages and corrected snapshot after reconnect',async()=>{
 const first=await minutes('TEST',raw,true)
 const cached=await minutes('TEST',async()=>{throw Error('offline')},true)
 assert.equal(cached.stale,true)
 assert.equal(cached.fetched,first.fetched)
 const result=await minutes('TEST',()=>{const r=raw();r.chart.result[0].indicators.quote[0].volume[1]=999;return r},true)
 assert.equal(result.data[1].v,999)
 assert.ok(!result.stale)
})
