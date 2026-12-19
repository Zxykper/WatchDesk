const test=require('node:test'),assert=require('node:assert/strict')
require('../src/market')
const {researchPeriods,compareStudy}=require('../src/research')
test('research uses the final available period and no incomplete lookback',()=>{
 const bars=market.demo(77,230)
 const a=researchPeriods(bars)
 for(const [i,k] of ['D','W','M'].entries()){
   const rows=market.aggregate(bars,k)
   assert.equal(a[i].change,(rows.at(-1).c/rows.at(-6).c-1)*100)
 }
 assert.ok(researchPeriods(bars.slice(0,5)).every(m=>m.change===null))
})
test('comparison uses common sessions, omits metadata and never pads returns',()=>{
 const bars=Array.from({length:8},(_,i)=>({date:'2025-02-0'+(1+i),c:10+i}))
 const peer={name:'TEST',title:'private',data:bars.filter((_,i)=>i!==3&&i!==7).map(b=>({...b,c:10}))}
 const text=compareStudy({name:'AAA',data:bars},peer)
 assert.match(text,/2025-02-01 至 2025-02-07/)
 assert.match(text,/相差 60.00 个百分点/)
 assert.match(text,/20 期样本不足/)
 assert.doesNotMatch(text,/private|02-08/)
 assert.match(compareStudy({data:[]},peer),/无共同交易日/)
})
