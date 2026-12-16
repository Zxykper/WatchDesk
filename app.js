const $=s=>document.querySelector(s),cv=$('canvas'),ctx=cv.getContext('2d')
const up='#36cfb3',down='#fa7185',colors=['#f5bc60','#85aaff','#c59aff','#f19cce']
const defs=[
 ['MA',20,true,a=>[market.sma(a.close,a.n)]],
 ['EMA',50,true,a=>[market.ema(a.close,a.n)]],
 ['BOLL',20,false,a=>market.bands(a.close,a.n)],
 ['RSI',14,true,a=>[market.rsi(a.close,a.n)]]
]
const demoStock={name:'DEMO',data:market.demo(41,60)}
const stocks=typeof location!=='undefined'&&location.protocol.startsWith('http')?[]:[demoStock]
let formula='',stock=demoStock,mode='D',rows,lines,end,count=105,hover,drag,step,width
const fmt=x=>x==null?'—':x.toFixed(2)
function refresh(){
 rows=market.aggregate(typeof displayData==='function'?displayData(stock):stock.data,mode);end=rows.length;hover=null
 const close=rows.map(r=>r.c)
 lines=defs.flatMap(([name,n,on,calc],i)=>on?calc({close,n,rows}).map((values,j)=>({values,label:name+n+(['','↑','↓'][j]||''),sub:name==='RSI',color:colors[i]})):[])
 if(formula){
 try{lines.push(...tdx(formula,rows).map((l,i)=>({...l,color:['#5ce1ef','#ff89b0','#bdd779','#e99b68','#ac93fc','#fff'][i]})))}
 catch(e){alert(e.message);formula=''}
 }
 $('#formula').classList.toggle('on',!!formula)
 $('#name').textContent=stock.name
 $('#source').textContent=stock.local?'本地文件 · 离线':'模拟数据 · 非实时'
 $('#note').textContent='DEMO 为模拟数据。导入的 CSV 只在当前页面保留。'
 if(typeof details==='function')details()
 renderList();draw()
}
function renderList(){
 $('#list').replaceChildren(...stocks.map(s=>{
 let b=document.createElement('button'),last=s.data.at(-1).c,p=s.data.at(-2).c,d=p?(last/p-1)*100:null
 b.className='row '+(stock===s?'active':'')
 b.innerHTML='<span></span><span>'+fmt(last)+'</span><span style="color:'+(d>=0?up:down)+'">'+(d===null?'—':(d>=0?'+':'')+fmt(d)+'%')+'</span>'
 b.firstChild.textContent=s.name;b.title=(s.title||s.name)+" · "+s.data.at(-1).date;b.onclick=()=>choose(s);return b
 }))
}
function draw(){
 const W=cv.clientWidth,H=cv.clientHeight,d=devicePixelRatio
 cv.width=W*d;cv.height=H*d;ctx.scale(d,d);ctx.font='12px Consolas,monospace'
 const n=Math.min(count,rows.length),start=end-n,data=rows.slice(start,end),osc=lines.find(x=>x.sub)
 width=W-88;step=width/n
 const x=i=>(i+.5)*step,idx=hover?Math.max(0,Math.min(n-1,Math.floor(hover.x/step))):n-1,r=data[idx]
 $('#ohlc').textContent=r.date+'　开 '+fmt(r.o)+'　高 '+fmt(r.h)+'　低 '+fmt(r.l)+'　收 '+fmt(r.c)+'　量 '+Math.round(r.v).toLocaleString()
 $('#legend').innerHTML=lines.map(l=>'<span style="color:'+l.color+'">'+l.label+' '+fmt(l.values[start+idx])+'</span>').join('　　 ')
 $('#range').textContent=data[0].date+' — '+data.at(-1).date
 const bottom=H-29,A=Math.floor(bottom*(osc?.62:.78)),B=osc?Math.floor(bottom*.8):bottom
 const prices=data.flatMap(t=>[t.h,t.l]).concat(lines.filter(l=>!l.sub).flatMap(l=>l.values.slice(start,end).filter(Number.isFinite)))
 const hi=Math.max(...prices),lo=Math.min(...prices),span=hi-lo||1,maxV=Math.max(1,...data.map(t=>t.v))
 const y=v=>12+(hi-v)/span*(A-28),ry=v=>bottom-6-v/100*(bottom-B-16)
 function line(a,b,c,e,color='#202c3e'){ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,e);ctx.stroke()}
 function label(t,a,b,color='#899bb3'){ctx.fillStyle=color;ctx.fillText(t,a,b)}
 for(let i=0;i<=5;i++){let v=hi-span*i/5;line(0,y(v),width,y(v));label(fmt(v),width+7,y(v)+4)}
 for(let i=0;i<n;i+=Math.ceil(n/Math.max(1,Math.floor(width/118)))){line(x(i),0,x(i),bottom);label(data[i].date,Math.max(4,x(i)-34),H-9)}
 for(let h of [A,B,bottom])line(0,h,W,h,'#334054')
 label('VOL',9,A+16)
 if(osc){label(osc.label,9,B+16);for(let v of [30,70]){line(0,ry(v),width,ry(v));label(v,width+7,ry(v)+4)}}
 data.forEach((t,i)=>{
 const col=t.c>=t.o?up:down,w=Math.max(1,step*.67)
 line(x(i),y(t.l),x(i),y(t.h),col);ctx.fillStyle=col;ctx.fillRect(x(i)-w/2,Math.min(y(t.o),y(t.c)),w,Math.max(1,Math.abs(y(t.o)-y(t.c))))
 ctx.fillStyle=col+'88';ctx.fillRect(x(i)-w/2,B,w,-t.v/maxV*(B-A-20))
 })
 for(let l of lines){ctx.beginPath();ctx.strokeStyle=l.color;ctx.lineWidth=1.5;l.values.slice(start,end).forEach((v,i)=>{if(v!=null){const pos=l.sub?ry(v):y(v);if(i===0||l.values[start+i-1]==null)ctx.moveTo(x(i),pos);else ctx.lineTo(x(i),pos)}});ctx.stroke();ctx.lineWidth=1}
 let t=data.at(-1),tag=t.c>=t.o?up:down;ctx.setLineDash([4,4]);line(0,y(t.c),width,y(t.c),tag);ctx.fillStyle=tag;ctx.fillRect(width,y(t.c)-10,86,20);label(fmt(t.c),width+6,y(t.c)+4,'#09151f')
 if(hover){line(x(idx),0,x(idx),bottom,'#8493aa');line(0,hover.y,width,hover.y,'#8493aa');ctx.fillStyle='#394960';ctx.fillRect(x(idx)-39<0?0:x(idx)-39,bottom,80,25);label(r.date,Math.max(5,x(idx)-34),H-9,'white')}
}
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);drag={x:e.clientX,end}}
cv.onpointermove=e=>{hover={x:e.offsetX,y:e.offsetY};if(drag)end=Math.max(Math.min(count,rows.length),Math.min(rows.length,drag.end-Math.round((e.clientX-drag.x)/step)));draw()}
cv.onlostpointercapture=()=>drag=null
cv.onpointerleave=()=>{hover=null;draw()}
cv.onwheel=e=>{e.preventDefault();let old=Math.min(count,rows.length);count=Math.min(rows.length,400,Math.max(15,Math.round(old*(e.deltaY>0?1.16:.86))));end=Math.min(rows.length,Math.max(count,end+Math.round((count-old)*(1-Math.min(e.offsetX/width,1)))));draw()}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{$('nav .on').classList.remove('on');b.classList.add('on');mode=b.dataset.mode;refresh()})
$('#reset').onclick=()=>{count=105;refresh()}
$('#settings').onclick=()=>{
 $('#options').innerHTML=defs.map(([name,n,on])=>'<label><input type="checkbox" '+(on?'checked':'')+'>'+name+'<input type="number" required min="2" max="250" value="'+n+'"></label>').join('')
 $('dialog').showModal()
}
$('#cancel').onclick=()=>$('dialog').close()
$('form').onsubmit=e=>{e.preventDefault();document.querySelectorAll('label').forEach((el,i)=>{defs[i][2]=el.firstChild.checked;defs[i][1]=+el.lastChild.value});$('dialog').close();refresh()}
$('#upload').onclick=()=>$('#file').click()
$('#file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 try{if(f.size>10000000)throw Error('文件超过 10 MB');let data=market.parseCSV(await f.text());const imported={name:f.name.replace(/\.csv$/i,'').slice(0,12),local:true,data};stocks.unshift(imported);choose(imported)}catch(err){alert(err.message)}finally{e.target.value=''}
}
refresh();new ResizeObserver(draw).observe(cv)

$('#formula').onclick=()=>{$('#error').textContent='';if(formula)$('textarea').value=formula;$('#editor').showModal()}
$('#closeEditor').onclick=()=>$('#editor').close()
$('#clear').onclick=()=>{formula='';$('#editor').close();refresh()}
$('#txt').onchange=async e=>{let f=e.target.files[0];if(f){$('textarea').value=await f.text();e.target.value=''}}
$('#apply').onclick=()=>{
 try{let src=$('textarea').value;let result=tdx(src,rows)
 if(result.some(l=>!l.values.some(Number.isFinite)))throw Error('部分曲线没有有效值，请检查周期和数据长度')
 formula=src;$('#editor').close();refresh()
 }catch(e){$('#error').textContent=e.message}
}

