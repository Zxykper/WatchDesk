const $=s=>document.querySelector(s),cv=$('canvas'),ctx=cv.getContext('2d')
const up='#36cfb3',down='#fa7185',colors=['#f5bc60','#85aaff','#c59aff','#f19cce']
const defs=[
 ['MA',20,true,a=>[market.sma(a.close,a.n)]],
 ['EMA',50,true,a=>[market.ema(a.close,a.n)]],
 ['BOLL',20,false,a=>market.bands(a.close,a.n)],
 ['RSI',14,true,a=>[market.rsi(a.close,a.n)]]
]
const studyWidths=[1.5,1.5,1.5,1.5]
try{
 const saved=JSON.parse(localStorage.getItem('wd6.studies'))
 colors.forEach((_,i)=>{
   if(/^#[0-9a-f]{6}$/i.test(saved?.[i]?.color))colors[i]=saved[i].color
   if([1,1.5,2,3,4].includes(saved?.[i]?.width))studyWidths[i]=saved[i].width
 })
}catch{}
function studyOptions(){
 $('#options').innerHTML=defs.map(([name,n,on],i)=>
  '<div class="study"><label><input type="checkbox" '+(on?'checked':'')+'>'+name+'</label>'+
  '<input type="number" aria-label="'+name+' 周期" required min="2" max="250" value="'+n+'">'+
  '<input type="color" aria-label="'+name+' 颜色" title="线条颜色" value="'+colors[i]+'">'+
  '<select aria-label="'+name+' 线宽">'+[1,1.5,2,3,4].map(w=>'<option value="'+w+'" '+(studyWidths[i]===w?'selected':'')+'>'+w+' px</option>').join('')+'</select></div>').join('')
 $('dialog').showModal()
}
function applyStudies(e){
 e.preventDefault()
 document.querySelectorAll('#options .study').forEach((el,i)=>{
   defs[i][2]=el.querySelector('input[type=checkbox]').checked
   defs[i][1]=Number(el.querySelector('input[type=number]').value)
   colors[i]=el.querySelector('input[type=color]').value
   studyWidths[i]=Number(el.querySelector('select').value)
 })
 try{localStorage.setItem('wd6.studies',JSON.stringify(colors.map((color,i)=>({color,width:studyWidths[i]}))))}catch{}
 $('dialog').close();refresh()
}

const demoStock={name:'DEMO',data:market.demo(41,60)}
const stocks=typeof location!=='undefined'&&location.protocol.startsWith('http')?[]:[demoStock]
const examples={
  cross:['main',`快线:MA(C,5),COLORYELLOW,LINETHICK2;
慢线:MA(C,20),COLORCYAN;
DRAWTEXT(CROSS(快线,慢线),L*0.98,'金叉'),COLORGREEN;
DRAWTEXT(CROSS(慢线,快线),H*1.02,'死叉'),COLORRED;`],
  macd:['sub',`DIF:EMA(C,12)-EMA(C,26),COLORYELLOW;
DEA:EMA(DIF,9),COLORCYAN;
MACD:2*(DIF-DEA),COLORSTICK;`],
  kdj:['sub',`低值:=LLV(L,9);
区间:=HHV(H,9)-低值;
RSV:=IF(区间=0,50,(C-低值)/区间*100);
K:SMA(RSV,3,1),COLORYELLOW;
D:SMA(K,3,1),COLORCYAN;
J:3*K-2*D,COLORMAGENTA;`]
}
let formulas={main:'',sub:''}
try{
 const saved=JSON.parse(localStorage.getItem('watchdesk.formulas.v3'))
 if(saved&&['main','sub'].every(k=>typeof saved[k]==='string'))formulas=saved
}catch{}
const paneName=k=>k==='sub'?'副图':'主图'
const panelColors=['#5ce1ef','#ff89b0','#bdd779','#e99b68','#ac93fc','#fff']
const activePane=()=>$('#pane').value==='sub'?'sub':'main'
function saveFormula(source){
 formulas[activePane()]=source
 let failed=false
 try{localStorage.setItem('watchdesk.formulas.v3',JSON.stringify(formulas))}catch{failed=true}
 $('#editor').close()
 refresh()
 if(failed)$('#formulaStatus').textContent='浏览器无法保存，本次更改仅在此页生效'
}
function recalculate(){
 const warnings=[]
 for(const pane of ['main','sub']){
   if(!formulas[pane])continue
   try{
     const output=tdx(formulas[pane],rows)
     if(output.every(item=>item.kind!=='signal'&&item.kind!=='stick'&&!item.values.some(Number.isFinite)))
       warnings.push(paneName(pane)+'暂时没有有效值，请检查周期')
     output.forEach((item,i)=>lines.push({...item,custom:true,panel:pane,color:item.color||panelColors[i%6]}))
   }catch(e){warnings.push(paneName(pane)+' · '+e.message)}
 }
 $('#formulaStatus').textContent=warnings.join(' / ')
 $('#formula').classList.toggle('on',!!(formulas.main||formulas.sub))
 const signals=[]
 const markers=lines.filter(l=>l.kind==='signal')
 for(let j=rows.length-1;j>=0&&signals.length<6&&markers.length;j--){
   for(const l of markers)if(l.values[j]!=null)signals.push({j,pane:l.panel,text:l.text,color:l.color})
 }
 $('#events').replaceChildren(...signals.slice(0,6).map(({j,pane,text,color})=>{
   const b=document.createElement('button')
   b.textContent=rows[j].date+'   '+paneName(pane)+'   '+text
   b.style.color=color
   b.onclick=()=>{end=Math.min(rows.length,Math.max(count,j+Math.ceil(count/2)));hover={x:(j-end+Math.min(count,rows.length)+.5)*step,y:0};draw()}
   return b
 }))
 $('#eventBox').hidden=!lines.some(l=>l.kind==='signal')
 $('#emptyEvents').hidden=!!signals.length
}
const markKey='watchdesk.crossStyle.v1'
const markOptions={
 金叉:['▲','↑','●','◆','★','金叉',''],
 死叉:['▼','↓','●','◆','★','死叉','']
}
const markNames=['三角','箭头','圆点','菱形','星形','文字','隐藏']
const defaultMarks={金叉:'▲',死叉:'▼'}
let marks={...defaultMarks},pendingMarks
try{
 const saved=JSON.parse(localStorage.getItem(markKey))
 for(const key of Object.keys(markOptions)){
   if(markOptions[key].includes(saved?.[key]))marks[key]=saved[key]
 }
}catch{}
function crossLabel(l){
 return l.kind==='signal'&&Object.hasOwn(markOptions,l.text)?l.text:null
}
function previewMarks(){
 for(const key of Object.keys(markOptions)){
   const selected=pendingMarks[key]
   const sample=$(key==='金叉'?'#sampleUp':'#sampleDown')
   sample.textContent=selected
   sample.setAttribute('font-size',selected===key?'13':'16')
   for(const b of document.querySelectorAll('[data-cross="'+key+'"]')){
     b.setAttribute('aria-pressed',String(selected===b.value))
   }
 }
}
$('#markButton').onclick=()=>{
 pendingMarks={...marks}
 for(const key of Object.keys(markOptions)){
   const group=$(key==='金叉'?'#goldChoices':'#deathChoices')
   group.replaceChildren(...markOptions[key].map((value,i)=>{
     const b=document.createElement('button')
     b.value=value
     b.dataset.cross=key
     b.title=key+' · '+markNames[i]
     b.setAttribute('aria-label',key+markNames[i])
     b.textContent=i<5?value:markNames[i]
     b.onclick=()=>{pendingMarks[key]=value;previewMarks()}
     return b
   }))
 }
 previewMarks()
 $('#markDialog').showModal()
}
$('#defaultMarks').onclick=()=>{pendingMarks={...defaultMarks};previewMarks()}
$('#cancelMarks').onclick=()=>$('#markDialog').close()
$('#applyMarks').onclick=()=>{
 marks={...pendingMarks}
 try{localStorage.setItem(markKey,JSON.stringify(marks))}
 catch{$('#formulaStatus').textContent='信号样式仅在本次页面生效'}
 $('#markDialog').close()
 draw()
}
function drawSignal(l,j,px,py,project,top,bottom){
 const key=crossLabel(l)
 const text=key?marks[key]:l.text
 if(!text)return
 ctx.save()
 const symbol=key&&text!==key
 ctx.font=symbol?'bold 15px "Segoe UI Symbol",sans-serif':'12px "Microsoft YaHei",sans-serif'
 const w=ctx.measureText(text).width
 const left=Math.max(2,Math.min(width-w-2,px-w/2))
 if(key){
   const bullish=key==='金叉'
   const anchor=l.panel==='sub'?py:project(bullish?rows[j].l:rows[j].h)
   py=Math.max(top+10,Math.min(bottom-10,anchor+(bullish?15:-15)))
 }
 ctx.textBaseline='middle'
 if(!symbol){
   ctx.fillStyle='#0c111be8'
   ctx.fillRect(left-2,py-8,w+4,16)
 }else{
   ctx.strokeStyle='#0c111b'
   ctx.lineWidth=2.5
   ctx.strokeText(text,left,py)
 }
 ctx.fillStyle=l.color
 ctx.fillText(text,left,py)
 ctx.restore()
}

function extent(group,start,end){
 const values=[]
 for(const l of group){
   if(l.kind==='hidden'||(crossLabel(l)&&(l.panel==='main'||!marks[l.text])))continue
   if(l.kind==='hist'||l.kind==='bar')values.push(0)
   for(let j=start;j<end;j++){
     if(!Number.isFinite(l.values[j]))continue
     values.push(l.values[j])
     if(Number.isFinite(l.base?.[j]))values.push(l.base[j])
   }
 }
 return values
}
function plotSeries(series,start,end,x,scale,A,limit,bottom){
 for(const l of series){
   if(l.kind==='hidden')continue
   const project=scale(l)
   ctx.beginPath()
   ctx.strokeStyle=l.color
   ctx.lineWidth=l.thickness||1.5
   for(let j=start;j<end;j++){
     const value=l.values[j]
     if(!Number.isFinite(value))continue
     const px=x(j-start),py=project(value)
     if(l.kind==='signal'){
       drawSignal(l,j,px,py,project,l.panel==='sub'?limit+15:0,l.panel==='sub'?bottom:A)
     }else if(['stick','bar','hist'].includes(l.kind)){
       const v=l.base?l.base[j]:0
       if(!Number.isFinite(v))continue
       const from=project(v),w=Math.min(step,Math.max(1,step*(l.size??7)/10))
       ctx.fillStyle=l.kind==='hist'?(value>=0?up:down):l.color
       if(l.hollow)ctx.strokeRect(px-w/2,py,w,from-py)
       else ctx.fillRect(px-w/2,py,w,from-py||1)
     }else if(j===start||l.values[j-1]==null)ctx.moveTo(px,py)
     else ctx.lineTo(px,py)
   }
   ctx.stroke()
   ctx.lineWidth=1
 }
}

let withExtended=false
let stock=demoStock,mode='D',rows,lines,end,count=105,hover,drag,step,width
const fmt=x=>x==null?'—':x.toFixed(2)
function refresh(){
 rows=Number.isInteger(mode)?market.intraday(stock.minutes,mode,withExtended):market.aggregate(typeof displayData==='function'?displayData(stock):stock.data,mode);end=rows.length;hover=null
 const close=rows.map(r=>r.c)
 lines=defs.flatMap(([name,n,on,calc],i)=>on?calc({close,n,rows}).map((values,j)=>({values,label:name+n+(['','↑','↓'][j]||''),sub:name==='RSI',color:colors[i],thickness:studyWidths[i]})):[])
 recalculate()
 $('#name').textContent=stock.name
 $('#source').textContent=stock.local?'本地文件 · 离线':'模拟数据 · 非实时'
 $('#note').textContent='DEMO 为模拟数据。导入的 CSV 只在当前页面保留。'
 if(typeof details==='function')details()
 renderList();draw()
}
const tickCells=new Map()
function renderList(){
 globalThis.deskTools?.syncTiles()
 tickCells.clear()
 $('#list').replaceChildren(...(globalThis.deskTools?.listItems()??stocks).map(s=>{
 let b=document.createElement('button'),last=s.data.at(-1).c,p=s.data.at(-2).c,d=p?(last/p-1)*100:null
 b.className='row '+(stock===s?'active':'')
 const live=s.remote&&typeof getTick==='function'?getTick(s.name):null
 b.innerHTML='<span></span><span class="streamPrice">'+fmt(live?.price)+'</span><span>'+fmt(last)+'</span><span style="color:'+(d>=0?up:down)+'">'+(d===null?'—':(d>=0?'+':'')+fmt(d)+'%')+'</span>'
 if(s.remote)tickCells.set(s.name,b.children[1])
 if(live){b.children[1].title=etStamp(live.time)+' ET';b.children[1].classList.toggle('oldTick',Date.now()-live.time>90000)}
 b.firstChild.textContent=s.name;b.title=(s.title||s.name)+" · "+s.data.at(-1).date;b.onclick=()=>choose(s);globalThis.deskTools?.makeDraggable(b,s);return b
 }))
}
function draw(){
 const W=cv.clientWidth,H=cv.clientHeight,d=devicePixelRatio
 cv.width=W*d;cv.height=H*d;ctx.scale(d,d);ctx.font='12px Consolas,monospace'
 const n=Math.min(count,rows.length),start=end-n,data=rows.slice(start,end),osc=lines.find(x=>x.sub)
 width=W-88;step=width/n
 const x=i=>(i+.5)*step,idx=hover?Math.max(0,Math.min(n-1,Math.floor(hover.x/step))):n-1,r=data[idx]
 $('#ohlc').textContent=r.date+(r.session?' ET · '+sessions[r.session]:'')+'　开 '+fmt(r.o)+'　高 '+fmt(r.h)+'　低 '+fmt(r.l)+'　收 '+fmt(r.c)+'　量 '+(r.session&&!r.v?'—':Math.round(r.v).toLocaleString())
 $('#legend').innerHTML=lines.filter(l=>!['signal','stick'].includes(l.kind)).map(l=>'<span style="color:'+l.color+'">'+l.label+' '+fmt(l.values[start+idx])+'</span>').join('　　 ')
 $('#range').textContent=data[0].date+' — '+data.at(-1).date
 const sub=lines.filter(l=>l.panel==='sub'),hasSub=sub.length>0
 const bottom=H-29,limit=hasSub?Math.floor(bottom*.75):bottom,A=Math.floor(limit*(osc?.62:.78)),B=osc?Math.floor(limit*.8):limit
 const prices=data.flatMap(t=>[t.h,t.l]).concat(extent(lines.filter(l=>!l.sub&&l.panel!=='sub'),start,end))
 const hi=Math.max(...prices),lo=Math.min(...prices),span=hi-lo||1,maxV=Math.max(1,...data.map(t=>t.v))
 const padding=lines.some(l=>l.panel==='main'&&crossLabel(l)&&marks[l.text])?27:14
 const y=v=>padding+(hi-v)/span*(A-2*padding),ry=v=>limit-6-v/100*(limit-B-16)
 function line(a,b,c,e,color='#202c3e'){ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,e);ctx.stroke()}
 function label(t,a,b,color='#899bb3'){ctx.fillStyle=color;ctx.fillText(t,a,b)}
 if(r.session)data.forEach((bar,i)=>{if(bar.session==='regular')return;ctx.fillStyle=bar.session==='pre'?'#617de61c':'#ac77ee20';ctx.fillRect(i*step,0,step+.3,bottom)})
 for(let i=0;i<=5;i++){let v=hi-span*i/5;line(0,y(v),width,y(v));label(fmt(v),width+7,y(v)+4)}
 for(let i=0;i<n;i+=Math.ceil(n/Math.max(1,Math.floor(width/118)))){line(x(i),0,x(i),bottom);label(r.session?data[i].date.slice(5):data[i].date,Math.max(4,x(i)-34),H-9)}
 for(let h of [A,B,bottom])line(0,h,W,h,'#334054')
 label('VOL',9,A+16)
 if(osc){label(osc.label,9,B+16);for(let v of [30,70]){line(0,ry(v),width,ry(v));label(v,width+7,ry(v)+4)}}
 data.forEach((t,i)=>{
 const col=t.c>=t.o?up:down,w=Math.max(1,step*.67)
 line(x(i),y(t.l),x(i),y(t.h),col);ctx.fillStyle=col;ctx.fillRect(x(i)-w/2,Math.min(y(t.o),y(t.c)),w,Math.max(1,Math.abs(y(t.o)-y(t.c))))
 ctx.fillStyle=col+'88';ctx.fillRect(x(i)-w/2,B,w,-t.v/maxV*(B-A-20))
 })
 let fy
 if(hasSub){
   const values=extent(sub,start,end)
   let low=values.length?Math.min(...values):-1,high=values.length?Math.max(...values):1
   if(low===high){low--;high++}
   fy=v=>bottom-10-(v-low)/(high-low)*(bottom-limit-36)
   line(0,limit,W,limit,'#39475c')
   label('副图  '+sub.filter(l=>!['signal','stick'].includes(l.kind)).map(l=>l.label).join(' / ').slice(0,44),8,limit+15)
   for(const v of [low,low<0&&high>0?0:(high+low)/2,high]){
     line(0,fy(v),width,fy(v),v===0?'#455268':'#202c3e')
     label(fmt(v),width+7,fy(v)+4)
   }
 }
 const order=l=>l.kind==='signal'?2:['hist','stick','bar'].includes(l.kind)?0:1
 plotSeries([...lines].sort((a,b)=>order(a)-order(b)),start,end,x,l=>l.panel==='sub'?fy:l.sub?ry:y,A,limit,bottom)

 globalThis.deskTools?.overlay({x,y,A,idx,start,inverse:p=>hi-(p-padding)*span/(A-2*padding)})
 let t=data.at(-1),tag=t.c>=t.o?up:down;ctx.setLineDash([4,4]);line(0,y(t.c),width,y(t.c),tag);ctx.fillStyle=tag;ctx.fillRect(width,y(t.c)-10,86,20);label(fmt(t.c),width+6,y(t.c)+4,'#09151f')
 if(hover){line(x(idx),0,x(idx),bottom,'#8493aa');line(0,hover.y,width,hover.y,'#8493aa');ctx.fillStyle='#394960';const labelW=r.session?128:80,left=Math.max(0,Math.min(W-labelW,x(idx)-labelW/2));ctx.fillRect(left,bottom,labelW,25);label(r.date,left+5,H-9,'white')}
}
cv.onpointerdown=e=>{if(e.button!==0)return;if(globalThis.deskTools?.point(e))return;cv.setPointerCapture(e.pointerId);drag={x:e.clientX,end}}
cv.onpointermove=e=>{hover={x:e.offsetX,y:e.offsetY};if(drag)end=Math.max(Math.min(count,rows.length),Math.min(rows.length,drag.end-Math.round((e.clientX-drag.x)/step)));draw()}
cv.onlostpointercapture=()=>drag=null
cv.onpointerleave=()=>{hover=null;draw()}
cv.onwheel=e=>{e.preventDefault();let old=Math.min(count,rows.length);count=Math.min(rows.length,400,Math.max(15,Math.round(old*(e.deltaY>0?1.16:.86))));end=Math.min(rows.length,Math.max(count,end+Math.round((count-old)*(1-Math.min(e.offsetX/width,1)))));draw()}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setPeriod(b.dataset.mode))
$('#reset').onclick=()=>{count=105;refresh()}
$('#settings').onclick=studyOptions
$('#cancel').onclick=()=>$('dialog').close()
$('form').onsubmit=applyStudies
$('#upload').onclick=()=>$('#file').click()
$('#file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 try{if(f.size>10000000)throw Error('文件超过 10 MB');let data=market.parseCSV(await f.text());const imported={name:f.name.replace(/\.csv$/i,'').slice(0,12),local:true,data};stocks.unshift(imported);choose(imported)}catch(err){alert(err.message)}finally{e.target.value=''}
}
refresh();new ResizeObserver(draw).observe(cv)

const draft=$('textarea'),initial=draft.value
let drafts={},editing='main'
function showPane(key){
 editing=key
 $('#pane').value=key
 draft.value=drafts[key]??(formulas[key]||(key==='main'?initial:examples.macd[1]))
 $('#error').textContent=''
 $('#clear').textContent='移除'+paneName(key)+'公式'
 $('#txt').value=''
}
$('#formula').onclick=()=>{
 drafts={}
 showPane(editing)
 $('#editor').showModal()
}
$('#pane').onchange=()=>{drafts[editing]=draft.value;showPane(activePane())}
for(const key of Object.keys(examples)){
 $('#'+key).onclick=()=>{
  drafts[editing]=draft.value
  const [pane,src]=examples[key]
  drafts[pane]=src
  showPane(pane)
 }
}
$('#closeEditor').onclick=()=>$('#editor').close()
$('#clear').onclick=()=>saveFormula('')
$('#txt').onchange=async e=>{
 const f=e.target.files[0]
 if(!f)return
 try{
   if(f.size>48000)throw Error('公式文件过大')
   const bytes=await f.arrayBuffer()
   try{draft.value=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
   catch{draft.value=new TextDecoder('gb18030',{fatal:true}).decode(bytes)}
   $('#error').textContent=''
 }catch(e){$('#error').textContent='无法读取公式 · '+e.message}
}
$('#apply').onclick=()=>{
 try{
   const result=tdx(draft.value,rows)
   if(result.every(l=>!['signal','stick'].includes(l.kind)&&!l.values.some(Number.isFinite)))throw Error('没有有效值，请检查周期和数据长度')
   saveFormula(draft.value)
 }catch(e){$('#error').textContent=e.message}
}
