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
 const out=tdx(code.includes(':')?code:'条件:'+code,bars)
 if(out.length!==1||['signal','stick'].includes(out[0].kind))throw Error('请只输出一个数值条件，例如 选股:C>MA(C,20);')
 return out[0].values
}
const planEngine=typeof module!=='undefined'?require('./plans'):globalThis.selectionPlans
function scan(bars,src,window){
 const values=src?.parts?planEngine.combine(src,bars,condition):typeof src==='object'?globalThis.signals.evaluate(src.config,bars).map(n=>+n.endsWith(src.side)):condition(src,bars)
 const start=Math.max(0,bars.length-window)
 for(let i=bars.length-1;i>=start;i--)if(values[i])return bars[i].date
 if(!values.slice(start).some(Number.isFinite))throw Error('条件无有效值')
 return ''
}
// A close signal can only affect the next session. Equity is marked at each close.
function simulate(bars,entry,exit,period,bps){
 if(bars.length<2||bars.some(r=>![r.o,r.c].every(p=>Number.isFinite(p)&&p>0)))throw Error('日线不足或存在无效价格')
 if(!Number.isFinite(bps)||bps<0||bps>1000)throw Error('单边费用应为 0 至 1000 基点')
 const fee=bps/10000,start=period?Math.max(0,bars.length-period):0
 const names=typeof entry==='object'?globalThis.signals.evaluate(entry,bars):null
 const buys=names?names.map(n=>+n.endsWith('金叉')):condition(entry,bars)
 const sells=names?names.map(n=>+n.endsWith('死叉')):condition(exit,bars)
 if([buys,sells].some(a=>!a.slice(start).some(Number.isFinite)))throw Error('区间内条件无有效值，请检查周期')
 const trades=[],curve=[]
 let capital=1,peak=1,drawdown=0,position=null
 for(let i=start;i<bars.length;i++){
   const {o,c,date}=bars[i]
   if(i>start){
     if(position&&sells[i-1]){
       const net=o*(1-fee)/(position.price*(1+fee))
       capital*=net
       trades.push({...position,end:date,sale:o,gain:net-1})
       position=null
     }else if(!position&&buys[i-1]&&!sells[i-1])position={date,price:o}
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
 if(!first||!prices.get(curve.at(-1).date))throw Error('SPY 缺少区间首日或末日价格')
 return curve.map(r=>prices.has(r.date)?prices.get(r.date)/first-1:null)
}
if(typeof module!=='undefined'){module.exports={volumeSignal,screenPresets,condition,scan,simulate,benchmark,presets};return}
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
group.append(new Option('月线站在高量上','highVolume'))
for(const [key,[title]] of Object.entries(screenPresets))group.append(new Option(title,key))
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
 table(['股票','结果','判定截至','收盘价','高量柱截至','基准价','距基准'],list.map(({item,hit,error,ref,price,last,gap})=>{
   const link=node('button',item.title||item.name)
   link.title=item.name
   link.onclick=()=>{modal.close();choose(item)}
   return [link,node('span',error||(hit?'命中':'未命中'),hit?'hit':''),last?.date||'—',last?fmt(last.c):'—',ref?.date||'—',ref?fmt(price):'—',last?pct(gap):'—']
 }))
}
function planMode(){
 const active=pick.value!==''
 $('#planEditor').hidden=!active
 const key=templates.screen,volume=!active&&key==='highVolume'
 const preset=!active&&screenPresets[key]
 group.hidden=tab!=='screen'
 group.disabled=group.hidden
 $('#highVolume').hidden=!volume
 $('#presetNote').hidden=!volume&&!preset
 if(volume)describeVolume()
 else if(preset)$('#presetNote').textContent=preset[1]
 $('#labHelp').hidden=volume&&tab==='screen'
 $('#screenRule').parentElement.hidden=active||volume
 $('#direction').parentElement.hidden=active||volume||!!preset
 $('#lookback').parentElement.hidden=volume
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
$('#editorPlans').onclick=()=>{
 if(replay){alert('请先退出回放');return}
 $('#editor').close()
 $('#labOpen').click()
 select('screen')
 $('#planFiles').click()
}
$('#planImport').onclick=()=>$('#planFiles').click()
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
$('#labOpen').onclick=()=>{
 if(replay)return
 target=stock
 select(tab)
 modal.showModal()
}
$('#labClose').onclick=()=>modal.close()
modal.onclose=clear
$('#screenTab').onclick=()=>select('screen')
$('#testTab').onclick=()=>select('test')
$('#strategy').onchange=()=>{clear();fill()}
$('#direction').onchange=()=>{syncEngine();const p=presets[$('#strategy').value];if(p)$('#screenRule').value=p[$('#direction').value]}
$('#labControls').oninput=e=>{
 clear()
 if(e.target.tagName==='TEXTAREA'&&!e.target.closest('#planParts')){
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
 const src=imported[pick.value]??(templates.screen==='engine'?{config:signals.snapshot(),side:+$('#direction').value?'死叉':'金叉'}:$('#screenRule').value),days=Number($('#lookback').value)
 if(src?.parts)planEngine.combine(src,items[0].data,condition)
 if(typeof src==='string')condition(src,items[0].data)
 const list=items.map(item=>{
   try{return {item,hit:scan(item.data,src,days)}}
   catch(e){return {item,error:e.message}}
 }).sort((a,b)=>(b.hit||'').localeCompare(a.hit||''))
 status.textContent='命中 '+list.filter(r=>r.hit).length+' / '+items.length+' 只 · 无法计算 '+list.filter(r=>r.error).length+' 只 · 点击代码切换图表'
 table(['代码','最近命中','最新收盘','数据截至','来源'],list.map(({item,hit,error})=>{
   const link=node('button',item.name)
   link.onclick=()=>{modal.close();choose(item)}
   const bar=item.data.at(-1)
   return [link,node('span',hit||error||'未命中',hit?'hit':''),fmt(bar.c),bar.date,item.status||(item.local?'CSV':'模拟')]
 }))
}
function plot(result,spy){
 results.replaceChildren()
 const {gain,drawdown,win,trades,curve,position}=result
 const metrics=node('div',null,'metrics')
 for(const [key,value] of [['策略收益',pct(gain)],['最大回撤',(drawdown*100).toFixed(2)+'%'],['胜率',win==null?'—':(win*100).toFixed(1)+'%'],['已平仓',trades.length+' 笔'],...(globalThis.chinaMarket?[]:[['SPY 收益',pct(spy?.at(-1))]])]){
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
 const chart=svg('svg',{viewBox:'0 0 740 200',role:'img','aria-label':globalThis.chinaMarket?'策略累计收益率':'累计收益率，实线为策略，虚线为 SPY'})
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
   readout.textContent=curve[i].date+'　策略 '+pct(series[i])+(spy?'　SPY '+pct(spy[i]):'')
 }
 chart.onpointermove=e=>{
   const px=(e.clientX-chart.getBoundingClientRect().left)*740/chart.getBoundingClientRect().width
   inspect(Math.round(Math.max(0,Math.min(1,(px-78)/650))*(curve.length-1)))
 }
 chart.onpointerleave=()=>inspect(curve.length-1)
 inspect(curve.length-1)
 results.append(readout,chart,node('p',position?'期末持仓 · '+position.date+' 开盘买入 '+fmt(position.price)+'，浮盈亏已计入收益':'期末空仓'))
 if(trades.length)table(['买入日期','买入价','卖出日期','卖出价','净收益'],trades.slice().reverse().map(t=>[t.date,fmt(t.price),t.end,fmt(t.sale),pct(t.gain)]))
 else results.append(node('p','区间内无已平仓交易，胜率暂不可用。'))
}
async function backtest(id){
 const bars=globalThis.chinaMarket?displayData(target):target.data
 if(!$('#fee').value)throw Error('请填写单边费用')
 const result=simulate(bars,templates.test==='engine'?signals.snapshot():$('#buyRule').value,$('#sellRule').value,+$('#testPeriod').value,+$('#fee').value)
 plot(result)
 const note=target.name+' · '+result.curve.length+' 个交易日 · '+(target.status||(target.local?'CSV':'模拟'))+' · 实线为策略'
 if(globalThis.chinaMarket){status.textContent=note+(basis.value==='adj'?' · 前复权日线':' · 不复权日线');return}
 status.textContent=note+' · 正在获取 SPY…'
 if(!online||!target.remote){status.textContent=note+' · 本地数据不加载基准';return}
 try{
   const ref=target.name==='SPY'?target:await api('history?q=SPY')
   if(ticket!==id)return
   const spy=benchmark(result.curve,ref.data)
   plot(result,spy)
   status.textContent=note+' · 虚线为标普 500 ETF（SPY，'+ref.status+'）'+(spy.includes(null)?' · 缺失日断线':'')
 }catch(e){if(ticket===id)status.textContent=note+' · 基准不可用，'+e.message}
}
$('#labRun').onclick=async()=>{
 clear()
 try{if(tab==='screen')screen();else await backtest(ticket)}
 catch(e){status.textContent=e.message}
}
})()
