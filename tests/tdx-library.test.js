const test=require('node:test'),assert=require('node:assert/strict')
require('../src/market')
require('../src/tdx')
const {parseProfile}=require('../src/china')
const cases=require('./fixtures/tdx-cases.json')
const bars=market.demo(23,90).map(b=>({...b,turn:5,tdxReport:{revenue:100},tdxCash:{operatingCash:10},tdxNet:{net:100,large:0,huge:100}}))
for(const {name,source,origin} of cases)test(origin+' / '+name,()=>{
 const run=data=>{
   tdx.joinAuction(data,{name:'600519.SH',title:'贵州茅台'},[],[])
   return tdx(source,data,{screen:true})
 }
 const full=run(bars),prefix=run(bars.slice(0,-17))
 assert.ok(full.some(l=>l.values.some(Number.isFinite)))
 assert.deepEqual(full.map(l=>l.values.slice(0,-17)),prefix.map(l=>l.values))
})
const rows=[10,20,30,40].map((c,i)=>({date:'2025-01-0'+[2,3,6,7][i],o:c,c,h:c,l:c,v:c,amount:c*10,turn:25}))
test('raw week windows count completed weeks and a partial current week',()=>{
 const lines=tdx('上周高:REF(HIGH#WEEK,1);月开:"O#MONTH";量:VOL#WEEK;均:MA(H#WEEK,2);低:LLV(L#WEEK,2);额:SUM(AMO#WEEK,2);',rows)
 assert.deepEqual(lines.map(l=>l.values),[[null,null,20,20],[10,10,10,10],[10,30,30,70],[null,null,25,30],[null,null,10,10],[null,null,600,1000]])
})
test('recent and past distributions, reversed price range and empty cost interval',()=>{
 const [a,b,c,d]=tdx('近:LWINNER(2,20);远:PWINNER(1,10);成本:COSTEX(20,10);空:COSTEX(1,2);',rows)
 assert.ok(Math.abs(a.values[2]-3/7)<1e-8)
 assert.equal(b.values[2],.75)
 assert.ok(Math.abs(c.values[2]-12.5)<1e-8)
 assert.equal(d.values[2],null)
 assert.equal(a.values[0],null)
 assert.throws(()=>tdx('A:LWINNER(2,C);',rows.map(r=>({...r,turn:null}))),/换手率/)
})
test('statements follow notice dates while net flow stays on its trade date',()=>{
 const name='600519.SH',data=[{SECUCODE:name,REPORT_DATE:'2024-12-31',NOTICE_DATE:'2025-01-03',TOTAL_ASSETS:123,NETCASH_OPERATE:0}]
 const parse=k=>parseProfile(name,k,{result:{data}})
 const sample=rows.map(r=>({...r}))
 tdx.joinReferences(sample,null,[{date:'2024-12-31',notice:'2025-01-03'}],null,parse('balance'),parse('cash'),[{date:rows[2].date,net:-30}])
 const result=tdx('资产:FINANCE(10);现金:FINANCE(25);季度:FINANCE(37);流:WD_MAINNET;',sample)
 assert.deepEqual(result.map(l=>l.values),[[null,null,123,123],[null,null,0,0],[null,null,4,4],[null,null,-30,null]])
 assert.deepEqual([...tdx.referenceTables('{FINANCE(10)} A:FINANCE(25)+WD_MAINNET;')],['tdxCash','tdxNet'])
 assert.throws(()=>parseProfile('000001.SZ','cash',{result:{data}}),/匹配/)
})
test('worker transport preserves turnover and amount for long histories',()=>{
 const {packBars,unpackBars}=require('../src/research')
 const input=bars.map(({date,o,h,l,c,v},i)=>({date,o,h,l,c,v,turn:i%7,amount:v*c}))
 const buffers=[],packed=packBars(input,buffers)
 assert.equal(buffers.length,1)
 assert.deepEqual(unpackBars(packed),input)
})

test('classic studies match independent point-by-point references including warmup',()=>{
 const input=bars.slice(0,160)
 let gains,losses
 const expected=input.map(({h,l,c,v},i)=>{
   const tail=n=>input.slice(i+1-n,i+1)
   const mean=(key,n)=>tail(n).reduce((s,b)=>s+b[key],0)/n
   const mid=mean('c',20)
   const sigma=Math.sqrt(tail(20).reduce((s,b)=>s+(b.c-mid)**2,0)/19)
   const high=Math.max(...tail(10).map(b=>b.h)),low=Math.min(...tail(10).map(b=>b.l))
   if(i){
     const move=c-input[i-1].c
     const next=(last,x)=>last==null?x:(last*5+x)/6
     gains=next(gains,Math.max(0,move));losses=next(losses,Math.abs(move))
   }
   return {MID:i<19?null:mid,UPPER:i<19?null:mid+2*sigma,LOWER:i<19?null:mid-2*sigma,
     RSI6:losses?100*gains/losses:null,WR10:i<9?null:100*(high-c)/(high-low),
     BIAS12:i<11?null:100*(c/mean('c',12)-1),ROC:i<12?null:100*(c/input[i-12].c-1),
     成交量:v,MAVOL5:i<4?null:mean('v',5),MAVOL10:i<9?null:mean('v',10)}
 })
 const {diagnose}=require('../src/editor')
 let points=0
 for(const {name,source} of cases.slice(12)){
   const refs=[]
   for(const line of tdx(source,input)){
     assert.ok(Object.hasOwn(expected[0],line.label))
     expected.forEach((row,i)=>{
       const value=row[line.label]
       if(value==null)assert.equal(line.values[i],null,name+' at '+i)
       else refs.push({date:input[i].date,label:line.label,value})
       points++
     })
   }
   const report=diagnose(source,input,{expected:refs,tolerance:1e-7})
   assert.equal(report.comparison?.matched,refs.length,name+' '+JSON.stringify(report.comparison?.details.slice(0,2)))
 }
 assert.equal(points,1600)
})
test('disclosed shares do not backfill history or leak a later snapshot into a missing field',()=>{
 const name='600519.SH',input=rows.map(b=>({...b}))
 const data=[
   {SECUCODE:name,END_DATE:'2025-01-02',NOTICE_DATE:'2025-01-02',TOTAL_SHARES:1000,LISTED_A_SHARES:800,FREELIQCI_SHARES:400},
   {SECUCODE:name,END_DATE:'2025-01-06',NOTICE_DATE:'2025-01-03',TOTAL_SHARES:1200,LISTED_A_SHARES:900,FREELIQCI_SHARES:500},
   {SECUCODE:name,END_DATE:'2025-01-07',NOTICE_DATE:'2025-01-06',TOTAL_SHARES:1300,LISTED_A_SHARES:1400}
 ]
 tdx.joinAuction(input,{name},parseProfile(name,'equity',{result:{data}}))
 const source='总:FINANCE(1);流:FINANCE(7);自由:FINANCE(46);'
 assert.deepEqual([...tdx.referenceTables(source)],['tdxEquity'])
 const result=tdx(source,input,{analytical:true})
 assert.deepEqual(result.map(l=>l.values),[[null,1000,1200,1300],[null,800,900,null],[400,400,500,null]])
 assert.deepEqual(tdx('{FINANCE(7)} 量:V;',input)[0].values,input.map(b=>b.v))
 assert.deepEqual(tdx('手数:V;股数:FINANCE(7);',input)[0].values,input.map(b=>b.v/100))
 assert.equal(tdx.paneDrawings(result,input),result)
 assert.equal(tdx(source,input,{shares:{CAPITAL:99}})[1].values.at(-1),null)
 assert.throws(()=>tdx('总:FINANCE(1);',rows,{analytical:true}),/缺少/)
})
test('pane suggestions and drawing assignments share price-axis isolation',()=>{
 const {diagnose}=require('../src/editor')
 for(const source of ['快:MACD.DIF;慢:MACD.DEA;','量:V;均量:MA(V,10);',cases.find(c=>c.name==='kdj').source,'WR10:HHV(H,10)-C;'])
   assert.equal(diagnose(source,bars).pane,'sub')
 assert.equal(diagnose('DIF:C;RSI:MA(C,5);',bars).pane,'main')
 const source='均价:MA(C,5);量:V;柱:MACD.MACD,COLORSTICK;隐藏:V,NODRAW;'
 const report=diagnose(source,bars)
 assert.equal(report.pane,'main')
 assert.ok(report.warnings.some(x=>x.includes('价格轴冲突')))
 assert.deepEqual(tdx.paneDrawings(tdx(source,bars),bars).map(l=>l.label),['量','柱'])
})
test('rolling extrema keep most recent ties, recover after gaps and support all-history windows',()=>{
 const data=[2,4,4,1,null,6,6,3].map((c,i)=>({...bars[i],c}))
 for(const n of [0,1,3,8])for(const fn of ['HHV','LLV','HHVBARS','LLVBARS']){
   const values=tdx('X:'+fn+'(C,'+n+');',data)[0].values
   assert.deepEqual(values,data.map((_,i)=>{
     const window=data.slice(n?Math.max(0,i-n+1):0,i+1).map(b=>b.c)
     if(window.length<n||window.includes(null))return null
     const extreme=(fn.startsWith('HH')?Math.max:Math.min)(...window)
     return fn.endsWith('BARS')?window.length-1-window.lastIndexOf(extreme):extreme
   }))
 }
})
