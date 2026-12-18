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
