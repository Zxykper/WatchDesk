;(function(){
const functions={
 NULLIF:["X,Y","相等时返回空值，否则取 X"],
 ISNULL:["X","空值返回 1"],
 IFNULL:["X,Y","空值取 Y"],
 IFERROR:["X,Y","无效数值取 Y，不忽略语法错误"],
 NZ:["X[,Y]","空值取 Y，默认 0"],
 NVL:["X,Y","空值取 Y"],
 COALESCE:["X,Y,…","第一个非空值"],
 SGN:["X","符号值"],
 STRSPACE:["文本","追加一个空格"],
 HOD:["X,N","当前值从高到低的名次"],
 LOD:["X,N","当前值从低到高的名次"],
 TOPRANGE:["X","连续最高的周期数"],
 LOWRANGE:["X","连续最低的周期数"],
 FINDHIGH:["X,N,M,T","N 周期前 M 根中第 T 高值"],
 FINDLOW:["X,N,M,T","N 周期前 M 根中第 T 低值"],
 FINDHIGHBARS:["X,N,M,T","距第 T 高值的周期数"],
 FINDLOWBARS:["X,N,M,T","距第 T 低值的周期数"],
 HHVLLV:["X,T,N1,N2","区间极值，0 最高、1 最低"],
 MULAR:["X,N","滚动累乘，0 为累计"],
 REFV:["X,N","平滑引用前值"],
 SUMBARSX:["X,A","累加达到 A 的周期数，不足留空"],
 EXPMEMA:["X,N","满 N 个有效周期后显示 EMA"],
 AMA:["X,A","自适应均线，0 ≤ A < 1"],
 STDDEV:["X,N","按样本标准差计算"],
 DATETODAY:["日期","从 1990-12-19 起的天数"],
 DAYTODATE:["天数","转换为通达信日期"],
 TIMETOSEC:["HHMMSS","时分秒转秒数"],
 SECTOTIME:["秒数","秒数转时分秒"],
 NAMEINCLUDE:["字符串","当前 A 股名称包含指定文本"],
 REFDATE:["X,日期","引用指定日期的值，仅图表"],
 TOTALBARSCOUNT:["","样本总周期数，仅图表"],
 CURRBARSCOUNT:["","距末根的周期数，末根为 1，选股限竞价分支"],

 NAMELIKE:['名称前缀','当前 A 股名称匹配'],CODELIKE:['代码前缀','A 股代码匹配'],DYNAINFO:['编号','8 日成交量（手），15 近五日开盘竞价金额估算'],GPJYVALUE:['25,1,0','近五日 09:30 分时成交量（手）'],PERIOD:['','A 股日线为 5'],
 DARKFLOW:['','A 股日线暗盘资金（元），近 5 个交易日，盘后发布'],LIGHTFLOW:['','A 股日线明盘资金（元），近 5 个交易日，盘后发布'],
 BARSTATUS:['','首根 1、末根 2、其他 0'],DCLOSE:['','以当前周期收盘价近似'],BARSNEXT:['条件','到下次成立的周期数，仅图表'],REFX:['X,N','引用未来 N 周期，仅图表'],
 PEAK:['K,N,M','第 M 个波峰，历史会重绘'],TROUGH:['K,N,M','第 M 个波谷，历史会重绘'],
 FILTERX:['条件,N','反向过滤，仅图表，历史会重绘'],TFILTER:['买,卖,模式','交替过滤，0 双向、1 买、2 卖'],
 DRAWNUMBER_FIX:['条件,X,Y,对齐,数值','固定位置显示数字'],PARTLINE:['数值,颜色,方向','分段变色线，方向 0 或 1'],DRAWSL:['条件,价格,斜率,长度,方向','绘制斜线，方向 0 右 1 左 2 双向'],
 DRAWRECTREL:['左,上,右,下,颜色','按千分比绘制矩形'],DRAWGBK:['条件,颜色1,颜色2,方向,0,0','透明渐变背景，不支持图片'],
 WINNER:['价格','估算获利比例，需日线换手率'],COST:['百分位','估算持仓成本，0 至 100'],
 INDEXC:['','大盘收盘价'],INDEXO:['','大盘开盘价'],INDEXH:['','大盘最高价'],INDEXL:['','大盘最低价'],INDEXV:['','大盘成交量，股'],INDEXA:['','大盘成交额，元'],
 AMOUNT:['','成交额，元'],AMO:['','成交额，元'],CAPITAL:['','估算流通股本，手，仅末根'],TOTALCAPITAL:['','估算总股本，手，仅末根'],
 INBLOCK:['板块名称','A 股图表支持创业板、科创板和 ST板块'],FINANCE:['编号','3 板块类型、46 自由流通股本、7 流通股本估算（仅末根）、20 营收、21 营业成本、23 营业利润、30 归母净利、33 年化每股收益估算、34 每股净资产、38 每股收益、43 利润同比、44 营收同比'],HYBLOCK:['','行业名称，限图表'],
 STRCAT:['A,B','拼接文字'],STRCAT6:['A,B,C,D,E,F','拼接六段文字'],VARCAT:['A,B','拼接文字序列'],VARCAT6:['A,B,C,D,E,F','拼接六段文字序列'],
 CON2STR:['X,N','转为保留 N 位小数的文字'],VAR2STR:['X,N','数值序列转文字'],STR2CON:['文字','文字转数字'],STRLEN:['文字','字符数'],SUBSTR:['文字,位置,长度','截取文字，从 1 开始'],STRCMP:['A,B','文字相等'],FINDSTR:['文字,子串','是否包含子串'],

 EXPMA:['X,N','指数平均，与 EMA 同义'],MEMA:['X,N','平滑均线，权重 1/N'],TMA:['X,A,B','前值乘 A 加当前值乘 B'],
 TR:['','真实波幅'],DATE:['','年月日减去 19000000'],YEAR:['','年份'],MONTH:['','月份'],DAY:['','日'],WEEKDAY:['','星期，周日为 0'],
 TIME:['','分钟线时分'],TIME2:['','分钟线时分秒'],HOUR:['','小时'],MINUTE:['','分钟'],
 UPDOWN:['X','与前值比较，升 1 平 0 降 -1'],UPNDAY:['X,N','连续上涨 N 次'],DOWNNDAY:['X,N','连续下降 N 次'],NDAY:['X,Y,N','连续 N 根 X 大于 Y'],
 EXISTR:['条件,A,B','前 A 至 B 根内曾成立'],LAST:['条件,A,B','前 A 至 B 根持续成立'],BARSLASTS:['条件,N','距倒数第 N 次成立'],BARSSINCEN:['条件,N','距窗口内首次成立'],
 IFF:['条件,A,B','同 IF'],IFN:['条件,A,B','真取 B，假取 A'],ISVALID:['X','是否为有效数字'],
 RANGE:['X,A,B','严格满足 A < X < B'],BETWEEN:['X,A,B','在两端点之间，含端点'],
 ZTPRICE:['参考价,比例','涨停价，按分取整'],DTPRICE:['参考价,比例','跌停价，按分取整'],
 MAX6:['A,B,C,D,E,F','六项最大值'],MIN6:['A,B,C,D,E,F','六项最小值'],
 SLOPE:['X,N','线性回归斜率'],FORCAST:['X,N','回归线当前拟合值'],AVEDEV:['X,N','平均绝对偏差'],DEVSQ:['X,N','离均差平方和'],
 COVAR:['X,Y,N','总体协方差'],RELATE:['X,Y,N','相关系数'],
 ROUND2:['X,N','保留 N 位小数'],MOD:['X,Y','除法余数'],FRACPART:['X','小数部分'],REVERSE:['X','相反数'],
 SIN:['X','正弦'],COS:['X','余弦'],TAN:['X','正切'],ASIN:['X','反正弦'],ACOS:['X','反余弦'],ATAN:['X','反正切'],
 MA:['X,N','简单移动平均'],EMA:['X,N','指数移动平均，零周期按 1 期兼容'],SMA:['X,N,M','加权移动平均'],
 REF:['X,N','前 N 根的值'],HHV:['X,N','区间最高值'],LLV:['X,N','区间最低值'],SUM:['X,N','区间求和'],
 CONST:['X','末值回填，可能重绘'],BACKSET:['条件,N','向前回填 N 根，可能重绘'],FILTER:['条件,N','过滤后续 N 根信号'],
 SUMBARS:['X,A','向前累计达到 A 的周期数'],BARSSINCE:['条件','距首次成立的周期数'],
 DRAWLINE:['条件1,价格1,条件2,价格2,延长','两点连线，可能重绘'],DRAWBAND:['A,颜色1,B,颜色2','绘制色带'],
 DRAWNUMBER:['条件,位置,数值','数字标记'],DRAWKLINE:['H,O,L,C','绘制 K 线'],RGB:['R,G,B','色带颜色'],
 DRAWTEXT_FIX:["条件,X,Y,对齐,'文字'",'相对坐标固定文字'],
 EVERY:['条件,N','连续 N 根成立'],EXIST:['条件,N','最近 N 根内曾成立'],LONGCROSS:['A,B,N','连续低于后上穿'],
 VALUEWHEN:['条件,X','上次成立时的数值'],BARSCOUNT:['X','首个有效值以来的周期数'],BARSLASTCOUNT:['条件','连续成立次数'],
 STD:['X,N','样本标准差'],STDP:['X,N','总体标准差'],VAR:['X,N','样本方差'],VARP:['X,N','总体方差'],WMA:['X,N','线性加权平均'],DMA:['X,A','动态移动平均，权重 0 至 1'],
 SQRT:['X','平方根'],POW:['X,Y','乘方'],LN:['X','自然对数'],LOG:['X','常用对数'],EXP:['X','指数函数'],INTPART:['X','截取整数部分'],ROUND:['X','四舍五入'],CEILING:['X','向上取整'],FLOOR:['X','向下取整'],SIGN:['X','符号'],
 HHVBARS:['X,N','距最近最高值的周期数'],LLVBARS:['X,N','距最近最低值的周期数'],
 COUNT:['条件,N','条件成立次数'],BARSLAST:['条件','距上次成立的周期数'],CROSS:['A,B','A 上穿 B'],
 IF:['条件,A,B','条件选择'],ABS:['X','绝对值'],MIN:['A,B','较小值'],MAX:['A,B','较大值'],NOT:['条件','逻辑非'],
 DRAWTEXT:["条件,价格,'文字'",'文字标记'],DRAWICON:['条件,价格,编号','编号 1–49，部分使用近似符号'],STICKLINE:['条件,A,B,宽度,空心','宽度 -1 为细线，或 0–10（可用 1.8），0 实心 / 1 空心']
}
function lex(source){
 const items=[]
 for(const m of source.matchAll(/\{[^}]*\}?|"[^"\n]*"|'[^'\n]*'?|[a-zA-Z_\u4e00-\u9fff【】▲▼◆★][a-zA-Z0-9_\u4e00-\u9fff【】▲▼◆★]*|\d+(?:\.\d+)?|\.\d+|:=|>=|<=|<>|!=|==|&&|\|\||\s+|./gu)){
   const word=m[0],key=word.toUpperCase()
   const type=word.startsWith('{')?'comment':(word.startsWith("'")||word.startsWith('"'))?'string':Object.hasOwn(functions,key)?'fn':
    /^(O|H|L|C|V|OPEN|HIGH|LOW|CLOSE|VOL|DRAWNULL|AND|OR)$/.test(key)?'field':
    /^(COLOR\w+|LINETHICK\d|NODRAW|STICK)$/.test(key)?'style':/^[.\d]/.test(word)?'number':''
   items.push({word,type,start:m.index})
 }
 return items
}
function completions(source,pos,manual){
 const before=source.slice(0,pos)
 if(/\{[^}]*$/.test(before)||((before.split('\n').at(-1).match(/'/g)||[]).length%2))return []
 const prefix=before.match(/[a-zA-Z_0-9\u4e00-\u9fff【】▲▼◆★]+$/)?.[0]||''
 if(!prefix&&!manual)return []
 return Object.keys(functions).filter(k=>k.startsWith(prefix.toUpperCase())).map(k=>({key:k,start:pos-prefix.length}))
}
// Binary fingerprints identify observed layouts only. Names come from the filename.
function inspectFormula(filename,bytes){
 const name=filename.replace(/\.[^.]+$/,'')
 const tn6=/\.tn6$/i.test(filename)
 const hex=Array.from(bytes.slice(0,48),x=>x.toString(16).padStart(2,'0')).join('')
 const families={'88515b5909f04dae':'A','3f8a19976da13614':'B','a097bc1eb60c00aa':'C'}
 const family=families[hex.slice(0,16)]
 const marker='00f736f388946906'
 if(tn6&&family){
   if(bytes.length<48||bytes.length%8||hex.slice(32,48)!==marker||hex.slice(64)!==marker.repeat(2))throw Error('文件不完整或变体不受支持')
   return {name,family,size:bytes.length,source:null}
 }
 if(!bytes.length||bytes.length>48000)throw Error('文本为空或超过 48 KB')
 let source
 try{
   if(bytes[0]===255&&bytes[1]===254)source=new TextDecoder('utf-16le',{fatal:true}).decode(bytes)
   else if(bytes[0]===254&&bytes[1]===255)source=new TextDecoder('utf-16be',{fatal:true}).decode(bytes)
   else try{source=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
   catch{source=new TextDecoder('gb18030',{fatal:true}).decode(bytes)}
 }catch{throw Error('不支持的二进制文件或文本编码')}
 if(!source.trim()||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(source))throw Error('无法识别为公式文本')
 if(tn6&&!/[:：]|(?:STICKLINE|DRAWICON|DRAWTEXT)\s*\(/i.test(source))throw Error('未知 TN6 格式')
 return {name,source,size:bytes.length}
}
function inspectCompatibility(source){
 const tokens=lex(source).filter(x=>!['comment'].includes(x.type)&&x.word.trim())
 const items=new Map()
 for(let i=0;i<tokens.length;i++){
   const token=tokens[i],name=token.word.toUpperCase()
   if(name.startsWith('"')&&!items.has(name)){
     const custom=/^"([^".#]+)\.([^".#]+)"$/.exec(name)
     const ref=custom&&globalThis.lookupStudy?.(custom[1])?{desc:'本地指标互引，仅供图表使用'}:globalThis.tdx?.periodReference(name)
     items.set(name,{name,status:ref?'有限支持':'未支持',desc:ref?ref.desc+'，逐根试算':'暂不支持此跨周期引用',start:token.start})
     continue
   }
   if(!/^[A-Z_][A-Z_0-9]*$/.test(name)||items.has(name))continue
   const known=Object.hasOwn(functions,name)
   if(tokens[i+1]?.word!== '('&&(!known||functions[name][0])&&!['ISLASTBAR','CURRBARSCOUNT','GNBLOCK','DYBLOCK','ZDBLOCK','FGBLOCK'].includes(name))continue
   if(['AND','OR','NOTEXT'].includes(name))continue
   let status='已接入',desc=known?functions[name][1]:'暂未接入此函数'
   if(name==='CURRBARSCOUNT'&&/GPJYVALUE|DYNAINFO/i.test(source))status='有限支持'
   else if(['TOTALBARSCOUNT','REFDATE','BARSTATUS','BARSNEXT','REFX','PEAK','TROUGH','CONST','FILTERX','DRAWLINE','BACKSET','ISLASTBAR','CURRBARSCOUNT','CAPITAL','TOTALCAPITAL','HYBLOCK'].includes(name))status='仅图表'
   else if(!known)status='未支持'
   else if(['GPJYVALUE','DYNAINFO','NAMELIKE','NAMEINCLUDE','CODELIKE','DCLOSE','COST','WINNER','DRAWGBK','DRAWICON','DRAWSL','FINANCE','ZTPRICE','DTPRICE','INBLOCK'].includes(name)||/^(INDEX.|AMO|AMOUNT)$/.test(name))status='有限支持'
   items.set(name,{name,status,desc,start:token.start})
 }
 return [...items.values()]
}
function compile(source,bars,notes){
 const output=tdx(source,bars,notes)
 if(output.every(l=>!['signal','stick'].includes(l.kind)&&!l.values.some(Number.isFinite))){
   if(/FINANCE\s*\(\s*46/i.test(source)&&!bars.some(r=>r.tdxFree>0))throw Error('当前日线缺少对应日期的自由流通股本')
   if(/GPJYVALUE|DYNAINFO\s*\(\s*15/i.test(source)&&!bars.some(r=>r.tdxOpen))throw Error('当前日线与近五日 09:30 竞价记录没有重合，请更新日线')
   throw Error('没有有效值，请检查周期和数据长度')
 }
 return output
}
if(typeof document==='undefined'){module.exports={inspectCompatibility,lex,completions,compile,inspectFormula};return}
const modal=$('#editor'),paint=$('#paint'),gutter=$('#gutter'),popup=$('#suggest'),error=$('#error')
const canvas=$('#edChart'),ctx9=canvas.getContext('2d')
let debounce,output=[],chosen=0,options=[],snapshot=[],bad=0,composing=false
function el(tag,text,cls){
 const n=document.createElement(tag)
 n.textContent=text
 if(cls)n.className=cls
 return n
}
function shelf(){
 const list=$('#savedItems'),filter=$('#libSearch').value.trim().toLowerCase()
 list.replaceChildren()
 library.forEach((item,i)=>{
   if(!item.name.toLowerCase().includes(filter))return
   const b=el('button',item.name,i===+chooser.value?'on':'')
   b.title=item.name+' · '+paneName(item.pane)
   b.append(el('span',paneName(item.pane)))
   b.onclick=()=>{
     chooser.value=String(i);chooser.onchange();$('#loadEntry').click();shelf()
   }
   list.append(b)
 })
 if(!list.childElementCount)list.append(el('p',filter?'没有匹配指标':'保存后可在这里载入'))
}
function scroll(){
 paint.style.width=draft.clientWidth+'px'
 paint.style.height=draft.clientHeight+'px'
 gutter.style.height=draft.clientHeight+'px'
 paint.scrollTop=gutter.scrollTop=draft.scrollTop
 paint.scrollLeft=draft.scrollLeft
}
function caret(){
 const left=draft.value.slice(0,draft.selectionStart).split('\n')
 $('#cursorInfo').textContent='行 '+left.length+'　列 '+(left.at(-1).length+1)
}
function colorize(){
 const frag=document.createDocumentFragment()
 for(const {word,type} of lex(draft.value))frag.append(type?el('span',word,'tok-'+type):document.createTextNode(word))
 frag.append('\n')
 paint.replaceChildren(frag)
 gutter.textContent=Array.from({length:draft.value.split('\n').length},(_,i)=>i+1).join('\n')
 scroll();caret()
}
function flag(n){
 bad=n
 const marker=$('#badLine')
 marker.hidden=!n
 marker.style.top=(10+24*(n-1)-draft.scrollTop)+'px'
}
let issue,escapes=[]
const clean=$('#cleanEscapes')
clean.onclick=()=>{
 const skip=new Set(escapes)
 draft.value=draft.value.split('').filter((_,i)=>!skip.has(i)).join('')
 colorize();validate();draft.focus()
}
let validationId=0,retryReference=false
function validate(){
 const id=++validationId
 retryReference=false
 error.title='点击选中出错位置'
 $('#apply').disabled=false
 clearTimeout(debounce)
 error.textContent=''
 flag(0)
 try{
   const notes={bindings:[],escapes:[]}
   issue=null;clean.hidden=true
   const current=snapshot,source=draft.value
   if(mode==='D'&&typeof prepareReferences==='function'){
     const pending=prepareReferences(stock,snapshot,source)
     const active=()=>id===validationId&&modal.open&&current===snapshot&&source===draft.value
     if(pending&&/GPJYVALUE|DYNAINFO|FINANCE\s*\(\s*46/i.test(source)){
       output=[]
       $('#apply').disabled=true
       $('#validation').textContent='正在加载公式所需的股本与竞价数据…'
       preview()
       pending.then(()=>{if(active())validate()}).catch(e=>{
         if(!active())return
         issue=e
         retryReference=true
         $('#validation').textContent=''
         error.title='重试加载'
         error.textContent=e.message+' · 点击重试'
       })
       return
     }
     pending?.then(()=>{if(active())validate()}).catch(()=>{})
   }
   output=compile(source,snapshot,notes)
   escapes=notes.escapes
   clean.hidden=!escapes.length
   const hints=['✓ 校验通过',output.length+' 项输出']
   if(escapes.length)hints.push('已忽略 '+escapes.length+' 处转义')
   if(notes.bindings.length)hints.push('绘图赋值按 1/0 判断')
   $('#validation').textContent=hints.concat(notes.warnings||[]).join(' · ')
 }catch(e){
   output=[];issue=e
   $('#validation').textContent=''
   error.textContent=e.message
   flag(Number(e.message.match(/第 (\d+) 行/)?.[1]||0))
 }
 preview()
}
function preview(){renderPreview(output)}
function renderPreview(output){
 if(!modal.open||!canvas.clientWidth)return
 const d=devicePixelRatio,W=canvas.clientWidth,H=canvas.clientHeight
 canvas.width=W*d;canvas.height=H*d;ctx9.scale(d,d)
 const c=ctx9,legend=$('#edLegend')
 legend.replaceChildren()
 const start=Math.max(0,snapshot.length-100),bars=snapshot.slice(start)
 $('#previewInfo').textContent=output.length?'最近 '+bars.length+' 根 · '+bars.at(-1).date:'等待有效公式'
 if(!output.length)return
 const split=editing==='main'?paneDrawings(output,snapshot):[]
 const separate=split.length===output.length
 if(split.length&&!separate){output=output.filter(l=>!split.includes(l));$('#previewInfo').textContent+=' · 柱状信号另绘于副图'}
 if(separate)$('#previewInfo').textContent+=' · 自动分配独立副图'
 const main=editing==='main'&&!separate,vals=main?bars.flatMap(r=>[r.l,r.h]):[]
 for(const l of output){
   if(l.kind==='fixed'||l.kind==='hidden'||(main&&l.kind==='signal')||(l.kind==='signal'&&!signalLook(l).text))continue
   if(['hist','bar','volume'].includes(l.kind)||l.lineStick)vals.push(0)
   vals.push(...l.values.slice(start).filter(Number.isFinite),...(l.base||[]).slice(start).filter(Number.isFinite))
 }
 if(!vals.length&&output.some(l=>l.kind==='fixed'))vals.push(0,1)
 if(!vals.length){legend.textContent='当前区间没有可绘制的数值';return}
 let lo=Math.min(...vals),hi=Math.max(...vals)
 if(hi===lo){lo--;hi++}
 const pad=main?22:17,w=W-66,step=w/bars.length,x=i=>(i+.5)*step,y=v=>pad+(hi-v)/(hi-lo)*(H-2*pad)
 c.font='11px Consolas, monospace'
 function stroke(a,b,u,v,col,size=1){c.beginPath();c.moveTo(a,b);c.lineTo(u,v);c.strokeStyle=col;c.lineWidth=size;c.stroke()}
 for(let i=0;i<=3;i++){
   const v=lo+(hi-lo)*i/3
   stroke(0,y(v),w,y(v),themeColor('#202c3e'))
   c.fillStyle=themeColor('#91a1b7');c.fillText(fmt(v),w+5,y(v)+3)
 }
 if(main)bars.forEach((r,i)=>{
   const col=r.c>=r.o?up:down
   stroke(x(i),y(r.h),x(i),y(r.l),col)
   stroke(x(i),y(r.o),x(i),y(r.c)+.5,col,Math.max(1,step*.6))
 })
 for(const [j,l] of output.entries()){
   if(l.kind==='hidden')continue
   if(paintGraphic(c,l,start,start+bars.length,x,y,w,0,H,step))continue
   const col=contrast(l.color||panelColors[j%6])
   if(!['signal','stick'].includes(l.kind)){
     const item=el('span',l.label+' '+fmt(l.values.at(-1)));item.style.color=col;legend.append(item)
   }
   c.setLineDash(l.dash||[])
   l.values.slice(start).forEach((v,i)=>{
     if(!Number.isFinite(v))return
     const k=i+start
     if(l.kind==='signal'){
       const key=crossLabel(l),{text,color,size:fontSize}=signalLook(l)
       if(!text)return
       const py=key&&main?(key==='金叉'?y(bars[i].l)+15:y(bars[i].h)-6):main?mainLabelY(bars[i],y(v),y):y(v)
       c.save()
       if(fontSize)c.font=c.font.replace(/\d+px/,fontSize+'px')
       const size=c.measureText(text).width
       c.fillStyle=color||col;c.fillText(text,Math.max(0,Math.min(w-size,x(i)-size/2)),Math.max(11,Math.min(H-2,py)))
       c.restore()
     }else if(['hist','bar','stick'].includes(l.kind)){
       const base=l.base?l.base[k]:0
       if(!Number.isFinite(base))return
       const width=Math.max(1,step*(l.size??7)/10)
       if(l.hollow){c.strokeStyle=col;c.lineWidth=1;c.strokeRect(x(i)-width/2,y(base),width,y(v)-y(base))}
       else stroke(x(i),y(v),x(i),y(base),l.kind==='hist'?(v>=0?up:down):col,width)
     }else if(l.kind==='dots'){c.fillStyle=col;c.fillRect(x(i)-1,y(v)-1,2,2)}
     else if(i&&Number.isFinite(l.values[k-1]))stroke(x(i-1),y(l.values[k-1]),x(i),y(v),col,l.thickness||1.5)
   })
   c.setLineDash([])
 }
}
function hideOptions(){popup.hidden=true;options=[]}
function suggest(manual=false){
 options=completions(draft.value,draft.selectionStart,manual)
 if(!options.length||draft.selectionStart!==draft.selectionEnd)return hideOptions()
 chosen=0
 popup.replaceChildren(...options.map(({key},i)=>{
   const b=el('button',functions[key][0]?key+'('+functions[key][0]+')':key,i?'':'on')
   b.append(el('span',functions[key][1]))
   b.onmousedown=e=>e.preventDefault()
   b.onclick=()=>insert(i)
   return b
 }))
 popup.hidden=false;popup.scrollTop=0
 const top=10+24*draft.value.slice(0,draft.selectionStart).split('\n').length-draft.scrollTop
 popup.style.top=Math.max(0,Math.min(top,$('#codeBox').clientHeight-popup.offsetHeight))+'px'
}
function insert(i){
 const {start,key}=options[i],end=draft.selectionStart
 const field=!functions[key][0]
 const add=field||draft.value[end]==='('?key:key+'()'
 draft.setRangeText(add,start,end,'end')
 const pos=start+key.length+(field?0:1)
 draft.focus();draft.setSelectionRange(pos,pos)
 hideOptions();input(false)
}
function input(auto){
 colorize();clearTimeout(debounce)
 if(auto&&!composing)suggest()
 else hideOptions()
 clean.hidden=true;issue=null
 $('#validation').textContent='校验中…';error.textContent='';flag(0)
 debounce=setTimeout(validate,200)
}
function sync(){
 hideOptions();clearTimeout(debounce)
 draft.scrollTop=draft.scrollLeft=0
 $('#clear').disabled=!formulas[editing]
 if(modal.open){colorize();validate()}
}
function open(){
 snapshot=rows.slice()
 $('#edSymbol').textContent=stock.name+' · '+({D:'日线',W:'周线',M:'月线'}[mode]||mode+' 分钟')
 $('#libSearch').value='';shelf();sync()
 draft.focus({preventScroll:true});draft.setSelectionRange(0,0);caret()
}
const marker=el('div','')
marker.id='badLine';marker.hidden=true;$('#sourceBox').prepend(marker)
new MutationObserver(()=>{error.hidden=!error.textContent;if(error.textContent)$('#validation').textContent=''}).observe(error,{childList:true})
error.onclick=()=>{
 if(retryReference){validate();return}
 if(!bad)return
 const a=draft.value.split('\n'),pos=a.slice(0,bad-1).join('\n').length+(bad>1?1:0)
 const start=issue?.position??pos
 draft.focus();draft.setSelectionRange(start,start+(issue?.length||a[bad-1]?.length||0));draft.scrollTop=Math.max(0,24*(bad-3))
}
draft.onscroll=()=>{scroll();flag(bad)}
draft.oninput=e=>input(e.inputType==='insertText')
draft.oncompositionstart=()=>{composing=true;hideOptions()}
draft.oncompositionend=()=>{composing=false;input(false)}
draft.onselect=draft.onkeyup=caret
draft.onclick=()=>{caret();hideOptions()}
draft.onkeydown=e=>{
 if(e.isComposing||composing)return
 if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();$('#apply').click();return}
 if(e.ctrlKey&&e.code==='Space'){e.preventDefault();suggest(true);return}
 if(popup.hidden||!options.length)return
 if(['ArrowDown','ArrowUp','Enter','Tab','Escape'].includes(e.key)){
   e.preventDefault()
   if(e.key==='Escape')return hideOptions()
   if(e.key==='Enter'||e.key==='Tab')return insert(chosen)
   popup.children[chosen].classList.remove('on')
   chosen=(chosen+(e.key==='ArrowDown'?1:-1)+options.length)%options.length
   popup.children[chosen].classList.add('on')
   popup.children[chosen].scrollIntoView({block:'nearest'})
 }else if(['ArrowLeft','ArrowRight','End','Home'].includes(e.key))hideOptions()
}
function report(){
 validate()
 const items=inspectCompatibility(draft.value),list=$('#compatItems')
 list.replaceChildren()
 for(const {name,status,desc,start} of items){
   const b=el('button','')
   b.append(el('strong',name),el('span',status),el('small',desc))
   b.dataset.warn=String(status!=='已接入')
   b.dataset.level=status==='已接入'?'ok':status==='未支持'||status==='未来函数'?'error':'warn'
   b.onclick=()=>{$('#compat').close();draft.focus();draft.setSelectionRange(start,start+name.length);caret()}
   list.append(b)
 }
 const reasons=items.filter(x=>x.status!=='已接入')
 const detail=issue?issue.message:$('#validation').textContent
 $('#compatSummary').textContent='引用 '+items.length+' 项 · 需核对 '+reasons.length+' 项 · '+[...new Set(items.map(i=>i.status))].map(s=>s+' '+items.filter(i=>i.status===s).length).join(' / ')+' · '+detail
 let usage='图表校验通过。选股、预警和回测需要单一数值条件。',useState='ok'
 if(issue){usage='当前公式无法通过图表校验。请先修正报错。';useState='error'}
 else if(output.length===1&&output[0].kind==='line'){
   try{
     compile(draft.value,snapshot,{analytical:true})
     usage='当前样本可计算单一数值条件。选股、预警和回测按非零命中，请核对输出及目标数据源。'
   }catch(e){usage='图表可用，条件分析受限：'+e.message;useState='warn'}
 }
 $('#compatUse').textContent=usage
 $('#compatUse').dataset.state=useState
 $('#compatFix').onclick=()=>{
   if(!confirm('将公式复制到 AI 修复窗口。点击生成后会把源码发送给所选服务，请先移除私密信息。'))return
   $('#compat').close()
   globalThis.repairFormula(draft.value,detail,source=>{draft.value=source;sync()})
 }
 $('#compat').showModal()
}
$('#compatOpen').onclick=report
$('#compatClose').onclick=()=>$('#compat').close()
$('#fnMenu').onclick=()=>{draft.focus();suggest(true)}
$('#libSearch').oninput=shelf
$('#importText').onclick=()=>$('#txt').click()
$('#cancelEdit').onclick=()=>modal.close()
modal.addEventListener('pointerdown',e=>{if(!popup.contains(e.target))hideOptions()})
modal.addEventListener('close',()=>{clearTimeout(debounce);hideOptions()})
const resize=new ResizeObserver(()=>{if(modal.open){scroll();preview()}})
resize.observe(canvas);resize.observe(draft)
const importDialog=$('#formulaFiles'),importRows=$('#formulaFileList')
let readBatch=0
$('#closeFiles').onclick=()=>importDialog.close()
$('#txt').onchange=async event=>{
 const files=[...event.target.files],batch=++readBatch,original=draft.value,pane=editing
 event.target.value=''
 if(!files.length)return
 if(files.length>50){error.textContent='每次最多选择 50 个文件';return}
 const entries=[]
 for(const file of files){
   try{
     if(file.size>4*1024*1024)throw Error('文件超过 4 MB')
     entries.push({...inspectFormula(file.name,new Uint8Array(await file.arrayBuffer())),file:file.name})
   }catch(e){entries.push({file:file.name,error:e.message})}
 }
 if(batch!==readBatch||!modal.open||pane!==editing||original!==draft.value)return
 function loadText(item,source){
   draft.value=source
   if(item.family)entryName.value=item.name
   if(importDialog.open)importDialog.close()
   sync()
 }
 if(entries.length===1&&entries[0].source&&!/\.tn6$/i.test(entries[0].file)){
   loadText(entries[0],entries[0].source);return
 }
 importRows.replaceChildren()
 for(const item of entries){
   const line=el('div',null,'fileLine'),label=el('div')
   label.append(el('strong',item.file))
   line.append(label)
   let source=item.source,info=item.error||'公式文本'
   if(item.family){
     const same=entries.filter(x=>x.source&&x.name===item.name)
     const saved=library.filter(x=>x.name===item.name)
     info='TN6 · 文件头 '+item.family+' · '+item.size+' 字节 · '
     if(same.length===1){source=same[0].source;info+='同名文本 '+same[0].file}
     else if(!same.length&&saved.length===1){source=saved[0].source;info+='同名本地指标'}
     else info+='待补源码'
   }
   label.append(el('small',info))
   if(!item.error){
     const btn=el('button',source?'载入编辑器':'补充源码')
     btn.onclick=()=>{
       if(source)loadText(item,source)
       else{
         const area=$('#fileSource')
         area.hidden=false;area.value='';area.placeholder='为 '+item.file+' 粘贴可读公式源码'
         $('#useSource').hidden=false
         $('#useSource').onclick=()=>{if(area.value.trim())loadText(item,area.value)}
         area.focus()
       }
     }
     line.append(btn)
   }
   importRows.append(line)
 }
 $('#fileSource').hidden=$('#useSource').hidden=true
 importDialog.showModal()
}
globalThis.formulaUI={open,shelf,sync}
})()
