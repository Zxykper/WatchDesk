// Evaluate every rule at the same daily cutoff, using only available bars.
;(()=>{
const periods={D:'日线',W:'周线',M:'月线'}
const defs={
 peak:['站上高量柱最高价',['回看根数',12]],
 above:['收盘高于均线',['均线周期',20]],
 below:['收盘低于均线',['均线周期',20]],
 cross:['均线金叉',['快线',5],['慢线',20]],
 dead:['均线死叉',['快线',5],['慢线',20]],
 bull:['均线多头 5/10/20'],
 macd:['MACD 金叉'],water:['MACD 水上金叉'],under:['MACD 水下金叉'],
 breakout:['收盘突破前高',['回看根数',20]],
 volume:['放量 ≥ 前均量倍数',['均量周期',5],['倍数',1.5]],
 shrink:['缩量 ≤ 前均量倍数',['均量周期',5],['倍数',0.8]],
 touch:['回踩均线收回',['均线周期',20]],
 gain:['涨幅至少 (%)',['涨幅',5]],
 price:['收盘价低于',['价格',30]],
 custom:['通达信条件']
}
const rule=(key,period='D',a=defs[key][1]?.[1],b=defs[key][2]?.[1],within=1)=>({key,period,a,b,within,exclude:false})
const r=rule
const templates=[]
function add(category,name,...rules){
 templates.push({category,name,join:'AND',confirmed:false,groups:[{join:'AND',rules}]})
}
add('跨周期','月线高量 + 周线水上金叉 + 日线金叉',r('peak','M'),r('water','W',undefined,undefined,3),r('cross','D',5,20,5))
add('跨周期','月线高量 + 日线回踩',r('peak','M'),r('touch'))
add('跨周期','日周月均线多头',r('bull','M'),r('bull','W'),r('bull'))
add('跨周期','周线突破 + 日线放量',r('breakout','W',12),r('volume'))
add('跨周期','月线站上年均线 + 周线金叉',r('above','M',12),r('cross','W',5,10,3))
add('跨周期','周线高量 + 日线创新高',r('peak','W',20),r('breakout'))
add('量价','月线站在高量上',r('peak','M'))
add('量价','高量柱突破放量确认',r('peak','D',30),r('volume'))
add('量价','两倍均量突破前高',r('volume','D',5,2),r('breakout'))
add('量价','缩量回踩 20 日线',r('touch'),r('shrink'))
add('量价','放量长阳',r('gain'),r('volume'))
add('量价','60 日新高',r('breakout','D',60))
add('趋势','30 / 60 日均线金叉',r('cross','D',30,60))
add('趋势','多头排列站上 60 日线',r('bull'),r('above','D',60))
add('趋势','站上 250 日线',r('above','D',250))
add('趋势','多头回踩 10 日线',r('bull'),r('touch','D',10))
add('趋势','突破且排除近期死叉',r('breakout'),{...r('dead','D',5,20,5),exclude:true})
add('动量','MACD 水上金叉',r('water'))
add('动量','MACD 水下金叉',r('under'))
add('动量','金叉共振',r('cross','D',5,20,3),r('macd','D',undefined,undefined,3))
add('动量','均线或 MACD 金叉',r('cross'),r('macd'))
templates.at(-1).groups[0].join='OR'
add('跨周期','周线多头 + 日线缩量回踩',r('bull','W'),r('shrink'),r('touch'))
add('跨周期','月线上行区 + 周线突破',r('above','M',10),r('breakout','W',20))
add('跨周期','日周 MACD 三根内金叉',r('macd','W',undefined,undefined,3),r('macd','D',undefined,undefined,3))
add('跨周期','月周高量双突破',r('peak','M'),r('peak','W',20))
add('跨周期','周线站上半年线 + 日线创新高',r('above','W',26),r('breakout','D',30))
add('量价','三倍均量突破 60 日高点',r('volume','D',10,3),r('breakout','D',60))
add('量价','缩量守住 60 日线',r('shrink'),r('above','D',60))
add('趋势','10 / 30 金叉站上半年线',r('cross','D',10,30),r('above','D',120))
add('趋势','20 日线回踩 + 多头排列',r('touch'),r('bull'))
add('动量','放量水上金叉',r('volume'),r('water'))
add('动量','水下金叉站上 10 日线',r('under'),r('above','D',10))
add('动量','涨幅 3% 以上突破 10 日高点',r('gain','D',3),r('breakout','D',10))
function validate(plan){
 const checkJoin=j=>['AND','OR'].includes(j)
 if(!checkJoin(plan.join)||!plan.groups?.length||plan.groups.length>4)throw Error('需要 1–4 个条件组')
 for(const g of plan.groups){
   if(!checkJoin(g.join)||!g.rules?.length||g.rules.length>6)throw Error('每组需要 1–6 个条件')
   for(const x of g.rules){
     const {key,period,a,b,within}=x
     const integer=(v,limit)=>Number.isInteger(v)&&v>=1&&v<=limit
     if(!Object.hasOwn(defs,key)||!Object.hasOwn(periods,period)||!integer(within,20))throw Error('请检查周期，最近范围为 1–20 根')
     if(defs[key][1]&&(['price','gain'].includes(key)?!Number.isFinite(a)||a<=0:!integer(a,500)))throw Error(defs[key][0]+' 参数无效，周期为 1–500 的整数，价格与涨幅须为正数')
     if(['cross','dead'].includes(key)&&(!integer(b,500)||a>=b))throw Error('慢线须大于快线，最长 500 根')
     if(['shrink','volume'].includes(key)&&(!Number.isFinite(b)||b<=0))throw Error('成交量倍数须大于零')
     if(key==='custom'&&!x.source?.trim())throw Error('请填写通达信单输出条件')
   }
 }
}
function combine(values,join){
 const decisive=join==='OR'
 if(values.includes(decisive))return decisive
 return values.includes(null)?null:!decisive
}
function testRule(x,bars,condition){
 const {a,b,key,within}=x
 const end=bars.length
 if(!end)return null
 const custom=key==='custom'?condition(x.source,bars):null
 if(['water','under','macd'].includes(key)){
   // Same recurrence as market.ema. A scan only needs the previous pair.
   let fast=bars[0].c,slow=fast,dif=0,dea=0
   for(let i=1;i<end;i++){
     const c=bars[i].c,wasBelow=dif<=dea
     fast+=(c-fast)*2/13
     slow+=(c-slow)*2/27
     dif=fast-slow
     dea+=(dif-dea)*2/10
     if(i>=end-within&&wasBelow&&dif>dea&&(key==='macd'||(key==='water'?dea>0:dif<0)))return !x.exclude
   }
   return end<=within?null:!!x.exclude
 }
 function at(i){
   const c=bars[i].c
   const mean=(n,k=i,field='c')=>{
     let sum=0
     for(let j=k-n+1;j<=k;j++)sum+=bars[j][field]
     return sum/n
   }
   switch(key){
     case 'custom':return Number.isFinite(custom[i])?!!custom[i]:null
     case 'price':return c<a
     case 'gain':return i<1?null:c>=bars[i-1].c*(1+a/100)-1e-10
     case 'above':return i+1<a?null:c>mean(a)
     case 'below':return i+1<a?null:c<mean(a)
     case 'touch':return i<a?null:bars[i-1].c>mean(a,i-1)&&bars[i].l<=mean(a)&&c>mean(a)
     case 'bull':return i<19?null:mean(5)>mean(10)&&mean(10)>mean(20)
     case 'dead':case 'cross':{
       if(i<b)return null
       const sign=key==='cross'?1:-1
       return sign*(mean(a,i-1)-mean(b,i-1))<=0&&sign*(mean(a)-mean(b))>0
     }
     case 'volume':case 'shrink':{
       if(i<a)return null
       const avg=mean(a,i-1,'v')
       if(!(avg>0)||!Number.isFinite(bars[i].v))return null
       return key==='volume'?bars[i].v>=avg*b:bars[i].v<=avg*b
     }
     case 'peak':case 'breakout':{
       if(i<a)return null
       if(key==='breakout'){
         for(let j=i-a;j<i;j++)if(!(c>bars[j].h))return false
         return true
       }
       let peak=bars[i-a]
       for(let j=i-a;j<i;j++){
         const row=bars[j]
         if(!Number.isFinite(row.v))return null
         if(row.v>=peak.v)peak=row
       }
       return peak.v>0?c>peak.h:null
     }
   }
 }
 let unknown=end<within
 for(let i=end-1;i>=Math.max(0,end-within);i--){
   const result=at(i)
   if(result===true)return !x.exclude
   if(result===null)unknown=true
 }
 return unknown?null:!!x.exclude
}
function evaluate(plan,rows,condition,cache=new Map()){
 const groups=plan.groups.map(g=>{
   // Cheap daily rules first. Custom formulas must still surface evaluation errors.
   const custom=g.rules.some(x=>x.key==='custom')
   const rules=custom?g.rules:[...g.rules].sort((a,b)=>Number(b.period==='D')-Number(a.period==='D'))
   const values=[]
   for(const x of rules){
   if(!cache.has(x.period)){
     const bars=market.aggregate(rows,x.period)
     cache.set(x.period,plan.confirmed?bars.slice(0,-1):bars)
   }
   const result=testRule(x,cache.get(x.period),condition)
   if(!custom&&result===(g.join==='OR'))return result
   values.push(result)
   }
   return combine(values,g.join)
 })
 const hit=combine(groups,plan.join)
 if(hit===null)throw Error('历史不足或条件无有效值')
 return hit?rows.at(-1).date:''
}
function describe(plan){
 const join=j=>j==='AND'?' 且 ':' 或 '
 return (plan.confirmed?'各周期排除末根':'含各周期末根')+' · '+plan.groups.map(g=>'（'+g.rules.map(x=>{
   const args=defs[x.key].slice(1).map(([label],i)=>label+' '+(i?x.b:x.a))
   return (x.exclude?'排除 ':'')+periods[x.period]+'近 '+x.within+' 根 '+defs[x.key][0]+' '+(x.key==='custom'?x.source:args.join(' / '))
 }).join(join(g.join))+'）').join(join(plan.join))
}
 function aiPlan({rules,join},name){
   return {name,join:'AND',confirmed:false,groups:[{join,rules:rules.map(({source,period})=>({...rule('custom',period),source}))}]}
 }
const engine={aiPlan,templates,rule,validate,evaluate,describe}
if(typeof module!=='undefined'){module.exports=engine;return}
function mount(root,clear,check){
 const storage='wd.strategy.19'
 let saved=[],plan=structuredClone(templates[0]),selected='p0',dirty=false
 try{
   const list=JSON.parse(localStorage.getItem(storage))
   if(Array.isArray(list))for(const item of list){validate(item);saved.push(item)}
 }catch{}
 function el(tag,text,cls){
   const n=document.createElement(tag)
   if(text!=null)n.textContent=text
   if(cls)n.className=cls
   return n
 }
 const row=()=>el('div',null,'mixRow')
 function button(label,fn){
   const btn=el('button',label)
   btn.onclick=()=>{clear();fn()}
   return btn
 }
 function select(label,opts,value,fn){
   const s=el('select')
   s.setAttribute('aria-label',label)
   for(const [v,text] of Object.entries(opts))s.add(new Option(text,v))
   s.value=value
   s.onchange=()=>{clear();fn(s.value)}
   return s
 }
 function field(label,value,fn,type='number'){
   const box=el('label',label),input=el('input')
   input.type=type;input.value=value
   input.setAttribute('aria-label',label)
   if(type==='number')input.step='any'
   else input.maxLength=48
   input.oninput=()=>{clear();fn(type==='number'?input.valueAsNumber:input.value);change()}
   box.append(input)
   return box
 }
 let dragging=null
 const joins={AND:'全部满足',OR:'任一满足'}
 const message=el('small')
 function change(redraw=false){
   dirty=true
   message.textContent='有未保存的修改'
   if(redraw)draw()
 }
 function persist(list,index){
   try{localStorage.setItem(storage,JSON.stringify(list))}
   catch{message.textContent='本地空间不足，未保存';return}
   saved=list;dirty=false
   selected=index<0?'p0':'s'+index
   plan=structuredClone(index<0?templates[0]:saved[index])
   message.textContent=index<0?'已删除':'已保存到我的策略'
   draw()
 }
 function save(){
   const name=plan.name.trim()
   if(!name){message.textContent='请填写策略名称';return}
   try{validate(plan);check(plan)}catch(e){message.textContent=e.message;return}
   const list=saved.slice()
   let index=list.findIndex(p=>p.name===name)
   if(index<0)index=list.length
   else if(!confirm('覆盖我的策略「'+name+'」？'))return
   list[index]=structuredClone({...plan,name})
   persist(list,index)
 }
 function draw(){
   root.replaceChildren()
   const top=row(),library=el('select')
   library.setAttribute('aria-label','策略库')
   for(const category of ['我的策略',...new Set(templates.map(t=>t.category))]){
     const own=category==='我的策略',group=el('optgroup')
     group.label=category
     ;(own?saved:templates).forEach((p,i)=>{
       if(!own&&p.category!==category)return
       const option=new Option(p.name,(own?'s':'p')+i)
       group.append(own?i18n.own(option):option)
     })
     if(group.children.length)library.append(group)
   }
   library.value=selected
   library.onchange=()=>{
     clear()
     if(dirty&&!confirm('切换策略将放弃未保存的修改，继续？')){library.value=selected;return}
     selected=library.value
     plan=structuredClone((selected.startsWith('p')?templates:saved)[Number(selected.slice(1))])
     dirty=false;message.textContent='';draw()
   }
   top.append(el('strong','策略库'),library,button('新建',()=>{
     if(dirty&&!confirm('放弃未保存的修改？'))return
     selected='';plan={name:'新策略',confirmed:false,join:'AND',groups:[{join:'AND',rules:[rule('above')]}]}
     change(true)
   }))
   if(selected.startsWith('s'))top.append(button('删除',()=>{
     if(confirm('从本机删除所选策略？'))persist(saved.filter((_,i)=>i!==Number(selected.slice(1))),-1)
   }))
   const config=row()
   config.append(el('span','组间'),select('组间关系',joins,plan.join,v=>{plan.join=v;change()}),
     select('计算截止',{all:'含最新一根',closed:'各周期排除末根'},plan.confirmed?'closed':'all',v=>{plan.confirmed=v==='closed';change()}))
   root.append(top,config)
   plan.groups.forEach((g,j)=>{
     const card=el('section',null,'mixCard'),head=row()
     head.append(el('strong','条件组 '+(j+1)),select('组内关系',joins,g.join,v=>{g.join=v;change()}))
     if(g.rules.length<6)head.append(button('＋ 条件',()=>{g.rules.push(rule('above'));change(true)}))
     if(plan.groups.length>1)head.append(button('移除组',()=>{plan.groups.splice(j,1);change(true)}))
     card.append(head)
     g.rules.forEach((x,i)=>{
       const line=row()
       const grip=el('button','⠿','ruleGrip')
       grip.type='button';grip.draggable=true;grip.title='拖动到目标条件行，或用上下方向键调整次序'
       grip.setAttribute('aria-label','移动条件 '+(i+1))
       function move(from,to){
         if(!from||from.group!==g&&(from.group.rules.length===1||g.rules.length>=6)){
           message.textContent='每组需保留 1 到 6 个条件';return
         }
         const [item]=from.group.rules.splice(from.index,1)
         g.rules.splice(to,0,item);dragging=null;clear();change(true)
       }
       grip.ondragstart=e=>{dragging={group:g,index:i};e.dataTransfer.setData('text/plain','condition')}
       grip.ondragend=()=>{dragging=null}
       grip.onkeydown=e=>{
         if(!['ArrowUp','ArrowDown'].includes(e.key))return
         e.preventDefault()
         const to=i+(e.key==='ArrowUp'?-1:1)
         if(g.rules[to]){move({group:g,index:i},to);root.querySelectorAll('.mixCard')[j].querySelectorAll('.ruleGrip')[to].focus()}
       }
       line.ondragover=e=>{if(dragging){e.preventDefault();line.classList.add('ruleDrop')}}
       line.ondragleave=()=>line.classList.remove('ruleDrop')
       line.ondrop=e=>{if(dragging){e.preventDefault();line.classList.remove('ruleDrop');move(dragging,i)}}
       line.append(grip,select('是否排除',{yes:'满足',no:'排除'},x.exclude?'no':'yes',v=>{x.exclude=v==='no';change()}),
         select('周期',periods,x.period,v=>{x.period=v;change()}),
         select('条件类型',Object.fromEntries(Object.entries(defs).map(([k,d])=>[k,d[0]])),x.key,v=>{
           g.rules[i]={...rule(v,x.period),exclude:x.exclude,within:x.within};change(true)
         }))
       defs[x.key].slice(1).forEach(([label],k)=>{
         const key=k?'b':'a'
         line.append(field(label,x[key],v=>x[key]=v))
       })
       line.append(field('近',x.within,v=>x.within=v),el('span','根'))
       if(g.rules.length>1){
         const remove=button('×',()=>{g.rules.splice(i,1);change(true)})
         remove.className='mixRemove'
         remove.setAttribute('aria-label','删除条件');line.append(remove)
       }
       card.append(line)
       if(x.key==='custom'){
         const source=el('textarea')
         source.setAttribute('aria-label','通达信条件')
         source.placeholder='单输出条件，例如 C>MA(C,20)'
         source.value=x.source||''
         source.oninput=()=>{x.source=source.value;clear();change()}
         card.append(source)
       }
     })
     root.append(card)
   })
   const bottom=row()
   if(plan.groups.length<4)bottom.append(button('＋ 条件组',()=>{plan.groups.push({join:'AND',rules:[rule('above')]});change(true)}))
   bottom.append(field('名称',plan.name,v=>plan.name=v,'text'),button('保存策略',save),message)
   root.append(bottom,el('small','近 N 根内出现一次即满足，排除要求一次也未出现。高量柱取此前成交量最大的一根。结果日期为扫描数据截至日。'))
 }
 draw()
 const read=()=>{validate(plan);return structuredClone(plan)}
 read.saveAI=(input,name)=>{
   const next=aiPlan(input,name)
   validate(next);check(next)
   const list=saved.slice()
   const index=list.findIndex(p=>p.name===name)
   if(index>=0&&!confirm('覆盖我的策略「'+name+'」？'))return false
   if(index>=0&&selected==='s'+index&&dirty)throw Error('该策略有未保存修改，请先保存草稿或换一个名称')
   list[index<0?list.length:index]=next
   try{localStorage.setItem(storage,JSON.stringify(list))}catch{throw Error('本地存储不可用，未保存')}
   saved=list
   if(index>=0&&selected==='s'+index)plan=structuredClone(next)
   draw()
   return true
 }
 read.draft=input=>{
   if(dirty&&!confirm('替换未保存的策略草稿？'))return false
   plan=aiPlan(input,input.mixed?'AI 跨周期策略':'AI 日线策略')
   selected=''
   change(true)
   message.textContent='请命名并保存到我的策略'
   return true
 }
 return read
}
globalThis.strategyKit={...engine,mount}
})()
