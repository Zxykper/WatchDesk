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
 if(typeof period!=='number')return data.findIndex(r=>r&&bucket(r.date)===bucket(day))
 for(let i=data.length-1;i>=0;i--){
   const d=data[i]?.date
   if(!d||!d.startsWith(day))continue
   if(date.length===10)return i
   const diff=Date.parse(date.replace(' ','T')+'Z')-Date.parse(d.replace(' ','T')+'Z')
   if(diff>=0&&diff<period*60000)return i
 }
 return -1
}
if(typeof document==='undefined'){module.exports={geometry,matchTime};return}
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
 if(k==='rsi')studyOptions()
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
function arrange(height,osc,panels,index){
 available=order.filter(k=>k==='vol'||(k==='rsi'?osc:panels.includes(k)))
 const visible=available.filter(k=>!['hide','close'].includes(state[k]))
 if(!visible.includes(large))large=null
 const layout=geometry(height,visible,state,large)
 const minHeight=125+visible.reduce((n,k)=>n+(state[k]==='fold'?26:62),0)
 $('#studio').style.setProperty('--paneMin',minHeight+'px')
 slots=layout.slots
 $('#paneMenu').textContent=layout.compact?'副图 · 已收起':'副图'
 $('#paneMenu').title=layout.compact?'双击主图放大或增加窗口高度以显示副图':'管理副图'
 for(const k of keys){
   const s=slots.find(s=>s.panel===k),{bar,legend,grip,fold,zoom}=controls[k]
   bar.hidden=legend.hidden=!s
   grip.hidden=!s||!!large||s.fold
   if(!s)continue
   bar.style.top=s.top+2+'px';grip.style.top=s.top-3+'px'
   fold.textContent=s.fold?'+':'−';zoom.textContent=large?'↙':'⛶'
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
const fields={symbol:'品种',live:'推送价',close:'日收',change:'日涨跌',spark:'走势'}
const cols=prefs.cols??={live:true,close:true,change:true,spark:false}
function score(s,k){
 const close=s.data.at(-1).c,base=s.data.at(-2)?.c
 return {symbol:s.name,live:ticks.get(s.name)?.price,close,change:base?(close/base-1)*100:null}[k]
}
function paintTick(cell,item,tick){
 if(!item||!tick)return
 const stale=Date.now()-tick.time>90000
 cell.style.color=stale?'#c48c37':contrast(tick.price>=item.data.at(-1).c?up:down)
 cell.title=etStamp(tick.time)+' ET · 较最近日线收盘'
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
function watch(){
 const header=$('#watchHead'),list=$('#list'),items=deskTools.listItems()
 const columns=Object.keys(fields).filter(k=>k==='symbol'||cols[k])
 header.replaceChildren();list.replaceChildren()
 $('#watchGrid').style.setProperty('--listMin',(80+63*(columns.length-1))+'px')
 $('#watchGrid').style.setProperty('--watchCols',columns.map(k=>k==='symbol'?'minmax(68px,1.15fr)':'minmax(62px,1fr)').join(' '))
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
   row.item=s;row.title=(s.title||s.name)+' · 日线截至 '+s.data.at(-1).date
   row.onclick=()=>choose(s)
   if(!prefs.sort)deskTools.makeDraggable(row,s)
   for(const k of columns){
     if(k==='spark'){row.append(spark(s));continue}
     const v=score(s,k),cell=node('span',k==='symbol'?v:v==null?'—':k==='change'?(v>0?'+':'')+fmt(v)+'%':fmt(v))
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
 resort()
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
 $('#sideToggle').textContent=prefs.sideOff?'展开自选':'收起自选'
}
$('#sideToggle').onclick=()=>{prefs.sideOff=!prefs.sideOff;save();side()}
side()
document.addEventListener('click',e=>{if(!e.target.closest('#moreTools summary'))$('#moreTools').open=false})
function events(){
 const list=$('#events'),filter=$('#eventFilter').value
 const markers=lines.filter(l=>l.kind==='signal')
 const matched=markers.filter(l=>!filter||l.text===filter)
 $('#eventBox').hidden=!markers.length
 list.replaceChildren()
 let date='',total=0
 for(let i=rows.length-1;i>=0&&total<12&&matched.length;i--){
   for(const l of matched){
     if(l.values[i]==null||total>=12)continue
     const stamp=rows[i].date,day=stamp.slice(0,10)
     if(day!==date){list.append(node('div',day,'eventDay'));date=day}
     const pane=l.panel,src=formulas[pane]
     const title=Object.values(examples).find(x=>x[1]===src)
     const labels=lines.filter(x=>x.panel===pane&&x.kind!=='signal'&&x.kind!=='stick').map(x=>x.label)
     const source=title===examples.cross?'MA5 / MA20':title===examples.macd?'MACD':title===examples.kdj?'KDJ':labels.slice(0,2).join(' / ')||'自定义'
     const b=node('button'),mark=node('span',(l.text==='金叉'?'▲ ':l.text==='死叉'?'▼ ':'')+l.text)
     mark.style.color=contrast(l.color)
     b.append(mark,node('span',source+' · '+paneName(pane)),node('time',stamp.slice(11)))
     b.title=stamp+' · '+source+' · '+paneName(pane)
     b.onclick=()=>{
       deskTools.zoomBoard(null)
       if(pane!=='main')reopen(pane)
       large=null
       end=Math.min(rows.length,Math.max(count,i+Math.ceil(count/2)))
       selectedSignal={date:stamp,pane,stock,mode}
       hover=null;draw()
       $('#plot').scrollIntoView({block:'nearest'})
       setTimeout(()=>{if(selectedSignal?.date===stamp){selectedSignal=null;draw()}},3500)
     }
     list.append(b);total++
   }
 }
 $('#emptyEvents').hidden=total>0
}
$('#eventFilter').onchange=events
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
globalThis.dashboard={watch,paintTick,events,highlight,arrange,reopen,matchTime}
renderList();events();draw()
})()
