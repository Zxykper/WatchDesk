const test=require('node:test'),assert=require('node:assert/strict')
require('../src/market')
require('../src/tdx')
const {catalog,localRepair,compile,suggestPane}=require('../src/editor')
const bars=market.demo(23,90)
const values=f=>tdx('X:'+f+';',bars)[0].values
test('catalog separates local, data and retrospective functionality',()=>{
 const dir=catalog(),status=k=>dir.find(x=>x.name===k)?.status
 assert.ok(dir.filter(x=>x.official).length>=570)
 assert.equal(status('NULLIF'),'已接入')
 assert.equal(status('GNBLOCK'),'缺少数据')
 assert.equal(status('WINNER'),'近似支持')
 assert.equal(status('FINANCE(46)'),'依赖数据')
 assert.equal(status('ZIG'),'重绘风险')
})
test('repair preserves comments, user strings and valid formulas',()=>{
 const src="{说明，；}线：IIF（C＞O，C，O）NODRAW\nB:MA(C,3;\nDRAWTEXT(1,C,'，；POWER(1)');"
 const fixed=localRepair(src)
 assert.equal(fixed,"{说明，；}线:IF(C>O,C,O),NODRAW;\nB:MA(C,3);\nDRAWTEXT(1,C,'，；POWER(1)');")
 assert.equal(localRepair(fixed),fixed)
 compile(fixed,bars)
})
test('regression and filters',()=>{
 assert.equal(values('BETAEX(2*C,C,10)').at(-1),2)
 assert.equal(values('BETAEX(C,1,5)').at(-1),null)
 assert.deepEqual(values('TTFILTER(1,1,0,0,0)').slice(0,4),[1,2,1,2])
 assert.deepEqual(values('XMA(C,5)').slice(-2),[null,null])
 assert.equal(values('XMA(C,5)').at(-3),values('MA(C,5)').at(-1))
 assert.ok(values('WEEKOFYEAR').every(v=>v>=1&&v<=53))
})
test('chart-only series excluded from analysis, SAR prefix stability',()=>{
 for(const f of ['ZIG(3,5)','ZIGA(3,2)','PEAKBARS(3,5,1)','TROUGHBARS(3,5,1)','XMA(C,5)','ALIGNRIGHT(C)','IFC(C,1,2)','REFXV(C,1)']){
   assert.ok(values(f).some(Number.isFinite),f)
   assert.throws(()=>tdx('X:'+f+';',bars,{analytical:true}))
 }
 for(const f of ['SAR(4,2,20)','SARTURN(4,2,20)']){
   assert.deepEqual(values(f).slice(0,120),tdx('X:'+f+';',bars.slice(0,120))[0].values)
 }
})
test('auction lots and free shares, price and histogram routing',()=>{
 const sample=bars.slice(-10).map(r=>({...r,tdxFree:1000000,tdxSecurity:{name:'600519.SH',title:'贵州茅台'}}))
 assert.equal(tdx('X:V/FINANCE(46)*10000;',sample)[0].values.at(-1),sample.at(-1).v/100/1000000*10000)
 assert.equal(suggestPane(compile('MACD:EMA(C,12)-EMA(C,26),COLORSTICK;',bars),bars),'sub')
 assert.equal(suggestPane(compile('周线:MA("CLOSE#WEEK",60);',bars),bars),'main')
})

const {diagnose,inspectCompatibility}=require('../src/editor')
test('normalized TDX directory covers the official index and labels local extensions separately',()=>{
 const all=catalog()
 assert.equal(all.filter(e=>e.official).length,601)
 assert.equal(all.length,new Set(all.map(x=>x.name)).size)
 assert.ok(all.every(x=>x.group&&x.status&&x.desc))
 assert.equal(all.find(x=>x.name==='VOLUME').official,false)
 assert.equal(all.find(x=>x.name===':=').status,'已接入')
 assert.equal(all.find(x=>x.name==='DARKFLOW').status,'依赖数据')
})
test('diagnostics keep each location, ignore text, distinguish numbered fields and preserve zeros',()=>{
 const source="{BAD(1)}\nX:FINANCE ( 20 )+FINANCE(30);\nY:finance(20);DRAWTEXT(1,C,'BAD(1)');"
 const refs=inspectCompatibility(source)
 assert.deepEqual(refs.map(r=>r.name),['FINANCE(20)','FINANCE(30)','DRAWTEXT'])
 assert.deepEqual(refs[0].locations.map(r=>[r.line,r.column]),[[2,3],[3,3]])
 assert.equal(source.slice(refs[0].start,refs[0].start+refs[0].length),'FINANCE ( 20 )')
 const report=diagnose(source,[{date:'2025-03-10',c:1,tdxReport:{revenue:0}}])
 assert.equal(report.references[0].hint,undefined)
 assert.match(report.references[1].hint,/财报/)
 assert.equal(report.error.start,source.indexOf('FINANCE(30)'))
})
test('preflight separates chart evaluation, analysis restrictions, missing inputs and unsupported calls',()=>{
 const chart=diagnose('X:BACKSET(C>O,2);',bars)
 assert.equal(chart.passed,true)
 assert.equal(chart.condition,false)
 assert.equal(diagnose('X:MA(C,5);',bars).condition,true)
 const source='X:MA(C,5);\nY:BAD(C)+FINANCE(999)+WINNER(C);'
 const result=diagnose(source,[{date:'2025-01-01',c:1}])
 assert.equal(result.passed,false)
 assert.equal(result.error.line,2)
 assert.equal(result.error.column,3)
 assert.equal(result.error.length,3)
 assert.match(result.problems.join(' '),/换手率/)
 assert.equal(result.references.find(r=>r.name==='FINANCE(999)').status,'缺少数据')
})
test('analytical restriction and oversized inputs have stable selection offsets',()=>{
 const source='H1:=C;\nX:REFX(H1,1);'
 assert.throws(()=>tdx(source,bars,{analytical:true}),e=>source.slice(e.position,e.position+e.length)==='REFX')
 assert.equal(diagnose('X'.repeat(12001),bars).error.start,12000)
})
