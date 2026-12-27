const test=require('node:test'),assert=require('node:assert/strict')
require('../src/tdx')
const {parseProfile}=require('../src/china')
const {readCases,diagnose}=require('../src/editor')
const bars=[[11,9],[12,10],[13,11],[14,12],[14,10],[12,8],[13,9],[15,7]].map(([h,l],i)=>({
 date:'2025-01-0'+(i+1),h,l,c:(l+h)/2,o:(l+h)/2,v:100
}))
function verify(source,rows,expected){
 const points=Object.entries(expected).flatMap(([label,values])=>values.map((value,i)=>({label,date:rows[i].date,value})).filter(p=>p.value!=null))
 const [item]=readCases(Buffer.from(JSON.stringify([{source,name:'reference',expected:points,tolerance:1e-9}])))
 const report=diagnose(source,rows,item)
 assert.ok(report.passed,report.error?.message)
 assert.deepEqual(report.comparison.details,[])
 assert.equal(report.comparison.matched,points.length)
}
test('SAR and SARTURN compare against hand-calculated stops, acceleration limit and outside reversal',()=>{
 const source='P:SAR(2,10,20);T:SARTURN(2,10,20);'
 verify(source,bars,{P:[null,9,9,9.8,14,14,14,7],T:[null,0,0,0,-1,0,0,1]})
 const mirrored=bars.map(r=>({...r,h:30-r.l,l:30-r.h,c:30-r.c,o:30-r.o}))
 verify(source,mirrored,{P:[null,21,21,20.2,16,16,16,23],T:[null,0,0,0,1,0,0,-1]})
})
test('SAR fractional percentages, restarts and invalid parameters',()=>{
 const source='P:SAR(2,2.5,20);T:SARTURN(2,2.5,20);'
 verify(source,bars.slice(0,4),{P:[null,9,9,9.2],T:[null,0,0,0]})
 for(const bad of [{l:null},{placeholder:true}]){
   const result=tdx(source,bars.map((r,i)=>i===3?{...r,...bad}:r))
   for(const line of result)assert.deepEqual(line.values.slice(3,5),[null,null])
   assert.equal(result[1].values[5],0)
 }
 for(const args of ['1,2,20','2,0,20','2,21,20','2,C,20'])assert.throws(()=>tdx('P:SAR('+args+');',bars))
})
test('INBLOCK listing classification works on both chart and analytical series',()=>{
 const source="M:INBLOCK('主板');G:INBLOCK('创业板');K:INBLOCK('科创板');B:INBLOCK('北交所');"
 for(const [name,k] of [['600519.SH',0],['000001.SZ',0],['301001.SZ',1],['688001.SH',2],['920001.BJ',3]]){
   const rows=bars.map(r=>({...r,tdxSecurity:{name}}))
   const expected=[0,0,0,0];expected[k]=1
   verify(source,rows,Object.fromEntries(['M','G','K','B'].map((label,i)=>[label,[expected[i]]])))
   assert.deepEqual(tdx(source,rows,{analytical:true}).map(l=>l.values.at(-1)),expected)
 }
 assert.equal(tdx.referenceTables(source).size,0)
})
test('reported industry and BK code preserve unknown dates and reject historical screening',()=>{
 const rows=bars.map(r=>({...r,tdxSecurity:{name:'000001.SZ'}}))
 const source="I:INBLOCK('行业:银行');B:INBLOCK('BK0475');"
 assert.deepEqual([...tdx.referenceTables(source)],['tdxReport'])
 tdx.joinReferences(rows,null,[{date:'2024-12-31',notice:'2025-01-01',industry:'银行',board:'BK0475'}])
 verify(source,rows,{I:[null,1],B:[null,1]})
 assert.equal(tdx(source,rows)[0].values[0],null)
 assert.throws(()=>tdx(source,rows,{analytical:true}),/行业/)
 assert.throws(()=>tdx("S:INBLOCK('ST板块');",rows,{analytical:true}),/ST/)
})
test('all nine additional FINANCE values match statement inputs after disclosure',()=>{
 const name='600519.SH',raw={SECUCODE:name,REPORT_DATE:'2024-12-31',NOTICE_DATE:'2025-01-02',
 TOTAL_ASSETS:400,TOTAL_LIABILITIES:100,TOTAL_CURRENT_ASSETS:120,INTANGIBLE_ASSET:0,TOTAL_CURRENT_LIAB:80,
 MINORITY_EQUITY:5,CAPITAL_RESERVE:35,UNASSIGN_RPOFIT:-20,SHARE_CAPITAL:10,TOTAL_PARENT_EQUITY:295,TOTAL_EQUITY:300}
 const parse=record=>parseProfile(name,'balance',{result:{data:[record]}})
 const rows=bars.map(r=>({...r}))
 tdx.joinReferences(rows,null,null,null,parse(raw))
 const fields={9:25,11:120,13:0,15:80,16:5,17:35,18:3.5,19:295,31:-20,32:-2}
 const source=Object.keys(fields).map(id=>'F'+id+':FINANCE('+id+');').join('')
 verify(source,rows,Object.fromEntries(Object.entries(fields).map(([id,v])=>['F'+id,[null,null,v]])))
 for(const line of tdx(source,rows))assert.deepEqual(line.values.slice(0,2),[null,null])
 assert.equal(parse({...raw,SHARE_CAPITAL:0})[0].reservePerShare,null)
 assert.equal(parse({...raw,TOTAL_ASSETS:null})[0].debtRatio,null)
})
test('balance summary fallback deduplicates requests and never fabricates missing details',async t=>{
 const {api}=require('../src/china'),name='000001.SZ',requests=[]
 t.mock.method(globalThis,'fetch',async url=>{
   const report=new URL(url).searchParams.get('reportName')
   requests.push(report)
   if(report==='RPT_F10_FINANCE_GBALANCE')return new Response('',{status:502})
   return Response.json({result:{data:[{SECUCODE:name,REPORT_DATE:'2024-12-31',NOTICE_DATE:'2025-01-02',TOTAL_ASSETS:50,TOTAL_LIABILITIES:20}]}})
 })
 const [a,b]=await Promise.all([api('balance',name,true),api('balance',name,true)])
 assert.deepEqual(requests,['RPT_F10_FINANCE_GBALANCE','RPT_DMSK_FN_BALANCE'])
 assert.deepEqual(a,b)
 assert.equal(a.rows[0].debtRatio,40)
 assert.equal(a.rows[0].currentAssets,undefined)
})
test('window reuse isolates input, length and later edits, preserving dynamic periods',()=>{
 const sample=bars.map(b=>({...b}))
 const source='A:MA(C,2);B:MA(H,2);D:MA(C,3);E:MA(C,2);F:MA(C,IF(C>11,2,3));'
 const run=()=>tdx(source,sample).map(l=>l.values.at(-1))
 assert.deepEqual(run(),[11,14,32/3,11,32/3])
 sample.at(-1).c=13
 assert.deepEqual(run(),[12,14,34/3,12,12])
})
