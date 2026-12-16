const test=require('node:test'),assert=require('node:assert/strict')
require('./market');require('./tdx')
const {catalog,compute,validate,formula}=require('./indicators')
const data=market.demo(21,50).slice(0,180)
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,'expected '+y+' got '+x)
test('40 distinct presets and 10 per category',()=>{
 assert.equal(new Set(catalog.map(d=>d.id)).size,40)
 assert.deepEqual(Object.values(Object.groupBy(catalog,d=>d.group)).map(a=>a.length),[10,10,10,10])
})
for(const d of catalog)test(d.id+' handles gaps in warmup, constant prices and replay prefixes',()=>{
 const p=d.params.map(x=>x[1]),run=bars=>compute(d.id,p,bars)
 const lines=run(data)
 for(const line of lines){
   assert.ok(line.values.some(Number.isFinite))
   assert.equal(line.values.length,data.length)
 }
 assert.deepEqual(run(data.slice(0,93)),lines.map(l=>({...l,values:l.values.slice(0,93)})))
 for(const input of [[],data.slice(0,1),data.map(r=>({...r,c:10,l:10,h:10,v:0}))]){
   for(const line of run(input))assert.ok(line.values.every(v=>v===null||Number.isFinite(v)))
 }
 const src=formula(d.id,p)
 if(src)tdx(src,data).forEach((l,j)=>l.values.forEach((v,i)=>{
   const expected=lines[j].values[i]
   if(v==null||expected==null)assert.equal(v,expected)
   else near(v,expected)
 }))
})
test('VWAP resets on new trading day, RVOL excludes current bar',()=>{
 const bars=[10,12,15].map((c,i)=>({c,h:c,l:c,v:[10,30,100][i],date:i<2?'2026-01-02':'2026-01-05'}))
 assert.deepEqual(compute('VWAP',[],bars,5)[0].values,[10,11.5,15])
 near(compute('RVOL',[2],bars)[0].values[2],5)
 near(compute('WMA',[2],bars)[0].values[2],14)
 near(compute('ATR',[2],bars)[0].values[2],2)
 assert.throws(()=>validate('SAR',[10,5]))
 assert.throws(()=>validate('MACD',[20,10,9]))
 assert.throws(()=>validate('MA',[2.5]))
})
