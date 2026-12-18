const test=require('node:test')
const assert=require('node:assert/strict')
require('../src/market')
const {dailyReview,rejectQuote}=globalThis.market
test('quote integrity and clock skew',()=>{
 const q={name:'AAPL',price:100,time:1000}
 assert.equal(rejectQuote(q,null,1000),'')
 for(const price of [0,-1,NaN,Infinity,null])assert.ok(rejectQuote({...q,price}))
 assert.ok(rejectQuote(q,{time:2000}))
 assert.ok(rejectQuote({...q,time:500000},null,1000))
})
test('diagnosis uses preceding five volumes and omits insufficient data',()=>{
 const rows=Array.from({length:60},()=>({c:10,h:20,v:10}))
 rows[59]={c:12,h:12,v:22}
 assert.deepEqual(dailyReview(rows).map(x=>x.value),['+18.81%','+20.00%','2.20 倍','-40.00%'])
 assert.deepEqual(dailyReview(rows.slice(-5)),[])
})
