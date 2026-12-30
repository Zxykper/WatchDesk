(() => {
const palette = {LIMAGENTA:'#ff80ff',LIGREEN:'#90ee90',LIRED:'#ff8080',RED:'#ff627b',GREEN:'#36cf9b',BLUE:'#629aff',CYAN:'#5ce1ef',
  YELLOW:'#ffcc60',WHITE:'#edf3fc',MAGENTA:'#ed89eb',GRAY:'#97a3b4',BLACK:'#000000'}
const rank = new Map(Object.entries({OR:1,'||':1,AND:2,'&&':2,'=':3,'==':3,'<>':3,'!=':3,
  '>':3,'<':3,'>=':3,'<=':3,'+':4,'-':4,'*':5,'/':5}))
const operations = new Map(Object.entries({
  '+':(x,y)=>x+y,'-':(x,y)=>x-y,'*':(x,y)=>x*y,'/':(x,y)=>x/y,
  '=':(x,y)=>x===y,'==':(x,y)=>x===y,'<>':(x,y)=>x!==y,'!=':(x,y)=>x!==y,
  '<':(x,y)=>x<y,'>':(x,y)=>x>y,'<=':(x,y)=>x<=y,'>=':(x,y)=>x>=y,
  AND:(x,y)=>!!x&&!!y,OR:(x,y)=>!!x||!!y,'&&':(x,y)=>!!x&&!!y,'||':(x,y)=>!!x||!!y,
  MAX:Math.max,MIN:Math.min
}))
function combine(op,a,b){
  const f=operations.get(op)
  const out=new Array(a.length)
  for(let i=0;i<a.length;i++){
    if(a[i]==null||b[i]==null){out[i]=null;continue}
    const value=Number(f(a[i],b[i]))
    out[i]=Number.isFinite(value)?value:null
  }
  return out
}
// One pass per series. Extremes use a monotone queue of source indices.
function rolling(fn,a,n){
 const high=fn.startsWith('HHV'),extreme=high||fn.startsWith('LLV')
 const out=new Array(a.length)
 let missing=-1
 if(extreme){
   // Keep the nearest tied extreme. Read its age directly, without a price-to-index map.
   const age=fn.endsWith('BARS'),capacity=Math.min(n||a.length,a.length)
   const queue=new Uint32Array(capacity)
   let head=0,tail=0
   for(let i=0;i<a.length;i++){
     const start=n?i+1-n:0,v=a[i]
     if(head<tail&&queue[head%capacity]<start)head++
     if(v==null)missing=i
     else{
       while(tail>head){
         const prev=a[queue[(tail-1)%capacity]]
         if(high?v<prev:v>prev)break
         tail--
       }
       queue[tail++%capacity]=i
     }
     const j=queue[head%capacity]
     out[i]=start<=missing?null:age?i-j:a[j]
   }
   return out
 }
 const count=fn==='COUNT',mean=fn==='MA'
 let sum=0
 for(let i=0;i<a.length;i++){
   const v=a[i]
   if(v==null)missing=i
   else sum+=count?Number(!!v):v
   if(n&&i>=n){
     const prev=a[i-n]
     if(prev!=null)sum-=count?Number(!!prev):prev
   }
   out[i]=(n?i+1-n:0)<=missing||!Number.isFinite(sum)?null:mean?sum/n:sum
 }
 return out
}
// Only arrays created by literal() can skip the variable-period scan.
const fixedLiterals=new WeakSet(),nonPriceSeries=new WeakSet(),priceSeries=new WeakSet()
function constant(a,low=0,high=10000){
  const n=a[0]
  if(Number.isInteger(n)&&n>=low&&n<=high){
    if(fixedLiterals.has(a))return n
    let i=1
    while(i<a.length&&a[i]===n)i++
    if(i===a.length)return n
  }
  throw Error('参数必须是 '+low+'–'+high+' 之间的固定整数')
}
// Window lengths can grow again, so keep all prefix candidates, including older highs.
function variableWindow(fn,a,period){
 const high=fn.startsWith('HHV'),extreme=high||fn.startsWith('LLV')
 const stack=[],sums=[0]
 let missing=-1
 return a.map((v,i)=>{
   if(!Number.isFinite(v))missing=i
   if(extreme){
     if(Number.isFinite(v)){
       while(stack.length&&(high?a[stack.at(-1)]<=v:a[stack.at(-1)]>=v))stack.pop()
       stack.push(i)
     }
   }else sums.push(sums[i]+((fn==='EVERY'||fn==='EXIST')?Number(!!v):Number.isFinite(v)?v:0))
   const n=period[i]
   if(n==null)return null
   if(!Number.isInteger(n)||n<0||(!n&&(fn==='MA'||fn==='EVERY')))throw Error(fn+' 周期无效，请使用整数')
   const start=n?i+1-n:0
   if(start<=missing)return null
   if(extreme){
     let lo=0,hi=stack.length
     while(lo<hi){
       const mid=(lo+hi)>>1
       if(stack[mid]<start)lo=mid+1
       else hi=mid
     }
     return fn.endsWith('BARS')?i-stack[lo]:a[stack[lo]]
   }
   const sum=sums[i+1]-sums[start]
   return fn==='EXIST'?Number(sum>0):fn==='EVERY'?Number(sum===n):fn==='MA'?sum/n:sum
 })
}
// Rolling statistics on prefixes. A missing observation invalidates only its window.
function statistics(fn,x,y,period){
 const paired=fn==='RELATE'||fn==='COVAR'
 const sums=[0],squares=[0],products=[0],other=[0],otherSq=[0]
 let lastMissing=-1,work=0
 const base=x.find(Number.isFinite)??0,offset=paired?y.find(Number.isFinite)??0:0
 return x.map((value,i)=>{
   const valid=Number.isFinite(value)&&(!paired||Number.isFinite(y[i]))
   if(!valid)lastMissing=i
   const a=valid?value-base:0,b=paired?(valid?y[i]-offset:0):i
   sums.push(sums[i]+a);squares.push(squares[i]+a*a);products.push(products[i]+a*b)
   if(paired){other.push(other[i]+b);otherSq.push(otherSq[i]+b*b)}
   const n=period[i]
   if(n==null)return null
   if(!Number.isInteger(n)||n<1)throw Error(fn+' 周期必须为正整数')
   const end=i+1,start=end-n
   if(start<=lastMissing)return null
   const total=sums[end]-sums[start],mean=total/n
   const xx=Math.max(0,squares[end]-squares[start]-total*mean)
   if(fn==='DEVSQ')return xx
   if(fn==='AVEDEV'){
     if((work+=n)>10000000)throw Error('AVEDEV 计算量过大，请缩短周期')
     let sum=0
     for(let j=start;j<end;j++)sum+=Math.abs(x[j]-base-mean)
     return sum/n
   }
   if(n===1)return null
   const sy=paired?other[end]-other[start]:n*(start+i)/2
   const xy=products[end]-products[start]-mean*sy
   if(fn==='COVAR')return xy/n
   if(fn==='RELATE'){
     const yy=otherSq[end]-otherSq[start]-sy*sy/n
     return xx>0&&yy>0?Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))):null
   }
   const slope=12*xy/(n*(n*n-1))
   return fn==='SLOPE'?slope:base+mean+slope*(n-1)/2
 })
}
// Rolling order statistics. Coordinate compression keeps ranks logarithmic
// even for expanding windows. Equal values are ordered newest first.
function orderSeries(fn,args){
 const [a,b,c,d]=args,rankOnly=fn==='HOD'||fn==='LOD'
 const offset=rankOnly?0:constant(b),n=rankOnly?constant(b):constant(c,1)
 const high=fn==='HOD'||fn.startsWith('FINDHIGH')
 const k=rankOnly?0:constant(d,1,n)
 const ids=a.map((_,i)=>i).filter(i=>Number.isFinite(a[i])).sort((i,j)=>(high?a[j]-a[i]:a[i]-a[j])||j-i)
 const pos=new Int32Array(a.length),tree=new Int32Array(ids.length+1)
 ids.forEach((idx,i)=>{pos[idx]=i+1})
 function update(i,delta){
   if(i<0||!pos[i])return
   for(let p=pos[i];p<tree.length;p+=p&-p)tree[p]+=delta
 }
 return a.map((v,i)=>{
   const end=i-offset
   if(end<0)return null
   update(end,1)
   if(n)update(end-n,-1)
   if(rankOnly){
     if(!pos[i])return null
     let rank=0
     for(let p=pos[i];p>0;p-=p&-p)rank+=tree[p]
     return rank
   }
   let p=0,left=k
   for(let bit=2**Math.floor(Math.log2(tree.length));bit>=1;bit=Math.floor(bit/2)){
     const next=p+bit
     if(next<tree.length&&tree[next]<left){left-=tree[next];p=next}
   }
   if(p>=ids.length)return null
   return fn.endsWith('BARS')?i-ids[p]:a[ids[p]]
 })
}
function convertClock(fn,v){
 if(!Number.isInteger(v)||v<0)return null
 if(fn==='SECTOTIME')return v<86400?Math.floor(v/3600)*10000+Math.floor(v/60)%60*100+v%60:null
 if(fn==='TIMETOSEC'){
   const h=Math.floor(v/10000),m=Math.floor(v/100)%100,s=v%100
   return h<24&&m<60&&s<60?h*3600+m*60+s:null
 }
 const base=Date.UTC(1990,11,19)
 if(fn==='DAYTODATE'){
   const date=new Date(base+v*86400000)
   return date.getUTCFullYear()<=9999?+date.toISOString().slice(0,10).replaceAll('-','')-19000000:null
 }
 const y=1900+Math.floor(v/10000),m=Math.floor(v/100)%100,d=v%100
 const t=Date.UTC(y,m-1,d)
 return y<=9999&&t>=base&&m>=1&&m<=12&&d>0&&new Date(t).getUTCDate()===d?(t-base)/86400000:null
}
const extraArity={
 TTFILTER:5,ALIGNRIGHT:1,IFC:3,XMA:2,REFXV:2,BETAEX:3,MULAR:2,REFV:2,NULLIF:2,ISNULL:1,IFNULL:2,IFERROR:2,NVL:2,NZ:2,SGN:1,STRSPACE:1,
 DATETODAY:1,DAYTODATE:1,TIMETOSEC:1,SECTOTIME:1,EXPMEMA:2,AMA:2,STDDEV:2,SUMBARSX:2,
 HOD:2,LOD:2,FINDHIGH:4,FINDLOW:4,FINDHIGHBARS:4,FINDLOWBARS:4,TOPRANGE:1,LOWRANGE:1,HHVLLV:4,
 EXPMA:2,MEMA:2,TMA:3,IFF:3,IFN:3,ISVALID:1,UPDOWN:1,UPNDAY:2,DOWNNDAY:2,NDAY:3,
 EXISTR:3,LAST:3,BARSLASTS:2,BARSSINCEN:2,BETWEEN:3,RANGE:3,MAX6:6,MIN6:6,
 ROUND2:2,MOD:2,ZTPRICE:2,DTPRICE:2,SLOPE:2,FORCAST:2,DEVSQ:2,AVEDEV:2,COVAR:3,RELATE:3
}
function extended(fn,args){
 const [a,b,c]=args
 if(args.length!==extraArity[fn])throw Error(fn+' 需要 '+extraArity[fn]+' 个参数')
 if(fn==='IFC')return a.at(-1)?b:c
 if(fn==='ALIGNRIGHT'){
   const count=a.findLastIndex(v=>v!=null)+1
   return Array(a.length-count).fill(null).concat(a.slice(0,count))
 }
 if(fn==='REFXV'){
   const result=calc('REFX',args)
   for(let i=result.length-2;i>=0;i--)result[i]??=result[i+1]
   return result
 }
 if(fn==='XMA'){
   const ma=calc('MA',args)
   return b.map((n,i)=>n>0?ma[i+Math.floor(n/2)]??null:null)
 }
 if(fn==='BETAEX'){
   const cov=statistics('COVAR',a,b,c),variance=statistics('COVAR',b,b,c)
   return cov.map((v,i)=>v!=null&&variance[i]>0?v/variance[i]:null)
 }
 if(fn==='TTFILTER'){
   const mode=constant(args[4],0,4)
   let position=0
   return a.map((buy,i)=>{
     const action=position===1?(b[i]?2:0):position===-1?(args[3][i]?4:0):buy?1:c[i]?3:0
     if(action)position=action===1?1:action===3?-1:0
     return mode?+(action===mode):action
   })
 }
 if(fn==='REFV'){
   let last=null
   return calc('REF',args).map(v=>v==null?last:(last=v))
 }
 if(fn==='MULAR'){
   const n=constant(b)
   let product=1,zeros=0,valid=0
   return a.map((v,i)=>{
     if(!Number.isFinite(v)){product=1;valid=zeros=0;return null}
     if(n&&valid>=n){
       if(a[i-n]===0)zeros--
       else product/=a[i-n]
     }
     valid++
     if(v===0)zeros++
     else product*=v
     if(valid<n)return null
     return zeros?0:Number.isFinite(product)?product:null
   })
 }
 if(fn==='NULLIF')return a.map((v,i)=>v===b[i]?null:v)
 if(fn==='ISNULL')return a.map(v=>+(v==null))
 if(['IFNULL','IFERROR','NVL','NZ'].includes(fn))return a.map((v,i)=>v??b[i])
 if(fn==='STRSPACE')return a.map(v=>v==null?null:(String(v)+' ').slice(0,256))
 if(fn==='SGN')return calc('SIGN',args)
 if(['DATETODAY','DAYTODATE','TIMETOSEC','SECTOTIME'].includes(fn))return a.map(v=>convertClock(fn,v))
 if(fn==='HOD'||fn==='LOD'||fn.startsWith('FIND'))return orderSeries(fn,args)
 if(fn==='TOPRANGE'||fn==='LOWRANGE'){
   const stack=[]
   return a.map((v,i)=>{
     if(v==null)return null
     while(stack.length&&(fn==='TOPRANGE'?a[stack.at(-1)]<=v:a[stack.at(-1)]>=v))stack.pop()
     const span=i-(stack.at(-1)??-1)
     stack.push(i)
     return span
   })
 }
 if(fn==='HHVLLV'){
   const type=constant(b,0,1),from=constant(c),to=constant(args[3])
   if(from&&from<to)throw Error('HHVLLV 起始周期不能小于结束周期')
   const series=rolling(type?'LLV':'HHV',a,from?from-to+1:0)
   return a.map((_,i)=>i<to?null:series[i-to])
 }
 if(fn==='EXPMEMA'){
   const n=constant(b,1)
   let seen=0
   return calc('EMA',args).map(v=>{seen=v==null?0:seen+1;return seen<n?null:v})
 }
 if(fn==='AMA'){
   if(b.some(v=>v!=null&&(v<0||v>=1)))throw Error('AMA 系数应大于等于 0 且小于 1')
   return calc('DMA',args)
 }
 if(fn==='STDDEV')return calc('STD',args)
 if(fn==='SUMBARSX')return calc('SUMBARS',args)
 if(fn==='EXPMA')return calc('EMA',args)
 if(fn==='MEMA')return calc('SMA',[a,b,a.map(()=>1)])
 if(fn==='TMA'){
   let prev=null
   return a.map((v,i)=>{
     if(v==null||b[i]==null||c[i]==null)return prev=null
     if(b[i]>=1||c[i]>=1)throw Error('TMA 权重必须小于 1')
     return prev=prev==null?v:prev*b[i]+c[i]*v
   })
 }
 if(fn==='IFF'||fn==='IFN')return calc('IF',fn==='IFF'?args:[a,c,b])
 if(fn==='ISVALID')return a.map(v=>Number(Number.isFinite(v)))
 if(fn==='UPDOWN')return a.map((v,i)=>v==null||a[i-1]==null?null:Math.sign(v-a[i-1]))
 if(['UPNDAY','DOWNNDAY','NDAY'].includes(fn)){
   const periods=fn==='NDAY'?c:b
   let streak=0
   return a.map((v,i)=>{
     const ref=fn==='NDAY'?b[i]:a[i-1]
     streak=v!=null&&ref!=null&&(fn==='DOWNNDAY'?v<ref:v>ref)?streak+1:0
     const n=periods[i]
     if(n==null)return null
     if(!Number.isInteger(n)||n<1||n>10000)throw Error(fn+' 周期无效，请使用整数')
     return Number(streak>=n)
   })
 }
 if(fn==='LAST'||fn==='EXISTR'){
   const sums=[0]
   return a.map((v,i)=>{
     sums.push(sums[i]+Number(!!v))
     const from=b[i],to=c[i]
     if(from==null||to==null)return null
     if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>10000||to>10000)throw Error(fn+' 周期无效，请使用整数')
     if(from&&from<to)throw Error(fn+' 起始偏移必须大于或等于结束偏移')
     const start=from?i-from:0,end=i-to+1
     if(start<0||end<=start)return null
     const hits=sums[end]-sums[start]
     return Number(fn==='LAST'?hits===end-start:hits>0)
   })
 }
 if(fn==='BARSLASTS'||fn==='BARSSINCEN'){
   const hits=[],first=fn==='BARSSINCEN'
   let head=0
   return a.map((v,i)=>{
     if(v)hits.push(i)
     if(b[i]==null)return null
     if(!Number.isInteger(b[i])||b[i]<1)throw Error(fn+' 周期必须为正整数')
     if(first){
       if(b[i]>10000)throw Error(fn+' 周期无效，请使用整数')
       // The left edge may move backwards as the period grows.
       let lo=0,hi=hits.length
       while(lo<hi){
         const mid=(lo+hi)>>1
         if(hits[mid]<=i-b[i])lo=mid+1
         else hi=mid
       }
       head=lo
     }
     const hit=hits[first?head:hits.length-b[i]]
     return hit==null?null:i-hit
   })
 }
 if(['SLOPE','FORCAST','DEVSQ','AVEDEV','COVAR','RELATE'].includes(fn))return statistics(fn,a,b,c||b)
 return a.map((v,i)=>{
   if(args.some(x=>!Number.isFinite(x[i])))return null
   const m=b[i]
   if(fn==='BETWEEN')return Number(v>=Math.min(m,c[i])&&v<=Math.max(m,c[i]))
   if(fn==='RANGE')return Number(m<v&&v<c[i])
   if(fn==='MAX6'||fn==='MIN6')return (fn==='MAX6'?Math.max:Math.min)(...args.map(x=>x[i]))
   if(fn==='MOD')return m===0?null:v%m
   if(fn==='ROUND2'){
     if(!Number.isInteger(m)||Math.abs(m)>12)throw Error('ROUND2 小数位必须为 -12 至 12 的整数')
     const scale=10**m
     return Math.sign(v)*Math.round((Math.abs(v)+Number.EPSILON)*scale)/scale
   }
   const price=v*(1+(fn==='ZTPRICE'?m:-m))
   return Math.round(price*100+1e-9)/100
 })
}
const math={REVERSE:x=>-x,FRACPART:x=>x-Math.trunc(x),SIN:Math.sin,COS:Math.cos,TAN:Math.tan,ASIN:Math.asin,ACOS:Math.acos,ATAN:Math.atan,SQRT:Math.sqrt,LN:Math.log,LOG:Math.log10,EXP:Math.exp,INTPART:Math.trunc,ROUND:Math.round,CEILING:Math.ceil,FLOOR:Math.floor,SIGN:Math.sign}
const coreArity={
 ABS:1,NOT:1,BARSNEXT:1,BARSLAST:1,CONST:1,BARSSINCE:1,IF:3,SMA:3,RGB:3,TFILTER:3,DRAWLINE:5,
 MAX:2,MIN:2,CROSS:2,FILTERX:2,REFX:2,FILTER:2,BACKSET:2,REF:2,SUMBARS:2,COUNT:2,
 STRCAT:2,CON2STR:2,EMA:2,MA:2,SUM:2,HHV:2,LLV:2
}
function parabolic(rows,n,step,limit){
 if(step<=0||step>limit||limit>1)throw Error('SAR 步长和上限应满足 0 < S ≤ M ≤ 100')
 const values=Array(rows.length).fill(null),turns=Array(rows.length).fill(null)
 let count=0,high,low,rising,acc,extreme,sar
 for(let i=0;i<rows.length;i++){
   const {h,l,c}=rows[i]
   if(!Number.isFinite(h)||!Number.isFinite(l)||!Number.isFinite(c)||h<l||rows[i].placeholder){
     count=0
     continue
   }
   if(count<n){
     high=count?Math.max(high,h):h
     low=count?Math.min(low,l):l
     if(++count<n)continue
     rising=c>=rows[i-n+1].c
     extreme=rising?high:low
     sar=rising?low:high
     acc=step
     values[i]=sar;turns[i]=0
     continue
   }
   const candidate=sar+acc*(extreme-sar)
   sar=rising?Math.min(candidate,rows[i-1].l,rows[i-2].l):Math.max(candidate,rows[i-1].h,rows[i-2].h)
   turns[i]=0
   if(rising?l<sar:h>sar){
     rising=!rising
     turns[i]=rising?1:-1
     sar=rising?Math.min(extreme,l):Math.max(extreme,h)
     extreme=rising?h:l
     acc=step
   }else if(rising?h>extreme:l<extreme){
     extreme=rising?h:l
     acc=Math.min(limit,acc+step)
   }
   values[i]=sar
 }
 return {values,turns}
}
function sarPercent(series){
 const v=series[0]
 if(!Number.isFinite(v)||v<=0||v>100||series.some(x=>x!==v))throw Error('SAR 步长和上限须为固定正百分数')
 return v/100
}
function swings(fn,args,rows){
 const zig=fn==='ZIG'||fn==='ZIGA',count=zig?2:3
 if(args.length!==count)throw Error(fn+' 需要 '+count+' 个参数')
 const key='ohlc'[constant(args[0],0,3)],threshold=args[1][0],m=zig?1:constant(args[2],1)
 if(!Number.isFinite(threshold)||threshold<=0||args[1].some(v=>v!==threshold))throw Error(fn+' 幅度必须是固定正数')
 const delta=p=>fn==='ZIGA'?threshold:p*threshold/100
 const result=Array(rows.length).fill(null),pivots=[]
 let hi=0,lo=0,dir=0,start=0
 function segment(end){
   const base=rows[start][key],slope=(rows[end][key]-base)/(end-start||1)
   for(let i=start;i<=end;i++)result[i]=base+(i-start)*slope
   start=end
 }
 for(let j=1;j<rows.length;j++){
   const x=rows[j][key]
   if(x>rows[hi][key])hi=j
   if(x<rows[lo][key])lo=j
   const up=dir<=0&&x-rows[lo][key]>=delta(rows[lo][key])
   const down=dir>=0&&rows[hi][key]-x>=delta(rows[hi][key])
   if(!up&&!down)continue
   const p=up?lo:hi
   if(zig)segment(p)
   else if(up===fn.startsWith('TROUGH')){
     pivots.push(p)
     if(pivots.length>=m)result[p]=pivots.at(-m)
   }
   dir=up?1:-1;hi=lo=j
 }
 if(zig){if(rows.length)segment(rows.length-1);return result}
 let pivot=null
 return result.map((p,i)=>{
   pivot=p??pivot
   return pivot==null?null:fn.endsWith('BARS')?i-pivot:rows[pivot][key]
 })
}
function calc(fn,args){
  const [a,b,c]=args
  if(args.length===2&&['MA','SUM','EVERY','EXIST','HHV','LLV','HHVBARS','LLVBARS'].includes(fn)&&!fixedLiterals.has(b)&&b.some(n=>n==null||n!==b[0]))return variableWindow(fn,a,b)
  if(fn==='NZ'&&args.length===1)return a.map(v=>v??0)
  if(fn==='COALESCE'){
    if(args.length<2)throw Error('COALESCE 至少需要两个参数')
    return a.map((_,i)=>{for(const xs of args)if(xs[i]!=null)return xs[i];return null})
  }
  if(Object.hasOwn(extraArity,fn))return extended(fn,args)
  if(Object.hasOwn(math,fn)||fn==='POW'){
    const n=fn==='POW'?2:1
    if(args.length!==n)throw Error(fn+' 需要 '+n+' 个参数')
    return a.map((v,i)=>{
      if(v==null||n===2&&b[i]==null)return null
      const result=n===2?Math.pow(v,b[i]):math[fn](v)
      return Number.isFinite(result)?result:null
    })
  }
  if(['STD','STDP','VAR','VARP','WMA','DMA'].includes(fn)){
    if(args.length!==2)throw Error(fn+' 需要 2 个参数')
    if(fn==='DMA'){
      let value=null
      return a.map((v,i)=>{
        const alpha=b[i]
        if(v==null||alpha==null)return null
        if(alpha<0||alpha>1)throw Error('DMA 权重应在 0 到 1 之间')
        return value=value==null?v:value+alpha*(v-value)
      })
    }
    const sample=fn==='STD'||fn==='VAR',n=constant(b,sample?2:1)
    let size=0,mean=0,m2=0,sum=0,weighted=0
    return a.map((v,i)=>{
      if(v==null){size=mean=m2=sum=weighted=0;return null}
      if(size===n){
        const old=a[i-n],delta=old-mean
        weighted-=sum;sum-=old
        if(--size){mean-=delta/size;m2-=delta*(old-mean)}
        else mean=m2=0
      }
      const delta=v-mean
      mean+=delta/++size;m2+=delta*(v-mean);sum+=v;weighted+=size*v
      if(size<n)return null
      if(fn==='WMA')return weighted*2/(n*(n+1))
      const variance=Math.max(0,m2)/(sample?n-1:n)
      return fn.startsWith('STD')?Math.sqrt(variance):variance
    })
  }
  if(['EVERY','EXIST','VALUEWHEN','LONGCROSS','BARSCOUNT','BARSLASTCOUNT','HHVBARS','LLVBARS'].includes(fn)){
    const nArgs=['BARSCOUNT','BARSLASTCOUNT'].includes(fn)?1:fn==='LONGCROSS'?3:2
    if(args.length!==nArgs)throw Error(fn+' 需要 '+nArgs+' 个参数')
    if(fn==='VALUEWHEN'){
      let value=null
      return a.map((v,i)=>{if(v)value=b[i];return value})
    }
    if(fn==='LONGCROSS'){
      let below=0
      return a.map((v,i)=>{
        const valid=v!=null&&b[i]!=null
        const n=c[i]
        if(n!=null&&(!Number.isInteger(n)||n<1||n>10000))throw Error(fn+' 周期无效，请使用整数')
        const hit=valid&&below>=n&&v>b[i]
        below=valid&&v<b[i]?below+1:0
        return n==null?null:+hit
      })
    }
    if(nArgs===1){
      let count=0
      return a.map(v=>{
        if(fn==='BARSCOUNT')return count||v!=null?++count:0
        count=v?count+1:0
        return count
      })
    }
    const n=constant(b)
    if(fn==='HHVBARS'||fn==='LLVBARS')return rolling(fn,a,n)
    return rolling('COUNT',a,n).map((x,i)=>x==null?null:Number(fn==='EVERY'?x===(n||i+1):x>0))
  }
  if(['STRCAT6','VARCAT6','VARCAT','CON2STR','VAR2STR','STRLEN','STR2CON','SUBSTR','STRCMP','FINDSTR'].includes(fn)){
    const n=fn.endsWith('6')?6:fn==='SUBSTR'?3:['STRLEN','STR2CON'].includes(fn)?1:2
    if(args.length!==n)throw Error(fn+' 参数数量错误')
    return a.map((v,i)=>{
      if(args.some(x=>x[i]==null))return null
      const s=String(v)
      if(fn==='STRLEN')return [...s].length
      if(fn==='STR2CON')return Number.isFinite(+s)?+s:null
      if(fn==='SUBSTR')return [...s].slice(b[i]-1,b[i]-1+c[i]).join('')
      if(fn==='STRCMP')return Number(s===String(b[i]))
      if(fn==='FINDSTR')return Number(s.includes(String(b[i])))
      if(fn==='CON2STR'||fn==='VAR2STR')return Number.isFinite(v)?v.toFixed(Math.min(12,Math.max(0,b[i]))):null
      return args.map(x=>x[i]).join('').slice(0,256)
    })
  }
  if(!Object.hasOwn(coreArity,fn))throw Error('暂不支持函数 '+fn)
  const arity=coreArity[fn]
  if(args.length!==arity)throw Error(fn+' 需要 '+arity+' 个参数')
  if(fn==='IF')return a.map((v,i)=>v==null?null:v?b[i]:c[i])
  if(fn==='ABS'||fn==='NOT')return a.map(v=>v==null?null:fn==='ABS'?Math.abs(v):Number(!v))
  if(fn==='MAX'||fn==='MIN')return combine(fn,a,b)
  if(fn==='CROSS'){
    const out=new Array(a.length)
    if(a.length)out[0]=0
    for(let i=1;i<a.length;i++){
      out[i]=Number(Number.isFinite(a[i])&&Number.isFinite(b[i])&&Number.isFinite(a[i-1])&&
        Number.isFinite(b[i-1])&&a[i]>b[i]&&a[i-1]<=b[i-1])
    }
    return out
  }
  if(fn==='BARSLAST'){
    let last=-1
    return a.map((v,i)=>{if(v)last=i;return last<0?null:i-last})
  }
  if(fn==='BARSNEXT'){
    let next=-1
    const out=Array(a.length).fill(null)
    for(let i=a.length-1;i>=0;i--){
      if(a[i])next=i
      if(next>=0)out[i]=next-i
    }
    return out
  }
  if(fn==='REFX'||fn==='FILTERX'){
    if(b.some(n=>n!=null&&(!Number.isInteger(n)||n<0)))throw Error(fn+' 周期必须为非负整数')
    if(fn==='REFX')return b.map((n,i)=>n==null?null:a[i+n]??null)
    let first=a.length
    const out=a.map(()=>0)
    for(let i=a.length-1;i>=0;i--)if(a[i]&&i<first&&b[i]!=null){out[i]=1;first=i-b[i]}
    return out
  }
  if(fn==='CONST')return a.map(()=>a.at(-1))
  if(fn==='BARSSINCE'){
    const first=a.findIndex(Boolean)
    return a.map((_,i)=>first<0||i<first?null:i-first)
  }
  if(fn==='FILTER'||fn==='BACKSET'||fn==='REF'){
    if(b.some(n=>n!=null&&(!Number.isInteger(n)||n<0)))throw Error(fn+' 周期必须为非负整数')
    if(fn==='REF'){
      const out=new Array(a.length)
      for(let i=0;i<a.length;i++)out[i]=b[i]==null||i<b[i]?null:a[i-b[i]]
      return out
    }
    let until=-1
    if(fn==='FILTER')return a.map((v,i)=>{
      if(!v||i<=until||b[i]==null)return 0
      until=i+b[i];return 1
    })
    const result=Array(a.length)
    let left=a.length
    for(let i=a.length-1;i>=0;i--){
      if(a[i]&&b[i])left=Math.min(left,i-b[i]+1)
      result[i]=Number(i>=left)
    }
    return result
  }
  if(fn==='SUMBARS'){
    if(a.some(x=>x<0))throw Error('SUMBARS 暂仅支持非负序列')
    const sums=[0]
    return a.map((v,i)=>{
      sums.push(sums[i]+(v??0))
      const goal=sums[i+1]-b[i]
      if(b[i]==null||goal<0)return null
      let lo=0,hi=i
      while(lo<hi){
        const mid=Math.ceil((lo+hi)/2)
        if(sums[mid]<=goal)lo=mid;else hi=mid-1
      }
      return i-lo+1
    })
  }
  if(fn==='COUNT'&&!b.every(n=>n===b[0]&&n<=10000&&n!=null)){
    const sums=[0]
    return a.map((v,i)=>{
      sums.push(sums[i]+Number(!!v))
      const n=b[i]
      if(n==null)return null
      if(!Number.isInteger(n)||n<0)throw Error('COUNT 周期必须为非负整数')
      return sums[i+1]-sums[n?Math.max(0,i+1-n):0]
    })
  }
  if(fn==='TFILTER'){
    if(args.length!==3)throw Error('TFILTER 需要 3 个参数')
    const mode=constant(c,0,2)
    let held=false
    return a.map((v,i)=>{
      const signal=held?(b[i]?2:0):(v?1:0)
      if(signal)held=signal===1
      return mode?Number(signal===mode):signal
    })
  }
  if(fn==='STRCAT')return a.map((x,i)=>x==null||b[i]==null?null:(String(x)+String(b[i])).slice(0,256))
  if(fn==='RGB')return a.map((_,i)=>'#'+args.map(xs=>Math.min(255,Math.max(0,Math.round(xs[i]))).toString(16).padStart(2,'0')).join(''))
  if(fn==='DRAWLINE'){
    const [,from,finish,to,extend]=args
    const result=Array(a.length).fill(null)
    let start=-1,last=-1,slope=0
    for(let i=0;i<a.length;i++){
      if(start>=0&&finish[i]&&Number.isFinite(to[i])){
        slope=(to[i]-from[start])/(i-start)
        for(let j=start;j<=i;j++)result[j]=from[start]+(j-start)*slope
        last=i;start=-1
      }
      if(a[i]&&Number.isFinite(from[i]))start=i
    }
    if(constant(extend,-1,1)&&last>=0)for(let i=last+1;i<a.length;i++)result[i]=result[last]+(i-last)*slope
    return result
  }

  if(fn==='EMA'||fn==='SMA'){
    const n=constant(b,1),alpha=fn==='SMA'?constant(c,1,n)/n:2/(n+1)
    let prev=null
    const out=new Array(a.length)
    for(let i=0;i<a.length;i++){
      const v=a[i]
      prev=v==null?null:prev==null?v:prev+alpha*(v-prev)
      out[i]=prev
    }
    return out
  }
  if(['MA','SUM','COUNT','HHV','LLV'].includes(fn))return rolling(fn,a,constant(b,fn==='MA'?1:0))
  throw Error('暂不支持函数 '+fn)
}

const drawings=new Set(['STICKLINE','DRAWTEXT','DRAWICON'])
function width(values){
  const n=values[0]
  if(!Number.isFinite(n)||n<0||n>10||values.some(v=>v!==n))
    throw Error('STICKLINE 宽度需为 -1 或 0–10 的固定数值，例如 1.8')
  return n
}
// Cache source metadata only. No price series or caller-owned notes survive a call.
const parsed=new Map()
function tokenize(src){
  const prior=parsed.get(src)
  if(prior)return prior
  const tokens=[],escapes=[]
  let line=1
  for(const m of src.matchAll(/\s+|\{[^{}]*\}|'[^'\r\n]*'|"[^"\r\n]*"|:=|>=|<=|<>|!=|==|&&|\|\||[A-Za-z_\u4e00-\u9fff【】▲▼◆★][A-Za-z_0-9\u4e00-\u9fff【】▲▼◆★]*|\d+(?:\.\d+)?|\.\d+|[^\s]/g)){
    const word=m[0]
    // Ignore pasted Markdown escapes only outside quoted text and brace comments.
    if(word==='\\'&&/^(?:[<>*]|[ \t]*(?:\r?\n|$))/.test(src.slice(m.index+1))){
      escapes.push(m.index)
      continue
    }
    if(!/^\s/.test(word)&&!(word.startsWith('{')&&word.endsWith('}')))
      tokens.push({word:word.startsWith("'")?word:word.toUpperCase(),line,pos:m.index})
    line+=word.split('\n').length-1
  }
  if(tokens.length>6000)throw Object.assign(Error('公式过长，请拆分使用'),{position:tokens[6000].pos,length:tokens[6000].word.length})
  const risks=[...new Set(tokens.map(t=>t.word).filter(w=>['ZIG','ZIGA','PEAKBARS','TROUGHBARS','XMA','REFXV','ALIGNRIGHT','IFC','TOTALBARSCOUNT','REFDATE','BARSTATUS','PEAK','TROUGH','BARSNEXT','REFX','CONST','BACKSET','FILTERX','DRAWLINE','PLOYLINE','POLYLINE','ISLASTBAR','CURRBARSCOUNT'].includes(w)))]
  const info={tokens,escapes,risks,words:new Set(tokens.map(t=>t.word))}
  if(tokens.length<=1200){
    if(parsed.size>=32)parsed.delete(parsed.keys().next().value)
    parsed.set(src,info)
  }
  return info
}
// Recompute the unfinished period from the last completed period, never its future close.
function periodReference(s){
 const raw=/^"(O|OPEN|H|HIGH|L|LOW|C|CLOSE|V|VOL|VOLUME|AMO|AMOUNT)#(DAY|WEEK|MONTH)"$/.exec(s)
 if(raw){
   const period=raw[2],unit={DAY:'日',WEEK:'周',MONTH:'月'}[period]
   const field=raw[1][0]==='A'?'amount':raw[1][0].toLowerCase()
   return {period,unit,family:'RAW',field,desc:unit+' · '+raw[1]+' · MA / EMA / REF / HHV / LLV / SUM'}
 }
 const m=/^"(JXYY|MA|EMA|MACD|BOLL|KDJ|RSI)\.([A-Z0-9]+)#(DAY|WEEK|MONTH)"$/.exec(s)
 if(!m)return
 const [,family,field,period]=m
 const unit=period==='DAY'?'日':period==='WEEK'?'周':'月'
 const n=family==='RSI'?[0,6,12,24][field.slice(3)]:Number(field.replace(/^E?MA/,''))
 let desc
 if(family==='JXYY'&&field==='MA60')desc='JXYY.MA60 按收盘价 60 期简单均线兼容'
 else if(['MA','EMA'].includes(family)&&n>=5&&n<=500&&field===family+n)desc=family+' 按后缀 '+n+' 期计算'
 else if(family==='MACD'&&['DIF','DIFF','DEA','MACD'].includes(field))desc='MACD 采用 12、26、9'
 else if(family==='RSI'&&/^RSI[123]$/.test(field))desc='RSI 采用 '+n+' 期平滑'
 else if(family==='KDJ'&&['K','D','J'].includes(field))desc='KDJ 采用 9、3、3'
 else if(family==='BOLL'&&['BOLL','MID','UPPER','LOWER'].includes(field))desc='布林带采用 20 期、2 倍样本标准差（STD）'
 else return
 return {period,unit,family,field,n,desc:unit+'线 '+desc}
}
function periodKey(row,period){
 const date=row.date.slice(0,10)
 return period==='DAY'?date:period==='WEEK'?Math.floor((Date.parse(date)/86400000+3)/7):date.slice(0,7)
}
// The current bucket is provisional. Commit it exactly once, on the next bucket.
function rawSeries(rows,{period,field}){
 let key,value
 return rows.map(row=>{
   const next=periodKey(row,period),v=row[field]
   if(next!==key||field==='c')value=v
   else if(field!=='o'){
     if(!Number.isFinite(value)||!Number.isFinite(v))value=null
     else if(field==='h')value=Math.max(value,v)
     else if(field==='l')value=Math.min(value,v)
     else value+=v
   }
   key=next
   return Number.isFinite(value)?value:null
 })
}
function rawWindow(rows,values,ref,fn,n){
 const completed=[],queue=[]
 let key,previous,sum=0,missing=0,head=0,average=null
 const ema=v=>average==null?v:average+(v-average)*2/(n+1)
 const extreme=fn==='HHV'?Math.max:Math.min
 return values.map((v,i)=>{
   const next=periodKey(rows[i],ref.period)
   if(i&&key!==next){
     const j=completed.length
     completed.push(previous)
     if(previous==null)missing++
     else{
       sum+=previous
       if(fn==='EMA')average=ema(previous)
       if(fn==='HHV'||fn==='LLV'){
         while(queue.length>head&&extreme(completed[queue.at(-1)],previous)===previous)queue.pop()
         queue.push(j)
       }
     }
     if(n&&completed.length>=n){
       const out=completed.length-n
       if(completed[out]==null)missing--
       else sum-=completed[out]
       if(queue[head]===out)head++
     }
   }
   previous=v;key=next
   if(fn==='REF')return n?completed[completed.length-n]??null:v
   if(v==null)return null
   if(fn==='EMA')return ema(v)
   if(missing||completed.length+1<n)return null
   if(fn==='HHV'||fn==='LLV')return head<queue.length?extreme(completed[queue[head]],v):v
   return fn==='MA'?(sum+v)/n:sum+v
 })
}
function periodSeries(rows,{period,family,field,n}){
 if(family==='RAW')return rawSeries(rows,{period,field})
 const closed=[]
 let prior,up,total,nextUp,nextTotal
 let key,fast,slow,signal,close,high,low,k,d,trialK,trialD,average,sum=0
 const ema=(prev,v,t)=>prev==null?v:prev+(v-prev)*2/(t+1)
 const smooth=(prev,v)=>prev==null?v:prev+(v-prev)/3
 const size=family==='KDJ'?9:family==='BOLL'?20:n
 const windowed=family==='KDJ'||family==='BOLL'
 const prices=family==='MA'||family==='JXYY'?new Float64Array(Math.min(rows.length,size-1)):null
 let completed=0
 return rows.map(row=>{
   const date=row.date.slice(0,10)
   const next=period==='DAY'?date:period==='WEEK'?Math.floor((Date.parse(date)/86400000+3)/7):date.slice(0,7)
   if(key!==next){
     if(key!=null){
       if(prices&&prices.length){
         const slot=completed++%prices.length
         sum+=close
         sum-=prices[slot]
         prices[slot]=close
       }
       if(windowed){
         closed.push({close,high,low});sum+=close
         if(closed.length>=size)sum-=closed.shift().close
       }
       if(family==='MACD'){
         fast=ema(fast,close,12);slow=ema(slow,close,26)
         signal=ema(signal,fast-slow,9)
       }
       if(family==='RSI'){prior=close;up=nextUp;total=nextTotal}
       if(family==='EMA')average=ema(average,close,n)
       if(family==='KDJ'){k=trialK;d=trialD}
     }
     key=next;high=row.h;low=row.l
   }
   close=row.c
   if(family==='MACD'){
     const dif=ema(fast,close,12)-ema(slow,close,26),dea=ema(signal,dif,9)
     return field==='MACD'?2*(dif-dea):field==='DEA'?dea:dif
   }
   if(family==='RSI'){
     if(prior==null)return null
     const delta=close-prior,positive=Math.max(0,delta),abs=Math.abs(delta)
     nextUp=up==null?positive:up+(positive-up)/n
     nextTotal=total==null?abs:total+(abs-total)/n
     return nextTotal?100*nextUp/nextTotal:null
   }
   if(family==='EMA')return ema(average,close,n)
   if(family==='KDJ'){
     high=Math.max(high,row.h);low=Math.min(low,row.l)
     if(closed.length<8)return null
     let h=high,l=low
     for(const bar of closed){h=Math.max(h,bar.high);l=Math.min(l,bar.low)}
     trialK=smooth(k,h===l?50:100*(close-l)/(h-l))
     trialD=smooth(d,trialK)
     return field==='K'?trialK:field==='D'?trialD:3*trialK-2*trialD
   }
   if((prices?completed:closed.length)<size-1)return null
   const mid=(sum+close)/size
   if(field!=='UPPER'&&field!=='LOWER')return mid
   const variance=closed.reduce((acc,b)=>acc+(b.close-mid)**2,(close-mid)**2)/(size-1)
   return mid+(field==='UPPER'?2:-2)*Math.sqrt(variance)
 })
}
const financeKeys={
 9:'debtRatio',11:'currentAssets',13:'intangible',15:'currentDebt',16:'minority',17:'reserve',18:'reservePerShare',
 31:'retained',32:'retainedPerShare',
 10:'assets',12:'fixed',19:'equity',20:'revenue',21:'cost',22:'receivable',23:'operatingProfit',24:'investment',
 25:'operatingCash',26:'cashChange',27:'inventory',28:'totalProfit',29:'netProfit',30:'profit',33:'eps',
 34:'bps',37:'quarter',38:'eps',43:'profitGrowth',44:'salesGrowth'
}
const financeSources={tdxBalance:[9,10,11,12,13,15,16,17,18,19,22,27,31,32],tdxIncome:[21,23,24,28,29],tdxCash:[25,26]}
function financeTable(id){
 return Object.keys(financeSources).find(k=>financeSources[k].includes(id))||'tdxReport'
}
const flowKeys={WD_MAINNET:'net',WD_XLNET:'huge',WD_LNET:'large',WD_MNET:'medium',WD_SNET:'small'}
// Only the visible last bar can consume current quotes and membership.
function quoteValue(t,id){
 const {prev,price,high,low}=t
 const direct={3:prev,4:t.open,5:high,6:low,7:price,17:t.ratio,20:t.book?.bids?.[0]?.price,21:t.book?.asks?.[0]?.price,
   22:t.inner,23:t.outer,58:t.book?.bids?.[0]?.lots,59:t.book?.asks?.[0]?.lots}
 if(Object.hasOwn(direct,id))return direct[id]
 if(id===10&&Number.isFinite(t.amountWan))return t.amountWan*10000
 if(id===11&&t.amountWan>0&&Number.isFinite(t.amountWan)&&t.shares>0)return t.amountWan*10000/t.shares
 if(prev>0&&price>0){
   if(id===12)return price-prev
   if(id===13&&high>=low&&low>0)return (high-low)/prev
   if(id===14)return (price-prev)/prev
 }
}
function blockMeasure(fn,args,members,security,date,budget){
 if(!Array.isArray(members)||!members.length)throw Error('板块不可用，请使用自选股或 MY.分组名')
 if(fn==='BLOCKSETNUM')return members.length
 const index=members.findIndex(x=>x?.name===security.name)
 const horizontal=fn==='HORCALC'
 const type=horizontal?constant(args[2],0,2):constant(args[3],0,fn==='INSORT'?1:5)
 const rank=horizontal?type===1:fn==='INSORT'
 if(rank&&index<0)throw Error('当前股票不在所选分组')
 const field=horizontal?constant(args[1],100,106):constant(args[2],1,4)
 if(horizontal&&type===2&&constant(args[3])!==2)throw Error('HORCALC 平均值仅支持等权重 2')
 const family=horizontal?'':String(args[1][0]).toUpperCase()
 const output=({MA:[5,10,20,60],KDJ:['K','D','J'],MACD:['DIF','DEA','MACD']})[family]?.[field-1]
 if(!horizontal&&(!output||args[1].some(v=>v!==args[1][0])))throw Error('横向指标仅支持 MA、KDJ、MACD 固定输出')
 const values=members.map(item=>{
   const data=item?.data,b=data?.at(-1)
   if(!b||item.stale||item.localDaily||b.synthetic||b.estimated||b.placeholder||b.date!==date)throw Error('分组缺少同日行情，请先加载全部成分日线')
   if(horizontal){
     const prev=data.at(-2)?.c
     return [b.h,b.o,b.l,b.c,Number.isFinite(b.v)?b.v/100:null,prev>0&&b.c>0?(b.c-prev)/prev:null,b.amount][field-100]
   }
   if((budget.left-=data.length)<0)throw Error('横向统计计算量过大，请缩小分组')
   return periodSeries(data,{period:'DAY',family,field:output,n:output}).at(-1)
 })
 if(!values.every(Number.isFinite))throw Error('横向统计缺少成分数据或历史不足')
 if(rank)return 1+values.filter(v=>!horizontal&&type===1?v<values[index]:v>values[index]).length
 const sum=values.reduce((a,b)=>a+b,0)
 if(horizontal)return type===2?sum/values.length:sum
 if(type<2)return type===1?sum/values.length:sum
 const extreme=values.reduce(type%2?(a,b)=>Math.min(a,b):(a,b)=>Math.max(a,b))
 return type<4?extreme:values.indexOf(extreme)+1
}
function exchangeBlock(name,block){
 block=block.replaceAll('Ａ','A')
 const sh=/^60[01539]\d{3}\.SH$/.test(name),sz=/^00[0123]\d{3}\.SZ$/.test(name)
 switch(block){
   case '创业板':return /^30[01]\d{3}\.SZ$/.test(name)
   case '科创板':return /^68[89]\d{3}\.SH$/.test(name)
   case '北证A股':case '北交所':return name.endsWith('.BJ')
   case '沪市主板':case '上证主板':return sh
   case '深市主板':case '深证主板':return sz
   case '主板':case '沪深主板':return sh||sz
   case '沪深A股':return exchangeBlock(name,'沪市A股')||exchangeBlock(name,'深市A股')
   case '全部A股':return name.endsWith('.BJ')||exchangeBlock(name,'沪深A股')
   case '上证A股':case '沪市A股':return name.endsWith('.SH')&&!name.startsWith('900')
   case '深证A股':case '深市A股':return name.endsWith('.SZ')&&!name.startsWith('200')
 }
}
function referenceTables(source){
 const fields=new Set()
 const text=source.replace(/\{[^}]*\}|'[^'\n]*'/g,' ')
 for(const m of text.matchAll(/\bFINANCE\s*\(\s*(\d+)\s*\)/ig)){
   const id=Number(m[1])
   if([1,7,40,46].includes(id))fields.add('tdxEquity')
   if(id===36)fields.add('tdxBalance')
   if(Object.hasOwn(financeKeys,id))fields.add(financeTable(id))
 }
 if(/\bHYBLOCK\b/i.test(text)||/\bINBLOCK\s*\(\s*'\s*(?:HY\.|行业[:：]|BK\d{4,6}\s*')/i.test(source.replace(/\{[^}]*\}/g,'')))fields.add('tdxReport')
 if(/\bWD_(MAIN|XL|L|M|S)NET\b/i.test(text))fields.add('tdxNet')
 return fields
}
function joinNet(bars,records){
 const byDay=new Map(records.map(r=>[r.date,r]))
 for(const b of bars)b.tdxNet=byDay.get(b.date)??null
}

// Never apply a report to its announcement day's close: publication may be after hours.
function joinReferences(bars,index,reports,income,balance,cash,net){
 if(balance)joinStatements(bars,balance,'tdxBalance')
 if(cash)joinStatements(bars,cash,'tdxCash')
 if(net)joinNet(bars,net)
 if(income)joinStatements(bars,income,'tdxIncome')
 if(index){
   const dates=new Map(index.map(b=>[b.date,b]))
   for(const bar of bars){
     const r=dates.get(bar.date)
     bar.tdxIndex=r?{o:r.o,h:r.h,l:r.l,c:r.c,v:r.v,amount:r.amount}:null
   }
 }
 if(reports)joinStatements(bars,reports,'tdxReport')
}
function joinStatements(bars,reports,key){
   const sorted=reports.filter(r=>/^\d{4}-\d\d-\d\d$/.test(r.notice)&&r.date<=r.notice)
     .sort((a,b)=>a.notice.localeCompare(b.notice))
   let j=0,known=null
   for(const bar of bars){
     while(j<sorted.length&&sorted[j].notice<bar.date.slice(0,10)){
       const r=sorted[j++]
       if(!known||known.date<=r.date)known=r
     }
     bar[key]=known
   }
}
function estimateChips(data,index=data.length-1,recent=0){
 const bars=data.slice(Math.max(0,index-(recent||250)+1),index+1)
 if(bars.length<(recent||2)||bars.some((r,i)=>!Number.isFinite(r.h)||!Number.isFinite(r.l)||r.h<r.l||(i||recent)&&(!Number.isFinite(r.turn)||r.turn<0)))return null
 const low=Math.min(...bars.map(r=>r.l)),high=Math.max(...bars.map(r=>r.h))
 const size=241,delta=(high-low)/(size-1)||.01
 const bins=Array.from({length:size},(_,i)=>({price:low+i*delta,mass:0}))
 // Range updates for linear weights keep the cost independent of each candle's span.
 const slope=new Float64Array(size+1),offset=new Float64Array(size+1)
 function add(a,z,m,b){
   slope[a]+=m;slope[z+1]-=m;offset[a]+=b;offset[z+1]-=b
 }
 let left=1,weighted=0
 for(let i=bars.length-1;i>=0&&left>0;i--){
   const b=bars[i],weight=(i||recent)?left*Math.min(1,b.turn/100):left
   left-=weight
   if(!weight)continue
   const a=Math.round((b.l-low)/delta),z=Math.round((b.h-low)/delta)
   const mean=b.v>0?b.amount/b.v:NaN
   if(a===z||!Number.isFinite(mean)||mean<b.l||mean>b.h){
     add(a,z,0,weight/(z-a+1))
     continue
   }
   weighted++
   const peak=Math.round((mean-low)/delta),height=2*weight/(z-a+2)
   const rise=height/(peak-a+1),fall=height/(z-peak+1)
   add(a,peak,rise,rise*(1-a))
   if(peak<z)add(peak+1,z,-fall,fall*(z+1))
 }
 let m=0,b=0,total=0
 for(let j=0;j<size;j++){
   m+=slope[j];b+=offset[j]
   const v=m*j+b
   total+=bins[j].mass=v>1e-13?v:0
 }
 if(!(total>0))return null
 for(const bin of bins)bin.mass/=total
 const avg=bins.reduce((s,b)=>s+b.price*b.mass,0)
 const profit=bins.reduce((s,b)=>s+(b.price<=bars.at(-1).c?b.mass:0),0)
 function quantile(q){
   let n=0
   return bins.find(b=>(n+=b.mass)>=q)?.price??high
 }
 function band(p){
   const l=quantile((1-p)/2),h=quantile((1+p)/2)
   return {l,h,spread:100*(h-l)/(h+l)}
 }
 return {avg,profit,bins,weighted,n:bars.length,wide:band(.9),tight:band(.7)}
}

const chipNames=new Set(['WINNER','COST','COSTEX','LWINNER','PWINNER'])
function chipValues(fn,rows,args,caches){
 const timed=fn==='LWINNER'||fn==='PWINNER'
 const n=timed?constant(args[0],1,fn==='LWINNER'?250:5000):0
 const recent=fn==='LWINNER'?n:0
 const arg=args[timed?1:0]
 if(!caches.has(recent)){
   if(caches.size>=8)throw Error('筹码窗口过多，请拆分公式')
   caches.set(recent,[])
 }
 const cache=caches.get(recent)
 if(rows.length>5000||rows.some(r=>r.date&&r.date.length>10))throw Error('筹码估算仅支持最多 5000 根日线')
 if(!cache.length){
   if(!rows.some(r=>Number.isFinite(r.turn)))throw Error('筹码估算缺少日线换手率，请更新不复权日线')
   for(let j=0;j<rows.length;j++){
     const model=estimateChips(rows,j,recent)
     if(!model){cache.push(null);continue}
     const cdf=new Float64Array(model.bins.length)
     let total=0
     model.bins.forEach((b,k)=>{cdf[k]=total+=b.mass})
     cache.push({cdf,low:model.bins[0].price,step:model.bins[1].price-model.bins[0].price})
   }
 }
 return cache.map((current,i)=>{
   const m=fn==='PWINNER'?cache[i-n]:current
   const v=arg[i]
   if(!m||!Number.isFinite(v))return null
   if(fn==='COSTEX'){
     const other=args[1][i]
     if(!Number.isFinite(other))return null
     const from=Math.max(0,Math.ceil((Math.min(v,other)-m.low)/m.step-1e-9))
     const to=Math.min(m.cdf.length-1,Math.floor((Math.max(v,other)-m.low)/m.step+1e-9))
     let mass=0,total=0
     for(let j=from;j<=to;j++){
       const w=m.cdf[j]-(m.cdf[j-1]||0)
       mass+=w;total+=(m.low+m.step*j)*w
     }
     return mass>1e-12?total/mass:null
   }
   if(fn==='WINNER'||timed){
     const k=Math.floor((v-m.low)/m.step+1e-9)
     return k<0?0:Math.min(1,m.cdf[Math.min(k,m.cdf.length-1)])
   }
   if(v<0||v>100)throw Error('COST 百分位须在 0 到 100 之间')
   const k=m.cdf.findIndex(p=>p>0&&p+1e-12>=v/100)
   return k<0?null:m.low+m.step*k
 })
}
globalThis.tdx=function(src,rows,notes){
  if(src.length>12000)throw Object.assign(Error('公式限 12000 字符'),{position:12000,length:1})
  const {tokens,escapes,risks,words}=tokenize(src)
  if(escapes.length)notes?.escapes?.push(...escapes)
  // A scan may switch between today's opening match and historical opening matches.
  const auctionScan=notes?.screen&&risks.length===1&&risks[0]==='CURRBARSCOUNT'&&
    tokens.every((t,j)=>t.word!=='CURRBARSCOUNT'||
      /^IF\(CURRBARSCOUNT={1,2}1ANDDYNAINFO\(15\)>0AND(?:O|OPEN)>0,DYNAINFO\(15\)\/(?:O|OPEN)\/100,DRAWNULL\)/.test(tokens.slice(j-2,j+32).map(x=>x.word).join(''))||
      /^IF\(CURRBARSCOUNT={1,2}1(?:ANDPERIOD={1,2}5)?,DYNAINFO\(15\)\/(?:O|OPEN)\/100,GPJYVALUE\(25,1,0\)\)/.test(tokens.slice(j-2,j+28).map(x=>x.word).join('')))
  if(risks.length&&notes?.analytical&&!auctionScan){
    const token=tokens.find(t=>t.word===risks[0])
    throw Object.assign(Error('含回填或依赖末根的函数，仅供图表观察：'+risks.join('、')),{position:token.pos,length:token.word.length})
  }
  // Trace visible outputs backwards. Hidden drawing assignments can also emit markers.
  const unusedChipLines=new Set()
  if([...chipNames].some(x=>words.has(x))){
    const needed=new Set()
    let end=tokens.length
    for(let j=end-1;j>=-1;j--){
      if(j>=0&&tokens[j].word!==';')continue
      const start=j+1,statement=tokens.slice(start,end)
      end=j
      if(!statement.length)continue
      if(statement[1]?.word===':='&&!needed.has(statement[0].word)&&!statement.some(t=>drawings.has(t.word))){
        if(statement.some(t=>chipNames.has(t.word)))unusedChipLines.add(start)
        continue
      }
      for(const t of statement)needed.add(t.word)
    }
  }
  let statementStart=0
  const warnings=new Set()
  // Editor only. Store scalar summaries, never the price arrays.
  const traceTriggers=notes?.trace&&new Map(),conditionSeries=notes?.trace&&new WeakSet()
  const trace=notes?.trace,seenTrace=trace&&new Map()
  if(trace)Object.assign(trace,{steps:[],hidden:[],risks:[...risks],bars:rows.length,date:rows.at(-1)?.date})
  function record(start,end,series,condition=false,pair){
    if(condition)conditionSeries.add(series)
    if(trace.steps.length>=80){trace.truncated=true;return}
    const first=tokens[start],last=tokens[end-1],length=last.pos+last.word.length-first.pos
    const code=src.slice(first.pos,first.pos+length)
    const prior=seenTrace.get(code)
    if(prior&&(!condition||prior.condition))return
    // Reuse a named value when it is later used as a drawing condition.
    const step={code,start:first.pos,length,line:first.line,value:series.at(-1)??null,condition,pair}
    if(condition){
      step.hits=step.known=0
      for(let j=0;j<series.length;j++){
        if(Number.isFinite(series[j]))step.known++
        if(series[j]){step.hits++;step.last=rows[j].date}
      }
    }
    if(prior)Object.assign(prior,step)
    else{seenTrace.set(code,step);trace.steps.push(step)}
  }
  const instrument=!notes?.analytical&&(notes?.instrument||globalThis.formulaStock?.(rows))
  const security=rows.at(-1)?.tdxSecurity||instrument
  const cnDaily=security&&/^\d{6}\.(SH|SZ|BJ)$/.test(security.name)&&/^\d{4}-\d{2}-\d{2}$/.test(rows.at(-1)?.date)
  const lots=cnDaily&&(words.has('GPJYVALUE')||words.has('DYNAINFO')||words.has('FINANCE')&&tokens.some((t,j)=>t.word==='FINANCE'&&tokens[j+1]?.word==='('&&['1','7','46'].includes(tokens[j+2]?.word)&&tokens[j+3]?.word===')'))
  if(words.has('GPJYVALUE')&&tdx.hasAuctionFallback(src))warnings.add('竞价缺失时按公式回退，代理量不代表真实竞价')
  if(lots)warnings.add('竞价及股本公式中 VOL / V 使用手，股本使用股')
  const chartOnly=instrument&&words.has('DRAWTEXT_FIX')
  const hasMacd=words.has('MACD')&&words.has('.')
  if(hasMacd)warnings.add('MACD 跨指标引用采用 12、26、9')
  if(words.has('DRAWGBK'))warnings.add('背景以半透明渐变近似显示')
  if(words.has('DRAWLINE'))warnings.add('DRAWLINE 延长参数 -1 与 1 均按向右延长绘制')
  if(risks.length)warnings.add('历史可能重绘：'+risks.join('、'))
  let i=0,at
  const studyResults=new Map(),vars=new Map(),out=[]
  for(const [name,key] of Object.entries({CLOSE:'c',OPEN:'o',HIGH:'h',LOW:'l',VOL:'v'})){
    // Reserve all aliases even if no data is needed for this formula.
    let values
    if(words.has(name)||words.has(name[0])||(key==='c'&&hasMacd)||(key==='v'&&words.has('VOLUME'))){
      values=new Array(rows.length)
      for(let j=0;j<rows.length;j++)values[j]=key==='v'&&lots&&rows[j].v!=null?rows[j].v/100:rows[j][key]
    }
    vars.set(name,values);vars.set(name[0],values)
  }
  if(words.has('PERIOD')&&cnDaily)vars.set('PERIOD',rows.map(()=>5))
  if(words.has('TOTALBARSCOUNT'))vars.set('TOTALBARSCOUNT',rows.map(()=>rows.length))
  if(words.has('BARSTATUS'))vars.set('BARSTATUS',rows.map((_,j)=>j===0?1:j===rows.length-1?2:0))
  if(words.has('DCLOSE')){
    warnings.add('DCLOSE 使用当前周期收盘价，无法还原盘中快照')
    vars.set('DCLOSE',rows.map(r=>r.c))
  }
  vars.set('VOLUME',vars.get('V'))
  vars.set('DRAWNULL',words.has('DRAWNULL')?Array(rows.length).fill(null):undefined)
  if(words.has('CURRBARSCOUNT'))vars.set('CURRBARSCOUNT',rows.map((_,i)=>rows.length-i))
  if(words.has('ISLASTBAR'))vars.set('ISLASTBAR',rows.map((_,i)=>+(i===rows.length-1)))
  const peek=()=>tokens[i]?.word
  function next(){
    if(!tokens[i])throw Error('表达式不完整')
    at=tokens[i]
    return tokens[i++].word
  }
  function take(s){
    if(peek()!==s){at=tokens[i]??at;throw Error('需要 '+s+'，遇到 '+(peek()||'结尾'))}
    next()
  }
  const literals=new Map(),repeatedWindows=new WeakMap()
  function literal(n){
    if(literals.has(n))return literals.get(n)
    const values=new Array(rows.length).fill(n)
    if(typeof n==='number')fixedLiterals.add(values)
    if(literals.size<12)literals.set(n,values)
    return values
  }
  if(chartOnly&&words.has('N')&&[0,1,2].every(n=>tokens.some((t,j)=>t.word==='N'&&tokens[j+1]?.word==='='&&tokens[j+2]?.word===String(n)))&&!tokens.some((t,j)=>t.word==='N'&&[':=',':'].includes(tokens[j+1]?.word))){
    vars.set('N',literal(0))
    warnings.add('未提供模式参数 N，按 N=0 绘图，可在开头指定 N:=0;')
  }
  const fieldValues=(name,get)=>{
    const series=rows.map(r=>{const n=get(r);return Number.isFinite(n)?n:null})
    if(!series.some(Number.isFinite)&&chartOnly){warnings.add(name+' 暂无数据，相关值留空');return series}
    if(!series.some(Number.isFinite))throw Error(name+' 缺少对应的逐周期行情数据，请检查日线和数据源')
    if(series.includes(null))warnings.add(name+' 存在缺失期，已保留空值')
    return series
  }
  const budget={left:500000}
  function currentOnly(label){
    if(!cnDaily||notes?.analytical||notes?.screen||notes?.collectSignals||!instrument||instrument.name!==security.name||instrument.replay)throw Error(label+' 仅供 A 股日线图表末根使用')
    warnings.add(label+' 仅显示末根，不用于历史信号')
  }
  function latest(label,value){
    if(!Number.isFinite(value))throw Error(label+' 缺少有效数据')
    const result=rows.map(()=>null)
    result[result.length-1]=value
    return result
  }
  function live(id){
    const label=id==='FROMOPEN'?id:'DYNAINFO('+id+')'
    currentOnly(label)
    const t=instrument.tick
    if(!t||t.name!==security.name||t.day!==rows.at(-1).date||t.stale||t.noTrades)throw Error(label+' 缺少同日有效快照')
    if(id==='FROMOPEN'){
      if(!Number.isFinite(t.time))throw Error('FROMOPEN 缺少快照时间')
      const m=Math.floor(t.time/60000+480)%1440
      return latest(label,Math.min(120,Math.max(0,m-570))+Math.min(120,Math.max(0,m-780)))
    }
    return latest(label,quoteValue(t,id))
  }
  const chipCache=new Map()
  const sarCache=new Map(),periods=new Map(),rawPeriods=new WeakMap(),optional=new WeakSet()
  if(words.has('DRAWNULL'))optional.add(vars.get('DRAWNULL'))
  if(words.has('TR'))vars.set('TR',rows.map((r,i)=>{
    const prev=rows[i-1]?.c
    return prev==null?r.h-r.l:Math.max(r.h,prev)-Math.min(r.l,prev)
  }))
  const dateFields=['WEEKOFYEAR','MONTH','DATE','YEAR','DAY','WEEKDAY','HOUR','MINUTE','TIME','TIME2'].filter(k=>words.has(k))
  if(dateFields.length||tokens.some(t=>t.word.startsWith('"'))){
    if(rows.some(r=>!/^\d{4}-\d{2}-\d{2}/.test(r.date)||!Number.isFinite(Date.parse(r.date.slice(0,10)))))throw Error('跨周期引用需要带日期的 K 线')
    for(const field of dateFields)vars.set(field,rows.map(({date})=>{
      const d=date.slice(0,10)
      if(field==='MONTH')return +d.slice(5,7)
      if(field==='YEAR')return +d.slice(0,4)
      if(field==='DAY')return +d.slice(8,10)
      if(field==='DATE')return +d.replaceAll('-','')-19000000
      if(field==='WEEKOFYEAR'){
        const day=new Date(d)
        day.setUTCDate(day.getUTCDate()+4-(day.getUTCDay()||7))
        return 1+Math.floor((day-Date.UTC(day.getUTCFullYear(),0,1))/604800000)
      }
      if(field==='WEEKDAY')return new Date(d).getUTCDay()
      if(!/[T ]\d\d:\d\d/.test(date)){warnings.add('时分字段需要分钟线');return null}
      const h=+date.slice(11,13),m=+date.slice(14,16)
      return field==='HOUR'?h:field==='MINUTE'?m:field==='TIME'?h*100+m:h*10000+m*100+(+date.slice(17,19)||0)
    }))
  }
  let dif,dea,histogram
  function atom(){
    const fnIndex=i
    let s=next()
    const fnToken=at
    if(peek()==='#'&&/^(O|OPEN|H|HIGH|L|LOW|C|CLOSE|V|VOL|VOLUME|AMO|AMOUNT)$/.test(s)){
      next();s='"'+s+'#'+next()+'"';at=fnToken
    }
    if(s.startsWith('"')){
      const local=/^"([^".#]+)\.([^".#]+)"$/.exec(s)
      if(local){
        const [,name,field]=local
        if(notes?.analytical)throw Error('本地指标互引仅供图表使用，分析前请展开公式')
        const source=globalThis.lookupStudy?.(name)
        if(!source)throw Error('指标库未找到 '+name)
        const chain=notes?.chain||[]
        if(chain.includes(name)||chain.length>=5)throw Error('指标循环引用或超过五层 '+name)
        const cache=notes?.studyResults||studyResults
        if(!cache.has(name)){
          if(cache.size>=12)throw Error('本地引用最多 12 个指标')
          cache.set(name,null)
          const detail={chain:[...chain,name],studyResults:cache}
          cache.set(name,tdx(source,rows,detail))
          for(const message of detail.warnings||[])warnings.add(name+' · '+message)
        }
        const line=cache.get(name)?.find(v=>v.kind==='line'&&v.label===field)
        if(!line)throw Error('找不到指标输出 '+s)
        warnings.add('引用本地指标 '+name+'，仅供图表使用')
        return line.values
      }
      const ref=periodReference(s)
      if(!ref)throw Error('暂不支持引用 '+s+'，请核对指标名称、输出和周期')
      if(!periods.has(s)){
        if(periods.size>=32)throw Error('跨周期引用最多 32 项')
        periods.set(s,periodSeries(rows,ref))
      }
      const values=periods.get(s)
      if(ref.family==='RAW')rawPeriods.set(values,ref)
      warnings.add(ref.desc)
      if(values.at(-1)==null)warnings.add('历史不足，请加载更多'+ref.unit+'线数据')
      warnings.add('按当前 K 线逐根试算，建议在日线使用')
      return values
    }
    if(s.startsWith("'"))return rows.map(()=>s.slice(1,-1))
    if(['CODE','STKNAME','SETCODE'].includes(s)&&cnDaily&&!vars.has(s)){
      if(s==='STKNAME')warnings.add('证券名称为当前名称')
      return literal(s==='CODE'?security.name.slice(0,6):s==='STKNAME'?security.title:({SZ:0,SH:1,BJ:2})[security.name.slice(-2)])
    }
    if(s==='FROMOPEN')return live(s)
    if(s==='HYBLOCK'&&rows.some(r=>r.tdxReport?.industry)){
      if(notes?.analytical)throw Error('行业分类仅供图表展示，未验证历史分类')
      return rows.map(r=>r.tdxReport?.industry??null)
    }
    if(['HYBLOCK','GNBLOCK','DYBLOCK','FGBLOCK','ZDBLOCK'].includes(s)){
      warnings.add('板块资料缺失，相关文字省略')
      return rows.map(()=>null)
    }
    if(s==='MACD'&&peek()==='.'){
      next()
      const field=next(),close=vars.get('C')
      const ema=(v,n)=>calc('EMA',[v,literal(n)])
      dif??=combine('-',ema(close,12),ema(close,26))
      if(field==='DIF'||field==='DIFF')return dif
      dea??=ema(dif,9)
      if(field==='DEA')return dea
      if(field==='MACD')return histogram??=dif.map((v,j)=>v==null||dea[j]==null?null:2*(v-dea[j]))
      throw Error('未知 MACD 输出 '+field)
    }
    if(s==='('){const a=expr();take(')');return a}
    if(s==='-')return atom().map(x=>x==null?null:-x)
    if(s==='+')return atom()
    if(/^[.\d]/.test(s)&&Number.isFinite(Number(s)))return literal(Number(s))
    if(peek()!=='('){
      if(Object.hasOwn(flowKeys,s)){
        if(rows.some(r=>r.date?.length!==10))throw Error('资金净额仅支持 A 股日线')
        if(!vars.has(s))vars.set(s,fieldValues(s,r=>r.tdxNet?.[flowKeys[s]]))
        warnings.add('资金净额为东方财富日线数据，单位元，非逐笔买卖额')
        return vars.get(s)
      }
      if(s==='DARKFLOW'||s==='LIGHTFLOW'){
        if(!vars.has(s))vars.set(s,fieldValues(s,r=>r.tdxFlow?.[s==='DARKFLOW'?'dark':'light']))
        warnings.add('明暗资金仅近期 A 股日线有效，盘后发布，避免当日回测引用')
        return vars.get(s)
      }
      if(!vars.has(s)&&/^INDEX[COHLVA]$/.test(s)){
        const key=s==='INDEXA'?'amount':s.at(-1).toLowerCase()
        vars.set(s,fieldValues(s,r=>r.tdxIndex?.[key]))
      }
      if(!vars.has(s)&&['AMOUNT','AMO'].includes(s)){
        if(lots&&!rows.some(r=>Number.isFinite(r.amount))){
          warnings.add('成交额缺失，相关值留空')
          vars.set(s,literal(null))
        }else vars.set(s,fieldValues(s,r=>r.amount))
      }
      if(!vars.has(s)&&['CAPITAL','TOTALCAPITAL'].includes(s)&&!notes?.analytical){
        const v=(notes?.shares||globalThis.formulaShares?.(rows))?.[s]
        if(Number.isFinite(v)){
          warnings.add(s+' 由市值与现价估算，仅末根有效')
          return rows.map((_,j)=>j===rows.length-1?v:null)
        }
      }
      if(chartOnly&&!vars.has(s)&&['CAPITAL','TOTALCAPITAL'].includes(s)){
        warnings.add(s+' 缺少股本，相关值留空')
        return literal(null)
      }
      if(!vars.has(s)&&['AMOUNT','AMO','CAPITAL','TOTALCAPITAL','INDEXC','INDEXH','INDEXL','INDEXO','INDEXV'].includes(s))throw Error(s+' 缺少对应的逐周期行情数据，不能用当前快照代替')
      if(!vars.has(s))throw Error('未知变量或符号 '+s)
      return vars.get(s)
    }
    next()
    const args=[expr()]
    while(peek()===','){next();args.push(expr())}
    take(')')
    at=fnToken
    if(drawings.has(s))throw Error('绘图函数请单独使用，或用 A:='+s+'(...) 保存条件')
    if(['BLOCKSETNUM','HORCALC','INSUM','INSORT'].includes(s)){
      currentOnly(s)
      if(args.length!==(s==='BLOCKSETNUM'?1:4)||typeof args[0][0]!=='string'||args[0].some(v=>v!==args[0][0]))throw Error(s+' 需要固定分组名和正确参数')
      warnings.add('横向统计按不复权日线计算，成交量单位为手')
      const members=instrument.members?.(args[0][0])
      return latest(s,blockMeasure(s,args,members,security,rows.at(-1).date,budget))
    }
    if(s==='PLOYLINE'||s==='POLYLINE'){
      if(notes?.collectSignals||notes?.screen)throw Error('折线依赖后续顶点，仅限图表')
      if(args.length!==2)throw Error(s+' 需要条件与价格')
      const path=rows.map(()=>null)
      let last=-1
      for(let j=0;j<rows.length;j++){
        const v=args[1][j]
        if(!args[0][j]||!Number.isFinite(v))continue
        if(last>=0)for(let k=last+1;k<j;k++)path[k]=path[last]+(v-path[last])*(k-last)/(j-last)
        path[j]=v;last=j
      }
      return path
    }
    if(s==='COUNT'&&args[1]?.some(n=>n>rows.length)&&args[1].some(n=>n!==args[1][0]))warnings.add('COUNT 周期超过样本，检查是否误用成交量')
    if(s==='ZTPRICE'||s==='DTPRICE')warnings.add('限价按 0.01 取整，请核对涨跌幅及复权口径')
    if(chartOnly&&s==='CON2STR')return calc(s,args).map(value=>value??'—')
    if(['NAMELIKE','NAMEINCLUDE','CODELIKE','DYNAINFO','GPJYVALUE'].includes(s)){
      if(!cnDaily)throw Error(s+' 需要 A 股个股日线')
      if(s==='NAMELIKE'||s==='NAMEINCLUDE'||s==='CODELIKE'){
        if(args.length!==1||typeof args[0][0]!=='string')throw Error(s+' 需要一个字符串前缀')
        const text=s==='CODELIKE'?security.name.slice(0,6):security.title?.replace(/^(XD|XR|DR)\s*/i,'')
        if(!text||text===security.name)throw Error('缺少证券名称')
        if(s!=='CODELIKE')warnings.add('按当前证券名称匹配，历史更名不回溯')
        if(s==='NAMEINCLUDE')return literal(+text.toUpperCase().includes(args[0][0].toUpperCase()))
        return literal(+text.toUpperCase().startsWith(args[0][0].replaceAll('\\*','*').toUpperCase()))
      }
      if(s==='DYNAINFO'){
        if(args.length!==1)throw Error('DYNAINFO 需要一个参数')
        const id=constant(args[0])
        if(id===8)return rows.map(r=>r.v==null?null:r.v/100)
        if(id===37){
          warnings.add('换手率按逐日行情换手率换算，股本口径可能不同')
          return fieldValues('DYNAINFO(37)',r=>Number.isFinite(r.turn)&&r.turn>=0?r.turn/100:null)
        }
        if([3,4,5,6,7,10,11,12,13,14,17,20,21,22,23,58,59].includes(id))return live(id)
        if(id!==15)throw Error('未接入 DYNAINFO('+id+')')
      }else if(args.length!==3||constant(args[0])!==25||constant(args[1])!==1||constant(args[2])!==0)throw Error('仅支持 GPJYVALUE(25,1,0)')
      warnings.add('近五日竞价按 09:30 首笔分时近似，缺失留空')
      const opening=rows.map(r=>s==='DYNAINFO'?r.tdxOpen?.amount??null:r.tdxOpen?.lots??null)
      optional.add(opening)
      return opening
    }
    if(['MA','EMA','REF','HHV','LLV','SUM'].includes(s)&&args.length===2&&rawPeriods.has(args[0])){
      const ref=rawPeriods.get(args[0]),n=constant(args[1],s==='MA'||s==='EMA'?1:0)
      const values=rawWindow(rows,args[0],ref,s,n)
      if(values.at(-1)==null)warnings.add('历史不足，请加载至少 '+n+' '+ref.unit+'数据')
      return values
    }
    if(s==='BETA'){
      if(args.length!==1)throw Error('BETA 需要 1 个参数')
      const returns=a=>a.map((v,i)=>v!=null&&a[i-1]?v/a[i-1]-1:null)
      return calc('BETAEX',[returns(rows.map(r=>r.c)),returns(fieldValues('INDEXC',r=>r.tdxIndex?.c)),args[0]])
    }
    if(s==='REFDATE'){
      if(args.length!==2)throw Error('REFDATE 需要两个参数')
      const byDay=new Map(rows.map((r,j)=>[Number(r.date.slice(0,10).replaceAll('-',''))-19000000,args[0][j]]))
      return args[1].map(v=>byDay.get(v)??null)
    }
    if(s==='INBLOCK'){
      if(args.length!==1||typeof args[0][0]!=='string')throw Error('INBLOCK 需要一个板块名称')
      if(!security||!/^\d{6}\.(SH|SZ|BJ)$/.test(security.name))throw Error('INBLOCK 需要 A 股个股图表')
      const {name,title}=security,block=args[0][0].trim()
      if(args[0].some(v=>v!==args[0][0]))throw Error('INBLOCK 需要固定板块名称')
      if(block==='自选股'||/^MY\./i.test(block)){
        currentOnly(s)
        const members=instrument.members?.(block)
        if(!Array.isArray(members))throw Error('未找到指定自选分组')
        return latest(s,+members.some(item=>item.name===name))
      }
      const member=exchangeBlock(name,block)
      if(member!==undefined)return literal(+member)
      if(block==='ST板块'){
        if(notes?.analytical||notes?.collectSignals)throw Error('ST 板块仅供图表查看，缺少历史状态')
        warnings.add('ST 板块按当前证券名称判断，历史状态可能不同')
        return literal(title&&title!==name?+(/^(?:XD|XR|DR)?S?\*?ST/i.test(title)):null)
      }
      const code=/^BK\d{4,6}$/i.test(block)
      if(code||/^(?:行业[:：]|HY\.).+/i.test(block)){
        if(notes?.analytical||notes?.collectSignals)throw Error('行业分类仅供图表展示，未验证历史分类')
        warnings.add('行业按财报来源匹配，分类与通达信可能不同')
        const target=code?block.toUpperCase():block.slice(3).trim()
        return fieldValues('INBLOCK',r=>{
          const value=r.tdxReport?.[code?'board':'industry']
          return value?+(value===target):null
        })
      }
      throw Error('INBLOCK 请使用交易板块、行业加冒号和名称或行业 BK 代码')
    }
    if(['PEAK','TROUGH','PEAKBARS','TROUGHBARS','ZIG','ZIGA'].includes(s))return swings(s,args,rows)
    if(s==='SAR'||s==='SARTURN'){
      if(args.length!==3)throw Error(s+' 需要 3 个参数')
      warnings.add('SAR 按窗口极值初始化，转向点可能与通达信不同')
      const n=constant(args[0],2),step=sarPercent(args[1]),limit=sarPercent(args[2])
      const key=n+','+step+','+limit
      let pair=sarCache.get(key)
      if(!pair){
        pair=parabolic(rows,n,step,limit)
        if(sarCache.size<8)sarCache.set(key,pair)
      }
      if(pair.values.at(-1)==null)warnings.add('SAR 需要连续有效的高低收盘价，请检查周期与缺失数据')
      return s==='SARTURN'?pair.turns:pair.values
    }
    if(s==='TFILT'){
      if(args.length!==5)throw Error('TFILT 需要 5 个参数')
      const stamp=(day,time)=>day*10000+time
      const from=stamp(constant(args[1],0,9999999),constant(args[2],0,2359))
      const to=stamp(constant(args[3],0,9999999),constant(args[4],0,2359))
      if(from>to)throw Error('TFILT 起始时间晚于结束时间')
      return rows.map(({date},j)=>{
        const t=stamp(+date.slice(0,10).replaceAll('-','')-19000000,Number(date.slice(11,16).replace(':','')))
        return t>=from&&t<=to?args[0][j]:null
      })
    }
    if(s==='FINANCE'){
      if(args.length!==1)throw Error('FINANCE 需要一个字段编号')
      const id=constant(args[0]),key=financeKeys[id]
      if(id===2){
        if(!cnDaily)throw Error('FINANCE(2) 需要 A 股个股日线')
        return literal(({SZ:0,SH:1,BJ:2})[security.name.slice(-2)])
      }
      if(id===36){
        if(!cnDaily)throw Error('FINANCE(36) 需要 A 股个股日线')
        warnings.add('股东权益比采用已公告权益与总资产之比，单位 %')
        return fieldValues('FINANCE(36)',r=>{
          const b=r.tdxBalance
          return b?.assets>0&&Number.isFinite(b.equity)?100*b.equity/b.assets:null
        })
      }
      if(id===40){
        if(!cnDaily)throw Error('FINANCE(40) 需要 A 股个股日线')
        warnings.add('流通市值按已公告流通股数与同日不复权收盘价估算，单位元')
        return fieldValues('FINANCE(40)',r=>r.tdxEquity?.listed>0&&r.tdxEquity.rawClose>0?r.tdxEquity.listed*r.tdxEquity.rawClose:null)
      }
      if(id===3||id===46){
        if(!cnDaily)throw Error('FINANCE('+id+') 需要 A 股个股日线')
        if(id===3)return literal(security.name.endsWith('.BJ')?2:/^30[01]/.test(security.name)?3:/^68[89]/.test(security.name)?4:/^(60|00)/.test(security.name)?1:9)
        warnings.add('自由流通股本按已公告股本变动匹配，口径可能有差异')
        if(!rows.some(r=>r.tdxFree>0))warnings.add('暂无自由流通股本，相关值留空')
        return rows.map(r=>r.tdxFree??null)
      }
      if((id===1||id===7)&&cnDaily&&Object.hasOwn(rows.at(-1),'tdxEquity')){
        const field=id===1?'total':'listed'
        warnings.add('股本按变动日与公告日匹配，公告当日不提前使用')
        return fieldValues('FINANCE('+id+')',r=>r.tdxEquity?.[field])
      }
      if(id===7&&!notes?.analytical&&!notes?.screen&&!notes?.collectSignals){
        const lots=(notes?.shares||globalThis.formulaShares?.(rows))?.CAPITAL
        if(Number.isFinite(lots)&&lots>0){
          warnings.add('FINANCE(7) 由流通市值与现价估算，仅末根有效')
          return rows.map((_,j)=>j===rows.length-1?Math.round(lots*100):null)
        }
      }
      if((id===1||id===7)&&!chartOnly)throw Error('FINANCE('+id+') 缺少对应的逐周期行情数据，请检查日线和数据源')
      if(!key&&chartOnly&&[1,7,42].includes(id)){
        warnings.add('FINANCE('+id+') 未接入，相关值留空')
        return literal(null)
      }
      if(!key)throw Error('未接入 FINANCE('+id+')，支持 '+Object.keys(financeKeys).join('、'))
      const table=financeTable(id)
      if(id===18||id===32)warnings.add('每股数据按报告期股本估算，非一元面值可能有偏差')
      if(id===26)warnings.add('总现金流量按现金及现金等价物净增加额近似')
      if(id===29)warnings.add('税后利润按利润总额减所得税费用估算')
      warnings.add('财报按公告日之后的日线生效，可能含后续修订')
      if(id===33)warnings.add('FINANCE(33) 按基本每股收益和报告期月份年化估算')
      return fieldValues('FINANCE('+id+')',r=>{
        if(id===37){
          const month=Number(r.tdxReport?.date?.slice(5,7))
          return [3,6,9,12].includes(month)?month/3:null
        }
        const value=r[table]?.[key]
        if(id!==33)return value
        const month=Number(r.tdxReport?.date?.slice(5,7))
        return Number.isFinite(value)&&[3,6,9,12].includes(month)?value*12/month:null
      })
    }
    if(s==='EMA'&&args.length===2&&tokens[i-3]?.word===','&&tokens[i-2]?.word==='0'){
      warnings.add('EMA 零周期按 1 期兼容，直接使用输入值，请核对原指标')
      return args[0]
    }
    if(chipNames.has(s)){
      if(args.length!==(s==='WINNER'||s==='COST'?1:2))throw Error(s+' 参数数量不正确')
      if(unusedChipLines.has(statementStart)){
        warnings.add('未参与输出的筹码变量已跳过')
        return rows.map(()=>null)
      }
      warnings.add('筹码为日线换手率估算，最多 250 日、241 档，按成交均价加权，非真实持仓')
      const values=chipValues(s,rows,args,chipCache)
      if(values.at(-1)==null)warnings.add('末根筹码不可用，请检查历史换手率')
      return values
    }

    if(s.startsWith('L2_'))throw Error(s+' 需要 Level-2 行情，当前公式引擎未接入')
    if(s==='DMA'&&args.length===2&&!notes?.analytical&&!notes?.collectSignals){
      const weights=args[1]
      if(weights.some(w=>w!=null&&(w<0||w>1))&&weights.some(w=>w!=null&&w>=0&&w<=1)){
        warnings.add('DMA 部分动态权重越界，图表按 0 至 1 截断，结果为近似值')
        args[1]=weights.map(w=>w==null?null:Math.max(0,Math.min(1,w)))
      }
    }
    // Only explicit missing values may select an IF fallback. Unwarmed
    // moving averages and missing ordinary price data remain unknown.
    if(['IF','IFF','IFN'].includes(s)&&optional.has(args[0]))args[0]=args[0].map(v=>v??0)
    // Reuse identical windows only within this evaluation and by input identity.
    if(args.length===2&&fixedLiterals.has(args[1])&&['MA','EMA','HHV','LLV','HHVBARS','LLVBARS','SUM','STD','STDP','VAR','VARP','WMA'].includes(s)){
      let windows=repeatedWindows.get(args[0])
      if(!windows)repeatedWindows.set(args[0],windows=new Map())
      const key=s+':'+args[1][0]
      if(windows.has(key))return windows.get(key)
      const series=calc(s,args)
      if(windows.size<12)windows.set(key,series)
      return series
    }
    const series=calc(s,args)
    if(trace&&['CROSS','LONGCROSS','BARSLAST','COUNT','EVERY','EXIST'].includes(s))record(fnIndex,i,series,['CROSS','LONGCROSS','EVERY','EXIST'].includes(s))
    if(s==='NULLIF'||(['IF','IFF','IFN'].includes(s)&&args.slice(1).some(x=>optional.has(x))))optional.add(series)
    return series
  }
  function expr(p=1){
    const begin=i
    let a=atom()
    while(rank.get(peek())>=p){
      const op=next()
      const left=a,right=expr(rank.get(op)+1)
      a=combine(op,left,right)
      if(trace&&rank.get(op)<=3)record(begin,i,a,true,rank.get(op)===3?[left.at(-1),right.at(-1)]:undefined)
      if(optional.has(left)||optional.has(right))optional.add(a)
    }
    return a
  }
  function graphic(name){
    take('(')
    const args=[expr()]
    while(peek()===','){next();args.push(expr())}
    take(')')
    const [a,b,c,d,e]=args
    if(args.length!==({DRAWBAND:4,DRAWKLINE:4,DRAWNUMBER:3,DRAWTEXT_FIX:5,DRAWNUMBER_FIX:5,PARTLINE:3,DRAWSL:5,DRAWRECTREL:5,DRAWGBK:6})[name])throw Error(name+' 参数数量错误')
    if(name==='PARTLINE')return {kind:'part',values:a,inks:b,direction:constant(c,0,1)}
    if(name==='DRAWSL')return {kind:'slope',values:b.map((v,j)=>a[j]?v:null),slopes:c,lengths:d,directions:e}
    if(name==='DRAWRECTREL')return {kind:'fixed',values:a,rect:args.map(x=>x.at(-1))}
    if(name==='DRAWGBK'){
      if(!b.at(-1)&&!c.at(-1))throw Error('DRAWGBK 暂不支持外部图片')
      return {kind:'fixed',values:a,background:a.at(-1)?[b.at(-1),c.at(-1),d.at(-1)]:null}
    }
    if(name==='DRAWNUMBER_FIX')return {kind:'fixed',values:a,text:a.at(-1)&&Number.isFinite(e.at(-1))?e.at(-1).toFixed(2):null,x:b.at(-1),y:c.at(-1),align:d.at(-1)}
    if(name==='DRAWBAND')return {kind:'band',values:a,base:c,colors:b,reverse:d}
    if(name==='DRAWKLINE')return {kind:'candle',values:a,base:c,open:b,close:d}
    if(name==='DRAWNUMBER')return {kind:'number',values:b.map((v,j)=>a[j]?v:null),numbers:c}
    let text=a.at(-1)?e.at(-1):null
    if(typeof text==='string'&&/^¡¾[\x20-\xff]+¡¿$/.test(text)){
      try{
        const decoded=new TextDecoder('gb18030',{fatal:true}).decode(Uint8Array.from(text,ch=>ch.charCodeAt(0)))
        if(/^【.*[一-龥].*】$/.test(decoded)){text=decoded;warnings.add('已修复固定文字的中文编码')}
      }catch{}
    }
    return {kind:'fixed',values:a,text,x:b.at(-1),y:c.at(-1),align:d.at(-1)}
  }
  const aliases=new Map([['V','成交量'],['VOL','成交量'],['C','收盘价'],['CLOSE','收盘价']])
  function describeTrigger(code){
    const cross=/^CROSS\(([^(),]+),([^(),]+)\)(.*)$/.exec(code)
    if(!cross)return code
    const [,a,b,rest]=cross
    const label=x=>aliases.get(x)||x
    const action=Number.isFinite(Number(a))?label(b)+'跌破'+a:label(a)+'上穿'+label(b)
    if(!rest)return action
    if(rest.startsWith(' AND COUNT(CROSS('+a+','+b+'),')&&rest.endsWith(')=1'))return action+'（首次）'
    return action+rest
  }
  function expressionText(start){
    return tokens.slice(start,i).map(t=>['AND','OR'].includes(t.word)?' '+t.word+' ':t.word).join('')
  }
  // Slice only the definitions needed by each marker, preserving declaration order.
  const definitions=new Map()
  function markerSource(start,end,conditionEnd){
    const dependencies=new Set(tokens.slice(start,end).map(t=>t.word))
    const prelude=[]
    for(const [name,definition] of [...definitions].reverse()){
      if(!dependencies.has(name))continue
      prelude.unshift(name+':='+definition.map(t=>t.word).join(' ')+';')
      for(const t of definition)dependencies.add(t.word)
    }
    const test=tokens.slice(start,conditionEnd).map(t=>t.word).join(' ')
    const price=tokens.slice(conditionEnd+1,end).map(t=>t.word).join(' ')
    return prelude.join('\n')+'\nWD命中:IF('+test+',('+price+')=('+price+'),0);'
  }
  function drawing(name,binding){
    take('(')
    const start=i,when=expr(),trigger=expressionText(start),conditionEnd=i;take(',')
    if(trace)record(start,conditionEnd,when,true)
    const values=expr().map((v,j)=>when[j]?v:null)
    const priceEnd=i
    take(',')
    let obj={values,kind:'signal',label:name}
    if(trace)traceTriggers.set(obj,when.some(Boolean))
    if(Number.isFinite(Number(tokens.slice(conditionEnd+1,priceEnd).map(t=>t.word).join(''))))obj.fixedHeight=true
    if(name==='DRAWTEXT'){
      const txt=next()
      if(!/^'[^']{1,24}'$/.test(txt))throw Error('文字需用单引号包围，限 24 字符')
      obj.text=txt.slice(1,-1)
      if(!/[\p{L}\p{N}]/u.test(obj.text)){
        obj.trigger=trigger
        obj.meaning=describeTrigger(trigger)
      }
    }else if(name==='DRAWICON'){
      obj.trigger=trigger
      obj.meaning=describeTrigger(trigger)
      obj.icon=constant(expr(),1,49)
      obj.text=({1:'▲',2:'▼',9:'★',23:'⚑',27:'◆',32:'↑',33:'↓'})[obj.icon]||'◉'+obj.icon
      if(obj.icon>2)warnings.add('图标使用近似符号')
      obj.color=({1:'#ffda55',2:'#74c5ff',9:'#ffe15c',23:'#c9a0ff',27:'#82deff',32:'#ffba55',33:'#ed9cff'})[obj.icon]||'#ffda55'
    }else{
      const baseStart=i
      obj.kind='stick';obj.base=expr().map((v,j)=>when[j]?v:null)
      const first=tokens.slice(conditionEnd+1,priceEnd).map(t=>t.word).join('')
      const second=expressionText(baseStart)
      if([first,second].some(v=>/^0(?:\.0+)?$/.test(v)))obj.zeroBased=true
      if([first,second].every(v=>Number.isFinite(Number(v))))obj.fixedRange=true
      take(',')
      const size=expr()
      if(size.every(v=>v===-1)){obj.size=0;warnings.add('STICKLINE 宽度 -1 按细线显示')}
      else obj.size=width(size)
      take(',')
      const hollow=expr()
      try{obj.hollow=constant(hollow,0,1)}catch{throw Error('STICKLINE 最后一项请填 0（实心）或 1（空心）')}
    }
    take(')')
    if(notes?.collectSignals&&obj.kind==='signal')obj.scanSource=markerSource(start,priceEnd,conditionEnd)
    if(binding){
      if(notes?.collectSignals)definitions.set(binding,tokens.slice(start,conditionEnd))
      vars.set(binding,when.map(v=>Number(Boolean(v))))
      notes?.bindings?.push(binding)
    }
    return obj
  }
  function style(obj){
    while(peek()===','||peek()==='DOTLINE'||/^LINETHICK[0-6]$/.test(peek())||peek()==='NODRAW'||peek()?.startsWith('COLOR')){
      if(peek()===',')next()
      const s=next()
      if(/^COLOR[0-9A-F]{6}$/.test(s))obj.color='#'+s.slice(9)+s.slice(7,9)+s.slice(5,7)
      else if(s.startsWith('COLOR')&&Object.hasOwn(palette,s.slice(5)))obj.color=palette[s.slice(5)]
      else if(/^LINETHICK[1-6]$/.test(s))obj.thickness=Number(s.at(-1))
      else if(s==='COLORSTICK'||s==='STICK')obj.kind=s==='STICK'?'bar':'hist'
      else if(s==='DOTLINE')obj.dash=[4,3]
      else if(s==='POINTDOT')obj.dash=[1,4]
      else if(s==='VOLSTICK'){obj.kind='volume';obj.rising=rows.map(r=>r.c>=r.o)}
      else if(s==='LINESTICK')obj.lineStick=true
      else if(s==='CROSSDOT')obj.kind='crossdot'
      else if(s==='CIRCLEDOT')obj.kind='dots'
      else if(s==='DRAWABOVE')obj.above=true
      else if(s==='NOFRAME')obj.noFrame=true
      else if(s==='NODRAW'||s==='LINETHICK0')obj.kind='hidden'
      else throw Error('暂不支持样式 '+s)
    }
  }
  try{
    while(i<tokens.length){
      statementStart=i
      const name=next()
      if(name===';')continue
      let obj
      if(['DRAWBAND','DRAWKLINE','DRAWNUMBER','DRAWTEXT_FIX','DRAWNUMBER_FIX','DRAWGBK','PARTLINE','DRAWSL','DRAWRECTREL'].includes(name)&&peek()==='(')obj=graphic(name)
      else if(['IF','DRAWLINE','PLOYLINE','POLYLINE'].includes(name)&&peek()==='('){i--;obj={kind:'line',label:name==='IF'?'条件线':'连线',values:expr()}}
      else if(drawings.has(name)&&peek()==='(')obj=drawing(name)
      else{
        if(!/^[A-Z_\u4e00-\u9fff【】▲▼◆★]/.test(name)||vars.has(name))throw Error('名称无效或重复 '+name)
        const show=peek()!==':='
        take(show?':':':=')
        if(drawings.has(peek())&&tokens[i+1]?.word==='('){
          const draw=drawing(next(),name)
          if(trace&&!show)trace.hidden.push({name,kind:tokens[statementStart+2].word,line:tokens[statementStart].line})
          if(show)obj=draw
          else style(draw)
        }else{
          const start=i,values=expr()
          if(notes?.collectSignals)definitions.set(name,tokens.slice(start,i))
          const expression=expressionText(start)
          const mean=/^(E?MA)\((?:C|CLOSE),(\d+)\)$/.exec(expression)
          if(mean)aliases.set(name,mean[1]+mean[2])
          vars.set(name,values)
          if(trace&&!show){
            if(tokens.slice(start,i).some(t=>t.word==='DRAWLINE'))trace.hidden.push({name,kind:'DRAWLINE',line:tokens[statementStart].line})
            record(statementStart,statementStart+1,values)
          }
          if(/^(?:V|VOL|VOLUME|AMO|AMOUNT|FINANCE\(\d+\)|MACD\.(?:DIF{1,2}|DEA|MACD)|(?:E?MA|SUM)\((?:V|VOL|VOLUME|AMO|AMOUNT),\d+\))$/.test(expression))nonPriceSeries.add(values)
          if(/^(?:[OHLC]|OPEN|HIGH|LOW|CLOSE|(?:E?MA|REF|HHV|LLV)\((?:[OHLC]|OPEN|HIGH|LOW|CLOSE),\d+\))$/.test(expression))priceSeries.add(values)
          if(show)obj={label:name,values,kind:'line'}
          else style({})
        }
      }
      if(obj){
        if(name.startsWith('NOTEXT'))obj.noText=true
        style(obj);out.push(obj)
        if(trace&&obj.kind==='hidden')trace.hidden.push({name,kind:'NODRAW',line:tokens[statementStart].line})
      }
      if(out.length>80||vars.size>180)throw Error('输出或变量过多')
      if(peek())take(';')
    }
    if(!out.length&&trace?.hidden.length)throw Error('没有可见输出，请检查隐藏绘图')
    if(!out.length)throw Error('请用冒号输出数值，或添加绘图指令')
    for(const [index,item] of out.entries()){
      const nextItem=out[index+1]
      if(item.kind==='fixed'&&/[:：]$/.test(item.text)&&nextItem?.kind==='fixed'&&item.y===nextItem.y&&nextItem.text==null)item.text=null
      for(let j=0;j<item.values.length;j++){
        const v=item.values[j]
        if(v!=null&&!Number.isFinite(v))throw Error('数值输出不能使用文字或颜色')
      }
    }
    if(trace){
      const visible=out.filter(x=>x.kind!=='hidden')
      trace.draws=visible.filter(x=>['stick','signal'].includes(x.kind)).map(x=>{
        let hits=0,last
        x.values.forEach((v,j)=>{
          if(Number.isFinite(v)&&(x.kind!=='stick'||Number.isFinite(x.base[j])&&x.base[j]!==v)){hits++;last=rows[j].date}
        })
        return {name:x.label,hits,last,latest:Number.isFinite(x.values.at(-1))&&(x.kind!=='stick'||Number.isFinite(x.base.at(-1))&&x.base.at(-1)!==x.values.at(-1)),triggered:traceTriggers.get(x)}
      })
      if(visible.length===1&&visible[0].kind==='line'&&conditionSeries.has(visible[0].values)){
        const values=visible[0].values
        trace.conditionOnly={known:values.some(Number.isFinite),hits:values.filter(Boolean).length,latest:values.at(-1)}
      }
      trace.empty=!visible.some(x=>!['stick','signal'].includes(x.kind)&&x.values.some(Number.isFinite))&&!trace.draws.some(x=>x.hits)
    }
    if(notes)notes.warnings=[...warnings]
    return out
  }catch(e){
    const token=at||{line:1,pos:0,word:''}
    const col=token.pos-src.lastIndexOf('\n',token.pos-1)
    let tip=''
    if(token.word==='\\')tip='请删除多余反斜杠'
    else if(e.message.startsWith('需要 ;'))tip='请检查上一条语句末尾的英文分号'
    else if(e.message.startsWith('未知变量'))tip='检查拼写，变量需先用 := 定义'
    else if(e.message.startsWith('暂不支持样式'))tip='可改用 COLORRED 或 COLOR 加六位色值'
    else if(e.message.startsWith('暂不支持函数'))tip='按 Ctrl + 空格查看支持的函数'
    const err=Error('第 '+token.line+' 行 · 第 '+col+' 列 · '+e.message+(tip?'。'+tip:''))
    err.position=token.pos
    err.length=token.word.length
    throw err
  }
}
globalThis.tdx.cleanSource=(src,start=0,end=src.length)=>{
  if(src.length>12000)return src
  const skip=new Set(tokenize(src).escapes.filter(p=>p>=start&&p<end))
  return skip.size?src.split('').filter((_,i)=>!skip.has(i)).join(''):src
}
globalThis.tdx.financeTable=financeTable
globalThis.tdx.referenceTables=referenceTables
globalThis.tdx.flowKeys=Object.freeze(flowKeys)
globalThis.tdx.paneDrawings=function(output,bars){
 const plots=output.filter(x=>!['fixed','hidden','signal'].includes(x.kind))
 const kdj=['K','D','J'].every(name=>plots.some(x=>x.label?.toUpperCase()===name))
 const separate=plots.filter(x=>nonPriceSeries.has(x.values)||['volume','hist','bar'].includes(x.kind)||
   !priceSeries.has(x.values)&&(/^(?:DIF{1,2}|DEA|MACD|RSI\d*|KDJ|MFI|CCI|OBV|WR\d*|ROC|BIAS\d*|MAVOL\d*|VOL\d*)$/i.test(x.label)||
   kdj&&/^[KDJ]$/i.test(x.label))||
   x.kind==='line'&&/^(XG|选股)$/i.test(x.label)&&x.values.every(v=>v==null||v===0||v===1))
 if(plots.length&&separate.length===plots.length)return output
 const sticks=output.filter(l=>l.kind==='stick')
 if(!sticks.length)return separate
 if(output.some(l=>l.zeroBased)){
   if(output.every(l=>['signal','fixed','hidden'].includes(l.kind)||l.kind==='stick'&&(l.zeroBased||l.fixedRange)))return output
   return output.filter(l=>separate.includes(l)||l.kind==='stick'&&(l.fixedRange||l.zeroBased)||l.kind==='signal'&&l.fixedHeight)
 }
 // Synthetic volume candles and their average share a scale far above prices.
 const visible=output.filter(l=>['line','stick'].includes(l.kind))
 let samples=0
 for(const l of visible){
   let count=0
   for(let j=bars.length-1;j>=0&&count<12;j--){
     const v=l.values[j]
     if(!Number.isFinite(v)||!(bars[j].c>0))continue
     if(v<=100*bars[j].c)return separate
     count++;samples++
   }
 }
 return samples>=3?output:separate
}
globalThis.tdx.financeFields=Object.freeze(financeKeys)
globalThis.tdx.periodReference=periodReference
globalThis.tdx.hasAuctionFallback=source=>{
 const clean=source.replace(/\{[^{}]*\}|'[^']*'/g,'').replace(/\s|\\/g,'')
 for(const m of clean.matchAll(/([A-Z_0-9一-龥]+):=GPJYVALUE\(25,1,0\);/gi)){
   const id=m[1].toUpperCase()
   if(clean.toUpperCase().includes('IF('+id+'>0,'+id+','))return true
 }
 return /(?:NZ|IFNULL|COALESCE|NVL|IFERROR)\(GPJYVALUE\(25,1,0\),/i.test(clean)
}
globalThis.tdx.joinReferences=joinReferences
globalThis.tdx.joinAuction=(bars,security,equity,points)=>{
 const rawPrices=equity&&Array.isArray(security.data)?new Map(security.data.map(b=>[b.date,b.c])):null
 const events=(equity||[]).filter(r=>/^\d{4}-\d\d-\d\d$/.test(r.date)&&/^\d{4}-\d\d-\d\d$/.test(r.notice))
   .map(r=>({...r,from:r.date>r.notice?r.date:r.notice})).sort((a,b)=>a.from.localeCompare(b.from)||a.notice.localeCompare(b.notice))
 let k=0,disclosed
 const opening=new Map((points||[]).filter(p=>p.time.endsWith('09:30')&&Number.isFinite(p.volume)&&p.volume>=0&&p.price>0).map(p=>[p.day,p]))
 let j=0,known
 for(const bar of bars){
   while(j<events.length&&events[j].from<=bar.date){
     const e=events[j++]
     if(!known||known.date<=e.date)known=e
   }
   if(equity){
     bar.tdxFree=Number.isFinite(known?.free)&&known.free>0?known.free:null
     while(k<events.length&&events[k].date<=bar.date&&events[k].notice<bar.date){
       const e=events[k++]
       if(!disclosed||disclosed.date<=e.date){
         const total=Number.isFinite(e.total)&&e.total>0?e.total:null
         const listed=Number.isFinite(e.listed)&&e.listed>0&&(!total||e.listed<=total)?e.listed:null
         disclosed={date:e.date,total,listed}
       }
     }
     bar.tdxEquity=disclosed?{...disclosed,rawClose:rawPrices?.get(bar.date)??null}:null
   }
   if(points){
     const p=opening.get(bar.date)
     bar.tdxOpen=p?{lots:p.volume,amount:p.volume*100*p.price}:null
   }
 }
 bars.at(-1).tdxSecurity={name:security.name,title:security.title}
}
globalThis.tdx.estimateChips=estimateChips
})()
