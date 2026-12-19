const test=require('node:test'),assert=require('node:assert/strict')
require('../src/market')
require('../src/tdx')
const {dateWindow,lossStats}=require('../src/research')
const {alertReturns}=require('../src/workspace')
const {match}=require('../src/paper')
const bars=market.demo(23,90)
test('inclusive window retains warmup, excludes future bars',()=>{
 const a=dateWindow(bars,40,bars[10].date,bars[12].date)
 assert.equal(a.period,3);assert.equal(a.bars.length,13)
 assert.throws(()=>dateWindow(bars,0,bars[12].date,bars[10].date))
 assert.deepEqual(lossStats([-1,-1,0,-1,2].map(gain=>({gain}))),{max:2,ratio:2})
})
test('alert results require trigger and later daily closes',()=>{
 assert.deepEqual(alertReturns(bars.slice(0,3),bars[1].date),[bars[2].c/bars[1].c-1,null,null,null])
 assert.deepEqual(alertReturns(bars,'missing'),[null,null,null,null])
})
test('trailing order ignores stale quotes and cannot loosen',()=>{
 const o={status:'pending',name:'A',trigger:'exit',existing:true,sl:80,trail:5,created:1,time:'2026-01-01'}
 const tick=(price,time)=>match({orders:[o]},new Map([['A',{time,price}]]),100000,'2026-01-02')
 assert.equal(tick(100,2),false);assert.equal(o.sl,80)
 assert.equal(tick(100,99998),true);assert.equal(o.sl,95)
 tick(98,99999);assert.equal(o.sl,95)
})
test('daily RSI uses the current intraday close with no later bars',()=>{
 const src='X:"RSI.RSI1#DAY";'
 const data=[10,12,9,13].map((c,i)=>({c,date:'2026-01-0'+[1,2,2,3][i]+' 0'+i+':00'}))
 const values=tdx(src,data,{analytical:true})[0].values
 assert.deepEqual(values.slice(1,3),[100,0])
 assert.ok(Math.abs(values[3]-400/9)<1e-6)
})
test('local formula references isolate variables and reject cycles',()=>{
 globalThis.lookupStudy=n=>({均线:'甲:MA(C,5);',循环:'甲:"循环.甲";'})[n]
 try{
   assert.deepEqual(tdx('甲:"均线.甲";',bars)[0].values,tdx('乙:MA(C,5);',bars)[0].values)
   assert.throws(()=>tdx('乙:"循环.甲";',bars),/循环引用/)
   assert.throws(()=>tdx('乙:"均线.甲";',bars,{analytical:true}),/仅供图表/)
 }finally{delete globalThis.lookupStudy}
})
