;(function(){
const groups=['趋势','震荡与动量','成交量与资金','波动率与通道']
const catalog=[
 ['MA','简单移动平均线',20,'收盘价的算术平均值。'],
 ['EMA','指数移动平均线',21,'近期收盘权重更高，平滑系数为 2/(N+1)。'],
 ['WMA','加权移动平均线',20,'收盘价按从旧到新 1 至 N 线性加权。'],
 ['SMA','平滑移动平均线',14,'通达信 SMA，当前收盘权重为 1/N。'],
 ['DEMA','双指数移动平均线',20,'两倍 EMA 减去二次 EMA。'],
 ['TEMA','三重指数移动平均线',20,'三倍一阶减三倍二阶，再加三阶 EMA。'],
 ['HMA','赫尔移动平均线',16,'用根号周期的 WMA 平滑短、长加权均线的差值。'],
 ['MACD','指数平滑异同移动平均线',12,'快慢 EMA 之差为 DIF。DEA 平滑 DIF，柱体为两线差值的两倍。','慢线',26,'信号',9],
 ['DMI','趋向指标',14,'用平滑的方向运动和真实波幅计算正负 DI 及 ADX。'],
 ['ADX','平均趋向指数',14,'平滑方向运动的相对差值，衡量趋势强度。'],
 ['RSI','相对强弱指数',14,'上涨幅度占涨跌总幅度的比例，采用 Wilder 平滑。'],
 ['KDJ','随机指标',9,'收盘在高低区间中的位置经两次递推平滑，J 为 3K−2D。','K 平滑',3,'D 平滑',3],
 ['Stochastic','随机震荡指标',14,'快 K 为区间位置百分比，D 为 K 的简单均线。','D 周期',3],
 ['CCI','顺势指标',20,'典型价偏离均值的距离除以 0.015 倍平均绝对偏差。'],
 ['WR','威廉指标',14,'收盘相对区间最高价的位置，范围为 −100 至 0。'],
 ['ROC','变动率',12,'相对 N 根前收盘的涨跌百分比。'],
 ['MOM','动量指标',10,'当前收盘减去 N 根前的收盘价。'],
 ['TRIX','三重指数平滑指标',12,'收盘价三次 EMA 后的单期变化率，单位为百分比。'],
 ['Stoch RSI','随机 RSI',14,'计算 RSI 在最近区间的位置，范围为 0 至 100。','区间',14],
 ['BIAS','乖离率',6,'收盘价相对均线的偏离百分比。'],
 ['VOL','成交量',0,'每根 K 线的成交量，以柱状图显示。'],
 ['VMA','成交量均线',5,'平均每根 K 线的成交量。'],
 ['OBV','能量潮',0,'收涨时加成交量，收跌时减成交量，从零累计。'],
 ['VWAP','成交量加权平均价',0,'典型价按成交量加权。分钟线按所在市场交易日重置，其他周期从数据起点累计。'],
 ['MFI','资金流量指数',14,'按典型价涨跌划分正负资金流，计算正向占比。'],
 ['CMF','蔡金资金流量',20,'区间内按收盘位置加权的成交量占总量的比例。'],
 ['PVT','价量趋势',0,'累计单期收益率乘以成交量。'],
 ['A/D','累积派发线',0,'用收盘在高低区间的位置对成交量加权并累计。'],
 ['RVOL','相对成交量',20,'本根成交量除以前 N 根均量，不含当前根。'],
 ['EOM','简易波动指标',14,'中间价变化乘振幅，除以亿股为单位的成交量，再取均值。'],
 ['BOLL','布林带',20,'收盘均线上下各偏移指定倍数的总体标准差。','倍数',2],
 ['ATR','平均真实波幅',14,'对真实波幅做 Wilder 平滑，首根按最高减最低。'],
 ['KC','肯特纳通道',20,'收盘 EMA 上下各偏移指定倍数的 ATR。','倍数',2,'ATR 周期',10],
 ['DC','唐奇安通道',20,'含当前根的区间最高、最低及中间价。'],
 ['SuperTrend','超级趋势',10,'以 ATR 构造跟踪带，收盘突破跟踪带时反转。','倍数',3],
 ['SAR','抛物线转向指标',0,'随趋势极值加速移动的转向点。步长与上限按百分数输入。','步长 %',2,'上限 %',20],
 ['STD','标准差',20,'收盘价的总体标准差。'],
 ['HV','历史波动率',20,'对数收益的样本标准差乘年化系数平方根，单位为百分比。分钟线按常规时段估算。'],
 ['BBW','布林带宽度',20,'布林带宽度占中轨的百分比。','倍数',2],
 ['%B','布林带百分比',20,'收盘在布林带内的相对位置，下轨为 0，上轨为 1。','倍数',2]
].map(([id,name,n,desc,a,b,c,d],i)=>({id,name,desc,group:groups[Math.floor(i/10)],
 main:i<7||[23,30,32,33,34,35].includes(i),params:[['周期',n],[a,b],[c,d]].filter(x=>x[1])}))
const finite=Number.isFinite
function roll(x,n,f){
 return x.map((_,i)=>{
   if(i<n-1)return null
   const w=x.slice(i+1-n,i+1)
   return w.every(finite)?f(w):null
 })
}
const sum=w=>w.reduce((a,b)=>a+b,0),mean=w=>sum(w)/w.length
// Keep the original summation order, without allocating a slice per bar.
function windowStats(x,n,kind,year){
 const out=new Array(x.length).fill(null)
 for(let i=n-1;i<x.length;i++){
   const start=i+1-n
   let total=0
   for(let j=start;j<=i;j++){
     const v=x[j]
     if(!finite(v)){total=NaN;break}
     total+=kind==='wma'?v*(j-start+1):v
   }
   if(Number.isNaN(total))continue
   if(kind==='wma'){out[i]=total*2/(n*(n+1));continue}
   const a=total/n
   if(kind==='avg'){out[i]=a;continue}
   let deviation=0
   for(let j=start;j<=i;j++){
     const diff=x[j]-a
     deviation+=kind==='cci'?Math.abs(diff):diff*diff
   }
   if(kind==='cci')out[i]=deviation?(x[i]-a)/(.015*(deviation/n)):0
   else if(kind==='hv')out[i]=100*Math.sqrt(year*deviation/(n-1))
   else out[i]=Math.sqrt(deviation/n)
 }
 return out
}
const avg=(x,n)=>windowStats(x,n,'avg')
const wma=(x,n)=>windowStats(x,n,'wma')
// Monotonic queue of candidate indices. Missing data restarts warm-up.
function extremes(x,n,max){
 const out=new Array(x.length).fill(null),queue=new Int32Array(x.length)
 let head=0,tail=0,valid=0
 for(let i=0;i<x.length;i++){
   const v=x[i]
   if(!finite(v)){head=tail=valid=0;continue}
   if(head<tail&&queue[head]<=i-n)head++
   while(head<tail&&(max?x[queue[tail-1]]<=v:x[queue[tail-1]]>=v))tail--
   queue[tail++]=i
   if(++valid>=n)out[i]=x[queue[head]]
 }
 return out
}
function smooth(x,n,seed=false){
 let prev=null,total=0,count=0
 return x.map(v=>{
   if(!finite(v)){prev=null;total=count=0;return null}
   if(prev===null){
     if(!seed)return prev=v
     total+=v
     return ++count<n?null:prev=total/n
   }
   return prev+=(v-prev)/n
 })
}
function validate(id,p){
 const def=catalog.find(x=>x.id===id)
 if(!def||!Array.isArray(p)||p.length!==def.params.length)throw Error('指标参数不完整')
 def.params.forEach(([key],i)=>{
   const v=p[i],factor=key==='倍数'||key.endsWith('%')
   if(!finite(v)||v<=0||v>(factor?100:500)||(!factor&&!Number.isInteger(v)))throw Error(key+(factor?'须大于 0 且不超过 100':'须为 1 至 500 的整数'))
 })
 if(id==='MACD'&&p[0]>=p[1])throw Error('快线周期必须小于慢线周期')
 if(id==='SAR'&&p[0]>p[1])throw Error('步长不能超过上限')
 if(id==='HV'&&p[0]<2)throw Error('历史波动率至少需要 2 期')
 return def
}
// Keep scalar state immediately before the live bar, never retain a previous series.
const checkpoints=new WeakMap()
function checkpoint(line,state){
 checkpoints.set(line,state)
 return line
}
function compute(id,p,bars,mode='D',columns={}){
 validate(id,p)
 const [n,m,k]=p
 const C=columns.C??=new Array(bars.length),H=columns.H??=new Array(bars.length)
 const L=columns.L??=new Array(bars.length),V=columns.V??=new Array(bars.length)
 if(!columns.ready){
   for(let i=0;i<bars.length;i++){
     const bar=bars[i]
     C[i]=bar.c;H[i]=bar.h;L[i]=bar.l;V[i]=bar.v
   }
   columns.ready=true
 }
 const map=f=>{
   const out=new Array(C.length)
   for(let i=0;i<C.length;i++)out[i]=f(i,C[i])
   return out
 }
 function average(volume=false){
   const key=(volume?'vma':'ma')+n
   if(!columns[key]){
     const state={}
     columns[key]=checkpoint(market.sma(volume?V:C,n,state),state)
   }
   return columns[key]
 }
 const mid=i=>(H[i]+L[i])/2
 const tp=()=>map((i,c)=>(H[i]+L[i]+c)/3)
 const atr=t=>smooth(map((i,c)=>Math.max(H[i],C[i-1]??c)-Math.min(L[i],C[i-1]??c)),t,true)
 const ema=(x,t=n)=>market.ema(x,t)
 const one=(values,label=id,kind='line')=>[{values,label,kind}]
 const trio=(a,b,c)=>[...one(a,id),...one(b,id+'↑'),...one(c,id+'↓')]
 const low=(x,t)=>extremes(x,t,false),high=(x,t)=>extremes(x,t,true)
 function position(x,l,h,t){
   const lo=low(l,t),hi=high(h,t)
   return x.map((v,i)=>lo[i]==null?null:hi[i]===lo[i]?50:100*(v-lo[i])/(hi[i]-lo[i]))
 }
 switch(id){
 case 'MA':return one(average())
 case 'EMA':return one(ema(C))
 case 'WMA':return one(wma(C,n))
 case 'SMA':return one(smooth(C,n))
 case 'DEMA':case 'TEMA':{
   const a=ema(C),b=ema(a),c=ema(b)
   return one(map(i=>id==='DEMA'?2*a[i]-b[i]:3*(a[i]-b[i])+c[i]))
 }
 case 'HMA':{
   const a=wma(C,Math.max(1,Math.floor(n/2))),b=wma(C,n)
   return one(wma(map(i=>b[i]==null?null:2*a[i]-b[i]),Math.round(Math.sqrt(n))))
 }
 case 'MACD':{
   const a=ema(C),b=ema(C,m),dif=map(i=>a[i]-b[i]),dea=ema(dif,k)
   checkpoint(dif,{fast:a.at(-2),slow:b.at(-2)})
   return [...one(dif,'DIF'),...one(dea,'DEA'),...one(map(i=>2*(dif[i]-dea[i])),id,'hist')]
 }
 case 'DMI':case 'ADX':{
   const range=atr(n)
   function di(sign){
     return smooth(map(i=>{
       const a=H[i]-H[i-1],b=L[i-1]-L[i]
       return sign>0?a>b&&a>0?a:0:b>a&&b>0?b:0
     }),n,true).map((v,i)=>v==null?null:range[i]?100*v/range[i]:0)
   }
   const a=di(1),b=di(-1)
   const adx=one(smooth(map(i=>a[i]==null?null:a[i]+b[i]?100*Math.abs(a[i]-b[i])/(a[i]+b[i]):0),n,true),'ADX')
   return id==='ADX'?adx:[...one(a,'+DI'),...one(b,'−DI'),...adx]
 }
 case 'RSI':{
   const state={}
   return one(checkpoint(market.rsi(C,n,state),state))
 }
 case 'KDJ':case 'WR':case 'Stochastic':{
   const r=position(C,L,H,n)
   if(id==='WR')return one(r.map(v=>v==null?null:v-100))
   if(id==='Stochastic')return [...one(r,'%K'),...one(avg(r,m),'%D')]
   const a=smooth(r,m),b=smooth(a,k)
   return [...one(a,'K'),...one(b,'D'),...one(map(i=>a[i]==null?null:3*a[i]-2*b[i]),'J')]
 }
 case 'CCI':return one(windowStats(tp(),n,'cci'))
 case 'ROC':return one(map((i,c)=>C[i-n]?100*(c/C[i-n]-1):null))
 case 'MOM':return one(map((i,c)=>i<n?null:c-C[i-n]))
 case 'TRIX':{
   const a=ema(ema(ema(C)))
   return one(map(i=>a[i-1]?100*(a[i]/a[i-1]-1):null))
 }
 case 'Stoch RSI':{const r=market.rsi(C,n);return one(position(r,r,r,m))}
 case 'BIAS':return one(market.sma(C,n).map((v,i)=>v?100*(C[i]/v-1):null))
 case 'VOL':return one(V.slice(),id,'bar')
 case 'VMA':return one(average(true))
 case 'VWAP':{
   let amt=0,vol=0
   return one(tp().map((v,i)=>{
     if(Number.isInteger(mode)&&bars[i].date.slice(0,10)!==bars[i-1]?.date.slice(0,10))amt=vol=0
     amt+=v*V[i];vol+=V[i]
     return vol?amt/vol:null
   }))
 }
 case 'MFI':{
   const t=tp()
   return one(roll(map(i=>i?Math.sign(t[i]-t[i-1])*V[i]*t[i]:null),n,w=>{
     const total=sum(w.map(Math.abs))
     return total?100*sum(w.filter(x=>x>0))/total:50
   }))
 }
 case 'OBV':case 'PVT':case 'CMF':case 'A/D':{
   let acc=0
   const flow=map((i,c)=>{
     if(id==='OBV')return i?Math.sign(c-C[i-1])*V[i]:0
     if(id==='PVT')return C[i-1]?V[i]*(c/C[i-1]-1):0
     return H[i]===L[i]?0:V[i]*(c-mid(i))*2/(H[i]-L[i])
   })
   if(id!=='CMF')return one(flow.map(x=>acc+=x))
   const vol=roll(V,n,sum)
   return one(roll(flow,n,sum).map((x,i)=>vol[i]?x/vol[i]:null))
 }
 case 'RVOL':{const a=average(true);return one(checkpoint(map(i=>a[i-1]?V[i]/a[i-1]:null),checkpoints.get(a)))}
 case 'EOM':return one(avg(map(i=>i&&V[i]?(mid(i)-mid(i-1))*(H[i]-L[i])*1e8/V[i]:null),n))
 case 'ATR':return one(atr(n))
 case 'DC':{const a=high(H,n),b=low(L,n);return trio(map(i=>a[i]==null?null:(a[i]+b[i])/2),a,b)}
 case 'HV':{
   const year=mode==='W'?52:mode==='M'?12:Number.isInteger(mode)?252*Math.ceil((globalThis.chinaMarket?240:390)/mode):252
   return one(windowStats(map((i,c)=>c>0&&C[i-1]>0?Math.log(c/C[i-1]):null),n,'hv',year))
 }
 case 'SAR':{
   let rising,point,extreme,step=n/100
   return one(map(i=>{
     if(!i)return null
     if(i===1){rising=C[1]>=C[0];extreme=rising?Math.max(H[0],H[1]):Math.min(L[0],L[1]);return point=rising?Math.min(L[0],L[1]):Math.max(H[0],H[1])}
     point+=step*(extreme-point)
     point=rising?Math.min(point,L[i-1],L[i-2]):Math.max(point,H[i-1],H[i-2])
     if(rising?L[i]<point:H[i]>point){
       point=rising?Math.max(extreme,H[i]):Math.min(extreme,L[i])
       rising=!rising;step=n/100;extreme=rising?H[i]:L[i]
     }else if(rising?H[i]>extreme:L[i]<extreme){
       extreme=rising?H[i]:L[i];step=Math.min(m/100,step+n/100)
     }
     return point
   }),id,'dots')
 }
 case 'SuperTrend':{
   let upper,lower,bull=false
   return one(atr(n).map((v,i)=>{
     if(v==null)return null
     const a=mid(i)+m*v,b=mid(i)-m*v
     upper=upper==null||a<upper||C[i-1]>upper?a:upper
     lower=lower==null||b>lower||C[i-1]<lower?b:lower
     bull=bull?C[i]>=lower:C[i]>upper
     return bull?lower:upper
   }))
 }
 default:{
   const dist=id==='KC'?atr(k):(columns['std'+n]??=windowStats(C,n,'std'))
   if(id==='STD')return one(dist)
   const center=id==='KC'?ema(C):average()
   if(id==='BBW')return one(checkpoint(map(i=>center[i]?200*m*dist[i]/center[i]:null),checkpoints.get(center)))
   if(id==='%B')return one(checkpoint(map((i,c)=>dist[i]?0.5+(c-center[i])/(2*m*dist[i]):null),checkpoints.get(center)))
   const band=sign=>map(i=>dist[i]==null?null:center[i]+sign*m*dist[i])
   return trio(center,band(1),band(-1))
 }
 }
}
const palette=['#ffbf62','#55dcca','#a792ff','#60abff','#fc819f','#c4d86b']
const recipes=[
 ['趋势跟踪','EMA:20 EMA:50 EMA:200 MACD'],
 ['日内交易','VWAP EMA:9 EMA:21 RVOL'],
 ['超买超卖','RSI KDJ BOLL'],
 ['突破观察','DC ATR VOL'],
 ['多周期均线','MA:5 MA:10 MA:20 MA:60 MA:120 MA:250'],
 ['经典技术分析','MA:5 MA:20 MACD KDJ VOL']
]
function preset(index,base){
 const [name,list]=recipes[index]
 let next=0
 const active=list.split(' ').filter(s=>s!=='VOL').map((s,i)=>{
   const [id,period]=s.split(':')
   const def=catalog.find(d=>d.id===id)
   const p=period?[+period]:def.params.map(x=>x[1])
   validate(id,p)
   return {id,p,panel:def.main?'main':['sub','sub2','sub3'][next++],width:1.5,style:0,color:palette[i]}
 })
 return {name,active,base:base.map(x=>({...x,on:false})),formulas:{main:'',sub:'',sub2:'',sub3:''},
   panes:{vol:list.split(' ').includes('VOL')?'':'hide'}}
}
// Save the undo point before replacing chart settings. Roll back a partially written layout.
function persist(storage,changes){
 const before=[]
 try{
   for(const [key,value] of Object.entries(changes)){
     const old=storage.getItem(key)
     storage.setItem(key,JSON.stringify(value))
     before.push([key,old])
   }
 }catch(e){
   for(const [key,value] of before.reverse()){
     if(value===null)storage.removeItem(key)
     else storage.setItem(key,value)
   }
   throw Error('本地保存失败，请检查浏览器存储空间')
 }
}
function named(list,name,snapshot,index=-1){
 name=name.trim()
 if(!name||name.length>30)throw Error('请输入 1 至 30 个字符的模板名称')
 if(list.some((x,i)=>i!==index&&x.name===name))throw Error('模板名称已存在，请换一个名称')
 const result=list.slice()
 result[index<0?result.length:index]={...structuredClone(snapshot),name}
 return result
}
// Retain one pass. Copy input fields because live feeds also edit bars in place.
function createStudyCache(){
 // Private input columns double as the input to compute(). Never expose them as outputs.
 const D=[],O=[],H=[],L=[],C=[],V=[]
 let mode,last
 return (bars,period)=>{
   const start=D.length-1
   let valid=period===mode&&start>0&&bars.length>=D.length
   let i=0
   if(valid)for(;i<D.length;i++){
     const bar=bars[i]
     if(D[i]!==bar.date||C[i]!==bar.c||V[i]!==bar.v||O[i]!==bar.o||H[i]!==bar.h||L[i]!==bar.l)break
   }
   valid=valid&&i>=start
   const unchanged=valid&&i===bars.length
   if(!unchanged){
     D.length=O.length=H.length=L.length=C.length=V.length=bars.length
     for(;i<bars.length;i++){
       const bar=bars[i]
       D[i]=bar.date;O[i]=bar.o;H[i]=bar.h;L[i]=bar.l;C[i]=bar.c;V[i]=bar.v
     }
   }
   const pass=new Map()
   pass.columns={C,H,L,V,ready:true}
   if(last){delete last.previous;delete last.columns}
   if(valid){pass.previous=last;pass.start=start;pass.unchanged=unchanged}
   mode=period
   last=pass
   return pass
 }
}
const bounded=new Set('WMA HMA WR Stochastic ROC MOM CCI VOL MFI CMF EOM DC STD HV'.split(' '))
function updateTail(id,p,bars,period,old,start){
 const [n,m,k]=p
 // Append or replace without mutating older snapshots used by chart layers.
 const copy=()=>old.map(line=>({...line,values:line.values.slice()}))
 const state=checkpoints.get(old[0].values)
 if(id==='RSI'&&finite(state?.u)&&finite(state.d)){
   let {u,d}=state
   const out=copy(),values=out[0].values
   for(let i=start;i<bars.length;i++){
     if(i===bars.length-1)checkpoint(values,{u,d})
     const v=bars[i].c-bars[i-1].c,k=i<=n?1:(n-1)/n
     u=u*k+Math.max(v,0);d=d*k+Math.max(-v,0)
     values[i]=i<n?null:u+d===0?50:100*u/(u+d)
   }
   return out
 }
 if(['ATR','OBV','PVT','A/D'].includes(id)){
   let acc=old[0].values[start-1]
   if(!finite(acc))return
   const out=copy()
   for(let i=start;i<bars.length;i++){
     const {c,h,l,v}=bars[i],prev=bars[i-1].c
     if(id==='ATR')acc+=(Math.max(h,prev??c)-Math.min(l,prev??c)-acc)/n
     else if(id==='OBV')acc+=Math.sign(c-prev)*v
     else if(id==='PVT')acc+=prev?v*(c/prev-1):0
     else acc+=h===l?0:v*(c-(h+l)/2)*2/(h-l)
     if(!finite(acc))return
     out[0].values[i]=acc
   }
   return out
 }
 if(id==='MACD'&&state){
   let {fast,slow}=state,dea=old[1].values[start-1]
   const out=copy()
   for(let i=start;i<bars.length;i++){
     if(i===bars.length-1)checkpoint(out[0].values,{fast,slow})
     fast+=(bars[i].c-fast)*2/(n+1)
     slow+=(bars[i].c-slow)*2/(m+1)
     const dif=fast-slow
     dea+=(dif-dea)*2/(k+1)
     out[0].values[i]=dif;out[1].values[i]=dea;out[2].values[i]=2*(dif-dea)
   }
   return out
 }
 if(id==='KDJ'&&start>=n&&bars.length-start<=32){
   let a=old[0].values[start-1],b=old[1].values[start-1]
   if(!finite(a)||!finite(b))return
   const out=copy()
   for(let i=start;i<bars.length;i++){
     let lo=Infinity,hi=-Infinity
     for(let j=i+1-n;j<=i;j++){
       if(!finite(bars[j].l)||!finite(bars[j].h))return
       lo=Math.min(lo,bars[j].l);hi=Math.max(hi,bars[j].h)
     }
     const r=hi===lo?50:100*(bars[i].c-lo)/(hi-lo)
     if(!finite(r))return
     a+=(r-a)/m;b+=(a-b)/k
     out[0].values[i]=a;out[1].values[i]=b;out[2].values[i]=3*a-2*b
   }
   return out
 }
 if(state&&finite(state.sum)&&bars.length-start<=32){
   const volume=id==='VMA'||id==='RVOL'
   const out=copy()
   let sum=state.sum
   for(let i=start;i<bars.length;i++){
     if(i===bars.length-1)checkpoint(out[0].values,{sum})
     const prior=i>=n?sum/n:null
     sum+=volume?bars[i].v:bars[i].c
     if(i>=n)sum-=volume?bars[i-n].v:bars[i-n].c
     const center=i>=n-1?sum/n:null
     if(id==='RVOL')out[0].values[i]=prior?bars[i].v/prior:null
     else if(id==='MA'||id==='VMA')out[0].values[i]=center
     else{
       // STD recomputes its window mean. The rolling center can differ by a few ulps.
       const dist=center===null?null:windowStats(bars.slice(i+1-n,i+1).map(b=>b.c),n,'std')[n-1]
       if(id==='BBW')out[0].values[i]=center?200*m*dist/center:null
       else if(id==='%B')out[0].values[i]=dist?0.5+(bars[i].c-center)/(2*m*dist):null
       else{
         out[0].values[i]=center
         out[1].values[i]=dist===null?null:center+m*dist
         out[2].values[i]=dist===null?null:center-m*dist
       }
     }
   }
   return out
 }
 if(id==='EMA'||id==='SMA'){
   let prev=old[0].values[start-1]
   if(!finite(prev))return
   const values=old[0].values.slice()
   for(let i=start;i<bars.length;i++){
     const diff=bars[i].c-prev
     prev+=id==='EMA'?diff*2/(n+1):diff/n
     values[i]=prev
   }
   return [{...old[0],values}]
 }
 if(!bounded.has(id))return
 // HMA and Stochastic need both the inner and outer windows warmed up.
 const offset=Math.max(0,start-2*(n||1)-(m||0)-2)
 const tail=compute(id,p,bars.slice(offset),period)
 return tail.map((line,i)=>{
   const values=old[i].values.slice()
   for(let j=start;j<bars.length;j++)values[j]=line.values[j-offset]
   return {...line,values}
 })
}
const verifiedPrefixes=new WeakMap(),displayCache=new WeakMap()
function calculated(id,p,bars,period,cache){
 const key=JSON.stringify([id,p,period])
 if(!cache)return compute(id,p,bars,period)
 if(!cache.has(key)){
   const old=cache.previous?.get(key)
   const updated=cache.unchanged?old:old&&updateTail(id,p,bars,period,old,cache.start)
   // Only skip validation for the exact prefix copied from a clean, immutable output.
   if(updated&&updated!==old){
     updated.forEach((line,i)=>{
       const prior=old[i].values
       if(displayCache.get(prior)===prior)verifiedPrefixes.set(line.values,cache.start)
     })
   }
   cache.set(key,updated??compute(id,p,bars,period,cache.columns??={}))
 }
 return cache.get(key)
}
function linkFor(id='RSI',params){
 const def=catalog.find(d=>d.id===id)
 const a={id,p:params??def.params.map(x=>x[1]),line:0}
 const close={id:'close'}
 const threshold={id:'level',value:({RSI:30,MFI:20,WR:-80,'Stoch RSI':20,RVOL:1.5,ADX:25,'%B':.2})[id]??0}
 if(['MACD','KDJ','Stochastic','DMI'].includes(id))return [a,structuredClone({...a,line:1})]
 if(def.main)return [close,a]
 return [a,threshold]
}
function linkPair(link,bars,period='D',cache=new Map()){
 if(!Array.isArray(link)||link.length!==2)throw Error('请选择两项比较对象')
 const sides=link.map((x,index)=>{
   if(x.id==='close')return {name:'收盘价',values:bars.map(r=>r.c)}
   if(x.id==='level'){
     if(!index||!Number.isFinite(x.value))throw Error('请输入有效的比较数值')
     return {name:String(x.value),values:bars.map(()=>x.value)}
   }
   const out=calculated(x.id,x.p,bars,period,cache)
   if(!Number.isInteger(x.line)||!out[x.line])throw Error('请选择有效的指标输出线')
   const line=out[x.line]
   const band=['BOLL','DC','KC'].includes(x.id)
   const suffix=band?[' 中轨',' 上轨',' 下轨'][x.line]:line.label===x.id?(x.id==='MACD'?' 柱体':''):' '+line.label
   return {name:x.id+(x.p.length?'('+x.p.join('/')+')':'')+suffix,values:line.values}
 })
 if(sides[0].name===sides[1].name)throw Error('两侧完全相同，请更换指标、参数或输出线')
 return sides
}
const api={createStudyCache,calculated,beginPass:createStudyCache(),linkFor,linkPair,catalog,groups,compute,validate,formula,recipes,preset,persist,named}
if(typeof module!=='undefined'){module.exports=api;return}
globalThis.indicatorHub=api
if(typeof document==='undefined')return
const key='watchdesk.indicators.v1',lookup=id=>catalog.find(d=>d.id===id)

let active=[],stars=[],recent=[],category='全部指标',selected=catalog[0],edit=-1
function valid(x){
 try{return validate(x.id,x.p)&&paneKeys.includes(x.panel)&&/^#[a-f0-9]{6}$/i.test(x.color)&&[1,1.5,2,3,4].includes(x.width)&&[0,1,2].includes(x.style)}
 catch{return false}
}
try{
 const data=JSON.parse(localStorage.getItem(key))
 active=data.active.filter(valid).slice(0,24)
 stars=data.stars.filter(lookup)
 recent=data.recent.filter(lookup)
}catch{}
// Chart lines are read-only. Only allocate a sanitized copy for invalid samples.
function displayValues(values){
 const prior=displayCache.get(values)
 if(prior)return prior
 let result=values
 const cleanPrefix=verifiedPrefixes.get(values)??0
 for(let i=cleanPrefix;i<values.length;i++){
   const v=values[i]
   if(v===null||finite(v))continue
   if(result===values)result=values.slice()
   result[i]=null
 }
 displayCache.set(values,result)
 return result
}
api.series=(bars,period,cache=new Map())=>active.flatMap(x=>{
 if(x.hidden)return []
 const series=calculated(x.id,x.p,bars,period,cache)

 return series.map((l,i)=>({...l,values:displayValues(l.values),hub:true,panel:x.panel,
   label:l.label+(x.p.length?'('+x.p.join(',')+')':''),color:i?palette[(palette.indexOf(x.color)+i+palette.length+1)%palette.length]:x.color,
   thickness:x.width,dash:[[],[6,4],[2,3]][x.style]}))
})
function formula(id,[n,m,k]){
 const simple={MA:'MA(C,'+n+')',EMA:'EMA(C,'+n+')',SMA:'SMA(C,'+n+',1)',VMA:'MA(V,'+n+')',VOL:'V',RVOL:'V/REF(MA(V,'+n+'),1)',ROC:'(C/REF(C,'+n+')-1)*100',MOM:'C-REF(C,'+n+')',BIAS:'(C/MA(C,'+n+')-1)*100'}
 if(simple[id])return '指标:'+simple[id]+';'
 if(id==='MACD')return 'DIF:EMA(C,'+n+')-EMA(C,'+m+');\nDEA:EMA(DIF,'+k+');\nMACD:2*(DIF-DEA),COLORSTICK;'
 if(id==='DC')return '高值:=HHV(H,'+n+');低值:=LLV(L,'+n+');中轨:(高值+低值)/2;上轨:高值;下轨:低值;'
 if(id==='KDJ'||id==='Stochastic'||id==='WR'){
   const r='低:=LLV(L,'+n+');差:=HHV(H,'+n+')-低;R:=IF(差=0,50,(C-低)/差*100);'
   return r+(id==='KDJ'?'K:SMA(R,'+m+',1);D:SMA(K,'+k+',1);J:3*K-2*D;':id==='WR'?'WR:R-100;':'K:R;D:MA(K,'+m+');')
 }
 return ''
}
const dialog=$('#indicatorDialog'),notice=$('#hubNotice')
function save(){
 try{localStorage.setItem(key,JSON.stringify({active,stars,recent}))}
 catch{notice.textContent='浏览器存储不可用，更改仅在本页生效'}
}
function el(tag,text,cls){
 const e=document.createElement(tag)
 e.textContent=text
 if(cls)e.className=cls
 return e
}
function button(text,fn,title){
 const b=el('button',text);b.onclick=fn
 if(title){b.title=title;b.setAttribute('aria-label',title)}
 return b
}
function chooseCategory(name){
 category=name;$('#hubPane').value='';$('#hubList').scrollTop=0;$('#hubQuery').value='';notice.textContent=''
 render()
 const first=results()[0]
 if(first)pick(first.d,first.index)
}
function results(){
 const q=$('#hubQuery').value.trim().toLowerCase()
 const list=category==='已添加'?active.map((x,index)=>({d:lookup(x.id),index})):
 (category==='最近使用'?recent.map(lookup):catalog.filter(d=>category==='全部指标'||d.group===category||category==='我的收藏'&&stars.includes(d.id))).map(d=>({d,index:-1}))
 const pane=$('#hubPane').value
 return list.filter(({d,index})=>{
   const main=index<0?d.main:active[index].panel==='main'
   return (!pane||pane===(main?'main':'sub'))&&[d.id+d.name+d.group+d.desc,...[d.name,d.group,d.desc].map(i18n.t)].join(' ').toLowerCase().includes(q)
 })
}
function render(){
 const cats=$('#hubCats'),list=$('#hubList')
 cats.replaceChildren()
 for(const name of ['全部指标','我的收藏','最近使用','已添加',...groups]){
   const count=name==='已添加'?active.length:name==='我的收藏'?stars.length:name==='最近使用'?recent.length:name==='全部指标'?catalog.length:catalog.filter(d=>d.group===name).length
   const b=button(name,()=>{
     const keyboard=b.matches(':focus-visible')
     chooseCategory(name)
     // Rendering replaces the category buttons, so reveal the new selection.
     const tab=cats.querySelector('button.on')
     if(keyboard)tab?.focus({preventScroll:true})
     tab?.scrollIntoView({block:'nearest',inline:'nearest'})
   },name==='已添加'?'通过指标中心添加的扩展指标；默认 MA / EMA / RSI 请在「基础指标设置」中调整':'')
   b.append(el('small',count));b.classList.toggle('on',category===name);b.setAttribute('aria-pressed',String(category===name));cats.append(b)
 }
 list.replaceChildren()
 const items=results()
 const filter=$('#hubPane').value,query=$('#hubQuery').value.trim().toLowerCase()
 const notices=['全部指标','已添加'].includes(category)?formulaNotices.filter(({name,pane,notes})=>
   (!filter||filter===(pane==='main'?'main':'sub'))&&[name,...notes].join(' ').toLowerCase().includes(query)):[]
 for(const {name,notes} of notices){
   const box=el('details'),summary=el('summary')
   box.className='formulaNotice'
   summary.title=notes.join('\n')
   summary.append(el('strong',name),el('span','⚠'))
   box.append(summary)
   for(const note of notes)box.append(el('div',note))
   list.append(box)
 }
 $('#hubCount').textContent=items.length+' 项'+(notices.length?' · 公式提示 '+notices.length:'')
 $('#hubDetail').hidden=!items.length
 if(!items.length&&!notices.length)list.append(el('p',category==='已添加'&&!active.length?'还没有通过指标中心添加扩展指标。图表默认自带的基础指标（MA / EMA / RSI / VOL 等）可在右上角「基础指标设置」中调整。':'暂无匹配指标'))
 for(const {d,index} of items){
   const x=active[index],row=el('div','','hubItem')
   row.classList.toggle('chosen',selected===d&&index===edit)
   const favorite=stars.includes(d.id)
   const star=button(favorite?'★':'☆',()=>{
     stars=favorite?stars.filter(id=>id!==d.id):[d.id,...stars];save()
     if(category==='我的收藏')chooseCategory(category);else render()
   },(favorite?'取消收藏 ':'收藏 ')+d.id)
   star.className=favorite?'starred':''
   const info=button('',()=>pick(d,index))
   info.append(el('b',d.id+(x?.p.length?' '+x.p.join('/') :'')),el('span',d.name))
   const tag=el('small',x?paneName(x.panel):d.main?'主图':'副图')
   row.append(star,info,tag)
   if(x){
     row.append(button(x.hidden?'显示':'隐藏',()=>{x.hidden=!x.hidden;update(x);render()}),button('删除',()=>{
       active.splice(index,1);update();chooseCategory('已添加')
     },'删除 '+d.id))
   }else{
     const add=button('添加',()=>{pick(d,-1);apply()},'添加 '+d.id)
     add.className='hubAdd'
     row.append(add)
   }
   list.append(row)
 }
}
function params(){return Array.from($('#hubParams').querySelectorAll('input'),e=>Number(e.value))}
function preview(){
 const src=formula(selected.id,params())
 $('#hubFormula').hidden=!src;$('#hubCode').value=src
}
function pick(d,index=-1){
 selected=d;edit=index;notice.textContent='';$('#hubDetail').scrollTop=0
 const item=active[index]
 $('#hubName').textContent=d.id+' · '+d.name
 $('#hubDesc').textContent=d.desc
 const fields=$('#hubParams');fields.replaceChildren()
 d.params.forEach(([key,value],i)=>{
   const label=el('label',d.id==='MACD'&&!i?'快线':key)
   const input=el('input','');input.type='number';input.step='any';input.value=item?.p[i]??value
   input.oninput=preview;label.append(input);fields.append(label)
 })
 const target=$('#hubTarget');target.replaceChildren()
 const empty=paneKeys.slice(1).find(k=>!formulas[k]&&!active.some(x=>x.panel===k))
 for(const k of paneKeys){
   if(k==='main'&&d.id==='MACD')continue
   const used=k!=='main'&&(formulas[k]||active.some((x,i)=>i!==index&&x.panel===k))
   target.add(new Option(paneName(k)+(used?' · 叠加':''),k))
 }
 if(!empty&&!d.main&&!item)target.add(new Option('选择叠加位置',''))
 target.value=d.id==='MACD'&&item?.panel==='main'?empty||'':item?.panel??(d.main?'main':empty||'')
 $('#hubColor').value=item?.color??palette[active.length%palette.length]
 $('#hubWidth').value=item?.width??1.5
 $('#hubStyle').value=item?.style??0
 $('#hubStyle').disabled=d.id==='SAR'||d.id==='VOL'
 $('#hubApply').textContent=item?'保存修改':'添加到图表'
 preview();render()
}
function update(x){
 save()
 if(x&&!x.hidden)dashboard.reopen(x.panel)
 recalculate();draw()
}
function apply(){
 try{
   const p=params(),id=selected.id
   validate(id,p)
   if(edit<0&&active.length>=24)throw Error('最多添加 24 个指标，请先移除不需要的指标')
   const panel=$('#hubTarget').value
   if(!panel)throw Error('三个副图均已使用，请选择叠加位置或移除旧指标')
   const x={id,p,panel,color:$('#hubColor').value,width:+$('#hubWidth').value,style:+$('#hubStyle').value}
   if(edit<0)active.push(x);else active[edit]=x
   recent=[id,...recent.filter(v=>v!==id)].slice(0,12)
   pick(selected,edit)
   notice.textContent='已更新 '+paneName(panel)+' · '+id
   update(x)
 }catch(e){notice.textContent=e.message}
}
function hubView(combined){
 dialog.querySelector('.hubBody').hidden=combined
 $('#hubQuery').hidden=combined
 $('#combos').hidden=!combined
 $('#hubBrowse').setAttribute('aria-pressed',String(!combined))
 $('#hubCombos').setAttribute('aria-pressed',String(combined))
 dialog.scrollTop=0
}
$('#hubBrowse').onclick=()=>{hubView(false);$('#hubQuery').focus()}
api.open=panel=>{
 hubView(false)
 dialog.showModal()
 chooseCategory(panel?'已添加':'全部指标')
 if(panel){
   const i=active.findIndex(x=>x.panel===panel)
   if(i>=0)pick(lookup(active[i].id),i)
 }else if(!(typeof matchMedia==='function'&&matchMedia('(max-width:720px)').matches))$('#hubQuery').focus()
}
$('#settings').onclick=()=>api.open()
$('#hubClose').onclick=()=>dialog.close()
// Opens on top, so that closing the settings returns to the indicator center.
$('#hubClassic').onclick=()=>studyOptions()
$('#hubPane').onchange=()=>{
 $('#hubList').scrollTop=0
 const first=results()[0]
 if(first)pick(first.d,first.index);else render()
}
$('#hubQuery').oninput=()=>{
 $('#hubList').scrollTop=0
 if(category!=='已添加')category='全部指标'
 const first=results()[0]
 if(first)pick(first.d,first.index);else render()
}
$('#hubApply').onclick=apply
function linkEditor(container){
 const summary=el('div','','linkSummary')
 function side(index){
   const group=el('div','','linkSide'),head=el('div','','linkHead')
   const title=index?'对比 B':'指标 A'
   const source=el('select',''),line=el('select',''),inputs=el('div','','linkInputs')
   source.setAttribute('aria-label',title);line.setAttribute('aria-label',title+' 输出线')
   if(index)source.add(new Option('固定数值','level'))
   source.add(new Option('收盘价','close'))
   for(const name of groups){
     const g=el('optgroup','');g.label=name
     for(const d of catalog.filter(x=>x.group===name))g.append(new Option(d.id+' · '+d.name,d.id))
     source.append(g)
   }
   head.append(el('strong',title),source,line)
   group.append(head,inputs);container.append(group)
   function input(key,v){
     const label=el('label',key),field=el('input','')
     field.type='number';field.step='any';field.value=v
     field.setAttribute('aria-label',title+' '+key)
     label.append(field);inputs.append(label)
   }
   function fill(x){
     source.value=x.id
     inputs.replaceChildren();line.replaceChildren()
     if(x.id==='level')input('数值',x.value)
     const def=lookup(x.id)
     if(def){
       def.params.forEach(([key,v],i)=>input(def.id==='MACD'&&!i?'快线':key,x.p?.[i]??v))
       const outputs=compute(x.id,def.params.map(x=>x[1]),[])
       outputs.forEach((l,i)=>line.add(new Option(['BOLL','DC','KC'].includes(x.id)?['中轨','上轨','下轨'][i]:x.id==='MACD'&&i===2?'柱体':l.label,i)))
       line.value=x.line??0
     }
     line.hidden=line.options.length<2
     inputs.hidden=!inputs.children.length
   }
   source.onchange=()=>{fill({id:source.value,value:0});previewLink()}
   function read(){
     const p=Array.from(inputs.querySelectorAll('input'),f=>f.valueAsNumber)
     const id=source.value
     return id==='close'?{id}:id==='level'?{id,value:p[0]}:{id,p,line:+line.value}
   }
   return {read,fill}
 }
 const sides=[side(0),side(1)]
 container.append(summary)
 const read=()=>sides.map(s=>s.read())
 function previewLink(){
   try{
     summary.textContent=linkPair(read(),[]).map(s=>s.name).join(' 穿越 ')
     summary.classList.remove('invalid')
   }catch(e){summary.textContent=e.message;summary.classList.add('invalid')}
 }
 container.oninput=previewLink
 const fill=pair=>{sides.forEach((s,i)=>s.fill(pair[i]));previewLink()}
 fill(linkFor())
 return {read,fill}
}
api.chartLink=linkEditor($('#chartLink'))
api.alarmLink=linkEditor($('#alarmLink'))
function fromIndicator(alarm){
 try{
   const p=params()
   validate(selected.id,p)
   const pair=linkFor(selected.id,p)
   if(alarm&&replay)throw Error('请退出回放再创建预警')
   dialog.close()
   if(alarm){
     api.alarmLink.fill(pair)
     $('#kind').value='linked'
     $('#alarmBtn').click()
   }else{
     $('#rulesButton').click()
     api.chartLink.fill(pair)
     const select=$('#signalForm').elements.namedItem('type')
     select.value='LINK'
     select.dispatchEvent(new Event('input',{bubbles:true}))
   }
 }catch(e){notice.textContent=e.message}
}
$('#linkSignal').onclick=()=>fromIndicator(false)
$('#linkAlarm').onclick=()=>fromIndicator(true)
if(active.length||signals.active()){recalculate();draw()}
$('#hubCopy').onclick=async()=>{
 const code=$('#hubCode')
 try{await navigator.clipboard.writeText(code.value);notice.textContent='公式已复制'}
 catch{code.select();notice.textContent='请按 Ctrl+C 复制'}
}

const templateKey='watchdesk.templates.v1',undoKey='watchdesk.previousChart.v1'
const combos=$('#combos'),message=$('#comboStatus'),nameField=$('#templateName')
let library=[],undo=null,renaming=-1
function checked(s){
 return s&&typeof s.name==='string'&&Array.isArray(s.active)&&s.active.length<=24&&s.active.every(valid)&&
   Array.isArray(s.base)&&s.base.length===defs.length&&s.base.every(b=>Number.isInteger(b.n)&&b.n>=2&&b.n<=250&&
   typeof b.on==='boolean'&&/^#[0-9a-f]{6}$/i.test(b.color)&&[1,1.5,2,3,4].includes(b.width))&&
   validLayers(s.formulas||{})&&paneKeys.every(k=>typeof s.formulas?.[k]==='string')&&s.panes&&typeof s.panes==='object'
}
try{
 const saved=JSON.parse(localStorage.getItem(templateKey))
 if(Array.isArray(saved))library=saved.filter(checked)
 const prev=JSON.parse(localStorage.getItem(undoKey))
 if(checked(prev))undo=prev
}catch{}
function snapshot(){
 return structuredClone({name:'切换前',active,formulas,panes:dashboard.capturePanes(),
   base:defs.map((d,i)=>({n:d[1],on:d[2],color:colors[i],width:studyWidths[i]}))})
}
function summary(s){
 const names=s.base.flatMap((b,i)=>b.on?[defs[i][0]+b.n]:[])
 for(const x of s.active)names.push(x.id+(x.p.length?' '+x.p.join('/'):'')+(x.hidden?'（隐藏）':''))
 if(!['hide','close'].includes(s.panes.vol))names.push('VOL')
 const count=paneKeys.filter(k=>s.formulas[k]).length+(s.formulas.layers?.length||0)
 if(count)names.push('通达信 × '+count)
 return names.join(' · ')||'仅 K 线'
}
function attempt(fn){
 message.textContent=''
 try{fn()}catch(e){message.textContent=e.message}
}
globalThis.layoutStudies={snapshot,checked,summary,apply:applyStudies}
function switchTo(source){attempt(()=>applyStudies(source))}
function applyStudies(source){
   if(!checked(source))throw Error('模板内容不完整')
   const s=structuredClone(source),before=snapshot()
   const layout=JSON.parse(localStorage.getItem('wd5.layout')||'{}')
   layout.indicators=s.base.map(b=>[b.n,b.on])
   persist(localStorage,{
     [undoKey]:before,[key]:{active:s.active,stars,recent},
     'watchdesk.formulas.v3':s.formulas,'wd6.studies':s.base.map(({color,width})=>({color,width})),
     'wd5.layout':layout,wd85:dashboard.withPanes(s.panes)
   })
   undo=before
   active=s.active;formulas=s.formulas
   s.base.forEach((b,i)=>{defs[i][1]=b.n;defs[i][2]=b.on;colors[i]=b.color;studyWidths[i]=b.width})
   dashboard.restorePanes(s.panes)
   recalculate();draw()

   if(dialog.open)dialog.close()
}
function commit(list,text){
 persist(localStorage,{[templateKey]:list})
 library=list;resetName();showCombos();message.textContent=text
}
function resetName(){
 renaming=-1;nameField.value=''
 $('#saveCombo').textContent='保存当前图表'
 $('#cancelRename').hidden=true
}
function showCombos(){
 const now=snapshot()
 $('#comboNow').textContent=summary(now)
 $('#undoCombo').disabled=!undo
 $('#undoCombo').title=undo?summary(undo):'还没有可恢复的配置'
 const cards=$('#presetCards'),mine=$('#personalCards')
 cards.replaceChildren();mine.replaceChildren()
 recipes.forEach((_,i)=>{
   const s=preset(i,now.base),card=button('',()=>switchTo(s),'应用'+s.name)
   card.append(el('strong',s.name),el('span',summary(s)))
   cards.append(card)
 })
 for(const [i,s] of library.entries()){
   const row=el('div','','personalRow'),apply=button('',()=>switchTo(s),'应用模板 '+s.name)
   apply.append(i18n.own(el('strong',s.name)),el('span',summary(s)))
   row.append(apply,button('更新',()=>attempt(()=>{
     if(confirm('用当前图表覆盖「'+s.name+'」？'))commit(named(library,s.name,snapshot(),i),'模板已更新')
   })),button('改名',()=>{
     renaming=i;nameField.value=s.name;nameField.select();$('#saveCombo').textContent='确认改名';$('#cancelRename').hidden=false
   }),button('删除',()=>attempt(()=>{
     if(confirm('删除个人模板「'+s.name+'」？'))commit(library.filter((_,j)=>j!==i),'模板已删除')
   })))
   mine.append(row)
 }
 if(!library.length)mine.append(el('p','保存后，可在这里一键切换自己的指标组合。'))
}
function openCombos(){
 if(!dialog.open)api.open()
 hubView(true);resetName();message.textContent='';showCombos();combos.scrollTop=0
 $('#hubCombos').focus()
}
$('#hubCombos').onclick=$('#quickCombos').onclick=openCombos

$('#undoCombo').onclick=()=>{if(undo)switchTo(undo)}
$('#cancelRename').onclick=resetName
$('#saveCombo').onclick=()=>attempt(()=>{
 const rename=renaming>=0
 commit(named(library,nameField.value,rename?library[renaming]:snapshot(),renaming),rename?'名称已更新':'已保存当前图表')
})
nameField.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('#saveCombo').click()}}
})()
