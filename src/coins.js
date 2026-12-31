// Independent spot workspace. No stock sessions, orders or account data.
;(()=>{
'use strict'
if(!window.deskPrivacy?.accepted)return
const $=id=>document.getElementById(id),t=s=>i18n.t(s)
const key='watchdesk.crypto.v1',venues=['binance','coinbase','kraken']
const intervals=['24h','1m','5m','15m','1h','4h','12h','1D','1W'],minutes=[5,1,5,15,60,240,720,1440,10080]
const fmt=x=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumSignificantDigits:9}):'—'
const compact=x=>Number.isFinite(x)?x.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:2}):'—'
const pct=x=>Number.isFinite(x)?(x>0?'+':'')+x.toFixed(2)+'%':'—'
const clock=time=>new Date(time).toISOString().slice(11,19)+' UTC'
const pair=r=>r.base+'/'+r.quote
const color=x=>x>0?'var(--up)':x<0?'var(--down)':'inherit'
const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el}
let prefs={}
try{
 localStorage.setItem('watchdesk.lastMarket','crypto')
 const parsed=JSON.parse(localStorage.getItem(key))
 if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))prefs=parsed
}catch{}
let venue,state,rows=[],byId=new Map(),bars=[],lines=[],tab='amount',page=0,zoom=96
let boardJob,kJob,socket,retry,received=0,lastTick=0,history=[],moves=new Map()
const current=()=>byId.get(state.id)
function save(){
 try{localStorage.setItem(key,JSON.stringify(prefs))}
 catch{$('status').textContent=t('本机保存失败')}
}
function start(name){
 stop()
 prefs.venue=venue=$('venue').value=name
 state=prefs[name]={period:7,ma:true,rsi:false,quote:name==='binance'?'USDT':'USD',...prefs[name]}
 for(const field of ['watch','rules'])if(!Array.isArray(state[field]))state[field]=[]
 state.rules=state.rules.filter(r=>r&&typeof r.id==='string'&&Number.isFinite(r.value))
 if(!Number.isInteger(state.period)||!intervals[state.period])state.period=7
 rows=[];byId.clear();history=[];moves.clear();page=received=0;tab='amount'
 $('notice').hidden=true;$('exchange').textContent=$('venue').selectedOptions[0].textContent;showPage('chart')
 $('events').replaceChildren();$('search').value='';$('currency').replaceChildren()
 $('status').textContent=t('加载行情中')
 select(state.id);render();refresh()
}
function select(id){
 kJob?.abort();kJob=null;disconnect()
 state.id=id;bars=[];lines=[];zoom=state.period===0?288:96
 $('threshold').value='';$('asof').textContent='';$('loading').textContent=current()?t('加载行情中'):''
 $('star').disabled=$('add').disabled=!current()
 quote();renderRules();controls();draw();save()
 if(current()){loadBars();connect()}
}
function quote(){
 const r=current()
 $('pair').textContent=r?pair(r):'—'
 $('price').textContent=fmt(r?.price)
 $('change').textContent=pct(r?.change)
 $('change').style.color=$('price').style.color=color(r?.change)
 $('star').textContent=state.watch.includes(state.id)?'★':'☆'
 $('star').setAttribute('aria-pressed',String(state.watch.includes(state.id)))
 $('metrics').textContent=r?[venue==='kraken'?'UTC 00:00':'','24h '+t('成交额')+' ≈ '+compact(r.amount)+' '+r.quote,r.high?'H '+fmt(r.high)+'  L '+fmt(r.low):''].filter(Boolean).join('  ·  '):''
}
function render(){
 const query=$('search').value.trim().toUpperCase().replace(/[-/ ]/g,'')
 const group=rows.filter(r=>r.quote===state.quote)
 const list=rows.filter(r=>query?(r.base+r.quote).toUpperCase().includes(query)||r.id.includes(query):
   tab==='watch'?state.watch.includes(r.id):r.quote===state.quote&&(tab==='amount'||(tab==='radar'?Math.abs(moves.get(r.id))>=1:tab==='up'?r.change>0:r.change<0)))
 const rank=r=>query||tab==='watch'?(r.base===query?1:0):tab==='radar'?Math.abs(moves.get(r.id)):tab==='amount'?r.amount:tab==='up'?r.change:-r.change
 list.sort((a,b)=>rank(b)-rank(a))
 const radar=tab==='radar'&&!query
 if(mobile.matches&&document.body.classList.contains('listing'))showPage(tab==='watch'&&!query?'watch':'market')
 $('count').textContent=list.length
 $('currency').disabled=!!query||tab==='watch'
 $('breadth').textContent=radar?t('近一分钟涨跌幅 ≥ 1%'):query||tab==='watch'?String(list.length):
   state.quote+'   ↑ '+group.filter(r=>r.change>0).length+'   ↓ '+group.filter(r=>r.change<0).length+'   ·  24h ≈ '+compact(group.reduce((s,r)=>s+r.amount,0))
 $('sortLabel').textContent=radar?'≈ 60s':venue==='kraken'?'UTC 0h':'24h %'
 for(const b of $('tabs').children)b.setAttribute('aria-pressed',String(!query&&tab===b.value))
 const pages=Math.max(1,Math.ceil(list.length/40))
 page=Math.min(page,pages-1)
 $('prev').disabled=!page;$('next').disabled=page===pages-1
 $('pages').textContent=(page+1)+' / '+pages
 const fragment=document.createDocumentFragment()
 for(const r of list.slice(page*40,page*40+40)){
   const tr=node('tr',''),td=node('td',''),button=node('button',(state.watch.includes(r.id)?'★ ':'')+pair(r))
   td.append(button,document.createElement('br'),node('small','≈ '+compact(r.amount)+' '+r.quote))
   const delta=radar?moves.get(r.id):r.change,cell=node('td',pct(delta))
   cell.style.color=color(delta)
   tr.append(td,node('td',fmt(r.price)),cell)
   if(state.id===r.id)tr.className='chosen'
   tr.onclick=()=>{
     if(r.id!==state.id){select(r.id);render()}
     if(mobile.matches){showPage('chart');$('detail').scrollTop=0}
   }
   fragment.append(tr)
 }
 if(!list.length){
   const tr=node('tr',''),cell=node('td',t('暂无匹配行情'))
   cell.colSpan=3;tr.append(cell);fragment.append(tr)
 }
 $('list').replaceChildren(fragment)
}
function resetPage(){page=0;$('list').parentNode.parentNode.scrollTop=0;render()}
$('search').oninput=resetPage
$('currency').onchange=()=>{state.quote=$('currency').value;save();resetPage()}
$('prev').onclick=()=>{page--;render();document.querySelector('.scroll').scrollTop=0}
$('next').onclick=()=>{page++;render();document.querySelector('.scroll').scrollTop=0}
for(const button of $('tabs').children)button.onclick=()=>{tab=button.value;$('search').value='';resetPage()}
$('star').onclick=()=>{
 state.watch=state.watch.includes(state.id)?state.watch.filter(id=>id!==state.id):[state.id,...state.watch]
 save();quote();render()
}
const baseline=new Map()
function check(r){
 for(const rule of state.rules){
   if(rule.id!==r.id)continue
   const last=baseline.get(rule)
   baseline.set(rule,r.price)
   if(rule.side==='up'?last<rule.value&&r.price>=rule.value:last>rule.value&&r.price<=rule.value){
     $('events').prepend(node('div',clock(Date.now())+' · '+pair(r)+' '+t(rule.side==='up'?'上穿':'下穿')+' '+fmt(rule.value)))
     $('notice').textContent=$('events').firstChild.textContent;$('notice').hidden=$('alerts').open
     if($('events').childElementCount>5)$('events').lastChild.remove()
   }
 }
}
function renderRules(){
 $('rules').replaceChildren(...state.rules.map(rule=>{
   const r=byId.get(rule.id),b=node('button',(r?pair(r):rule.id)+(rule.side==='up'?' ↑ ':' ↓ ')+fmt(rule.value)+' ×')
   b.title=t('删除预警')
   b.onclick=()=>{state.rules=state.rules.filter(x=>x!==rule);baseline.delete(rule);save();renderRules()}
   return b
 }))
}
$('alarm').onsubmit=e=>{
 e.preventDefault()
 const value=$('threshold').valueAsNumber,side=$('side').value,id=state.id
 if(!current()||!(value>0)||state.rules.some(r=>r.id===id&&r.side===side&&r.value===value))return
 const rule={id,value,side}
 state.rules.push(rule);baseline.set(rule,current().price);save();renderRules();$('threshold').value=''
}
async function request(path,job){
 const signal=AbortSignal.any?AbortSignal.any([job.signal,AbortSignal.timeout(35000)]):job.signal
 const res=await fetch('/api/crypto/'+path+'&venue='+venue,{signal,cache:'no-store'})
 if(!res.ok)throw Error()
 return res.json()
}
async function refresh(){
 if(document.hidden||boardJob)return
 const job=boardJob=new AbortController()
 try{
   const data=await request('board?spot=1',job)
   if(job.signal.aborted)return
   const first=!current(),old=current()
   rows=data.rows;byId=new Map(rows.map(r=>[r.id,r]))
   const currencies=[...new Set(rows.map(r=>r.quote))].sort()
   if(!currencies.includes(state.quote))state.quote=currencies[0]
   $('currency').replaceChildren(...currencies.map(s=>new Option(s,s,false,s===state.quote)))
   if(!first&&current()&&lastTick>data.received)Object.assign(current(),{price:old.price,change:old.change})
   if(data.received>received){
     received=data.received
     history=history.filter(h=>received-h.time<85000)
     const prev=history.slice().reverse().find(h=>received-h.time>=50000)
     moves.clear()
     for(const r of rows){
       check(r)
       if(prev?.prices.has(r.id))moves.set(r.id,(r.price/prev.prices.get(r.id)-1)*100)
     }
     history.push({time:received,prices:new Map(rows.map(r=>[r.id,r.price]))})
   }
   $('status').textContent=t('快照')+' '+clock(received)
   if(first||!current())select(current()?.id||rows.find(r=>r.base==='BTC'&&r.quote===state.quote)?.id||rows[0].id)
   else{quote();loadBars();connect()}
   render()
 }catch{
   if(!job.signal.aborted)$('status').textContent=t('行情不可用，请切换交易所')+(received?' · '+clock(received):'')
 }finally{if(boardJob===job)boardJob=null}
}
async function loadBars(){
 if(kJob||!current())return
 const job=kJob=new AbortController()
 try{
   const data=await request('bars?q='+encodeURIComponent(state.id)+'&minutes='+minutes[state.period],job)
   if(job.signal.aborted)return
   bars=data.bars
   $('loading').textContent=''
   $('asof').textContent=t('图表快照')+' '+clock(data.received)
   studies()
 }catch{if(!job.signal.aborted)$('loading').textContent=t('图表更新失败')}
 finally{if(kJob===job)kJob=null}
}
function disconnect(){
 clearTimeout(retry);retry=null
 socket?.close();socket=null;lastTick=0;$('tick').textContent=''
}
function connect(){
 const r=current()
 if(!r||!$('live').checked||socket||retry||document.hidden)return
 const ws=socket=new WebSocket(venue==='binance'?'wss://data-stream.binance.vision/ws/'+encodeURIComponent(r.id.toLowerCase())+'@ticker':
   venue==='coinbase'?'wss://ws-feed.exchange.coinbase.com':'wss://ws.kraken.com/v2')
 const fail=()=>{
   if(socket!==ws)return
   disconnect();$('tick').textContent=t('暂用快照')
   retry=setTimeout(()=>{retry=null;connect()},15000)
 }
 ws.onclose=fail
 ws.onopen=()=>{
   if(ws!==socket)return
   if(venue==='coinbase')ws.send(JSON.stringify({type:'subscribe',product_ids:[r.id],channels:['ticker']}))
   if(venue==='kraken')ws.send(JSON.stringify({method:'subscribe',params:{channel:'ticker',symbol:[pair(r)]}}))
 }
 ws.onmessage=e=>{
   if(ws!==socket||current()?.id!==r.id)return
   let msg
   try{msg=JSON.parse(e.data)}catch{return}
   if(msg.success===false||msg.type==='error')return fail()
   if(venue==='kraken'&&msg.data?.[0]?.symbol!==pair(r))return
   if(venue==='coinbase'&&msg.product_id!==r.id)return
   const price=Number(venue==='binance'?msg.c:venue==='coinbase'?msg.price:msg.channel==='ticker'?msg.data?.[0]?.last:null)
   if(!(price>0&&Number.isFinite(price)))return
   const row=current()
   if(Number.isFinite(row.change)&&row.price>0)row.change=(1+row.change/100)*price/row.price*100-100
   if(venue==='binance'&&Number.isFinite(+msg.P))row.change=+msg.P
   row.price=price;lastTick=Date.now()
   check(current());quote();$('tick').textContent='● '+clock(lastTick)
 }
 retry=setTimeout(function stale(){
   if(ws!==socket)return
   if(Date.now()-lastTick>30000)return fail()
   retry=setTimeout(stale,15000)
 },31000)
}
$('live').onchange=()=>{$('live').checked?connect():disconnect()}
function stop(){
 boardJob?.abort();kJob?.abort();boardJob=kJob=null;disconnect();baseline.clear();history=[];moves.clear()
}
function controls(){
 for(const name of ['ma','rsi','formula'])$(name).setAttribute('aria-pressed',String(!!state[name]))
 for(const b of $('periods').children){
   const active=Number(b.dataset.period)===state.period
   b.setAttribute('aria-pressed',String(active))
   if(active&&b.parentElement.scrollWidth>b.parentElement.clientWidth)b.scrollIntoView({inline:'nearest',block:'nearest'})
 }
}
for(const i of [7,8,0,1,2,3,4,5,6]){
 const b=node('button',i===7?t('日线'):i===8?t('周线'):i===0?t('分时'):intervals[i])
 b.dataset.period=i
 b.onclick=()=>{state.period=i;select(state.id)}
 $('periods').append(b)
}
function evaluate(source){
 const outputs=tdx(source,bars,{analytical:true})
 if(!outputs.length||outputs.some(x=>x.kind!=='line'||!x.values.some(Number.isFinite)))throw Error(t('需要有效的数值线'))
 return outputs
}
function studies(){
 if(bars.length)$('loading').textContent=''
 lines=[]
 if(state.formula&&bars.length){
   try{lines=evaluate(state.formula)}
   catch{$('loading').textContent=t('公式暂无有效输出')}
 }
 controls();draw()
}
$('formula').onclick=()=>{
 $('source').value=state.formula||'FAST:MA(C,5);\nSLOW:MA(C,30);'
 $('pane').value=state.pane||'main';$('error').textContent='';$('editor').showModal();if(mobile.matches)$('editor').focus()
}
$('apply').onclick=()=>{
 const source=$('source').value.trim()
 try{evaluate(source)}catch(e){$('error').textContent=e.message;return}
 state.formula=source;state.pane=$('pane').value;save();$('editor').close();studies()
}
$('clear').onclick=()=>{state.formula='';save();$('editor').close();$('loading').textContent='';studies()}
for(const id of ['ma','rsi'])$(id).onclick=()=>{state[id]=!state[id];save();controls();draw()}
const canvas=$('chart'),ctx=canvas.getContext('2d')
function draw(pointer){
 const w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(3,devicePixelRatio)
 canvas.width=w*ratio;canvas.height=h*ratio;ctx.scale(ratio,ratio)
 $('readout').textContent=''
 if(!bars.length||!w||!h)return
 const css=getComputedStyle(document.body),ink=k=>css.getPropertyValue('--'+k).trim()
 const data=(state.period?bars:bars.filter(b=>b.t>bars.at(-1).t-86400000)).slice(-zoom),n=data.length,right=w-Math.min(92,w*.25),dx=right/n,x=i=>(i+.5)*dx
 const at=pointer==null?n-1:Math.max(0,Math.min(n-1,Math.floor(pointer/dx)))
 const b=data[at],closes=bars.map(b=>b.c),vol=Math.max(1,...data.map(b=>b.v))
 const main=[],sub=[],palette=['#dc8d32','#9282ef','#368fe1','#cf65ad']
 if(state.ma)main.push({label:'MA20',values:market.sma(closes,20)})
 if(state.rsi)sub.push({label:'RSI14',values:market.rsi(closes,14)})
 for(const line of lines)(state.pane==='sub'?sub:main).push(line)
 const bottom=h-24,base=bottom*(sub.length?.58:.78)
 const line=(x1,y1,x2,y2,c)=>{
   ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=c;ctx.stroke()
 }
 ctx.font='11px system-ui'
 function pane(series,top,end,prices){
   const values=series.flatMap(s=>s.values.slice(-n).filter(Number.isFinite))
   if(prices)for(const b of data)values.push(b.l,b.h)
   if(!values.length)return
   const lo=values.reduce((a,b)=>Math.min(a,b)),hi=values.reduce((a,b)=>Math.max(a,b))
   const y=v=>hi===lo?(end+top)/2:end-(v-lo)/(hi-lo)*(end-top)
   for(const frac of hi===lo?[0]:[0,.5,1]){
     const value=lo+(hi-lo)*frac
     line(0,y(value),right,y(value),ink('edge'))
     if(frac===0)for(let k=1;k<=4;k++)line(right*k/5,top,right*k/5,end,ink('edge'))
     ctx.fillStyle=ink('muted')
     ctx.fillText(fmt(value),right+4,y(value)+3,w-right-6)
   }
   if(prices)data.forEach((b,i)=>{
     const c=ink(b.c>=b.o?'up':'down')
     ctx.fillStyle=c
     ctx.fillRect(x(i)-dx*.35,bottom-(b.v/vol)*bottom*.15,Math.max(1,dx*.7),b.v/vol*bottom*.15)
     if(!state.period)return
     line(x(i),y(b.h),x(i),y(b.l),c)
     ctx.fillRect(x(i)-dx*.35,Math.min(y(b.o),y(b.c)),Math.max(1,dx*.7),Math.max(1,Math.abs(y(b.c)-y(b.o))))
   })
   if(prices&&!state.period)series=[{values:closes},...series]
   series.forEach((s,j)=>{
     const c=s.label?palette[j%palette.length]:ink('accent')
     ctx.beginPath();let pen=false
     s.values.slice(-n).forEach((v,i)=>{
       if(!Number.isFinite(v)){pen=false;return}
       if(pen&&data[i].t-data[i-1].t===minutes[state.period]*60000)ctx.lineTo(x(i),y(v))
       else ctx.moveTo(x(i),y(v))
       pen=true
     })
     ctx.strokeStyle=c;ctx.lineWidth=1.5;ctx.stroke();ctx.lineWidth=1
     if(s.label){
       const span=node('span','  '+s.label+' '+fmt(s.values.at(at-n)))
       span.style.color=c;$('readout').append(span)
     }
   })
 }
 const labels=i18n.lang==='en'?['O','H','L','C','V']:[t('开'),t('高'),t('低'),t('收'),t('量')]
 $('readout').replaceChildren(node('span',b.date+' UTC'))
 ;[fmt(b.o),fmt(b.h),fmt(b.l),fmt(b.c),compact(b.v)].forEach((v,i)=>{
   const item=node('span',labels[i]+' ')
   item.append(node('b',v));$('readout').append(item)
 })
 pane(main,13,base,true)
 if(sub.length)pane(sub,base+17,bottom*.82,false)
 if(pointer!=null)line(x(at),0,x(at),bottom,ink('muted'))
 ctx.fillStyle=ink('muted')
 ctx.fillText(data[0].date,4,h-6,right*.45)
 ctx.textAlign='right';ctx.fillText(data[n-1].date,right,h-6,right*.45)
}
canvas.onpointermove=e=>draw(e.offsetX)
canvas.onpointerleave=()=>draw()
for(const id of ['plus','minus'])$(id).onclick=()=>{
 zoom=Math.min(state.period?360:288,Math.max(20,Math.round(zoom*(id==='plus'?.75:1.4))))
 draw()
}
const mobile=matchMedia('(max-width:720px)')
const navButtons=[...$('mobileNav').children]
function showPage(view){
 document.body.classList.toggle('listing',view!=='chart')
 for(const b of navButtons){
   if(b.dataset.mobtab===view)b.setAttribute('aria-current','page')
   else b.removeAttribute('aria-current')
 }
}
function openPanel(name){
 const dialog=$(name)
 $('target').textContent=$('pair').textContent
 $('venueChoice').value=venue
 dialog.showModal()
 if(mobile.matches)dialog.focus()
}
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close()
for(const b of $('switchMarket').children){
 if(b.dataset.market!=='crypto')b.onclick=()=>location.replace('/?market='+b.dataset.market)
}
for(const b of navButtons)b.onclick=()=>{
 const view=b.dataset.mobtab
 if(view==='alarm'||view==='more')return openPanel(view==='alarm'?'alerts':'more')
 if(view!=='chart'){
   tab=view==='watch'?'watch':'amount'
   $('search').value='';resetPage()
 }
 showPage(view)
}
$('find').onclick=()=>{
 if(mobile.matches)showPage('market')
 $('search').focus();$('search').select()
}
$('openAlerts').onclick=$('notice').onclick=()=>openPanel('alerts')
$('openMore').onclick=()=>openPanel('more')
$('venueChoice').replaceChildren(...[...$('venue').options].map(o=>o.cloneNode(true)))
$('venueChoice').onchange=()=>{start($('venueChoice').value);$('more').close()}
$('reload').onclick=()=>{refresh();$('more').close()}
$('alerts').onclose=()=>{$('notice').hidden=true}
function applyTheme(){document.body.dataset.theme=document.documentElement.dataset.theme||'night'}
applyTheme()
$('venue').onchange=()=>start($('venue').value)
$('refresh').onclick=refresh
$('lang').textContent=i18n.lang==='en'?'ZH':'EN'
$('lang').onclick=()=>i18n.set(i18n.lang==='en'?'zh':'en')
start(venues.includes(prefs.venue)?prefs.venue:'binance')
new ResizeObserver(()=>draw()).observe(canvas)
new MutationObserver(()=>{applyTheme();draw()}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
setInterval(refresh,21000)
document.addEventListener('visibilitychange',()=>document.hidden?stop():refresh())
window.addEventListener('pagehide',stop)
window.addEventListener('pageshow',refresh)
window.addEventListener('online',refresh)
window.chrome?.webview?.postMessage('watchdesk-ready')
if('serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('/sw.js').catch(()=>{})
})()
