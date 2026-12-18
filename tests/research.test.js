const test=require('node:test'),assert=require('node:assert/strict')
require('../src/tdx')
const {scan,condition,entrySeries,simulate,benchmark,presets}=require('../src/research')
const bars=[10,15,12,25,18].map((c,i)=>({o:[9,10,14,20,21][i],c,l:c-1,h:c+1,date:'D'+i}))
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10)
test('screen returns latest nonzero date and enforces a single expression',()=>{
 assert.equal(scan(bars,'X:=C;选股:X>19;',2),'D3')
 assert.equal(scan(bars,'C>19',1),'')
 assert.throws(()=>scan(bars,'MA(C,20)',5),/无有效值/)
 assert.throws(()=>condition('A:C;B:O;',bars),/只输出/)
 for(const pair of Object.values(presets))for(const src of pair)assert.equal(condition(src,bars).length,5)
})
test('entries and exits use next open with fees charged on both sides',()=>{
 const t=simulate(bars,'C=10','C=12',0,100)
 const gain=2*.99/1.01-1
 near(t.gain,gain);near(t.curve[1].value,1.5/1.01-1)
 near(t.drawdown,.2)
 assert.equal(t.trades[0].date,'D1');assert.equal(t.trades[0].end,'D3')
 assert.equal(t.win,1)
})
test('last close never fills, conflicts stay flat and open trades are marked to market',()=>{
 assert.equal(simulate(bars,'C=18','0',0,0).position,null)
 assert.equal(simulate(bars,'1','1',0,0).trades.length,0)
 const open=simulate(bars,'C=25','0',2,0)
 near(open.gain,18/21-1);assert.equal(open.win,null)
 assert.throws(()=>simulate(bars,'1','0',0,-1))
})
test('warm up uses earlier data but starts flat and records losses',()=>{
 const t=simulate(bars,'MA(C,3)>0','C=25',3,0)
 assert.equal(t.trades[0].date,'D3')
 const loss=simulate(bars,'C=10','C=15',0,0)
 assert.equal(loss.trades.length,1)
 assert.equal(simulate(bars,'C=10','0',3,0).gain,0)
 assert.equal(simulate(bars,'C=12','C=25',0,1000).win,0)
})
test('benchmark uses the same trading dates and preserves missing days',()=>{
 const values=benchmark(bars,[bars[0],bars[4]])
 assert.deepEqual(values,[0,null,null,null,.8])
 assert.throws(()=>benchmark(bars,bars.slice(1)),/首日/)
})

const {parsePlan,suggestion}=require('../src/plans')
function examplePlan(...refs){
 const n=Buffer.alloc(4)
 n.writeUInt32LE(refs.length)
 return Buffer.concat([n,...refs.flatMap(ref=>{
   const header=Buffer.alloc(27)
   header.writeUInt32LE(1);header.writeUInt32LE(12,4)
   header.writeUInt32LE(0x1ffff,8);header.writeUInt32LE(0xffffffff,22)
   header[26]=ref.length
   return [header,Buffer.from(ref)]
 }),Buffer.alloc(1)])
}
test('variable-length references keep label, parameter list and ID separate',()=>{
 const p=parsePlan('example.CZS',examplePlan('01-01-01 C128 10 (5)','01-01-01 DTPL1 (2,3)'))
 assert.deepEqual(p.parts[0].args,['5'])
 assert.equal(p.parts[0].id,12)
 assert.equal(suggestion(p.parts[0]),'COUNT(C>=REF(C,1)*1.099,5)>0')
 assert.equal(suggestion(p.parts[1]),'CROSS(MA(C,2),MA(C,3))')
 assert.equal(suggestion({name:'UNKNOWN',args:['10']}),'')
 assert.throws(()=>scan(bars,p,1),/补全/)
})
test('GB encoded COS preserves names without guessing rules',()=>{
 const b=Buffer.alloc(180)
 b.writeUInt32LE(512);b.writeUInt32LE(2,4)
 b.write('b2e2cad4',8,'hex');b.writeUInt32LE(4,90)
 b.write('EXAMPLE',94);b.writeUInt32LE(4,176)
 const plan=parsePlan('example.cos',b)
 assert.deepEqual(plan.parts.map(p=>p.name),['测试','EXAMPLE'])
 assert.throws(()=>parsePlan('bad.cos',b.subarray(0,179)))
})
test('invalid plan counts, format and partial records are rejected',()=>{
 const buf=examplePlan('TEST (7)')
 for(const bad of [buf.subarray(1),buf.subarray(0,-1),Buffer.alloc(32),Buffer.alloc(66000)])assert.throws(()=>parsePlan('bad.czs',bad))
 assert.throws(()=>parsePlan('bad.cos',buf))
 assert.throws(()=>parsePlan('bad.txt',buf))
})
test('conditions are evaluated independently and joined per bar',()=>{
 const p={join:'AND',parts:[{source:'X:=C>14;A:X;'},{source:'X:=C<16;A:X;'}]}
 assert.equal(scan(bars,p,5),'D1')
 assert.equal(scan(bars,p,1),'')
 p.join='OR'
 assert.equal(scan(bars,p,1),'D4')
})

require('../src/market')
const {volumeSignal,screenPresets}=require('../src/research')
const high={period:'M',window:2,level:'h',hold:1,confirmed:false}
const sample=[
 ['01-01',9,10,9,7],['01-02',9,12,10,6],['02-01',11,11,10,12],
 ['03-01',11,15,13,100],['04-01',13,16,14,200]
].map(([date,o,h,c,v])=>({date:'2025-'+date,o,h,c,l:8,v}))
test('monthly volume is summed, evaluation bars never enter reference window',()=>{
 const r=volumeSignal(sample,{...high,hold:2})
 assert.equal(r.hit,true)
 assert.equal(r.ref.date,'2025-01-02')
 assert.equal(r.price,12)
 assert.equal(r.ref.v,13)
 assert.equal(volumeSignal(sample,high).hit,false)
 assert.equal(volumeSignal(sample,{...high,hold:0,confirmed:true}).hit,true)
 assert.equal(volumeSignal(sample,{...high,level:'body'}).price,13)
 assert.equal(volumeSignal(sample,{...high,level:'c',confirmed:true}).price,10)
})
test('latest equal volume wins, price equality fails, unavailable history is explicit',()=>{
 const data=sample.map(b=>({...b,v:1}))
 const cfg={...high,period:'D'}
 assert.equal(volumeSignal(data,cfg).ref.date,data[3].date)
 assert.equal(volumeSignal(data.slice(0,3),{...cfg,level:'c'}).hit,false)
 assert.throws(()=>volumeSignal(data.slice(0,3),high),/历史不足/)
 assert.throws(()=>volumeSignal(data.map(b=>({...b,v:0})),cfg),/成交量/)
 assert.throws(()=>volumeSignal(data,{...cfg,hold:4}),/无效/)
})
test('daily screening presets compile and breakout ignores current high and volume',()=>{
 const data=Array.from({length:65},(_,i)=>({o:10,h:11,l:9,c:10,v:100,date:String(i)}))
 data.push({o:10,h:13,l:10,c:12,v:151,date:'65'})
 for(const [,,rule] of Object.values(screenPresets))assert.equal(condition(rule,data).length,data.length)
 assert.equal(scan(data,screenPresets.volumeBreak[2],1),'65')
})

test('universe restricts boards, ST labels and excludes stale intraday refresh after close',()=>{
 const {cnUniverse,reusable}=require('../src/research')
 const rows=['600001.SH','000001.SZ','688001.SH','300001.SZ','920001.BJ'].map((name,i)=>({name,title:i?'正常':'*ST 示例'}))
 assert.equal(cnUniverse(rows,'all',true).length,4)
 for(const [i,key] of ['sh','sz','star','growth','bj'].entries())assert.deepEqual(cnUniverse(rows,key,false),[rows[i]])
 const fetched=Date.parse('2026-01-05T14:58:00+08:00')
 assert.ok(reusable({fetched},fetched+60000))
 assert.ok(!reusable({fetched},fetched+180000))
 assert.ok(!reusable({fetched},fetched+86400000))
})

const kit=require('../src/strategy')
const combo=(rules,join='AND')=>({join:'AND',groups:[{join,rules}]})
test('strategy library templates are unique, validated and executable',()=>{
 const series=market.demo(53,80)
 assert.ok(kit.templates.length>=20)
 assert.equal(new Set(kit.templates.map(t=>t.name)).size,kit.templates.length)
 for(const t of kit.templates){
   kit.validate(t)
   assert.equal(typeof scan(series,t,1),'string')
   assert.ok(kit.describe(t).length>8)
 }
})
test('mixed timeframes aggregate separately and can exclude each final bar',()=>{
 const plan=combo([kit.rule('peak','M',2),kit.rule('price','D',15)])
 assert.equal(scan(sample,plan,1),'')
 plan.confirmed=true
 assert.equal(scan(sample,plan,1),sample.at(-1).date)
 plan.groups.push({join:'AND',rules:[kit.rule('price','W',1)]})
 assert.equal(scan(sample,plan,1),'')
 plan.join='OR'
 assert.equal(scan(sample,plan,1),sample.at(-1).date)
})
test('negate the whole recent window; do not match exclusions with missing history',()=>{
 const exclusion={...kit.rule('price','D',20,undefined,2),exclude:true}
 const data=[{c:10,date:'A'},{c:21,date:'B'},{c:22,date:'C'}]
 assert.equal(scan(data.slice(0,2),combo([exclusion]),1),'')
 assert.equal(scan(data,combo([exclusion]),1),'C')
 const absent={...kit.rule('dead'),exclude:true}
 assert.throws(()=>scan(data,combo([absent]),1),/历史不足/)
 assert.equal(scan(data,combo([absent,exclusion],'OR'),1),'C')
})
test('custom formulas use period bars and reject invalid parameters',()=>{
 const custom={...kit.rule('custom','M'),source:'V>150'}
 assert.equal(scan(sample,combo([custom]),1),sample.at(-1).date)
 assert.throws(()=>kit.validate(combo([kit.rule('cross','W',60,30)])),/慢线/)
 assert.throws(()=>kit.validate(combo([kit.rule('above','M',0)])),/参数/)
 assert.throws(()=>kit.validate(combo([kit.rule('custom')])),/单输出/)
 assert.throws(()=>kit.validate(combo([])),/条件/)
})

test('close exits fill at the next open, even on gaps',()=>{
 const profit=simulate(bars,'C=10','0',0,0,{take:50}).trades[0]
 assert.deepEqual([profit.reason,profit.sale,profit.days],['止盈',14,1])
 const loss=simulate(bars,'C=15','0',0,0,{stop:10}).trades[0]
 assert.deepEqual([loss.reason,loss.sale,loss.end],['止损',20,'D3'])
 const timed=simulate(bars,'C=10','0',0,0,{hold:2}).trades[0]
 assert.deepEqual([timed.reason,timed.days,timed.end],['持仓到期',2,'D3'])
 assert.equal(simulate(bars,'C=25','0',0,0,{hold:1}).position.date,'D4')
})
test('fees and adverse slippage apply on each fill',()=>{
 const t=simulate(bars,[1,0,0,0,0],'C=15',0,50,{slip:100,hold:1})
 near(t.gain,14*.99*.995/(10*1.01*1.005)-1)
 assert.equal(t.trades[0].reason,'卖出信号')
 for(const options of [{stop:101},{take:-1},{hold:.5},{slip:NaN}])assert.throws(()=>simulate(bars,'1','0',0,0,options))
})
test('monthly entries cannot see later closes of the same month',async()=>{
 const rows=bars.map((r,i)=>({...r,date:'2026-03-0'+(i+2)}))
 const plan={join:'AND',groups:[{join:'AND',rules:[{key:'custom',source:'C>13',period:'M',within:1}]}]}
 assert.deepEqual(await entrySeries(plan,rows,0),[0,1,0,1,1])
 await assert.rejects(entrySeries(plan,rows,0,()=>false),/取消/)
})
test('volume entries warm up on earlier bars before the selected window',async()=>{
 const hv={period:'D',window:2,level:'h',hold:1,confirmed:false}
 const rows=bars.map((r,i)=>({...r,v:i+1}))
 assert.deepEqual(await entrySeries({hv},rows,2),[null,null,null,1,0])
})

test('scan compiles marker dependencies separately and blocks repainting branches',()=>{
 const lines=tdx("A:=CONST(C);F:=MA(C,2);DRAWICON(CROSS(C,F),L,23);DRAWICON(C>A,L,9);DRAWTEXT(C>1,A,'提示');",bars,{collectSignals:true})
 assert.equal(scan(bars,lines[0].scanSource,5),'D3')
 assert.throws(()=>condition(lines[1].scanSource,bars),/CONST/)
 assert.throws(()=>condition(lines[2].scanSource,bars),/CONST/)
})
test('batch scan counts each signal independently and uses only the available prefix',async()=>{
 const {multiResult}=require('../src/research')
 const src={period:'D',window:3,times:2,join:'any',batch:[{name:'强',code:'C>15'},{name:'弱',code:'C<11'}]}
 assert.deepEqual(multiResult(bars,src),{date:'D4',detail:'强 × 2'})
 assert.deepEqual(await entrySeries(src,bars,0),[0,0,0,0,1])
 assert.equal(scan(bars,{...src,join:'all'},1),'')
})
test('exits require a successful observation and CSV safely quotes user supplied names',()=>{
 const {compareHits,scanCSV}=require('../src/research')
 const row=name=>({name})
 const previous={hits:['A','B','C'].map(row),evaluated:['A','B','C','D']}
 const result=compareHits(['A','D','E'].map(row),previous,['A','C','D','E'])
 assert.deepEqual(result.hits.map(x=>x.change),['持续','新增','未对比'])
 assert.deepEqual(result.exits,[row('C')])
 assert.ok(scanCSV([{name:'=SUM(1)',title:'x,"y'}]).includes("'=SUM(1)"))
 assert.ok(scanCSV([{title:'x,"y'}]).includes('x,""y'))
})

test('ranking uses configurable weights and never reads future data for scoring',()=>{
 const {strength,forwardMove,byScore}=require('../src/research')
 const data=Array.from({length:41},(_,i)=>({date:String(i),c:80+i,v:1}))
 assert.equal(strength(data.slice(0,20)),null)
 assert.equal(strength(data.slice(0,21)),75)
 assert.equal(strength(data.slice(0,21),[0,0,0,1]),0)
 assert.deepEqual(forwardMove({last:'20',close:100},data).map(x=>Math.round(x*100)),[1,5,20])
 assert.equal(forwardMove({last:'40',close:120},data)[0],null)
 assert.ok(byScore({score:25},{score:null})<0)
 assert.ok(require('../src/strategy').templates.length>=33)
})

test('incremental weekly and monthly bars match prefix-only signals across boundaries',async()=>{
 const rows=market.demo(32,60).slice(0,210)
 const plans=[false,true].map(confirmed=>({
   ...combo([kit.rule('above','W',3),kit.rule('above','M',2),kit.rule('above','D',5)],'OR'),confirmed
 }))
 const batch={period:'W',window:2,times:1,join:'all',batch:plans.map((plan,i)=>({name:'test'+i,plan}))}
 batch.batch.push({name:'weekly',code:'C>O'})
 const sources=[...plans,batch]
 for(const period of ['D','W','M'])for(const confirmed of [false,true]){
   sources.push({hv:{period,window:3,level:'h',hold:1,confirmed}})
 }
 for(const src of sources){
   const expected=rows.map((_,i)=>{
     const prefix=rows.slice(0,i+1)
     try{return src.hv?+volumeSignal(prefix,src.hv).hit:+!!scan(prefix,src,1)}
     catch(e){if(e.message.endsWith('历史不足或条件无有效值')||e.message==='历史不足')return null;throw e}
   })
   assert.deepEqual(await entrySeries(src,rows,0),expected)
   assert.deepEqual((await entrySeries(src,rows,35)).slice(-35),expected.slice(-35))
 }
})

test('parameter search caps combinations and holds out the latest bars',()=>{
 const {validationSplit,parameterGrid}=require('../src/research')
 assert.equal(parameterGrid(['0，5,5','10,20','0 5']).length,8)
 assert.throws(()=>parameterGrid(['0,1,2,3','0,1,2,3','0,1,2']))
 assert.throws(()=>parameterGrid(['0','0','1.5']))
 assert.throws(()=>validationSplit([1,2],0))
 const split=validationSplit(Array.from({length:100},(_,i)=>i),60)
 assert.deepEqual([split.train,split.test,split.first.at(-1),split.first.at(-split.train)],[42,18,81,40])
})
