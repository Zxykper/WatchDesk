const test=require('node:test')
const assert=require('node:assert/strict')
require('../src/tdx')
const {checkAI}=require('../src/research')
const bars=Array.from({length:100},(_,i)=>({c:10+i%7,v:100+i,h:11+i%7}))
test('AI screening accepts daily comparisons and crosses',()=>{
 for(const expr of ['C>MA(C,20)','CROSS(MA(C,5),MA(C,20)) AND V>REF(MA(V,5),1)*1.5','C>REF(HHV(H,20),1)'])
   assert.equal(checkAI(expr,bars),expr)
})
test('AI screening blocks future data, output statements, unsupported or oversized code',()=>{
 for(const expr of ['C>REF(C,-1)','BACKSET(C>5,2)','C>MA(C,2);X:C','MA(C,5)','C>','C>1 OR C>2'.repeat(100),'<img>','C>REF(C,2-4)'])
   assert.throws(()=>checkAI(expr,bars))
})

test('AI multi-condition plans preserve grouping and use valid sample counts',()=>{
 const {buildAIPlan}=require('../src/research')
 const data={conditions:[{formula:'C>MA(C,5) OR C>12',explanation:'价格'},{formula:'V>100',explanation:'成交量'}]}
 const plan=buildAIPlan(data,['价格','量'],'AND',bars)
 assert.equal(plan.source,'(C>MA(C,5) OR C>12) AND (V>100)')
 assert.equal(plan.rules[1].total,60)
 assert.equal(plan.rules[1].hits,60)
 assert.equal(buildAIPlan(data,['价格','量'],'OR',bars).source,'(C>MA(C,5) OR C>12) OR (V>100)')
 assert.throws(()=>buildAIPlan(data,['只一行'],'AND',bars))
 assert.throws(()=>buildAIPlan(data,['a','b','c'],'AND',bars))
 assert.throws(()=>buildAIPlan(data,['a','b'],'XOR',bars))
 data.conditions[1].formula='REF(C,-1)>C'
 assert.throws(()=>buildAIPlan(data,['a','b'],'AND',bars))
})

test('mixed daily, weekly and monthly previews match the historical strategy engine',async()=>{
 require('../src/market')
 const kit=require('../src/strategy')
 const {buildAIPlan,entrySeries}=require('../src/research')
 const sample=market.demo(42,100).slice(0,530)
 const conditions=['C>MA(C,5)','C>MA(C,10)','C>REF(C,1)'].map(formula=>({formula,explanation:'示例'}))
 const lines=['五日线之上','周线：收盘高于十周均线','月线：本月收盘高于上月']
 for(const join of ['AND','OR']){
   const preview=buildAIPlan({conditions},lines,join,sample)
   const plan=kit.aiPlan(preview,'测试')
   kit.validate(plan)
   assert.deepEqual(plan.groups[0].rules.map(r=>r.period),['D','W','M'])
   const flags=await entrySeries(plan,sample,60)
   assert.equal(preview.hits,flags.filter(x=>x===1).length)
   assert.equal(preview.total,flags.filter(Number.isFinite).length)
   const expected=sample.slice(-60).map((bar,i)=>{
     const prefix=sample.slice(0,sample.length-59+i)
     const above=(period,n)=>bar.c>market.aggregate(prefix,period).slice(-n).reduce((acc,b)=>acc+b.c,0)/n
     const checks=[above('D',5),above('W',10),bar.c>market.aggregate(prefix,'M').at(-2).c]
     return +(join==='AND'?checks.every(Boolean):checks.some(Boolean))
   })
   assert.deepEqual(flags.slice(-60),expected)
 }
 const single={conditions:conditions.slice(0,1)}
 for(const line of ['15分钟金叉','周线和月线同时上穿','60周收盘新高'])
   assert.throws(()=>buildAIPlan(single,[line],'AND',sample))
 assert.throws(()=>buildAIPlan(single,['月线：收盘站上5月线'],'AND',sample.slice(0,15)),/月线/)
})
