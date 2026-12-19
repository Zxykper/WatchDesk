const test=require('node:test'),assert=require('node:assert/strict')
require('../src/market')
require('../src/tdx')
globalThis.signals=require('../src/signals')
const {monitorPrice,monitorDaily}=require('../src/research')
const kit=require('../src/strategy')
const sample={data:[{c:100},{c:105}]}
test('monitor does not combine stale snapshots with daily closes',()=>{
 const tick={price:90,time:1000,prev:100}
 assert.equal(monitorPrice(sample,tick,91000).label,'快照')
 for(const now of [999,91001]){
   const result=monitorPrice(sample,tick,now)
   assert.equal(result.price,105)
   assert.equal(result.label,'日线')
 }
 assert.equal(monitorPrice(sample,{...tick,prev:null},2000).move,null)
 assert.equal(monitorPrice({data:[{c:1}]},null,2000).move,null)
})
test('strategy errors and signal errors are independent',()=>{
 const data=market.demo(8,100)
 const config={...signals.defaults(),type:'TDX',code:'金叉:C>0;死叉:C<0;'}
 const plan=kit.aiPlan({rules:[{source:'C>0'}],join:'AND'},'test')
 const result=monitorDaily(data,plan,config)
 assert.equal(result.match,true)
 assert.equal(result.signal,'金叉')
 assert.equal(result.date,data.at(-1).date)
 assert.ok(monitorDaily(data,plan,{...config,code:'bad'}).signalError)
 const failed=monitorDaily(data,'bad',config)
 assert.ok(failed.planError)
 assert.equal(failed.match,undefined)
 assert.equal(failed.signal,'金叉')
})
