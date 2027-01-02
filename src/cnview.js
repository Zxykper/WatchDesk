// Shared quote strip and return chart, followed by A-share views.
;(()=>{
 const number=n=>n.toLocaleString(i18n.locale)
 const color=v=>v===0?'var(--muted)':contrast(v>0?up:down)
 const pct=v=>(v>=.00005?'+':'')+fmt(v*100)+'%'
 function node(tag,text){
   const el=document.createElement(tag)
   el.textContent=text
   return el
 }
 const value=(v,unit='')=>Number.isFinite(v)?v.toFixed(2)+unit:'—'
 const signed=(v,unit='')=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(2)+unit:'—'
 const cap=v=>!Number.isFinite(v)?'—':v>=10000?value(v/10000,' 万亿'):value(v,' 亿')
 const money=v=>!Number.isFinite(v)?'—':Math.abs(v)>=1e8?value(v/1e8,' 亿'):value(v/1e4,' 万')
 const spot=!!globalThis.cryptoMarket
 const fields=!chinaMarket?{usdCap:spot?'流通市值（USD）':'总市值（USD）',open:'日开',high:'日高',low:'日低',prev:'前收',volume:'日成交量',amplitude:'日振幅',date:'日线日期',...(spot?{rate:'美元汇率',source:'报价来源'}:{})}:{turnoverPct:'换手率',ratio:'量比',amountWan:'成交额',amplitude:'振幅',capYi:'总市值',floatCapYi:'流通市值',open:'今开',high:'最高',low:'最低',prev:'昨收',pe:'市盈率',pb:'市净率'}
 const keys=Object.keys(fields),factKey=chinaMarket?'cn.quoteFacts.v1':'quoteFacts.v1',factDialog=$('#factDialog')
 const defaults=chinaMarket?['capYi','floatCapYi','turnoverPct','ratio','amountWan','amplitude']:keys.slice(0,7)
 let shown=defaults.slice(),collapsed=typeof matchMedia==='function'&&matchMedia('(max-width:720px)').matches,draft,enabled,dragKey
 try{
   const config=JSON.parse(localStorage.getItem(factKey))
   if(Array.isArray(config?.shown)){
     const valid=keys.filter(k=>config.shown.includes(k))
     if(valid.length)shown=[...new Set(config.shown.filter(k=>valid.includes(k)))]
     if(shown.join(',')===(chinaMarket?'turnoverPct,ratio,amountWan,amplitude,capYi,floatCapYi':'open,high,low,prev,volume,amplitude'))shown=defaults.slice()
     collapsed=!!config.collapsed
   }
 }catch{}
 function saveFacts(){
   try{localStorage.setItem(factKey,JSON.stringify({shown,collapsed}))}catch{notice('行情栏设置仅本次有效')}
   refreshFacts()
 }
 function mountUSLine(){
   const tab=$('#cnTrend'),plot=$('#trendPlot'),chart=$('#trendCanvas'),ctx=chart.getContext('2d')
   let active=false,name='',points=[],cursor=null
   tab.hidden=false
   $('#trendOne').hidden=$('#trendFive').hidden=true
   chart.setAttribute('aria-label',i18n.t('常规分时 · 美东时间'))
   function paint(){
     if(!active)return
     const w=plot.clientWidth,h=plot.clientHeight,dpr=devicePixelRatio||1
     if(chart.width!==Math.round(w*dpr)||chart.height!==Math.round(h*dpr)){
       chart.width=Math.round(w*dpr);chart.height=Math.round(h*dpr)
     }
     chart.style.width=w+'px';chart.style.height=h+'px'
     ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);ctx.setLineDash([])
     $('#trendReadout').textContent=''
     $('#trendMessage').textContent=points.length?'':i18n.t(chart.drawn?'暂无分时':'加载中…')
     if(!points.length||w<120||h<80)return
     const style=getComputedStyle(plot),muted=style.getPropertyValue('--subtle-ui'),edge=style.getPropertyValue('--edge-ui')
     const prices=points.map(p=>p.c),max=Math.max(...prices),min=Math.min(...prices)
     const pad=Math.max(.01,(max-min)*.08),top=max+pad,range=max-min+pad*2
     const left=9,right=w-72,bottom=h-29,x=p=>left+p.fraction*(right-left),y=p=>10+(top-p.c)/range*(bottom-10)
     ctx.font='12px system-ui';ctx.fillStyle=muted;ctx.strokeStyle=edge
     for(let i=0;i<=4;i++){
       const line=10+i*(bottom-10)/4
       ctx.fillText(fmt(top-range*i/4),right+6,line+4)
       ctx.beginPath();ctx.moveTo(left,line);ctx.lineTo(right,line);ctx.stroke()
     }
     ctx.fillText('09:30',left,h-8);ctx.fillText(points[0].closeET+' ET',right-52,h-8)
     ctx.strokeStyle=style.getPropertyValue('--accent-ui');ctx.lineWidth=1.7
     ctx.beginPath()
     for(const [i,p] of points.entries()){
       if(!i||p.t-points[i-1].t>60)ctx.moveTo(x(p),y(p))
       ctx.lineTo(x(p)+.5,y(p))
     }
     ctx.stroke()
     const p=cursor===null?points.at(-1):points.reduce((a,b)=>Math.abs(x(a)-cursor)<Math.abs(x(b)-cursor)?a:b)
     if(cursor!==null){
       ctx.lineWidth=1;ctx.strokeStyle=muted;ctx.setLineDash([4,4])
       ctx.beginPath();ctx.moveTo(x(p),10);ctx.lineTo(x(p),bottom);ctx.moveTo(left,y(p));ctx.lineTo(right,y(p));ctx.stroke()
     }
     ctx.fillStyle=style.getPropertyValue('--accent-ui');ctx.beginPath();ctx.arc(x(p),y(p),3,0,Math.PI*2);ctx.fill()
     $('#trendReadout').textContent=(p.stale?i18n.t('旧缓存')+' · ':'')+p.date+' ET · '+fmt(p.c)+' USD'+(Number.isFinite(p.v)?' · '+i18n.t('成交量')+' '+number(p.v):'')
   }
   function sync(){
     if(!active)return
     if(!stock.remote||replay)return toggle(false)
     if(name===stock.name)return
     name=stock.name;points=[];cursor=null;chart.drawn=null
     $('#trendTitle').textContent=name
     paint()
     observeDayTrend(chart,name,data=>{points=data;paint()})
   }
   function toggle(on){
     active=!!(on&&stock.remote&&!replay)
     document.body.classList.toggle('trendMode',active)
     $('#trendPanel').hidden=!active
     tab.classList.toggle('on',active);tab.setAttribute('aria-pressed',String(active))
     if(active)sync()
     else{observeDayTrend.release(chart);name='';points=[];draw()}
     quoteStatus()
   }
   globalThis.syncUSLine=sync
   tab.onclick=()=>toggle(!active)
   $('#trendK').onclick=()=>toggle(false)
   $('#trendRefresh').onclick=()=>observeDayTrend.refresh(chart)
   $('#periods').addEventListener('click',e=>{if(active&&e.target.closest('[data-mode]'))toggle(false)},true)
   let frame
   chart.onpointermove=e=>{
     cursor=e.offsetX
     if(!frame)frame=requestAnimationFrame(()=>{frame=0;paint()})
   }
   chart.onpointerdown=chart.onpointermove
   chart.onpointerleave=chart.onpointercancel=()=>{cursor=null;paint()}
   new ResizeObserver(paint).observe(plot)
 }
 let capRequest,capTimer,capRetry
 function marketCap(asset){
   if((collapsed||!shown.includes('usdCap'))&&!(spot&&$('#stockProfile').open)||stock.index||document.hidden)return null
   const id=stock.name,venue=spot?spotVenue:'us'
   if(capRequest?.id!==id||Date.now()>=capRequest.until){
     clearTimeout(capTimer);clearTimeout(capRetry)
     capRequest?.controller.abort()
     const job=capRequest={id,controller:new AbortController(),until:Date.now()+300000}
     capTimer=setTimeout(async()=>{
       try{
         const res=await fetch('/api/capitalization?venue='+venue+'&q='+encodeURIComponent(id),{signal:job.controller.signal})
         if(!res.ok)throw Error()
         const data=await res.json()
         if(data.id===id&&data.venue===venue&&Number.isFinite(data.value)&&data.value>0)job.data=data
       }catch{job.until=Date.now()+60000}
       if(job!==capRequest||stock.name!==id)return
       if(spot&&$('#stockProfile').open)globalThis.spotDesk?.renderDetail()
       capRetry=setTimeout(()=>{if(stock.name===id&&!document.hidden)refreshFacts()},Math.max(1000,job.until-Date.now()+50))
       refreshFacts()
     },180)
   }
   const d=capRequest.data
   return d&&(!spot||Math.abs(asset?.price/d.price-1)<.15)?d.value:null
 }
 if(spot)globalThis.spotCap=asset=>marketCap(asset)?capRequest.data:null
 if(!chinaMarket)document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshFacts()})
 function refreshFacts(){
   if(chinaMarket)return factsBar(getTick(stock.name))
   renderReturns()
   globalThis.dashboard?.sideTrend()
   globalThis.paperDesk?.refreshDepth()
   const bar=stock.remote&&!replay&&stock.data?.at(-1)
   $('#factToggle').hidden=!bar
   if(!bar){$('#quoteFacts').hidden=true;return}
   const prev=stock.data.at(-2)?.c,asset=spot&&globalThis.spotDesk?.asset(stock.name)
   factsBar({usdCap:marketCap(asset),open:bar.o,high:bar.h,low:bar.l,volume:bar.v,date:bar.date,prev,
     amplitude:prev>0&&bar.h>=bar.l?(bar.h-bar.l)/prev*100:null,
     rate:asset?.rate,source:asset?.sourceQuote})
 }
 function factsBar(tick){
   const list=$('#factValues'),toggle=$('#factToggle'),edit=$('#factEdit')
   list.hidden=collapsed
   const bar=$('#quoteFacts'),ticker=$('#ticker')
   const isMob=typeof matchMedia==='function'&&matchMedia('(max-width:720px)').matches
   const toggleParent=(collapsed||isMob)?ticker:bar
   if(toggle.parentNode!==toggleParent){
     if(toggleParent===ticker)ticker.insertBefore(toggle,$('#minuteStatus'))
     else bar.insertBefore(toggle,edit?.parentNode===bar?edit:null)
   }
   const editParent=(isMob&&!collapsed)?ticker:bar
   if(edit&&edit.parentNode!==editParent){
     if(editParent===ticker)ticker.insertBefore(edit,toggle)
     else bar.append(edit)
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
     if(k==='capYi'||k==='floatCapYi')text=i18n.lang==='en'&&Number.isFinite(v)?Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:2}).format(v*1e8):cap(v)
     if(!chinaMarket){
       if(k==='usdCap')text=v?i18n.lang==='en'?Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:2}).format(v):cap(v/1e8):'—'
       else if(k==='source'||k==='date')text=v||'—'
       else if(k==='volume')text=Number.isFinite(v)?v.toLocaleString(i18n.locale,{maximumFractionDigits:6}):'—'
       else if(k==='rate')text=Number.isFinite(v)?String(v):'—'
       else if(k!=='amplitude')text=Number.isFinite(v)?fmt(v):'—'
       cell.title=k==='usdCap'?(v?capRequest.data.source+' · '+new Date(capRequest.data.at).toISOString().slice(0,16)+' UTC':'—'):stock.data.at(-1).date+(spot?' · UTC · USD':' · ET · USD')
     }
     const b=node('b',text)
     if(['open','high','low'].includes(k)&&v>0&&v!==tick.prev)b.style.color=color(v-tick.prev)
     cell.append(b);return cell
   }))
 }
 $('#factToggle').onclick=()=>{collapsed=!collapsed;saveFacts()}
 if(typeof matchMedia==='function'){
   const mq=matchMedia('(max-width:720px)')
   mq.addEventListener?.('change',()=>refreshFacts())
 }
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
 $('#factLite').onclick=()=>preset(chinaMarket?['turnoverPct','amountWan','capYi']:['high','low','volume'])
 $('#factPro').onclick=()=>preset(keys)
 $('#factReset').onclick=()=>preset(defaults)
 $('#factCancel').onclick=()=>factDialog.close()
 $('#factSave').onclick=()=>{shown=draft.filter(k=>enabled.has(k));collapsed=false;saveFacts();factDialog.close()}
 const returns=$('#stockReturns'),quickPeer=$('#quickPeer')
 if(chinaMarket)quickPeer.onclick=()=>peers(stock.name,stock.title)
 let returnData,returnTheme
 function renderReturns(){
   returns.hidden=!stock.remote||!!replay
   quickPeer.hidden=chinaMarket?returns.hidden||!!stock.index:!stock.remote||!!replay
   const bars=stock.data,theme=[up,down,themeName].join('/')
   if(returns.hidden||returnData===bars&&returnTheme===theme)return
   returnData=bars;returnTheme=theme
   const series=spot&&bars.at(-1)?.date===new Date().toISOString().slice(0,10)?bars.slice(0,-1):bars
   const last=series.at(-1)
   returns.replaceChildren()
   for(const n of [5,20,60]){
     const start=series.at(-1-n)
     const move=start?.c?last.c/start.c-1:null
     const item=node('span',n+'日'),v=node('b',move===null?'—':(move>0?'+':'')+(move*100).toFixed(2)+'%')
     if(move)v.style.color=color(move)
     item.title=start?start.date+' 至 '+last.date+(chinaMarket?' · 不复权收盘价涨跌幅':' · 区间收盘涨跌幅'):'日线记录不足'
     item.append(v);returns.append(item)
   }
   const points=series.slice(-21).map(r=>r.c)
   if(points.length<21)return
   const lo=Math.min(...points),hi=Math.max(...points)
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
   svg.setAttribute('viewBox','0 0 88 26')
   svg.setAttribute('aria-label','近 20 日收盘走势')
   const path=document.createElementNS(svg.namespaceURI,'polyline')
   path.setAttribute('points',points.map((v,i)=>(2+i*4.2)+','+(hi===lo?13:23-20*(v-lo)/(hi-lo))).join(' '))
   svg.style.color=color(points.at(-1)-points[0])
   svg.append(path);returns.prepend(svg)
 }
 if(!chinaMarket){
   if(!spot)mountUSLine()
   globalThis.refreshMarketFacts=refreshFacts
   refreshFacts()
   return
 }
 const panel=$('#marketPanel'),canvas=$('#trendCanvas'),g=canvas.getContext('2d')
 const profileDialog=$('#stockProfile'),period=$('#profilePeriod')
 let profileId=0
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
   renderDiagnosis($('#cnDiagnosis'),stock)
   $('#profileTitle').textContent=title+' · '+name
   actionBadge($('#profileTitle'),stocks.find(s=>s.name===name),true)
   $('#peerOpen').onclick=()=>peers(name,title)
   $('#profileRefresh').onclick=()=>profile(name,title,true)
   period.hidden=true;period.replaceChildren();period.onchange=null;$('#cnReports').replaceChildren()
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
     facts($('#profileFacts'),[['总市值',cap(t.capYi)],['流通市值',cap(t.floatCapYi)],['市盈率',value(t.pe)],['市净率',value(t.pb)],['换手率',value(t.turnoverPct,'%')],['成交额',money(t.amountWan*10000)]])
   })
   fill(finance,()=>api('reports?q='+name+extra),result=>{
     const rows=result.rows
     const item=stocks.find(s=>s.name===name)
     if(item&&rows[0]?.industry)item.industry=rows[0].industry
     period.replaceChildren(...rows.map((r,i)=>new Option(r.date,String(i))))
     period.hidden=false
     period.onchange=()=>{
       const r=rows[period.selectedIndex]
       compareReports($('#cnReports'),rows,true,r.date)
       meta.textContent=(r.venue||name.slice(-2))+'   /   所属行业 '+(r.industry||'—')
       facts(finance,[['营业收入',money(r.revenue)],['营收同比',signed(r.salesGrowth,'%'),r.salesGrowth],['归母净利润',money(r.profit)],['净利润同比',signed(r.profitGrowth,'%'),r.profitGrowth],['加权 ROE',value(r.roe,'%')],['毛利率',value(r.margin,'%')],['每股收益',value(r.eps,' 元')],['每股净资产',value(r.bps,' 元')],['每股经营现金流',value(r.cash,' 元')]])
       notice.textContent=(result.stale?'旧缓存 · ':'')+'公告日 '+(r.notice||'—')+' · 营收和利润为年初至报告期末累计值'
     }
     period.onchange()
   })
   fill(flow,()=>api('flow?q='+name+extra),result=>{
     const rows=result.rows.slice(-5).reverse(),max=Math.max(1,...rows.map(r=>Math.abs(r.net)))
     const total=rows.reduce((v,r)=>v+r.net,0)
     flow.replaceChildren(node('small',(result.stale?'旧缓存 · ':'')+'近 '+rows.length+' 日合计 '+money(total)+'元'))
     for(const r of rows){
       const line=node('div',''),track=node('span',''),bar=node('i',''),amount=node('span',money(r.net))
       const size=Math.abs(r.net)/max*50
       bar.style.width=size+'%';bar.style.left=(r.net<0?50-size:50)+'%'
       bar.style.background=amount.style.color=color(r.net)
       track.append(bar);line.append(node('span',r.date),track,amount)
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
   renderReturns()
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
         row.style.setProperty('--depth',Math.max(8,level.lots/max*100)+'%')
       }else{
         row.classList.add('bookEmpty')
       }
       row.style.setProperty('--side',contrast(side==='asks'?down:up))
       row.append(node('span',(side==='asks'?'卖':'买')+(i+1)),price,node('span',level?number(level.lots):'—'))
       list.append(row)
     }
   }
 }
 const tapeDesk=$('#tapeDesk'),tapeMin=$('#tapeMin'),tapeSide=$('#tapeSide'),dots=$('#tapeDots'),tapeList=$('#tapeList')
 const tapeButton=$('#tapeOpen'),badge=$('#tapeStatus')
 let tape=null,filtered=[],bubbles=[],targets=[],focusTick=null,tapeJob=null,warning='',tapeLimit=60
 let limitWan=20
 try{
   const prefs=JSON.parse(localStorage.getItem('cn.tape.v1'))
   if(Number.isFinite(prefs?.min)&&prefs.min>=0&&prefs.min<=1000000)limitWan=prefs.min
   dots.checked=prefs?.dots===true
 }catch{}
 tapeMin.value=limitWan
 const sideName=n=>i18n.t(n>0?'买盘':n<0?'卖盘':'中性或竞价')
 const tapeMoney=n=>n<10000?Math.round(n).toLocaleString(i18n.locale)+' '+i18n.t('元'):money(n)
 function saveTape(){
   try{localStorage.setItem('cn.tape.v1',JSON.stringify({min:limitWan,dots:dots.checked}))}catch{}
 }
 function availableTape(){return active&&stock.remote&&!stock.index&&!five&&!replay}
 const flowToggle=$('#flowToggle'),flowPane=$('#intradayFunds'),flowCanvas=$('#flowPlot'),flowLabel=$('#flowLabel'),flowKind=$('#minuteKind')
 const flowFields=['net','huge','large','medium','small'],flowColors=['#28b6a7','#ff8269','#e8b038','#698df6','#bb83dc']
 let flowData=null,flowJob=null
 function clearFlow(){
   flowJob?.abort();flowJob=null;flowData=null
   flowLabel.textContent='';flowCanvas.hidden=true
   flowToggle.hidden=!availableTape()
   flowPane.hidden=flowToggle.hidden||flowToggle.getAttribute('aria-pressed')!=='true'
 }
 async function readFlow(){
   if(flowPane.hidden||document.hidden||!series||flowJob||!availableTape())return
   const job=flowJob=new AbortController(),name=stock.name,day=series.day
   const timer=setTimeout(()=>job.abort(),10000)
   if(!flowData)flowLabel.textContent='加载中…'
   try{
     const res=await fetch('/api/cn/minuteFlow?q='+encodeURIComponent(name),{signal:job.signal,cache:'no-store'})
     const d=await res.json()
     if(job!==flowJob||series?.day!==day||stock.name!==name)return
     if(!res.ok||d.name!==name||d.day!==day||!d.rows?.length)throw Error()
     flowData={...d,byX:new Map(d.rows.map(r=>[r.x,r]))}
     flowCanvas.hidden=false;schedule()
   }catch{
     if(job===flowJob){
       if(flowData){flowData.stale=true;schedule()}
       else flowLabel.textContent='暂无同日分时资金'
     }
   }finally{clearTimeout(timer);if(flowJob===job)flowJob=null}
 }
 flowToggle.onclick=()=>{
   flowToggle.setAttribute('aria-pressed',String(flowPane.hidden))
   clearFlow();readFlow();schedule()
 }
 flowKind.onchange=()=>schedule()
 flowCanvas.onpointermove=e=>{pointer=e.offsetX;schedule()}
 flowCanvas.onpointerleave=()=>{pointer=null;schedule()}
 function paintFlow(left,right,x,p){
   if(!flowData||flowPane.hidden)return
   const {rows,byX,stale}=flowData,k=flowKind.selectedIndex,key=flowFields[k]
   const w=flowCanvas.clientWidth,h=flowCanvas.clientHeight,ratio=Math.min(2,devicePixelRatio||1)
   if(!w||!h)return
   if(flowCanvas.width!==Math.round(w*ratio)||flowCanvas.height!==Math.round(h*ratio)){
     flowCanvas.width=Math.round(w*ratio);flowCanvas.height=Math.round(h*ratio)
   }
   const ctx=flowCanvas.getContext('2d'),peak=Math.max(1,...rows.map(r=>Math.abs(r[key])))
   ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h)
   const y=r=>h/2-r[key]*(h/2-6)/peak,ink=contrast(flowColors[k])
   ctx.strokeStyle=getComputedStyle(document.body).getPropertyValue('--edge-ui')
   ctx.beginPath();ctx.moveTo(left,h/2);ctx.lineTo(right,h/2);ctx.stroke()
   ctx.beginPath();ctx.strokeStyle=ink;ctx.lineWidth=1.6
   let prev=-2
   for(const r of rows){
     if(r.x===prev+1)ctx.lineTo(x(r),y(r))
     else ctx.moveTo(x(r),y(r))
     prev=r.x
   }
   ctx.stroke()
   const r=pointer===null?rows.at(-1):byX.get(p.x)
   const money=n=>(n<0?'−':n>0?'+':'')+tapeMoney(Math.abs(n))
   ctx.fillStyle=ink;ctx.font='10px sans-serif'
   ctx.fillText(money(peak),2,11,left-5);ctx.fillText(money(-peak),2,h-3,left-5)
   const parts=[i18n.t(stale?'旧缓存':'延迟数据'),r?r.time+' '+money(r[key]):'—']
   if(r){
     ctx.beginPath();ctx.moveTo(x(r),0);ctx.lineTo(x(r),h);ctx.stroke()
     ctx.beginPath();ctx.arc(x(r),y(r),3,0,Math.PI*2);ctx.fill()
     for(const n of [1,5,15,30]){
       const old=byX.get(r.x-n)
       if(!old)continue
       const delta=r[key]-old[key]
       parts.push(n+'m '+money(delta))
       if(n===5&&k===0){
         const a=series.points.find(v=>v.x===old.x),b=series.points.find(v=>v.x===r.x)
         if(a&&b&&(b.price-a.price)*delta<0)parts.push(i18n.t('近五分钟价格与主力净额反向'))
       }
     }
   }
   const text=parts.join(' · ')
   if(flowLabel.textContent!==text)flowLabel.textContent=text
 }
 function resetTape(){
   clearFlow()
   tapeJob?.abort();tapeJob=null
   tape=null;filtered=[];bubbles=[];targets=[];focusTick=null;warning='';tapeLimit=60
   tapeButton.hidden=!availableTape()
   badge.hidden=true
   if(tapeDesk.open)tapeDesk.close()
 }
 function tapeSummary(){
   const last=filtered.at(-1)
   badge.hidden=!availableTape()||!dots.checked
   badge.textContent=warning||(focusTick?focusTick.time+' · '+sideName(focusTick.side)+' · '+fmt(focusTick.price)+' · '+number(focusTick.lots)+' '+i18n.t('手')+' · ≈'+tapeMoney(focusTick.amount):
     tape?i18n.t('延迟明细')+' · '+(last?last.time+' · '+sideName(last.side)+' ≈'+tapeMoney(last.amount):i18n.t('暂无匹配记录')):i18n.t('加载中…'))
 }
 function renderTape(){
   tapeSummary()
   if(!tapeDesk.open)return
   const last=tape?.rows.at(-1)
   $('#tapeSource').textContent=stock.name+' · '+(tape?tape.day+' '+last.time+' · ':'')+i18n.t('东方财富 · 延迟明细')
   $('#tapeHint').textContent=warning||(!tape?i18n.t('加载中…'):filtered.length?i18n.t('匹配批次')+' '+filtered.length+' / '+tape.rows.length+' · '+i18n.t('点击记录定位气泡'):i18n.t('暂无匹配记录'))
   const stats=$('#tapeStats')
   stats.replaceChildren()
   if(tape){
     let buy=0,sell=0,neutral=0
     for(const r of filtered){
       if(r.side===1)buy+=r.amount
       else if(r.side===-1)sell+=r.amount
       else neutral+=r.amount
     }
     const total=buy+sell+neutral
     const lastRow=tape.rows.at(-1)
     let run=0
     for(let i=tape.rows.length-1;i>=0&&limitWan>0&&lastRow.side;i--){
       const r=tape.rows[i]
       if(r.side!==lastRow.side||r.amount<limitWan*10000||tapeSide.selectedIndex&&[null,1,-1,0][tapeSide.selectedIndex]!==r.side)break
       run++
     }
     if(run>=3)$('#tapeHint').textContent+=' · '+i18n.t('连续同向大额批次')+' '+sideName(lastRow.side)+' × '+run
     for(const [label,n,side] of [['买盘',buy,1],['卖盘',sell,-1],['买卖差额',buy-sell,Math.sign(buy-sell)]]){
       const item=node('div',label),v=node('strong',tapeMoney(Math.abs(n)))
       if(n<0)v.textContent='−'+v.textContent
       v.style.color=color(side)
       item.append(v,node('small',side&&total&&label!=='买卖差额'?(100*n/total).toFixed(1)+'%':''));stats.append(item)
     }
   }
   for(const b of document.querySelectorAll('#tapePresets button'))b.setAttribute('aria-pressed',String(+b.textContent===limitWan))
   const top=tapeList.scrollTop,frag=document.createDocumentFragment()
   for(const r of filtered.slice(-tapeLimit).reverse()){
     const b=node('button','')
     b.className='tapeCols'
     const value=node('b',tapeMoney(r.amount))
     value.style.color=color(r.side)
     b.append(node('span',r.time),node('span',fmt(r.price)),node('span',number(r.lots)+' / '+number(r.count)),value)
     b.title=sideName(r.side)
     b.firstChild.append(node('small',b.title))
     b.onclick=()=>{
       dots.checked=true;saveTape();focusTick=r;tapeSummary();schedule();tapeDesk.close()
     }
     frag.append(b)
   }
   if(filtered.length>tapeLimit){
     const more=node('button','显示更多')
     more.onclick=()=>{tapeLimit+=60;renderTape()}
     frag.append(more)
   }
   tapeList.replaceChildren(frag);tapeList.scrollTop=top
 }
 function filterTape(){
   const side=[null,1,-1,0][tapeSide.selectedIndex],peak=new Map()
   filtered=(tape?.rows||[]).filter(r=>r.amount>=limitWan*10000&&(side==null||r.side===side))
   for(const r of filtered){
     const m=r.time.slice(0,5)
     if(!peak.has(m)||peak.get(m).amount<r.amount)peak.set(m,r)
   }
   bubbles=[...peak.values()]
   if(focusTick)focusTick=filtered.find(r=>r.time===focusTick.time&&r.price===focusTick.price)||null
   renderTape();schedule()
 }
 async function fetchTape(){
   if(!availableTape()||document.hidden||!series||tapeJob||(!dots.checked&&!tapeDesk.open))return
   const item=stock,day=series.day,job=tapeJob=new AbortController()
   const timeout=setTimeout(()=>job.abort(),12000)
   try{
     const res=await fetch('/api/cn/tape?q='+encodeURIComponent(item.name),{signal:job.signal,cache:'no-store'})
     const data=await res.json()
     if(tapeJob!==job||stock!==item||day!==series?.day)return
     if(!res.ok||!data.rows?.length||data.name!==item.name||data.day!==day||Math.abs(data.prev-series.prev)>.005)throw Error()
     for(const r of data.rows){
       const [h,m,s]=r.time.split(':').map(Number),min=60*h+m
       r.x=Math.min(240,Math.max(0,min-570-(min>=780?90:0)+s/60))
       if(min===690)r.x=120
       r.amount=r.price*r.lots*100
     }
     tape=data;warning='';filterTape()
   }catch{
     if(tapeJob===job){
       warning=tape?'明细刷新失败，显示旧快照':'暂无同日成交明细'
       renderTape()
     }
   }finally{clearTimeout(timeout);if(tapeJob===job)tapeJob=null}
 }
 function openTape(){
   if(!availableTape()||tapeDesk.open)return
   tapeDesk.showModal();tapeDesk.focus();tapeLimit=60;tapeList.scrollTop=0
   if(!series)warning='等待分时行情'
   renderTape()
   if(!series&&!$('#trendRefresh').disabled)update()
   else if(!tape||Date.now()-tape.fetched>12000)fetchTape()
 }
 tapeButton.onclick=badge.onclick=openTape
 $('#tapeClose').onclick=()=>tapeDesk.close()
 function refilter(){
   if(!tapeMin.validity.valid){tapeMin.value=limitWan;return}
   limitWan=tapeMin.valueAsNumber;tapeLimit=60;tapeList.scrollTop=0;focusTick=null
   saveTape();filterTape()
 }
 for(const b of document.querySelectorAll('#tapePresets button'))b.onclick=()=>{tapeMin.value=b.textContent;refilter()}
 tapeMin.onchange=tapeSide.onchange=refilter
 dots.onchange=()=>{focusTick=null;saveTape();filterTape();if(dots.checked)fetchTape()}
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden){tapeJob?.abort();tapeJob=null;flowJob?.abort();flowJob=null}
   else if(availableTape()&&(dots.checked||tapeDesk.open||!flowPane.hidden))update()
 })
 function drawBubbles(x,y,top,base){
   targets=[]
   if(!dots.checked||five||!tape||tape.day!==series.day)return
   const max=Math.max(1,...bubbles.map(r=>r.amount))
   g.save()
   for(const r of focusTick?[...bubbles,focusTick]:bubbles){
     const cx=x(r),cy=y(r.price),radius=3+9*Math.sqrt(r.amount/max)
     if(cy<top||cy>base)continue
     const ink=r.side?color(r.side):contrast('#99a6ba')
     g.beginPath();g.arc(cx,cy,radius,0,Math.PI*2)
     g.globalAlpha=r===focusTick?0.9:0.42;g.fillStyle=ink;g.fill()
     g.globalAlpha=1;g.lineWidth=r===focusTick?2:1;g.strokeStyle=r===focusTick?contrast('#ffc84c'):ink;g.stroke()
     targets.push({r,cx,cy,radius})
   }
   g.restore()
 }
 canvas.addEventListener('click',e=>{
   if(!active||five||!dots.checked)return
   let best=Infinity;focusTick=null
   for(const hit of targets){
     const dist=Math.hypot(e.offsetX-hit.cx,e.offsetY-hit.cy)
     if(dist<=Math.max(11,hit.radius)&&dist<best){best=dist;focusTick=hit.r}
   }
   tapeSummary();schedule()
 })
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
   const span=Math.max(.01,...(dots.checked?bubbles.map(r=>Math.abs(r.price-prev)):[]),...points.flatMap(p=>[Math.abs(p.price-prev),Math.abs((p.avg??prev)-prev)]))*1.07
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
     g.textAlign='left';g.fillText(i?pct(change/prev):i18n.t(dates?'基准':'昨收'),right+5,h+4,W-right-7)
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
   g.textAlign='right';g.fillText(i18n.t('量(手)'),left-6,base+24)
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
   drawBubbles(x,y,top,base)
   const p=pointer===null?points.at(-1):points.reduce((a,b)=>Math.abs(x(a)-pointer)<=Math.abs(x(b)-pointer)?a:b)
   paintFlow(left,right,x,p)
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
     if(!Array.isArray(data?.points)||!data.points.length||!(data.prev>0)||five&&!data.dates?.length)throw Error()
     if(series&&series.day!==data.day)resetTape()
     series=data;readFlow()
     if(availableTape()&&(dots.checked||tapeDesk.open)){tapeSummary();fetchTape()}
     $('#trendTitle').textContent=five?data.dates.length+' 日 · 基准 '+fmt(data.prev):data.day+' · 北京时间'
     $('#trendTitle').title=five?'北京时间 · 右轴涨跌幅相对首个交易日前收，均价按日重置，缺少成交额时不显示':'北京时间'
     message.textContent=data.stale?'更新失败 · 使用旧数据':''
     schedule()
   }catch{
     if(id===request&&tapeDesk.open){warning='等待分时行情';renderTape()}
     if(id===request)message.textContent=series?'更新失败 · 使用旧数据':'分时行情不可用，请稍后刷新'
   }finally{if(id===request)$('#trendRefresh').disabled=false}
 }
 function toggle(on){
   active=on&&!!stock.remote&&!replay
   document.body.classList.toggle('trendMode',active)
   $('#trendPanel').hidden=!active
   $('#cnTrend').classList.toggle('on',active)
   $('#cnTrend').setAttribute('aria-pressed',String(active))
   request++;series=null;pointer=null;selected=null;resetTape()
   if(active){sync();details()}
   else{details();draw()}
 }
 function sync(){
   book()
   if(!active)return
   if(!stock.remote||replay)return toggle(false)
   if(selected===stock)return
   selected=stock;series=null;pointer=null;resetTape()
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
 let centerId=0,renderCenter=()=>{}
 let filter=''
 const columns={name:'股票',tech:'趋势 / 信号',range:'当日分时',amount:'成交额',turn:'换手率',price:'最新价',day:'日涨跌'}
 const optional=['tech','range','amount','turn']
 const hiddenCols=new Set(),analysis=new WeakMap()
 const order=$('#marketOrder')
 try{
   for(const [key,label] of Object.entries(columns)){
     if(!['range','day'].includes(key))order.add(new Option(label+' ↓',key))
     if(key!=='day'&&key!=='range')order.add(new Option(label+' ↑',key+'Asc'))
   }
   const prefs=JSON.parse(localStorage.getItem('wd.cn.center'))
   for(const key of optional)if(prefs?.hidden?.includes(key))hiddenCols.add(key)

   if(Array.from(order.options).some(o=>o.value===prefs?.order))order.value=prefs.order
 }catch{}
 function applyOptions(){

   renderCenter()
   try{localStorage.setItem('wd.cn.center',JSON.stringify({order:order.value,hidden:[...hiddenCols]}))}catch{}
 }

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
     if(k==='range'){btn.disabled=true;btn.title='仅显示当日分时，可按日涨跌排序'}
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
     const t=byId.get(i.name)
     return {name:i.name,tech:info.get(i).date||null,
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
 function drawSpark(slot,data){
   if(data.length<2){slot.textContent='—';return}
   const values=data.map(r=>r.c)
   const first=values[0],last=values.at(-1)
   const low=Math.min(...values),range=Math.max(...values)-low
   const y=v=>range?32-26*(v-low)/range:19
   const points=values.map((v,i)=>(3+data[i].fraction*98).toFixed(2)+','+y(v).toFixed(2))
   const svg=(name,attrs)=>{
     const el=document.createElementNS('http://www.w3.org/2000/svg',name)
     for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v)
     return el
   }
   const desc=data[0].date+' 至 '+data.at(-1).date+' · 当日分时 '+pct(last/first-1)
   const plot=svg('svg',{viewBox:'0 0 108 38',role:'img','aria-label':desc})
   plot.append(
     svg('line',{x1:2,x2:106,y1:y(first),y2:y(first),stroke:'currentColor','stroke-dasharray':'2 3',opacity:.35}),
     svg('polyline',{points:points.join(' '),fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'}),
     svg('circle',{cx:3+data.at(-1).fraction*98,cy:y(last),r:6,fill:'currentColor',opacity:.16}),
     svg('circle',{cx:3+data.at(-1).fraction*98,cy:y(last),r:2.6,fill:'currentColor'})
   )
   const tone=color(last-first)
   plot.style.color=tone
   slot.title=desc+' · 相对首笔分时价'
   slot.replaceChildren(plot)
 }
 function quoteButton(item,tick){
   const b=node('button','')
   const change=tick?tick.price/tick.prev-1:0
   const price=node('strong',tick?fmt(tick.price):'—'),delta=node('span',tick?pct(change):'—')
   price.style.color=delta.style.color=color(change)
   const identity=node('span',''),quote=node('span',''),slot=node('span','加载中…')
   identity.className='quoteName';quote.className='quoteValue';slot.className='sparkSlot'
   slot.style.color=delta.style.color
   identity.append(node('span',item.title),node('small',item.name))
   actionBadge(identity.lastChild,item)
   quote.append(price,delta)
   b.append(identity,slot,quote)
   observeDayTrend(slot,item.name,data=>drawSpark(slot,data))
   b.title=tick?etStamp(tick.time)+' 北京时间':'报价暂不可用'
   b.onclick=()=>{panel.close();const saved=stocks.find(s=>s.name===item.name&&s.remote);if(saved)choose(saved);else load(item.name)}
   return b
 }
 async function center(){
   const id=++centerId
   $('#marketRefresh').disabled=true
   $('#marketHint').textContent='正在获取行情快照…'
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
     const share=watch.length?Math.round(100*gain/watch.length):null
     $('#upShare').textContent=share!=null?share+'%':'—'
     $('#upShare').style.color=''

     renderCenter=()=>{
       $('#indexCards').replaceChildren(...indices.map(i=>quoteButton(i,byId.get(i.name))))
       renderWatch(items,byId,info)
     }
     renderCenter()

     $('#breadth').textContent=items.length?'涨 '+gain+'　平 '+(watch.length-gain-loss)+'　跌 '+loss+'　·　'+watch.length+'/'+items.length+' 只':'尚未添加个股'
     $('#marketHint').textContent=byId.size?[...new Set([...byId.values()].map(t=>t.provider||'腾讯'))].join('/')+'快照 · 最新 '+etStamp(Math.max(...Array.from(byId.values(),q=>q.time)))+' 北京时间 · 自选前 30 只个股':'行情暂不可用，请稍后刷新'
   }catch{if(id===centerId)$('#marketHint').textContent='更新失败，请稍后刷新'}
   finally{if(id===centerId)$('#marketRefresh').disabled=false}
 }
 // Preserve the original index/watch view if the optional overview script cannot load.
 $('#cnMarket').onclick=()=>{if(!replay){panel.showModal();center()}}
 window.addEventListener('wd-theme',()=>{if(panel.open)renderCenter()})
 $('#marketClose').onclick=()=>panel.close()
 $('#marketRefresh').onclick=center
 const peer=$('#peerPanel'),symbolBox=$('#peerSymbol'),chart=$('#peerChart')
 let peerId=0,lineId=0,peerData=null,memberRows=[]
 function action(label,run){
   const b=node('button',label);b.onclick=run;return b
 }
 function seeStock(r){
   for(const dialog of [peer,profileDialog,$('#pulsePanel'),$('#reviewDesk'),panel])if(dialog.open)dialog.close()
   const found=stocks.find(s=>s.name===r.name)
   if(found)choose(found);else openName(r.name)
 }
 function chartButton(r){
   return action(stocks.some(s=>s.name===r.name)?'看图':'加自选看图',()=>seeStock(r))
 }
 function drawStrength(){
   if(!peerData?.prices)return
   const {prices,industry,benchmark}=peerData
   const rows=market.strengthSeries(prices.data,industry.rows,benchmark.data,Number($('#peerRange').value))
   chart.replaceChildren()
   if(!rows.length){$('#peerHint').textContent='共同交易日不足';return}
   const last=rows.at(-1),delta=last.stock-last.board
   $('#peerLead').textContent='相对行业 '+(delta>0?'+':'')+fmt(delta)+' 个百分点'
   $('#peerLead').style.color=color(delta)
   $('#peerHint').textContent=([prices,industry,benchmark].some(r=>r.stale)?'旧缓存 · ':'')+rows[0].date+' 至 '+last.date+' · '+(rows.length-1)+' 个共同交易日区间 · 按首日不复权收盘价归零'
   const legend=node('div',''),plot=document.createElementNS('http://www.w3.org/2000/svg','svg')
   plot.setAttribute('viewBox','0 0 780 186')
   plot.setAttribute('aria-label','个股、行业与上证指数区间涨跌幅')
   const tracks=[['stock',symbolBox.selectedOptions[0].text,contrast('#46d6c2')],['board',industry.title,contrast('#ffbb57')],['index','上证指数',contrast('#819fff')]]
   const values=rows.flatMap(r=>tracks.map(([k])=>r[k]))
   const low=Math.min(-.1,...values),high=Math.max(.1,...values)
   const x=i=>62+678*i/(rows.length-1),y=v=>12+(high-v)*140/(high-low)
   function add(tag,attrs,text){
     const el=document.createElementNS(plot.namespaceURI,tag)
     for(const [key,v] of Object.entries(attrs))el.setAttribute(key,v)
     if(text)el.textContent=text
     plot.append(el);return el
   }
   for(let i=0;i<=4;i++){
     const v=high-(high-low)*i/4
     add('line',{x1:62,x2:740,y1:y(v),y2:y(v),stroke:'var(--edge-ui)'})
     add('text',{x:56,y:y(v)+4,'text-anchor':'end'},fmt(v)+'%')
     const j=Math.round((rows.length-1)*i/4)
     if(rows.length>=5||i===0||i===4)add('text',{x:x(j),y:176,'text-anchor':'middle'},rows[j].date.slice(5))
   }
   add('line',{x1:62,x2:740,y1:y(0),y2:y(0),stroke:'var(--subtle-ui)','stroke-dasharray':'4 4'})
   const cursor=add('line',{y1:10,y2:155,stroke:'var(--subtle-ui)'})
   const date=node('span','');legend.append(date)
   for(const [key,label,ink] of tracks){
     const text=node('b','');text.style.color=ink;legend.append(text)
     add('polyline',{points:rows.map((r,i)=>x(i)+','+y(r[key])).join(' '),stroke:ink,fill:'none','stroke-width':2})
   }
   function inspect(i){
     date.textContent=rows[i].date
     cursor.setAttribute('x1',x(i));cursor.setAttribute('x2',x(i))
     tracks.forEach(([key,label],j)=>legend.children[j+1].textContent=label+' '+pct(rows[i][key]/100))
   }
   plot.onpointermove=e=>{
     const a=plot.getBoundingClientRect()
     inspect(Math.max(0,Math.min(rows.length-1,Math.round(((e.clientX-a.left)/a.width*780-62)/678*(rows.length-1)))))
   }
   plot.onpointerleave=()=>inspect(rows.length-1)
   inspect(rows.length-1);chart.append(legend,plot)
 }
 async function compareLine(force=false){
   const token=++lineId,ctx=peerData,name=symbolBox.value
   if(!ctx)return
   ctx.prices=null;chart.replaceChildren();$('#peerLead').textContent=''
   $('#peerHint').textContent='正在对齐交易日…'
   try{
     const prices=await api('history?q='+name+(force?'&refresh=1':''))
     if(token!==lineId||ctx!==peerData)return
     const [industry,benchmark]=await ctx.base
     if(token!==lineId||ctx!==peerData)return
     if(!industry||!benchmark)throw Error('行业指数或上证指数暂不可用')
     Object.assign(ctx,{prices,industry,benchmark});drawStrength()
   }catch(e){if(token===lineId)$('#peerHint').textContent='对比失败 · '+e.message}
 }
 function renderMembers(){
   const key=$('#peerSearch').value.trim().toUpperCase(),order=$('#peerOrder').value
   const rows=memberRows.filter(r=>(r.title+r.name).toUpperCase().includes(key))
   rows.sort((a,b)=>order==='cash'?b.amount-a.amount:order==='up'?b.change-a.change:a.change-b.change)
   $('#peerList').replaceChildren(...rows.map(r=>{
     const row=node('div',''),change=node('b',pct(r.change/100))
     change.style.color=color(r.change)
     row.append(node('b',r.title+' · '+r.name),change,node('span','成交 '+money(r.amount)),action('对比',()=>{symbolBox.value=r.name;compareLine()}),chartButton(r))
     return row
   }))
   if(!rows.length)$('#peerList').textContent='没有匹配的成分股'
 }
 async function peers(name,title,board,industry,force=false){
   const id=++peerId,suffix=force?'&refresh=1':''
   lineId++;peerData=null;memberRows=[]
   $('#peerRefresh').onclick=()=>peers(symbolBox.value,symbolBox.selectedOptions[0].text.split(' · ')[0],board,industry,true)
   $('#peerGroup').textContent='行业成分股'
   $('#peerHint').textContent='正在匹配行业…'
   $('#peerSearch').value='';$('#peerLead').textContent='';$('#peerStatus').textContent=''
   $('#peerList').replaceChildren();chart.replaceChildren()
   symbolBox.replaceChildren(new Option(title+' · '+name,name))
   if(!peer.open)peer.showModal()
   try{
     if(!board){
       const r=(await api('reports?q='+name+suffix)).rows[0]
       if(id!==peerId)return
       board=r.board;industry=r.industry
     }
     if(!board)throw Error('未找到行业指数代码')
     $('#peerGroup').textContent=industry+' · '+board
     $('#peerStatus').textContent='正在获取成分股…'
     peerData={base:Promise.all(['industry?q='+board,'history?q=000001.SH'].map(path=>api(path+suffix).catch(()=>null)))}
     compareLine(force)
     const data=await api('members?q='+board+suffix)
     if(id!==peerId)return
     memberRows=data.rows
     for(const r of memberRows)if(r.name!==name)symbolBox.add(new Option(r.title+' · '+r.name,r.name))
     $('#peerStatus').textContent=(data.stale?'旧缓存 · ':'')+'东方财富延迟行情 · '+data.rows.length+' / '+data.total+' 只 · '+etStamp(data.fetched).slice(5)+' 获取'
     renderMembers()
   }catch(e){if(id===peerId)$(peerData?'#peerStatus':'#peerHint').textContent=(peerData?'成分股加载失败':'行业匹配失败')+' · '+e.message}
 }
 peer.onclose=()=>{peerId++;lineId++}
 $('#peerClose').onclick=()=>peer.close()
 $('#peerRange').onchange=drawStrength
 symbolBox.onchange=()=>compareLine()
 $('#peerOrder').onchange=$('#peerSearch').oninput=()=>{if(memberRows.length)renderMembers()}
 const pulse=$('#pulsePanel'),log=[],samples=new Map()
 let events=[],watchOnly=false,paused=false,threshold=1,feedHint='',refreshing=false,unread=0
 try{
   const v=JSON.parse(localStorage.getItem('cn.pulse.v1'))
   if(Number.isFinite(v?.threshold)&&v.threshold>=0.1&&v.threshold<=100)threshold=v.threshold
   $('#pulseCombo').checked=v?.combo===true
   if([2,3,5].includes(v?.ratio))$('#pulseRatio').value=String(v.ratio)
   paused=v?.paused===true
 }catch{}
 const cooldown=new Map()
 $('#smartWatch').onclick=()=>{panel.close();pulse.showModal();pulseTab(true);$('#pulseRank').open=true}
 $('#smartMatrix').onclick=()=>{panel.close();$('#alarmBtn').click();$('[data-alarm="matrix"]').click()}
 $('#pulseNotify').onchange=async()=>{
   const toggle=$('#desktopToggle')
   if($('#pulseNotify').checked&&toggle.getAttribute('aria-pressed')!=='true'){
     if(!toggle.disabled)await deskTools.enableDesktop()
     $('#pulseNotify').checked=toggle.getAttribute('aria-pressed')==='true'
     if(!$('#pulseNotify').checked){$('#pulsePermission').textContent=$('#desktopHint').textContent;return}
   }
   $('#pulsePermission').textContent=$('#pulseNotify').checked?'同股同类冷却 5 分钟':''
 }
 function radarSettings(){
   $('#moveLimit').value=String(threshold)
   $('#notifyKind').disabled=$('#pulseCombo').checked
   if($('#pulseCombo').checked)$('#notifyKind').value='快速'
   $('#pauseWatch').textContent=paused?'恢复盯盘':'暂停盯盘'
   samples.clear()
   try{localStorage.setItem('cn.pulse.v1',JSON.stringify({paused,threshold,combo:$('#pulseCombo').checked,ratio:+$('#pulseRatio').value}))}catch{}
 }
 radarSettings()
 function scan(list){
   if(paused||replay||document.hidden)return
   const tracked=new Map()
   if(stock.remote)tracked.set(stock.name,stock)
   for(const s of stocks){
     if(tracked.size===30)break
     if(s.remote)tracked.set(s.name,s)
   }
   const watchedNow=new Map()
   for(const [name,s] of tracked)if(!s.index)watchedNow.set(name,s.title)
   for(const key of samples.keys())if(!watchedNow.has(key))samples.delete(key)
   for(const t of list){
     if(!watchedNow.has(t.name)||Math.abs(Date.now()-t.time)>90000)continue
     if(!samples.has(t.name))samples.set(t.name,[])
     for(const event of market.watchMove(samples.get(t.name),t,threshold,+$('#pulseRatio').value)){
       if($('#pulseCombo').checked&&(!event.type.startsWith('快速')||!Number.isFinite(t.ratio)||t.ratio<+$('#pulseRatio').value))continue
       const k=t.name+event.type.split(' ')[0]
       if(event.type.startsWith($('#notifyKind').value)&&$('#pulseNotify').checked&&$('#desktopToggle').getAttribute('aria-pressed')==='true'&&t.time-(cooldown.get(k)||0)>=300000){
         cooldown.set(k,t.time)
         deskTools.notify('自选异动 · '+watchedNow.get(t.name),event.type+' · '+etStamp(t.time))
       }
       log.unshift({...event,title:watchedNow.get(t.name),name:t.name,time:etStamp(t.time).slice(5)})
       if(!pulse.open||!watchOnly)unread++
     }
   }
   if(log.length>100)log.length=100
   $('#pulseOpen').dataset.count=unread?String(unread):''
   if(pulse.open&&watchOnly&&!$('#pulseList').contains(document.activeElement))paintPulse()
 }
 function paintPulse(){
   const q=$('#pulseSearch').value.trim().toUpperCase(),type=$('#pulseType').value
   const rows=(watchOnly?log:events).filter(r=>(r.name+r.title+r.type+i18n.t(r.type)).toUpperCase().includes(q)&&
    (!type||(type==='smart'?r.smart:type==='volume'?/量比|突然放量/.test(r.type):type==='limit'?/停/.test(r.type):type==='large'?/大/.test(r.type)&&/买|卖/.test(r.type):r.positive===(type==='rise'))))
   const box=$('#pulseList'),scroll=box.scrollTop
   const fresh=[...samples.values()].filter(s=>Math.abs(Date.now()-s.at(-1).time)<=90000).length
   $('#pulseHint').textContent=watchOnly?(paused?'已暂停':'近 90 秒采样 '+fresh+' 只')+' · 页面可见时使用行情快照，优先当前股及自选前 30 个品种。仅记录本次会话最近 100 条，轮询可能漏报。':feedHint
   box.replaceChildren(...rows.map(r=>{
     const row=node('div',''),tag=node('b',r.type)
     if(!r.smart)tag.style.color=color(r.positive?1:-1)
     const links=node('div','');links.className='pulseLinks'
     links.append(radarStar(r.name),action('看图',()=>seeStock(r)))
     row.append(node('span',r.time),node('b',r.title+' · '+r.name),tag,action('对比',()=>peers(r.name,r.title)),links)
     return row
   }))
   if(!rows.length)box.append(node('p',refreshing&&!watchOnly?'正在获取最新市场异动数据…':watchOnly?'暂无匹配记录。首笔快照只建立基准。':'暂无匹配的市场异动'))
   box.scrollTop=scroll
 }
 async function refreshPulse(force=false){
   if(watchOnly){if(force)queueSnapshot();paintPulse();return}
   if(refreshing)return
   refreshing=true
   if(!events.length)feedHint='东方财富 · 实时同步中'
   paintPulse()
   try{
     const data=await api('events?q=latest'+(force?'&refresh=1':''))
     if(!Array.isArray(data?.rows))throw Error('缺少异动数据')
     events=data.rows
     feedHint=(data.stale?'旧缓存 · ':'')+'东方财富最近 '+events.length+' 条 · '+etStamp(data.fetched)+' 北京时间获取 · 交易时段约 15 秒更新，事件时间由来源提供'
   }catch{feedHint='市场异动获取失败，点击刷新重试'+(events.length?' · 保留旧记录':'')}
   finally{refreshing=false;if(pulse.open&&!watchOnly)paintPulse()}
 }
 function pulseTab(local){
   watchOnly=local
   if(local){unread=0;$('#pulseOpen').dataset.count=''}
   $('#pulseWatch').setAttribute('aria-pressed',String(local))
   $('#pulseMarket').setAttribute('aria-pressed',String(!local))
   $('#watchPrefs').hidden=$('#pulseRank').hidden=!local
   if(local){
     const box=$('#pulseScores')
     try{
       const ranked=stocks.filter(s=>s.remote&&!s.index).map(s=>({s,...globalThis.watchStrength(s.data)})).sort((a,b)=>(b.score??-1)-(a.score??-1))
       box.replaceChildren(...ranked.map(({s,score,why})=>{
         const b=action('',()=>{pulse.close();choose(s)})
         const top=node('div','')
         top.className='scoreHead'
         const nameEl=node('strong',s.title||s.name)
         const badge=node('span',(score??'—')+' 分')
         badge.className='scoreVal'+(score>=75?' high':score>=50?' mid':'')
         top.append(nameEl,badge)
         const chips=node('div','')
         chips.className='scoreChips'
         const date=s.data.at(-1)?.date
         if(date){const d=node('span',date);d.className='scoreDate';chips.append(d)}
         for(const part of String(why||'').split(/\u3000+/).filter(Boolean)){
           const t=part.trim()
           const chip=node('span',t)
           chip.className=t.startsWith('✓')?'chipMet':'chipUnmet'
           chips.append(chip)
         }
         b.append(top,chips);return b
       }))
       if(!ranked.length)box.textContent='暂无已加载的自选股'
     }catch(e){box.textContent=e.message}
   }
   $('#pulseType option[value=smart]').hidden=!local
   $('#pulseType option[value=volume]').hidden=!local
   $('#pulseSearch').value='';$('#pulseType').value=''
   $('#pulseList').scrollTop=0
   refreshPulse()
 }
 $('#pulseRank').ontoggle=()=>{
   const sum=$('#pulseRank summary')
   if(sum)sum.textContent=$('#pulseRank').open?'自选评分 · 点击收起':'自选评分 · 点击展开'
 }
 $('#pulseOpen').hidden=false
 $('#pulseOpen').onclick=()=>{if(!replay){pulse.showModal();pulseTab(unread>0)}}
 $('#pulseMarket').onclick=()=>pulseTab(false)
 $('#pulseWatch').onclick=()=>pulseTab(true)
 $('#pulseUpdate').onclick=()=>refreshPulse(true)
 $('#pulseClose').onclick=()=>pulse.close()
 $('#pulseCombo').onchange=()=>{$('#notifyKind').value='';radarSettings()}
 $('#pulseRatio').onchange=radarSettings
 $('#moveLimit').onchange=()=>{if($('#moveLimit').validity.valid)threshold=$('#moveLimit').valueAsNumber;radarSettings();paintPulse()}
 $('#pauseWatch').onclick=()=>{paused=!paused;radarSettings();paintPulse()}
 $('#pulseSearch').oninput=$('#pulseType').onchange=paintPulse
 setInterval(()=>{if(pulse.open&&!watchOnly&&!document.hidden&&cnTradingWindow())refreshPulse()},15000)
 $('#pulseSmart').onclick=()=>{
   $('#pulsePanel').close()
   $('#alarmBtn').click()
   $('#kind').value='smart'
   $('#kind').onchange()
 }
 function smartEvent(r,text){
   const title=stocks.find(x=>x.name===r.name)?.title||r.name
   log.unshift({name:r.name,title,type:'智能盯盘 · '+r.title+' · '+text,time:etStamp(Date.now()).slice(5),smart:true})
   if(log.length>100)log.length=100
   if(watchOnly&&pulse.open)paintPulse()
   else $('#pulseOpen').dataset.count=String(++unread)
 }
 globalThis.cnView={smartEvent,scan,peers,profile,book,sync,get active(){return active},poll(){if(active&&!$('#trendRefresh').disabled)update();if(panel.open&&!$('#marketHome').hidden&&!$('#marketRefresh').disabled)center()}}
})()
