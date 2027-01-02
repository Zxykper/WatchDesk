;(function(){
const HEADER_SAFE_TOP=52,EDGE_GAP=6,COLLAPSED_H=36
const DEFAULT_OPACITY=50,MIN_OPACITY=20,MAX_OPACITY=100
const DEFAULT_BOTTOM_H=216,MIN_BOTTOM_H=140,MAX_BOTTOM_H=440
const widgetMeta={
 miniK:{title:'迷你 K 线',dockable:false,sidebar:false,minW:260,minH:180,w:360,h:252,dx:28,dy:158},
 watch:{title:'自选行情',dockable:true,sidebar:true,minW:250,minH:220,w:320,h:420,dx:18,dy:160},
 cnBook:{title:'五档盘口',dockable:true,sidebar:true,cnOnly:true,minW:220,minH:210,w:276,h:436,dx:352,dy:160},
 eventBox:{title:'近期信号',dockable:true,sidebar:true,minW:240,minH:200,w:300,h:340,dx:642,dy:160},
 paper:{title:'模拟持仓',dockable:true,sidebar:false,minW:420,minH:210,w:620,h:280,dx:18,dy:594},
 ticket:{title:'模拟下单',dockable:true,sidebar:false,minW:268,minH:340,w:306,h:520,dx:-676,dy:160},
 alerts:{title:'行情预警',dockable:false,sidebar:false,minW:260,minH:220,w:330,h:360,dx:642,dy:196},
 keyboard:{title:'键盘看盘',dockable:false,sidebar:false,minW:270,minH:240,w:336,h:528,dx:-354,dy:160}
}
// Bounded slots keep persisted IDs stable and prevent unbounded canvas allocation.
const miniIds=Array.from({length:12},(_,i)=>i?'miniK'+(i+1):'miniK')
for(const id of miniIds.slice(1))widgetMeta[id]=widgetMeta.miniK
const isMini=id=>miniIds.includes(id)
function clamp(n,lo,hi){
 return hi<lo?lo:Math.max(lo,Math.min(hi,n))
}
function clampOpacity(v,fallback=DEFAULT_OPACITY){
 const n=Number(v)
 if(!Number.isFinite(n))return fallback
 return Math.round(clamp(n,MIN_OPACITY,MAX_OPACITY))
}
function clampBottomHeight(v,vh=900){
 const maxH=Math.max(MIN_BOTTOM_H,Math.min(MAX_BOTTOM_H,Math.round((Number(vh)||900)*0.48)))
 if(v==null||v==='')return Math.min(DEFAULT_BOTTOM_H,maxH)
 const n=Number(v)
 if(!Number.isFinite(n))return Math.min(DEFAULT_BOTTOM_H,maxH)
 return Math.round(clamp(n,MIN_BOTTOM_H,maxH))
}
function detectSnapZone(pointer,bounds){
 if(!pointer||!bounds||pointer.altKey)return ''
 const x=Number(pointer.x),y=Number(pointer.y)
 if(!Number.isFinite(x)||!Number.isFinite(y))return ''
 const edgeW=Number(bounds.edgeW)||56
 const edgeH=Number(bounds.edgeH)||56
 const chartLeft=Number(bounds.chartLeft)||0
 const chartRight=Number(bounds.chartRight)||0
 const chartTop=Number(bounds.chartTop)||HEADER_SAFE_TOP
 const chartBottom=Number(bounds.chartBottom)||0
 const footerTop=Number(bounds.footerTop)||chartBottom
 const sidebarRight=Number(bounds.sidebarRight)||chartRight
 // Short screens pass the full panel areas, so a finger can go all the way to the edge.
 const inV=y>=(Number(bounds.rightTop)||chartTop)&&y<=(Number(bounds.rightBottom)||footerTop-18)
 // Anywhere over the sidebar counts, from its top to its bottom and on either side of the chart.
 const side=bounds.hasSidebar&&bounds.sideRect
 if(side&&x>=side.left&&x<=side.right+10&&y>=side.top&&y<=side.bottom)return 'right'
 if(inV){
   if(bounds.hasSidebar&&x>=(side&&side.left>chartLeft?side.left:chartRight)-28&&x<=sidebarRight+10)return 'right'
   if(!bounds.hasSidebar&&bounds.dockLeft&&x>=chartLeft-16&&x<=chartLeft+edgeW)return 'right'
   if(!bounds.hasSidebar&&!bounds.dockLeft&&x>=chartRight-(bounds.edgeWide&&y<chartBottom-20?bounds.edgeWide:edgeW)&&x<=chartRight+16)return 'right'
 }
 const inH=x>=chartLeft&&x<=chartRight
 if(inH){
   const bottomY=Number(bounds.bottomTop)||(bounds.hasBottom?chartBottom-20:chartBottom-edgeH)
   if(y>=bottomY&&y<=(Number(bounds.bottomLimit)||footerTop+12))return 'bottom'
 }
 // A window pressed against the sidebar's screen edge docks wherever its title was grabbed.
 if(inV&&bounds.pushed)return 'right'
 return ''
}
function defaultWidgetRect(id,vp={width:1440,height:900}){
 const m=widgetMeta[id]||widgetMeta.watch
 const vw=Math.max(320,Number(vp?.width)||1440),vh=Math.max(240,Number(vp?.height)||900)
 const x=m.dx<0?vw+m.dx:m.dx
 return clampWidgetRect({x,y:m.dy,w:m.w,h:m.h},{width:vw,height:vh},m)
}
function clampWidgetRect(rect,vp={width:1440,height:900},limits={}){
 const vw=Math.max(320,Number(vp?.width)||1440),vh=Math.max(240,Number(vp?.height)||900)
 const minW=Math.min(limits.minW||220,vw-EDGE_GAP*2)
 const minH=Math.min(limits.minH||180,Math.max(120,vh-HEADER_SAFE_TOP-EDGE_GAP))
 const maxW=Math.max(minW,vw-EDGE_GAP*2)
 const maxH=Math.max(minH,vh-HEADER_SAFE_TOP-EDGE_GAP)
 const w=Math.round(clamp(Number(rect?.w)||limits.w||300,minW,maxW))
 const h=Math.round(clamp(Number(rect?.h)||limits.h||320,minH,maxH))
 const maxX=Math.max(EDGE_GAP,vw-w-EDGE_GAP)
 const maxY=Math.max(HEADER_SAFE_TOP,vh-COLLAPSED_H-EDGE_GAP)
 const x=Math.round(clamp(Number.isFinite(rect?.x)?rect.x:EDGE_GAP,EDGE_GAP,maxX))
 const y=Math.round(clamp(Number.isFinite(rect?.y)?rect.y:HEADER_SAFE_TOP,HEADER_SAFE_TOP,maxY))
 return {x,y,w,h}
}
function normalizeWidgets(raw,validIds,vp={width:1440,height:900}){
 const allowed=new Set(validIds||Object.keys(widgetMeta))
 const out={}
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return out
 let zSeq=1
 for(const id of allowed){
   const item=raw[id]
   if(!item||typeof item!=='object'||Array.isArray(item))continue
   const meta=widgetMeta[id]
   if(!meta)continue
   const base=defaultWidgetRect(id,vp)
   const rect=clampWidgetRect({
     x:Number.isFinite(item.x)?item.x:base.x,
     y:Number.isFinite(item.y)?item.y:base.y,
     w:Number.isFinite(item.w)?item.w:base.w,
     h:Number.isFinite(item.h)?item.h:base.h
   },vp,meta)
   const dockZone=item.dockZone==='right'||item.dockZone==='bottom'?item.dockZone:''
   out[id]={
     ...(isMini(id)?{study:['MA20','EMA20','VOL'].includes(item.study)?item.study:'',period:['time','30','60','120','W','M','1m','5m','15m'].includes(item.period)?item.period:'60',
       symbol:typeof item.symbol==='string'&&item.symbol.length<=80?item.symbol:''}:{}),
     floating:!!item.floating,
     collapsed:!!item.collapsed,
     closed:!!item.closed,
     dockZone:item.floating?'':dockZone,
     z:Number.isInteger(item.z)&&item.z>0?item.z:zSeq++,
     ...(item.opacity!=null&&Number.isFinite(Number(item.opacity))?{opacity:clampOpacity(item.opacity)}:{}),
     ...rect
   }
 }
 return out
}
if(typeof module!=='undefined'){module.exports={clampWidgetRect,clampOpacity,clampBottomHeight,detectSnapZone,normalizeWidgets,defaultWidgetRect,widgetMeta,DEFAULT_OPACITY,DEFAULT_BOTTOM_H};return}

const storageKey='watchdesk.widgets.v1'
const keyModeStorage='watchdesk.keyMode.v1'
const opacityStorage='watchdesk.widgetOpacity.v1'
const blurStorage='watchdesk.widgetBlur.v1'
const bottomHStorage='watchdesk.bottomDockH.v1'
const layer=document.querySelector('#widgetLayer')
const sidebar=document.querySelector('#watchSidebar')
const rightDock=document.querySelector('#wdRightDock')
const bottomDock=document.querySelector('#wdBottomDock')
const bottomTabs=document.querySelector('#wdBottomTabs')
const bottomCtrls=document.querySelector('#wdBottomCtrls')
const bottomBody=document.querySelector('#wdBottomBody')
const bottomGrip=document.querySelector('#wdBottomGrip')
const snapPreview=document.querySelector('#wdSnapPreview')
if(!layer||!sidebar)return

const cn=!!globalThis.chinaMarket
const availableIds=Object.keys(widgetMeta).filter(id=>!widgetMeta[id].cnOnly||cn)
const domIds={watch:'watchModule',cnBook:'cnBook',eventBox:'eventBox',paper:'paperDock',ticket:'ticket'}
const nativeRightIds=new Set(['watch','cnBook','eventBox','ticket'])
const anchors=new Map()
const shells=new Map()
let zTop=10
let keyMode=false
let globalOpacity=DEFAULT_OPACITY
let widgetBlur=true
let bottomHeight=DEFAULT_BOTTOM_H
let bottomActiveTab=''
let bottomFolded=false
let foldedForSidebar=false
let paperFoldedForSidebar=false
// Same range as shortWide in dashboard.js: the sidebar and an open bottom panel take turns.
const shortWide=window.matchMedia('(min-width:851px) and (max-width:1000px) and (max-height:640px)')
// Widest sidebar the stylesheet allows in that range.
const SHORT_SIDE_W=268
// Phones show the watchlist, order form and positions as full pages, never as docked or floating panels.
const phoneLayout=window.matchMedia('(max-width:720px)')
let state={}
let activeSnapZone=''
let draggingState=null

// Create stable anchor placeholders so docking restores exact original DOM positions.
for(const [id,domId] of Object.entries(domIds)){
 if(!availableIds.includes(id))continue
 const el=document.getElementById(domId)
 if(!el)continue
 const marker=document.createComment('wd-slot:'+id)
 el.parentNode.insertBefore(marker,el)
 anchors.set(id,{el,marker})
}

// The layout belongs to the sidebar, never to the movable panel nodes.
const sidePanels=['watch','cnBook','eventBox'].filter(id=>anchors.has(id))
const orderBook=anchors.get('cnBook')?.el
const signalPanel=anchors.get('eventBox').el
const initialBookOpen=orderBook?.open
let sidePrefs={},sideDrag=null,sideFrame=0
const splitters=new Map()
const foldSignal=document.createElement('button')
foldSignal.type='button'
foldSignal.className='wdSignalFold'
foldSignal.textContent='▸'
foldSignal.setAttribute('aria-label','折叠或展开近期信号')
foldSignal.title='折叠或展开近期信号'
signalPanel.querySelector('h3 .wdFloatBtn').before(foldSignal)

function loadSidePrefs(raw){
 endSideDrag(false)
 sidePrefs={signalsFolded:raw?.signalsFolded===true,ratios:{}}
 if(typeof raw?.bookOpen==='boolean')sidePrefs.bookOpen=raw.bookOpen
 // A two-pane layout should not overwrite a saved three-pane split.
 for(const ids of [['watch','cnBook'],['watch','eventBox'],['cnBook','eventBox'],sidePanels]){
   const key=ids.join('.'),values=raw?.ratios?.[key]
   if(ids.every(id=>Number.isFinite(values?.[id])&&values[id]>=0&&values[id]<=1)&&
      Math.abs(ids.reduce((sum,id)=>sum+values[id],0)-1)<.001)
     sidePrefs.ratios[key]=Object.fromEntries(ids.map(id=>[id,values[id]]))
 }
 restoreBook()
 queueSideLayout()
}
function restoreBook(){
 if(orderBook?.parentElement===sidebar&&!phoneLayout.matches)
   orderBook.open=sidePrefs.bookOpen??initialBookOpen
}
function queueSideLayout(){
 if(!sideFrame)sideFrame=requestAnimationFrame(layoutSide)
}
function layoutSide(){
 sideFrame=0
 const desktop=!phoneLayout.matches
 const visible=desktop?sidePanels.filter(id=>{
   const el=anchors.get(id).el
   return el.parentElement===sidebar&&!el.hidden&&getComputedStyle(el).display!=='none'
 }):[]
 const ids=visible.filter(id=>id==='watch'||(id==='cnBook'?orderBook.open:!sidePrefs.signalsFolded))
 const group=ids.join('.')
 if(sideDrag&&sideDrag.group!==group)endSideDrag(false)
 const weights=globalThis.cryptoMarket?null:sideDrag?.weights||sidePrefs.ratios[group]
 sidebar.classList.toggle('wdSignalsFolded',desktop&&sidePrefs.signalsFolded)
 foldSignal.setAttribute('aria-expanded',String(!sidePrefs.signalsFolded))
 sidebar.classList.toggle('wdSized',!!weights||ids.length===1&&ids[0]==='watch')
 const ordered=ids.slice().sort((a,b)=>anchors.get(a).el.compareDocumentPosition(anchors.get(b).el)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1)
 for(const [n,id] of sidePanels.entries()){
   if(ids.includes(id))sidebar.style.setProperty('--portion-'+id,String((weights?.[id]??1)*100))
   const grip=splitters.get(id)
   if(!grip)continue
   // The spot book between watchlist and signals is not a resizable side panel.
   if(globalThis.cryptoMarket||n>=ordered.length-1){grip.remove();continue}
   const upper=anchors.get(ordered[n]).el,below=anchors.get(ordered[n+1]).el
   if(upper.nextSibling!==grip)upper.after(grip)
   grip.setAttribute('aria-controls',upper.id+' '+below.id)
   grip.setAttribute('aria-valuenow',String(Math.round(100*upper.offsetHeight/Math.max(1,sidebar.clientHeight))))
 }
}
function applyWeights(dy){
 const {ids,sizes,ordered,above,below}=sideDrag
 const spare=Object.fromEntries(ids.map(id=>[id,Math.max(0,sizes[id]-(id==='watch'?150:68))]))
 const cut=ordered.indexOf(below)
 const donors=dy>0?ordered.slice(cut):ordered.slice(0,cut).reverse()
 let remaining=Math.abs(dy)
 for(const id of donors){
   const take=Math.min(remaining,spare[id])
   spare[id]-=take
   spare[dy>0?above:below]+=take
   remaining-=take
 }
 const total=Object.values(spare).reduce((a,b)=>a+b,0)
 if(!total)return
 const weights=Object.fromEntries(ids.map(id=>[id,spare[id]/total]))
 sideDrag.weights=weights
 sidebar.classList.add('wdSized')
 for(const id of ids)sidebar.style.setProperty('--portion-'+id,String(weights[id]*100))
}
function endSideDrag(save){
 if(!sideDrag)return
 const {weights,group,grip,pointer}=sideDrag
 sideDrag=null
 if(pointer!=null&&grip.hasPointerCapture(pointer))grip.releasePointerCapture(pointer)
 sidebar.classList.remove('wdResizing')
 if(save&&weights){sidePrefs.ratios[group]=weights;saveState()}
 queueSideLayout()
}
function beginSideDrag(grip,e){
 const ids=sidePanels.filter(id=>{
   const el=anchors.get(id).el
   return el.parentElement===sidebar&&el.offsetHeight>0&&(id==='watch'||(id==='cnBook'?orderBook.open:!sidePrefs.signalsFolded))
 })
 const ordered=ids.slice().sort((a,b)=>anchors.get(a).el.getBoundingClientRect().top-anchors.get(b).el.getBoundingClientRect().top)
 const above=ordered.find(id=>anchors.get(id).el.nextSibling===grip)
 const below=ordered[ordered.indexOf(above)+1]
 if(!above||!below||sideDrag||phoneLayout.matches)return false
 const sizes=Object.fromEntries(ids.map(id=>[id,anchors.get(id).el.getBoundingClientRect().height]))
 sideDrag={ids,group:ids.join('.'),above,below,sizes,ordered,grip,y:e.clientY,pointer:e.pointerId}
 return true
}
for(const id of sidePanels.slice(0,-1)){
 const grip=document.createElement('div')
 grip.className='wdSideSplit'
 grip.tabIndex=0
 grip.setAttribute('role','separator')
 grip.setAttribute('aria-orientation','horizontal')
 grip.setAttribute('aria-label','调整侧栏高度')
 grip.title='拖动调整高度，双击恢复默认比例'
 splitters.set(id,grip)
 grip.onpointerdown=e=>{
   if(e.button!==0||!beginSideDrag(grip,e))return
   grip.setPointerCapture(e.pointerId)
   sidebar.classList.add('wdResizing')
 }
 grip.onpointermove=e=>{
   if(sideDrag?.pointer===e.pointerId&&(sideDrag.weights||e.clientY!==sideDrag.y))applyWeights(e.clientY-sideDrag.y)
 }
 grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=e=>{
   if(sideDrag?.pointer===e.pointerId)endSideDrag(e.type==='pointerup')
 }
 grip.ondblclick=()=>{endSideDrag(false);sidePrefs.ratios={};saveState();queueSideLayout()}
 grip.onkeydown=e=>{
   if(e.key==='Escape'){endSideDrag(false);return}
   if(e.key==='Enter'){grip.ondblclick();return}
   if(!['ArrowUp','ArrowDown'].includes(e.key)||!beginSideDrag(grip,e))return
   e.preventDefault()
   applyWeights(e.key==='ArrowDown'?12:-12)
   endSideDrag(true)
 }
}
foldSignal.onclick=()=>{
 sidePrefs.signalsFolded=!sidePrefs.signalsFolded
 signalPanel.scrollTop=0
 saveState();queueSideLayout()
}
orderBook?.addEventListener('toggle',()=>{
 if(!phoneLayout.matches&&orderBook.parentElement===sidebar){
   sidePrefs.bookOpen=orderBook.open
   saveState();queueSideLayout()
 }
})
new ResizeObserver(queueSideLayout).observe(sidebar)
const sideObserver=new MutationObserver(queueSideLayout)
sideObserver.observe(sidebar,{childList:true})
for(const id of sidePanels)sideObserver.observe(anchors.get(id).el,{attributes:true,attributeFilter:['hidden','class']})
sideObserver.observe(document.body,{attributes:true,attributeFilter:['class']})

// Create the dedicated Keyboard Mode panel content node.
const keyContent=document.createElement('div')
keyContent.id='keyFloatPanel'
keyContent.innerHTML=`
 <div class="kfIntro"><span>点击右侧按键即可自定义快捷键</span><small id="kfStatus" role="status"></small></div>
 <div id="kfList"></div>
 <div class="kfFixed"><span><b>Ctrl+K</b> 全部功能</span><span><b>Alt+L</b> 工作台</span><span><b>?</b> 练习</span></div>
 <div class="kfFoot"><button type="button" id="kfReset">恢复默认</button><button type="button" id="kfPractice">快捷键练习</button><button type="button" id="kfFull">详细设置</button></div>
`
let recordingId=''
let flashTimer=null

// Create the dedicated Live Alerts panel content node.
const alertContent=document.createElement('div')
alertContent.id='alertFloatPanel'
alertContent.innerHTML=`
 <div class="afTabs" role="tablist"><button type="button" data-aftab="rules" aria-pressed="true">监控中 <small id="afRuleCount">0</small></button><button type="button" data-aftab="history" aria-pressed="false">最近触发 <small id="afHistCount">0</small></button></div>
 <div id="afBody"></div>
`
let alertTab='rules'

// Each shell owns its selection. Share history and visible intraday reads with the watchlist.
// A matrix is a temporary view of the watch centre selection, never a second watchlist.
const mm=id=>document.getElementById('mm'+id)
const matrix=document.getElementById('miniMatrix')
const mmKey='watchdesk.matrix.v1'
const matrixSlots=new Map()
const miniEntry=id=>matrixSlots.get(id)||state[id]
// Keep the cursor out of the chart renderer. Match exchange timestamps, never bar indices across symbols.
let cursorFrame=0,swapIndex=-1
function clearCursor(){
 cancelAnimationFrame(cursorFrame);cursorFrame=0
 for(const id of matrixSlots.keys()){
   const v=minis.get(id)
   if(v?.panel.hasAttribute('data-cursor')){
     delete v.panel.dataset.cursor
     v.info.textContent=v.caption
   }
 }
}
function linkCursor(view,event){
 if(!event.isPrimary||!view.plot||mm('Link').ariaPressed!=='true'||mm('Swap').ariaPressed==='true')return
 const x=event.clientX-view.canvas.getBoundingClientRect().left
 cancelAnimationFrame(cursorFrame)
 cursorFrame=requestAnimationFrame(()=>{
   clearCursor()
   if(!view.plot||!view.panel.isConnected)return
   const positions=[]
   const {bars,width,time}=view.plot
   if(x<0||x>width)return
   const point=time?bars.reduce((a,b)=>Math.abs(b.fraction*width-x)<Math.abs(a.fraction*width-x)?b:a):bars[Math.min(bars.length-1,Math.floor(x/width*bars.length))]
   for(const id of matrixSlots.keys()){
     const v=minis.get(id),p=v?.plot
     if(!p||v.offscreen||p.unit!==view.plot.unit)continue
     const i=p.bars.findIndex(b=>b.date===point.date)
     if(i<0)continue
     positions.push({v,p,i,b:p.bars[i],left:v.canvas.offsetLeft,top:v.canvas.offsetTop,height:v.canvas.clientHeight})
   }
   for(const {v,p,i,b,left,top,height} of positions){
     const style=v.panel.style
     style.setProperty('--mx',left+p.width*(p.time?b.fraction:(i+.5)/p.bars.length)+'px')
     style.setProperty('--my',top+p.y(b.c)+'px')
     style.setProperty('--mt',top+'px')
     style.setProperty('--mh',height+'px')
     v.panel.dataset.cursor='1'
     v.info.textContent=b.date.slice(5,16)+' · '+fmt(b.c)
   }
 })
}
mm('Link').onclick=()=>{clearCursor();mm('Link').ariaPressed=String(mm('Link').ariaPressed!=='true')}
function swapMode(on){
 clearCursor()
 swapIndex=-1
 mm('Swap').ariaPressed=String(on)
 mm('Swap').textContent=i18n.t(on?'点选两个标题':'交换位置')
 mm('Grid').querySelector('[data-pick]')?.removeAttribute('data-pick')
}
mm('Swap').onclick=()=>swapMode(mm('Swap').ariaPressed!=='true')
function pickCard(n,panel){
 if(mm('Swap').ariaPressed!=='true'){showPage(zoom===n?-1:n);return}
 if(swapIndex<0){
   swapIndex=n;panel.dataset.pick='1'
   mm('Swap').textContent=i18n.t('再选一个标题')
   return
 }
 const scroll=mm('Grid').scrollTop
 ;[cards[n],cards[swapIndex]]=[cards[swapIndex],cards[n]]
 showPage()
 mm('Grid').scrollTop=scroll
}
function dailyChange(t){
 return t?.prev>0&&Number.isFinite(t.price)&&t.price>0?(t.price-t.prev)*100/t.prev:null
}
// Snapshot sorting keeps cards stable while users inspect quotes.
mm('Sort').onchange=()=>{
 const direction=Number(mm('Sort').value)
 if(!direction)return
 const scores=new Map(cards.map(c=>[c.symbol,dailyChange(ticks.get(c.symbol))]))
 cards.sort((a,b)=>{
   const x=scores.get(a.symbol),y=scores.get(b.symbol)
   return x===null||y===null?Number(x===null)-Number(y===null):direction*(y-x)
 })
 mm('Sort').value=''
 page=0;showPage()
}
mm('Zoom').onchange=()=>{clearCursor();renderMiniK();persistMatrix()}
const levels=new Map(),signals=[]
function resetSignals(){
 levels.clear();signals.length=0
 mm('Signals').length=1
 mm('Signals').disabled=true
 mm('Signals').options[0].text=i18n.t('异动')
}
function trackMove(name,tick,move){
 const limit=Number(mm('Alert').value)
 const recent=limit&&move!==null&&tick.time<=Date.now()+5000&&tick.time>=Date.now()-120000
 if(!recent){levels.delete(name);return 0}
 const level=Math.abs(move)>=limit?Math.sign(move):0
 const prev=levels.get(name)
 if(!prev||tick.time>prev.time){
   levels.set(name,{level,time:tick.time})
   if(level&&prev&&prev.level!==level&&tick.time-prev.time<=120000){
     signals.unshift({name,label:name+' '+(level>0?'+':'')+move.toFixed(2)+'% · '+etStamp(tick.time).slice(11,19)})
     signals.length=Math.min(30,signals.length)
     const el=mm('Signals')
     el.disabled=false
     el.replaceChildren(i18n.own(new Option(signals[0].label,'')),...signals.map((s,i)=>i18n.own(new Option(s.label,String(i)))))
   }
 }
 return level
}
mm('Signals').onchange=()=>{
 if(!mm('Signals').value)return
 const name=signals[Number(mm('Signals').value)]?.name
 mm('Signals').value=''
 const n=cards.findIndex(c=>c.symbol===name)
 if(n>=0){page=Math.floor(n/Number(mm('Size').value));showPage(n)}
}
mm('Alert').onchange=()=>{resetSignals();renderMiniK();persistMatrix()}
function matrixTick(view,name){
 if(!view?.quote||view.offscreen||!matrix.open||document.hidden)return
 const tick=!replay&&ticks.get(name)
 if(!tick){view.quote.hidden=true;delete view.panel.dataset.move;return}
 const move=dailyChange(tick)
 const level=trackMove(name,tick,move)
 if(level){
   view.panel.dataset.move=String(level)
   view.panel.style.setProperty('--mm-move',level>0?up:down)
 }else delete view.panel.dataset.move
 const time=etStamp(tick.time)
 view.quote.hidden=false
 view.quote.style.color=move===null||!move?'':move>0?up:down
 const stamp=phoneLayout.matches&&time.slice(0,10)===etStamp(Date.now()).slice(0,10)?time.slice(11,16):time.slice(5,16)
 const line=fmt(tick.price)+(move===null?'':'  '+(move>0?'+':'')+move.toFixed(2)+'%')+' · '+stamp
 if(view.quote.textContent!==line)view.quote.textContent=line
 if(view.quote.title!==time)view.quote.title=time
}
const matrixDirty=new Set()
let matrixFrame=0
function updateMatrixTick(name){
 if(!matrix.open||document.hidden)return
 // Evaluate every crossing before coalescing visual updates.
 const tick=!replay&&ticks.get(name)
 if(tick)for(const [id,entry] of matrixSlots){
   if(entry.symbol===name&&!minis.get(id)?.offscreen){
     trackMove(name,tick,dailyChange(tick))
     break
   }
 }
 matrixDirty.add(name)
 if(matrixFrame)return
 matrixFrame=requestAnimationFrame(()=>{
   matrixFrame=0
   if(matrix.open&&!document.hidden)for(const [id,entry] of matrixSlots){
     if(matrixDirty.has(entry.symbol))matrixTick(minis.get(id),entry.symbol)
   }
   matrixDirty.clear()
 })
}
let matrixExpiry,pool=[],cards=[],page=0,zoom=-1,sets=[],minuteTimer
const periods=['time','1m','5m','15m','30','60','120','W','M']
const labels=['分时','1分','5分','15分','日线 · 30','日线 · 60','日线 · 120','周线','月线']
function periodOptions(select,compact=true){
 select.replaceChildren(...periods.map((v,i)=>{
   const option=new Option(i18n.t(labels[i]),v)
   if(compact){
     option.title=i18n.t(labels[i])
     if(Number(v))option.text=v+(i18n.lang==='en'?'D':'日')
     else if(i18n.lang==='en')option.text=({time:'Day',W:'1W',M:'1M'})[v]||v
   }
   return option
 }))
 select.value='60'
}
periodOptions(mm('Period'))
function matrixList(){
 mm('Sets').replaceChildren(new Option(i18n.t('当前自选'),''),...sets.map((s,i)=>i18n.own(new Option(s.name,String(i)))))
 mm('Delete').disabled=true
}
function persistMatrix(){
 try{localStorage.setItem(mmKey,JSON.stringify({sets,zoom:mm('Zoom').value,alert:mm('Alert').value,size:mm('Size').value,period:mm('Period').value,study:mm('Study').value}));return true}
 catch{mm('Count').textContent=i18n.t('本地保存失败，请检查存储空间');return false}
}
function openMatrix(items){
 if(replay||matrix.open)return
 pool=items.filter(s=>s&&s!==demoStock)
 let prefs={}
 try{prefs=JSON.parse(localStorage.getItem(mmKey))||{}}catch{}
 sets=Array.isArray(prefs.sets)?prefs.sets.filter(s=>typeof s?.name==='string'&&Array.isArray(s.cards)).slice(0,20):[]
 for(const key of ['Size','Period','Study','Zoom','Alert']){
   const val=prefs[key.toLowerCase()]
   if(Array.from(mm(key).options).some(o=>o.value===val))mm(key).value=val
 }
 matrixList()
 matrix.showModal()
 matrixExpiry=setInterval(()=>{
   if(document.hidden)return
   for(const [id,entry] of matrixSlots){
     const v=minis.get(id)
     if(v?.panel.dataset.move)matrixTick(v,entry.symbol)
   }
 },15000)
 loadCards()
}
function loadCards(){
 resetSignals()
 const saved=sets[mm('Sets').value]
 mm('Delete').disabled=!saved
 cards=saved?saved.cards.filter(s=>typeof s?.symbol==='string').map(s=>({symbol:s.symbol,period:periods.includes(s.period)?s.period:'60'})):
   pool.map(s=>({symbol:s.name,period:mm('Period').value}))
 if(saved)mm('Zoom').value=['30','60','120'].includes(saved.zoom)?saved.zoom:''
 if(saved)mm('Study').value=['MA20','EMA20','VOL'].includes(saved.study)?saved.study:''
 page=0
 showPage()
}
function clearPage(){
 swapMode(false)
 for(const id of matrixSlots.keys())discardMini(id)
 matrixSlots.clear()
}
function showPage(focus=-1){
 clearPage()
 zoom=focus
 mm('Swap').disabled=zoom>=0||cards.length<2
 const amount=Number(mm('Size').value),total=Math.max(1,Math.ceil(cards.length/amount))
 page=clamp(page,0,total-1)
 const first=page*amount,end=Math.min(cards.length,first+amount),grid=mm('Grid')
 grid.dataset.zoom=String(zoom>=0)
 grid.style.setProperty('--cols',zoom>=0?1:amount===4?2:amount===9?3:4)
 grid.scrollTop=0
 for(let n=first;n<end;n++){
   if(zoom>=0&&zoom!==n)continue
   const id='matrix'+n
   matrixSlots.set(id,cards[n])
   const panel=miniPanel(id),title=panel.querySelector('strong')
   grid.append(panel)
   title.tabIndex=0;title.setAttribute('role','button')
   const toggle=()=>pickCard(n,panel)
   const view=minis.get(id)
   view.name.textContent=cards[n].symbol
   view.canvas.onpointermove=e=>linkCursor(view,e)
   view.canvas.onpointerdown=e=>linkCursor(view,e)
   view.canvas.onpointerleave=clearCursor
   view.canvas.onpointercancel=clearCursor
   title.onclick=toggle
   title.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();toggle()}}
   panel.ondblclick=e=>{if(!e.target.closest('button,select,strong'))toggle()}
 }
 mm('Count').textContent=cards.length?(first+1)+'–'+end+' / '+cards.length:i18n.t('暂无自选股')
 mm('Page').textContent=(page+1)+' / '+total
 mm('Prev').disabled=page===0
 mm('Next').disabled=page+1===total
 mm('Save').disabled=!matrixSlots.size
 renderMiniK(true)
 watchScrolled()
}
mm('Size').onchange=()=>{page=0;showPage();persistMatrix()}
mm('Period').onchange=()=>{for(const c of cards)c.period=mm('Period').value;renderMiniK();persistMatrix()}
mm('Study').onchange=()=>{renderMiniK();persistMatrix()}
mm('Sets').onchange=loadCards
mm('Prev').onclick=()=>{page--;showPage()}
mm('Next').onclick=()=>{page++;showPage()}
mm('Save').onclick=()=>{
 const name=prompt(i18n.t('保存当前页为看盘组合'))?.trim().slice(0,32)
 if(!name)return
 const index=sets.findIndex(s=>s.name===name)
 if(index>=0&&!confirm(i18n.t('覆盖同名组合？')))return
 if(index<0&&sets.length>=20){mm('Count').textContent=i18n.t('最多保存 20 个组合');return}
 const saved={name,zoom:mm('Zoom').value,study:mm('Study').value,cards:structuredClone([...matrixSlots.values()])}
 const old=sets
 sets=[saved,...sets.filter(s=>s.name!==name)]
 if(!persistMatrix()){sets=old;return}
 matrixList();mm('Sets').value='0';loadCards()
}
mm('Delete').onclick=()=>{
 if(!sets[mm('Sets').value]||!confirm(i18n.t('删除当前组合？')))return
 const old=sets
 sets=sets.filter((s,i)=>String(i)!==mm('Sets').value)
 if(!persistMatrix()){sets=old;return}
 matrixList();loadCards()
}
mm('Fold').onclick=()=>{
 const hide=!mm('Tools').hidden
 mm('Tools').hidden=hide
 mm('Fold').setAttribute('aria-expanded',String(!hide))
 mm('Fold').textContent=i18n.t(hide?'展开工具':'收起工具')
 if(hide)swapMode(false)
}
mm('Close').onclick=()=>matrix.close()
matrix.addEventListener('cancel',e=>{if(zoom>=0){e.preventDefault();showPage()}})
matrix.addEventListener('close',()=>{clearInterval(matrixExpiry);clearPage();resetSignals();pool=[];cards=[];watchScrolled();renderMiniK(true)})
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){
   clearTimeout(minuteTimer);minuteTimer=null
   clearCursor()
 }else renderMiniK(true)
})

// Submit only visible minute requests to the existing bounded quote scheduler.
const minuteReads=new Map()
function miniMinutes(item,interval){
 const spot=globalThis.cryptoMarket
 const data=spot?globalThis.spotDesk?.peek(item.name,interval):cn?item.cnBars?.[interval]:item.minutes
 const key=item.name+'/'+(cn||spot?interval:1),now=Date.now(),ttl=savingPower()?120000:45000
 if(!document.hidden&&navigator.onLine&&(!data||!data.fetched||now-data.fetched>=ttl)&&now-(minuteReads.get(key)||0)>ttl){
   minuteReads.set(key,now)
   if(minuteReads.size>100)minuteReads.delete(minuteReads.keys().next().value)
   const read=spot?globalThis.spotDesk?.candles(item.name,interval):globalThis.deskTools?.fetchBars(item,false,interval)
   read?.catch(()=>{}).finally(()=>{
     for(const v of minis.values())if(miniEntry(v.id)?.symbol===item.name)scheduleMini(v)
   })
 }
 if(!minuteTimer)minuteTimer=setTimeout(()=>{
   minuteTimer=null
   for(const v of minis.values())if(miniEntry(v.id)?.period?.endsWith('m'))scheduleMini(v)
 },ttl)
 return spot?data?.data||[]:data?market.intraday(data,interval,false):[]
}
const minis=new Map()
const matrixVisibility=new IntersectionObserver(entries=>{
 for(const e of entries){
   const view=minis.get(e.target.dataset.mini)
   if(view?.panel!==e.target)continue
   view.offscreen=!e.isIntersecting
   if(view.offscreen)releaseMini(view)
   else scheduleMini(view)
 }
 watchScrolled()
},{root:mm('Grid')})
const miniResize=new ResizeObserver(entries=>{
 for(const {target} of entries){
   const v=minis.get(target.dataset.view)
   if(v?.canvas===target)scheduleMini(v)
 }
})
function openMini(fromWatch=false){
 if(phoneLayout.matches||replay||!stock)return
 const id=miniIds.find(k=>!state[k]?.floating&&!state[k]?.dockZone)
 if(!id)return
 const entry=ensureEntry(id)
 const used=new Set(miniIds.filter(k=>state[k]?.floating||state[k]?.dockZone).map(k=>state[k].symbol))
 entry.symbol=fromWatch&&used.has(stock.name)?miniItems().find(item=>!used.has(item.name))?.name||stock.name:stock.name
 entry.period='60'
 entry.collapsed=false
 const first=miniIds.indexOf(id)
 if(first){
   const cols=Math.max(1,Math.floor((innerWidth-40)/(entry.w+8)))
   const rows=Math.max(1,Math.floor((innerHeight-HEADER_SAFE_TOP)/(entry.h+8)))
   const shift=Math.floor(first/(cols*rows))*28
   entry.x=18+first%cols*(entry.w+8)+shift
   entry.y=HEADER_SAFE_TOP+34+Math.floor(first/cols)%rows*(entry.h+8)+shift
 }
 mountFloating(id)
}
function miniItems(){
 return Array.from(document.querySelectorAll('#list .row')).filter(el=>el.item&&!el.hidden&&el.style.display!=='none').map(el=>el.item)
}
function miniPanel(id){
 if(minis.has(id))return minis.get(id).panel
 const panel=document.createElement('div')
 panel.id=id+'Panel'
 panel.className='miniKPanel'
 panel.innerHTML='<div><button type="button" title="上一只" aria-label="上一只">‹</button><strong></strong><button type="button" title="下一只" aria-label="下一只">›</button><select aria-label="迷你图周期"><option value="time">分时</option><option>30</option><option selected>60</option><option>120</option></select></div><canvas role="img" aria-label="迷你 K 线"></canvas><small></small>'
 const view={id,panel,canvas:panel.querySelector('canvas'),period:panel.querySelector('select'),name:i18n.own(panel.querySelector('strong')),info:panel.querySelector('small'),rows:[]}
 periodOptions(view.period,matrixSlots.has(id))
 if(matrixSlots.has(id)){
   view.quote=i18n.own(document.createElement('span'))
   view.quote.className='mmQuote';view.quote.hidden=true;view.canvas.before(view.quote)
   panel.dataset.mini=id
   view.offscreen=true
   matrixVisibility.observe(panel)
 }else{
   const foot=document.createElement('footer')
   const study=view.study=document.createElement('button')
   study.type='button';study.title=i18n.t('切换迷你图指标')
   study.onclick=()=>{
     const entry=miniEntry(id),modes=['','MA20','EMA20','VOL']
     entry.study=modes[(modes.indexOf(entry.study||'')+1)%modes.length]
     paintMini(view);saveState()
   }
   panel.append(foot);foot.append(study,view.info)
 }
 minis.set(id,view)
 for(const [i,button] of panel.querySelectorAll('button').entries()){
   button.onclick=()=>{
     if(replay)return
     const items=matrixSlots.has(id)?pool:miniItems()
     if(!items.length)return
     const pos=items.findIndex(item=>item.name===miniEntry(id).symbol)
     const next=pos<0?(i?0:items.length-1):(pos+(i?1:-1)+items.length)%items.length
     miniEntry(id).symbol=items[next].name
     if(!matrixSlots.has(id))saveState()
     paintMini(view);watchScrolled()
   }
 }
 view.period.onchange=()=>{
   miniEntry(id).period=view.period.value
   if(!matrixSlots.has(id))saveState()
   paintMini(view)
 }
 view.canvas.dataset.view=id
 miniResize.observe(view.canvas)
 return panel
}
function scheduleMini(view){
 if(view.frame||view.offscreen||document.hidden||miniFrame!==null)return
 view.frame=requestAnimationFrame(()=>{
   view.frame=0
   if(minis.get(view.id)===view&&!miniFrame)paintMini(view)
 })
}
function releaseMini(view){
 cancelAnimationFrame(view.frame);view.frame=0;view.plot=null
 if(view.canvas.dayTrend)observeDayTrend.release(view.canvas)
 view.rows=[]
}
function discardMini(id){
 const view=minis.get(id)
 if(!view)return
 releaseMini(view)
 matrixVisibility.unobserve(view.panel)
 miniResize.unobserve(view.canvas)
 view.panel.remove()
 minis.delete(id)
 if(!minis.size){clearTimeout(minuteTimer);minuteTimer=null}
}
let miniFrame=null,paintedBasis
function checkMiniBasis(){
 if(minis.size&&paintedBasis!==basis.value)renderMiniK(true)
}
function renderMiniK(defer=false){
 if(!minis.size||document.hidden)return
 if(defer===true){
   if(miniFrame===null)miniFrame=requestAnimationFrame(()=>{miniFrame=null;renderMiniK()})
   return
 }
 if(miniFrame!==null){cancelAnimationFrame(miniFrame);miniFrame=null}
 paintedBasis=basis.value
 const index=minis.size>2?new Map([...pool,...stocks].map(item=>[item.name,item])):null
 for(const view of minis.values())paintMini(view,index)
}
function paintMini(view,index){
 const {id,panel:mini,canvas:miniCanvas,period:miniPeriod,name:miniName,info:miniInfo}=view
 const entry=miniEntry(id)
 if(!entry||view.offscreen||!mini.isConnected){releaseMini(view);return}
 if(document.hidden||matrix.open&&!matrixSlots.has(id))return
 if(!entry.symbol&&stock&&(stock!==demoStock||!location.protocol.startsWith('http')))entry.symbol=stock.name
 const item=(index?index.get(entry.symbol):stocks.find(s=>s.name===entry.symbol)||pool.find(s=>s.name===entry.symbol))||(stock?.name===entry.symbol?stock:null)
 matrixTick(view,entry.symbol)
 if(miniPeriod.value!==(entry.period||'60'))miniPeriod.value=entry.period||'60'
 const period=miniPeriod.value,time=period==='time',interval=period.endsWith('m')?parseInt(period):0
 if(view.study){
   const studyLabel=entry.study||i18n.t('指标')
   if(view.study.textContent!==studyLabel)view.study.textContent=studyLabel
   view.study.hidden=time
 }
 if(!miniCanvas.clientWidth||!miniCanvas.clientHeight){releaseMini(view);return}
 const trend=time&&!replay&&item?.remote?item.name:null
 if((miniCanvas.dayTrend?.name||null)!==trend){
   releaseMini(view)
   if(trend)observeDayTrend(miniCanvas,trend,rows=>{
     if(miniEntry(id)?.symbol!==trend||miniEntry(id)?.period!=='time'||replay)return
     view.rows=rows
     scheduleMini(view)
   })
 }
 const width=miniCanvas.clientWidth,height=miniCanvas.clientHeight
 const scale=Math.min(window.devicePixelRatio||1,savingPower()?1.5:2)
 if(view.panel.dataset.cursor)clearCursor()
 view.plot=null
 const ctx=miniCanvas.getContext('2d')
 resetChartSurface(miniCanvas,ctx,width,height,scale)
 const title=(item?.title&&item.title!==item.name?item.title+' · ':'')+(entry.symbol||'')
 if(miniName.textContent!==title)miniName.textContent=miniName.title=title
 for(const button of mini.querySelectorAll('button'))if(button.disabled!==!!replay)button.disabled=!!replay
 const daily=!interval&&!time,aggregate=period==='W'||period==='M'
 const source=replay||!item?[]:time?view.rows:interval?(item.remote?miniMinutes(item,interval):[]):market.aggregate(displayData(item),aggregate?period:'D')
 const bars=time?source:source.slice(-(Number(matrixSlots.has(id)&&mm('Zoom').value)||Number(period)||60))
 const last=bars.at(-1)
 if(!last||!bars.every(b=>(time?[b.c,b.fraction]:[b.o,b.h,b.l,b.c]).every(Number.isFinite))){
   miniInfo.textContent=i18n.t(replay?'回放期间暂停迷你 K 线':time?'暂无分时':interval?'暂无分钟线数据':'暂无日线数据')
   return
 }
 const adjusted=item.remote&&basis.value==='adj'&&(!cn||(!item.index&&item.forward))
 const label=!daily||aggregate?labels[periods.indexOf(period)]:adjusted?'复权日线收盘':'日线收盘'
 const fullCaption=last.date+' · '+i18n.t(label)+' '+fmt(last.c)
 if(miniInfo.title!==fullCaption)miniInfo.title=fullCaption
 view.caption=matrixSlots.has(id)&&width<205?last.date.slice(5,16)+' · '+(adjusted&&daily?i18n.t('复权')+' ':'')+fmt(last.c):fullCaption
 if(miniInfo.textContent!==view.caption)miniInfo.textContent=view.caption
 if(width<60||height<24)return
 ctx.font='11px system-ui'
 const high=Math.max(...bars.map(b=>time?b.c:b.h)),low=Math.min(...bars.map(b=>time?b.c:b.l))
 const plot=width-Math.ceil(ctx.measureText(fmt(high)).width)-10
 const y=value=>high===low?height/2:8+(high-value)*(height-16)/(high-low)
 if(matrixSlots.has(id)&&plot>0)view.plot={bars,width:plot,time,y,unit:Number(period)?'D':period}
 ctx.fillStyle=ctx.strokeStyle=getComputedStyle(miniInfo).color
 ctx.textAlign='right'
 ctx.textBaseline='middle'
 const mid=(high+low)/2
 for(const price of new Set([high,mid,low])){
   ctx.globalAlpha=price===mid?0.55:0.22
   ctx.setLineDash(price===mid?[4,4]:[])
   ctx.beginPath();ctx.moveTo(0,y(price));ctx.lineTo(plot,y(price));ctx.stroke()
   ctx.globalAlpha=1
   ctx.fillText(fmt(price),width-1,y(price))
 }
 ctx.setLineDash([])
 if(time){
   ctx.strokeStyle=ctx.fillStyle=last.c>=(bars[0].prev??bars[0].c)?up:down
   ctx.lineWidth=1.5
   ctx.beginPath()
   for(const b of bars)ctx.lineTo(b.fraction*plot,y(b.c))
   ctx.stroke()
   ctx.beginPath();ctx.arc(last.fraction*plot,y(last.c),2.5,0,2*Math.PI);ctx.fill()
   return
 }
 const step=plot/bars.length,body=Math.min(16,Math.max(1,step*0.68))
 bars.forEach((b,index)=>{
   const x=(index+0.5)*step
   ctx.fillStyle=b.c>=b.o?up:down
   ctx.fillRect(x-0.5,y(b.h),1,Math.max(1,y(b.l)-y(b.h)))
   ctx.fillRect(x-body/2,y(Math.max(b.o,b.c)),body,Math.max(1,Math.abs(y(b.o)-y(b.c))))
 })
 const study=matrixSlots.has(id)?mm('Study').value:entry.study
 if(study==='VOL'){
   const max=Math.max(...bars.map(b=>Number.isFinite(b.v)?b.v:0))
   if(max>0){
     ctx.globalAlpha=.38
     bars.forEach((b,i)=>{
       ctx.fillStyle=b.c>=b.o?up:down
       if(b.v>0)ctx.fillRect(i*step,height,body,-height*.22*b.v/max)
     })
   }
 }else if(study&&source.length>=20){
   const closes=source.map(b=>b.c)
   const line=(study==='EMA20'?market.ema:market.sma)(closes,20).slice(-bars.length)
   ctx.save();ctx.beginPath();ctx.rect(0,0,plot,height);ctx.clip()
   ctx.strokeStyle='#e3a340';ctx.lineWidth=1.4;ctx.beginPath()
   line.forEach((v,i)=>{if(Number.isFinite(v))ctx.lineTo((i+.5)*step,y(v))})
   ctx.stroke();ctx.restore()
 }
}
function getContentNode(id){
 if(isMini(id))return miniPanel(id)
 if(id==='keyboard')return keyContent
 if(id==='alerts')return alertContent
 return anchors.get(id)?.el||null
}
function effectiveOpacity(id){
 const custom=state[id]?.opacity
 return custom!=null?clampOpacity(custom):globalOpacity
}
function loadState(){
 try{
   const raw=JSON.parse(localStorage.getItem(storageKey))
   loadSidePrefs(raw?.sideLayout)
   state=normalizeWidgets(raw,availableIds,{width:innerWidth,height:innerHeight})
 }catch{state={};loadSidePrefs()}
 try{keyMode=localStorage.getItem(keyModeStorage)==='1'}catch{keyMode=false}
 try{
   const rawAlpha=localStorage.getItem(opacityStorage)
   globalOpacity=rawAlpha==null?DEFAULT_OPACITY:clampOpacity(rawAlpha,DEFAULT_OPACITY)
 }catch{globalOpacity=DEFAULT_OPACITY}
 try{widgetBlur=localStorage.getItem(blurStorage)!=='0'}catch{widgetBlur=true}
 try{bottomHeight=clampBottomHeight(localStorage.getItem(bottomHStorage),innerHeight)}catch{bottomHeight=DEFAULT_BOTTOM_H}
 document.body.classList.toggle('wdNoBlur',!widgetBlur)
 if(keyMode){
   const kz=state.keyboard?.dockZone
   if(kz==='right'||kz==='bottom'){
     state.keyboard={...(state.keyboard||defaultWidgetRect('keyboard',{width:innerWidth,height:innerHeight})),floating:false,closed:false,dockZone:kz}
   }else{
     state.keyboard={...(state.keyboard||defaultWidgetRect('keyboard',{width:innerWidth,height:innerHeight})),floating:true,closed:false,dockZone:''}
   }
 }else if(state.keyboard){
   state.keyboard.floating=false
   state.keyboard.dockZone=''
 }
 for(const s of Object.values(state))if(s.z>zTop)zTop=s.z
}
function saveState(){
 try{localStorage.setItem(storageKey,JSON.stringify({...state,sideLayout:sidePrefs}))}catch{}
 try{localStorage.setItem(keyModeStorage,keyMode?'1':'0')}catch{}
 try{localStorage.setItem(opacityStorage,String(globalOpacity))}catch{}
 try{localStorage.setItem(blurStorage,widgetBlur?'1':'0')}catch{}
 try{localStorage.setItem(bottomHStorage,String(bottomHeight))}catch{}
}
function setBlur(on){
 widgetBlur=!!on
 document.body.classList.toggle('wdNoBlur',!widgetBlur)
 saveState()
 if(popover&&!popover.hidden)renderPopover()
}
function ensureEntry(id){
 if(!state[id]){
   state[id]={floating:false,collapsed:false,closed:false,dockZone:'',z:++zTop,...defaultWidgetRect(id,{width:innerWidth,height:innerHeight})}
 }
 return state[id]
}
function iconSvg(pathData){
 const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path')
 s.setAttribute('viewBox','0 0 20 20');s.setAttribute('aria-hidden','true')
 p.setAttribute('d',pathData);s.append(p)
 return s
}
function makeIconBtn(act,label,svgPath,text=''){
 const b=document.createElement('button')
 b.type='button';if(act)b.dataset.wact=act
 b.title=label;b.setAttribute('aria-label',label)
 b.append(iconSvg(svgPath))
 if(text){
   const s=document.createElement('span')
   s.textContent=text
   b.append(s)
 }
 return b
}
function titleFor(id){
 if(isMini(id)&&id!=='miniK')return i18n.t(widgetMeta[id].title)+' '+(miniIds.indexOf(id)+1)
 if(id==='watch')return (cn?'A 股自选':'美股自选')
 return widgetMeta[id].title
}
function isDockedInZone(id,zone){
 const st=state[id]
 if(phoneLayout.matches&&(anchors.has(id)||isMini(id)))return false
 return !!st&&!st.floating&&!st.closed&&st.dockZone===zone
}
function isNonNativeRightDocked(id){
 return !nativeRightIds.has(id)&&isDockedInZone(id,'right')
}
function restoreAnchor(id){
 const a=anchors.get(id)
 if(!a)return
 a.el.classList.remove('wdInFloat','wdInBottom','wdInRight','wdClosed')
 if(a.marker.parentNode)a.marker.parentNode.insertBefore(a.el,a.marker.nextSibling)
 else if(widgetMeta[id]?.sidebar)sidebar.append(a.el)
 if(id==='cnBook')restoreBook()
 if(id==='eventBox'&&globalThis.dashboard?.events)globalThis.dashboard.events()
}

// === Edge-Snap Detection & Ghost Preview ===
function shortBottomHeight(main){
 if(innerWidth>=851&&innerWidth<=1050&&innerHeight<=580)
   return Math.min(bottomHeight,Math.max(140,Math.min(innerHeight-376,innerHeight*.35)))
 return Math.min(bottomHeight,Math.round(main.height*0.385))
}
function measureSnapBounds(){
 const mainEl=document.querySelector('main')
 const sectionEl=document.querySelector('main > section')
 const studioEl=document.getElementById('studio')
 const footerEl=document.getElementById('deskFooter')
 const sr=sectionEl?.getBoundingClientRect()||{left:0,right:innerWidth,top:HEADER_SAFE_TOP,bottom:innerHeight-34}
 const st=studioEl?.getBoundingClientRect()||sr
 // The footer steps aside for an open panel on short screens and then measures as zero.
 const fr=footerEl?.offsetHeight?footerEl.getBoundingClientRect():{top:sr.bottom,bottom:innerHeight}
 const mr=mainEl?.getBoundingClientRect()||sr
 const sideVisible=!document.body.classList.contains('sideOff')&&!document.body.classList.contains('widgetsSidebarEmpty')&&sidebar.offsetWidth>40
 // Panels pulled out of a dock can use the sidebar's whole place, even while it is hidden.
 const sideRect=sideVisible?sidebar.getBoundingClientRect():draggingState?.home||null
 const hasBottom=(bottomDock&&!bottomDock.hidden)||(document.body.classList.contains('ptActive')&&!state.paper?.floating&&state.paper?.dockZone!=='right')
 return {
   chartLeft:st.left,
   chartRight:sr.right,
   chartTop:Math.max(HEADER_SAFE_TOP,st.top),
   chartBottom:st.bottom,
   footerTop:fr.top,
   sidebarRight:sideRect?sideRect.right:(mainEl?.getBoundingClientRect().right||innerWidth),
   hasSidebar:!!sideRect,
   dockLeft:sidebarOnLeft(),
   pushed:!!draggingState?.pushed,
   hasBottom,
   sideRect,
   sectionRect:sr,
   studioRect:st,
   rightTop:mr.top,
   rightBottom:mr.bottom,
   ...shortWide.matches?{mainRect:mr,bottomLimit:mr.bottom,edgeWide:160,
     // The whole previewed area accepts the panel.
     bottomTop:mr.bottom-shortBottomHeight(mr)}:{}
 }
}
// The sidebar can sit on either side of wide windows.
function sidebarOnLeft(){
 return document.body.classList.contains('dockLeft')&&innerWidth>850
}
// How far the pointer asks a window to go past the edge, before it is held inside the page.
function pushedToSide(x,w){
 return sidebarOnLeft()?x<EDGE_GAP-24:x+w>innerWidth-EDGE_GAP+24
}
// Where the sidebar opens when it is hidden or has nothing to show.
function hiddenSidebarSpot(){
 const main=document.querySelector('main')?.getBoundingClientRect()||{left:0,right:innerWidth,top:HEADER_SAFE_TOP,bottom:innerHeight}
 const saved=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--side'))||310
 const w=innerWidth<=1180?Math.min(saved,SHORT_SIDE_W):saved
 const left=sidebarOnLeft()?main.left:main.right-w
 return {left,right:left+w,top:main.top,bottom:main.bottom}
}
// A visible preview is a promise: releasing anywhere inside it docks there, unless another area is hit.
function pickSnapZone(pointer,bounds){
 const zone=detectSnapZone(pointer,bounds)
 if(zone||!activeSnapZone||pointer.altKey||!snapPreview||snapPreview.hidden)return zone
 const r=snapPreview.getBoundingClientRect()
 return pointer.x>=r.left&&pointer.x<=r.right&&pointer.y>=r.top&&pointer.y<=r.bottom?activeSnapZone:''
}
function hideSnapPreview(){
 activeSnapZone=''
 if(snapPreview)snapPreview.hidden=true
 for(const sh of shells.values())sh.classList.remove('isSnapping')
}
function showSnapPreview(zone,id,bounds){
 if(!snapPreview)return
 activeSnapZone=zone||''
 const sh=shells.get(id)
 if(sh)sh.classList.toggle('isSnapping',!!activeSnapZone)
 if(!activeSnapZone){snapPreview.hidden=true;return}
 const b=bounds||measureSnapBounds()
 const sr=b.sectionRect,st=b.studioRect
 const badge=snapPreview.querySelector('.wdSnapBadge')
 if(activeSnapZone==='right'){
   const spot=b.sideRect||hiddenSidebarSpot()
   const {left,top}=spot,w=spot.right-left,height=spot.bottom-top
   snapPreview.style.left=Math.round(left)+'px'
   snapPreview.style.top=Math.round(top)+'px'
   snapPreview.style.width=Math.round(w)+'px'
   snapPreview.style.height=Math.round(height)+'px'
   snapPreview.dataset.zone='right'
   if(badge)badge.innerHTML='<strong>松开吸附至右侧栏</strong><span>'+titleFor(id)+' · 按住 Alt 取消吸附</span>'
 }else{
   const h=Math.min(bottomHeight,b.mainRect?shortBottomHeight(b.mainRect):Math.max(150,Math.round((b.footerTop-b.chartTop)*0.45)))
   // An open panel hides the footer on short screens. A visible sidebar stays its own target.
   const floor=b.mainRect?.bottom??b.footerTop
   const top=b.mainRect?floor-h:Math.max(b.chartTop+60,floor-h)
   snapPreview.style.left=Math.round(st.left)+'px'
   snapPreview.style.top=Math.round(top)+'px'
   snapPreview.style.width=Math.round(Math.max(240,sr.right-st.left))+'px'
   snapPreview.style.height=Math.round(Math.max(120,floor-top))+'px'
   snapPreview.dataset.zone='bottom'
   if(badge)badge.innerHTML='<strong>松开吸附至底部停靠区</strong><span>'+titleFor(id)+' · 按住 Alt 取消吸附</span>'
 }
 snapPreview.hidden=false
}
document.addEventListener('keydown',e=>{
 if(e.key==='Alt'&&draggingState){
   const b=measureSnapBounds()
   const z=pickSnapZone({x:draggingState.x,y:draggingState.y,altKey:true},b)
   showSnapPreview(z,draggingState.id,b)
 }
})
document.addEventListener('keyup',e=>{
 if(e.key==='Alt'&&draggingState){
   const b=measureSnapBounds()
   const z=pickSnapZone({x:draggingState.x,y:draggingState.y,altKey:false},b)
   showSnapPreview(z,draggingState.id,b)
 }
})

function applyShellOpacity(id,shell){
 const pct=effectiveOpacity(id)
 shell.style.setProperty('--wd-alpha',(pct/100).toFixed(2))
 const btn=shell.querySelector('[data-wact="alpha"]')
 if(btn){
   btn.title='透明度 '+pct+'% · 点击调整'
   btn.setAttribute('aria-label','调整'+titleFor(id)+'透明度，当前 '+pct+'%')
 }
 const slider=shell.querySelector('.wdAlphaRange')
 const label=shell.querySelector('.wdAlphaVal')
 const resetBtn=shell.querySelector('.wdAlphaReset')
 if(slider)slider.value=String(pct)
 if(label)label.textContent=pct+'%'
 if(resetBtn)resetBtn.hidden=state[id]?.opacity==null
}
function syncAllOpacity(){
 for(const [id,shell] of shells)applyShellOpacity(id,shell)
}
function raise(id){
 const entry=ensureEntry(id)
 entry.z=++zTop
 if(zTop>400){
   const ordered=[...shells.keys()].sort((a,b)=>(state[a]?.z||0)-(state[b]?.z||0))
   zTop=10
   ordered.forEach((k,i)=>{if(state[k])state[k].z=10+i;const sh=shells.get(k);if(sh)sh.style.zIndex=String(10+i)})
   entry.z=zTop=10+ordered.length
 }
 for(const [k,sh] of shells){
   sh.classList.toggle('isFront',k===id)
   if(k===id)sh.style.zIndex=String(entry.z)
 }
 saveState()
}
function applyShellRect(id,shell){
 const entry=ensureEntry(id)
 const clamped=clampWidgetRect(entry,{width:innerWidth,height:innerHeight},widgetMeta[id])
 Object.assign(entry,clamped)
 shell.style.left=entry.x+'px'
 shell.style.top=entry.y+'px'
 shell.style.width=entry.w+'px'
 shell.style.height=entry.collapsed?'auto':entry.h+'px'
 shell.style.zIndex=String(entry.z||++zTop)
 shell.classList.toggle('isCollapsed',!!entry.collapsed)
 const foldBtn=shell.querySelector('[data-wact="fold"]')
 if(foldBtn){
   foldBtn.title=entry.collapsed?'展开浮窗':'折叠成标题条'
   foldBtn.setAttribute('aria-label',foldBtn.title)
   foldBtn.setAttribute('aria-expanded',String(!entry.collapsed))
 }
 applyShellOpacity(id,shell)
}
function buildShell(id){
 const meta=widgetMeta[id]
 const shell=document.createElement('section')
 shell.className='wdWidget'
 shell.dataset.widget=id
 shell.setAttribute('role','region')
 shell.setAttribute('aria-label',titleFor(id)+'悬浮窗')

 const head=document.createElement('div')
 head.className='wdWidgetHead'
 head.title='拖动移动位置，拖至图表右侧或底部边缘可吸附停靠，双击折叠'
 const grip=document.createElement('span')
 grip.className='wdWidgetGrip'
 grip.append(iconSvg('M6 6h1.5v1.5H6zm0 3.25h1.5v1.5H6zm0 3.25h1.5v1.5H6zm6.5-6.5H14v1.5h-1.5zm0 3.25H14v1.5h-1.5zm0 3.25H14v1.5h-1.5z'))
 const title=document.createElement('strong')
 title.className='wdWidgetTitle'
 title.textContent=titleFor(id)
 const badge=document.createElement('span')
 badge.className='wdWidgetBadge'
 if(id==='keyboard')badge.textContent='键盘模式'
 else badge.hidden=true

 const controls=document.createElement('div')
 controls.className='wdWidgetCtrls'
 if(id==='alerts'){
   const expandBtn=makeIconBtn('expand','一键启动预警中心窗口','M4 9V4h5M16 11v5h-5M4 4l5.5 5.5M16 16l-5.5-5.5','预警窗口')
   expandBtn.onclick=e=>{
     e.stopPropagation()
     closeWidget('alerts',true)
     document.getElementById('alarmBtn')?.click()
   }
   controls.append(expandBtn)
 }
 const alphaBtn=makeIconBtn('alpha','调整透明度','M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm0 2v10a5 5 0 0 0 0-10Z')
 alphaBtn.setAttribute('aria-expanded','false')
 controls.append(alphaBtn)

 const foldBtn=makeIconBtn('fold','折叠成标题条','M4 10h12')
 foldBtn.onclick=e=>{
   e.stopPropagation()
   const entry=ensureEntry(id)
   entry.collapsed=!entry.collapsed
   if(entry.collapsed){
     const bar=shell.querySelector('.wdAlphaBar')
     if(bar)bar.hidden=true
     alphaBtn.setAttribute('aria-expanded','false')
   }
   applyShellRect(id,shell)
   saveState();renderDesk()
 }
 controls.append(foldBtn)
 const dockRightBtn=makeIconBtn('dockRight','停靠至右侧栏','M3 4h14v12H3zM12 4v12M6 10h4m-2-2 2 2-2 2')
 dockRightBtn.onclick=e=>{e.stopPropagation();dockWidget(id,'right')}
 controls.append(dockRightBtn)
 const dockBottomBtn=makeIconBtn('dockBottom','停靠至底部区域','M3 4h14v12H3zM3 11h14M10 6v4m-2-2 2 2 2-2')
 dockBottomBtn.onclick=e=>{e.stopPropagation();dockWidget(id,'bottom')}
 controls.append(dockBottomBtn)

 const closeBtn=makeIconBtn('close',id==='keyboard'?'关闭键盘模式':'关闭浮窗','M5 5l10 10M15 5 5 15')
 closeBtn.onclick=e=>{e.stopPropagation();closeWidget(id)}
 controls.append(closeBtn)

 head.append(grip,title,badge,controls)

 // Inline per-widget opacity control bar (toggled by alpha button).
 const alphaBar=document.createElement('div')
 alphaBar.className='wdAlphaBar'
 alphaBar.hidden=true
 const alphaLbl=document.createElement('span')
 alphaLbl.textContent='透明度'
 const alphaRange=document.createElement('input')
 alphaRange.type='range';alphaRange.min=String(MIN_OPACITY);alphaRange.max=String(MAX_OPACITY);alphaRange.step='5'
 alphaRange.className='wdAlphaRange'
 alphaRange.setAttribute('aria-label',titleFor(id)+'透明度')
 const alphaVal=document.createElement('output')
 alphaVal.className='wdAlphaVal'
 const alphaReset=document.createElement('button')
 alphaReset.type='button';alphaReset.className='wdAlphaReset';alphaReset.textContent='跟随默认';alphaReset.hidden=true
 alphaRange.oninput=e=>{
   e.stopPropagation()
   const entry=ensureEntry(id)
   entry.opacity=clampOpacity(alphaRange.value)
   applyShellOpacity(id,shell)
   saveState()
 }
 alphaReset.onclick=e=>{
   e.stopPropagation()
   const entry=ensureEntry(id)
   delete entry.opacity
   applyShellOpacity(id,shell)
   saveState()
 }
 alphaBtn.onclick=e=>{
   e.stopPropagation()
   const entry=ensureEntry(id)
   if(entry.collapsed){entry.collapsed=false;applyShellRect(id,shell)}
   const show=alphaBar.hidden
   alphaBar.hidden=!show
   alphaBtn.setAttribute('aria-expanded',String(show))
   if(show)applyShellOpacity(id,shell)
 }
 alphaBar.append(alphaLbl,alphaRange,alphaVal,alphaReset)

 const body=document.createElement('div')
 body.className='wdWidgetBody'
 shell.append(head,alphaBar,body)

 // Resize handles (east, west, south, south-east, south-west).
 for(const dir of ['e','w','s','se','sw']){
   const h=document.createElement('div')
   h.className='wdResize wdResize-'+dir
   h.dataset.dir=dir
   h.onpointerdown=e=>{
     if(e.button!==0||state[id]?.collapsed)return
     e.preventDefault();e.stopPropagation()
     window.getSelection?.()?.removeAllRanges?.()
     raise(id)
     const entry=ensureEntry(id)
     const start={px:e.clientX,py:e.clientY,x:entry.x,y:entry.y,w:entry.w,h:entry.h}
     h.setPointerCapture(e.pointerId)
     shell.classList.add('isDragging')
     document.body.classList.add('wdDragging')
     h.onpointermove=ev=>{
       if(!h.hasPointerCapture(ev.pointerId))return
       const dx=ev.clientX-start.px,dy=ev.clientY-start.py
       const vw=innerWidth,vh=innerHeight
       let {x,y,w,h:height}=start
       if(dir.includes('e'))w=start.w+dx
       if(dir.includes('w')){
         const maxLeft=start.x+start.w-meta.minW
         x=clamp(start.x+dx,EDGE_GAP,maxLeft)
         w=start.w+(start.x-x)
       }
       if(dir.includes('s'))height=start.h+dy
       const clamped=clampWidgetRect({x,y,w,h:height},{width:vw,height:vh},meta)
       Object.assign(entry,clamped)
       applyShellRect(id,shell)
     }
     h.onlostpointercapture=()=>{
       h.onpointermove=null
       shell.classList.remove('isDragging')
       document.body.classList.remove('wdDragging')
       saveState()
     }
   }
   shell.append(h)
 }

 // Drag titlebar to move & snap to right/bottom chart edges.
 head.onpointerdown=e=>{
   if(e.button!==0||e.target.closest('button'))return
   e.preventDefault();e.stopPropagation()
   window.getSelection?.()?.removeAllRanges?.()
   raise(id)
   const entry=ensureEntry(id)
   const start={px:e.clientX,py:e.clientY,x:entry.x,y:entry.y}
   let moved=false
   head.setPointerCapture(e.pointerId)
   shell.classList.add('isDragging')
   document.body.classList.add('wdDragging')
   draggingState={id,x:e.clientX,y:e.clientY}
   head.onpointermove=ev=>{
     if(!head.hasPointerCapture(ev.pointerId))return
     if(!moved&&Math.hypot(ev.clientX-start.px,ev.clientY-start.py)>4)moved=true
     const clamped=clampWidgetRect({
       x:start.x+ev.clientX-start.px,
       y:start.y+ev.clientY-start.py,
       w:entry.w,h:entry.h
     },{width:innerWidth,height:innerHeight},meta)
     entry.x=clamped.x;entry.y=clamped.y
     shell.style.left=entry.x+'px'
     shell.style.top=entry.y+'px'
     draggingState={id,x:ev.clientX,y:ev.clientY,pushed:pushedToSide(start.x+ev.clientX-start.px,entry.w)}
     if(moved){
       const bounds=measureSnapBounds()
       const zone=pickSnapZone({x:ev.clientX,y:ev.clientY,altKey:ev.altKey},bounds)
       showSnapPreview(zone,id,bounds)
     }
   }
   head.onlostpointercapture=()=>{
     const dropZone=moved?activeSnapZone:''
     head.onpointermove=null
     draggingState=null
     hideSnapPreview()
     shell.classList.remove('isDragging')
     document.body.classList.remove('wdDragging')
     if(dropZone==='right'||dropZone==='bottom'){
       dockWidget(id,dropZone)
       return
     }
     saveState()
   }
 }
 head.ondblclick=e=>{
   if(e.target.closest('button'))return
   foldBtn.click()
 }
 // Isolate pointer/wheel/context events from underlying K-line canvas.
 shell.addEventListener('pointerdown',e=>{e.stopPropagation();raise(id)})
 shell.addEventListener('wheel',e=>e.stopPropagation(),{passive:true})
 shell.addEventListener('contextmenu',e=>e.stopPropagation())
 return shell
}

// === Docked Right (#wdRightDock) & Unified Bottom Tabbed Dock (#wdBottomDock) ===
function syncRightDock(){
 if(!rightDock)return
 const ids=availableIds.filter(id=>isNonNativeRightDocked(id))
 rightDock.replaceChildren()
 rightDock.hidden=!ids.length
 if(!ids.length)return
 if(rightDock.parentNode===sidebar)sidebar.append(rightDock)
 for(const id of ids){
   const node=getContentNode(id)
   if(!node)continue
   const card=document.createElement('section')
   card.className='wdDockedCard'
   card.dataset.dockWidget=id
   const head=document.createElement('div')
   head.className='wdDockedHead'
   head.title='点击折叠或展开 · 向左拖出可变为悬浮控件'
   const hTitle=document.createElement('strong')
   hTitle.textContent=titleFor(id)
   const ctrls=document.createElement('div')
   ctrls.className='wdDockedCtrls'
   if(id==='alerts'){
     const exp=makeIconBtn('expand','一键启动预警中心窗口','M4 9V4h5M16 11v5h-5M4 4l5.5 5.5M16 16l-5.5-5.5','预警窗口')
     exp.onclick=e=>{e.stopPropagation();closeWidget('alerts',true);document.getElementById('alarmBtn')?.click()}
     ctrls.append(exp)
   }
   const isFold=!!state[id]?.collapsed
   card.classList.toggle('isFolded',isFold)
   const foldBtn=makeIconBtn('fold',isFold?'展开面板':'折叠面板',isFold?'M5 8l5 5 5-5':'M5 12l5-5 5 5')
   foldBtn.onclick=e=>{
     e.stopPropagation()
     const en=ensureEntry(id)
     en.collapsed=!en.collapsed
     saveState();syncRightDock()
   }
   const toBottom=makeIconBtn('dockBottom','移至底部停靠区','M3 4h14v12H3zM3 11h14M10 6v4m-2-2 2 2 2-2')
   toBottom.onclick=e=>{e.stopPropagation();dockWidget(id,'bottom')}
   const toFloat=makeIconBtn('float','拆出为悬浮窗','M3 4h14v12H3zM9 11l5-5m-4 0h4v4')
   toFloat.onclick=e=>{e.stopPropagation();mountFloating(id)}
   const toClose=makeIconBtn('close',id==='keyboard'?'关闭键盘模式':'关闭面板','M5 5l10 10M15 5 5 15')
   toClose.onclick=e=>{e.stopPropagation();closeWidget(id)}
   ctrls.append(foldBtn,toBottom,toFloat,toClose)
   bindTearOff(head,id,{
     ignoreZone:'right',
     onClick:e=>{if(!e.target.closest('button'))foldBtn.click()}
   })
   head.append(hTitle,ctrls)

   const body=document.createElement('div')
   body.className='wdDockedBody'
   node.classList.remove('wdInFloat','wdInBottom','wdClosed')
   if(id==='paper')node.classList.remove('ptFold')
   node.classList.add('wdInRight')
   body.append(node)
   card.append(head,body)
   rightDock.append(card)
   if(id==='alerts')renderAlertWidget()
   if(id==='keyboard')renderKeyWidget()
 }
}

// Shared drag-to-tear-off helper for bottom dock tabs and sidebar panel headers.
function bindTearOff(el,id,{ignoreZone='',onClick,when}={}){
 el.addEventListener('pointerdown',e=>{
   if(e.button!==0||e.target.closest('button:not(.wdBottomTab)')||when&&!when())return
   const startX=e.clientX,startY=e.clientY
   let tornOff=false
   let activeShell=null
   let leftHome=false
   const home=sidebar.offsetWidth>40?sidebar.getBoundingClientRect():hiddenSidebarSpot()
   const onMove=ev=>{
     const dist=Math.hypot(ev.clientX-startX,ev.clientY-startY)
     if(!tornOff){
       if(dist<10)return
       tornOff=true
       window.getSelection?.()?.removeAllRanges?.()
       document.body.classList.add('wdDragging')
       const meta=widgetMeta[id]
       const entry=ensureEntry(id)
       const pos=clampWidgetRect({x:ev.clientX-(entry.w||meta.w)/2,y:ev.clientY-18,w:entry.w||meta.w,h:entry.h||meta.h},{width:innerWidth,height:innerHeight},meta)
       Object.assign(entry,pos)
       mountFloating(id)
       // A finger keeps reporting to the element it first touched. Keep that element in
       // the page after the docks rebuild, or Safari may never report the release.
       if(!el.isConnected){el.hidden=true;el.dataset.dragSource='';document.body.append(el)}
       activeShell=shells.get(id)
       activeShell?.classList.add('isDragging')
       draggingState={id,home,x:ev.clientX,y:ev.clientY}
       return
     }
     const meta=widgetMeta[id]
     const entry=ensureEntry(id)
     const clamped=clampWidgetRect({x:ev.clientX-entry.w/2,y:ev.clientY-18,w:entry.w,h:entry.h},{width:innerWidth,height:innerHeight},meta)
     entry.x=clamped.x;entry.y=clamped.y
     if(activeShell){
       activeShell.style.left=entry.x+'px'
       activeShell.style.top=entry.y+'px'
     }
     draggingState={id,home,x:ev.clientX,y:ev.clientY,pushed:pushedToSide(ev.clientX-entry.w/2,entry.w)}
     const bounds=measureSnapBounds()
     let zone=pickSnapZone({x:ev.clientX,y:ev.clientY,altKey:ev.altKey},bounds)
     // A short pull on a bottom tab detaches it. Once it has moved away, its old place counts again.
     if(Math.hypot(ev.clientX-startX,ev.clientY-startY)>=48)leftHome=true
     if(ignoreZone==='bottom'&&zone==='bottom'&&!leftHome)zone=''
     showSnapPreview(zone,id,bounds)
   }
   const finish=ev=>{
     window.removeEventListener('pointermove',onMove)
     window.removeEventListener('pointerup',finish)
     window.removeEventListener('pointercancel',finish)
     if(!tornOff){
       if(ev.type==='pointerup'&&onClick)onClick(ev)
       return
     }
     if('dragSource' in el.dataset)el.remove()
     const dropZone=activeSnapZone
     draggingState=null
     hideSnapPreview()
     activeShell?.classList.remove('isDragging')
     document.body.classList.remove('wdDragging')
     if(dropZone==='right'||dropZone==='bottom'){
       dockWidget(id,dropZone)
       return
     }
     saveState()
   }
   window.addEventListener('pointermove',onMove)
   window.addEventListener('pointerup',finish)
   window.addEventListener('pointercancel',finish)
 })
}

// Panels must never leave the page, because other code redraws them at any time.
// A panel on its way elsewhere goes home before its old bottom pane is dropped.
function dropPane(pane){
 const a=anchors.get(pane.dataset.pane)
 if(a&&pane.contains(a.el))restoreAnchor(pane.dataset.pane)
 pane.remove()
}
function syncBottomDock(){
 if(!bottomDock||!bottomTabs||!bottomCtrls||!bottomBody)return
 const customBottomIds=availableIds.filter(id=>isDockedInZone(id,'bottom'))
 const paperActive=document.body.classList.contains('ptActive')
 const paperShouldJoin=paperActive&&!state.paper?.floating&&!state.paper?.closed&&state.paper?.dockZone!=='right'&&state.paper?.dockZone!=='bottom'
 const paperEl=anchors.get('paper')?.el

 if(!customBottomIds.length){
   bottomDock.hidden=true
   bottomDock.classList.remove('isFolded')
   bottomTabs.replaceChildren()
   bottomCtrls.replaceChildren()
   for(const pane of [...bottomBody.children])dropPane(pane)
   return
 }

 const tabs=paperShouldJoin?['paper',...customBottomIds]:[...customBottomIds]
 if(!tabs.includes(bottomActiveTab))bottomActiveTab=tabs[tabs.length-1]

 bottomDock.hidden=false
 bottomDock.style.setProperty('--wdBottomH',clampBottomHeight(bottomHeight,innerHeight)+'px')
 bottomDock.classList.toggle('isFolded',bottomFolded)
 if(!bottomFolded)foldedForSidebar=false

 // If paper is not supposed to be in bottomDock right now, restore it cleanly if still inside.
 if(!tabs.includes('paper')&&paperEl&&bottomBody.contains(paperEl)){
   restoreAnchor('paper')
 }

 bottomTabs.replaceChildren()
 for(const tid of tabs){
   const tab=document.createElement('button')
   tab.type='button'
   tab.role='tab'
   tab.className='wdBottomTab'
   tab.dataset.tab=tid
   tab.title='点击切换 · 向上拖出即可变为悬浮控件'
   tab.setAttribute('aria-selected',String(tid===bottomActiveTab))
   tab.textContent=titleFor(tid)
   bindTearOff(tab,tid,{
     ignoreZone:'bottom',
     onClick:()=>{
       bottomActiveTab=tid
       if(bottomFolded)bottomFolded=false
       syncBottomDock()
       updateSidebarState()
     }
   })
   tab.onkeydown=e=>{
     if(e.key==='Enter'||e.key===' '){
       e.preventDefault()
       bottomActiveTab=tid
       if(bottomFolded)bottomFolded=false
       syncBottomDock()
       updateSidebarState()
     }
   }
   bottomTabs.append(tab)
 }

 const aid=bottomActiveTab
 bottomCtrls.replaceChildren()
 if(aid==='alerts'){
   const exp=makeIconBtn('expand','一键启动预警中心窗口','M4 9V4h5M16 11v5h-5M4 4l5.5 5.5M16 16l-5.5-5.5','预警窗口')
   exp.onclick=()=>{closeWidget('alerts',true);document.getElementById('alarmBtn')?.click()}
   bottomCtrls.append(exp)
   const sep=document.createElement('span')
   sep.className='wdCtrlSep'
   sep.setAttribute('aria-hidden','true')
   bottomCtrls.append(sep)
 }
 const toRight=makeIconBtn('dockRight','移至右侧栏','M3 4h14v12H3zM12 4v12M6 10h4m-2-2 2 2-2 2')
 toRight.onclick=()=>dockWidget(aid,'right')
 const toFloat=makeIconBtn('float','拆出为悬浮窗','M3 4h14v12H3zM9 11l5-5m-4 0h4v4')
 toFloat.onclick=()=>mountFloating(aid)
 const foldBtn=makeIconBtn('fold',bottomFolded?'展开底部停靠区':'收起底部停靠区',bottomFolded?'M5 12l5-5 5 5':'M5 8l5 5 5-5')
 foldBtn.onclick=()=>{bottomFolded=!bottomFolded;syncBottomDock();updateSidebarState()}
 bottomCtrls.append(toRight,toFloat,foldBtn)
 if(!(aid==='paper'&&paperShouldJoin)){
   const closeBtn=makeIconBtn('close',aid==='keyboard'?'关闭键盘模式':'关闭此面板','M5 5l10 10M15 5 5 15')
   closeBtn.onclick=()=>closeWidget(aid)
   bottomCtrls.append(closeBtn)
 }

 // Mount each tab's DOM node inside its pane without destroying event handlers.
 const existingPanes=new Map()
 for(const pane of bottomBody.querySelectorAll(':scope > .wdBottomPane')){
   existingPanes.set(pane.dataset.pane,pane)
 }
 const keep=new Set(tabs)
 for(const [pid,pane] of existingPanes){
   if(!keep.has(pid))dropPane(pane)
 }
 for(const tid of tabs){
   let pane=existingPanes.get(tid)
   if(!pane){
     pane=document.createElement('div')
     pane.className='wdBottomPane'
     pane.dataset.pane=tid
     bottomBody.append(pane)
   }
   const node=getContentNode(tid)
   if(node){
     node.classList.remove('wdInFloat','wdInRight','wdClosed')
     if(tid==='cnBook')node.open=true
     if(tid==='eventBox')node.hidden=false
     if(tid==='paper')node.classList.remove('ptFold')
     node.classList.add('wdInBottom')
     if(node.parentNode!==pane)pane.append(node)
   }
   pane.hidden=tid!==bottomActiveTab
   if(tid==='alerts')renderAlertWidget()
   if(tid==='keyboard')renderKeyWidget()
 }
}

// Fold the open bottom panel to make room for the sidebar, or undo exactly that fold.
// Positions can sit in their own panel next to the tabbed one, so both are handled.
function foldBottom(on){
 if(bottomDock&&!bottomDock.hidden&&bottomFolded!==on&&(on||foldedForSidebar)){
   bottomFolded=on
   syncBottomDock()
   foldedForSidebar=on
   updateSidebarState()
 }
 const paper=document.querySelector('main>section>#paperDock')
 if(paper&&paper.classList.contains('ptFold')!==on&&(on||paperFoldedForSidebar)){
   document.getElementById('ptFold').click()
   paperFoldedForSidebar=on
 }
}

function updateSidebarState(){
 const sidebarIds=availableIds.filter(id=>widgetMeta[id].sidebar)
 const anyDockedVisible=sidebarIds.some(id=>{
   const a=anchors.get(id)
   if(!a)return false
   const st=state[id]
   if(st?.floating||st?.closed||st?.dockZone==='bottom')return false
   return !a.el.classList.contains('moduleOff')&&!a.el.hidden
 })
 const anyRightCustom=availableIds.some(id=>isNonNativeRightDocked(id))
 // The order form counts on either sidebar tab, since the other tab leads to it.
 const ticketDocked=document.body.classList.contains('ptActive')&&!state.ticket?.floating&&state.ticket?.dockZone!=='bottom'
 const anyDetached=sidebarIds.some(id=>state[id]?.floating||state[id]?.closed||state[id]?.dockZone==='bottom')
 const noWatchPage=!anyDockedVisible&&!anyRightCustom&&anyDetached
 document.body.classList.toggle('widgetsSidebarEmpty',noWatchPage&&!ticketDocked)
 // With only the order form left, stay on it instead of offering an empty watchlist tab.
 const onlyTicket=noWatchPage&&ticketDocked&&!phoneLayout.matches
 document.body.classList.toggle('ticketOnly',onlyTicket)
 if(onlyTicket&&!document.body.classList.contains('ptOrder'))document.getElementById('ptTrade')?.click()
 // Keep float-button visibility synced.
 document.getElementById("miniCurrent").disabled=miniIds.every(k=>state[k]?.floating||state[k]?.dockZone)
 for(const btn of document.querySelectorAll('.wdFloatBtn[data-float]')){
   const id=btn.dataset.float
   if(isMini(id)){
     btn.disabled=miniIds.every(k=>state[k]?.floating||state[k]?.dockZone)
     continue
   }
   btn.hidden=!!state[id]?.floating||state[id]?.dockZone==='bottom'||isNonNativeRightDocked(id)
 }
 requestAnimationFrame(()=>{
   globalThis.deskTools?.resizeBoards?.()
   if(typeof draw==='function')draw()
 })
}

// Signals hide themselves while empty, unless the user placed the panel there.
function keepSignals(){
 const box=anchors.get('eventBox')?.el
 if(!box)return
 const kept=isDockedInZone('eventBox','right')
 if(box.classList.contains('wdKept')===kept)return
 box.classList.toggle('wdKept',kept)
 globalThis.dashboard?.events?.()
}
function syncDocks(){
 queueSideLayout()
 keepSignals()
 syncRightDock()
 syncBottomDock()
 settleTicket()
 updateSidebarState()
 renderMiniK(true)
}

// The order form can live outside the sidebar. Its sidebar tab would then be empty,
// so the sidebar shows the watchlist and an order request goes to the form itself.
function settleTicket(){
 const st=state.ticket,detached=!phoneLayout.matches&&(!!st?.floating||isDockedInZone('ticket','bottom'))
 document.body.classList.toggle('ticketDetached',detached)
 if(!detached||!document.body.classList.contains('ptActive')||!document.body.classList.contains('ptOrder'))return
 document.getElementById('ptWatch')?.click()
 if(st.floating)return raise('ticket')
 bottomActiveTab='ticket'
 bottomFolded=false
 syncBottomDock()
}

function ensurePaperReady(){
 const pd=globalThis.paperDesk
 if(!pd)return
 const cur=pd.layout()
 if(!cur.enabled){
   pd.applyLayout({...cur,enabled:true,fold:false})
 }
}

function mountFloating(id){
 if(isMini(id)&&phoneLayout.matches)return
 if(!availableIds.includes(id))return
 const entry=ensureEntry(id)
 if(isMini(id)&&!entry.symbol&&stock&&stock!==demoStock)entry.symbol=stock.name
 entry.floating=true
 entry.closed=false
 entry.dockZone=''
 let shell=shells.get(id)
 if(!shell){
   shell=buildShell(id)
   shells.set(id,shell)
   layer.append(shell)
   // Open fully inside short screens, so the lower half stays reachable.
   if(shortWide.matches&&!draggingState&&!document.body.classList.contains('wdDragging')){
     entry.h=Math.max(widgetMeta[id].minH,Math.min(entry.h,innerHeight-HEADER_SAFE_TOP-6))
     entry.y=Math.max(HEADER_SAFE_TOP,Math.min(entry.y,innerHeight-entry.h-6))
     // Leave the sidebar arrow free, both beside an open sidebar and at the edge.
     entry.x=Math.max(6,Math.min(entry.x,innerWidth-SHORT_SIDE_W-entry.w-20))
   }
 }
 const body=shell.querySelector('.wdWidgetBody')
 if(isMini(id)){
   const mini=miniPanel(id)
   mini.classList.remove('wdInRight','wdInBottom')
   body.append(mini)
   paintMini(minis.get(id))
 }else if(id==='keyboard'){
   keyContent.classList.remove('wdInRight','wdInBottom')
   if(keyContent.parentNode!==body)body.append(keyContent)
   renderKeyWidget()
 }else if(id==='alerts'){
   alertContent.classList.remove('wdInRight','wdInBottom')
   if(alertContent.parentNode!==body)body.append(alertContent)
   renderAlertWidget()
 }else{
   if(id==='paper'||id==='ticket')ensurePaperReady()
   const a=anchors.get(id)
   if(a){
     a.el.classList.remove('wdClosed','wdInRight','wdInBottom')
     if(id==='cnBook')a.el.open=true
     if(id==='eventBox')a.el.hidden=false
     if(id==='paper')a.el.classList.remove('ptFold')
     if(a.el.parentNode!==body)body.append(a.el)
     a.el.classList.add('wdInFloat')
   }
 }
 applyShellRect(id,shell)
 raise(id)
 syncDocks()
 saveState()
 renderDesk()
}

function dockWidget(id,zone=''){
 if(!availableIds.includes(id))return
 if(!zone&&!widgetMeta[id]?.dockable)return closeWidget(id,true)
 const entry=ensureEntry(id)
 const shell=shells.get(id)
 // Back in the page first: other panels redraw while this one moves.
 if(shell){restoreAnchor(id);shell.remove();shells.delete(id)}
 entry.floating=false
 entry.closed=false
 entry.collapsed=false

 if(!zone){
   entry.dockZone=''
   restoreAnchor(id)
   if(id==='paper')anchors.get('paper')?.el.classList.remove('ptFold')
   syncDocks()
   saveState()
   renderDesk()
   return
 }

 if(zone==='right'){
   if(document.body.classList.contains('sideOff'))document.getElementById('sideToggle')?.click()
   if(nativeRightIds.has(id)){
     entry.dockZone='right'
     restoreAnchor(id)
     if(id==='ticket'){
       ensurePaperReady()
       document.getElementById('ptTrade')?.click()
     }else{
       if(document.body.classList.contains('ptOrder'))document.getElementById('ptWatch')?.click()
       if(id==='cnBook')restoreBook()
     }
   }else{
     entry.dockZone='right'
     if(id==='paper')ensurePaperReady()
     if(id==='keyboard'){keyMode=true;syncKeyModeUI()}
     if(document.body.classList.contains('ptOrder'))document.getElementById('ptWatch')?.click()
   }
   syncDocks()
   saveState()
   renderDesk()
   requestAnimationFrame(()=>{
     // Positions left open at the bottom may have claimed the space again.
     if(isDockedInZone(id,'right')&&document.body.classList.contains('sideOff'))document.getElementById('sideToggle')?.click()
     const card=rightDock?.querySelector('.wdDockedCard[data-dock-widget="'+id+'"]')
     card?.scrollIntoView?.({block:'nearest'})
   })
   return
 }

 if(zone==='bottom'){
   const otherBottom=availableIds.some(k=>k!==id&&isDockedInZone(k,'bottom'))
   if(id==='paper'&&!otherBottom){
     entry.dockZone=''
     ensurePaperReady()
     restoreAnchor('paper')
     anchors.get('paper')?.el.classList.remove('ptFold')
   }else{
     entry.dockZone='bottom'
     if(id==='paper'||id==='ticket')ensurePaperReady()
     if(id==='keyboard'){keyMode=true;syncKeyModeUI()}
     bottomActiveTab=id
     bottomFolded=false
   }
   syncDocks()
   saveState()
   renderDesk()
 }
}

function closeWidget(id,silent=false){
 if(id==='keyboard'){
   setKeyMode(false)
   return
 }
 const entry=ensureEntry(id)
 entry.floating=false
 entry.closed=true
 entry.collapsed=false
 entry.dockZone=''
 const a=anchors.get(id)
 if(a){
   restoreAnchor(id)
   if(widgetMeta[id].sidebar)a.el.classList.add('wdClosed')
 }else{
   if(isMini(id))discardMini(id)
   const node=isMini(id)?null:getContentNode(id)
   node?.classList.remove('wdInFloat','wdInRight','wdInBottom')
   node?.remove()
 }
 const shell=shells.get(id)
 if(shell){shell.remove();shells.delete(id)}
 syncDocks()
 saveState()
 renderDesk()
 if(!silent)pulseMenuBtn()
}

function resetAllWidgets(){
 loadSidePrefs()
 for(const id of availableIds){
   if(id==='keyboard'){
     if(keyMode){
       const base=defaultWidgetRect('keyboard',{width:innerWidth,height:innerHeight})
       state.keyboard={...base,floating:true,collapsed:false,closed:false,dockZone:'',z:++zTop}
       mountFloating('keyboard')
     }else{
       const sh=shells.get('keyboard')
       if(sh){sh.remove();shells.delete('keyboard')}
       delete state.keyboard
     }
     continue
   }
   if(!widgetMeta[id].dockable){
     const sh=shells.get(id)
     if(sh){sh.remove();shells.delete(id)}
     if(isMini(id))discardMini(id)
     const node=isMini(id)?null:getContentNode(id)
     node?.classList.remove('wdInFloat','wdInRight','wdInBottom')
     node?.remove()
     delete state[id]
     continue
   }
   const sh=shells.get(id)
   if(sh){sh.remove();shells.delete(id)}
   restoreAnchor(id)
   delete state[id]
 }
 bottomFolded=false
 bottomActiveTab=''
 saveState()
 syncDocks()
 renderDesk()
}

// Drag-resize bottom dock height smoothly.
if(bottomGrip){
 bottomGrip.onpointerdown=e=>{
   if(e.button!==0)return
   e.preventDefault()
   const startY=e.clientY,startH=bottomDock.classList.contains('isFolded')?MIN_BOTTOM_H:bottomHeight
   bottomGrip.setPointerCapture(e.pointerId)
   document.body.classList.add('wdDragging')
   bottomGrip.onpointermove=ev=>{
     if(!bottomGrip.hasPointerCapture(ev.pointerId))return
     const nextH=startH+(startY-ev.clientY)
     if(nextH<96){
       bottomFolded=true
     }else{
       bottomFolded=false
       bottomHeight=clampBottomHeight(nextH,innerHeight)
     }
     bottomDock.style.setProperty('--wdBottomH',bottomHeight+'px')
     bottomDock.classList.toggle('isFolded',bottomFolded)
     globalThis.deskTools?.resizeBoards?.()
     if(typeof draw==='function')draw()
   }
   bottomGrip.onlostpointercapture=()=>{
     bottomGrip.onpointermove=null
     document.body.classList.remove('wdDragging')
     saveState()
     syncBottomDock()
     updateSidebarState()
   }
 }
}

// Keep unified bottom dock synchronized when paper trading mode toggles on/off.
let paperMode=''
new MutationObserver(()=>{
 settleTicket()
 // Opening paper trading can bring back a sidebar that had nothing left to show.
 const mode=['ptActive','ptOrder'].filter(name=>document.body.classList.contains(name)).join()
 if(mode!==paperMode){paperMode=mode;updateSidebarState()}
 if(availableIds.some(id=>isDockedInZone(id,'bottom'))){
   syncBottomDock()
 }
}).observe(document.body,{attributes:true,attributeFilter:['class']})

// === Live Alerts Widget (#alertFloatPanel) ===
function renderAlertWidget(){
 const snap=globalThis.deskTools?.alertSnapshot?.()
 if(!snap)return
 const ruleCount=alertContent.querySelector('#afRuleCount')
 const histCount=alertContent.querySelector('#afHistCount')
 if(ruleCount)ruleCount.textContent=String(snap.rules.length)
 if(histCount)histCount.textContent=String(snap.history.length)
 for(const btn of alertContent.querySelectorAll('[data-aftab]')){
   btn.setAttribute('aria-pressed',String(btn.dataset.aftab===alertTab))
 }
 const body=alertContent.querySelector('#afBody')
 if(!body)return
 body.replaceChildren()
 if(alertTab==='history'){
   if(!snap.history.length){
     const p=document.createElement('p');p.className='afEmpty';p.textContent='暂无触发记录';body.append(p);return
   }
   for(const line of snap.history){
     const row=document.createElement('div');row.className='afHistRow';row.textContent=line
     body.append(row)
   }
   return
 }
 if(!snap.rules.length){
   const wrap=document.createElement('div');wrap.className='afEmpty'
   const p=document.createElement('p');p.textContent='还没有监控中的预警规则'
   wrap.append(p);body.append(wrap);return
 }
 for(const r of snap.rules){
   const card=document.createElement('div')
   card.className='afCard'+(r.active?'':' isPaused')
   const main=document.createElement('div');main.className='afMain'
   const sym=document.createElement('button');sym.type='button';sym.className='afSym'
   sym.textContent=r.title?r.title+' · '+r.name:r.name
   sym.title='点击切换主图到 '+r.name
   sym.onclick=()=>globalThis.deskTools?.selectAlertSymbol?.(r.name)
   const st=document.createElement('small')
   st.className=!r.active?'isPaused':r.state.startsWith('监测中')?'isLive':'isWait'
   st.textContent=r.state
   const cond=document.createElement('p');cond.textContent=r.condition
   main.append(sym,st,cond)
   const toggle=document.createElement('button');toggle.type='button';toggle.className='afToggle'
   toggle.textContent=r.active?'暂停':'启用'
   toggle.onclick=()=>globalThis.deskTools?.toggleAlertRule?.(r.index)
   card.append(main,toggle)
   body.append(card)
 }
}
for(const btn of alertContent.querySelectorAll('[data-aftab]')){
 btn.onclick=e=>{e.stopPropagation();alertTab=btn.dataset.aftab;renderAlertWidget()}
}
globalThis.deskTools?.onAlertChange?.(()=>{
 if(shells.has('alerts')||isDockedInZone('alerts','right')||isDockedInZone('alerts','bottom'))renderAlertWidget()
})

// === Keyboard Mode & Inline Editable Shortcut Widget ===
function syncKeyModeUI(){
 document.body.classList.toggle('keyboardMode',keyMode)
 const topBtn=document.getElementById('keyModeBtn')
 if(topBtn){
   const docked=keyMode&&(state.keyboard?.dockZone==='right'||state.keyboard?.dockZone==='bottom')
   topBtn.setAttribute('aria-pressed',String(keyMode))
   topBtn.classList.toggle('on',keyMode&&!docked)
   topBtn.classList.toggle('isDocked',docked)
   topBtn.title=docked?'键盘模式已停靠（点击关闭）':keyMode?'关闭键盘模式（隐藏快捷键悬浮窗）':'开启键盘模式并显示快捷键悬浮窗'
 }
 const deskCheck=document.getElementById('deskKeyMode')
 if(deskCheck)deskCheck.checked=keyMode
}
function stopRecording(){
 if(!recordingId)return
 recordingId=''
 globalThis.keyDesk?.setCapturing(false)
}
function setKeyMode(on){
 keyMode=!!on
 syncKeyModeUI()
 if(keyMode){
   const kz=state.keyboard?.dockZone
   if(kz==='right'||kz==='bottom')dockWidget('keyboard',kz)
   else mountFloating('keyboard')
 }else{
   stopRecording()
   if(state.keyboard){state.keyboard.floating=false;state.keyboard.closed=true;state.keyboard.dockZone=''}
   const sh=shells.get('keyboard')
   if(sh){sh.remove();shells.delete('keyboard')}
   keyContent.classList.remove('wdInFloat','wdInRight','wdInBottom')
   keyContent.remove()
   syncDocks()
   saveState()
   renderDesk()
 }
}

function renderKeyWidget(){
 const api=globalThis.keyDesk
 if(!api)return
 const list=keyContent.querySelector('#kfList')
 if(!list)return
 const bindings=api.getBindings()
 const byId=new Map(api.actions.map(a=>[a[0],a]))
 const frag=document.createDocumentFragment()
 for(const [groupName,ids] of api.sections){
   const sec=document.createElement('div')
   sec.className='kfGroup'
   const h=document.createElement('div')
   h.className='kfGroupTitle'
   h.textContent=groupName
   sec.append(h)
   const grid=document.createElement('div')
   grid.className='kfGrid'
   for(const id of ids){
     const item=byId.get(id)
     if(!item)continue
     const [,label]=item
     const row=document.createElement('div')
     row.className='kfRow'
     row.dataset.action=id
     const name=document.createElement('span')
     name.textContent=label
     const keyBtn=document.createElement('button')
     keyBtn.type='button'
     keyBtn.className='kfKey'+(recordingId===id?' on':'')
     keyBtn.textContent=recordingId===id?'请按键…':api.keyLabel(bindings[id])
     keyBtn.title=recordingId===id?'按下新按键，退格清除，Esc 取消':'点击更改「'+label+'」快捷键'
     keyBtn.setAttribute('aria-label',label+' '+keyBtn.textContent)
     keyBtn.onclick=e=>{
       e.stopPropagation()
       const statusEl=keyContent.querySelector('#kfStatus')
       if(recordingId===id){stopRecording();if(statusEl)statusEl.textContent='';renderKeyWidget();return}
       recordingId=id
       api.setCapturing(true)
       if(statusEl)statusEl.textContent='请按下新按键（退格清除 · Esc 取消）'
       renderKeyWidget()
       keyContent.querySelector('.kfKey.on')?.focus({preventScroll:true})
     }
     row.append(name,keyBtn)
     grid.append(row)
   }
   sec.append(grid)
   frag.append(sec)
 }
 list.replaceChildren(frag)
}

keyContent.querySelector('#kfReset').onclick=e=>{
 e.stopPropagation()
 stopRecording()
 const res=globalThis.keyDesk?.resetBindings()
 const statusEl=keyContent.querySelector('#kfStatus')
 if(statusEl)statusEl.textContent=res?.ok?'已恢复默认快捷键':(res?.error||'恢复失败')
 renderKeyWidget()
}
keyContent.querySelector('#kfPractice').onclick=e=>{
 e.stopPropagation()
 stopRecording()
 globalThis.keyDesk?.openGuide()
}
keyContent.querySelector('#kfFull').onclick=e=>{
 e.stopPropagation()
 stopRecording()
 document.getElementById('keyboardSettings')?.click()
}

// Capture inline key rebinding when recording inside the keyboard panel (floating or docked).
document.addEventListener('keydown',e=>{
 if(!recordingId||!keyMode)return
 const api=globalThis.keyDesk
 if(!api)return
 if(e.isComposing)return
 if(e.ctrlKey||e.metaKey||e.altKey)return
 const k=(e.shiftKey?'Shift+':'')+e.code.replace(/^(Key|Digit)/,'')
 if(!api.isValid(k)&&!['Escape','Backspace'].includes(e.key))return
 e.preventDefault();e.stopImmediatePropagation()
 const statusEl=keyContent.querySelector('#kfStatus')
 if(e.key==='Escape'){
   stopRecording()
   if(statusEl)statusEl.textContent='已取消修改'
   renderKeyWidget();return
 }
 const targetId=recordingId
 const nextKey=e.key==='Backspace'?'':k
 const res=api.setBinding(targetId,nextKey)
 if(!res.ok){
   if(statusEl)statusEl.textContent=res.error
   return
 }
 stopRecording()
 if(statusEl)statusEl.textContent=nextKey?'已更新为 '+api.keyLabel(nextKey):'已清除该快捷键'
 renderKeyWidget()
},true)

globalThis.keyDesk?.onChange(ev=>{
 if(ev?.fired&&keyMode){
   const row=keyContent.querySelector('.kfRow[data-action="'+ev.fired+'"]')
   if(row){
     row.classList.remove('isFired')
     void row.offsetWidth
     row.classList.add('isFired')
     clearTimeout(flashTimer)
     flashTimer=setTimeout(()=>row.classList.remove('isFired'),520)
   }
   return
 }
 if(keyMode)renderKeyWidget()
})

// Panels that live in the sidebar keep their own header, so dragging is bound once here.
// The same header travels with the panel and must stay inert in a window, a bottom tab or on phones.
for(const [id,head] of [['watch','#watchModule>h3'],['cnBook','#cnBook>summary'],['eventBox','#eventBox>h3'],['ticket','#ticket>.ptTicketTop']]){
 const el=anchors.has(id)&&document.querySelector(head)
 if(el)bindTearOff(el,id,{ignoreZone:'right',when:()=>!phoneLayout.matches&&sidebar.contains(el)})
}

// Bind detach buttons inside modules & alert dialog toggle.
for(const btn of document.querySelectorAll('.wdFloatBtn[data-float]')){
 btn.addEventListener('click',e=>{
   e.preventDefault();e.stopPropagation()
   if(isMini(btn.dataset.float))openMini(true)
   else mountFloating(btn.dataset.float)
 })
}
document.getElementById('miniCurrent').onclick=()=>openMini()
const alarmFloatBtn=document.getElementById('alarmFloatBtn')
if(alarmFloatBtn)alarmFloatBtn.onclick=e=>{
 e.stopPropagation()
 const dlg=document.getElementById('alarmDialog')
 if(dlg?.open)dlg.close()
 mountFloating('alerts')
}
const keyModeBtn=document.getElementById('keyModeBtn')
if(keyModeBtn)keyModeBtn.onclick=()=>setKeyMode(!keyMode)
const deskKeyMode=document.getElementById('deskKeyMode')
if(deskKeyMode)deskKeyMode.onchange=()=>setKeyMode(deskKeyMode.checked)
const widgetsResetBtn=document.getElementById('widgetsReset')
if(widgetsResetBtn)widgetsResetBtn.onclick=resetAllWidgets

// Quick bottom dock entry (#widgetMenuBtn + #widgetPopover) to manage widgets & opacity.
const menuBtn=document.getElementById('widgetMenuBtn')
const menuBadge=document.getElementById('widgetBadge')
const popover=document.getElementById('widgetPopover')
let pulseTimer=null
function pulseMenuBtn(){
 if(!menuBtn)return
 menuBtn.classList.remove('wdPulse')
 void menuBtn.offsetWidth
 menuBtn.classList.add('wdPulse')
 clearTimeout(pulseTimer)
 pulseTimer=setTimeout(()=>menuBtn.classList.remove('wdPulse'),1400)
}
function hidePopover(){
 if(!popover||popover.hidden)return
 popover.hidden=true
 menuBtn?.setAttribute('aria-expanded','false')
}
function positionPopover(){
 if(!popover||!menuBtn||popover.hidden)return
 const r=menuBtn.getBoundingClientRect()
 const w=popover.offsetWidth||340
 const h=popover.offsetHeight||360
 const left=clamp(r.left,8,Math.max(8,innerWidth-w-8))
 const openAbove=r.bottom+h+10>innerHeight
 const top=openAbove
   ?clamp(r.top-h-6,52,Math.max(52,innerHeight-h-8))
   :clamp(r.bottom+6,52,Math.max(52,innerHeight-h-8))
 popover.style.left=Math.round(left)+'px'
 popover.style.top=Math.round(top)+'px'
}
function statusMetaFor(id){
 const meta=widgetMeta[id],st=state[id]
 const isFloat=!!st?.floating
 const isClosed=meta.sidebar?!!st?.closed:(!isFloat&&!st?.dockZone&&!meta.dockable)
 const isFold=isFloat&&!!st?.collapsed
 const zone=st?.dockZone||''
 if(isFloat)return {text:isFold?'已折叠':'悬浮中',cls:'isFloat',isFloat:true,isClosed:false,isFold,zone:''}
 if(zone==='bottom')return {text:'停靠底部',cls:'isDocked',isFloat:false,isClosed:false,isFold:false,zone:'bottom'}
 if(zone==='right'&&!nativeRightIds.has(id))return {text:'停靠右侧',cls:'isDocked',isFloat:false,isClosed:false,isFold:false,zone:'right'}
 if(meta.sidebar&&st?.closed)return {text:'已关闭',cls:'isClosed',isFloat:false,isClosed:true,isFold:false,zone:''}
 return {text:meta.dockable?'停靠中':'未开启',cls:'',isFloat:false,isClosed,isFold:false,zone}
}
function syncMenuBadge(){
 if(!menuBtn||!menuBadge)return
 const closedCount=availableIds.filter(id=>widgetMeta[id].sidebar&&state[id]?.closed).length
 const activeCount=availableIds.filter(id=>{
   if(id==='keyboard')return keyMode
   return !!state[id]?.floating||isDockedInZone(id,'bottom')||isNonNativeRightDocked(id)
 }).length
 const total=closedCount+activeCount
 menuBadge.hidden=!total
 if(total)menuBadge.textContent=String(total)
 menuBtn.classList.toggle('hasClosed',closedCount>0)
 menuBtn.classList.toggle('hasFloat',activeCount>0&&!closedCount)
 menuBtn.title=closedCount
   ?'有 '+closedCount+' 个组件已关闭 · 点击重新打开或恢复停靠'
   :activeCount?'当前 '+activeCount+' 个自由组件生效中 · 点击管理':'管理悬浮组件 · 拖至右侧或底部可吸附停靠'
}
function renderPopover(){
 syncMenuBadge()
 if(!popover||popover.hidden)return
 const head=document.createElement('div')
 head.className='wdPopHead'
 const title=document.createElement('strong')
 title.textContent='悬浮与停靠组件'
 const anyChanged=availableIds.some(id=>state[id]?.floating||state[id]?.closed||state[id]?.dockZone)
 const resetBtn=document.createElement('button')
 resetBtn.type='button';resetBtn.textContent='全部还原';resetBtn.disabled=!anyChanged
 resetBtn.onclick=()=>{resetAllWidgets();renderPopover()}
 head.append(title,resetBtn)

 // Global default opacity slider bar inside popover.
 const alphaRow=document.createElement('div')
 alphaRow.className='wdPopAlpha'
 const alphaLabel=document.createElement('span')
 alphaLabel.textContent='浮窗透明度'
 const alphaSlider=document.createElement('input')
 alphaSlider.type='range';alphaSlider.id='wdGlobalAlpha'
 alphaSlider.min=String(MIN_OPACITY);alphaSlider.max=String(MAX_OPACITY);alphaSlider.step='5'
 alphaSlider.value=String(globalOpacity)
 alphaSlider.setAttribute('aria-label','浮窗默认透明度')
 const alphaOut=document.createElement('output')
 alphaOut.id='wdGlobalAlphaVal';alphaOut.textContent=globalOpacity+'%'
 const blurToggle=document.createElement('button')
 blurToggle.type='button';blurToggle.id='wdBlurToggle'
 blurToggle.setAttribute('aria-pressed',String(widgetBlur))
 blurToggle.textContent=widgetBlur?'磨砂':'透明'
 blurToggle.title=widgetBlur?'当前：磨砂透明 · 点击切换为透明':'当前：透明 · 点击切换为磨砂透明'
 alphaSlider.oninput=()=>{
   globalOpacity=clampOpacity(alphaSlider.value)
   alphaOut.textContent=globalOpacity+'%'
   for(const s of Object.values(state))delete s.opacity
   syncAllOpacity()
   saveState()
 }
 blurToggle.onclick=()=>setBlur(!widgetBlur)
 alphaRow.append(alphaLabel,alphaSlider,alphaOut,blurToggle)

 const list=document.createElement('div')
 list.className='wdPopList'
 for(const id of availableIds){
   const meta=widgetMeta[id]
   if(isMini(id)&&id!=='miniK'&&!state[id]?.floating&&!state[id]?.dockZone)continue
   const infoMeta=statusMetaFor(id)
   const row=document.createElement('div')
   row.className='wdPopRow'
   row.dataset.widget=id
   const info=document.createElement('div')
   info.className='wdPopInfo'
   const name=document.createElement('span')
   name.textContent=titleFor(id)
   const tag=document.createElement('small')
   tag.textContent=infoMeta.text
   tag.className=infoMeta.cls
   info.append(name,tag)
   const acts=document.createElement('div')
   acts.className='wdPopActs'
   const mk=(label,fn,cls='')=>{
     const b=document.createElement('button')
     b.type='button';b.textContent=label;if(cls)b.className=cls
     b.onclick=()=>{fn();renderPopover()}
     return b
   }
   if(infoMeta.isFloat){
     acts.append(
       mk(infoMeta.isFold?'展开':'置前',()=>{
         if(state[id]?.collapsed){state[id].collapsed=false;const sh=shells.get(id);if(sh)applyShellRect(id,sh);saveState()}
         raise(id);hidePopover()
       }),
       mk('右侧',()=>{dockWidget(id,'right');hidePopover()}),
       mk('底部',()=>{dockWidget(id,'bottom');hidePopover()})
     )
   }else if(infoMeta.zone==='bottom'||(infoMeta.zone==='right'&&!nativeRightIds.has(id))){
     acts.append(
       mk('浮窗',()=>{mountFloating(id);hidePopover()}),
       mk(infoMeta.zone==='bottom'?'右侧':'底部',()=>{dockWidget(id,infoMeta.zone==='bottom'?'right':'bottom');hidePopover()}),
       mk(meta.dockable?'还原':'关闭',()=>{meta.dockable?dockWidget(id,''):closeWidget(id)})
     )
   }else if(meta.sidebar&&state[id]?.closed){
     acts.append(
       mk('打开浮窗',()=>{mountFloating(id);hidePopover()},'on'),
       mk('停靠侧栏',()=>{dockWidget(id,'right');hidePopover()})
     )
   }else if(!meta.dockable){
     acts.append(
       mk(id==='keyboard'?'开启浮窗':'打开浮窗',()=>{id==='keyboard'?setKeyMode(true):mountFloating(id);hidePopover()},'on')
     )
   }else{
     acts.append(
       mk('拆出悬浮',()=>{mountFloating(id);hidePopover()}),
       mk(id==='paper'?'右侧':'底部',()=>{dockWidget(id,id==='paper'?'right':'bottom');hidePopover()})
     )
   }
   row.append(info,acts)
   list.append(row)
 }

 const foot=document.createElement('div')
 foot.className='wdPopFoot'
 const deskLink=document.createElement('button')
 deskLink.type='button';deskLink.textContent='打开工作台布局设置…'
 deskLink.onclick=()=>{hidePopover();document.getElementById('deskOpen')?.click()}
 foot.append(deskLink)
 popover.replaceChildren(head,alphaRow,list,foot)
 positionPopover()
}
if(menuBtn&&popover){
 menuBtn.onclick=e=>{
   e.stopPropagation()
   const opening=popover.hidden
   popover.hidden=!opening
   menuBtn.setAttribute('aria-expanded',String(opening))
   if(opening)renderPopover()
 }
 document.addEventListener('pointerdown',e=>{
   if(!popover.hidden&&!popover.contains(e.target)&&!menuBtn.contains(e.target))hidePopover()
 })
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!popover.hidden){e.stopPropagation();hidePopover();menuBtn.focus({preventScroll:true})}
 })
 window.addEventListener('resize',positionPopover)
}

// Render widget management rows inside #deskPanel.
function renderDesk(){
 syncKeyModeUI()
 syncMenuBadge()
 if(popover&&!popover.hidden)renderPopover()
 const box=document.getElementById('widgetRows')
 if(!box)return
 box.replaceChildren()
 for(const id of availableIds){
   const meta=widgetMeta[id]
   if(isMini(id)&&id!=='miniK'&&!state[id]?.floating&&!state[id]?.dockZone)continue
   const infoMeta=statusMetaFor(id)
   const row=document.createElement('div')
   row.className='wdDeskRow'
   const info=document.createElement('div')
   info.className='wdDeskInfo'
   const name=document.createElement('strong')
   name.textContent=titleFor(id)
   const tag=document.createElement('small')
   tag.textContent=infoMeta.text
   tag.className=infoMeta.cls
   info.append(name,tag)
   const acts=document.createElement('div')
   acts.className='wdDeskActs'
   if(infoMeta.isFloat){
     const r=document.createElement('button');r.type='button';r.textContent='停靠右侧';r.onclick=()=>dockWidget(id,'right')
     const b=document.createElement('button');b.type='button';b.textContent='停靠底部';b.onclick=()=>dockWidget(id,'bottom')
     acts.append(r,b)
   }else if(infoMeta.zone==='bottom'||(infoMeta.zone==='right'&&!nativeRightIds.has(id))){
     const f=document.createElement('button');f.type='button';f.textContent='悬浮';f.onclick=()=>mountFloating(id)
     const d=document.createElement('button');d.type='button';d.textContent=meta.dockable?'还原':'关闭'
     d.onclick=()=>meta.dockable?dockWidget(id,''):closeWidget(id)
     acts.append(f,d)
   }else if(!meta.dockable){
     const f=document.createElement('button');f.type='button';f.textContent=id==='keyboard'?'开启浮窗':'打开浮窗'
     f.onclick=()=>id==='keyboard'?setKeyMode(true):mountFloating(id)
     acts.append(f)
   }else{
     const f=document.createElement('button');f.type='button';f.textContent='悬浮';f.onclick=()=>mountFloating(id)
     acts.append(f)
     if(meta.sidebar&&state[id]?.closed){
       const d=document.createElement('button');d.type='button';d.textContent='停靠原位';d.onclick=()=>dockWidget(id,'')
       acts.append(d)
     }
   }
   row.append(info,acts)
   box.append(row)
 }
}

// Keep floating widgets & bottom dock height inside viewport on window resize.
window.addEventListener('resize',()=>{
 for(const [id,shell] of shells)applyShellRect(id,shell)
 if(bottomDock&&!bottomDock.hidden){
   bottomHeight=clampBottomHeight(bottomHeight,innerHeight)
   bottomDock.style.setProperty('--wdBottomH',bottomHeight+'px')
 }
})

// Reconcile sidebar visibility when paper trading tab switches.
const ptWatch=document.getElementById('ptWatch'),ptTrade=document.getElementById('ptTrade')
if(ptWatch)ptWatch.addEventListener('click',()=>queueMicrotask(updateSidebarState))
if(ptTrade)ptTrade.addEventListener('click',()=>queueMicrotask(updateSidebarState))

// Restore persisted state on startup.
loadState()
function placeWidgets(){
 const floats=availableIds.filter(id=>id!=='keyboard'&&state[id]?.floating).sort((a,b)=>(state[a]?.z||0)-(state[b]?.z||0))
 for(const id of floats)mountFloating(id)
 for(const id of availableIds){
   if(id==='keyboard')continue
   if(!state[id]?.floating&&!state[id]?.closed&&(state[id]?.dockZone==='right'||state[id]?.dockZone==='bottom')){
     if(id==='paper'||id==='ticket')ensurePaperReady()
   }else if(widgetMeta[id].sidebar&&!state[id]?.floating&&state[id]?.closed){
     const a=anchors.get(id)
     if(a)a.el.classList.add('wdClosed')
   }
 }
}
if(!phoneLayout.matches)placeWidgets()
// Folding, unfolding or rotating a phone switches layouts. Panels go home for the phone
// pages and return to their saved places afterwards.
phoneLayout.addEventListener('change',()=>{
 if(phoneLayout.matches){
   for(const id of miniIds){discardMini(id);shells.get(id)?.remove();shells.delete(id)}
   for(const id of anchors.keys()){
     restoreAnchor(id)
     shells.get(id)?.remove()
     shells.delete(id)
   }
 }else {placeWidgets();restoreBook()}
 syncDocks()
 renderDesk()
})
syncKeyModeUI()
if(keyMode){
 if(state.keyboard?.dockZone==='right'||state.keyboard?.dockZone==='bottom')dockWidget('keyboard',state.keyboard.dockZone)
 else mountFloating('keyboard')
}
syncDocks()
renderDesk()

globalThis.deskWidgets={
 renderMiniK,checkMiniBasis,
 matrix:openMatrix,updateMatrixTick,
 miniSymbols:()=>[...minis.values()].filter(v=>!v.offscreen&&v.canvas.clientWidth&&v.canvas.clientHeight&&(!matrix.open||matrixSlots.has(v.id))).map(v=>miniEntry(v.id)?.symbol).filter(Boolean),
 float:mountFloating,
 dock:dockWidget,
 dockTo:dockWidget,
 close:closeWidget,
 reset:resetAllWidgets,
 setKeyMode,
 isKeyMode:()=>keyMode,
 getOpacity:id=>id?effectiveOpacity(id):globalOpacity,
 setOpacity(pct,id){
   const v=clampOpacity(pct)
   if(id){ensureEntry(id).opacity=v}
   else globalOpacity=v
   syncAllOpacity();saveState();renderDesk()
 },
 isBlur:()=>widgetBlur,
 setBlur,
 renderDesk,
 syncModules:syncDocks,
 foldBottom,
 snapshot:()=>structuredClone({widgets:state,sideLayout:sidePrefs,keyMode,opacity:globalOpacity,blur:widgetBlur,bottomHeight}),
 apply(snap,quick=false){
   if(!snap){
     if(quick)resetAllWidgets()
     return
   }
   if(snap.opacity!=null)globalOpacity=clampOpacity(snap.opacity)
   if(typeof snap.blur==='boolean'){widgetBlur=snap.blur;document.body.classList.toggle('wdNoBlur',!widgetBlur)}
   if(snap.bottomHeight!=null)bottomHeight=clampBottomHeight(snap.bottomHeight,innerHeight)
   loadSidePrefs(snap.sideLayout)
   const next=normalizeWidgets(snap.widgets||snap,availableIds,{width:innerWidth,height:innerHeight})
   for(const id of availableIds){
     if(id==='keyboard')continue
     const item=next[id]
     if(item?.floating){state[id]=item;mountFloating(id)}
     else if(item&&!item.closed&&(item.dockZone==='right'||item.dockZone==='bottom')){state[id]=item;dockWidget(id,item.dockZone)}
     else if(widgetMeta[id].sidebar&&item?.closed){state[id]=item;closeWidget(id,true)}
     else if(widgetMeta[id].dockable){dockWidget(id,'');delete state[id]}
     else{
       const sh=shells.get(id);if(sh){sh.remove();shells.delete(id)}
       if(isMini(id))discardMini(id)
       const node=isMini(id)?null:getContentNode(id);node?.classList.remove('wdInFloat','wdInRight','wdInBottom');node?.remove()
       delete state[id]
     }
   }
   if(typeof snap.keyMode==='boolean'){
     if(next.keyboard)state.keyboard=next.keyboard
     setKeyMode(snap.keyMode)
   }
   syncAllOpacity();saveState();syncDocks();renderDesk()
 }
}

// === Mobile Option A: Broker 5-Tab Navigation & On-Demand Search / Drawing Strip (<= 720px) ===
;(function initMobileShell(){
 const mq=window.matchMedia('(max-width:720px)')
 const nav=document.getElementById('mobileNav')
 const searchBtn=document.getElementById('mobSearchBtn')
 const studyBtn=document.getElementById('mobStudyBtn')
 const drawBtn=document.getElementById('mobDrawBtn')
 const paperBar=document.getElementById('mobPaperBar')
 const queryInput=document.getElementById('query')
 if(!nav)return
 let mobTab='chart'
 let mobPaperSub='order'

 function closeSearch(){
   document.body.classList.remove('mobSearchOpen')
   searchBtn?.setAttribute('aria-expanded','false')
 }
 function syncMobile(){
   if(!mq.matches){
     delete document.body.dataset.mobTab
     delete document.body.dataset.mobPaper
     document.body.classList.remove('mobSearchOpen','mobDrawOpen')
     searchBtn?.setAttribute('aria-expanded','false')
     drawBtn?.setAttribute('aria-pressed','false')
     return
   }
   document.body.dataset.mobTab=mobTab
   document.body.dataset.mobPaper=mobPaperSub
   for(const b of nav.querySelectorAll('button[data-mobtab]')){
     if(b.dataset.mobtab===mobTab)b.setAttribute('aria-current','page')
     else b.removeAttribute('aria-current')
   }
   if(paperBar){
     for(const b of paperBar.querySelectorAll('button[data-mobpaper]')){
       b.setAttribute('aria-selected',String(b.dataset.mobpaper===mobPaperSub))
     }
   }
   if(mobTab==='chart'){
     requestAnimationFrame(()=>{
       globalThis.deskTools?.resizeBoards?.()
       if(typeof draw==='function')draw()
     })
   }
 }

 for(const btn of nav.querySelectorAll('button[data-mobtab]')){
   btn.onclick=()=>{
     closeSearch()
     const t=btn.dataset.mobtab
     if(t==='market'){
       document.getElementById('cnMarket')?.click()
       return
     }
     if(t==='more'){
       document.getElementById('featuresBtn')?.click()
       return
     }
     if(t==='paper'){
       ensurePaperReady()
       if(mobPaperSub==='order')document.getElementById('ptTrade')?.click()
       else document.getElementById('paperDock')?.classList.remove('ptFold')
     }else if(t==='watch'){
       if(document.body.classList.contains('ptOrder'))document.getElementById('ptWatch')?.click()
     }
     mobTab=t
     syncMobile()
   }
 }

 if(paperBar){
   for(const btn of paperBar.querySelectorAll('button[data-mobpaper]')){
     btn.onclick=()=>{
       mobPaperSub=btn.dataset.mobpaper
       ensurePaperReady()
       if(mobPaperSub==='order')document.getElementById('ptTrade')?.click()
       else document.getElementById('paperDock')?.classList.remove('ptFold')
       syncMobile()
     }
   }
 }

 if(searchBtn){
   searchBtn.onclick=e=>{
     e.stopPropagation()
     const open=!document.body.classList.contains('mobSearchOpen')
     document.body.classList.toggle('mobSearchOpen',open)
     searchBtn.setAttribute('aria-expanded',String(open))
     if(open&&queryInput){queryInput.focus();queryInput.select?.()}
   }
   document.addEventListener('pointerdown',e=>{
     if(!document.body.classList.contains('mobSearchOpen'))return
     if(!e.target.closest('#finder')&&!e.target.closest('#mobSearchBtn'))closeSearch()
   })
   document.getElementById('hits')?.addEventListener('click',()=>{
     if(!mq.matches)return
     closeSearch()
     if(mobTab!=='chart'){mobTab='chart';syncMobile()}
   })
   queryInput?.addEventListener('keydown',e=>{
     if(e.key==='Escape'&&mq.matches)closeSearch()
   })
 }

 if(studyBtn)studyBtn.onclick=()=>document.getElementById('settings')?.click()
 if(drawBtn){
   drawBtn.onclick=()=>{
     const open=!document.body.classList.contains('mobDrawOpen')
     document.body.classList.toggle('mobDrawOpen',open)
     drawBtn.setAttribute('aria-pressed',String(open))
     drawBtn.classList.toggle('on',open)
     requestAnimationFrame(()=>{
       globalThis.deskTools?.resizeBoards?.()
       if(typeof draw==='function')draw()
     })
   }
 }

 // Tapping a stock in the mobile Watchlist tab switches cleanly back to the K-line chart.
 document.getElementById('list')?.addEventListener('click',e=>{
   if(!mq.matches||mobTab!=='watch')return
   if(e.target.closest('.row')){
     mobTab='chart'
     syncMobile()
   }
 })
 document.getElementById('periods')?.addEventListener('click',e=>{
   if(!mq.matches)return
   const btn=e.target.closest('button')
   if(btn)btn.scrollIntoView?.({behavior:'smooth',inline:'nearest',block:'nearest'})
 })

 mq.addEventListener('change',syncMobile)
 syncMobile()
 // On mobile, keep modal focus on the dialog container instead of auto-highlighting × / ? buttons or popping up the keyboard.
 if(typeof HTMLDialogElement!=='undefined'&&HTMLDialogElement.prototype?.showModal&&!HTMLDialogElement.prototype._wdMobFocusPatched){
   const origShowModal=HTMLDialogElement.prototype.showModal
   HTMLDialogElement.prototype.showModal=function(){
     origShowModal.apply(this,arguments)
     if(mq.matches&&this.id!=='tour'){
       if(!this.hasAttribute('tabindex'))this.setAttribute('tabindex','-1')
       this.focus({preventScroll:true})
     }
   }
   HTMLDialogElement.prototype._wdMobFocusPatched=true
 }
 // Mobile keyboards can shrink the visual viewport without changing dvh.
 const viewport=window.visualViewport,account=document.getElementById('cloudPanel')
 if(viewport&&account){
   let frame=0
   function adjustAccount(){
     frame=0
     const limited=mq.matches&&account.open&&viewport.scale===1&&innerHeight-viewport.height>90
     account.toggleAttribute('data-keyboard',limited)
     if(!limited)return
     account.style.setProperty('--visible-top',viewport.offsetTop+'px')
     account.style.setProperty('--visible-height',viewport.height+'px')
     if(account.contains(document.activeElement)&&document.activeElement!==account)
       document.activeElement.scrollIntoView({block:'nearest',inline:'nearest'})
   }
   function schedule(){
     if(!frame&&(account.open||account.hasAttribute('data-keyboard')))frame=requestAnimationFrame(adjustAccount)
   }
   for(const type of ['resize','scroll'])viewport.addEventListener(type,schedule)
   for(const type of ['focusin','close'])account.addEventListener(type,schedule)
 }
 const standalone=window.matchMedia?.('(display-mode: standalone)')?.matches||window.navigator.standalone===true
 if(standalone){
   document.body.classList.add('pwaStandalone')
   const badge=document.getElementById('prefPwaState')
   if(badge)badge.textContent='已作为独立 App 运行'
 }
 // Automatic foreground update check for Web / iOS Standalone PWA (skipped in desktop WebView2).
 if(!window.chrome?.webview&&online){
   const loadedVer=(document.querySelector('.brandVer')?.textContent||'').replace(/[^\d.]/g,'').trim()
   const banner=document.getElementById('pwaUpdateBanner')
   let lastCheck=0,checking=false,reconnect=false
   const editing=()=>!!document.querySelector('dialog[open]')||document.body.classList.contains('replaying')||
     document.activeElement?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)
   function showUpdateBanner(ver){
     if(!banner)return
     banner.textContent='发现新版本 v'+ver+' · 点击立即更新'
     banner.hidden=false
     banner.onclick=()=>location.reload()
   }
   async function checkForUpdate(allowAutoReload){
     if(checking||!loadedVer||document.hidden||navigator.onLine===false)return
     const now=Date.now()
     if(reconnect)allowAutoReload=false
     if(!reconnect&&now-lastCheck<45000)return
     reconnect=false
     lastCheck=now;checking=true
     try{
       navigator.serviceWorker?.getRegistration?.().then(r=>r?.update?.().catch(()=>{})).catch(()=>{})
       const res=await fetch('/api/version',{cache:'no-store',signal:AbortSignal.timeout(6000)})
       if(!res.ok)return
       const {version}=await res.json()
       if(!version||version===loadedVer)return
       const busy=editing()||document.hidden||navigator.onLine===false
       let tried=''
       try{tried=sessionStorage.getItem('wd.autoReloadVer')||''}catch{}
       if(allowAutoReload&&!busy&&tried!==version){
         try{sessionStorage.setItem('wd.autoReloadVer',version)}catch{}
         location.reload()
         return
       }
       showUpdateBanner(version)
     }catch{}finally{checking=false;if(reconnect)checkForUpdate(false)}
   }
   window.addEventListener('online',()=>{reconnect=true;checkForUpdate(false)})
   document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkForUpdate(true)})
   window.addEventListener('pageshow',e=>{if(e.persisted)checkForUpdate(true)})
   setInterval(()=>{if(document.visibilityState==='visible')checkForUpdate(false)},300000)
 }
})()
})()
