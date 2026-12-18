;(function(){
const presets={
 ma:['CROSS(MA(C,5),MA(C,20))','CROSS(MA(C,20),MA(C,5))'],
 macd:['CROSS(DIF,DEA)','CROSS(DEA,DIF)'].map(x=>'DIF:=EMA(C,12)-EMA(C,26);DEA:=EMA(DIF,9);条件:'+x+';'),
 breakout:['C>REF(HHV(H,20),1)','C<REF(LLV(L,10),1)']
}
const screenPresets={
 volumeBreak:['放量突破前高','收盘突破此前 20 日最高价，成交量超过此前 5 日均量的 1.5 倍。','C>REF(HHV(H,20),1) AND V>REF(MA(V,5),1)*1.5'],
 aligned:['均线多头排列','收盘站上 5 日线，5、10、20、60 日均线依次降低。','C>MA(C,5) AND MA(C,5)>MA(C,10) AND MA(C,10)>MA(C,20) AND MA(C,20)>MA(C,60)'],
 pullback:['缩量回踩 20 日线','20 日线抬升，前收在均线上方，今日触及后收回，成交量低于此前 5 日均量的 80%。','线:=MA(C,20);选股:线>REF(线,1) AND REF(C,1)>REF(线,1) AND L<=线 AND C>线 AND V<REF(MA(V,5),1)*0.8;'],
 waterCross:['MACD 水上金叉','DIF 上穿 DEA，且两线都在零轴上方。','DIF:=EMA(C,12)-EMA(C,26);DEA:=EMA(DIF,9);选股:CROSS(DIF,DEA) AND DIF>0 AND DEA>0;']
}
function volumeSignal(rows,{period,window,level,hold,confirmed}){
 if(!['D','W','M'].includes(period)||!Number.isInteger(window)||window<2||window>120||
    !['h','body','c'].includes(level)||![0,1,2,3].includes(hold))throw Error('高量策略参数无效')
 const bars=globalThis.market.aggregate(rows,period)
 const end=bars.length-(confirmed?1:0),start=end-Math.max(hold,1)
 if(start<window)throw Error('历史不足')
 const history=bars.slice(start-window,start)
 if(history.some(b=>!Number.isFinite(b.v)||b.v<0))throw Error('成交量缺失')
 const ref=history.reduce((a,b)=>a.v>b.v?a:b)
 if(!ref.v)throw Error('无有效成交量')
 const price=level==='body'?Math.max(ref.o,ref.c):ref[level]
 if(!Number.isFinite(price)||price<=0)throw Error('基准价无效')
 const hit=bars.slice(start,end).every(b=>b.c>price)&&(hold!==0||bars[start-1].c<=price)
 const last=bars[end-1]
 return {hit,ref,price,last,gap:last.c/price-1}
}
function condition(src,bars){
 const code=src.trim()
 if(!code)throw Error('请填写条件')
 const out=tdx(code.includes(':')?code:'条件:'+code,bars,{analytical:true})
 if(out.length!==1||['signal','stick','fixed','number','band','candle'].includes(out[0].kind))throw Error('请只输出一个数值条件，例如 选股:C>MA(C,20);')
 return out[0].values
}
const kit=typeof module!=='undefined'?require('./strategy'):globalThis.strategyKit
const planEngine=typeof module!=='undefined'?require('./plans'):globalThis.selectionPlans
function multiResult(data,src){
 const bars=market.aggregate(data,src.period),matched=[],invalid=[],cache=new Map()
 const grouped=[new Map([[src.period,bars]]),new Map()]
 for(const item of src.batch){
   try{
     if(item.plan){
       const date=kit.evaluate(item.plan,data,condition,grouped[item.plan.confirmed?1:0])
       if(date)matched.push({date,label:item.name})
     }else{
       if(!cache.has(item.code))cache.set(item.code,condition(item.code,bars))
       const values=cache.get(item.code)
       if(!values.slice(-src.window).some(Number.isFinite))throw Error('历史不足或条件无有效值')
       let count=0,date=''
       for(let i=Math.max(0,bars.length-src.window);i<bars.length;i++){
         if(values[i]){count++;date=bars[i].date}
       }
       if(count>=src.times)matched.push({date,label:item.name+' × '+count})
     }
   }catch(e){invalid.push(item.name+' · '+e.message)}
 }
 const pass=src.join==='all'?matched.length===src.batch.length:matched.length>0
 if(!pass&&invalid.length)throw Error(invalid[0])
 return {date:pass?matched.map(m=>m.date).sort().at(-1):'',detail:matched.map(m=>m.label).join('；')+(invalid.length?'（部分无法计算）':'')}
}
const equalWeights=[25,25,25,25]
function strength(data,weights=equalWeights){
 if(data.length<21)return null
 const last=data.length-1,close=data[last].c
 let sum=0,volume=0
 for(let i=last-19;i<=last;i++){sum+=data[i].c;volume+=data[i-1].v}
 const change=n=>close/data[last-n].c-1
 const met=[close>sum/20,change(5)>0,change(20)>0,volume>0&&data[last].v>volume/20]
 return Math.round(100*weights.reduce((s,w,i)=>s+(met[i]?w:0),0)/weights.reduce((a,b)=>a+b,0))
}
function forwardMove(hit,data){
 const base=data.findIndex(b=>b.date===hit.last)
 if(base<0||!(hit.close>0))return []
 return [1,5,20].map(n=>data[base+n]?data[base+n].c/hit.close-1:null)
}
function byScore(a,b){return (b.score??-1)-(a.score??-1)||a.name.localeCompare(b.name)}
function compareHits(hits,previous,evaluated){
 const current=new Set(hits.map(h=>h.name)),before=new Set(previous?.hits.map(h=>h.name))
 const known=new Set(previous?.evaluated),done=new Set(evaluated)
 return {
   hits:hits.map(h=>({...h,change:!previous?'基线':before.has(h.name)?'持续':known.has(h.name)?'新增':'未对比'})),
   exits:(previous?.hits||[]).filter(h=>!current.has(h.name)&&done.has(h.name))
 }
}
function scanCSV(hits){
 const quote=v=>{
   const s=String(v??'')
   return '"'+(/^[\s]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
 }
 return '\uFEFF'+[['代码','名称','命中日期','日线截至','收盘','状态','说明'],...hits.map(h=>[h.name,h.title,h.hit,h.last,h.close,h.change,h.ref])].map(row=>row.map(quote).join(',')).join('\r\n')
}
function scan(bars,src,window){
 if(src?.batch)return multiResult(bars,src).date
 if(src?.groups)return kit.evaluate(src,bars,condition)
 const values=src?.parts?planEngine.combine(src,bars,condition):typeof src==='object'?globalThis.signals.evaluate(src.config,bars).map(n=>+n.endsWith(src.side)):condition(src,bars)
 const start=Math.max(0,bars.length-window)
 for(let i=bars.length-1;i>=start;i--)if(values[i])return bars[i].date
 if(!values.slice(start).some(Number.isFinite))throw Error('条件无有效值')
 return ''
}
async function entrySeries(src,bars,period,current=()=>true){
 if(src.batch&&src.period==='D'&&src.batch.every(x=>x.code)){
   // Restricted daily expressions can be evaluated once, then counted over rolling windows.
   const counts=Array(bars.length).fill(0)
   for(const item of src.batch){
     const values=condition(item.code,bars)
     let total=0
     for(let i=0;i<bars.length;i++){
       if(values[i])total++
       if(i>=src.window&&values[i-src.window])total--
       if(total>=src.times)counts[i]++
     }
   }
   return counts.map(n=>+(n>=(src.join==='all'?src.batch.length:1)))
 }
 if(src.parts)return planEngine.combine(src,bars,condition)
 if(src.config)return globalThis.signals.evaluate(src.config,bars).map(n=>+n.endsWith(src.side))
 // Aggregate only through this close, including partial weeks and months.
 const flags=Array(bars.length).fill(null)
 let last=performance.now()
 for(let i=period?Math.max(0,bars.length-period):0;i<bars.length;i++){
   if(performance.now()-last>24){
     await new Promise(resolve=>setTimeout(resolve,0))
     last=performance.now()
   }
   if(!current())throw Error('已取消')
   const prefix=bars.slice(0,i+1)
   try{
     flags[i]=src.batch?+!!multiResult(prefix,src).date:src.hv?+volumeSignal(prefix,src.hv).hit:+!!kit.evaluate(src,prefix,condition)
   }catch(e){
     if(!['历史不足','历史不足或条件无有效值'].includes(e.message))throw e
   }
 }
 return flags
}
// A close signal only affects the next session. Mark equity at each close.
function simulate(bars,entry,exit,period,bps,{slip=0,stop=0,take=0,hold=0}={}){
 if(bars.length<2||bars.some(r=>![r.o,r.c].every(p=>Number.isFinite(p)&&p>0)))throw Error('日线不足或存在无效价格')
 if(!Number.isFinite(bps)||bps<0||bps>1000)throw Error('单边费用应为 0 至 1000 基点')
 if(![slip,stop,take,hold].every(x=>Number.isFinite(x)&&x>=0)||slip>1000||stop>100||!Number.isInteger(hold))throw Error('请检查滑点与退出参数')
 const spread=slip/10000
 const fee=bps/10000,start=period?Math.max(0,bars.length-period):0
 const names=typeof entry==='object'&&!Array.isArray(entry)?globalThis.signals.evaluate(entry,bars):null
 const buys=Array.isArray(entry)?entry:names?names.map(n=>+n.endsWith('金叉')):condition(entry,bars)
 const sells=names?names.map(n=>+n.endsWith('死叉')):condition(exit,bars)
 if([buys,sells].some(a=>!a.slice(start).some(Number.isFinite)))throw Error('区间内条件无有效值，请检查周期')
 const trades=[],curve=[]
 let capital=1,peak=1,drawdown=0,position=null
 for(let i=start;i<bars.length;i++){
   const {o,c,date}=bars[i]
   if(i>start){
     if(position){
       const days=i-position.index,close=bars[i-1].c
       const reason=sells[i-1]?'卖出信号':
         stop&&close<=position.price*(100-stop)/100?'止损':
         take&&close>=position.price*(100+take)/100?'止盈':
         hold&&days>=hold?'持仓到期':''
       if(reason){
         const sale=o*(1-spread),net=sale*(1-fee)/(position.price*(1+fee))
         capital*=net
         trades.push({...position,end:date,sale,gain:net-1,days,reason})
         position=null
       }
     }else if(buys[i-1]&&!sells[i-1])position={date,price:o*(1+spread),index:i}
   }
   const equity=position?capital*c/(position.price*(1+fee)):capital
   peak=Math.max(peak,equity)
   drawdown=Math.max(drawdown,1-equity/peak)
   curve.push({date,value:equity-1})
 }
 return {curve,trades,position,drawdown,gain:curve.at(-1).value,
   win:trades.length?trades.filter(t=>t.gain>0).length/trades.length:null}
}
function benchmark(curve,bars){
 const prices=new Map(bars.map(r=>[r.date,r.c]))
 const first=prices.get(curve[0].date)
 if(!first||!prices.get(curve.at(-1).date))throw Error('基准缺少区间首日或末日价格')
 return curve.map(r=>prices.has(r.date)?prices.get(r.date)/first-1:null)
}
function cnUniverse(rows,range,exclude){
 const board={all:/^(60|68|00|30|92)/,sh:/^60/,sz:/^00/,star:/^68/,growth:/^30/,bj:/^92/}[range]
 return rows.filter(r=>board.test(r.name)&&(!exclude||!/^S?\*?ST/i.test(r.title.normalize('NFKC').replace(/\s/g,''))))
}
function reusable(row,now){
 if(!row.fetched||row.fetched>now)return false
 const clock=t=>new Date(t+28800000).toISOString()
 const cur=clock(now),old=clock(row.fetched)
 if(cur.slice(0,10)!==old.slice(0,10))return false
 if(cur.slice(11,16)>='15:00')return old.slice(11,16)>='15:00'
 return now-row.fetched<3600000
}
if(typeof module!=='undefined'){module.exports={strength,forwardMove,byScore,multiResult,compareHits,scanCSV,cnUniverse,reusable,volumeSignal,screenPresets,condition,scan,entrySeries,simulate,benchmark,presets};return}
const modal=$('#lab'),status=$('#labStatus'),results=$('#labResults')
const pct=x=>x==null?'—':(x>0?'+':'')+(x*100).toFixed(2)+'%'
let ticket=0,tab='screen',target
function node(tag,text,cls){
 const el=document.createElement(tag)
 if(text!=null)el.textContent=text
 if(cls)el.className=cls
 return el
}
function clear(){
 ticket++
 endJob()
 status.textContent=''
 results.replaceChildren()
}
const plans=planEngine
const storage='watchdesk.selection-plans.v1',pick=$('#planPick'),note=$('#planNotice')
let imported=[]
try{
 const saved=JSON.parse(localStorage.getItem(storage))
 if(Array.isArray(saved))imported=saved.filter(p=>typeof p?.filename==='string'&&['AND','OR'].includes(p.join)&&Array.isArray(p.parts)&&p.parts.length&&p.parts.length<=32&&p.parts.every(x=>typeof x?.name==='string'&&Array.isArray(x.args)))
}catch{}
function listPlans(idx=-1){
 pick.replaceChildren(new Option('普通条件 · 选择已导入方案',''),...imported.map((p,i)=>new Option(p.filename,String(i))))
 pick.value=idx<0?'':String(idx)
}
listPlans()
const pendingPlans=new Set()
function persist(){
 try{localStorage.setItem(storage,JSON.stringify(imported));pendingPlans.clear();return true}
 catch{note.textContent='无法保存到本机，当前更改仅在本页有效';return false}
}
const group=node('optgroup')
group.label='选股策略'
group.append(new Option('图标与多策略','multi'))
group.append(new Option('月线站在高量上','highVolume'))
for(const [key,[title]] of Object.entries(screenPresets))group.append(new Option(title,key))
group.append(new Option('可视化组合选股','mix'))
function checkMix(plan){
 for(const g of plan.groups)for(const x of g.rules)if(x.key==='custom')condition(x.source,target.data)
}
const readMix=kit.mount($('#mixPanel'),clear,checkMix)
$('#openMix').onclick=()=>{
 pick.value='';displayPlan()
 $('#strategy').value='mix';fill()
}
$('#strategy').prepend(group)
$('#strategy').value='ma'
const hvFields=['hvPeriod','hvWindow','hvLevel','hvHold','hvEnd'].map(id=>$('#'+id))
try{
 const saved=JSON.parse(localStorage.getItem('watchdesk.highVolume'))
 for(const field of hvFields)if(Array.from(field.options).some(o=>o.value===saved?.[field.id]))field.value=saved[field.id]
}catch{}
function hvSettings(){
 return {period:$('#hvPeriod').value,window:Number($('#hvWindow').value),level:$('#hvLevel').value,hold:Number($('#hvHold').value),confirmed:$('#hvEnd').value==='confirmed'}
}
function describeVolume(){
 const {period,window,hold,confirmed}=hvSettings()
 const unit={D:'日',W:'周',M:'月'}[period]
 group.firstElementChild.textContent=unit+'线站在高量上'
 const level=$('#hvLevel').selectedOptions[0].text
 const test=hold===0?'前一根收盘不高于基准，本根收盘高于基准。':'最近 '+hold+' 根收盘均高于基准。'
 $('#presetNote').textContent='取判定区间之前 '+window+' 根'+unit+'线中成交量最大的一根，以其'+level+'为基准，同量取最近。'+test+(confirmed?'已跳过最后一根。':'末根可能尚未收盘。')
}
describeVolume()
for(const field of hvFields)field.onchange=()=>{
 clear();describeVolume()
 try{localStorage.setItem('watchdesk.highVolume',JSON.stringify(Object.fromEntries(hvFields.map(f=>[f.id,f.value]))))}catch{}
}
function volumeScreen(items){
 const config=hvSettings()
 const list=items.map(item=>{
   try{return {item,...volumeSignal(item.data,config)}}
   catch(e){return {item,error:e.message}}
 }).sort((a,b)=>Number(!!b.hit)-Number(!!a.hit)||(b.gap??-Infinity)-(a.gap??-Infinity))
 status.textContent='命中 '+list.filter(r=>r.hit).length+' / '+items.length+' 只 · 无法计算 '+list.filter(r=>r.error).length+' 只 · 日期为该周期最后一条日线'
 const changes=watchRecord(list,{hv:config},0)
 table(['股票','结果','变化','判定截至','收盘价','高量柱截至','基准价','距基准'],list.map(({item,hit,error,ref,price,last,gap})=>{
   const link=node('button',item.title||item.name)
   link.title=item.name
   link.onclick=()=>{modal.close();if(item.fromScan)load(item.name);else choose(item)}
   return [link,node('span',error||(hit?'命中':'未命中'),hit?'hit':''),changes.get(item.name)||'—',last?.date||'—',last?fmt(last.c):'—',ref?.date||'—',ref?fmt(price):'—',last?pct(gap):'—']
 }))
}
let choices=[]
function populateScan(){
 const box=$('#scanOptions')
 const checked=new Set([...box.querySelectorAll('input:checked')].map(b=>b.dataset.identity))
 box.replaceChildren();choices=[]
 function option(item,error){
   const wrap=node('label'),b=node('input')
   b.type='checkbox';b.dataset.identity=JSON.stringify(item);b.value=choices.length
   b.disabled=!!error;b.checked=!error&&checked.has(b.dataset.identity)
   wrap.append(b,node('span',item.name+(error?' · '+error:'')))
   wrap.title=error||item.code||kit.describe(item.plan)
   choices.push(item);box.append(wrap)
 }
 box.append(node('strong','图表公式信号'))
 const layers=mainLayers(formulas).filter(l=>!l.hidden)
 for(const k of paneKeys.slice(1))if(formulas[k])layers.push({name:paneName(k),code:formulas[k]})
 for(const layer of layers){
   try{
     const out=tdx(layer.code,target.data,{collectSignals:true})
     for(const l of out.filter(x=>x.scanSource)){
       if(layer.index>=0)l.layer=layer.name
       const caption=savedLook(l,marks.styles)?.caption||l.meaning||''
       const name=layer.name+' · '+l.text+' '+caption
       let error=''
       try{condition(l.scanSource,target.data)}catch(e){error=e.message}
       option({name,code:l.scanSource},error)
     }
   }catch(e){box.append(node('small',layer.name+' · '+e.message))}
 }
 if(!choices.length)box.append(node('small','请先在图表应用含 DRAWICON 或 DRAWTEXT 的公式。'))
 box.append(node('strong','策略库 · 各自周期'))
 let custom=[]
 try{custom=JSON.parse(localStorage.getItem('wd.strategy.19'))||[]}catch{}
 for(const plan of [...(Array.isArray(custom)?custom:[]),...kit.templates]){
   try{kit.validate(plan);checkMix(plan);option({name:plan.name,plan})}catch(e){box.append(node('small',e.message))}
 }
}
function multiSource(){
 const batch=[...$('#scanOptions').querySelectorAll('input:checked')].map(b=>choices[b.value])
 const window=+$('#scanWindow').value,times=+$('#scanTimes').value,period=$('#scanPeriod').value,join=$('#scanJoin').value
 if(!batch.length||batch.length>12)throw Error('请选择 1 至 12 项')
 if(!Number.isInteger(window)||window<1||window>250||!Number.isInteger(times)||times<1||times>window)throw Error('次数需在 1 到回看根数之间，最多回看 250 根')
 const name=(join==='all'?'全部':'任一')+' · '+batch.map(x=>x.name).join('、')
 return {batch,window,times,period,join,name,description:name+' · 图标按'+$('#scanPeriod').selectedOptions[0].text+'近 '+window+' 根至少 '+times+' 次'}
}
$('#openScan').onclick=()=>{
 pick.value='';$('#strategy').value='multi';clear();fill()
}
function planMode(){
 const active=pick.value!==''
 $('#planEditor').hidden=!active
 const key=templates.screen,volume=!active&&key==='highVolume'
 const preset=!active&&screenPresets[key]
 const multi=!active&&key==='multi'
 $('#openScan').hidden=tab!=='screen'
 const capBtn=$('#capitalLab');if(capBtn)capBtn.hidden=!globalThis.chinaMarket||tab!=='screen'
 $('#multiScan').hidden=!multi
 $('#useScreen').hidden=tab!=='screen'
 if(multi&&tab==='screen')populateScan()
 const mix=!active&&key==='mix'
 $('#mixPanel').hidden=!mix
 $('#planActions').hidden=mix||multi
 $('#openMix').hidden=mix||tab!=='screen'
 group.hidden=tab!=='screen'
 group.disabled=group.hidden
 $('#highVolume').hidden=!volume
 $('#presetNote').hidden=!volume&&!preset
 if(volume)describeVolume()
 else if(preset)$('#presetNote').textContent=preset[1]
 $('#labHelp').hidden=(volume||mix)&&tab==='screen'
 $('#screenRule').parentElement.hidden=active||volume||mix||multi
 $('#direction').parentElement.hidden=active||volume||mix||multi||!!preset
 $('#lookback').parentElement.hidden=volume||mix||multi
 $('#strategy').parentElement.hidden=active&&tab==='screen'
}
function displayPlan(){
 clear()
 planMode()
 const plan=imported[pick.value],box=$('#planParts')
 box.replaceChildren()
 if(!plan)return
 $('#planJoin').value=plan.join
 plan.parts.forEach((p,i)=>{
   const card=node('div',null,'planCard'),head=node('div',null,'labRow')
   head.append(node('strong',(i+1)+' · '+p.raw),node('small',p.id==null?'按名称引用':'编号 '+p.id))
   const input=node('textarea')
   input.setAttribute('aria-label','条件 '+p.name)
   input.placeholder='粘贴通达信单输出选股条件，例如 C>MA(C,20)'
   input.value=p.source||''
   input.oninput=()=>{p.source=input.value;pendingPlans.add(plan);note.textContent='更改尚未保存'}
   const choices=node('select')
   choices.setAttribute('aria-label','匹配指标 '+p.name)
   choices.add(new Option('从我的指标库载入',''))
   const matches=library.map((entry,index)=>({entry,index,match:entry.name.toUpperCase()===p.name.toUpperCase()})).sort((a,b)=>Number(b.match)-Number(a.match))
   for(const {entry,index,match} of matches)choices.add(new Option((match?'同名 · ':'')+entry.name,String(index)))
   choices.disabled=!matches.length
   function use(source){
     if(input.value.trim()&&input.value!==source&&!confirm('覆盖此项已填写的条件？'))return
     input.value=source
     input.dispatchEvent(new Event('input',{bubbles:true}))
   }
   choices.onchange=()=>{if(choices.value!=='')use(library[choices.value].source);choices.value=''}
   head.append(choices)
   const example=plans.suggestion(p)
   if(example){
     const btn=node('button','填入参考条件')
     btn.onclick=()=>use(example)
     head.append(btn)
   }
   card.append(head,input);box.append(card)
 })
}
pick.onchange=()=>{note.textContent=pendingPlans.has(imported[pick.value])?'更改尚未保存':'';displayPlan()}
$('#planJoin').onchange=e=>{imported[pick.value].join=e.target.value;pendingPlans.add(imported[pick.value]);note.textContent='更改尚未保存';clear()}
$('#planSave').onclick=()=>{if(persist())note.textContent='方案已保存到本机'}
$('#planRemove').onclick=()=>{
 if(!confirm('从本机移除此方案？原文件不受影响。'))return
 imported.splice(Number(pick.value),1);listPlans();displayPlan()
 if(persist())note.textContent='已移除'
}
$('#planImport').onclick=()=>{
 if(replay){alert('请先退出回放');return}
 if(!modal.open)openLab('screen')
 $('#planFiles').click()
}
$('#planFiles').onchange=async e=>{
 const files=Array.from(e.target.files)
 e.target.value=''
 if(!files.length)return
 if(files.length>50){note.textContent='每批最多 50 个文件';return}
 const errors=[],added=[]
 for(const f of files){
   try{
     if(f.size>65536)throw Error('超过 64 KiB')
     added.push(plans.parsePlan(f.name,new Uint8Array(await f.arrayBuffer())))
   }catch(err){errors.push(f.name+' · '+err.message)}
 }
 note.textContent=['成功 '+added.length+' 个',...errors].join(' / ')
 if(!added.length)return
 const first=imported.length
 imported.push(...added)
 listPlans(first);displayPlan();persist()
}
let job=null,universe=[],directoryId=0
const range=$('#cnRange'),meter=$('#cnProgress progress'),pauseBtn=$('#cnPause')
const whole=()=>globalThis.chinaMarket&&tab==='screen'&&range.value!=='watch'
const candidates=()=>cnUniverse(universe,range.value,$('#cnNoST').checked)
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function coverage(){
 if(!whole()||!universe.length)return
 const all=candidates(),saved=all.filter(x=>x.last)
 const dates=saved.map(x=>x.last).sort()
 $('#cnCoverage').textContent='目录 '+all.length+' 只 · 已缓存 '+saved.length+' 只'+(dates.length?' · 日线截至 '+dates[0]+' 至 '+dates.at(-1):'')+'。仅扫本地会跳过未缓存股票。联网逐只更新，首次可能耗时数小时。'
}
async function updateRange(){
 $('#cnFilters').hidden=!whole()
 if(tab!=='screen')return
 $('#labRun').textContent=whole()?'开始扫描':'扫描自选'
 $('#labScope').textContent=whole()?'A 股 · 不复权日线':'当前分组 · 已加载 '+deskTools.listItems().length+' 只'+(globalThis.chinaMarket?' · 不复权日线':'')
 if(!whole())return
 const id=++directoryId
 $('#cnCoverage').textContent='正在读取目录…'
 try{
   const rows=await api('universe?q=all')
   if(id===directoryId){universe=rows;coverage()}
 }catch(e){if(id===directoryId)$('#cnCoverage').textContent=e.message}
}
$('#cnScope').hidden=!globalThis.chinaMarket
if(!globalThis.chinaMarket)$('#screenOptions').prepend($('#cnHistory'))
range.onchange=()=>{clear();updateRange()}
$('#cnNoST').onchange=coverage
function endJob(){
 job=null
 $('#btCancel').hidden=true
 $('#cnProgress').hidden=true
 $('#labRun').disabled=false
 pauseBtn.textContent='暂停'
}
pauseBtn.onclick=()=>{
 if(!job)return
 job.paused=!job.paused
 pauseBtn.textContent=job.paused?'继续':'暂停'
}
$('#cnStop').onclick=()=>{
 if(!job)return
 job.cancel=true;job.paused=false
 status.textContent='正在取消，等待当前请求结束…'
}
const logKey='watchdesk.cn.scans'
function logs(){
 try{return JSON.parse(localStorage.getItem(logKey))||[]}catch{return []}
}
const weightsUI=[...document.querySelectorAll('#scoreOptions input')]
$('#scoreReset').onclick=()=>weightsUI.forEach(el=>el.value=25)
function scoreWeights(){
 const weights=weightsUI.map(el=>el.valueAsNumber)
 if(!weights.some(n=>n>0)||weights.some(n=>!Number.isFinite(n)||n<0||n>100))throw Error('评分权重须在 0 至 100 之间，且不能全部为零')
 return weights
}
function makeRecord(label,summary,hits,evaluated,src,days,filters,rule,weights=equalWeights){
 const key=JSON.stringify([src,src?.batch||src?.groups||src?.hv?0:days,filters])
 const previous=logs().find(r=>r.key===key)
 const changes=compareHits(hits,previous,evaluated)
 const single=src?.batch?.length===1&&src.period==='D'&&src.times===1?src.batch[0].code:null
 return {key,label,summary,rule,weights,evaluated,...changes,alertRule:single||(typeof src==='string'?(src.includes(':')?src:'信号:'+src):null),
   compared:previous?.label}
}
function saveRecord(record,follow=false){
 if(follow)deskTools.updateDynamic([...record.hits].sort(byScore).slice(0,24).map(h=>h.name))
 const history=[record,...logs()].slice(0,8)
 while(history.length){
   try{localStorage.setItem(logKey,JSON.stringify(history));return}catch{history.pop()}
 }
 status.textContent+=' · 扫描记录未保存'
}
function watchRecord(list,src,days){
 const weights=scoreWeights()
 const hits=list.filter(r=>r.hit).map(r=>{
   const b=r.item.data.at(-1)
   return {score:strength(r.item.data,weights),name:r.item.name,title:r.item.title||r.item.name,hit:r.last?.date||r.hit,last:b.date,close:b.c,ref:r.detail||(r.ref?r.ref.date+' / '+fmt(r.price):'')}
 })
 const evaluated=list.filter(r=>!r.error).map(r=>r.item.name)
 const scope=$('#groupSelect').value||'全部自选'
 const title=src.name||src.filename||$('#strategy').selectedOptions[0].text
 const record=makeRecord(new Date().toLocaleString('zh-CN')+' · '+scope+' · '+title,status.textContent,hits,evaluated,src,days,['watch',scope],src.description||title,weights)
 resultActions(record)
 if(evaluated.length)saveRecord(record)
 if(hits.length){
   const details=node('button','评分与表现跟踪')
   details.onclick=()=>report(record)
   results.append(details)
 }
 return new Map(record.hits.map(h=>[h.name,h.change]))
}
function resultActions(record){
 const {hits,exits=[],compared,alertRule}=record
 if(compared){
   const diff=node('details')
   diff.append(node('summary','新增 '+hits.filter(h=>h.change==='新增').length+' · 持续 '+hits.filter(h=>h.change==='持续').length+' · 退出 '+exits.length+' · 上次未覆盖 '+hits.filter(h=>h.change==='未对比').length),
     node('p','对比 '+compared+'，仅对本次成功计算的股票判断退出。'),
     node('p','退出条件：'+(exits.map(h=>h.title+' '+h.name).join('、')||'无')))
   results.append(diff)
 }
 if(!hits.length)return
 const actions=node('div',null,'labRow'),subset=node('select'),csv=node('button','导出 CSV'),add=node('button','批量加入自选'),alarm=node('button','批量预警')
 subset.setAttribute('aria-label','批量操作范围')
 subset.add(new Option('全部命中（'+hits.length+'）',''))
 for(const state of ['新增','持续']){
   const count=hits.filter(h=>h.change===state).length
   if(count)subset.add(new Option(state+'（'+count+'）',state))
 }
 const selected=()=>hits.filter(h=>!subset.value||h.change===subset.value)
 csv.onclick=()=>{
   const a=node('a')
   a.download='WatchDesk-'+Date.now()+'.csv'
   a.href=URL.createObjectURL(new Blob([scanCSV(selected())],{type:'text/csv;charset=utf-8'}))
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 actions.append(subset,csv,add)
 if(globalThis.chinaMarket){
   const open=alert=>deskTools.scanPicks(selected(),alertRule,alert)
   add.onclick=()=>open(false)
   alarm.onclick=()=>open(true)
   actions.append(alarm,node('small',alertRule?'预填单次日线条件，需确认创建':'仅带入股票，预警默认 MA 5/20，请重新选择条件'))
 }else{
   const field=node('input')
   field.placeholder='新建或已有分组名称';field.maxLength=24
   actions.insertBefore(field,add)
   alarm.onclick=()=>deskTools.usScanAlerts(selected(),alertRule)
   actions.append(alarm,node('small',alertRule?'预填日线条件，确认后创建':'带入股票，默认日线 MA 5/20，可编辑公式'))
   add.textContent='批量加入分组'
   add.onclick=()=>{
     const name=field.value.trim()
     if(!name||name==='全部自选'){status.textContent='请填写分组名称';return}
     try{deskTools.addToGroup(name,selected().map(h=>h.name));status.textContent='已加入「'+name+'」'}catch(e){status.textContent=e.message}
   }
 }
 results.append(actions)
}
function report(record){
 results.replaceChildren()
 status.textContent=record.summary
 let page=0
 const controls=node('div',null,'labRow'),prev=node('button','上一页'),next=node('button','下一页'),counter=node('small')
 const hits=[...record.hits]
 results.append(node('p',record.label))
 if(record.rule){
   const detail=node('details')
   detail.append(node('summary','查看扫描条件'),node('p',record.rule))
   results.append(detail)
 }
 resultActions(record)
 if(!hits.length)return
 const sort=node('select'),track=node('button','跟踪后续表现')
 sort.setAttribute('aria-label','结果排序')
 for(const [k,v] of [['date','最近命中'],['score','评分从高到低'],['high','价格从高到低'],['low','价格从低到高'],['name','股票代码']])sort.add(new Option(v,k))
 sort.onchange=()=>{
   hits.sort(({date:(a,b)=>b.hit.localeCompare(a.hit),score:byScore,high:(a,b)=>b.close-a.close,low:(a,b)=>a.close-b.close,name:(a,b)=>a.name.localeCompare(b.name)})[sort.value])
   page=0;show()
 }
 let tracking=false
 track.onclick=()=>{tracking=!tracking;track.textContent=tracking?'返回命中明细':'跟踪后续表现';show()}
 controls.append(sort,track,prev,counter,next)
 results.append(node('small','评分权重 '+(record.weights||equalWeights).join(' / ')+' · 站上 20 日均线、5 日上涨、20 日上涨、成交量超过此前 20 日均量。收益按扫描截至日收盘至其后第 1 / 5 / 20 根日线计算，使用本地数据。'))
 results.append(controls)
 let revision=0
 async function show(){
   const token=++revision
   results.querySelector('.labTable')?.remove()
   prev.disabled=!page;next.disabled=(page+1)*50>=hits.length
   counter.textContent=(page+1)+' / '+Math.ceil(hits.length/50)
   const visible=hits.slice(50*page,50*page+50),prices=new Map(stocks.map(s=>[s.name,s.data]))
   if(tracking&&globalThis.chinaMarket){
     try{await localPages(visible.filter(h=>/^\d{6}\./.test(h.name)),()=>token===revision&&controls.isConnected,items=>{
       for(const s of items)if(!prices.has(s.name)||prices.get(s.name).at(-1).date<s.data.at(-1).date)prices.set(s.name,s.data)
     })}catch{if(controls.isConnected)status.textContent='无法读取本地日线，使用已载入的股票'}
   }
   if(token!==revision||!controls.isConnected)return
   table(['股票','代码','评分','命中日期','日线截至','扫描收盘','变化',...(tracking?['1 日','5 日','20 日']:['命中明细 / 基准'])],visible.map(h=>{
     const link=node('button',h.title)
     link.onclick=()=>{modal.close();const item=stocks.find(x=>x.name===h.name);if(item)choose(item);else load(h.name)}
     const moves=tracking?forwardMove(h,prices.get(h.name)||[]):[]
     return [link,h.name,String(h.score??'—'),h.hit,h.last,fmt(h.close),h.change||'—',...(tracking?[0,1,2].map(i=>moves[i]==null?'—':pct(moves[i])):[h.ref||'—'])]
   }))
 }
 prev.onclick=()=>{page--;show()};next.onclick=()=>{page++;show()}
 show()
}
{
 const dialog=$('#dbPanel'),rows=$('#dbRows'),info=$('#dbSummary')
 let items=[],page=0,version=0
 function render(){
   const filtered=items.filter(s=>s.name.includes($('#dbSearch').value.trim().toUpperCase()))
   filtered.sort($('#dbSort').value==='last'?(a,b)=>a.last.localeCompare(b.last):(a,b)=>b.fetched-a.fetched)
   const pages=Math.max(1,Math.ceil(filtered.length/30))
   page=Math.min(pages-1,Math.max(0,page))
   $('#dbPage').textContent=(page+1)+' / '+pages
   $('#dbPrev').disabled=!page;$('#dbNext').disabled=page===pages-1
   const grid=node('table')
   const head=grid.createTHead().insertRow()
   for(const h of ['代码','日线截至','上次更新（本机时间）','操作'])head.append(node('th',h))
   const body=grid.createTBody()
   for(const s of filtered.slice(page*30,page*30+30)){
     const tr=body.insertRow(),b=node('button','补齐更新')
     b.onclick=async()=>{
       b.disabled=true;b.textContent='更新中'
       try{
         const result=await api('sync?q='+s.name+'&refresh=1&repair=1')
         s.last=result.data.at(-1).date;s.fetched=result.fetched
         render();info.textContent=s.name+' 已更新到 '+s.last+' · '+(result.provider||'东方财富')
       }catch(e){b.disabled=false;b.textContent='重试';info.textContent=e.message}
     }
     for(const v of [s.name,s.last,new Date(s.fetched).toLocaleString('zh-CN'),b])tr.insertCell().append(v)
   }
   rows.replaceChildren(grid);rows.scrollTop=0
   info.textContent='已存 '+items.length+' 只 · 筛选 '+filtered.length+' 只 · 批量更新请使用日线库「联网补齐和更新」'
 }
 async function read(){
   const id=++version
   info.textContent='读取本地库…'
   try{const all=await api('catalog?q=all');if(id===version){items=all;page=0;render()}}
   catch(e){info.textContent=e.message}
 }
 $('#dbOpen').onclick=()=>{dialog.showModal();read()}
 $('#dbRead').onclick=read
 $('#dbClose').onclick=()=>dialog.close()
 $('#dbSearch').oninput=$('#dbSort').onchange=()=>{page=0;render()}
 $('#dbPrev').onclick=()=>{page--;render()}
 $('#dbNext').onclick=()=>{page++;render()}
}
$('#cnHistory').onclick=()=>{
 clear()
 const history=logs()
 status.textContent=history.length?'最近扫描 · 点击查看当时的命中结果':'尚无扫描记录'
 for(const record of history){
   const b=node('button',record.label+' · '+record.hits.length+' 只命中')
   b.onclick=()=>report(record)
   const line=node('div',null,'labRow');line.append(b);results.append(line)
 }
}
function screenSource(){
 if(templates.screen==='multi')return multiSource()
 if(templates.screen==='mix'){
   const plan=readMix()
   checkMix(plan)
   return plan
 }
 return templates.screen==='engine'?{config:signals.snapshot(),side:+$('#direction').value?'死叉':'金叉'}:$('#screenRule').value
}
// Overlap the next local read with evaluation, keeping at most one extra page in memory.
async function localPages(list,ready,consume){
 const fetchPage=i=>api('local?q='+list.slice(i,i+24).map(x=>x.name).join(',')).then(items=>({items}),error=>({error}))
 if(!list.length||!await ready())return
 let page=fetchPage(0)
 for(let i=0;i<list.length;i+=24){
   const {items,error}=await page
   if(!await ready())return
   if(error)throw error
   if(i+24<list.length)page=fetchPage(i+24)
   await consume(items,Math.min(24,list.length-i))
   await sleep(0)
 }
}
function screenHit(item,src,days,hv,weights){
 const data=item.data,last=data.at(-1),r=hv?volumeSignal(data,hv):null
 const multi=src?.batch?multiResult(data,src):null
 const hit=hv?(r.hit?r.last.date:''):multi?.date??scan(data,src,days)
 return hit?{score:strength(data,weights),name:item.name,title:item.title,hit,last:last.date,close:last.c,ref:r?r.ref.date+' / '+fmt(r.price):multi?.detail||''}:null
}
const scheduleKey='watchdesk.cn.timed.v1'
const scanInfo=$('#scanInfo')
let timedBusy=false
function readTimer(){try{return JSON.parse(localStorage.getItem(scheduleKey))}catch{return null}}
function showTimer(){
 const s=readTimer()
 if(s)$('#scanTime').value=s.time
 scanInfo.textContent=s?s.time+' · '+s.label+' · '+(s.result||'等待执行'):'未开启'
}
$('#scanSave').onclick=()=>{
 try{
   if(!whole())throw Error('请选择全部 A 股或具体板块')
   const time=$('#scanTime').value
   const filters=[range.value,$('#cnNoST').checked,$('#cnFloor').valueAsNumber,$('#cnLong').checked,$('#cnSince').value,$('#cnVolume').checked]
   if(!time||!(filters[2]>=0))throw Error('请检查时间及最低收盘价')
   const hv=!pick.value&&templates.screen==='highVolume'?hvSettings():null
   const src=hv?null:imported[pick.value]??screenSource()
   const days=+$('#lookback').value
   screenHit(target,src,days,hv)
   const label=range.selectedOptions[0].text+' · '+(src?.filename||src?.name||$('#strategy').selectedOptions[0].text)
   localStorage.setItem(scheduleKey,JSON.stringify({id:Date.now(),src,hv,days,filters,time,label,weights:scoreWeights(),follow:$('#followScan').checked}))
   showTimer()
 }catch(e){scanInfo.textContent=e.message}
}
$('#scanOff').onclick=()=>{localStorage.removeItem(scheduleKey);showTimer()}
async function timedScan(manual=false){
 const s=readTimer()
 if(!s||timedBusy||job){if(manual)scanInfo.textContent=s?'已有扫描进行中':'请先保存条件';return}
 const now=new Date(Date.now()+28800000),day=now.toISOString().slice(0,10)
 const stamp=now.toISOString().slice(11,16)
 if(!manual&&([0,6].includes(now.getUTCDay())||s.last===day||stamp<s.time||Date.parse(day+'T'+s.time+':00Z')<s.id+28800000-60000))return
 timedBusy=true
 const active=()=>readTimer()?.id===s.id
 try{
   if(!manual)s.last=day
   s.result='执行中';localStorage.setItem(scheduleKey,JSON.stringify(s));showTimer()
   const [scope,noST,floor,long,since,volume]=s.filters
   const universeRows=cnUniverse(await api('universe?q=all'),scope,noST)
   const pool=universeRows.filter(r=>r.last)
   const hits=[],evaluated=[]
   let bad=0
   await localPages(pool,active,items=>{
     for(const item of items){
       const last=item.data.at(-1)
       if(long&&item.data.length<60||last.c<floor||last.date<since||volume&&!last.v)continue
       try{
         const hit=screenHit(item,s.src,s.days,s.hv,s.weights)
         if(hit)hits.push(hit)
         evaluated.push(item.name)
       }catch{bad++}
     }
   })
   if(!active())return
   s.result=day+' · 命中 '+hits.length+' / 实算 '+evaluated.length+' · 未缓存 '+(universeRows.length-pool.length)+' · 无法计算 '+bad
   if(evaluated.length)saveRecord(makeRecord(day+' 定时 · '+s.label,s.result,hits,evaluated,s.hv?{hv:s.hv}:s.src,s.days,s.filters,s.label,s.weights),s.follow)
   globalThis.deskTools?.notify('定时选股 · '+s.label,s.result)
 }catch(e){s.result=day+' · '+e.message}
 finally{timedBusy=false;if(active()){localStorage.setItem(scheduleKey,JSON.stringify(s));showTimer()}}
}
$('#scanNow').onclick=()=>timedScan(true)
if(globalThis.chinaMarket){showTimer();setInterval(()=>timedScan(),15000);setTimeout(()=>timedScan(),1500)}
async function runMarket(){
 const weights=scoreWeights(),follow=$('#followScan').checked
 const id=ticket,task=job={paused:false,cancel:false}
 const method=$('#cnFetch').value,local=method==='local',floor=$('#cnFloor').valueAsNumber,long=$('#cnLong').checked
 const since=$('#cnSince').value,needVolume=$('#cnVolume').checked
 if(!Number.isFinite(floor)||floor<0)throw Error('最低收盘价必须为非负数')
 const hv=!pick.value&&templates.screen==='highVolume'?hvSettings():null
 const src=imported[pick.value]??screenSource()
 const days=Number($('#lookback').value)
 const example=target.data
 if(!hv&&src?.parts)planEngine.combine(src,example,condition)
 else if(!hv&&typeof src==='string')condition(src,example)
 const label=new Date().toLocaleString('zh-CN')+' · '+range.selectedOptions[0].text+' · '+(src?.filename||src?.name||$('#strategy').selectedOptions[0].text)+' · '+$('#cnFetch').selectedOptions[0].text
 $('#labRun').disabled=true
 $('#cnProgress').hidden=false
 meter.removeAttribute('value')
 status.textContent='正在读取本地日线库…'
 directoryId++
 const rows=await api('universe?q=all')
 if(id!==ticket)return
 universe=rows;coverage()
 const all=candidates(),now=Date.now()
 const known=r=>r.last&&(method!=='sync'||reusable(r,now))
 const cached=all.filter(known)
 const missing=local?[]:all.filter(r=>!known(r))
 let done=0,failed=0,excluded=0,invalid=0,streak=0,reason=''
 const hits=[],evaluated=[]
 meter.max=all.length||1
 function progress(){
   meter.value=done
   status.textContent='已处理 '+done+' / '+all.length+' · 命中 '+hits.length+' · 获取失败 '+failed+' · 无法计算 '+invalid
 }
 function evaluate(item){
   const data=item.data,last=data.at(-1)
   if((long&&data.length<60)||last.c<floor||last.date<since||(needVolume&&!last.v)){excluded++;return}
   try{
     const hit=screenHit(item,src,days,hv,weights)
     evaluated.push(item.name)
     if(hit)hits.push(hit)
   }catch(e){invalid++;reason=e.message}
 }
 async function ready(){
   while(id===ticket&&task.paused&&!task.cancel)await sleep(150)
   return id===ticket&&!task.cancel
 }
 progress()
 await localPages(cached,ready,(items,count)=>{
   items.forEach(evaluate)
   done+=count;failed+=count-items.length;progress()
 })
 if(id!==ticket)return
 for(const row of missing){
   if(!await ready())break
   try{
     const item=await api('sync?q='+row.name+'&refresh=1')
     if(id!==ticket)return
     evaluate(item)
     row.last=item.data.at(-1).date;row.fetched=item.fetched
     streak=0
   }catch(e){
     if(id!==ticket)return
     failed++;streak++;reason=e.message
   }
   done++;progress()
   if(streak>=5){reason='连续 5 次请求失败，停止联网 · '+reason;break}
   await sleep(500)
 }
 if(id!==ticket)return
 coverage()
 hits.sort((a,b)=>b.hit.localeCompare(a.hit)||a.name.localeCompare(b.name))
 const summary=(task.cancel?'已取消 · ':streak>=5?'已中止 · ':'')+'命中 '+hits.length+' / 实算 '+(done-failed-invalid-excluded)+' · 范围 '+all.length+' · 未扫描 '+(all.length-done)+' · 过滤 '+excluded+' · 获取失败 '+failed+' · 无法计算 '+invalid+(reason?' · '+reason:'')
 const rule=src?.description|| (src?.groups?kit.describe(src):hv?$('#presetNote').textContent:src?.filename||$('#screenRule').value)
 const record=makeRecord(label,summary,hits,evaluated,hv?{hv}:src,days,[range.value,$('#cnNoST').checked,floor,long,since,needVolume],rule,weights)
 report(record)
 if(evaluated.length&&!task.cancel&&streak<5)saveRecord(record,follow)
}
const screenHelp=$('#labHelp').textContent
const templates={screen:'ma',test:'ma'}
function select(page){
 clear()
 tab=page
 planMode()
 $('#strategy').value=templates[page]
 syncEngine()
 const screening=tab==='screen'
 $('#screenTab').classList.toggle('on',screening)
 $('#testTab').classList.toggle('on',!screening)
 $('#screenOptions').hidden=!screening
 $('#testOptions').hidden=screening
 $('#labScope').textContent=screening?'当前分组 · 已加载 '+deskTools.listItems().length+' 只':target.name+' · '+target.data.at(-1).date
 if(globalThis.chinaMarket)$('#labScope').textContent+=screening?' · 不复权日线':(basis.value==='adj'?' · 前复权日线':' · 不复权日线')
 $('#labRun').textContent=screening?'扫描自选':'运行回测'
 $('#strategy option[value=custom]').textContent=!screening&&carried?'选股快照':'自定义通达信条件'
 $('#useScreen').hidden=!screening
 if(screening){$('#labHelp').textContent=screenHelp;updateRange()}else updateScope()
}
function syncEngine(){
 const active=templates[tab]==='engine'
 const fields=tab==='screen'?['#screenRule']:['#buyRule','#sellRule']
 for(const [i,id] of fields.entries()){
   const el=$(id)
   if(active){
     if(!el.readOnly)el.dataset.original=el.value
     const c=signals.snapshot()
     const side=(tab==='screen'?+$('#direction').value:i)?'死叉':'金叉'
     el.value=signals.title(c)+' · '+side+' · '+(c.confirm?'收盘确认':'末根待确认')+(c.split&&c.type==='MACD'?'\n'+(c.zones.filter(x=>x.endsWith(side)).join('、')||'该方向已关闭'):'')
   }else if(el.readOnly)el.value=el.dataset.original
   el.readOnly=active
 }
 if(tab==='screen')$('#direction').disabled=templates[tab]==='custom'
}
function fill(){
 if(tab==='test')setSource(null)
 const key=templates[tab]=$('#strategy').value
 const pair=presets[key]
 syncEngine()
 planMode()
 if(tab==='screen'&&screenPresets[key])$('#screenRule').value=screenPresets[key][2]
 if(!pair)return
 if(tab==='screen')$('#screenRule').value=pair[$('#direction').value]
 else{
   $('#buyRule').value=pair[0]
   $('#sellRule').value=pair[1]
 }
}
fill()
$('#buyRule').value=presets.ma[0]
$('#sellRule').value=presets.ma[1]
function openLab(page){
 if(replay)return
 target=stock
 select(page)
 modal.showModal()
 modal.scrollTop=0
}
$('#labOpen').onclick=()=>openLab('screen')
$('#strategiesOpen').onclick=()=>{
 if(replay)return
 openLab('screen')
 $('#openMix').click()
}
$('#backtestOpen').onclick=()=>openLab('test')
$('#labClose').onclick=()=>modal.close()
modal.onclose=clear
$('#screenTab').onclick=()=>select('screen')
$('#testTab').onclick=()=>select('test')
$('#strategy').onchange=()=>{clear();fill()}
$('#direction').onchange=()=>{syncEngine();const p=presets[$('#strategy').value];if(p)$('#screenRule').value=p[$('#direction').value]}
$('#labControls').oninput=e=>{
 clear()
 if(e.target.tagName==='TEXTAREA'&&!e.target.closest('#planParts,#mixPanel')){
   $('#strategy').value=templates[tab]='custom'
   if(tab==='screen')$('#direction').disabled=true
   planMode()
 }
}
function table(headers,body){
 const wrap=node('div',null,'labTable'),grid=node('table')
 const head=grid.createTHead().insertRow()
 for(const h of headers)head.append(node('th',h))
 const tbody=grid.createTBody()
 for(const row of body){
   const tr=tbody.insertRow()
   for(const v of row)tr.insertCell().append(v)
 }
 wrap.append(grid)
 results.append(wrap)
}
function screen(){
 const items=deskTools.listItems()
 if(!items.length)throw Error('分组为空，请先添加自选股')
 if(!pick.value&&templates.screen==='highVolume')return volumeScreen(items)
 const src=imported[pick.value]??screenSource(),days=Number($('#lookback').value)
 if(src?.parts)planEngine.combine(src,items[0].data,condition)
 if(typeof src==='string')condition(src,items[0].data)
 const list=items.map(item=>{
   try{
     if(src?.batch){const {date,detail}=multiResult(item.data,src);return {item,hit:date,detail}}
     return {item,hit:scan(item.data,src,days)}
   }
   catch(e){return {item,error:e.message}}
 }).sort((a,b)=>(b.hit||'').localeCompare(a.hit||''))
 status.textContent='命中 '+list.filter(r=>r.hit).length+' / '+items.length+' 只 · 无法计算 '+list.filter(r=>r.error).length+' 只 · 点击代码切换图表'
 const changes=watchRecord(list,src,days)
 table(['代码',src?.groups?'命中 · 截至':'最近命中','变化','最新收盘','数据截至',src?.batch?'命中明细':'来源'],list.map(({item,hit,error,detail})=>{
   const link=node('button',item.name)
   link.onclick=()=>{modal.close();if(item.fromScan)load(item.name);else choose(item)}
   const bar=item.data.at(-1)
   return [link,node('span',hit||error||'未命中',hit?'hit':''),changes.get(item.name)||'—',fmt(bar.c),bar.date,detail||item.status||(item.local?'CSV':'模拟')]
 }))
}
const refName=globalThis.chinaMarket?'上证指数':'SPY'
function plot(result,spy){
 results.replaceChildren()
 const {gain,drawdown,win,trades,curve,position}=result
 const metrics=node('div',null,'metrics')
 for(const [key,value] of [['策略收益',pct(gain)],['最大回撤',(drawdown*100).toFixed(2)+'%'],['胜率',win==null?'—':(win*100).toFixed(1)+'%'],['已平仓',trades.length+' 笔'],...(spy?[[refName,pct(spy.at(-1))],['超额收益',pct(gain-spy.at(-1))]]:[])]){
   const box=node('div');box.append(node('small',key),node('strong',value));metrics.append(box)
 }
 results.append(metrics)
 const series=curve.map(r=>r.value),all=series.concat(spy||[]).filter(Number.isFinite)
 const lo=Math.min(-.001,...all),hi=Math.max(.001,...all)
 const x=i=>78+650*i/(curve.length-1),y=v=>18+150*(hi-v)/(hi-lo)
 const svg=(tag,attrs)=>{
   const elem=document.createElementNS('http://www.w3.org/2000/svg',tag)
   for(const [k,v] of Object.entries(attrs))elem.setAttribute(k,v)
   return elem
 }
 const chart=svg('svg',{viewBox:'0 0 740 200',role:'img','aria-label':spy?'累计收益率，实线为策略，虚线为 '+refName:'策略累计收益率'})
 const label=(a,b,t)=>{const el=svg('text',{x:a,y:b,fill:'currentColor','font-size':12});el.textContent=t;chart.append(el)}
 for(const v of [hi,0,lo]){
   chart.append(svg('line',{x1:78,x2:728,y1:y(v),y2:y(v),stroke:'currentColor',opacity:v?.13:.42}))
   if(!v||Math.abs(y(v)-y(0))>14)label(3,y(v)+4,pct(v))
 }
 function path(values,color,dash){
   const d=values.map((v,i)=>v==null?'':(values[i-1]==null?'M':'L')+x(i).toFixed(2)+' '+y(v).toFixed(2)).join(' ')
   chart.append(svg('path',{d,fill:'none',stroke:color,'stroke-width':2,'stroke-dasharray':dash}))
 }
 if(spy)path(spy,'#cc913b','5 3')
 path(series,'#19b6a3','none')
 label(78,193,curve[0].date);label(655,193,curve.at(-1).date)
 const guide=svg('line',{y1:16,y2:170,stroke:'currentColor',opacity:.4})
 chart.append(guide)
 const readout=node('div',null,'curveReadout')
 function inspect(i){
   guide.setAttribute('x1',x(i));guide.setAttribute('x2',x(i))
   readout.textContent=curve[i].date+'　策略 '+pct(series[i])+(spy?'　'+refName+' '+pct(spy[i]):'')
 }
 chart.onpointermove=e=>{
   const px=(e.clientX-chart.getBoundingClientRect().left)*740/chart.getBoundingClientRect().width
   inspect(Math.round(Math.max(0,Math.min(1,(px-78)/650))*(curve.length-1)))
 }
 chart.onpointerleave=()=>inspect(curve.length-1)
 inspect(curve.length-1)
 results.append(readout,chart,node('p',position?'期末持仓 · '+position.date+' 开盘买入 '+fmt(position.price)+'，浮盈亏已计入收益':'期末空仓'))
 if(trades.length)table(['买入日期','买入价','卖出日期','卖出价','持有天数','退出原因','净收益'],trades.slice().reverse().map(t=>[t.date,fmt(t.price),t.end,fmt(t.sale),t.days,t.reason,pct(t.gain)]))
 else results.append(node('p','区间内无已平仓交易，胜率暂不可用。'))
}
let carried=null
function setSource(src,label){
 carried=src
 $('#strategy option[value=custom]').textContent=src?'选股快照':'自定义通达信条件'
 $('#btSource').hidden=!src
 $('#btSource p').textContent=label||''
 $('#buyRule').parentElement.hidden=!!src
}
$('#detachRule').onclick=()=>{clear();setSource(null);$('#buyRule').focus()}
$('#useScreen').onclick=()=>{
 try{
   const src=imported[pick.value]??(templates.screen==='highVolume'?{hv:hvSettings()}:screenSource())
   const label=src.description||(src.groups?kit.describe(src):src.hv?$('#presetNote').textContent:src.filename||$('#screenRule').value)
   templates.test='custom'
   select('test')
   setSource(typeof src==='string'?null:structuredClone(src),label)
   $('#buyRule').value=typeof src==='string'?src:''
   $('#sellRule').value=presets.ma[1]
   status.textContent=(src.batch?'已保留图标的周期、回看根数与次数，每日判断。':'已将选股条件作为每日买入信号，忽略外层最近天数。')+'默认 MA 5 下穿 MA 20 卖出，可修改。'
   modal.scrollTop=0
 }catch(e){status.textContent=e.message}
}
function updateScope(){
 const batch=$('#testScope').value==='group'
 $('#labScope').textContent=(batch?'当前分组 · 已加载 '+deskTools.listItems().length+' 只':target.name+' · '+target.data.at(-1).date)+
   (globalThis.chinaMarket?(basis.value==='adj'?' · 前复权日线':' · 不复权日线'):' · 原始日线')
 $('#labHelp').textContent=batch?'逐只独立回测，不合并资金。实际区间取决于各股已加载的日线，点击股票查看交易。':'使用已加载日线。盘中末根可能变化。'
}
$('#testScope').onchange=updateScope
$('#btCancel').onclick=()=>{clear();status.textContent='已取消回测'}
function comparison(rows){
 results.replaceChildren()
 const good=rows.filter(r=>r.result).sort((a,b)=>b.result.gain-a.result.gain)
 status.textContent='独立回测 · 完成 '+good.length+' / '+rows.length+' 只 · 按收益降序'
 if(good.length)table(['股票','日线数','策略收益','超额收益','最大回撤','胜率','已平仓'],good.map(({name,result,ref,note})=>{
   const {gain,drawdown,win,trades,curve}=result
   const open=node('button',name)
   open.onclick=()=>{
     plot(result,ref)
     status.textContent=note
     const back=node('button','← 返回分组')
     back.onclick=()=>comparison(rows)
     results.prepend(back)
     status.scrollIntoView({block:'nearest'})
   }
   return [open,curve.length,pct(gain),ref?pct(gain-ref.at(-1)):'—',(drawdown*100).toFixed(2)+'%',win==null?'—':(win*100).toFixed(1)+'%',trades.length]
 }))
 const errors=rows.filter(r=>r.error)
 if(errors.length)table(['未完成','原因'],errors.map(r=>[r.name,r.error]))
}
async function backtest(id){
 const batch=$('#testScope').value==='group',items=batch?deskTools.listItems().slice():[target]
 if(!items.length)throw Error('当前分组没有已加载的股票')
 const period=+$('#testPeriod').value,adjusted=globalThis.chinaMarket&&basis.value==='adj'
 const engine=templates.test==='engine'
 const src=carried||(engine?signals.snapshot():$('#buyRule').value),exit=$('#sellRule').value
 for(const el of document.querySelectorAll('#testOptions input'))if(!el.value||!el.checkValidity())throw Error('请检查费用、滑点和退出参数')
 const fee=+$('#fee').value,options={slip:+$('#slip').value,stop:+$('#stopPct').value,take:+$('#takePct').value,hold:+$('#holdBars').value}
 $('#labRun').disabled=true
 $('#btCancel').hidden=false
 const rows=[],symbol=globalThis.chinaMarket?'000001.SH':'SPY'
 let reference
 for(const item of items){
   const name=[item.title,item.name].filter(Boolean).join(' ')
   status.textContent='回测 '+(rows.length+1)+' / '+items.length+' · '+name
   await new Promise(resolve=>setTimeout(resolve,0))
   if(ticket!==id)return
   try{
     const bars=adjusted&&item.remote&&!item.index?await loadForward(item):item.data
     if(ticket!==id)return
     const entry=carried?await entrySeries(src,bars,period,()=>ticket===id):src
     if(ticket!==id)return
     const result=simulate(bars,entry,exit,period,fee,options)
     let note=name+' · '+result.curve.length+' 个交易日 · '+(item.status||(item.local?'CSV':'模拟'))+' · 实线为策略'
     let ref
     if(online&&item.remote){
       if(!batch){plot(result);status.textContent=note+' · 正在获取 '+refName}
       try{
         reference??=api('history?q='+symbol)
         ref=benchmark(result.curve,(await reference).data)
         note+=' · 虚线为'+refName+(ref.includes(null)?' · 缺失日断线':'')
       }catch(e){note+=' · 基准不可用，'+e.message}
     }
     if(ticket!==id)return
     rows.push({name,result,ref,note})
     if(!batch){plot(result,ref);status.textContent=note}
   }catch(e){
     if(ticket!==id)return
     if(!batch)throw e
     rows.push({name,error:e.message})
   }
 }
 if(batch)comparison(rows)
}
$('#labRun').onclick=async()=>{
 clear()
 const id=ticket
 try{if(whole())await runMarket();else if(tab==='screen')screen();else await backtest(id)}
 catch(e){if(ticket===id)status.textContent=e.message}
 finally{if(ticket===id)endJob()}
}
})()
