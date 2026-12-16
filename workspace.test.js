const test=require('node:test')
const assert=require('node:assert/strict')
require('./market');require('./tdx')
const {evaluateRule,series,locate}=require('./workspace')
test('price alerts trigger on threshold crossings only',()=>{
 const a={kind:'above',level:100},b={kind:'below',level:100}
 assert.deepEqual([101,99,100,103,104].map(v=>evaluateRule(a,v)),[false,false,true,false,false])
 assert.deepEqual([99,101,100,100,98].map(v=>evaluateRule(b,v)),[false,false,true,false,false])
})
test('MA cross and custom rule use a false to true transition',()=>{
 const r={kind:'gold',source:'信号:CROSS(MA(C,2),MA(C,3));'}
 const bars=[4,3,2,1].map(c=>({c}))
 assert.equal(evaluateRule(r,null,bars),false)
 bars.push({c:9})
 assert.equal(evaluateRule(r,null,bars),true)
 assert.equal(evaluateRule(r,null,bars),false)
 const custom={kind:'formula',source:'X:=5;提示:C>X;'}
 assert.equal(evaluateRule(custom,null,bars),false)
 assert.equal(evaluateRule(custom,null,[{c:4}]),false)
 assert.equal(evaluateRule(custom,null,[{c:6}]),true)
 assert.throws(()=>evaluateRule({source:'X:C;Y:C;'},null,bars))
 assert.throws(()=>evaluateRule({source:'X:BAD(C,1);'},null,bars))
})
test('chart anchors use trading time and survive viewport changes',()=>{
 const data=market.demo(31,30)
 assert.equal(locate(data,data[313].date),313)
 assert.equal(locate(data.slice(300),data[313].date),13)
 assert.equal(locate(data,'2040-01-01'),-1)
 assert.equal(locate(data,'2026-01-03'),-1)
 assert.equal(series({data},'W',false,false).at(-1).date,data.at(-1).date)
 assert.equal(series({data},5,false,false).length,0)
})
