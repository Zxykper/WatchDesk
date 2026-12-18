;(function(){
const zones=['水上金叉','水下金叉','水上死叉','水下死叉']
const key='watchdesk.signals.v1'
function defaults(){
 return {type:'legacy',fast:5,slow:20,short:12,long:26,smooth:9,n:9,k:3,d:3,
  split:false,zones:[...zones],confirm:false,unique:false,volume:false,days:5,multiple:1,
  trend:false,period:60,macd:false,kdj:false,
  code:'快:=MA(C,5);\n慢:=MA(C,20);\n金叉:CROSS(快,慢);\n死叉:CROSS(慢,快);'}
}
const validPeriod=n=>Number.isInteger(n)&&n>=1&&n<=500
function validate(c){
 if(!['legacy','MA','EMA','MACD','KDJ','TDX','LINK'].includes(c.type)||!Array.isArray(c.zones)||c.zones.some(x=>!zones.includes(x)))throw Error('信号设置无效')
 for(const k of ['fast','slow','short','long','smooth','n','k','d','days','period'])
   if(!validPeriod(c[k]))throw Error('周期须为 1 至 500 的整数')
 if(c.fast>=c.slow||c.short>=c.long)throw Error('快线周期必须小于慢线周期')
 if(!Number.isFinite(c.multiple)||c.multiple<=0||c.multiple>100)throw Error('量能倍数须大于 0 且不超过 100')
 return c
}
function load(){
 try{return validate({...defaults(),...JSON.parse(localStorage.getItem(key))})}catch{return defaults()}
}
function linked(){
 return typeof module!=='undefined'?require('./indicators'):globalThis.indicatorHub
}
function title(c){
 if(c.type==='LINK')return linked().linkPair(c.link,[]).map(s=>s.name).join(' 穿越 ')
 const ma=c.type==='legacy'?'MA':c.type
 if(ma==='MACD')return 'MACD '+[c.short,c.long,c.smooth].join('/')+(c.split?' · 零轴':'')
 if(ma==='KDJ')return 'KDJ '+[c.n,c.k,c.d].join('/')
 return ma==='TDX'?'通达信 · 自定义':ma+' '+c.fast+'/'+c.slow
}
function classify(a,b,x,y,split){
 if(![a,b,x,y].every(Number.isFinite))return ''
 const side=a<=b&&x>y?'金叉':a>=b&&x<y?'死叉':''
 if(!side||!split)return side
 return x>0&&y>0?'水上'+side:x<0&&y<0?'水下'+side:''
}
function evaluate(c,bars,period='D',cache){
 validate(c)
 const pair=src=>tdx(src,bars).map(l=>l.values)
 const mac=c.type==='MACD'||c.macd?pair('DIF:EMA(C,'+c.short+')-EMA(C,'+c.long+');DEA:EMA(DIF,'+c.smooth+');'):null
 const kd=c.type==='KDJ'||c.kdj?pair('低:=LLV(L,'+c.n+');差:=HHV(H,'+c.n+')-低;RSV:=IF(差=0,50,(C-低)/差*100);K:SMA(RSV,'+c.k+',1);D:SMA(K,'+c.d+',1);'):null
 let lines
 if(c.type==='LINK'){
   lines=linked().linkPair(c.link,bars,period,cache).map(s=>s.values)
 }else if(c.type==='TDX'){
   const out=tdx(c.code,bars,{analytical:true})
   if(out.length!==2||out.some(l=>l.kind!=='line'))throw Error('请依次输出金叉和死叉两个条件，辅助变量用 :=')
   lines=out.map(l=>l.values)
 }else{
   const fn=c.type==='EMA'?'EMA':'MA'
   lines=c.type==='MACD'?mac:c.type==='KDJ'?kd:pair('快:'+fn+'(C,'+c.fast+');慢:'+fn+'(C,'+c.slow+');')
 }
 const [a,b]=lines,split=c.type==='MACD'&&c.split
 const vol=c.volume&&pair('量:REF(MA(V,'+c.days+'),1);')[0]
 const trend=c.trend&&pair('线:MA(C,'+c.period+');')[0]
 let last=''
 return bars.map((r,i)=>{
   if(c.confirm&&i===bars.length-1)return ''
   let name=classify(a[i-1],b[i-1],a[i],b[i],split)
   if(c.type==='TDX')name=!!a[i]===!!b[i]?'':a[i]?'金叉':'死叉'
   if(!name||(split&&!c.zones.includes(name)))return ''
   const side=name.slice(-2),sign=side==='金叉'?1:-1
   const aligned=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&(x-y)*sign>0
   if(vol&&(!Number.isFinite(vol[i])||!(r.v>vol[i]*c.multiple)))return ''
   if(trend&&!aligned(r.c,trend[i]))return ''
   if([mac,kd].some(p=>p&&!aligned(p[0][i],p[1][i])))return ''
   if(c.unique&&last===side)return ''
   last=side
   return name
 })
}
function markers(c,bars,period,cache){
 if(c.type==='LINK'&&!linked())return []
 const names=evaluate(c,bars,period,cache)
 return (c.type==='MACD'&&c.split?zones:['金叉','死叉']).map(text=>{
   const direction=text.slice(-2),up=direction==='金叉'
   return {kind:'signal',panel:'main',custom:true,direction,text,source:title(c),color:up?'#ffda55':'#74c5ff',
    values:bars.map((r,i)=>names[i]===text?(up?r.l:r.h):null)}
 })
}
function alertHit(rule,bars){
 const c=rule.config,i=bars.length-(c.confirm?2:1)
 if(i<0)return
 const name=evaluate(c,bars,rule.period)[i],stamp=bars[i].date
 const before=rule.previous
 if(!before||before.stamp!==stamp)rule.previous={stamp,seen:[]}
 if(!name||rule.previous.seen.includes(name)||(rule.direction&&!name.endsWith(rule.direction)))return
 rule.previous.seen.push(name)
 if(before)return stamp+' · '+(c.type==='LINK'?(name==='金叉'?'上穿':'下穿'):name)+(c.confirm?' · 已确认':' · 待确认')
}
// Daily watchlist: count only the latest crossing per stock in five bars.
function dailySummary(c,bars){
 const mean=n=>bars.slice(-n).reduce((sum,b)=>sum+b.c,0)/n
 let trend='数据不足'
 if(bars.length>=20){
   const a=mean(5),b=mean(10),d=mean(20)
   trend=a>b&&b>d?'多头排列':a<b&&b<d?'空头排列':'均线交错'
 }
 const recent=evaluate(c,bars).slice(-5)
 const i=recent.findLastIndex(Boolean)
 return {trend,signal:recent[i]||'',date:i<0?'':bars.at(i-recent.length).date}
}
let current=load()
const api={dailySummary,defaults,load,validate,title,classify,evaluate,markers,alertHit,active:()=>current.type!=='legacy',
 snapshot:()=>current.type==='legacy'?{...defaults(),type:'MA'}:structuredClone(current)}
if(typeof module!=='undefined'){module.exports=api;return}
globalThis.signals=api
if(typeof document==='undefined')return
document.addEventListener('DOMContentLoaded',()=>{
 const dlg=$('#signalConfig'),form=$('#signalForm'),field=k=>form.elements.namedItem(k)
 const error=$('#signalError')
 function read(){
   const c=defaults()
   for(const k in c){
     const el=field(k)
     if(k==='zones')c.zones=zones.filter(x=>field(x).checked)
     else c[k]=typeof c[k]==='boolean'?el.checked:typeof c[k]==='number'?Number(el.value):el.value
   }
   if(c.type==='LINK')c.link=indicatorHub.chartLink.read()
   return c
 }
 function change(){
   const c=read(),type=c.type
   for(const el of form.querySelectorAll('[data-types]'))el.hidden=!el.dataset.types.split(' ').includes(type)
   $('#crossFilters').hidden=type==='legacy'
   $('#zoneChoices').hidden=!c.split
   $('#zoneWarning').hidden=!c.split||!!c.zones.length
   $('#macParams').hidden=type!=='MACD'&&(!c.macd||type==='legacy')
   $('#kdParams').hidden=type!=='KDJ'&&(!c.kdj||type==='legacy')
   error.textContent=''
 }
 function fill(c){
   indicatorHub.chartLink.fill(c.link||indicatorHub.linkFor())
   for(const k in defaults()){
     if(k==='zones')for(const x of zones)field(x).checked=c.zones.includes(x)
     else if(typeof c[k]==='boolean')field(k).checked=c[k]
     else field(k).value=c[k]
   }
   change()
 }
 form.oninput=change
 $('#rulesButton').onclick=()=>{fill(current);dlg.showModal()}
 $('#signalReset').onclick=()=>fill(defaults())
 $('#signalCancel').onclick=()=>dlg.close()
 const signalClose=$('#signalClose')
 if(signalClose)signalClose.onclick=()=>dlg.close()
 $('#signalFile').onchange=async e=>{
   const file=e.target.files[0]
   if(!file)return
   try{
     if(file.size>65536)throw Error('公式文件不能超过 64 KB')
     const data=await file.arrayBuffer()
     try{field('code').value=new TextDecoder('utf-8',{fatal:true}).decode(data)}
     catch{field('code').value=new TextDecoder('gb18030').decode(data)}
     change()
   }catch(err){error.textContent=err.message}
   e.target.value=''
 }
 function badge(){
   $('#rulesButton').classList.toggle('on',api.active())
   $('#rulesButton').title=api.active()?title(current):'沿用图表公式'
 }
 form.onsubmit=e=>{
   e.preventDefault()
   const c=read()
   const fallback=defaults()
   // Discard invalid drafts from hidden sections when switching indicators.
   if(!['MA','EMA'].includes(c.type)&&(!(c.fast<c.slow)||![c.fast,c.slow].every(validPeriod))){
     c.fast=fallback.fast;c.slow=fallback.slow
   }
   if($('#macParams').hidden&&(!(c.short<c.long)||![c.short,c.long,c.smooth].every(validPeriod))){
     c.short=fallback.short;c.long=fallback.long;c.smooth=fallback.smooth
   }
   if($('#kdParams').hidden)for(const k of ['n','k','d'])if(!validPeriod(c[k]))c[k]=fallback[k]
   if(c.type==='legacy')Object.assign(c,{days:fallback.days,period:fallback.period,multiple:fallback.multiple})
   try{
     evaluate(c,rows.length?rows:[{o:1,h:1,l:1,c:1,v:1}])
     localStorage.setItem(key,JSON.stringify(c))
   }catch(err){error.textContent=err.message;return}
   current=c;badge();dlg.close();recalculate();draw()
 }
 badge()
})
})()
