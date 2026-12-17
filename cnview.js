// A-share views share the watchlist's selection, theme and snapshot clock.
;(()=>{
 if(!globalThis.chinaMarket)return
 const panel=$('#marketPanel'),canvas=$('#trendCanvas'),g=canvas.getContext('2d')
 const number=n=>n.toLocaleString('zh-CN')
 const color=v=>v===0?'var(--muted)':contrast(v>0?up:down)
 const pct=v=>(v>0?'+':'')+(v&&Math.abs(v)<.00005?(v*100).toFixed(3):fmt(v*100))+'%'
 function node(tag,text){
   const el=document.createElement(tag)
   el.textContent=text
   return el
 }
 const profileDialog=$('#stockProfile'),period=$('#profilePeriod')
 let profileId=0
 const value=(v,unit='')=>Number.isFinite(v)?v.toFixed(2)+unit:'—'
 const money=v=>!Number.isFinite(v)?'—':Math.abs(v)>=1e8?value(v/1e8,' 亿'):value(v/1e4,' 万')
 function facts(el,entries){
   el.replaceChildren(...entries.map(([label,text,change])=>{
     const cell=node('div',''),amount=node('b',text)
     if(Number.isFinite(change)&&change!==0)amount.style.color=color(change)
     cell.append(node('small',label),amount)
     return cell
   }))
 }
 function profile(name,title,force=false){
   const id=++profileId,extra=force?'&refresh=1':''
   const quote=$('#profileQuote'),finance=$('#profileFinance'),flow=$('#profileFlow'),limits=$('#profileLimits')
   const meta=$('#profileMeta'),notice=$('#profileNotice')
   $('#profileTitle').textContent=title+' · '+name
   $('#profileRefresh').onclick=()=>profile(name,title,true)
   period.hidden=true;period.replaceChildren();period.onchange=null
   meta.textContent='正在获取行业信息…'
   notice.textContent='';$('#profileFacts').replaceChildren()
   if(!profileDialog.open){profileDialog.showModal();profileDialog.scrollTop=0}
   async function fill(el,task,render){
     el.textContent='加载中…'
     try{
       const result=await task()
       if(id===profileId)render(result)
     }catch{
       if(id!==profileId)return
       el.textContent=el===limits?'交易日数据不足，请刷新重试':'暂无可用数据，可刷新重试'
       if(el===finance)meta.textContent='暂无行业分类'
     }
   }
   fill(quote,()=>api('snapshot?q='+name),list=>{
     const t=list.find(x=>x.name===name)
     if(!t)throw Error()
     const move=t.price/t.prev-1,price=node('strong',fmt(t.price)+'   '+pct(move))
     price.style.color=color(move)
     quote.replaceChildren(price,node('small',etStamp(t.time)+' 北京时间 · 元'))
     facts($('#profileFacts'),[['总市值',value(t.capYi,' 亿')],['流通市值',value(t.floatCapYi,' 亿')],['市盈率',value(t.pe)],['市净率',value(t.pb)],['换手率',value(t.turnoverPct,'%')],['成交额',money(t.amountWan*10000)]])
   })
   fill(finance,()=>api('reports?q='+name+extra),result=>{
     const rows=result.rows
     period.replaceChildren(...rows.map((r,i)=>new Option(r.date,String(i))))
     period.hidden=false
     period.onchange=()=>{
       const r=rows[period.selectedIndex]
       meta.textContent=(r.venue||name.slice(-2))+'   /   所属行业 '+(r.industry||'—')
       facts(finance,[['营业收入',money(r.revenue)],['营收同比',value(r.salesGrowth,'%'),r.salesGrowth],['归母净利润',money(r.profit)],['净利润同比',value(r.profitGrowth,'%'),r.profitGrowth],['加权 ROE',value(r.roe,'%')],['毛利率',value(r.margin,'%')],['每股收益',value(r.eps,' 元')],['每股净资产',value(r.bps,' 元')],['每股经营现金流',value(r.cash,' 元')]])
       notice.textContent=(result.stale?'旧缓存 · ':'')+'公告日 '+(r.notice||'—')+' · 营收和利润为年初至报告期末累计值'
     }
     period.onchange()
   })
   fill(flow,()=>api('flow?q='+name+extra),result=>{
     const rows=result.rows,max=Math.max(1,...rows.map(r=>Math.abs(r.net)))
     const total=rows.reduce((v,r)=>v+r.net,0)
     flow.replaceChildren(node('small',(result.stale?'旧缓存 · ':'')+'近 '+rows.length+' 条合计 '+money(total)+'元'))
     for(const r of rows){
       const line=node('div',''),track=node('span',''),bar=node('i',''),amount=node('span',money(r.net))
       const size=Math.abs(r.net)/max*50
       bar.style.width=size+'%';bar.style.left=(r.net<0?50-size:50)+'%'
       bar.style.background=amount.style.color=color(r.net)
       track.append(bar);line.append(node('span',r.date.slice(5)),track,amount)
       line.title=r.date+' · '+value(r.net,' 元')
       flow.append(line)
     }
   })
   fill(limits,async()=>{
     const index=await api('spark?q=000001.SH'+extra).catch(()=>api('history?q=000001.SH'+extra))
     const days=index.data.slice(-5).reverse().map(r=>r.date)
     if(!days.length)throw Error()
     const results=[]
     for(let i=0;i<days.length;i+=2){
       if(id!==profileId)return
       const batch=days.slice(i,i+2).map(async date=>{
         const pool=await api('review?q='+date.replaceAll('-','')+extra).catch(()=>null)
         const hit=pool?.rows.find(r=>r.name===name)
         const complete=pool&&pool.total>0&&pool.rows.length===pool.total&&new Set(pool.rows.map(r=>r.name)).size===pool.total
         return {date,hit,complete,stale:pool?.stale||index.stale}
       })
       results.push(...await Promise.all(batch))
     }
     return results
   },items=>{
     limits.replaceChildren(node('small','按上证指数交易日 · 涨停池记录'))
     for(const {date,hit,complete,stale} of items){
       const line=node('div','')
       const text=hit?hit.streak+' 板 · 首封 '+hit.first:complete?'未上榜':'数据不足'
       const tag=node('span',(stale?'缓存 · ':'')+text)
       if(hit)tag.style.color=color(1)
       line.append(node('span',date),tag);limits.append(line)
     }
   })
 }
 profileDialog.onclose=()=>{if(!profileDialog.open)profileId++}
 $('#profileClose').onclick=()=>profileDialog.close()
 $('#profileOpen').onclick=()=>profile(stock.name,stock.title)
 const fields={turnoverPct:'换手率',ratio:'量比',amountWan:'成交额',amplitude:'振幅',capYi:'总市值',floatCapYi:'流通市值',open:'今开',high:'最高',low:'最低',prev:'昨收',pe:'市盈率',pb:'市净率'}
 const keys=Object.keys(fields),factKey='cn.quoteFacts.v1',factDialog=$('#factDialog')
 let shown=keys.slice(0,6),collapsed=false,draft,enabled,dragKey
 try{
   const config=JSON.parse(localStorage.getItem(factKey))
   if(Array.isArray(config?.shown)){
     const valid=keys.filter(k=>config.shown.includes(k))
     if(valid.length)shown=[...new Set(config.shown.filter(k=>valid.includes(k)))]
     collapsed=!!config.collapsed
   }
 }catch{}
 function saveFacts(){
   try{localStorage.setItem(factKey,JSON.stringify({shown,collapsed}))}catch{notice('行情栏设置仅本次有效')}
   factsBar(getTick(stock.name))
 }
 function factsBar(tick){
   const list=$('#factValues'),toggle=$('#factToggle')
   list.hidden=collapsed
   const bar=$('#quoteFacts')
   const parent=collapsed?$('#ticker'):bar
   if(toggle.parentNode!==parent){
     if(collapsed)parent.insertBefore(toggle,$('#minuteStatus'))
     else parent.insertBefore(toggle,$('#factEdit'))
   }
   bar.hidden=collapsed
   toggle.textContent=collapsed?'展开行情':'收起'
   toggle.setAttribute('aria-label',collapsed?'展开行情信息栏':'折叠行情信息栏')
   if(collapsed)return
   list.replaceChildren(...shown.map(k=>{
     const v=tick?.[k],cell=node('span',fields[k])
     let text=value(v)
     if(k==='amplitude'||k==='turnoverPct')text=value(v,'%')
     if(k==='amountWan')text=money(v*10000)
     if(k==='capYi'||k==='floatCapYi')text=v>=10000?value(v/10000,' 万亿'):value(v,' 亿')
     const b=node('b',text)
     if(['open','high','low'].includes(k)&&v>0&&v!==tick.prev)b.style.color=color(v-tick.prev)
     cell.append(b);return cell
   }))
 }
 $('#factToggle').onclick=()=>{collapsed=!collapsed;saveFacts()}
 function countFacts(){
   $('#factCount').textContent='已选 '+enabled.size+' / '+keys.length+' 项'
   $('#factSave').disabled=!enabled.size
 }
 function moveField(from,to){
   if(from<0||to<0||to>=draft.length||from===to)return
   draft.splice(to,0,draft.splice(from,1)[0]);listFields()
 }
 function listFields(){
   $('#factList').replaceChildren(...draft.map((key,i)=>{
     const row=node('div',''),label=node('label',''),box=node('input','')
     row.draggable=true;box.type='checkbox';box.checked=enabled.has(key)
     box.onchange=()=>{if(box.checked)enabled.add(key);else enabled.delete(key);countFacts()}
     label.append(box,fields[key]);row.append(label)
     for(const delta of [-1,1]){
       const b=node('button',delta<0?'↑':'↓')
       b.setAttribute('aria-label',(delta<0?'上移':'下移')+fields[key])
       b.disabled=i+delta<0||i+delta>=draft.length
       b.onclick=()=>moveField(i,i+delta);row.append(b)
     }
     row.ondragstart=e=>{dragKey=i;e.dataTransfer.setData('text/plain',key)}
     row.ondragend=()=>{dragKey=null;row.classList.remove('drop')}
     row.ondragover=e=>{if(Number.isInteger(dragKey)){e.preventDefault();row.classList.add('drop')}}
     row.ondragleave=()=>row.classList.remove('drop')
     row.ondrop=e=>{e.preventDefault();if(Number.isInteger(dragKey))moveField(dragKey,i);dragKey=null}
     return row
   }))
   countFacts()
 }
 function preset(list){
   enabled=new Set(list);draft=[...list,...keys.filter(k=>!enabled.has(k))];listFields()
 }
 $('#factEdit').onclick=()=>{preset(shown);factDialog.showModal()}
 $('#factLite').onclick=()=>preset(['turnoverPct','amountWan','capYi'])
 $('#factPro').onclick=()=>preset(keys)
 $('#factReset').onclick=()=>preset(keys.slice(0,6))
 $('#factCancel').onclick=()=>factDialog.close()
 $('#factSave').onclick=()=>{shown=draft.filter(k=>enabled.has(k));collapsed=false;saveFacts();factDialog.close()}
 function power(tick){
   const el=$('#bookPower')
   el.replaceChildren()
   if(!tick)return
   function split(a,b,l,r){
     if(!Number.isFinite(a)||!Number.isFinite(b)||a+b<=0)return
     const row=node('div',''),track=node('div',''),bar=node('div','')
     const share=a/(a+b)
     row.className='powerText';track.className='powerTrack'
     const buy=node('span',l+' '+number(a)),sell=node('span',r+' '+number(b))
     buy.style.color=bar.style.background=color(1);sell.style.color=track.style.background=color(-1)
     bar.style.width=share*100+'%'
     row.append(buy,sell);track.append(bar);el.append(row,track)
   }
   if(tick.book){
     const sum=levels=>levels.reduce((n,x)=>n+(x?.lots||0),0)
     const a=sum(tick.book.bids),b=sum(tick.book.asks)
     split(a,b,'委买','委卖')
     if(a+b){
       const row=node('div','委比 '+pct((a-b)/(a+b))+'　委差 '+(a>b?'+':'')+number(a-b)+' 手')
       row.style.color=color(a-b);el.append(row)
     }
   }
   split(tick.outer,tick.inner,'外盘','内盘')
   if(tick.outer+tick.inner>0)el.append(node('small','外盘占比 '+value(100*tick.outer/(tick.outer+tick.inner),'%')+' · 快照估算'))
   el.title='委比按已返回的五档挂单手数计算。外盘、内盘分别作为主动买入、卖出参考，实际归类以行情源为准。'
 }
 let lastBook,lastColors,lastSymbol
 function book(){
   const tick=getTick(stock.name),box=$('#cnBook')
   box.hidden=!stock.remote||!!stock.index||!!replay
   $('#profileOpen').hidden=$('#factToggle').hidden=box.hidden
   $('#quoteFacts').hidden=box.hidden||collapsed
   if(box.hidden){lastSymbol=null;return}
   const colors=[up,down,themeName].join('/')
   if(lastBook===tick&&lastColors===colors&&lastSymbol===stock.name)return
   lastSymbol=stock.name;factsBar(tick);power(tick)
   lastBook=tick;lastColors=colors
   const list=$('#bookLevels')
   list.replaceChildren()
   $('#bookTime').textContent=tick?etStamp(tick.time).slice(5)+' · 手':''
   if(!tick?.book){list.append(node('p','暂无五档快照'));return}
   const {asks,bids}=tick.book
   const max=Math.max(1,...asks.concat(bids).map(x=>x?.lots||0))
   for(const side of ['asks','bids']){
     for(let j=0;j<5;j++){
       const i=side==='asks'?4-j:j,level=tick.book[side][i]
       const row=document.createElement('div')
       const price=node('span',level?fmt(level.price):'—')
       if(level){
         price.style.color=color(level.price-tick.prev)
         row.style.setProperty('--depth',level.lots/max*100+'%')
       }
       row.style.setProperty('--side',contrast(side==='asks'?down:up))
       row.append(node('span',(side==='asks'?'卖':'买')+(i+1)),price,node('span',level?number(level.lots):'—'))
       list.append(row)
     }
   }
 }
 let five=false,active=false,series=null,request=0,pointer=null,frame=0,selected=null
 function paint(){
   frame=0
   if(!active||!series)return
   const W=canvas.clientWidth,H=canvas.clientHeight,d=devicePixelRatio
   if(!W||!H)return
   canvas.width=W*d;canvas.height=H*d;g.scale(d,d)
   const {prev,points,dates}=series
   const left=W<520?52:68,right=W-(W<520?50:66),top=16,base=Math.round(H*.72),bottom=H-27
   const mid=(top+base)/2,step=(right-left)/(dates?241*dates.length-1:240)
   const span=Math.max(.01,...points.flatMap(p=>[Math.abs(p.price-prev),Math.abs((p.avg??prev)-prev)]))*1.07
   const max=Math.max(1,...points.map(p=>p.volume))
   const x=p=>left+p.x*step,y=v=>mid-(v-prev)*(base-top)/(2*span)
   const style=getComputedStyle(document.body),grid=style.getPropertyValue('--edge-ui'),text=style.getPropertyValue('--subtle-ui')
   const blue=contrast('#62aeff'),gold=contrast('#efb352')
   function line(a,b,c,e,ink=grid){
     g.strokeStyle=ink;g.beginPath();g.moveTo(a,b);g.lineTo(c,e);g.stroke()
   }
   g.font='12px Consolas,monospace'
   for(let i=-3;i<=3;i++){
     const change=i*span/3,v=prev+change,h=y(v)
     if(!i)g.setLineDash([5,4])
     line(left,h,right,h,i?grid:text)
     g.setLineDash([])
     g.fillStyle=i?color(i):text
     g.textAlign='right';g.fillText(fmt(v),left-6,h+4,left-8)
     g.textAlign='left';g.fillText(i?pct(change/prev):dates?'基准':'昨收',right+5,h+4,W-right-7)
   }
   g.fillStyle=text
   if(dates){
     dates.forEach((date,i)=>{
       line(left+i*241*step,top,left+i*241*step,bottom)
       g.textAlign='center';g.fillText(date.slice(5),left+(i*241+120)*step,H-8,step*220)
     })
     line(right,top,right,bottom)
   }else for(const [m,time] of [[0,'09:30'],[60,'10:30'],[120,'11:30 / 13:00'],[180,'14:00'],[240,'15:00']]){
     const pos=left+m*step
     line(pos,top,pos,bottom)
     g.textAlign='center'
     if(W>=525||m%120===0)g.fillText(time,pos,H-8)
   }
   line(left,bottom,right,bottom)
   g.textAlign='right';g.fillText('量(手)',left-6,base+24)
   points.forEach((p,i)=>{
     const reference=dates&&points[i-1]?.day!==p.day?p.prior:points[i-1]?.price??prev
     g.fillStyle=contrast(p.price>=reference?up:down)
     const h=p.volume/max*(bottom-base-12)
     g.fillRect(x(p)-step*.35,bottom-h,Math.max(1,step*.7),h)
   })
   for(const field of ['avg','price']){
     g.strokeStyle=field==='avg'?gold:blue;g.lineWidth=1.6;g.beginPath()
     let last=-2,lastDay
     for(const p of points){
       if(p[field]==null)continue
       if(p.x-last===1&&p.day===lastDay)g.lineTo(x(p),y(p[field]))
       else g.moveTo(x(p),y(p[field]))
       last=p.x;lastDay=p.day
     }
     g.stroke()
   }
   const p=pointer===null?points.at(-1):points.reduce((a,b)=>Math.abs(x(a)-pointer)<=Math.abs(x(b)-pointer)?a:b)
   if(pointer!==null){
     g.lineWidth=1;g.setLineDash([4,4])
     line(x(p),top,x(p),bottom,text);line(left,y(p.price),right,y(p.price),text)
   }
   g.fillStyle=blue;g.beginPath();g.arc(x(p),y(p.price),3,0,Math.PI*2);g.fill()
   const price=node('span','价格 '+fmt(p.price)+(dates?'  区间 ':'  ')+pct(p.price/prev-1))
   price.style.color=blue
   const avg=node('span',p.avg==null?'':'均价 '+fmt(p.avg))
   avg.style.color=gold
   $('#trendReadout').replaceChildren(node('span',p.time),price,avg,node('span','量 '+number(p.volume)+' 手'),...(dates?[node('span','当日 '+pct(p.price/p.prior-1))]:[]))
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(paint)}
 canvas.onpointermove=e=>{pointer=e.offsetX;schedule()}
 canvas.onpointerleave=()=>{pointer=null;schedule()}
 new ResizeObserver(schedule).observe(canvas)
 async function update(force=false){
   if(!active)return
   const id=++request,target=stock
   const message=$('#trendMessage')
   $('#trendRefresh').disabled=true
   if(!series)message.textContent='正在获取分时数据…'
   try{
     const data=await api((five?'five':'trend')+'?q='+encodeURIComponent(target.name)+(force?'&refresh=1':''))
     if(id!==request||stock!==target)return
     series=data
     $('#trendTitle').textContent=five?data.dates.length+' 日 · 基准 '+fmt(data.prev):data.day+' · 北京时间'
     $('#trendTitle').title=five?'北京时间 · 右轴涨跌幅相对首个交易日前收，均价按日重置，缺少成交额时不显示':'北京时间'
     message.textContent=data.stale?'更新失败 · 使用旧数据':''
     schedule()
   }catch{
     if(id===request)message.textContent=series?'更新失败 · 使用旧数据':'分时行情不可用，请稍后刷新'
   }finally{if(id===request)$('#trendRefresh').disabled=false}
 }
 function toggle(on){
   active=on&&!!stock.remote&&!replay
   document.body.classList.toggle('trendMode',active)
   $('#trendPanel').hidden=!active
   $('#cnTrend').classList.toggle('on',active)
   $('#cnTrend').setAttribute('aria-pressed',String(active))
   request++;series=null;pointer=null;selected=null
   if(active){sync();details()}
   else{details();draw()}
 }
 function sync(){
   book()
   if(!active)return
   if(!stock.remote||replay)return toggle(false)
   if(selected===stock)return
   selected=stock;series=null;pointer=null
   g.clearRect(0,0,canvas.width,canvas.height)
   $('#trendTitle').textContent=stock.title
   $('#trendReadout').replaceChildren()
   update()
 }
 function changeRange(next){
   if(next===five)return
   five=next
   $('#trendOne').setAttribute('aria-pressed',String(!five))
   $('#trendFive').setAttribute('aria-pressed',String(five))
   selected=null;sync()
 }
 $('#trendFive').onclick=()=>changeRange(true)
 $('#trendOne').onclick=()=>changeRange(false)
 $('#trendK').onclick=()=>toggle(false)
 $('#cnTrend').hidden=false
 $('#cnTrend').onclick=()=>toggle(!active)
 $('#periods').addEventListener('click',e=>{if(active&&e.target.closest('[data-mode]'))toggle(false)},true)
 $('#trendRefresh').onclick=()=>{update(true);queueSnapshot()}
 let centerId=0,days=20,renderCenter=()=>{}
 let filter=''
 const columns={name:'股票',tech:'趋势 / 信号',range:'区间走势',amount:'成交额',turn:'换手率',price:'最新价',day:'日涨跌'}
 const optional=['tech','range','amount','turn']
 const hiddenCols=new Set(),analysis=new WeakMap()
 const order=$('#marketOrder'),periods=$('#sparkDays').querySelectorAll('button')
 try{
   for(const [key,label] of Object.entries(columns)){
     if(!['range','day'].includes(key))order.add(new Option(label+' ↓',key))
     if(key!=='day')order.add(new Option(label+' ↑',key+'Asc'))
   }
   const prefs=JSON.parse(localStorage.getItem('wd.cn.center'))
   for(const key of optional)if(prefs?.hidden?.includes(key))hiddenCols.add(key)
   if([5,10,20].includes(prefs?.days))days=prefs.days
   if(Array.from(order.options).some(o=>o.value===prefs?.order))order.value=prefs.order
 }catch{}
 function applyOptions(){
   periods.forEach(b=>b.setAttribute('aria-pressed',parseInt(b.textContent)===days))
   renderCenter()
   try{localStorage.setItem('wd.cn.center',JSON.stringify({days,order:order.value,hidden:[...hiddenCols]}))}catch{}
 }
 periods.forEach(b=>b.onclick=()=>{days=parseInt(b.textContent);applyOptions()})
 order.onchange=applyOptions
 const choices=$('#columnChoices')
 $('#editColumns').onclick=e=>{
   choices.hidden=!choices.hidden
   e.currentTarget.setAttribute('aria-expanded',!choices.hidden)
 }
 for(const key of optional){
   const label=node('label',columns[key]),box=node('input','')
   box.type='checkbox';box.checked=!hiddenCols.has(key)
   box.onchange=()=>{
     if(box.checked)hiddenCols.delete(key)
     else hiddenCols.add(key)
     applyOptions()
   }
   label.prepend(box);choices.append(label)
 }
 const filters=document.querySelectorAll('#marketStats button')
 for(const btn of filters)btn.onclick=()=>{
   filter=filter===btn.dataset.cross?'':btn.dataset.cross
   renderCenter()
 }
 function renderWatch(items,byId,info){
   const asc=order.value==='loss'||order.value.endsWith('Asc')
   const key=order.value==='loss'?'day':order.value.replace(/Asc$/,'')
   const visible=Object.keys(columns).filter(k=>!hiddenCols.has(k))
   panel.style.setProperty('--watch-cols',visible.map(k=>k==='name'?'minmax(0,1.3fr)':k==='tech'?'1.25fr':'1fr').join(' '))
   $('#marketColumns').replaceChildren(...visible.map(k=>{
     const btn=node('button',columns[k]+(key===k?(asc?' ↑':' ↓'):''))
     btn.className='col-'+k
     btn.onclick=()=>{
       order.value=key===k&&!asc?(k==='day'?'loss':k+'Asc'):k
       applyOptions()
     }
     return btn
   }))
   for(const btn of filters){
     const side=btn.dataset.cross
     btn.setAttribute('aria-pressed',filter===side)
     btn.querySelector('strong').textContent=items.filter(i=>info.get(i).signal.endsWith(side)).length+' 只'
   }
   const list=items.filter(i=>info.get(i).signal.endsWith(filter))
   function score(i){
     const t=byId.get(i.name),bars=i.data.slice(-days)
     return {name:i.name,tech:info.get(i).date||null,range:bars.length>=2?bars.at(-1).c/bars[0].c:null,
       amount:t?.amountWan,turn:t?.turnoverPct,price:t?.price,day:t?t.price/t.prev-1:null}[key]
   }
   if(key!=='saved')list.sort((a,b)=>{
     const x=score(a),y=score(b)
     if(x==null||y==null)return Number(x==null)-Number(y==null)
     return (asc?1:-1)*(x<y?-1:x>y?1:0)
   })
   const rows=list.map(i=>{
     const tick=byId.get(i.name),s=info.get(i),b=quoteButton(i,tick)
     const [name,range,quote]=b.children,[price,day]=quote.children
     const tech=node('span',s.trend),signal=node('small',s.signal||'暂无交叉')
     if(s.signal){
       signal.style.color=color(s.signal.endsWith('金叉')?1:-1)
       signal.textContent+=' '+s.date.slice(5)
     }
     tech.append(signal)
     tech.title='日线截至 '+i.data.at(-1)?.date+' · MA5 / 10 / 20'
     const a=tick?.amountWan,t=tick?.turnoverPct
     const cells={name,tech,range,price,day,amount:node('span',a==null?'—':a>=10000?fmt(a/10000)+'亿':fmt(a)+'万'),turn:node('span',t==null?'—':fmt(t)+'%')}
     b.replaceChildren(...visible.map(k=>{
       cells[k].classList.add('col-'+k)
       return cells[k]
     }))
     return b
   })
   $('#marketRows').replaceChildren(...(rows.length?rows:[node('p',filter?'暂无近期'+filter+'，再次点击上方筛选可查看全部':'搜索股票并加入自选后查看')]))
 }

 applyOptions()
 // Draw daily closes independently of the daily snapshot change at the right.
 function drawSpark(slot,bars){
   const data=bars?.slice(-days)
   if(!data||data.length<2){slot.textContent='暂无走势';return}
   const values=data.map(r=>r.c)
   const first=values[0],last=values.at(-1)
   const low=Math.min(...values),range=Math.max(...values)-low
   const y=v=>range?32-26*(v-low)/range:19
   const points=values.map((v,i)=>(3+i*98/(values.length-1)).toFixed(2)+','+y(v).toFixed(2))
   const svg=(name,attrs)=>{
     const el=document.createElementNS('http://www.w3.org/2000/svg',name)
     for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v)
     return el
   }
   const desc=data[0].date+' 至 '+data.at(-1).date+' · '+values.length+' 日收盘走势 '+pct(last/first-1)
   const plot=svg('svg',{viewBox:'0 0 108 38',role:'img','aria-label':desc})
   plot.append(
     svg('line',{x1:2,x2:106,y1:y(first),y2:y(first),stroke:'currentColor','stroke-dasharray':'2 3',opacity:.35}),
     svg('polyline',{points:points.join(' '),fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'}),
     svg('circle',{cx:101,cy:y(last),r:6,fill:'currentColor',opacity:.16}),
     svg('circle',{cx:101,cy:y(last),r:2.6,fill:'currentColor'})
   )
   slot.style.color=color(last-first)
   slot.title=desc
   slot.replaceChildren(plot,node('small',(values.length<days?values.length+'日 ':'')+pct(last/first-1)))
 }
 const sparkCache=new Map()
 async function indexTrends(id,indices,slots){
   // Limit concurrent history calls. Quotes and watchlist rows are already usable.
   const queue=indices.slice()
   async function worker(){
     while(queue.length&&id===centerId&&panel.open){
       const item=queue.shift()
       const cached=sparkCache.get(item.name)
       if(cached&&Date.now()-cached.fetched<300000)continue
       try{
         const result=await api('spark?q='+item.name)
         if(id!==centerId||!panel.open)return
         sparkCache.set(item.name,result)
         drawSpark(slots.get(item.name),result.data)
       }catch{if(!cached)drawSpark(slots.get(item.name),null)}
     }
   }
   await Promise.all([worker(),worker()])
 }
 function quoteButton(item,tick,slots){
   const b=node('button','')
   const change=tick?tick.price/tick.prev-1:0
   const price=node('strong',tick?fmt(tick.price):'—'),delta=node('span',tick?pct(change):'—')
   price.style.color=delta.style.color=color(change)
   const identity=node('span',''),quote=node('span',''),slot=node('span','加载中…')
   identity.className='quoteName';quote.className='quoteValue';slot.className='sparkSlot'
   identity.append(node('span',item.title),node('small',item.name))
   quote.append(price,delta)
   b.append(identity,slot,quote)
   if(item.index){
     slots.set(item.name,slot)
     const cached=sparkCache.get(item.name)
     if(cached)drawSpark(slot,cached.data)
   }else drawSpark(slot,item.data)
   b.title=tick?etStamp(tick.time)+' 北京时间':'报价暂不可用'
   b.onclick=()=>{panel.close();const saved=stocks.find(s=>s.name===item.name&&s.remote);if(saved)choose(saved);else load(item.name)}
   return b
 }
 async function center(){
   const id=++centerId
   $('#marketRefresh').disabled=true
   $('#marketHint').textContent='正在获取腾讯快照…'
   try{
     const indices=await api('search?q='+encodeURIComponent('指数'))
     const items=stocks.filter(s=>s.remote&&!s.index).slice(0,30)
     const [quotes,watch]=await Promise.all([indices,items].map(list=>list.length?api('snapshot?q='+list.map(s=>s.name).join(',')).catch(()=>[]):[]))
     if(id!==centerId||!panel.open)return
     const byId=new Map([...quotes,...watch].map(t=>[t.name,t]))
     const config=signals.snapshot(),signature=JSON.stringify(config),info=new Map()
     for(const i of items){
       let cached=analysis.get(i.data)
       if(cached?.signature!==signature){
         try{cached={signature,...signals.dailySummary(config,i.data)};analysis.set(i.data,cached)}
         catch{cached={trend:'计算失败',signal:'',date:''}}
       }
       info.set(i,cached)
     }
     $('#marketRule').textContent='不复权日线 · MA5/10/20 排列 · 近 5 根最新交叉 · '+signals.title(config)+(config.confirm?' · 收盘确认':' · 含未确认末根')
     const mean=watch.reduce((sum,t)=>sum+t.price/t.prev-1,0)/watch.length
     $('#meanMove').textContent=watch.length?pct(mean):'—'
     $('#meanMove').style.color=watch.length?color(mean):''
     const gain=watch.filter(t=>t.price>t.prev).length,loss=watch.filter(t=>t.price<t.prev).length
     $('#upShare').textContent=watch.length?Math.round(100*gain/watch.length)+'%':'—'
     const slots=new Map()
     renderCenter=()=>{
       $('#indexCards').replaceChildren(...indices.map(i=>quoteButton(i,byId.get(i.name),slots)))
       renderWatch(items,byId,info)
     }
     renderCenter()
     indexTrends(id,indices,slots)
     $('#breadth').textContent=items.length?'涨 '+gain+'　平 '+(watch.length-gain-loss)+'　跌 '+loss+'　·　'+watch.length+'/'+items.length+' 只':'尚未添加个股'
     $('#marketHint').textContent=byId.size?'腾讯快照 · 最新 '+etStamp(Math.max(...Array.from(byId.values(),q=>q.time)))+' 北京时间 · 自选前 30 只个股':'行情暂不可用，请稍后刷新'
   }catch{if(id===centerId)$('#marketHint').textContent='更新失败，请稍后刷新'}
   finally{if(id===centerId)$('#marketRefresh').disabled=false}
 }
 $('#cnMarket').hidden=false
 $('#cnMarket').onclick=()=>{if(!replay){panel.showModal();center()}}
 $('#marketClose').onclick=()=>panel.close()
 $('#marketRefresh').onclick=center
 globalThis.cnView={profile,book,sync,get active(){return active},poll(){if(active&&!$('#trendRefresh').disabled)update();if(panel.open&&!$('#marketRefresh').disabled)center()}}
})()
