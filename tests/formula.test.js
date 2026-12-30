const test=require('node:test'),assert=require('node:assert/strict')
require('../src/market')
require('../src/tdx')
const rows=[1,2,2,4,2,1,5].map(c=>({c,h:c+1,l:c-1,v:100,o:c}))
const run=expr=>tdx('X:'+expr+';',rows)[0].values
test('cross from equality, IF, comparison precedence and boolean operations',()=>{
 assert.deepEqual(run('CROSS(C,2)'),[0,0,0,1,0,0,1])
 assert.deepEqual(run('IF(C>1 AND C<=2 OR C=5,C,0)'),[0,2,2,0,2,0,5])
 assert.deepEqual(run('NOT(C<>2)'),[0,1,1,0,1,0,0])
})
test('window extrema, rolling totals and expanding windows',()=>{
 assert.deepEqual(run('HHV(C,3)'),[null,null,2,4,4,4,5])
 assert.deepEqual(run('LLV(C,3)'),[null,null,1,2,2,1,1])
 assert.deepEqual(run('COUNT(C>=2,2)'),[null,1,2,2,2,1,1])
 assert.deepEqual(run('SUM(C,0)'),[1,3,5,9,11,12,17])
 assert.deepEqual(run('BARSLAST(C>2)'),[null,null,null,0,1,2,0])
})
test('SMA recursive smoothing and warmup',()=>{
 assert.deepEqual(run('SMA(C,2,1)'),[1,1.5,1.75,2.875,2.4375,1.71875,3.359375])
 assert.deepEqual(run('IF(C>2,C,DRAWNULL)'),[null,null,null,4,null,null,5])
 assert.deepEqual(run('ABS(MIN(C,3)-MAX(C,3))'),[2,1,1,1,1,2,2])
})
test('labels, arrows, histogram, BGR colors and sticks',()=>{
 const [a,b,c,d]=tdx("DRAWTEXT(CROSS(C,2),H,'Hi'),COLORRED;DRAWICON(C>3,L,1);X:C-2,COLORSTICK;STICKLINE(C=2,H,L,4,0),COLOR0000FF;",rows)
 assert.equal(a.text,'Hi')
 assert.deepEqual(a.values,[null,null,null,5,null,null,6])
 assert.equal(b.text,'▲')
 assert.equal(c.kind,'hist')
 assert.equal(d.color,'#FF0000')
 assert.equal(d.base[1],1)
 assert.equal(d.values[1],3)
})
test('invalid lines do not run JS and report a line number',()=>{
 assert.throws(()=>tdx('A:=1;\nX:BAD(C,2);',rows),/第 2 行/)
 for(const expr of ['C.constructor','SMA(C,2,3)','REF(C,-1)','MA(C,C/2)','MA(C,0)','IF(C,2)'])assert.throws(()=>run(expr))
})
test('MACD and KDJ presets match independent values across 100 bars',()=>{
 const data=market.demo(37,70).slice(-250)
 const presets=require('node:fs').readFileSync('src/app.js','utf8')
 const example=k=>presets.split(k+':[')[1].split('\x60')[1]
 const [dif,dea,macd]=tdx(example('macd'),data)
 const [k,d,j]=tdx(example('kdj'),data)
 const [fast,slow,up,down]=tdx(example('cross'),data)
 const eq=(x,y)=>assert.ok(Math.abs(x-y)<1e-8)
 let x=data[0].c,y=x,z=0,K,D,last
 for(let i=0;i<data.length;i++){
   const c=data[i].c
   x=(11*x+2*c)/13;y=(25*y+2*c)/27;z=(8*z+2*(x-y))/10
   if(i<8)continue
   const recent=data.slice(i-8,i+1),lo=Math.min(...recent.map(t=>t.l)),hi=Math.max(...recent.map(t=>t.h))
   const r=(c-lo)*100/(hi-lo)
   K=K==null?r:(2*K+r)/3;D=D==null?K:(2*D+K)/3
   if(i<19)continue
   const avg=n=>data.slice(i-n+1,i+1).reduce((a,t)=>a+t.c,0)/n
   const delta=avg(5)-avg(20)
   if(i>=150){
     eq(dif.values[i],x-y);eq(dea.values[i],z);eq(macd.values[i],2*(x-y-z))
     eq(k.values[i],K);eq(d.values[i],D);eq(j.values[i],3*K-2*D)
     eq(fast.values[i],avg(5));eq(slow.values[i],avg(20))
     assert.equal(up.values[i]!=null,last<=0&&delta>0)
     assert.equal(down.values[i]!=null,last>=0&&delta<0)
   }
   last=delta
 }
})

const editor=require('../src/editor')
test('editor preserves Chinese source, comment blocks, literals and formatting',()=>{
 const source="{第一行\nMA(C,5)}\n快线:EMA(C,10),COLORRED;\nDRAWTEXT(C>O,L,'<金叉>');"
 const tokens=editor.lex(source)
 assert.equal(tokens.map(t=>t.word).join(''),source)
 for(const [word,kind] of [['EMA','fn'],['C','field'],['10','number'],['COLORRED','style'],["'<金叉>'",'string']]){
   assert.equal(tokens.find(t=>t.word===word).type,kind)
 }
 assert.equal(tokens[0].type,'comment')
})
test('completion handles Chinese variables and suppresses comments and strings',()=>{
 const options=s=>editor.completions(s,s.length,false)
 assert.deepEqual(options('快线:em'),[{key:'EMA',start:3}])
 assert.deepEqual(options('快线:MA(C,5);{EM'),[])
 assert.deepEqual(options("DRAWTEXT(C,L,'EM"),[])
 assert.ok(editor.completions('',0,true).length>=18)
})
test('preview uses full history without changing input bars, reports correct line',()=>{
 const before=structuredClone(rows)
 assert.deepEqual(editor.compile('快线:MA(C,3);',rows)[0].values,run('MA(C,3)'))
 assert.throws(()=>editor.compile('快线:C;\n慢线:BAD(C,2);',rows),/第 2 行/)
 assert.throws(()=>editor.compile('X:MA(C,99);',rows),/没有有效值/)
 assert.deepEqual(rows,before)
})

test('hidden drawing assignment retains only the trigger, visible overlay uses fractional width',()=>{
 const source="DIFF:=EMA(CLOSE,12)-EMA(CLOSE,26);\\\nDEA:=EMA(DIFF,9),COLORWHITE;\\\nMACD:=(DIFF-DEA)\\*2;\\\nA:=STICKLINE(MACD>=0 AND MACD>=REF(MACD,1) AND REF(MACD,1)<0 \\\nAND MACD>=0.01,90,MACD,1,1) ,COLORRED;\\\nSTICKLINE(A,C,O,1.8,0),COLORFF66E0;\\\nDRAWTEXT(A=1,C\\*0.93,'↑飞'),COLORYELLOW;"
 const data=[10,9,8,12,13].map(c=>({c,o:c-.2}))
 const notes={bindings:[],escapes:[]}
 const lines=editor.compile(source,data,notes)
 assert.equal(lines.length,2)
 assert.deepEqual(notes.bindings,['A'])
 assert.equal(notes.escapes.length,8)
 assert.equal(lines[0].size,1.8)
 assert.equal(lines[0].color,'#E066FF')
 assert.deepEqual(lines[0].values,[null,null,null,12,null])
 assert.deepEqual(lines[0].base,[null,null,null,11.8,null])
 assert.equal(lines[1].text,'↑飞')
 assert.deepEqual(lines[1].values,[null,null,null,11.16,null])
 assert.deepEqual(lines,tdx(source.replaceAll('\\',''),data))
})
test('only supported paste escapes are skipped and quoted content is untouched',()=>{
 const notes={escapes:[]}
 const output=tdx("{a\\*b}\r\nDRAWTEXT(C>0,C\\*2,'a\\*b');",rows,notes)
 assert.equal(output[0].text,'a\\*b')
 assert.equal(output[0].values[0],2)
 assert.equal(notes.escapes.length,1)
 assert.throws(()=>tdx('X:C\\Y;',rows),/反斜杠/)
})
test('drawing references serve as conditions, not price values',()=>{
 const {scan}=require('../src/research')
 for(const draw of ["DRAWTEXT(C>2,L,'a')","DRAWICON(C>2,L,1)","STICKLINE(C>2,H,L,1.8,0)"]){
   const src='A:='+draw+',COLORRED;选股:A;'
   assert.deepEqual(tdx(src,rows)[0].values,[0,0,0,1,0,0,1])
   assert.equal(scan(rows.map((b,i)=>({...b,date:String(i)})),src,1),'6')
 }
 assert.throws(()=>tdx('A:=C,COLORFAKE;选股:A;',rows),/暂不支持样式/)
})
test('only the width accepts fractions, diagnostics identify offending source',()=>{
 for(const bad of ['-2','-0.5','10.1','C'])assert.throws(()=>tdx('STICKLINE(1,H,L,'+bad+',0);',rows),/宽度/)
 assert.throws(()=>tdx('STICKLINE(1,H,L,1.8,0.5);',rows),/空心/)
 assert.throws(()=>tdx('X:MA(C,1.8);',rows),/固定整数/)
 const src='A:=C;\nX:BAD(C,2);'
 assert.throws(()=>tdx(src,rows),e=>src.slice(e.position,e.position+e.length)==='BAD'&&/第 2 行 · 第 3 列/.test(e.message))
})

test('binary TN6 layout detection cannot supply invented formula text',()=>{
 const bytes=Buffer.alloc(48)
 for(const [i,code] of ['88515b5909f04dae','3f8a19976da13614','a097bc1eb60c00aa'].entries()){
   bytes.write(code,0,'hex')
   for(const offset of [16,32,40])bytes.write('00f736f388946906',offset,'hex')
   const result=editor.inspectFormula('example.TN6',bytes)
   assert.equal(result.family,'ABC'[i])
   assert.equal(result.source,null)
 }
 assert.throws(()=>editor.inspectFormula('example.tn6',bytes.subarray(0,45)))
 assert.throws(()=>editor.inspectFormula('example.txt',Buffer.alloc(32)))
 assert.equal(editor.inspectFormula('example.tdx',Buffer.from('输出:C;')).source,'输出:C;')
})

test('filtered peaks, backfill, cumulative distances and dynamic references',()=>{
 assert.deepEqual(run('FILTER(C>1,2)'),[0,1,0,0,1,0,0])
 assert.deepEqual(run('BACKSET(C>3,2)'),[0,0,1,1,0,1,1])
 assert.deepEqual(run('SUMBARS(C>3,2)'),[null,null,null,null,null,null,4])
 assert.deepEqual(run('BARSSINCE(C>3)'),[null,null,null,0,1,2,3])
 assert.deepEqual(run('REF(C,BARSLAST(C>3))'),[null,null,null,4,4,4,5])
 assert.deepEqual(run('COUNT(C>1,C)'),[0,1,2,3,2,0,4])
 assert.deepEqual(run('CONST(REF(C,1))'),rows.map(()=>1))
 assert.deepEqual(run('CURRBARSCOUNT'),[7,6,5,4,3,2,1])
})
test('chart annotations and compatibility warnings',()=>{
 const notes={}
 const out=tdx("A:=DRAWLINE(CURRBARSCOUNT=7,C,ISLASTBAR,C,0);线:A,DOTLINE;DRAWBAND(A,RGB(255,0,0),L,RGB(3,2,1));DRAWNUMBER(ISLASTBAR,H,C);DRAWTEXT_FIX(1,0,0,0,'测试')COLORLIRED;DRAWICON(C>1,L,27);DRAWKLINE(H,O,L,C);",rows,notes)
 assert.deepEqual(out.map(l=>l.kind),['line','band','number','fixed','signal','candle'])
 assert.equal(out[0].values[3],3)
 assert.equal(out[1].colors[0],'#ff0000')
 assert.equal(out[2].numbers.at(-1),5)
 assert.equal(out[3].text,'测试')
 assert.equal(out[4].text,'◆')
 assert.match(notes.warnings.join(' '),/重绘/)
 assert.deepEqual(run('MACD.DEA'),run('EMA(EMA(C,12)-EMA(C,26),9)'))
 assert.throws(()=>run("'abc'"),/数值输出/)
})
test('analysis rejects endpoint-dependent formulas but ignores brace comments',()=>{
 for(const code of ['CONST(C)','BACKSET(C,2)','ISLASTBAR','CURRBARSCOUNT','DRAWLINE(C,O,C,H,1)'])
   assert.throws(()=>tdx('X:'+code+';',rows,{analytical:true}),/仅供图表/)
 assert.equal(tdx('{BACKSET}X:C;',rows,{analytical:true}).length,1)
})

test('window conditions, event values and run lengths',()=>{
 assert.deepEqual(run('EVERY(C>1,2)'),[null,0,1,1,1,0,0])
 assert.deepEqual(run('EXIST(C>3,2)'),[null,0,0,1,1,0,1])
 assert.deepEqual(run('LONGCROSS(C,3,2)'),[0,0,0,1,0,0,1])
 assert.deepEqual(run('VALUEWHEN(C>3,C)'),[null,null,null,4,4,4,5])
 assert.deepEqual(run('BARSCOUNT(REF(C,2))'),[0,0,1,2,3,4,5])
 assert.deepEqual(run('BARSLASTCOUNT(C>1)'),[0,1,2,3,4,0,1])
 assert.deepEqual(run('HHVBARS(C,2)'),[null,0,0,0,1,1,0])
 assert.deepEqual(run('LLVBARS(C,0)'),[0,1,2,3,4,0,1])
})

test('signal captions follow conditions, including reused icons and symbolic DRAWTEXT',()=>{
 const signals=tdx("F:=EMA(C,3);S:=EMA(C,21);DRAWICON(CROSS(F,S),L,32);DRAWICON(CROSS(88,C),H,32);DRAWTEXT(C>O,L,'★');",rows)
 assert.deepEqual(signals.map(l=>l.meaning),['EMA3上穿EMA21','收盘价跌破88','C>O'])
 assert.notEqual(signals[0].trigger,signals[1].trigger)
})

test('cached token metadata keeps diagnostics independent from bar data and mode',()=>{
 const code="快:=EMA(C,3);慢:=EMA(C,5);DRAWICON(CROSS(快,慢),L\\*0.97,9);"
 const a={escapes:[],collectSignals:true},b={escapes:[],collectSignals:true}
 const first=tdx(code,rows,a),expected=structuredClone(first)
 first[0].values[0]=111
 const second=tdx(code,rows,b)
 assert.deepEqual(second,expected)
 assert.deepEqual(a,b)
 assert.deepEqual(b.escapes,[code.indexOf('\\')])
 assert.match(second[0].scanSource,/EMA/)
 const chart='X:CONST(C);'
 tdx(chart,rows)
 assert.throws(()=>tdx(chart,rows,{analytical:true}),/仅供图表/)
 for(let i=1;i<=50;i++)tdx('X:MA(C,'+i+');',rows)
 assert.deepEqual(tdx(code,rows,{collectSignals:true}),expected)
})
test('MACD fields share work only inside one evaluation and read the current symbol',()=>{
 const src='快:MACD.DIF;慢:MACD.DEA;柱:MACD.MACD;别名:MACD.DIFF;'
 const copy=rows.map(r=>({...r}))
 const first=tdx(src,copy)
 copy.at(-1).c+=4
 const second=tdx(src,copy)
 const ref=tdx('快:EMA(C,12)-EMA(C,26);慢:EMA(快,9);柱:2*(快-慢);别名:快;',copy)
 assert.deepEqual(second,ref)
 assert.notEqual(first[2].values.at(-1),second[2].values.at(-1))
 assert.deepEqual(tdx(src,rows),first)
})
test('unused columns are not read and all source aliases stay reserved',()=>{
 const data=rows.map(r=>({c:r.c,get v(){throw Error('unexpected volume read')}}))
 assert.deepEqual(tdx('X:CLOSE;',data)[0].values,rows.map(r=>r.c))
 assert.deepEqual(run('VOLUME+VOL+V'),rows.map(()=>300))
 assert.deepEqual(run('DRAWNULL'),rows.map(()=>null))
 for(const name of ['OPEN','V','L','HIGH','DRAWNULL'])assert.throws(()=>tdx(name+':=1;X:1;',rows),/重复/)
})

test('extended math handles domains and rolling weighted windows',()=>{
 assert.deepEqual(run('SIGN(C-2)'),[-1,0,0,1,0,-1,1])
 assert.deepEqual(run('SQRT(POW(C,2))'),rows.map(r=>r.c))
 assert.deepEqual(run('LN(C-2)').slice(0,3),[null,null,null])
 assert.equal(run('LOG(100)')[0],2)
 assert.equal(run('EXP(0)')[0],1)
 assert.equal(run('INTPART(-2.4)+FLOOR(-2.4)+CEILING(2.4)+ROUND(1.6)')[0],0)
 assert.equal(run('DMA(C,0.5)')[1],1.5)
 assert.throws(()=>run('DMA(C,2)'))
 assert.equal(run('WMA(C,3)')[3],3)
 for(const fn of ['VAR','VARP','STD','STDP']){
   const values=run(fn+'(C,3)')
   assert.equal(values[1],null)
   for(let i=2;i<rows.length;i++){
     const w=rows.slice(i-2,i+1).map(r=>r.c),mean=w.reduce((s,x)=>s+x,0)/3
     const v=w.reduce((s,x)=>s+(x-mean)**2,0)/(fn.endsWith('P')?3:2)
     assert.ok(Math.abs(values[i]-(fn.startsWith('STD')?Math.sqrt(v):v))<1e-7)
   }
 }
})

test('weekly MA and monthly MACD use only data available on each day',()=>{
 const bars=market.demo(17,100)
 const source='{回踩60周线+月趋势}周MA60:="JXYY.MA60#WEEK",COLORLIGREEN;XX:=L-0.09<周MA60 AND C>周MA60 AND REF(C,1)>周MA60;TT:=BARSLAST(XX>0);月DIF:="MACD.DIF#MONTH";月DEA:="MACD.DEA#MONTH";月MACD:="MACD.MACD#MONTH";RTY:=BARSLAST(MONTH<>REF(MONTH,1))+1;月趋势:=COUNT(月MACD>REF(月MACD,1)AND 月DIF>月DEA,RTY);选股:TT>=1 AND TT<=7 AND 月趋势;'
 const result=tdx(source,bars,{analytical:true})[0]
 assert.ok(result.values.includes(1))
 const [ma,macd]=tdx('W:"JXYY.MA60#WEEK";M:"MACD.MACD#MONTH";',bars)
 for(const i of [0,275,350,501,831]){
   const prefix=bars.slice(0,i+1),weeks=market.aggregate(prefix,'W')
   if(weeks.length<60)assert.equal(ma.values[i],null)
   else assert.ok(Math.abs(ma.values[i]-weeks.slice(-60).reduce((s,b)=>s+b.c,0)/60)<1e-8)
   assert.ok(Math.abs(macd.values[i]-tdx('X:MACD.MACD;',market.aggregate(prefix,'M'))[0].values.at(-1))<1e-8)
 }
})

test('zero EMA, attached DOTLINE and escaped comparisons in chart formulas',()=>{
 const notes={}
 const out=editor.compile('P:EMA(REF(C,1),0)DOTLINE,COLORWHITE;IF(P\\<C,P,DRAWNULL),COLORRED;',rows,notes)
 assert.deepEqual(out[0].values,run('REF(C,1)'))
 assert.deepEqual(out[0].dash,[4,3])
 assert.ok(notes.warnings.some(w=>w.includes('零周期')))
 assert.throws(()=>run('EMA(C,-1)'))
 assert.throws(()=>run('MA(C,0)'))
})
test('skip unreachable chips only, keep dependencies used by markers and outputs',()=>{
 const src='A:=WINNER(C);B:=COST(89)>C AND A>0;D:=B AND O>C;'
 assert.deepEqual(tdx(src+'X:C;',rows)[0].values,run('C'))
 assert.throws(()=>tdx(src+'X:D;',rows),/换手率/)
 assert.throws(()=>tdx(src+'DRAWICON(D,L,1);',rows),/换手率/)
})

test('chart board membership, unavailable finance values and omitted style separators',()=>{
 const notes={instrument:{name:'300001.SZ',title:'测试'}}
 const result=tdx("A:INBLOCK('创业板');B:INBLOCK('科创板');K:EMA(C,3)NODRAW,COLORGREEN;STICKLINE(A,C,O,-1,0);DRAWTEXT_FIX(1,0,0,0,CON2STR(FINANCE(42),0)),COLORLIMAGENTA;",rows,notes)
 assert.equal(result[0].values[0],1)
 assert.equal(result[1].values[0],0)
 assert.equal(result[2].kind,'hidden')
 assert.equal(result[3].size,0)
 assert.equal(result[4].text,'—')
 assert.throws(()=>tdx("A:INBLOCK('未知');",rows,notes),/INBLOCK/)
 assert.throws(()=>tdx('A:FINANCE(42);',rows,{analytical:true}),/未接入/)
 assert.equal(tdx("DRAWTEXT_FIX(1,0,0,0,'¡¾ÖÐÌì¡¿');",rows)[0].text,'【中天】')
})

test('decorated identifiers, hidden lines and candle references',()=>{
 const out=tdx('【价】:C,LINETHICK0;【5日】:MA(【价】,5);今▲日▲值:REF(【价】,1),LINETHICK0;STICKLINE(C>0,【价】,0,2,0);',rows)
 assert.equal(out[0].kind,'hidden')
 assert.equal(out[1].values[4],2.2)
 assert.equal(out[2].values[2],2)
 assert.equal(out[3].zeroBased,true)
})
test('future references, dynamic filters and confirmed swings remain chart-only',()=>{
 assert.deepEqual(run('REFX(C,BARSNEXT(C>2))'),[4,4,4,4,5,5,5])
 assert.deepEqual(run('FILTERX(C>0,BARSCOUNT(C))'),[0,0,0,0,0,0,1])
 assert.deepEqual(run('PEAK(3,30,1)'),[null,null,null,4,4,4,4])
 assert.equal(run('TROUGH(3,30,1)').at(-1),1)
 assert.equal(tdx('DRAWLINE(BARSTATUS=1,C,BARSTATUS=2,C,-1);',rows)[0].values.at(-1),5)
 for(const expr of ['REFX(C,1)','BARSNEXT(C)','PEAK(3,10,1)','TROUGH(3,10,1)','BARSTATUS'])
   assert.throws(()=>tdx('X:'+expr+';',rows,{analytical:true}),/仅供图表/)
})
test('dynamic DMA reports chart approximation and rejects analytical use',()=>{
 const notes={},source='X:DMA(C,IF(C>3,1.1,0.5));'
 assert.equal(tdx(source,rows,notes)[0].values[3],4)
 assert.ok(notes.warnings.some(w=>w.includes('截断')))
 assert.throws(()=>tdx(source,rows,{analytical:true}),/权重/)
})
test('income data follows its own disclosure date and snapshot shares stay on last bar',()=>{
 const bars=['2026-05-01','2026-05-02'].map(date=>({date,c:10}))
 tdx.joinReferences(bars,null,[{date:'2026-03-31',notice:'2026-04-30',eps:2}],[{date:'2026-03-31',notice:'2026-05-01',cost:6,operatingProfit:3}])
 assert.deepEqual(tdx('A:FINANCE(21);B:FINANCE(23);K:FINANCE(33);S:FINANCE(7);',bars,{shares:{CAPITAL:100}}).map(l=>l.values),[[null,6],[null,3],[8,8],[null,10000]])
})

test('A-share auction references match dates, normalize lots and preserve missing data',()=>{
 const bars=['2026-12-16','2026-12-17','2026-12-18'].map(date=>({date,o:10,c:10,v:80000}))
 tdx.joinAuction(bars,{name:'300001.SZ',title:'XD测试'},[{date:'2026-12-16',notice:'2026-12-17',free:1000000}],
   bars.map(({date},i)=>({day:date,time:'09:30',price:10,volume:10+i})))
 const code="分类:FINANCE(3);排除:NAMELIKE('*S') OR CODELIKE('68');换手:V/FINANCE(46)*10000;竞价:IF(CURRBARSCOUNT=1 AND PERIOD=5,DYNAINFO(15)/O/100,GPJYVALUE(25,1,0));"
 const values=tdx(code,bars,{screen:true,analytical:true}).map(l=>l.values)
 assert.deepEqual(values,[[3,3,3],[0,0,0],[null,8,8],[10,11,12]])
 assert.throws(()=>tdx(code,bars,{analytical:true}),/仅供图表/)
 assert.throws(()=>tdx(code+'末根:CURRBARSCOUNT;',bars,{screen:true,analytical:true}),/仅供图表/)
 assert.equal(tdx('量:V;',bars)[0].values[0],80000)
})
test('week close alias preserves its timeframe through MA and cannot see later closes',()=>{
 const bars=Array.from({length:320},(_,i)=>({date:new Date(Date.UTC(2024,0,1+i)).toISOString().slice(0,10),c:i+1}))
 const [alias,direct]=tdx('W:="CLOSE#WEEK";周:MA(W,10);对照:"MA.MA10#WEEK";',bars)
 assert.deepEqual(alias.values,direct.values)
 assert.equal(alias.values[62],null)
 assert.equal(alias.values[63],37.9)
})

test('null arithmetic, explicit fallbacks and warmup values stay distinct',()=>{
 assert.deepEqual(run('NULLIF(C,2)'),[1,null,null,4,null,1,5])
 assert.deepEqual(run('NZ(C/NULLIF(C-2,0))'),[-1,0,0,2,0,-1,5/3])
 assert.equal(run('COALESCE(DRAWNULL,NULLIF(C,1),7)')[0],7)
 for(const fn of ['IFNULL','NVL','IFERROR'])assert.equal(run(fn+'(1/0,9)')[0],9)
 assert.equal(run('ISNULL(DRAWNULL)')[1],1)
 assert.equal(run('IF(MA(C,5)>0,1,0)')[0],null)
 assert.equal(run('IF(DRAWNULL>0,1,2)')[0],2)
 assert.throws(()=>run('NULLIF(C)'),/2 个参数/)
 assert.throws(()=>run('UNSUPPORTED(C)'),/暂不支持函数/)
})
test('auction branch uses opening lots, then explicit volume proxy only if absent',()=>{
 const bars=rows.map((r,i)=>({...r,date:'2026-12-1'+i,v:50000}))
 tdx.joinAuction(bars,{name:'600519.SH',title:'贵州茅台'},[],[1,6].map(i=>({day:bars[i].date,time:'09:30',volume:100+i,price:bars[i].o})))
 const source='实:=IF(CURRBARSCOUNT=1 AND DYNAINFO(15)>0 AND O>0,DYNAINFO(15)/O/100,DRAWNULL);扩:=GPJYVALUE(25,1,0);量:IF(实>0,实,IF(扩>0,扩,V*0.1));'
 assert.ok(tdx.hasAuctionFallback(source))
 assert.deepEqual(tdx(source,bars,{analytical:true,screen:true})[0].values,[50,101,50,50,50,50,106])
 assert.throws(()=>tdx(source,bars,{analytical:true}),/仅供图表/)
 assert.equal(tdx("A:NAMEINCLUDE('茅台');",bars)[0].values[0],1)
})
test('order statistics handle ties, offsets, gaps and expanding windows',()=>{
 assert.deepEqual(run('HOD(C,0)'),[1,1,1,1,2,5,1])
 assert.deepEqual(run('LOD(C,3)'),[1,2,2,3,1,1,3])
 assert.equal(run('FINDHIGH(C,1,4,2)').at(-1),2)
 assert.equal(run('FINDHIGHBARS(C,1,4,2)').at(-1),2)
 assert.equal(run('FINDLOW(C,1,4,1)').at(-1),1)
 assert.equal(run('FINDLOWBARS(C,1,4,1)').at(-1),1)
 assert.equal(run('FINDHIGH(DRAWNULL,0,3,1)').at(-1),null)
 assert.equal(run('TOPRANGE(C)').at(-1),7)
 assert.equal(run('LOWRANGE(C)').at(-1),1)
 assert.equal(run('HHVLLV(C,0,3,1)').at(-1),4)
 assert.equal(run('HHVLLV(C,1,3,1)').at(-1),1)
})
test('numeric adapters and calendar conversions',()=>{
 assert.deepEqual(run('MULAR(C-2,2)'),[null,0,0,0,0,0,-3])
 assert.deepEqual(run('SUMBARSX(C,4)'),run('SUMBARS(C,4)'))
 assert.deepEqual(run('STDDEV(C,3)'),run('STD(C,3)'))
 assert.deepEqual(run('AMA(C,0.3)'),run('DMA(C,0.3)'))
 assert.deepEqual(run('EXPMEMA(C,3)'),[null,null,...run('EMA(C,3)').slice(2)])
 assert.deepEqual(run('SGN(C-2)'),run('SIGN(C-2)'))
 assert.equal(run('TIMETOSEC(93000)')[0],34200)
 assert.equal(run('SECTOTIME(34200)')[0],93000)
 assert.equal(run('TIMETOSEC(236000)')[0],null)
 assert.equal(run('DAYTODATE(DATETODAY(1240229))')[0],1240229)
 assert.equal(run('DATETODAY(1230229)')[0],null)
})

test('adaptive condition periods match independent fixed window calculations',()=>{
 for(const [fn,args] of [['EXIST','C>3'],['NDAY','C,1'],['UPNDAY','C'],['DOWNNDAY','C']]){
   const one=run(fn+'('+args+',1)'),two=run(fn+'('+args+',2)')
   assert.deepEqual(run(fn+'('+args+',IF(C>2,1,2))'),rows.map((r,i)=>r.c>2?one[i]:two[i]))
 }
 assert.deepEqual(run('EXIST(C>3,IF(C=1,0,2))'),[0,0,0,1,1,1,1])
 assert.throws(()=>run('UPNDAY(C,IF(C=1,0,2))'))
})

test('LAST and EXISTR use both offsets from the current bar only',()=>{
 for(const fn of ['LAST','EXISTR']){
   const x=run(fn+'(C>1,IF(C>2,2,1),IF(C>2,1,0))')
   const expected=rows.map(({c},i)=>{
     const end=i-(c>2?1:0)
     if(end<1)return null
     return Number(rows.slice(end-1,end+1)[fn==='LAST'?'every':'some'](r=>r.c>1))
   })
   assert.deepEqual(x,expected)
   assert.equal(run(fn+'(C>0,REF(C,1),0)')[0],null)
   assert.throws(()=>run(fn+'(C>1,1,C)'))
 }
})

test('BARSSINCEN retrieves old matches after a dynamic window expands',()=>{
 assert.deepEqual(run('BARSSINCEN(C=1,IF(C>2,5,1))'),[0,null,null,3,null,0,1])
 assert.throws(()=>run('BARSSINCEN(C=1,0)'))
})

test('dynamic LONGCROSS tests the preceding streak against the current threshold',()=>{
 assert.deepEqual(run('LONGCROSS(C,3,IF(C=4,4,2))'),[0,0,0,0,0,0,1])
 assert.deepEqual(run('LONGCROSS(C,3,REF(C,1))'),[null,0,0,1,0,0,1])
 assert.throws(()=>run('LONGCROSS(C,3,IF(C=4,0,1))'))
})
