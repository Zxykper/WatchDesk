(() => {
function evaluateRule(rule,price,bars){
 if(rule.kind==='above'||rule.kind==='below'){
   if(!Number.isFinite(price))return false
   const before=rule.previous
   rule.previous=price
   return Number.isFinite(before)&&(rule.kind==='above'?before<rule.level&&price>=rule.level:before>rule.level&&price<=rule.level)
 }
 if(!bars?.length)return false
 const result=tdx(rule.source,bars)
 if(result.length!==1||result[0].kind!=='line')throw Error('请只输出一条条件，例如 信号:C>100;')
 const value=result[0].values.at(-1)
 if(value==null)throw Error('当前条件无有效值，请检查周期')
 const before=rule.previous
 rule.previous=!!value
 return before===false&&!!value
}
function series(item,period,extended,adjust){
 if(typeof period==='number')return item.minutes?market.intraday(item.minutes,period,extended):[]
 const values=adjust?market.adjust(item.data):item.data
 return values?market.aggregate(values,period):[]
}
function locate(data,date){
 let a=0,b=data.length
 while(a<b){
   const mid=(a+b)>>1
   if(data[mid].date<date)a=mid+1
   else b=mid
 }
 return data[a]?.date===date?a:-1
}
if(typeof document==='undefined'){
 module.exports={evaluateRule,series,locate}
 return
}
const read=(key,fallback)=>{
 try{return JSON.parse(localStorage.getItem('wd5.'+key))??fallback}catch{return fallback}
}
function store(name,value){
 try{localStorage.setItem('wd5.'+name,JSON.stringify(value))}
 catch{$('#drawHelp').textContent='无法保存到浏览器，本次修改仅在当前页面有效'}
}
const prefs=read('layout',{}), sketches=read('drawings',{})
const layout=$('#layout'),boards=$('#boards'),ink=$('#ink')
let ready=false,frame,tool='',first,scope='',tiles=[],companions=prefs.companions||[]
layout.value=[1,2,4].includes(prefs.size)?prefs.size:1
if(prefs.ink)ink.value=prefs.ink
if(prefs.count>=15&&prefs.count<=400)count=prefs.count
if(Array.isArray(prefs.indicators))defs.forEach((d,i)=>{
 const opt=prefs.indicators[i]
 if(opt&&opt[0]>=2&&opt[0]<=250){d[1]=opt[0];d[2]=!!opt[1]}
})
const tag=p=>({D:'日线',W:'周线',M:'月线'})[p]||p+' 分钟'
function saveLayout(){
 if(!ready)return
 const data={size:+layout.value,companions,ink:ink.value,count,indicators:defs.map(d=>d.slice(1,3)),
   name:stock.remote?stock.name:null,mode:wanted||mode,extended:withExtended,basis:basis.value}
 const raw=JSON.stringify(data)
 if(lastLayout!==raw){store('layout',data);lastLayout=raw}
}
let lastPrimary
let lastLayout=''
function key(){
 return [stock.remote?'us':stock.local?'csv':'demo',stock.name,mode,minuteMode()?withExtended:basis.value].join('/')
}
function selectTool(next){
 tool=next;first=null
 document.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('on',b.dataset.tool===tool))
 $('#drawHelp').textContent=tool?(tool==='flat'?'点击主图选择价格':'在主图依次点击起点和终点')+' · Esc 取消':''
}
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{
 selectTool(tool===b.dataset.tool?'':b.dataset.tool);draw()
})
ink.onchange=saveLayout
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&tool){selectTool('');draw()}})
$('#undoLine').onclick=()=>{
 if(first)selectTool('')
 else {sketches[key()]?.pop();store('drawings',sketches)}
 draw()
}
function anchor(pt){
 if(!pt||!frame||pt.x<0||pt.y<0||pt.x>width||pt.y>frame.A)return null
 const i=Math.min(end-1,frame.start+Math.floor(pt.x/step))
 return {date:rows[i].date,price:frame.inverse(pt.y)}
}
function point(e){
 if(!tool)return false
 const p=anchor({x:e.offsetX,y:e.offsetY})
 if(!p)return true
 if(!first&&tool!=='flat'){
   first=p;$('#drawHelp').textContent='点击终点完成 · Esc 取消'
 }else{
   const list=sketches[key()]??=[]
   list.push({tool,a:first||p,b:p,color:ink.value})
   store('drawings',sketches);selectTool('')
 }
 draw()
 return true
}
function paintShape({tool,a,b,color},preview=false){
 const ia=locate(rows,a.date),ib=locate(rows,b.date)
 if(tool!=='flat'&&(ia<0||ib<0))return
 const x1=frame.x(ia-frame.start),x2=frame.x(ib-frame.start),y1=frame.y(a.price),y2=frame.y(b.price)
 ctx.save()
 ctx.beginPath();ctx.rect(0,0,width,frame.A);ctx.clip()
 ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.6
 if(preview)ctx.setLineDash([4,3])
 function stroke(x,y,u,v){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()}
 if(tool==='trend')stroke(x1,y1,x2,y2)
 if(tool==='flat'){
   stroke(0,y1,width,y1)
   ctx.fillText(fmt(a.price),8,y1-4)
 }
 if(tool==='box'){
   ctx.globalAlpha=.13;ctx.fillRect(x1,y1,x2-x1,y2-y1)
   ctx.globalAlpha=1;ctx.strokeRect(x1,y1,x2-x1,y2-y1)
 }
 if(tool==='fib'){
   ctx.lineWidth=1
   for(const ratio of [0,.236,.382,.5,.618,.786,1]){
     const y=y2+(y1-y2)*ratio
     stroke(x1,y,x2,y)
     const text=(ratio*100).toFixed(1)+'% '+fmt(b.price+(a.price-b.price)*ratio)
     ctx.fillText(text,Math.max(2,Math.min(width-105,Math.min(x1,x2)+3)),y-3)
   }
 }
 if(preview){ctx.beginPath();ctx.arc(x1,y1,3,0,Math.PI*2);ctx.fill()}
 ctx.restore()
}
function overlay(view){
 frame=view
 if(scope!==key()){scope=key();selectTool('')}
 const list=sketches[scope]||[]
 $('#undoLine').disabled=!list.length&&!first
 for(const drawing of list)paintShape(drawing)
 if(first)paintShape({tool,a:first,b:anchor(hover)||first,color:ink.value},true)
 for(const tile of tiles)renderTile(tile)
 saveLayout()
}
const inFlight=new Set()
async function fetchBars(item,force=false){
 if(!item?.remote||inFlight.has(item.name))return
 inFlight.add(item.name)
 try{
   const snapshot=await api('minutes?q='+encodeURIComponent(item.name)+(force?'&refresh=1':''))
   if(!item.minutes||snapshot.fetched>=item.minutes.fetched){
     item.minutes=snapshot
     const last=ticks.get(item.name)
     if(last&&last.time>=snapshot.fetched-1000)market.addTick(snapshot,last)
   }
   item.issue=''
 }catch{item.issue='分钟数据不可用'}
 finally{inFlight.delete(item.name);invalidate(item);checkAlerts(item);draw()}
}
function invalidate(item){
 for(const t of tiles)if(t.item===item)t.cache=null
}
function build(){
 for(const t of tiles)t.el.remove()
 tiles=[]
 boards.dataset.size=layout.value
 for(let i=0;i<Number(layout.value)-1;i++){
   const el=document.createElement('div')
   el.className='tile'
   el.innerHTML='<div class="tileHead"><select aria-label="对比图 '+(i+2)+'"></select><span></span><button>设为主图</button></div><canvas></canvas>'
   boards.append(el)
   const t={el,i,select:el.querySelector('select'),canvas:el.querySelector('canvas'),info:el.querySelector('span'),swap:el.querySelector('button')}
   tiles.push(t)
   t.select.onchange=()=>{
     const other=companions.indexOf(t.select.value)
     if(other>=0&&other!==i)companions[other]=companions[i]
     companions[i]=t.select.value;syncTiles();draw()
   }
   t.swap.onclick=()=>{
     if(!t.item)return
     companions[i]=stock.name
     choose(t.item)
   }
   t.canvas.onpointermove=e=>{
     const ratio=e.offsetX/Math.max(1,t.canvas.clientWidth-56)
     hover={x:ratio*width,y:-1};draw()
   }
   t.canvas.onpointerleave=()=>{hover=null;draw()}
   t.canvas.onwheel=e=>{
     e.preventDefault()
     cv.onwheel({preventDefault(){},offsetX:e.offsetX*width/Math.max(1,t.canvas.clientWidth-56),deltaY:e.deltaY})
   }
 }
 syncTiles();draw()
}
function syncTiles(){
 const available=stocks.filter(s=>s.remote&&s!==stock)
 const index=companions.indexOf(stock.name)
 if(index!==-1&&lastPrimary&&available.some(s=>s.name===lastPrimary))companions[index]=lastPrimary
 lastPrimary=stock.name
 const used=new Set([stock.name])
 for(const t of tiles){
   let item=available.find(s=>s.name===companions[t.i])
   if(!item||used.has(item.name))item=available.find(s=>!used.has(s.name)&&!companions.slice(t.i+1,tiles.length).includes(s.name))||available.find(s=>!used.has(s.name))
   if(item){used.add(item.name);companions[t.i]=item.name}
   if(t.item!==item){t.item=item;t.cache=null}
   const signature=available.map(s=>s.name).join('|')
   if(signature!==t.signature){
     t.signature=signature
     t.select.replaceChildren(Object.assign(new Option('选择自选股',''),{disabled:true}),...available.map(s=>new Option(s.name,s.name)))
   }
   t.select.value=item?.name||''
   t.swap.disabled=!item
   if(item&&minuteMode()&&(!item.minutes||Date.now()-item.minutes.fetched>60000)&&!item.issue)fetchBars(item)
 }
}
function renderTile(t){
 const c=t.canvas,g=c.getContext('2d'),W=c.clientWidth,H=c.clientHeight,d=devicePixelRatio
 if(!W||!H)return
 c.width=W*d;c.height=H*d;g.scale(d,d)
 const item=t.item
 if(!item){t.info.textContent='搜索添加更多股票';return}
 const id=[mode,withExtended,basis.value,item.fetched,item.minutes?.fetched].join('/')
 if(!t.cache||t.cache.id!==id){
   const bars=series(item,mode,withExtended,basis.value==='adj'&&!minuteMode())
   t.cache={id,byDate:new Map(bars.map(r=>[r.date,r]))}
 }
 const data=rows.slice(frame.start,end).map(r=>t.cache.byDate.get(r.date))
 const valid=data.filter(Boolean)
 if(!valid.length){t.info.textContent=item.issue||(inFlight.has(item.name)?'加载中…':'此区间暂无数据');return}
 const hi=Math.max(...valid.map(r=>r.h)),lo=Math.min(...valid.map(r=>r.l))
 const w=W-56,step=w/data.length,x=i=>(i+.5)*step,y=v=>14+(hi-v)/(hi-lo||1)*(H-54)
 const point=hover?data[frame.idx]:valid.at(-1)
 t.info.textContent=tag(mode)+' · '+(point?fmt(point.c):'—')+(minuteMode()&&(item.minutes?.stale||item.issue)?' · 旧数据':'')
 g.font='11px Consolas, monospace'
 function line(a,b,u,v,color){g.strokeStyle=color;g.beginPath();g.moveTo(a,b);g.lineTo(u,v);g.stroke()}
 for(let i=0;i<5;i++){
   const v=lo+(hi-lo)*i/4
   line(0,y(v),w,y(v),'#202c3e');g.fillStyle='#91a1b7';g.fillText(fmt(v),w+4,y(v)+4)
 }
 data.forEach((r,i)=>{
   if(!r)return
   const col=r.c>=r.o?up:down,b=Math.max(1,step*.65)
   if(r.session&&r.session!=='regular'){g.fillStyle=r.session==='pre'?'#617de61c':'#ac77ee20';g.fillRect(i*step,0,step+.2,H-28)}
   line(x(i),y(r.h),x(i),y(r.l),col)
   g.fillStyle=col;g.fillRect(x(i)-b/2,Math.min(y(r.o),y(r.c)),b,Math.max(1,Math.abs(y(r.o)-y(r.c))))
 })
 if(hover){g.setLineDash([3,3]);line(x(frame.idx),0,x(frame.idx),H-24,'#9cb4d0')}
 g.fillStyle='#91a1b7';g.fillText(hover?rows[frame.start+frame.idx].date:valid[0].date+'  —  '+valid.at(-1).date,8,H-9)
}
layout.onchange=build


const rules=read('rules',[]),historyLog=read('alarms',[])
const kind=$('#kind'),panel=$('#alarmDialog')
const priceRule=r=>r.kind==='above'||r.kind==='below'
function description(r){
 if(priceRule(r))return r.name+(r.kind==='above'?' 上穿 ':' 下穿 ')+r.level
 return r.name+' · '+tag(r.period)+(r.extended?' 含盘前后':'')+' · '+r.title
}
function alarmForm(){
 const type=kind.value,price=priceRule({kind:type})
 $('#level').hidden=!price
 $('#periods').hidden=price||type==='formula'
 $('#condition').hidden=type!=='formula'
 $('#ruleHint').textContent=price?'以连续收到的推送价判断穿越，包含盘前和盘后。第一笔报价作为基准。':
 '按当前周期和时段计算，条件从假变真时提醒。使用未额外复权的行情，未收盘信号可能变化。'
}
kind.onchange=alarmForm
function saveRules(){
 store('rules',rules)
 $('#alarmBtn').textContent='＋ 预警'+(rules.some(r=>r.active)?' · '+rules.filter(r=>r.active).length:'')
}
let popupTimer
function showAlarm(text){
 const popup=$('#alertPopup')
 $('#alertPopup span').textContent=text
 popup.hidden=false
 clearTimeout(popupTimer);popupTimer=setTimeout(()=>popup.hidden=true,15000)
 if(panel.open)$('#alarmError').textContent=text
}
$('#alertPopup button').onclick=()=>$('#alertPopup').hidden=true
function fire(r,text){
 r.active=false
 const entry=etStamp(Date.now())+' ET · '+description(r)+' · '+text
 historyLog.unshift(entry);historyLog.length=Math.min(30,historyLog.length)
 store('alarms',historyLog);saveRules();showAlarm(entry)
 if(panel.open)renderAlarms()
}
function checkAlerts(item,tick){
 if(!item?.remote)return
 for(const r of rules){
   if(!r.active||r.name!==item.name)continue
   try{
     if(priceRule(r)){
       if(tick&&Date.now()-tick.time<=90000&&evaluateRule(r,tick.price))fire(r,'推送价 '+fmt(tick.price))
       continue
     }
     if(typeof r.period==='number'){
       if(!item.minutes||item.minutes.stale||item.issue)continue
     }else if(tick||item.issueDaily||item.status?.includes('失败'))continue
     const data=series(item,r.period,r.extended,false)
     if(!data.length)continue
     const last=data.at(-1)
     if(evaluateRule(r,null,data))fire(r,'K 线 '+last.date+' · '+fmt(last.c))
     r.error=''
   }catch(e){r.error=e.message}
 }
}
function ruleState(r,item){
 if(!r.active)return '已暂停'
 if(!item)return '需加入自选'
 if(r.error)return r.error
 if(priceRule(r)){
   if(!subscribed.split(',').includes(r.name))return '未订阅'
   if(state!=='推送已连接')return state
   const last=ticks.get(r.name)
   if(!last||Date.now()-last.time>90000)return '等待新报价'
 }else if(typeof r.period==='number'){
   if(!item.minutes||item.minutes.stale||item.issue)return '等待分钟数据'
 }else if(item.issueDaily||item.status?.includes('失败'))return '等待日线更新'
 return '监测中'
}

function renderAlarms(){
 $('#ruleList').replaceChildren(...rules.map(r=>{
   const row=document.createElement('div'),txt=document.createElement('span'),toggle=document.createElement('button'),del=document.createElement('button')
   row.className='rule'
   const item=stocks.find(s=>s.remote&&s.name===r.name)
   txt.textContent=description(r)+' · '+ruleState(r,item)
   txt.title=r.source||''
   toggle.textContent=r.active?'暂停':'启用';del.textContent='删除'
   toggle.onclick=()=>{
     r.active=!r.active;delete r.previous
     if(r.active&&item)checkAlerts(item,ticks.get(item.name))
     saveRules();renderAlarms();syncMonitoring()
   }
   del.onclick=()=>{rules.splice(rules.indexOf(r),1);saveRules();renderAlarms()}
   row.append(txt,toggle,del);return row
 }))
 if(!rules.length)$('#ruleList').textContent='暂无预警'
 $('#historyList').replaceChildren(...historyLog.slice(0,6).map(text=>{const el=document.createElement('div');el.textContent=text;return el}))
 if(!historyLog.length)$('#historyList').textContent='暂无记录'
}
$('#alarmBtn').onclick=()=>{
 $('#alarmContext').textContent=stock.name+' · '+tag(mode)+(withExtended&&minuteMode()?' · 含盘前盘后':'')
 $('#level').value=fmt(ticks.get(stock.name)?.price??rows.at(-1).c)
 $('#alarmError').textContent=stock.remote?'':'请先选择联网美股或 ETF'
 $('#addAlarm').disabled=!stock.remote
 alarmForm();renderAlarms();panel.showModal()
}
$('#tryAlarm').onclick=()=>showAlarm('测试提醒 · '+stock.name+' · 提醒功能正常，未创建预警')
$('#closeAlarm').onclick=()=>panel.close()
$('#addAlarm').onclick=()=>{
 try{
   const type=kind.value
   const r={kind:type,name:stock.name,active:true}
   if(priceRule(r)){
     r.level=Number($('#level').value)
     if(!Number.isFinite(r.level)||r.level<=0)throw Error('目标价必须为正数')
     const tick=ticks.get(r.name)
     if(tick&&Date.now()-tick.time<=90000)r.previous=tick.price
   }else{
     r.period=mode;r.extended=minuteMode()&&withExtended
     if(type==='formula'){
       r.source=$('#condition').value.trim()
       r.title='自定义 · '+r.source.slice(0,40)
     }else{
       const a=Number($('#fastN').value),b=Number($('#slowN').value)
       if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||a>=b||b>1000)throw Error('请设置 1 ≤ 快线周期 < 慢线周期 ≤ 1000 的整数')
       const pair=type==='gold'?[a,b]:[b,a]
       r.title=(type==='gold'?'金叉 ':'死叉 ')+a+'/'+b
       r.source='信号:CROSS(MA(C,'+pair[0]+'),MA(C,'+pair[1]+'));'
     }
     evaluateRule(r,null,series(stock,mode,r.extended,false))
   }
   if(!subscribed.split(',').includes(stock.name)&&priceRule(r))throw Error('该股票尚未订阅推送')
   if(rules.length>=30)throw Error('最多保存 30 条预警')
   rules.unshift(r);saveRules();renderAlarms()
   $('#alarmError').textContent='已添加 · '+description(r)
 }catch(e){$('#alarmError').textContent=e.message}
}
function needsMinutes(item){
 return rules.some(r=>r.name===item.name&&r.active&&typeof r.period==='number')||(minuteMode()&&tiles.some(t=>t.item===item))
}
function syncMonitoring(){
 for(const item of stocks){
   if(item.remote&&needsMinutes(item)&&!(stock===item&&minuteMode())&&(!item.minutes||Date.now()-item.minutes.fetched>50000))fetchBars(item,true)
 }
}
let repaint
function ticked(tick){
 const item=stocks.find(s=>s.remote&&s.name===tick.name)
 if(!item)return
 if(item.minutes&&!(item===stock&&minuteMode()))market.addTick(item.minutes,tick)
 invalidate(item)
 checkAlerts(item,tick)
 if(tiles.length&&minuteMode()&&!repaint)repaint=setTimeout(()=>{repaint=null;if(!drag)draw()},900)
}
async function reloadDaily(){
 for(const item of stocks){
   if(!item.remote||!rules.some(r=>r.name===item.name&&r.active&&!priceRule(r)&&typeof r.period==='string'))continue
   try{
     const update=await api('history?q='+encodeURIComponent(item.name)+'&refresh=1')
     if(update.status.includes('失败')){item.issueDaily=true;continue}
     Object.assign(item,update,{issueDaily:false})
     checkAlerts(item)
     if(item===stock&&!minuteMode())chartSync(true)
     else{renderList();draw()}
   }catch{item.issueDaily=true}
 }
}
for(const r of rules)delete r.previous
saveRules()
setInterval(syncMonitoring,60000)
setInterval(()=>{if(panel.open)renderAlarms()},10000)
setInterval(reloadDaily,300000)
globalThis.deskTools={overlay,point,syncTiles,ticked,checkAlerts,saveLayout,
  preferred:prefs.name,
  restore(){
    if(ready)return
    ready=true;withExtended=!!prefs.extended
    if(prefs.basis==='adj'&&stock.remote&&market.adjust(stock.data))basis.value='adj'
    build()
    if(stock.remote&&[1,5,15,30,60].includes(prefs.mode))requestMinutes(prefs.mode)
    else setPeriod(['D','W','M'].includes(prefs.mode)?prefs.mode:'D')
    syncMonitoring()
    for(const item of stocks)checkAlerts(item)
  }
}
if(!online)deskTools.restore()
})()
