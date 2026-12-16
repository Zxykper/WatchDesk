(() => {
const palette = {RED:'#ff627b',GREEN:'#36cf9b',BLUE:'#629aff',CYAN:'#5ce1ef',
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
  return a.map((v,i)=>{
    if(v==null||b[i]==null)return null
    const value=Number(f(v,b[i]))
    return Number.isFinite(value)?value:null
  })
}
// One pass per series. Extremes use a monotone queue of source indices.
function rolling(fn,a,n){
  const queue=[]
  let head=0,sum=0,missing=0
  const extreme=fn==='HHV'||fn==='LLV'
  const weight=x=>fn==='COUNT'?Number(!!x):x??0
  return a.map((v,i)=>{
    if(v==null)missing++
    sum+=weight(v)
    if(n&&i>=n){
      if(a[i-n]==null)missing--
      sum-=weight(a[i-n])
      if(queue[head]===i-n)head++
    }
    if(extreme&&v!=null){
      while(queue.length>head&&(fn==='HHV'?v>=a[queue.at(-1)]:v<=a[queue.at(-1)]))queue.pop()
      queue.push(i)
    }
    if(i+1<n||missing||!Number.isFinite(sum))return null
    return extreme?a[queue[head]]:fn==='MA'?sum/n:sum
  })
}
function constant(a,low=0,high=10000){
  const n=a[0]
  if(!Number.isInteger(n)||n<low||n>high||a.some(x=>x!==n))
    throw Error('参数必须是 '+low+'–'+high+' 之间的固定整数')
  return n
}
function calc(fn,args){
  const [a,b,c]=args
  const arity=['ABS','NOT','BARSLAST'].includes(fn)?1:['IF','SMA'].includes(fn)?3:2
  if(args.length!==arity)throw Error(fn+' 需要 '+arity+' 个参数')
  if(fn==='IF')return a.map((v,i)=>v==null?null:v?b[i]:c[i])
  if(fn==='ABS'||fn==='NOT')return a.map(v=>v==null?null:fn==='ABS'?Math.abs(v):Number(!v))
  if(fn==='MAX'||fn==='MIN')return combine(fn,a,b)
  if(fn==='CROSS')return a.map((v,i)=>Number(i>0&&[v,b[i],a[i-1],b[i-1]].every(Number.isFinite)&&v>b[i]&&a[i-1]<=b[i-1]))
  if(fn==='BARSLAST'){
    let last=-1
    return a.map((v,i)=>{if(v)last=i;return last<0?null:i-last})
  }
  if(fn==='REF'){
    const n=constant(b)
    return a.map((_,i)=>i<n?null:a[i-n])
  }
  if(fn==='EMA'||fn==='SMA'){
    const n=constant(b,1),alpha=fn==='SMA'?constant(c,1,n)/n:2/(n+1)
    let prev=null
    return a.map(v=>{
      if(v==null)return prev=null
      return prev=prev==null?v:prev+alpha*(v-prev)
    })
  }
  if(['MA','SUM','COUNT','HHV','LLV'].includes(fn))return rolling(fn,a,constant(b,fn==='MA'?1:0))
  throw Error('暂不支持函数 '+fn)
}

globalThis.tdx=function(src,rows){
  if(src.length>12000)throw Error('公式限 12000 字符')
  const tokens=[]
  let line=1
  for(const m of src.matchAll(/\s+|\{[^{}]*\}|'[^'\r\n]*'|:=|>=|<=|<>|!=|==|&&|\|\||[A-Za-z_\u4e00-\u9fff][A-Za-z_0-9\u4e00-\u9fff]*|\d+(?:\.\d+)?|\.\d+|[^\s]/g)){
    const word=m[0]
    if(!/^\s/.test(word)&&!(word.startsWith('{')&&word.endsWith('}')))
      tokens.push({word:word.startsWith("'")?word:word.toUpperCase(),line})
    line+=word.split('\n').length-1
  }
  if(tokens.length>1500)throw Error('公式过长，请拆分使用')
  let i=0,at=1
  const vars=new Map(),out=[]
  for(const [name,key] of Object.entries({CLOSE:'c',OPEN:'o',HIGH:'h',LOW:'l',VOL:'v'})){
    const values=rows.map(r=>r[key])
    vars.set(name,values);vars.set(name[0],values)
  }
  vars.set('VOLUME',vars.get('V'))
  vars.set('DRAWNULL',rows.map(()=>null))
  const peek=()=>tokens[i]?.word
  function next(){
    if(!tokens[i])throw Error('表达式不完整')
    at=tokens[i].line
    return tokens[i++].word
  }
  function take(s){
    if(peek()!==s){at=tokens[i]?.line??at;throw Error('需要 '+s+'，遇到 '+(peek()||'结尾'))}
    next()
  }
  function atom(){
    const s=next()
    if(s==='('){const a=expr();take(')');return a}
    if(s==='-')return atom().map(x=>x==null?null:-x)
    if(s==='+')return atom()
    if(/^[.\d]/.test(s)&&Number.isFinite(Number(s)))return rows.map(()=>Number(s))
    if(peek()!=='('){
      if(!vars.has(s))throw Error('未知变量或符号 '+s)
      return vars.get(s)
    }
    next()
    const args=[expr()]
    while(peek()===','){next();args.push(expr())}
    take(')')
    return calc(s,args)
  }
  function expr(p=1){
    let a=atom()
    while(rank.get(peek())>=p){
      const op=next()
      a=combine(op,a,expr(rank.get(op)+1))
    }
    return a
  }
  function drawing(name){
    take('(')
    const when=expr();take(',')
    const values=expr().map((v,j)=>when[j]?v:null)
    take(',')
    let obj={values,kind:'signal',label:name}
    if(name==='DRAWTEXT'){
      const txt=next()
      if(!/^'[^']{1,24}'$/.test(txt))throw Error('文字需用单引号包围，限 24 字符')
      obj.text=txt.slice(1,-1)
    }else if(name==='DRAWICON'){
      obj.icon=constant(expr(),1,2)
      obj.text=obj.icon===1?'▲':'▼'
      obj.color=obj.icon===1?palette.GREEN:palette.RED
    }else{
      obj.kind='stick';obj.base=expr();take(',')
      obj.size=constant(expr(),0,10);take(',')
      obj.hollow=constant(expr(),0,1)
    }
    take(')')
    return obj
  }
  function style(obj){
    while(peek()===','){
      next()
      const s=next()
      if(/^COLOR[0-9A-F]{6}$/.test(s))obj.color='#'+s.slice(9)+s.slice(7,9)+s.slice(5,7)
      else if(s.startsWith('COLOR')&&Object.hasOwn(palette,s.slice(5)))obj.color=palette[s.slice(5)]
      else if(/^LINETHICK[1-6]$/.test(s))obj.thickness=Number(s.at(-1))
      else if(s==='COLORSTICK'||s==='STICK')obj.kind=s==='STICK'?'bar':'hist'
      else if(s==='NODRAW')obj.kind='hidden'
      else throw Error('暂不支持样式 '+s)
    }
  }
  try{
    while(i<tokens.length){
      const name=next()
      if(name===';')continue
      let obj
      if(['DRAWTEXT','DRAWICON','STICKLINE'].includes(name)&&peek()==='(')obj=drawing(name)
      else{
        if(!/^[A-Z_\u4e00-\u9fff]/.test(name)||vars.has(name))throw Error('名称无效或重复 '+name)
        const show=peek()!==':='
        take(show?':':':=')
        const values=expr()
        vars.set(name,values)
        if(show)obj={label:name,values,kind:'line'}
      }
      if(obj){style(obj);out.push(obj)}
      if(out.length>20||vars.size>100)throw Error('输出或变量过多')
      if(peek())take(';')
    }
    if(!out.length)throw Error('请用冒号输出数值，或添加绘图指令')
    return out
  }catch(e){throw Error('第 '+at+' 行 · '+e.message)}
}
})()
