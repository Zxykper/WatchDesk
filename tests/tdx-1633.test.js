const test=require('node:test'),assert=require('node:assert/strict')
require('../src/market')
require('../src/tdx')
const {inspectCompatibility}=require('../src/editor')
const name='600519.SH',day='2026-01-20'
const series=price=>Array.from({length:20},(_,i)=>({date:'2026-01-'+String(i+1).padStart(2,'0'),o:price,h:price+1,l:price-1,c:price,v:1200,amount:13000}))
const bars=series(10)
const tick={name,day,time:Date.parse(day+'T12:45:00+08:00'),prev:10,price:11,open:9,high:12,low:8,shares:1200,amountWan:1.2,ratio:2,inner:11,outer:12,book:{bids:[{price:10.9,lots:88}],asks:[{price:11.1,lots:99}]}}
const members=[{name,data:bars},{name:'000001.SZ',data:series(20)}]
const run=(src,opts={})=>tdx(src,bars,{instrument:{name,tick,members:()=>members},...opts})
const last=src=>run('X:'+src+';')[0].values.at(-1)
test('quote units, lunch break and last-bar isolation',()=>{
 for(const [n,v] of Object.entries({3:10,4:9,5:12,6:8,7:11,10:12000,11:10,12:1,13:.4,14:.1,17:2,20:10.9,21:11.1,22:11,23:12,58:88,59:99})){
   const a=run('X:DYNAINFO('+n+');')[0].values
   assert.equal(a.at(-1),v)
   assert.ok(a.slice(0,-1).every(x=>x==null))
 }
 assert.equal(last('FROMOPEN'),120)
 for(const opts of [{screen:true},{analytical:true},{collectSignals:true},{instrument:{name,tick,replay:true}},...['day','name','stale'].map(k=>({instrument:{name,tick:{...tick,[k]:'invalid'}}}))])assert.throws(()=>run('X:DYNAINFO(7);',opts))
})
test('financial ratios use disclosed reports, raw close and eligible share counts',()=>{
 const data=series(5),stock={name,data:bars}
 tdx.joinAuction(data,stock,[{date:'2026-01-01',notice:'2026-01-19',listed:100,total:200}])
 tdx.joinReferences(data,null,null,null,[{date:'2025-12-31',notice:'2026-01-19',assets:200,equity:50}])
 const lines=tdx('EX:FINANCE(2);EQ:FINANCE(36);MV:FINANCE(40);',data)
 assert.deepEqual(lines.map(l=>l.values.at(-1)),[1,25,1000])
 assert.deepEqual(lines.slice(1).map(l=>l.values.at(-2)),[null,null])
 assert.deepEqual([...tdx.referenceTables('A:FINANCE(40);B:FINANCE(36);')],['tdxEquity','tdxBalance'])
})
test('same-day local block totals, ranks, ties and invalid history',()=>{
 assert.equal(last("BLOCKSETNUM('自选股')"),2)
 assert.equal(last("INBLOCK('MY.组合')"),1)
 assert.equal(last("HORCALC('自选股',103,0,2)"),30)
 assert.equal(last("HORCALC('自选股',104,2,2)"),12)
 assert.equal(last("HORCALC('自选股',103,1,2)"),2)
 assert.equal(last("INSUM('自选股','MA',1,1)"),15)
 assert.equal(last("INSORT('自选股','MA',1,1)"),1)
 assert.equal(last("INSORT('自选股','MACD',1,0)"),1)
 assert.equal(last("INSUM('自选股','KDJ',3,0)"),100)
 assert.throws(()=>run("X:HORCALC('自选股',103,2,0);"),/等权/)
 assert.throws(()=>run("X:HORCALC('自选股',103,0,2);",{instrument:{name,members:()=>[{name,data:bars.slice(1,-1)}]}}),/同日/)
 assert.throws(()=>run("X:INSUM('自选股','MA',1,0);",{analytical:true}))
})
test('PLOYLINE interpolates only between matches, NOTEXT keeps the plotted series',()=>{
 const code='NOTEXT1:PLOYLINE(C=1 OR C=5,C),COLORYELLOW;'
 const rows=[2,1,2,5,3].map(c=>({c}))
 const [l]=tdx(code,rows)
 assert.deepEqual(l.values,[null,1,3,5,null])
 assert.equal(l.noText,true)
 assert.throws(()=>tdx(code,rows,{analytical:true}))
 assert.equal(inspectCompatibility('A:DYNAINFO(7);')[0].status,'仅图表')
})

test('drawing modifiers, exchange aliases and daily turnover keep their own units',()=>{
 const data=series(10).map(b=>({...b,turn:5}))
 const [l,a,b,c]=tdx("DRAWTEXT(C>0,C,'A'),DRAWABOVE,NOFRAME;EX:INBLOCK('上证Ａ股');ALLX:INBLOCK('沪深A股');RATE:DYNAINFO(37);",data,{instrument:{name}})
 assert.ok(l.above&&l.noFrame)
 assert.deepEqual([a,b,c].map(x=>x.values.at(-1)),[1,1,.05])
})
