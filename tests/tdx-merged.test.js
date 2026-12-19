const test=require('node:test'),assert=require('node:assert/strict')
require('../src/tdx')
const {inspectCompatibility}=require('../src/editor')
const sample=()=>[10,20,30].map((c,i)=>({date:'2025-01-0'+(i+1),h:c,l:c,c,o:c,v:100,amount:c*100,turn:25}))
test('chip estimates use only observations through each date',()=>{
 const [a,b]=tdx('X:WINNER(10);Y:COST(50);',sample(),{analytical:true})
 assert.deepEqual(a.values,[null,.75,.5625])
 assert.deepEqual(b.values,[null,10,10])
})
test('index aligns by day, financials after announcement',()=>{
 const rows=sample()
 tdx.joinReferences(rows,[rows[1]],[{date:'2024-12-31',notice:'2025-01-02',profit:123}])
 assert.deepEqual(tdx('X:INDEXC;Y:FINANCE(30);Z:AMOUNT;',rows).map(x=>x.values),[[null,20,null],[null,null,123],[1000,2000,3000]])
})
test('graphics and alternating signals',()=>{
 const rows=sample()
 assert.equal(tdx('PARTLINE(C,RGB(1,2,3),0);DRAWSL(C>O,C,0,4,0);DRAWNUMBER_FIX(1,0,0,0,C);DRAWRECTREL(0,0,100,100,RGB(2,2,2));DRAWGBK(1,RGB(1,2,3),RGB(4,5,6),0,0,0);',rows).length,5)
 assert.deepEqual(tdx('X:TFILTER(C<30,C=30,0);',rows)[0].values,[1,0,2])
})
test('compatibility report distinguishes estimates, unknown and future functions',()=>{
 assert.deepEqual(inspectCompatibility('A:WINNER(C);B:FOO(C);C1:BACKSET(C,3);').map(x=>x.status),['有限支持','未支持','仅图表'])
})
