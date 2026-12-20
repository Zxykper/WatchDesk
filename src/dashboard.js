// Local readings for the feature and settings vocabulary (pinyin-pro 3.29.5).
const wdReadings={
 推:'tui',蜡:'la',烛:'zhu',跳:'tiao',完:'wan',补:'bu',核:'he',取:'qu',空:'kong',牌:'pai',验:'yan',
 不:'bu',与:'yu',业:'ye',东:'dong',中:'zhong',临:'lin',主:'zhu',义:'yi',习:'xi',买:'mai',
 事:'shi',于:'yu',亏:'kui',互:'hu',交:'jiao',产:'chan',仅:'jin',从:'cong',仓:'cang',件:'jian',
 价:'jia',份:'fen',优:'you',位:'wei',低:'di',住:'zhu',作:'zuo',使:'shi',例:'li',依:'yi',
 侧:'ce',保:'bao',信:'xin',修:'xiu',停:'ting',先:'xian',光:'guang',入:'ru',全:'quan',公:'gong',
 共:'gong',关:'guan',具:'ju',内:'nei',出:'chu',击:'ji',分:'fen',切:'qie',划:'hua',列:'lie',
 则:'ze',判:'pan',别:'bie',到:'dao',制:'zhi',前:'qian',副:'fu',力:'li',功:'gong',加:'jia',
 务:'wu',动:'dong',助:'zhu',势:'shi',包:'bao',匹:'pi',区:'qu',十:'shi',卖:'mai',占:'zhan',
 即:'ji',历:'li',参:'can',叉:'cha',发:'fa',口:'kou',可:'ke',台:'tai',史:'shi',右:'you',
 号:'hao',各:'ge',合:'he',名:'ming',向:'xiang',含:'han',启:'qi',告:'gao',周:'zhou',命:'ming',
 和:'he',商:'shang',器:'qi',回:'hui',固:'gu',图:'tu',在:'zai',地:'di',场:'chang',址:'zhi',
 均:'jun',块:'kuai',型:'xing',域:'yu',基:'ji',墨:'mo',处:'chu',备:'bei',复:'fu',外:'wai',
 多:'duo',夜:'ye',大:'da',始:'shi',委:'wei',字:'zi',存:'cun',定:'ding',实:'shi',宽:'kuan',
 密:'mi',富:'fu',对:'dui',导:'dao',小:'xiao',局:'ju',屏:'ping',展:'zhan',工:'gong',左:'zuo',
 市:'shi',布:'bu',帮:'bang',常:'chang',并:'bing',序:'xu',库:'ku',度:'du',建:'jian',开:'kai',
 异:'yi',式:'shi',引:'yin',弱:'ruo',强:'qiang',当:'dang',录:'lu',形:'xing',心:'xin',志:'zhi',
 快:'kuai',态:'tai',性:'xing',恢:'hui',息:'xi',情:'qing',成:'cheng',或:'huo',户:'hu',所:'suo',
 手:'shou',打:'da',托:'tuo',扫:'sao',批:'pi',技:'ji',投:'tou',报:'bao',拆:'chai',拟:'ni',
 择:'ze',持:'chi',指:'zhi',按:'an',换:'huan',据:'ju',捷:'jie',排:'pai',接:'jie',描:'miao',
 提:'ti',搜:'sou',撤:'che',播:'bo',收:'shou',放:'fang',故:'gu',效:'xiao',教:'jiao',数:'shu',
 整:'zheng',文:'wen',断:'duan',新:'xin',方:'fang',日:'ri',时:'shi',易:'yi',显:'xian',智:'zhi',
 月:'yue',有:'you',服:'fu',期:'qi',本:'ben',术:'shu',机:'ji',条:'tiao',板:'ban',析:'xi',
 查:'cha',柱:'zhu',标:'biao',栏:'lan',样:'yang',根:'gen',格:'ge',案:'an',桌:'zhuo',检:'jian',
 概:'gai',榜:'bang',模:'mo',次:'ci',此:'ci',死:'si',段:'duan',比:'bi',池:'chi',没:'mei',
 流:'liu',浅:'qian',测:'ce',浪:'lang',浮:'fu',海:'hai',涨:'zhang',深:'shen',添:'tian',清:'qing',
 源:'yuan',炒:'chao',点:'dian',热:'re',片:'pian',独:'du',理:'li',生:'sheng',用:'yong',画:'hua',
 留:'liu',略:'lve',的:'de',盈:'ying',益:'yi',监:'jian',盘:'pan',盯:'ding',看:'kan',知:'zhi',
 石:'shi',研:'yan',确:'que',示:'shi',票:'piao',称:'cheng',程:'cheng',窗:'chuang',立:'li',符:'fu',
 策:'ce',筛:'shai',算:'suan',管:'guan',类:'lei',索:'suo',红:'hong',级:'ji',线:'xian',练:'lian',
 组:'zu',绑:'bang',给:'gei',统:'tong',绪:'xu',绿:'lv',缓:'huan',编:'bian',缺:'que',置:'zhi',
 股:'gu',能:'neng',腾:'teng',自:'zi',航:'hang',色:'se',蓝:'lan',藏:'cang',虎:'hu',虚:'xu',
 行:'hang',表:'biao',见:'jian',观:'guan',规:'gui',视:'shi',览:'lan',警:'jing',计:'ji',认:'ren',
 讯:'xun',记:'ji',设:'she',证:'zheng',识:'shi',试:'shi',详:'xiang',调:'tiao',财:'cai',账:'zhang',
 质:'zhi',资:'zi',起:'qi',趋:'qu',跌:'die',跨:'kua',轴:'zhou',辑:'ji',输:'shu',达:'da',
 近:'jin',返:'fan',这:'zhe',连:'lian',追:'zhui',退:'tui',选:'xuan',逐:'zhu',途:'tu',通:'tong',
 部:'bu',配:'pei',醒:'xing',里:'li',重:'chong',量:'liang',金:'jin',钟:'zhong',钥:'yao',键:'jian',
 镜:'jing',闭:'bi',问:'wen',间:'jian',附:'fu',际:'ji',除:'chu',险:'xian',随:'sui',隐:'yin',
 障:'zhang',零:'ling',雷:'lei',需:'xu',靠:'kao',面:'mian',页:'ye',顺:'shun',预:'yu',题:'ti',
 颜:'yan',风:'feng',高:'gao',黑:'hei',默:'mo',龙:'long'
}
function wdSearchKey(value){
 return value.normalize('NFKC').toLowerCase().replace(/\s+/g,'').replace(/ü/g,'v').replace(/([ln])ve/g,'$1ue')
}
function wdSearchTerms(value){
 const raw=wdSearchKey(value)
 let full='',initials=''
 for(const ch of raw){
   const syllable=wdReadings[ch]||ch
   full+=syllable
   initials+=syllable[0]
 }
 return [raw,wdSearchKey(full),initials]
}
function wdMatches(terms,q){
 return terms.some(word=>word.includes(q))
}

(function(){
const keys=['vol','rsi','sub','sub2','sub3']
function geometry(height,visible,state,large){
 const shown=large?[large]:visible
 const min=k=>state[k]==='fold'&&!large?26:62
 const total=shown.reduce((n,k)=>n+min(k),0)
 if(!large&&height-total<88)return {A:height,slots:[],compact:!!shown.length}
 const weights=shown.map(k=>min(k)===26?0:Math.max(1,state[k+'Size']||({vol:15,rsi:16}[k]||22)))
 const extra=Math.max(0,height-88-total)
 const requested=shown.map((k,i)=>Math.max(0,height*weights[i]/100-min(k)))
 const factor=Math.min(1,extra/Math.max(1,requested.reduce((a,b)=>a+b,0)))
 const sizes=shown.map((k,i)=>large?height:min(k)+Math.floor(requested[i]*factor))
 const A=height-sizes.reduce((a,b)=>a+b,0)
 let top=A
 return {A,slots:shown.map((panel,i)=>({panel,top,fold:min(panel)===26,base:top+=sizes[i]}))}
}
function matchTime(data,period,date){
 if(!date)return -1
 const day=date.slice(0,10)
 const bucket=d=>period==='M'?d.slice(0,7):period==='W'?Math.floor((Date.parse(d.slice(0,10))/86400000+3)/7):d.slice(0,10)
 if(typeof period!=='number'){
   const target=bucket(day)
   return data.findIndex(r=>r&&bucket(r.date)===target)
 }
 const stamp=date.length===10?null:Date.parse(date.replace(' ','T')+'Z')
 for(let i=data.length-1;i>=0;i--){
   const d=data[i]?.date
   if(!d||!d.startsWith(day))continue
   if(date.length===10)return i
   const diff=stamp-Date.parse(d.replace(' ','T')+'Z')
   if(diff>=0&&diff<period*60000)return i
 }
 return -1
}
function recentSignals(bars,markers,filter=''){
 const matches=markers.filter(l=>!filter||(l.direction||l.text)===filter)
 const result=[]
 for(let i=bars.length-1;matches.length&&i>=0&&result.length<12;i--){
   for(const l of matches){
     if(l.values[i]==null)continue
     result.push({index:i,stamp:bars[i].date,close:bars[i].c,text:l.text,...(l.info?{info:l.info}:{}),...(l.source?{source:l.source}:{}),pane:l.panel,color:l.color})
     if(result.length===12)break
   }
 }
 return result
}
if(typeof document==='undefined'){module.exports={geometry,matchTime,recentSignals};return}
const node=(tag,text,cls)=>{
 const el=document.createElement(tag)
 if(text!=null)el.textContent=text
 if(cls)el.className=cls
 return el
}
function btn(text,title,action){
 const b=node('button',text)
 b.title=title;b.setAttribute('aria-label',title);b.onclick=action
 return b
}
const name=k=>({vol:'成交量',rsi:'RSI'})[k]||paneName(k)
let prefs={}
try{prefs=JSON.parse(localStorage.getItem('wd85'))||{}}catch{}
const save=()=>{try{localStorage.setItem('wd85',JSON.stringify(prefs))}catch{}}
const state=prefs.panes??={}
const order=state.order=[...new Set([...(state.order||[]).filter(k=>keys.includes(k)),...keys])]
let large=null,slots=[],available=[],selectedSignal=null
const layer=$('#paneControls')
function reorder(a,b){
 if(!a||a===b)return
 const index=order.indexOf(b)
 order.splice(order.indexOf(a),1);order.splice(index,0,a);save();draw()
 if($('#panelManager').open)manager()
}
function reopen(k){if(keys.includes(k)){delete state[k];large=null;save()}}
function change(k,value){
 state[k]=state[k]===value?'':value
 large=null;save();draw()
 if($('#panelManager').open)manager()
}
function maximize(k){
 large=large===k?null:k
 if(large){state[k]='';$('#cursorTool').click()}
 hover=null;draw()
}
function manager(){
 const list=$('#panelList')
 list.replaceChildren()
 for(const k of available){
   const row=node('div',null,'panelItem')
   const i=available.indexOf(k)
   row.append(node('span',name(k)),btn('↑','上移'+name(k),()=>reorder(k,available[i-1])),btn('↓','下移'+name(k),()=>reorder(k,available[i+1])),
     btn(['hide','close'].includes(state[k])?'重新打开':'隐藏','切换'+name(k),()=>change(k,['hide','close'].includes(state[k])?state[k]:'hide')),
     btn('设置','设置'+name(k),()=>settings(k)))
   row.children[1].disabled=!i;row.children[2].disabled=i===available.length-1
   row.lastChild.disabled=k==='vol'
   list.append(row)
 }
}
function settings(k){
 $('#panelManager').close()
 if(!formulas[k]&&lines.some(l=>l.hub&&l.panel===k))indicatorHub.open(k)
 else if(k==='rsi')studyOptions()
 else if(k!=='vol'){editing=k;$('#formula').click()}
}
$('#paneMenu').onclick=()=>{manager();$('#panelManager').showModal()}
$('#finishPanels').onclick=()=>$('#panelManager').close()
$('#resetPanels').onclick=()=>{
 for(const k of keys){delete state[k];delete state[k+'Size']}
 order.splice(0,order.length,...keys);large=null;save();draw();manager()
}
const controls={}
for(const k of keys){
 const bar=node('div',null,'paneActions'),grip=node('div',null,'paneGrip'),legend=$('#legend-'+k)
 const fold=btn('−','折叠或展开'+name(k),()=>change(k,'fold'))
 const zoom=btn('⛶','放大或还原'+name(k),()=>maximize(k))
 bar.append(fold,zoom,btn('◌','隐藏'+name(k),()=>change(k,'hide')))
 if(k!=='vol')bar.append(btn('⚙','设置'+name(k),()=>settings(k)))
 bar.append(btn('×','关闭'+name(k),()=>change(k,'close')))
 grip.title='拖动调整'+name(k)+'高度'
 grip.tabIndex=0;grip.setAttribute('role','separator');grip.setAttribute('aria-label',grip.title)
 let dragStart
 const resize=h=>{state[k+'Size']=Math.min(85,Math.max(62,h)*100/(cv.clientHeight-29));draw()}
 grip.onpointerdown=e=>{
   const s=slots.find(s=>s.panel===k)
   dragStart=s.base-s.top+e.clientY
   grip.setPointerCapture(e.pointerId);e.preventDefault()
 }
 grip.onpointermove=e=>{if(grip.hasPointerCapture(e.pointerId))resize(dragStart-e.clientY)}
 grip.onlostpointercapture=save
 grip.onkeydown=e=>{
   if(!['ArrowDown','ArrowUp'].includes(e.key))return
   e.preventDefault();const s=slots.find(s=>s.panel===k)
   resize(s.base-s.top+(e.key==='ArrowUp'?10:-10));save()
 }
 legend.title='拖动排序 · 双击放大或还原'
 let fromY,target
 function resetDrag(){
   for(const item of Object.values(controls))item.legend.classList.remove('dropPane')
   target=null
 }
 legend.onpointerdown=e=>{
   if(e.button!==0||large)return
   fromY=e.clientY
   legend.setPointerCapture(e.pointerId)
 }
 legend.onpointermove=e=>{
   if(!legend.hasPointerCapture(e.pointerId))return
   resetDrag()
   if(Math.abs(e.clientY-fromY)<6)return
   const y=e.clientY-cv.getBoundingClientRect().top
   const destination=slots.find(s=>y>=s.top&&y<s.base)
   if(destination&&destination.panel!==k){
     target=destination.panel;controls[target].legend.classList.add('dropPane')
   }
 }
 legend.onpointerup=()=>{if(target)reorder(k,target);resetDrag()}
 legend.onlostpointercapture=resetDrag
 legend.ondblclick=()=>maximize(k)
 layer.append(bar,grip);controls[k]={bar,grip,legend,fold,zoom}
}
function updateLabel(el,text){if(el.textContent!==text)el.textContent=text}
function arrange(height,osc,panels,index){
 available=order.filter(k=>k==='vol'||(k==='rsi'?osc:panels.includes(k)))
 const visible=available.filter(k=>!['hide','close'].includes(state[k]))
 if(!visible.includes(large))large=null
 const layout=geometry(height,visible,state,large)
 const minHeight=125+visible.reduce((n,k)=>n+(state[k]==='fold'?26:62),0)
 $('#studio').style.setProperty('--paneMin',minHeight+'px')
 slots=layout.slots
 updateLabel($('#paneMenu'),layout.compact?'副图 · 已收起':'副图管理')
 $('#paneMenu').title=layout.compact?'双击主图放大或增加窗口高度以显示副图':'管理副图'
 for(const k of keys){
   const s=slots.find(s=>s.panel===k),{bar,legend,grip,fold,zoom}=controls[k]
   bar.hidden=legend.hidden=!s
   grip.hidden=!s||!!large||s.fold
   if(!s)continue
   bar.style.top=s.top+2+'px';grip.style.top=s.top-3+'px'
   updateLabel(fold,s.fold?'+':'−');updateLabel(zoom,large?'↙':'⛶')
 }
 const point=rows[index],last=rows[index-1]?.c
 const delta=last?(point.c/last-1)*100:null
 $('#mainStamp').textContent=stock.name+' · '+({D:'日线',W:'周线',M:'月线'}[mode]||mode+'分')+'  '+fmt(point.c)+(delta==null?'':'  '+(delta>=0?'+':'')+fmt(delta)+'%')
 return layout
}
cv.addEventListener('dblclick',e=>{
 const s=slots.find(s=>e.offsetY>=s.top&&e.offsetY<s.base)
 if(s)maximize(s.panel)
 else deskTools.zoomBoard($('#plot'))
})
const fields={symbol:'品种',live:globalThis.chinaMarket?'快照':'推送价',close:'日收',change:globalThis.chinaMarket?'日涨跌':'昨收涨跌',spark:'走势'}
const cols=prefs.cols??={live:true,close:true,change:true,spark:false}
function score(s,k){
 const close=s.data.at(-1).c,base=s.data.at(-2)?.c
 return {symbol:s.name,live:ticks.get(s.name)?.price,close,change:base?(close/base-1)*100:null}[k]
}
function paintTick(cell,item,tick){
 if(!item||!tick)return
 const stale=Date.now()-tick.time>90000
 cell.style.color=stale?'var(--warn-ui,#eabd73)':contrast(tick.price>=(tick.prev??item.data.at(-1).c)?up:down)
 cell.title=etStamp(tick.time)+(globalThis.chinaMarket?' 北京时间 · 较昨收':' ET · 较最近日线收盘')
 if(prefs.sort==='live'&&cell.isConnected)resort()
}
function resort(){
 const k=prefs.sort
 if(!k)return
 const list=$('#list'),items=Array.from(list.children)
 items.sort((a,b)=>{
   const x=score(a.item,k),y=score(b.item,k)
   if(x==null||y==null)return x==null?Number(y!=null):-1
   return prefs.dir*(k==='symbol'?x.localeCompare(y):x-y)
 })
 items.forEach((el,i)=>{if(list.children[i]!==el)list.insertBefore(el,list.children[i])})
}
function spark(s){
 const v=s.data.slice(-20).map(r=>r.c),min=Math.min(...v),range=Math.max(...v)-min||1
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 60 22')
 const line=document.createElementNS(svg.namespaceURI,'polyline')
 line.setAttribute('points',v.map((p,i)=>[i*59/Math.max(1,v.length-1),20-18*(p-min)/range]).join(' '))
 line.setAttribute('stroke',contrast(v.at(-1)>=v[0]?up:down));line.setAttribute('fill','none');line.setAttribute('stroke-width','1.6')
 svg.append(line);return svg
}
const watchTerm=$('#watchTerm')
function filterWatch(){
 const rows=$('#list').children,term=watchTerm.value.trim().toLowerCase()
 let matches=0
 for(const row of rows){
   const s=row.item
   row.hidden=!!term&&![s.name,s.title].some(v=>v?.toLowerCase().includes(term))
   if(!row.hidden)matches++
 }
 $('#watchCount').textContent=term?matches+'/'+rows.length:rows.length
 $('#watchMiss').hidden=!term||matches>0
}
function watchSearch(show){
 $('#findWatch').setAttribute('aria-expanded',String(show))
 $('#watchSearch').hidden=!show
 $('#remove').hidden=show
 $('#groupbar').hidden=show
 if(show)watchTerm.focus()
 else{watchTerm.value='';filterWatch();$('#findWatch').focus()}
}
$('#findWatch').onclick=()=>watchSearch($('#watchSearch').hidden)
$('#endWatchSearch').onclick=()=>watchSearch(false)
watchTerm.oninput=filterWatch
watchTerm.onkeydown=e=>{
 if(e.isComposing)return
 if(e.key==='Escape'){e.preventDefault();watchSearch(false)}
 if(e.key==='Enter'){
   const first=$('#list .row:not([hidden])')
   if(first){watchSearch(false);first.click()}
 }
}
const watchRows=new Map()
let activeRow
function selectRow(item){
 const next=watchRows.get(item)
 if(!next?.isConnected)return false
 activeRow?.classList.remove('active')
 next.classList.add('active')
 activeRow=next
 return true
}
function watch(){
 watchRows.clear();activeRow=null
 const header=$('#watchHead'),list=$('#list'),items=deskTools.listItems()
 const columns=Object.keys(fields).filter(k=>k==='symbol'||cols[k])
 header.replaceChildren();list.replaceChildren()
 $('#watchGrid').style.setProperty('--listMin',(73+55*(columns.length-1))+'px')
 $('#watchGrid').style.setProperty('--watchCols',columns.map(k=>k==='symbol'?'minmax(98px,1.85fr)':'minmax(48px,0.85fr)').join(' '))
 for(const k of columns){
   if(k==='spark'){header.append(node('span','20日'));continue}
   const text=fields[k]+(prefs.sort===k?(prefs.dir===1?' ↑':' ↓'):'')
   const b=btn(text,'按'+fields[k]+'排序',()=>{
     if(prefs.sort!==k){prefs.sort=k;prefs.dir=-1}
     else if(prefs.dir===-1)prefs.dir=1
     else prefs.sort=''
     save();renderList()
   })
   header.append(b)
 }
 for(const s of items){
   const row=node('button',null,'row'+(s===stock?' active':''))
   watchRows.set(s,row);if(s===stock)activeRow=row
   row.item=s;row.title=(s.title||s.name)+' · 日线截至 '+s.data.at(-1).date
   row.onclick=()=>s.fromScan?load(s.name):choose(s)
   if(!prefs.sort)deskTools.makeDraggable(row,s)
   for(const k of columns){
     if(k==='spark'){row.append(spark(s));continue}
     const v=score(s,k),cell=node('span',k==='symbol'?v:v==null?'—':k==='change'?(v>0?'+':'')+fmt(v)+'%':fmt(v))
     if(globalThis.chinaMarket&&k==='symbol'&&s.remote){cell.textContent=s.title;cell.append(node('small',s.index?s.name:s.name.slice(0,6)));actionBadge(cell.lastChild,s)}
     if(k==='change'&&v!=null)cell.style.color=contrast(v>=0?up:down)
     if(k==='live'&&s.remote){
       tickCells.set(s.name,cell)
       const tick=ticks.get(s.name)
       if(tick)paintTick(cell,s,tick)
     }
     row.append(cell)
   }
   list.append(row)
 }
 resort();filterWatch()
}
function columnDialog(){
 const list=$('#columnList');list.replaceChildren()
 for(const k of Object.keys(cols)){
   const label=node('label'),input=node('input')
   input.type='checkbox';input.checked=cols[k]
   input.onchange=()=>{
     cols[k]=input.checked
     if(!cols[k]&&prefs.sort===k)prefs.sort=''
     save();renderList()
   }
   label.append(input,fields[k]);list.append(label)
 }
 $('#columnDialog').showModal()
}
$('#columnBtn').onclick=$('#columns').onclick=columnDialog
$('#finishColumns').onclick=()=>$('#columnDialog').close()
function side(){
 document.body.classList.toggle('sideOff',!!prefs.sideOff)
 const toggle=$('#sideToggle')
 toggle.title=prefs.sideOff?'展开自选':'收起自选'
 toggle.setAttribute('aria-label',toggle.title)
 toggle.setAttribute('aria-expanded',String(!prefs.sideOff))
}
$('#sideToggle').onclick=()=>{prefs.sideOff=!prefs.sideOff;save();side()}
side()
document.addEventListener('click',e=>{if(!e.target.closest('#moreTools summary'))$('#moreTools').open=false})
let selectedFilter='',signalSignature='',signalTimer
const tabs=Array.from($('#eventFilter').querySelectorAll('button'))
for(const tab of tabs)tab.onclick=()=>{
 selectedFilter=tab.value
 for(const b of tabs)b.setAttribute('aria-pressed',String(b===tab))
 events()
}
function signalSource(pane){
 const example=Object.values(examples).find(x=>x[1]===formulas[pane])
 const names=lines.filter(l=>l.panel===pane&&!['signal','stick','hidden'].includes(l.kind)).map(l=>l.label)
 const source=example===examples.cross?'MA5 / MA20':example===examples.macd?'MACD':example===examples.kdj?'KDJ':names.slice(0,2).join(' / ')||'自定义'
 return source+' · '+paneName(pane)
}
function signalIcon(text){
 const icon=document.createElementNS('http://www.w3.org/2000/svg','svg')
 icon.setAttribute('viewBox','0 0 32 24')
 icon.setAttribute('aria-hidden','true')
 const up=text==='金叉'
 if(!up&&text!=='死叉'){
   icon.innerHTML='<path d="M2 13h7l4-9 6 16 4-7h7"/>'
   return icon
 }
 icon.innerHTML='<path class="slowLine" d="M2 7C12 7 20 16 30 16"/><path d="M2 20C16 20 16 4 29 4M24 1l5 3-3 5"/>'
 if(!up)icon.style.transform='scaleY(-1)'
 return icon
}
function locateSignal(s){
 deskTools.zoomBoard(null)
 if(s.pane!=='main')reopen(s.pane)
 large=null
 end=Math.min(rows.length,Math.max(count,s.index+Math.ceil(count/2)))
 selectedSignal={...s,date:s.stamp,stock,mode}
 hover=null;draw();events()
 $('#plot').scrollIntoView({block:'nearest'})
 clearTimeout(signalTimer)
 signalTimer=setTimeout(()=>{selectedSignal=null;draw();events()},3500)
}
function signalTime(stamp,lead){
 const day=stamp.slice(0,10),clock=stamp.slice(11),zone=globalThis.chinaMarket?'北京时间':'美东时间'
 const el=node('time')
 el.dateTime=stamp.replace(' ','T')
 el.className=clock?'signalClock':'signalDate'
 el.title=clock?stamp+' '+zone+' · K 线起点，非首次触发时刻':day+' · '+({D:'日线',W:'周线',M:'月线'})[mode]+'数据仅有交易日期，无盘中触发时刻'
 if(lead)el.textContent=stamp+(clock?' '+zone:'')
 else{
   el.append(node('span',clock?day.slice(5)+' ':day.slice(0,5),'timeExtra'))
   el.append(document.createTextNode(clock||day.slice(5)))
 }
 return el
}
function events(){
 const list=$('#events')
 const markers=lines.filter(l=>l.kind==='signal').map(l=>{
   const look=signalLook(l)
   const meaning=savedLook(l,marks.styles)?.caption||l.meaning||l.text
   return {...l,info:{meaning,trigger:l.trigger,layer:l.layer,glyph:l.icon||look.text!==l.text?look.text||l.text:'',color:look.color}}
 })
 $('#eventBox').hidden=!!globalThis.chinaMarket&&!markers.length
 const period=({D:'日线',W:'周线',M:'月线'})[mode]||mode+' 分钟'
 $('#signalPeriod').textContent=period
 $('#eventHint').textContent=(Number.isInteger(mode)?'时间为 K 线起点':'仅有交易日期，暂无盘中触发时刻')+' · 点击定位 · 末根可能变化'
 const items=recentSignals(rows,markers,selectedFilter)
 const sources=new Map(items.map(s=>s.pane).filter((p,i,a)=>a.indexOf(p)===i).map(k=>[k,signalSource(k)]))
 const focus=selectedSignal?.stock===stock&&selectedSignal.mode===mode?selectedSignal:null
 const signature=JSON.stringify([stock.name,mode,selectedFilter,themeName,items,[...sources],focus?.index,focus?.pane,focus?.text])
 if(signalSignature===signature)return
 signalSignature=signature
 list.replaceChildren()
 $('#emptyEvents').hidden=!!items.length
 $('#emptyEvents').textContent='当前周期暂无'+(selectedFilter||'信号')
 let group=''
 for(const [index,s] of items.entries()){
   const first=index===0,day=s.stamp.slice(0,10),time=s.stamp.slice(11)
   const when=signalTime(s.stamp,first)
   const source=s.info.layer||s.source||sources.get(s.pane)
   const key=time?day:day.slice(0,4)
   if(!first&&key!==group){
     group=key
     const heading=node('div',null,'eventDay')
     heading.append(node('span',time?day+(globalThis.chinaMarket?' 北京时间':'  ET'):key+' 年'),node('span','收盘价'))
     list.append(heading)
   }
   const b=node('button',null,first?'signalLead':'signalRow')
   const direction=s.text.endsWith('金叉')?'golden':s.text.endsWith('死叉')?'death':'custom'
   b.dataset.direction=direction
   const mark=node('span',null,'signalMark')
   const {glyph,meaning,trigger}=s.info
   if(glyph&&glyph!==meaning){
     const icon=node('b',glyph)
     icon.style.color=contrast(s.info.color)
     mark.append(icon)
   }else mark.append(signalIcon(s.text.slice(-2)))
   mark.append(node('span',meaning))
   const price=node('span',fmt(s.close),'signalClose')
   if(first){
     const meta=node('div',null,'signalMeta')
     meta.append(node('span','最近'+(selectedFilter?'命中':'信号')),when)
     const main=node('div',null,'signalMain')
     main.append(mark,price)
     const detail=node('div',null,'signalMeta')
     detail.append(node('span',source),node('span',s.source&&s.index===rows.length-1?'待确认':'K 线收盘价'))
     b.append(meta,main,detail)
   }else{
     b.append(when,mark,price)
     if(sources.size>1)b.append(node('span',source,'signalSource'))
   }
   b.title=when.title+' · '+source+' · '+meaning+(trigger?' · '+trigger:'')+' · 收盘 '+fmt(s.close)+' · 点击定位'
   b.setAttribute('aria-label',b.title)
   if(focus&&focus.index===s.index&&focus.pane===s.pane&&focus.text===s.text)b.setAttribute('aria-current','true')
   b.onclick=()=>locateSignal(s)
   list.append(b)
 }
}
function highlight(start,end,x,A,slots){
 const s=selectedSignal
 if(!s||stock!==s.stock||mode!==s.mode)return
 const i=rows.findIndex(r=>r.date===s.date)
 if(i<start||i>=end)return
 ctx.save();ctx.fillStyle='#f7bc4844'
 const w=Math.max(8,step),slot=slots.find(t=>t.panel===s.pane)
 ctx.fillRect(x(i-start)-w/2,slot?.top||0,w,slot?slot.base-slot.top:A)
 ctx.restore()
}
function restorePanes(panes){
 large=null;selectedSignal=null
 for(const k of keys){
   delete state[k];delete state[k+'Size']
   if(['hide','close','fold'].includes(panes[k]))state[k]=panes[k]
   if(Number.isFinite(panes[k+'Size']))state[k+'Size']=panes[k+'Size']
 }
 const saved=Array.isArray(panes.order)?panes.order:[]
 order.splice(0,order.length,...new Set([...saved.filter(k=>keys.includes(k)),...keys]))
}
globalThis.dashboard={
 selectRow,
 paneUnavailable:k=>['hide','close','fold'].includes(state[k]),
 captureSidebar:()=>structuredClone({cols,sort:prefs.sort,dir:prefs.dir,sideOff:!!prefs.sideOff}),
 applySidebar(s){
   for(const k of Object.keys(fields))if(typeof s.cols[k]==='boolean')cols[k]=s.cols[k]
   prefs.sort=Object.hasOwn(fields,s.sort)?s.sort:''
   prefs.dir=s.dir===1?1:-1
   prefs.sideOff=s.sideOff;side();save()
 },
 capturePanes:()=>structuredClone(state),withPanes:panes=>({...prefs,panes}),restorePanes,watch,paintTick,events,highlight,arrange,reopen,matchTime}
renderList();events();draw()
})()

if(typeof document!=='undefined'){
$('#dataImport').onclick=()=>$('#upload').click()
$('#moreTools').addEventListener('toggle',e=>{
 const menu=e.currentTarget
 if(!menu.open)return
 const box=menu.querySelector('div')
 box.style.transform=''
 const rect=box.getBoundingClientRect()
 const move=Math.max(6-rect.left,Math.min(0,innerWidth-6-rect.right))
 box.style.transform='translateX('+move+'px)'
})
// Shared entry points for the header and searchable feature directory.
;(()=>{
 const icons={
   wcOpen:'M3 4h18v16H3zM3 9h18M3 14h18M10 4v16',
   monitorOpen:'M2 12h5l3-8 4 16 3-8h5',
   aiReviewOpen:'M4 3h16v18H4zM7 14l3-4 3 2 4-5M7 17h10',
   reviewOpen:'M3 20V4M3 20h18M7 16v-5m5 5V6m5 10V9',
   pulseOpen:'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12l8-8',
   cnMarket:'M3 17l6-7 4 4 8-9m-6 0h6v6',
   labOpen:'M3 4h18l-7 8v6l-4 2v-8Z',
   planImport:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
   strategiesOpen:'M4 4v16m5-16v16m4-15 5-1 3 15-5 1Z',
   sizeOpen:'M9 5H5v16h14V5h-4M9 3h6v4H9zM8 14l3 3 5-6',
   paperOpen:'M3 4h18v13H3zM8 21h8m-4-4v4M7 13l4-5 3 3 3-3',
   simLog:'M5 3h15v18H5zM3 8h4m-4 8h4m4-8h5m-5 5h5',
   positionsOpen:'M10 3a9 9 0 1 0 11 11H10ZM14 3v7h7a8 8 0 0 0-7-7Z',
   journalOpen:'M4 4h16v16H4zM8 4v16m4-11h4m-4 5h3',
   backtestOpen:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2',
   alarmBtn:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4ZM10 21h4',
   settings:'M3 12h4l3-8 4 16 3-8h4',
   formula:'M7 7l-5 5 5 5m10-10 5 5-5 5M14 3l-4 18',
   rulesButton:'M3 7h4m4 0h10M7 5h4v4H7ZM3 17h10m4 0h4m-8-2h4v4h-4Z',
   markButton:'M12 3l3 6 6 1-5 5 1 6-5-3-5 3 1-6-5-5 6-1Z',
   paneMenu:'M3 4h18v16H3zM3 14h18',
   quickCombos:'M2 8l10-5 10 5-10 5ZM2 12l10 5 10-5M2 16l10 5 10-5',
   manageGroups:'M3 5h7l2 3h9v12H3z',
   columns:'M3 4h18v16H3zM9 4v16m6-16v16',
   upload:'M4 8V3h16v18H4v-5M2 12h12m-4-4 4 4-4 4',
   replay:'M5 5v14M10 5l11 7-11 7Z',
   objects:'M4 16 17 3l4 4L8 20l-5 1ZM14 6l4 4',
   preferencesOpen:$('#preferencesOpen path').getAttribute('d'),
   appearanceBtn:'M12 3a9 9 0 1 0 0 18c5 0-2-7 5-7s5-11-5-11ZM7 12h1m2-5h1m4 1h1',
   windowsOpen:'M3 4h12v10H3zM3 8h12M9 14v5h12V9h-6',
   fullView:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
   sideToggle:'M3 4h18v16H3zM15 4v16M7 9l3 3-3 3',
   feedSummary:'M4 6a8 3 0 1 0 16 0a8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
   deskOpen:'M3 4h18v16H3zM16 4v16M3 14h13',
   keyboardSettings:'M2 6h20v12H2zM6 10h2m3 0h2m3 0h2M6 14h12',
   chartZoom:'M10 3a7 7 0 1 1 0 14 7 7 0 1 1 0-14ZM15 15l6 6M7 10h6M10 7v6',
   chartEvents:'M4 5h16v16H4zM8 3v4M16 3v4M4 10h16M9 15h6M12 12v6',
   chartPng:'M4 15v5h16v-5M12 3v13M7 11l5 5 5-5',
   resetSplit:'M3 12h18M9 6l3-3 3 3m-3-3v6m-3 9 3 3 3-3m-3 3v-6'
 }
 const dialog=$('#features'),query=$('#featureQuery'),items=$('#featureItems')
 const groups=[
  ['行情与预警',[
    ['monitorOpen','智能盯盘','自选异动、技术信号、策略命中与持仓风险'],
    ['aiReviewOpen','AI 投研助手','AI 智能复盘、多周期趋势、自选对比、追问与本地报告'],
    ['reviewOpen','A 股复盘','涨停连板、行业热力图、市场情绪与自选复盘'],
    ['pulseOpen','异动雷达','市场异动、自选盯盘、板块强弱对比'],
    ...(chinaMarket?[['flowOpen','明暗资金','暗盘资金、明盘资金、六星榜单、连续流入']]:[]),
    ['cnMarket','行情中心',chinaMarket?'指数自选、行业板块、资金流向、龙虎榜和市场情绪':'宽基 ETF、行业强弱、自选涨跌和市场情绪'],
    ['alarmBtn','行情预警','价格提醒、金叉死叉、通知'+(chinaMarket?'与批量预警':'')]
  ]],
  ['选股与回测',[
    ['labOpen','条件选股','自选扫描'+(chinaMarket?'、全市场选股':'')],
    ['planImport','导入选股方案','通达信 CZS / COS 文件'],
    ['strategiesOpen','策略库','组合选股、跨周期、高量柱、预设'],
    ['backtestOpen','策略回测','买卖条件、收益与回撤']
  ]],
  ['交易与记录',[
    ['sizeOpen','交易计划','仓位计算器、买入数量、风险收益区域'],
    ['paperOpen','模拟盘','模拟买卖、委托、模拟持仓'],
    ['simLog','模拟盘交易日志','模拟成交、模拟盈亏日历与收益统计'],
    ['positionsOpen','持仓中心','资产分布、持仓占比、浮动盈亏'],
    ['journalOpen','交易日志','记录成交、持仓、月度和策略收益分析'],

  ]],
  ['指标与公式',[
    ['settings','指标中心','添加指标、参数、主图和副图'],
    ['formula','公式编辑器','编辑公式、导入 TXT / TDX、识别 TN6'],
    ['rulesButton','信号设置','金叉死叉、MACD 零轴、收盘确认'],
    ['markButton','信号样式','金叉死叉、公式信号、独立符号与颜色'],
    ['paneMenu','副图管理','显示、隐藏或调整副图'],
    ['quickCombos','指标组合','保存和切换常用指标组合']
  ]],
  ['自选与数据',[
    ['wcOpen','自选股中心','行情列表、最大化、多列排序、批量分组与预警'],
    ['manageGroups','自选分组','新建分组、管理自选股'],
    ['columns','自选列设置','调整列表字段和显示顺序'],
    ['upload','导入日线 CSV','打开本地历史行情文件']
  ]],
  ['图表工具',[
    ['replay','K 线回放','从历史日期逐根播放'],
    ['objects','画线管理','形态识别、复制与编辑图表画线'],
    ['preferencesOpen','设置中心','主题、工作台、数据源、通知、AI 模型、备份与教程'],
    ['appearanceBtn','图表外观','主题、配色和涨跌颜色'],
    ['windowsOpen','独立窗口','多窗口 / 多显示器 · K 线投屏、自选行情、市场概览和模拟盘监视'],
    ['fullView','切换全屏','全屏查看或退出全屏'],
    ['sideToggle','切换自选栏','展开或收起自选列表'],
    ['feedSummary','行情数据源',chinaMarket?'东方财富 / 腾讯 / 新浪优先级与故障回退':'富途 OpenD、Yahoo Finance、连接检测'],
    ['deskOpen','自定义工作台','左右停靠、分屏、快捷键、本地数据管理与备份恢复 · Alt+L'],
    ['keyboardSettings','键盘看盘','自定义 K 线周期、导航与常用面板快捷键'],
    ['chartZoom','十字放大镜','放大光标附近的 K 线'],
    ['chartEvents','日线事件','区间高低点、财报、除息与拆股'],
    ['chartPng','导出图表 PNG','保存当前图表图片'],
    ['resetSplit','重置比例','恢复图表分区比例']
  ]]
 ]

 const nav=$('#featureNav'),storageKey='watchdesk.favoriteFeatures'
 let categoryFilter='',saved=[]
 try{const v=JSON.parse(localStorage.getItem(storageKey));if(Array.isArray(v))saved=v}catch{}
 const favorites=new Set(saved)
 $('#cnMarket').onclick=()=>alert('行情中心未加载，请重启 WatchDesk 服务后刷新页面。')
 const available=id=>chinaMarket||!['reviewOpen','pulseOpen'].includes(id)
 const titles=new Map(groups.flatMap(([,entries])=>entries.filter(([id])=>available(id)).map(([id,title])=>[id,title])))
 const shortcutKey='watchdesk.shortcuts.v1',bar=$('#deskShortcuts'),strip=$('#shortcutList'),editor=$('#shortcutEditor')
 const display=$('#showShortcuts'),mode=$('#shortcutMode'),order=$('#shortcutOrder'),message=$('#shortcutMessage')
 let shortcuts=[],dragId=''
 display.checked=true
 try{
   const value=JSON.parse(localStorage.getItem(shortcutKey))
   if(Array.isArray(value?.ids)){
     shortcuts=[...new Set(value.ids)].filter(id=>titles.has(id))
     display.checked=value.visible!==false
   }
 }catch{}
 function glyph(d){
   const ns='http://www.w3.org/2000/svg',icon=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path')
   icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true')
   path.setAttribute('d',d);icon.append(path)
   return icon
 }
 function saveBar(text){
   message.textContent=text
   try{localStorage.setItem(shortcutKey,JSON.stringify({ids:shortcuts,visible:display.checked}))}
   catch{message.textContent='本次更改仅在当前页面生效，无法保存到浏览器。'}
   drawBar()
 }
 function move(id,to,container){
   const from=shortcuts.indexOf(id)
   if(from<0||to<0||to>=shortcuts.length||to===from)return
   shortcuts.splice(from,1);shortcuts.splice(to,0,id)
   saveBar(titles.get(id)+' 已移到第 '+(to+1)+' 位')
   container.querySelectorAll('[data-shortcut]')[to].focus()
 }
 function reorder(button,id,container){
   button.dataset.shortcut=id
   button.draggable=true
   button.onkeydown=e=>{
     if(!e.altKey||!['ArrowLeft','ArrowRight'].includes(e.key))return
     e.preventDefault();e.stopPropagation()
     move(id,shortcuts.indexOf(id)+(e.key==='ArrowLeft'?-1:1),container)
   }
   button.ondragstart=e=>{
     dragId=id;e.dataTransfer.effectAllowed='move'
     e.dataTransfer.setData('text/plain',titles.get(id))
   }
   button.ondragover=e=>{
     if(!dragId)return
     e.preventDefault();button.classList.toggle('shortcutDrop',id!==dragId)
   }
   button.ondragleave=()=>button.classList.remove('shortcutDrop')
   button.ondragend=()=>{dragId='';button.classList.remove('shortcutDrop')}
   button.ondrop=e=>{
     if(!dragId)return
     e.preventDefault();button.classList.remove('shortcutDrop')
     const source=dragId;dragId='';move(source,shortcuts.indexOf(id),container)
   }
 }
 function setPin(id){
   const added=!shortcuts.includes(id)
   if(added){shortcuts.push(id);display.checked=true}
   else shortcuts=shortcuts.filter(key=>key!==id)
   saveBar((added?'已固定 · ':'已取消固定 · ')+titles.get(id))
   for(const b of items.querySelectorAll('.featurePin'))updatePin(b,b.dataset.pin)
 }
 function updatePin(b,id){
   const selected=shortcuts.includes(id)
   b.title=(selected?'取消固定':'固定到快捷栏')+' · '+titles.get(id)
   b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(selected))
 }
 const syncDisabled=()=>{
   for(const b of strip.children)b.disabled=!!document.getElementById(b.dataset.shortcut).disabled
 }
 const disabledObserver=new MutationObserver(syncDisabled)
 const left=$('#shortcutLeft'),right=$('#shortcutRight')
 function overflow(){
   const available=strip.clientWidth+(left.hidden?0:left.offsetWidth+right.offsetWidth+12)
   const fits=!strip.clientWidth||strip.scrollWidth<=available+1
   left.hidden=right.hidden=fits
   left.disabled=strip.scrollLeft<1
   right.disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-1
 }
 left.onclick=()=>strip.scrollBy({left:-strip.clientWidth*.8})
 right.onclick=()=>strip.scrollBy({left:strip.clientWidth*.8})
 strip.onscroll=overflow
 new ResizeObserver(overflow).observe(strip)
 function drawBar(){
   disabledObserver.disconnect()
   bar.hidden=!display.checked||!shortcuts.length
   mode.textContent='快捷栏'+(shortcuts.length?' · '+shortcuts.length:'')
   display.disabled=!shortcuts.length
   if($('#shortcutEmptyHint'))$('#shortcutEmptyHint').hidden=shortcuts.length>0
   strip.replaceChildren();order.replaceChildren()
   for(const id of shortcuts){
     const label=titles.get(id),target=document.getElementById(id)
     const b=document.createElement('button')
     b.append(glyph(icons[id]),label)
     b.title=label+' · 拖动排序，或按 Alt + ← / →'
     b.onclick=()=>target.click()
     reorder(b,id,strip);strip.append(b)
     disabledObserver.observe(target,{attributes:true,attributeFilter:['disabled']})
     const chip=document.createElement('div'),handle=document.createElement('button'),remove=document.createElement('button')
     handle.textContent=label;handle.title='拖动排序，或按 Alt + ← / →'
     reorder(handle,id,order)
     remove.textContent='×';remove.setAttribute('aria-label','取消固定 '+label)
     remove.onclick=()=>{
       const i=shortcuts.indexOf(id);setPin(id)
       const next=order.children[Math.min(i,order.children.length-1)]
       if(next)next.lastChild.focus();else mode.focus()
     }
     chip.append(handle,remove);order.append(chip)
   }
   syncDisabled();overflow()
 }
 globalThis.deskPersonal={
   snapshot:()=>({modules:moduleState,ids:[...shortcuts],visible:display.checked}),
   apply(value){
     if(!Array.isArray(value?.ids))return
     shortcuts=[...new Set(value.ids)].filter(id=>titles.has(id))
     display.checked=value.visible!==false
     saveBar('')
     applyModules(value.modules)
   }
 }
 const moduleNames={...(chinaMarket?{cnBook:'五档盘口'}:{}),dataInfo:'数据与时段说明',eventBox:'近期信号'}
 const baseModules=Object.keys(moduleNames).map(id=>({id,visible:true}))
 let moduleState
 function applyModules(items){
   const ids=new Set(Object.keys(moduleNames))
   moduleState=(Array.isArray(items)?items:[]).filter(x=>ids.delete(x?.id)).map(x=>({id:x.id,visible:x.visible!==false}))
   for(const id of ids)moduleState.push({id,visible:true})
   const rows=$('#moduleRows')
   rows.replaceChildren()
   moduleState.forEach(({id,visible},i)=>{
     const target=document.getElementById(id)
     target.parentNode.append(target)
     target.classList.toggle('moduleOff',!visible)
     const row=document.createElement('div'),label=document.createElement('label'),check=document.createElement('input')
     check.type='checkbox';check.checked=visible
     check.onchange=()=>{moduleState[i].visible=check.checked;applyModules(moduleState);rows.children[i].querySelector('input').focus()}
     label.append(check,moduleNames[id]);row.append(label)
     for(const d of [-1,1]){
       const b=document.createElement('button')
       b.textContent=d<0?'↑':'↓';b.disabled=!moduleState[i+d]
       b.setAttribute('aria-label',(d<0?'上移':'下移')+moduleNames[id])
       b.onclick=()=>{
         moduleState.splice(i+d,0,...moduleState.splice(i,1))
         applyModules(moduleState)
         rows.children[i+d].querySelector('input').focus()
       }
       row.append(b)
     }
     rows.append(row)
   })
   try{localStorage.setItem('watchdesk.modules',JSON.stringify(moduleState))}catch{$('#deskMsg').textContent='模块设置仅本次有效'}
 }
 let storedModules
 try{storedModules=JSON.parse(localStorage.getItem('watchdesk.modules'))}catch{}
 applyModules(storedModules)
 $('#moduleReset').onclick=()=>applyModules(baseModules)
 $('#pinSettings').onclick=()=>{$('#deskPanel').close();$('#editShortcuts').click()}
 function editBar(on){
   editor.hidden=!on;mode.setAttribute('aria-expanded',String(on))
   message.textContent=''
 }
 display.onchange=()=>saveBar(display.checked?'快捷栏已显示':'快捷栏已收起')
 mode.onclick=()=>editBar(editor.hidden)
 $('#hideShortcuts').onclick=()=>{display.checked=false;saveBar('');$('#featuresBtn').focus()}
 $('#editShortcuts').onclick=()=>{open();editBar(true)}
 drawBar()
 const alias={alarmBtn:'条件预警 股价提醒',formula:'公式管理 导入指标',paperOpen:'虚拟炒股 模拟交易',labOpen:'选股器 筛选股票',settings:'技术指标 均线',manageGroups:'收藏 股票池'}
 const index=new Map()
 for(const [category,entries] of groups){
   for(const [id,title,desc] of entries){
     index.set(id,[wdSearchTerms(title),wdSearchTerms(desc+' '+(alias[id]||'')),wdSearchTerms(category)])
   }
 }
 function searchGroups(q){
   if(!q)return groups
   const ranks=new Map()
   for(const [id,[name,detail,category]] of index){
     if(!available(id))continue
     const rank=name.includes(q)?0:wdMatches(name,q)?1:wdMatches(detail,q)?2:wdMatches(category,q)?3:null
     if(rank!==null)ranks.set(id,rank)
   }
   const rank=entry=>ranks.get(entry[0])
   return groups.map(([category,entries])=>[category,entries.filter(([id])=>ranks.has(id)).sort((a,b)=>rank(a)-rank(b))])
     .filter(([,entries])=>entries.length).sort((a,b)=>rank(a[1][0])-rank(b[1][0]))
 }
 for(const label of ['', '我的常用',...groups.map(g=>g[0])]){
   const tab=document.createElement('button')
   tab.textContent=label||'全部';tab.dataset.category=label
   tab.onclick=()=>{categoryFilter=label;query.value='';render();items.scrollTop=0}
   nav.append(tab)
 }
 const tiles=new Map()
 function createTile(id,title,desc,category){
   const btn=document.createElement('button'),label=document.createElement('strong'),hint=document.createElement('small')
   const icon=glyph(icons[id])
   label.append(icon,title);hint.textContent=desc;btn.append(label,hint)
   btn.dataset.target=id
   btn.onclick=()=>{
     if(locate.getAttribute('aria-pressed')==='true'){
       const anchor=document.getElementById(id)
       if(anchor.offsetWidth&&!anchor.closest('dialog')){
         dialog.close()
         window.showDeskGuide(anchor,title,anchor.closest('header')?'顶部导航':anchor.closest('aside')?'右侧自选栏':'图表工作区')
       }else{
         query.value=title;render()
         const target=items.querySelector('[data-target="'+id+'"]')
         toggle(false)
         target?.focus()
         if(target)target.querySelector('small').textContent='全部功能 › '+category+' › 点击打开'
       }
     }else{dialog.close();$('#'+id).click()}
   }
   const tile=document.createElement('div'),pin=document.createElement('button')
   tile.className='featureTile';pin.className='featureStar'
   function updateStar(){
     const on=favorites.has(id)
     pin.setAttribute('aria-pressed',String(on))
     pin.title=(on?'取消常用 · ':'加入常用 · ')+title
     pin.setAttribute('aria-label',pin.title)
     pin.textContent=on?'★':'☆'
   }
   pin.onclick=()=>{
     if(favorites.has(id))favorites.delete(id);else favorites.add(id)
     try{localStorage.setItem(storageKey,JSON.stringify([...favorites]))}catch{}
     if(categoryFilter==='我的常用'&&!query.value.trim()){render();nav.children[1].focus()}
     else updateStar()
   }
   const tack=document.createElement('button')
   tack.className='featurePin';tack.dataset.pin=id
   tack.append(glyph('M9 3h10l-2 3v6l3 3H8l3-3V6zM14 15v6'))
   tack.onclick=()=>setPin(id)
   tile.append(btn,pin,tack)
   function refreshTile(){
     btn.disabled=document.getElementById(id).disabled
     if(hint.textContent!==desc)hint.textContent=desc
     if(pin.getAttribute('aria-pressed')!==String(favorites.has(id)))updateStar()
     if(tack.getAttribute('aria-pressed')!==String(shortcuts.includes(id)))updatePin(tack,id)
   }
   return {tile,refreshTile}
 }
 function render(){
   const term=wdSearchKey(query.value)
   items.replaceChildren()
   for(const tab of nav.children)tab.setAttribute('aria-pressed',String(tab.dataset.category===(term?'':categoryFilter)))
   for(const [category,entries] of searchGroups(term)){
     if(!term&&categoryFilter&&categoryFilter!=='我的常用'&&category!==categoryFilter)continue
     const group=document.createElement('div')
     for(const [id,title,desc] of entries){
       if(!available(id))continue
       if(!term&&categoryFilter==='我的常用'&&!favorites.has(id))continue

       if(!tiles.has(id))tiles.set(id,createTile(id,title,desc,category))
       const card=tiles.get(id)
       card.refreshTile()
       group.append(card.tile)
     }
     if(group.childElementCount){
       const heading=document.createElement('h4')
       heading.textContent=category;items.append(heading,group)
     }
   }
   if(!items.childElementCount)items.textContent=!term&&categoryFilter==='我的常用'?'点击功能右上角的 ☆，把常用工具放到这里。':'未找到功能，试试「选股」「预警」或「画线」'
 }
 const locate=$('#locateMode')
 function toggle(on){
   locate.setAttribute('aria-pressed',String(on))
   locate.textContent=on?'定位中 · 选择功能':'定位入口'
 }
 locate.onclick=()=>{toggle(locate.getAttribute('aria-pressed')!=='true');render()}
 function open(){
   if(replay||document.querySelector('dialog[open]'))return
   toggle(false);editBar(false)
   categoryFilter='';query.value='';render();dialog.showModal();dialog.scrollTop=items.scrollTop=0;query.focus()
 }
 $('#featuresBtn').onclick=$('#focusTools').onclick=open
 $('#featuresClose').onclick=()=>dialog.close()
 query.oninput=()=>{categoryFilter='';render();items.scrollTop=0}
 query.onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing){e.preventDefault();items.querySelector('button[data-target]:enabled')?.click()}
 }
 document.addEventListener('keydown',e=>{
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!e.isComposing&&!replay&&!document.querySelector('dialog[open]')){
     e.preventDefault();open()
   }
 })
})()
}

;(()=>{
 if(typeof document==='undefined')return
 const el=id=>document.getElementById(id)
 const modal=el('tour'),card=el('tourCard'),ring=el('tourRing'),key='watchdesk.guide.1'
 const steps=[
   [null,'用 30 秒认识工作台','跟着高亮区域，找到看盘、选股和预警入口。随时可以跳过，点顶部「帮助」就能重看。'],
   ['finder','从一只股票开始','左侧切换市场，在搜索框输入代码或名称。'+(chinaMarket?'也可以输入拼音首字母。':'例如输入 AAPL。')],
   ['groupbar','管理自选股','在右侧切换分组，点股票即可换图。点自选标题旁的放大镜，按名称或代码筛选本组股票。'],
   ['chartToolbar','在图表上方做分析','左侧切换分钟、日线和周月线。用指标中心叠加指标，或从公式编辑器导入通达信公式。'],
   ['labOpen','从选股到预警','打开选股，选择策略库中的条件，扫描后可查看记录。'+(chinaMarket?'给命中结果批量设置提醒，':'设置价格或交叉提醒，')+'在旁边的预警中管理。'],
   ['featuresBtn','随时找回功能','按 Alt + L 调整侧栏模块和快捷键，按 ? 打开快捷键教程。按 Ctrl + K 搜索功能。点 ☆ 收藏，点图钉固定到工作台。开启「定位入口」可以找到原来的按钮。']
 ]
 let index=0,single=null
 // Each feature shares the spotlight, but owns its completion flag.
 const guides={
   paperDock:['模拟盘','ptBar','ptSummary',[
     ['ptSides','先选买入或卖出','右侧显示当前股票，切换股票后请重新核对名称。模拟盘仅作练习，不会发送真实订单。'],
     ['ptKinds','选择成交方式','限价单需要填写价格，市价单依赖有效报价。收盘价练习可按软件显示的日线收盘价模拟成交。'],
     ['ptQty','填写股数','输入数量或使用下方的仓位比例。卖出时注意可卖数量，已冻结的股份不能重复卖出。'],
     ['ptSend','核对后再提交','检查方向、价格、数量和预计费用。提交后去底部的委托页查看状态，未成交的委托可以撤销。'],
     ['ptAccount','查看持仓与收益','展开下方模拟盘查看持仓、委托和成交。模拟账户中心展示资产与收益，模拟日志和真实交易日志分开保存。']
   ]],
   alarmDialog:['预警中心','alarmTitle','closeAlarm',[
     ['alarmScope','选择监测范围','可监测当前股票、分组、全部自选或手动多选。先确认选中的股票数量。'],
     ['kind','设置触发条件','选择价格上穿、下穿、均线交叉或公式条件。再填写目标价或参数，核对监测周期。'],
     ['desktopToggle','选择提醒方式','需要系统通知时，在这里开启并授权。可先点击下方的「测试提醒」确认效果，测试不会创建规则。'],
     ['addAlarm','添加并检查预警','确认条件后点击「添加预警」。保持软件运行并确保行情可用，才能持续监测。'],
     ['alarmTabs','管理已有规则','在「我的预警」查看或暂停规则，在「最近触发」核对触发时间和股票。']
   ]],
   indicatorDialog:['指标中心','hubQuery','hubClose',[
     ['hubViews','指标库与组合','在指标库里搜索或添加指标。切到指标组合，可套用预设或保存当前图表。'],
     ['hubResults','选择主图或副图指标','按位置筛选，点击列表中的指标查看说明和参数。星标可以收藏常用指标。'],
     ['hubTarget','调整参数与位置','选择绘制位置，按需更改周期、颜色和线宽。'],
     ['hubApply','应用到图表','确认参数后点击这里。以后从「已添加」查看、调整或移除指标。']
   ]],
   editor:['公式编辑器','codeTitle','closeEditor',[
     ['importText','导入或编写公式','从本机选择公式文件，也可以在代码区直接输入通达信公式。'],
     ['pane','选择显示位置','价格均线等可放在主图，振荡指标可放在副图。叠加管理可以查看已有主图公式。'],
     ['codeBox','编辑与校验','输入公式后查看下方的校验提示。Ctrl + 空格可补全，长公式可在代码区滚动。'],
     ['edChart','核对实时预览','检查预览图和输出值。预览不会修改当前图表。'],
     ['apply','应用或保存','确认后点击「应用公式」或按 Ctrl + Enter。需要复用时，在指标库中命名并保存。']
   ]],
   lab:['选股与回测','labHeading','labClose',[
     ['labTabs','选择研究方式','条件选股用于筛选股票，组合选股可搭配多个条件，策略回测用于查看历史表现。'],
     ['strategy','选择策略模板','从模板开始，按需编辑下方条件。选股页还可用 AI 生成日线条件，应用前请核对公式。'],
     ['labRun','运行并检查结果','先核对扫描范围或回测参数，再点击这里。查看结果时留意数据日期和未成功计算的股票。']
   ]],
   journal:['交易日志','journalTitle','jClose',[
     ['jNew','手动记录成交','在这里填写股票、方向、成交价、数量和费用。真实日志和模拟盘日志彼此独立。'],
     ['jSymbol','按股票和月份筛选','选择股票和时间范围，查看对应的交易记录。选择全部时间可回到完整记录。'],
     ['jTabs','查看统计与复盘','切换不同页面查看持仓和交易表现。请定期用顶部的备份功能保存日志。']
   ]]
 }
 const seen=new Set()
 let feature=null,restoreScroll=[]
 function guideKey(id){return 'watchdesk.featureGuide.1.'+id}
 function remember(id){
   seen.add(id)
   try{window.localStorage.setItem(guideKey(id),'seen')}catch{}
 }
 function teachFeature(id,manual=false){
   const host=el(id),[name,anchor,,items]=guides[id]
   if(modal.open||!visible(host)||host.classList.contains('paperMode'))return
   if(!manual){
     if(id==='alarmDialog'&&!visible(el('kind')))return
     if(seen.has(id))return
     try{if(window.localStorage.getItem(guideKey(id))==='seen')return}catch{}
   }
   if(id==='paperDock'&&document.querySelector('dialog[open]'))return
   if(id==='paperDock'&&manual&&!visible(el('ptSides'))){
     if(document.body.classList.contains('sideOff'))el('sideToggle').click()
     el('ptTrade').click()
   }
   const list=items.filter(([target])=>visible(el(target)))
   if(!list.length)return
   if(id==='alarmDialog'&&!visible(el('kind')))list.unshift(['alarmTabs','从新建预警开始','切换到「新建预警」设置条件。打开新建页后可点击问号查看完整步骤。'])
   const containers=new Set()
   for(const [target] of list){
     for(let n=el(target).parentElement;n&&n!==document.body;n=n.parentElement){
       if(n.scrollHeight>n.clientHeight||n.scrollWidth>n.clientWidth)containers.add(n)
     }
   }
   restoreScroll=[...containers].map(n=>[n,n.scrollTop,n.scrollLeft])
   feature={id,name,anchor,list:[null,...list]}
   single=null;index=1
   modal.showModal()
   render()
   el('tourNext').focus({preventScroll:true})
 }
 for(const [id,[name,,before]] of Object.entries(guides)){
   const host=el(id),close=el(before)
   if(!host||!close)continue
   const help=document.createElement('button')
   help.type='button';help.className='featureHelp';help.textContent='?'
   help.title='重看'+name+'教程';help.setAttribute('aria-label',help.title)
   help.onclick=()=>teachFeature(id,true)
   close.before(help)
   if(id==='paperDock'){
     host.addEventListener('paperactivated',()=>teachFeature(id))
     el('ptTrade').addEventListener('click',()=>queueMicrotask(()=>teachFeature(id)))
   }else{
     const opened=new MutationObserver(()=>{if(host.open)teachFeature(id)})
     opened.observe(host,{attributes:true,attributeFilter:['open']})
     if(id==='alarmDialog')opened.observe(el('alarmCreate'),{attributes:true,attributeFilter:['hidden']})
   }
 }
 function currentStep(){return single||feature?.list[index]||steps[index]}
 const observer=new ResizeObserver(place)
 const visible=node=>node&&node.offsetWidth&&node.offsetHeight
 function place(){
   if(!modal.open)return
   let [id,,desc]=currentStep()
   let target=typeof id==='string'?el(id):id
   if(feature&&!visible(target))target=el(feature.anchor)
   else if(id&&!visible(target)){
     if(id==='groupbar'&&visible(el('sideToggle'))){
       target=el('sideToggle');desc='点击图表边缘的箭头展开自选栏，再切换分组或查看股票。'
     }else{
       target=visible(el('featuresBtn'))?el('featuresBtn'):el('focusTools')
       desc='当前布局已收起此入口。打开全部功能或按 Ctrl + K 搜索。'
     }
   }
   if(el('tourText').textContent!==desc)el('tourText').textContent=desc
   ring.hidden=!visible(target)
   let x=(innerWidth-card.offsetWidth)/2,y=(innerHeight-card.offsetHeight)/2
   if(!ring.hidden){
     const r=target.getBoundingClientRect()
     Object.assign(ring.style,{left:r.left-3+'px',top:r.top-3+'px',width:r.width+6+'px',height:r.height+6+'px'})
     x=r.left+r.width/2-card.offsetWidth/2
     y=r.bottom+16
     if(y+card.offsetHeight>innerHeight-10)y=r.top-card.offsetHeight-16
   }
   card.style.left=Math.max(10,Math.min(x,innerWidth-card.offsetWidth-10))+'px'
   card.style.top=Math.max(10,Math.min(y,innerHeight-card.offsetHeight-10))+'px'
 }
 function render(){
   const [id,title]=currentStep()
   const total=(feature?.list||steps).length-1
   el('tourMap').toggleAttribute('hidden',!!single||index!==0)
   el('tourTitle').textContent=title
   el('tourProgress').textContent=single?'入口位置':index?(feature?.name||'工作台导览')+'  ·  '+index+' / '+total:'观澜  /  WatchDesk'
   el('tourDots').replaceChildren()
   if(index&&!single)for(let i=1;i<=total;i++){
     const dot=document.createElement('i')
     dot.classList.toggle('active',i===index);el('tourDots').append(dot)
   }
   el('welcomeColors').hidden=el('kgFromTour').hidden=!!single||index!==0
   el('tourPrev').hidden=!!single||index===0
   el('tourPrev').disabled=index<2
   el('tourSkip').textContent=single?'关闭':'跳过'
   el('tourNext').textContent=single?'打开功能':index===total?'完成':index?'下一步':'开始了解'
   observer.disconnect()
   if(feature)el(id).scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
   for(const n of [card,el('finder'),el('chartToolbar'),el('watchSidebar'),typeof id==='string'?el(id):id])if(n)observer.observe(n)
   place()
 }
 function start(one=null){
   if(document.querySelector('dialog[open]'))return
   single=one;index=0
   modal.showModal();render()
 }
 window.showDeskGuide=(node,title,path)=>start([node,title,path+' › '+(node.textContent.trim()||title)])
 el('guideOpen').onclick=()=>start()
 el('tourPrev').onclick=()=>{index--;render();if(index===1)el('tourNext').focus()}
 el('tourSkip').onclick=()=>modal.close()
 el('tourNext').onclick=()=>{
   if(single){const node=single[0];modal.close();node.click()}
   else if(index===(feature?.list||steps).length-1)modal.close()
   else{index++;render()}
 }
 modal.addEventListener('cancel',e=>e.preventDefault())
 modal.addEventListener('close',()=>{
   observer.disconnect()
   if(feature){
     remember(feature.id)
     for(const [node,top,left] of restoreScroll)node.scrollTo(left,top)
     feature=null;restoreScroll=[]
   }else if(!single)try{window.localStorage.setItem(key,'seen')}catch{}
 })
 window.addEventListener('resize',place)
 function offerGuide(){
   try{if(!replayGuide&&window.localStorage.getItem(key)==='seen')return}catch{}
   const busy=document.querySelector('dialog[open]')
   if(busy){
     if(busy!==modal)busy.addEventListener('close',offerGuide,{once:true})
     return
   }
   start()
 }
 document.addEventListener('DOMContentLoaded',offerGuide,{once:true})
})()

;(()=>{
 if(typeof document==='undefined')return
 const panel=$('#keyPanel'),status=$('#keyStatus'),storage='watchdesk.keys.1'
 function step(delta){
   const rows=[...document.querySelectorAll('#list .row:not([hidden])')]
   if(!rows.length)return
   const i=rows.findIndex(r=>r.classList.contains('active'))
   const row=rows[i<0?(delta>0?0:rows.length-1):(i+delta+rows.length)%rows.length]
   row.click()
   $('#list .active')?.scrollIntoView({block:'nearest'})
 }
 const actions=[
   ['prev','上一只','ArrowUp',()=>step(-1)],['next','下一只','ArrowDown',()=>step(1)],
   ['search','搜索股票','S',()=>$('#query').select()],
   ...['1','5','15','30','60','D','W','M'].map((value,i)=>['period'+value,({D:'日线',W:'周线',M:'月线'})[value]||value+' 分钟',['1','2','3','4','5','D','W','M'][i],()=>{
     const b=$('[data-mode="'+value+'"]')
     if(b?.getClientRects().length)b.click()
   }]),
   ...[['labOpen','选股','F'],['alarmBtn','预警','A'],['formula','公式编辑器','E'],['sideToggle','切换自选栏','B'],['fullView','切换全屏','Shift+F'],['feedSummary','数据源','Shift+S']].map(([id,title,k])=>[id,title,k,()=>document.getElementById(id).click()])
 ]
 const defaults=Object.fromEntries(actions.map(([id,,k])=>[id,k]))
 let bindings=defaults,draft,record=''
 const keyLabel=k=>k?.replace('ArrowUp','↑').replace('ArrowDown','↓').replace('ArrowLeft','←').replace('ArrowRight','→')||'未设置'
 const valid=k=>typeof k==='string'&&/^(Shift\+)?([A-Z0-9]|Arrow(Up|Down|Right|Left))$/.test(k)
 try{
   const saved=JSON.parse(localStorage.getItem(storage))
   const keys=Object.keys(defaults).map(id=>saved?.[id]).filter(k=>k!=='')
   if(keys.every(valid)&&new Set(keys).size===keys.length)bindings=Object.fromEntries(Object.keys(defaults).map(id=>[id,saved[id]]))
 }catch{}
 function draw(){
   const sections=[
     ['图表导航',['prev','next','search']],
     ['K 线周期',['period1','period5','period15','period30','period60','periodD','periodW','periodM']],
     ['界面与面板',['labOpen','alarmBtn','formula','sideToggle','fullView','feedSummary']]
   ]
   const byId=new Map(actions.map(a=>[a[0],a]))
   const nodes=[]
   for(const [head,ids] of sections){
     const h=document.createElement('div')
     h.className='keyGroupHead';h.textContent=head
     nodes.push(h)
     for(const id of ids){
       const item=byId.get(id)
       if(!item)continue
       const [,label]=item
       const row=document.createElement('div'),button=document.createElement('button')
       button.textContent=record===id?'请按键…':keyLabel(draft[id])
       button.setAttribute('aria-label',label+' '+button.textContent)
       button.classList.toggle('on',record===id)
       button.onclick=()=>{record=id;status.textContent='';draw()}
       row.append(label,button)
       nodes.push(row)
     }
   }
   $('#keyRows').replaceChildren(...nodes)
   if(record)$('#keyRows .on').focus({preventScroll:true})
 }
 $('#keyboardSettings').onclick=()=>{draft={...bindings};record='';status.textContent='';draw();panel.showModal();$('#keyClose').focus({preventScroll:true})}
 $('#keyClose').onclick=()=>panel.close()
 const guide=$('#keyGuide'),feedback=$('#kgFeedback')
 const chapters=[
   ['找股票','在搜索框输入代码或名称。切换股票时会沿用当前自选分组、筛选和排序。',['search','prev','next']],
   ['看趋势','从月线、周线看整体趋势，再切回日线查看单日走势。',['periodM','periodW','periodD']],
   ['看分钟','联网股票可切换分钟周期。数字键使用键盘上方的数字行。',['period1','period5','period15','period30','period60']],
   ['做分析','从选股开始，查看指标公式，再为关注的股票设置预警。',['labOpen','formula','alarmBtn','feedSummary']],
   ['工作台','在「自定义工作台 → 键盘看盘」修改按键。输入文字、回放或打开弹窗时，看盘快捷键暂停。',['sideToggle','fullView','directory','workspace','tutorial']]
 ]
 const fixed={directory:'Ctrl+K',workspace:'Alt+L',tutorial:'Shift+/'}
 const labels=new Map([...actions.map(([id,label])=>[id,label]),['directory','全部功能'],['workspace','自定义工作台'],['tutorial','快捷键教程（?）']])
 let chapter=0,keys,practiced=new Set()
 const tabs=$('#kgTabs'),list=$('#kgList')
 function lesson(i){
   chapter=i
   const [,tip,ids]=chapters[i]
   for(const [n,b] of [...tabs.children].entries())b.setAttribute('aria-pressed',String(i===n))
   $('#kgTip').textContent=tip
   $('#kgPrev').disabled=!i
   $('#kgNext').textContent=i===chapters.length-1?'完成':'下一步'
   $('#kgProgress').textContent='已练习 '+practiced.size+' / '+Object.values(keys).filter(Boolean).length
   list.replaceChildren(...ids.map(id=>{
     const row=document.createElement('div'),name=document.createElement('span'),mark=document.createElement('b')
     name.textContent=labels.get(id)
     mark.textContent=practiced.has(id)?'✓':''
     if(mark.textContent)row.className='learned'
     row.append(mark,name)
     for(const part of keyLabel(keys[id]).split('+')){
       const k=document.createElement('kbd')
       k.textContent=part;row.append(k)
     }
     return row
   }))
   feedback.textContent=ids.some(id=>!keys[id])?'未设置的功能可在「工作台 → 键盘看盘」绑定，练习时可跳过。':'试按上面的快捷键。练习不会切换股票或打开工具。'
 }
 chapters.forEach(([title],i)=>{
   const b=document.createElement('button')
   b.textContent=title;b.onclick=()=>lesson(i);tabs.append(b)
 })
 function teach(){
   keys={...bindings,...fixed}
   practiced.clear();lesson(0);guide.showModal()
 }
 $('#kgFromTour').onclick=()=>{$('#tour').close();teach()}
 $('#kgFromSettings').onclick=()=>{record='';draw();teach();feedback.textContent='按已保存的快捷键练习。未保存的改动会保留在设置中。'}
 $('#kgPrev').onclick=()=>lesson(chapter-1)
 $('#kgNext').onclick=()=>chapter===chapters.length-1?guide.close():lesson(chapter+1)
 $('#kgReset').onclick=()=>{practiced.clear();lesson(0)}
 $('#kgClose').onclick=()=>guide.close()
 document.addEventListener('keydown',e=>{
   if(e.isComposing||e.defaultPrevented)return
   const base=e.code.replace(/^(Key|Digit)/,'').replace(/^Slash$/,'/')
   const combo=(e.ctrlKey||e.metaKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+(e.shiftKey?'Shift+':'')+base
   if(!guide.open){
     if(combo===fixed.tutorial&&!e.repeat&&!replay&&!document.querySelector('dialog[open]')&&!e.target.closest('input,textarea,select,[contenteditable]')){
       e.preventDefault();teach()
     }
     return
   }
   if(!valid(base)&&base!=='/')return
   if((e.ctrlKey||e.metaKey||e.altKey)&&!Object.values(fixed).includes(combo))return
   e.preventDefault();e.stopImmediatePropagation()
   if(e.repeat)return
   const id=Object.keys(keys).find(id=>keys[id]===combo)
   if(!id){feedback.textContent='这个按键尚未绑定。试试列表里的按键。';return}
   const i=chapters.findIndex(([, ,ids])=>ids.includes(id))
   practiced.add(id);lesson(i)
   feedback.textContent='✓ '+keyLabel(combo)+' · '+labels.get(id)+(chapters[i][2].every(k=>!keys[k]||practiced.has(k))?'　本节已完成':'')
 },true)
 $('#keyReset').onclick=()=>{draft={...defaults};record='';status.textContent='保存后恢复默认按键';draw()}
 $('#keyApply').onclick=()=>{
   try{localStorage.setItem(storage,JSON.stringify(draft))}catch{status.textContent='保存失败，请检查本地存储';return}
   bindings=draft;panel.close()
 }
 document.addEventListener('keydown',e=>{
   if(e.defaultPrevented||e.repeat||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return
   const k=(e.shiftKey?'Shift+':'')+e.code.replace(/^(Key|Digit)/,'')
   if(panel.open&&record){
     if(!valid(k)&&!['Escape','Backspace'].includes(e.key))return
     e.preventDefault()
     const used=actions.find(([id])=>id!==record&&draft[id]===k)
     if(used){status.textContent='该键已用于「'+used[1]+'」，请先清除原绑定';return}
     if(e.key!=='Escape')draft[record]=e.key==='Backspace'?'':k
     record='';status.textContent='';draw();return
   }
   if(!valid(k)||replay||document.querySelector('dialog[open]')||e.target.closest('input,textarea,select,[contenteditable],[role="separator"],[role="slider"],#hits'))return
   const action=actions.find(([id])=>bindings[id]===k)
   if(action){e.preventDefault();action[3]()}
 })
})()

;(()=>{
 if(typeof document==='undefined')return
 const panel=$('#preferences'),nav=$('#prefNav'),pages=[...panel.querySelectorAll('.prefPage')]
 if(!chinaMarket){$('#dailyIntegrity').remove();$('#prefManual').remove()}
 const terms=new WeakMap()
 let cacheVisible=false
 panel.addEventListener('close',()=>{cacheVisible=false})
 const search=$('#prefSearch'),empty=$('#prefEmpty')
 let selected=0
 const aliases={appearanceBtn:'外观 颜色 涨跌色 红绿 夜间 深海蓝 石墨黑 浅色',deskOpen:'分屏 侧栏 布局',feedSummary:'行情源 切换数据源',keyboardSettings:'热键',qualityBtn:'分钟线 断线 缺柱',guideOpen:'新手引导 帮助'}
 function filter(){

   const q=wdSearchKey(search.value)
   let count=0
   pages.forEach((page,i)=>{
     const group=wdSearchTerms(page.getAttribute('aria-label'))
     let matched=false
     for(const item of page.querySelectorAll(':scope > button,:scope > .prefCard')){
       const words=[item.textContent,aliases[item.dataset.open]||'',item.dataset.search||''].join(' ')
       if(q&&terms.get(item)?.words!==words)terms.set(item,{words,index:wdSearchTerms(words)})
       item.hidden=!!q&&!wdMatches(group,q)&&!wdMatches(terms.get(item).index,q)
       matched||=!item.hidden
     }
     page.hidden=q?!matched:i!==selected
     if(!page.hidden)count++
     nav.children[i].setAttribute('aria-pressed',String(!q&&i===selected))
   })
   const visible=panel.open&&!$('#prefCache').hidden
   if(visible&&!cacheVisible)refreshCacheSettings()
   cacheVisible=visible
   empty.hidden=count!==0
   $('#prefContent').scrollTop=0
 }
 function show(index){
   selected=index
   search.value=''
   filter()
 }
 search.oninput=filter
 search.onkeydown=e=>{
   if(e.isComposing)return
   if(e.key==='Escape'&&search.value){e.preventDefault();show(selected)}
   if(e.key==='Enter'){
     e.preventDefault()
     const visible=pages.filter(p=>!p.hidden)
     if(visible.length)visible[0].querySelector(':scope > button:not([hidden],[disabled]),.prefCard:not([hidden]) :is(button,select):not([disabled])')?.focus()
   }
 }
 pages.forEach((page,i)=>{
   const b=document.createElement('button')
   b.textContent=page.getAttribute('aria-label')
   b.onclick=()=>show(i)
   nav.append(b)
 })
 show(0)
 function refresh(){
   const theme=[...$('#theme').options].find(o=>o.value===themeName)
   const palette=$('#prefPalette')
   palette.replaceChildren(theme?.text||themeName)
   for(const [label,color] of [['上涨',up],['下跌',down]]){
     const dot=document.createElement('i')
     dot.style.backgroundColor=color
     dot.title=color
     palette.append(dot,label)
   }
   const quickColors=$('#prefQuickColors')
   if(quickColors){
     quickColors.replaceChildren()
     for(const [label,color] of [['上涨',up],['下跌',down]]){
       const chip=document.createElement('span')
       const dot=document.createElement('i')
       dot.style.backgroundColor=color
       chip.append(dot,label+' '+color.toUpperCase())
       quickColors.append(chip)
     }
   }
   for(const btn of panel.querySelectorAll('[data-theme-pick]')){
     btn.setAttribute('aria-pressed',String(btn.dataset.themePick===themeName))
   }
   $('#prefMarket').textContent=chinaMarket?'A 股':'美股'
   $('#prefFeed').textContent=chinaMarket?'日线优先 '+(feedPrefs.day==='tencent'?'腾讯':'东方财富')+' · 快照优先 '+(feedPrefs.tick==='sina'?'新浪':'腾讯'):(useFutu?'富途 OpenD':'Yahoo Finance')
   const noChart=$('#qualityBtn').hidden
   $('#prefQuality').textContent=noChart?'查看在线行情时可用':'查看报价时间、连接状态及分钟线显示选项'
   $('#prefQuality').parentElement.disabled=noChart
   $('#prefAlarm').textContent=($('#alarmBtn').title||'管理规则与最近触发').replace(/^预警中心\s*[·・]\s*/,'')
   $('#prefVersion').textContent='观澜 WatchDesk '+$('.brandVer').textContent
   for(const button of panel.querySelectorAll('[data-open]:not([data-open="qualityBtn"])')){
     button.disabled=$('#'+button.dataset.open).disabled
   }
 }
 $('#preferencesOpen').onclick=()=>{
   refresh()
   panel.showModal()
   show(selected)
   search.focus()
 }
 $('#prefClose').onclick=()=>panel.close()
 function applyQuickAppearance(pref){
   setAppearance(pref)
   $('#theme').value=themeName;$('#rise').value=up;$('#fall').value=down
   try{localStorage.setItem('wd7.appearance',JSON.stringify({theme:themeName,up,down}))}catch{}
   recalculate();renderList();globalThis.paperDesk?.refreshAppearance?.();draw()
   refresh()
 }
 panel.addEventListener('click',e=>{
   const pick=e.target.closest('[data-theme-pick]')
   if(pick){applyQuickAppearance({theme:pick.dataset.themePick,up,down});return}
   if(e.target.closest('#prefSwapColors')){applyQuickAppearance({theme:themeName,up:down,down:up});return}
   const button=e.target.closest('[data-open]')
   if(!button)return
   const id=button.dataset.open
   if(['guideOpen','kgFromTour','editShortcuts'].includes(id))panel.close()
   $('#'+id).click()
   if(button.id==='prefBackup'&&$('#deskPanel').open)$('#deskBackup').open=true
 })
 document.addEventListener('close',e=>{
   if(panel.open&&e.target instanceof HTMLDialogElement)refresh()
 },true)
})()
