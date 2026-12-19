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
