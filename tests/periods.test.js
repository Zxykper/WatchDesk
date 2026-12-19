const test=require('node:test'),assert=require('node:assert/strict')
require('../src/market')
require('../src/tdx')
const {inspectCompatibility}=require('../src/editor')
const bars=market.demo(23,90)
for(const period of ['WEEK','MONTH'])test(period+' partial bars agree with independently aggregated prefixes',()=>{
 const fields=['MA.MA10','EMA.EMA12','BOLL.MID','BOLL.UPPER','BOLL.LOWER','KDJ.K','KDJ.D','KDJ.J']
 const src=fields.map((f,i)=>'X'+i+':"'+f+'#'+period+'";').join('')
 const lines=tdx(src,bars,{analytical:true})
 for(const i of [0,20,56,110,213,463,526,800,821,941,1013]){
   const agg=market.aggregate(bars.slice(0,i+1),period[0])
   const expected=tdx('X:MA(C,10);Y:EMA(C,12);M:MA(C,20);U:M+2*STD(C,20);B:M-2*STD(C,20);R:=100*(C-LLV(L,9))/(HHV(H,9)-LLV(L,9));K:SMA(R,3,1);D:SMA(K,3,1);J:3*K-2*D;',agg)
   lines.forEach((line,j)=>{
     const a=line.values[i],b=expected[j].values.at(-1)
     if(a==null||b==null)assert.equal(a,b,fields[j]+' '+i)
     else assert.ok(Math.abs(a-b)<1e-7,fields[j]+' '+i+' '+a+' '+b)
   })
 }
})
test('report distinguishes literal periods from unresolved aliases',()=>{
 const src='周:"ma.ma20#week";月:"KDJ.K#MONTH";错:"MA.MA1#WEEK";'
 const report=inspectCompatibility(src)
 assert.deepEqual(report.map(x=>x.status),['有限支持','有限支持','未支持'])
 for(const r of report)assert.equal(src.slice(r.start,r.start+r.name.length).toUpperCase(),r.name)
 assert.throws(()=>tdx(src,bars),/暂不支持引用/)
})
