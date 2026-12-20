const test=require('node:test'),assert=require('node:assert/strict')
const {parse,api}=require('../src/darkflow')
const {rank,join}=require('../src/flowboard')
require('../src/market')
require('../src/tdx')
const {scan}=require('../src/research')
const date='2026-12-18'
const raw={errid:0,1:20261218,2:1,data:[{4:'600519',6:300,7:-120,16:'测试'}]}
test('fund snapshots validate date and coverage; no records differs from zero',async()=>{
 assert.equal(parse(raw,date).rows[0].light,-120)
 assert.equal(parse({errmsg:'暂无数据'},date),null)
 assert.throws(()=>parse(raw,'2026-12-17'))
 assert.throws(()=>parse({...raw,2:2},date))
 await assert.rejects(api('2026-02-30'))
})
test('six ranks use a common eligible universe; missing quote stays unknown',()=>{
 const stocks=Array.from({length:12},(_,i)=>({code:String(i),dark:i,light:i}))
 const quotes=stocks.slice(1).map(r=>({code:r.code,cap:1e6,net:r.dark}))
 const list=rank(stocks,quotes)
 assert.equal(list[0].stars,null)
 assert.equal(list[1].stars,0)
 assert.equal(list[11].stars,6)
 assert.equal(list[11].darkPct,0.0011)
})
test('flow conditions join strictly by ticker and session, never carry forward',()=>{
 const bars=[{date:'2026-12-17'},{date},{date:'2026-12-21'}]
 const days=new Map([[date,new Map([['600519',parse(raw,date).rows[0]]])]])
 join(bars,'600519.SH',days)
 assert.deepEqual(tdx('暗:DARKFLOW;',bars)[0].values,[null,300,null])
 assert.equal(scan(bars,'DARKFLOW>100 AND LIGHTFLOW<0',2),date)
 join(bars,'000001.SZ',days)
 assert.throws(()=>tdx('暗:DARKFLOW;',bars),/缺少/)
})
