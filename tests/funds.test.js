const test=require('node:test'),assert=require('node:assert/strict')
const {estimate,totals}=require('../src/funds')
const china=require('../src/china')
test('daily turnover and flow order sizes preserve missing values',()=>{
 const r=china.daily('600519.SH',{data:{code:'600519',name:'茅台',klines:['2026-01-01,1,1,1,1,10','2026-01-02,1,1,1,1,10,1000,0,0,0,3.7']}})
 assert.equal(r.data[1].turn,3.7)
 assert.equal(r.data[0].turn,undefined)
 const [row]=china.parseProfile('600519.SH','flow',{data:{code:'600519',market:1,klines:['2026-01-02,11,-,3,4,7']}})
 assert.deepEqual(row,{date:'2026-01-02',net:11,small:null,medium:3,large:4,huge:7})
})
test('historical chip weights use only the selected date and earlier',()=>{
 const data=[10,20,30].map(c=>({l:c,h:c,c,turn:25}))
 const m=estimate(data,1)
 assert.equal(m.avg,12.5)
 assert.equal(m.profit,1)
 assert.equal(m.wide.h,20)
 data[2].turn=110
 assert.equal(estimate(data).avg,30)
 delete data[2].turn
 assert.equal(estimate(data),null)
 assert.equal(estimate([data[0],data[0]]).wide.spread,0)
})
test('flow windows require complete samples and streak stops at zero',()=>{
 assert.deepEqual(totals([1,2,0,4,5].map(net=>({net}))),{days:2,sums:[12,null,null]})
})
