// Exchange adapter for the shared chart, studies, drawing and watchlist workspace.
;(()=>{
'use strict'
if(!window.deskPrivacy?.accepted||!cryptoMarket)return
const $=id=>document.getElementById('spot-'+id),t=s=>i18n.t(s)
const key='watchdesk.crypto.v1'
const fmt=x=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumSignificantDigits:9}):'—'
const compact=x=>Number.isFinite(x)?x.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:2}):'—'
const pct=x=>Number.isFinite(x)?(x>0?'+':'')+x.toFixed(2)+'%':'—'
const clock=time=>new Date(time).toISOString().slice(11,19)+' UTC'
const pair=r=>r.base+'/'+r.quote
const color=x=>x>0?up:x<0?down:'inherit'
const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el}
let prefs={}
try{
 window.localStorage.setItem('watchdesk.lastMarket','crypto')
 const parsed=JSON.parse(window.localStorage.getItem(key))
 if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))prefs=parsed
}catch{}
let venue,state,rows=[],byId=new Map(),tab='amount',page=0
let boardJob,socket,retry,watchdog,received=0,lastTick=0,history=[],moves=new Map()
const current=()=>byId.get(state.id)
function save(){
 try{
   const latest=JSON.parse(window.localStorage.getItem(key)||'{}')
   window.localStorage.setItem(key,JSON.stringify({...latest,[venue]:state,venue:prefs.venue}))
 }
 catch{$('status').textContent=t('本机保存失败')}
}

const el=id=>document.getElementById(id)
const mobile=matchMedia('(max-width:720px)')
venue=$('venue').value=spotVenue
state=prefs[venue]={period:7,...prefs[venue],quote:'USD'}
prefs.venue=venue
state.watch=Array.isArray(state.watch)?[...new Set(state.watch.filter(n=>symbol.test(n)))]:[]
state.rules=Array.isArray(state.rules)?state.rules.filter(r=>r&&typeof r.id==='string'&&Number.isFinite(r.value)):[]
// The per-venue watch key also participates in workspace backup and restore.
try{
 const restored=JSON.parse(localStorage.getItem('watchdesk.v2'))
 if(Array.isArray(restored))state.watch=[...new Set(restored.filter(n=>symbol.test(n)))]
 else localStorage.setItem('watchdesk.v2',JSON.stringify(state.watch))
}catch{}
savedNames=state.watch.slice()
const exchange=$('venue').selectedOptions[0].textContent
const periods=['spotLine',1,5,15,60,240,720,'D','W',30,'M']
let desired=periods[state.period]??'D',sequence=0,ready=false,selecting=false
const pending=new Map(),cache=new Map(),queue=[]
let running=0
function pump(){
 while(queue.length&&running<(savingPower()?2:4)){
   const task=queue.shift(),{id,key,scale,job}=task
   running++
   request('bars?q='+encodeURIComponent(id)+'&minutes='+scale,job).then(data=>{
     if(job.signal.aborted||data.sourceId!==byId.get(id)?.sourceId||data.id!==id||data.venue!==venue||data.minutes!==scale||!data.bars?.length)throw Error()
     cache.delete(key);cache.set(key,data)
     if(cache.size>80)cache.delete(cache.keys().next().value)
     task.resolve(data)
   }).catch(task.reject).finally(()=>{
     if(pending.get(key)===task)pending.delete(key)
     running--;pump()
   })
 }
}
function peek(id,scale){
 const hit=cache.get(id+':'+scale+':'+byId.get(id)?.sourceId)
 return hit&&{data:hit.bars,fetched:hit.received,stale:Date.now()-hit.received>180000}
}
async function candles(id,scale,priority=false){
 const key=id+':'+scale+':'+byId.get(id)?.sourceId
 if(!byId.has(id)||document.hidden||!navigator.onLine)throw Error()
 const hit=cache.get(key)
 if(hit&&Date.now()-hit.received<20000)return hit
 let task=pending.get(key)
 if(!task){
   task={id,key,scale,job:new AbortController()}
   task.promise=new Promise((resolve,reject)=>Object.assign(task,{resolve,reject}))
   pending.set(key,task)
   queue.push(task)
 }
 if(priority){
   const i=queue.indexOf(task)
   if(i>0){queue.splice(i,1);queue.unshift(task)}
 }
 pump()
 return task.promise
}
function itemFor(id,data){
 const r=byId.get(id)
 const item=stocks.find(s=>s.name===id)||(stock.spot&&stock.name===id?stock:{})
 return Object.assign(item,{name:id,title:pair(r),base:r.base,quote:r.quote,venue:exchange,remote:true,spot:true,data:data.bars,fetched:data.received,status:exchange})
}
function quote(){
 const r=byId.get(stock.name)
 if(!r||!stock.spotBars||replay)return
 const price=el('tickPrice'),change=el('tickMove')
 price.textContent=fmt(r.price);change.textContent=pct(r.change)
 change.style.color=price.style.color=color(r.change)
 el('tickTime').textContent=clock(Math.max(lastTick,received))
 el('source').textContent=exchange+' · '+t('美元折算')+' · UTC'
 el('feedState').textContent=t(lastTick?'推送已连接':'快照')
 el('feedState').className=lastTick?'connected':'waiting'
 el('feedSummary').title=t('交易所与实时行情')
 el('feedState').hidden=false
 $('metrics').textContent=[pair(r),(r.fxSource||'Kraken')+' · '+r.sourceQuote+'/USD × '+fmt(r.rate),stock.historyQuote?t('K 线')+' '+stock.historyQuote+' → USD':'','24h '+t('成交额')+' ≈ '+compact(r.amount)+' '+r.quote,r.high?'H '+fmt(r.high)+'  L '+fmt(r.low):''].filter(Boolean).join(' · ')
 $('target').textContent=pair(r);$('add').disabled=false
 $('star').hidden=!stock.spotBars.length
 $('star').textContent=savedNames.includes(stock.name)?'★':'☆'
 $('star').setAttribute('aria-pressed',String(savedNames.includes(stock.name)))
 $('star').title=t(savedNames.includes(stock.name)?'移出自选':'加入自选')
 $('star').setAttribute('aria-label',$('star').title)
}
const detail=el('stockProfile')
el('profileOpen').title=t('虚拟货币详情')
el('profileClose').setAttribute('aria-label',t('关闭详情'))
el('profileClose').onclick=()=>detail.close()
detail.querySelector('.dlgNote small').textContent=t('现货按 UTC 统计。价格按 Kraken 或 Bitstamp 汇率折算为美元，历史柱使用同期汇率，最新日线可能未收盘。')
function renderDetail(){
 const r=current()
 if(!r||r.id!==stock.name||replay){detail.close();return}
 const bar=stock.data.at(-1)
 el('profileTitle').textContent=pair(r)
 el('profileMeta').textContent=exchange+' · '+r.sourceId+' · '+clock(Math.max(lastTick,received))
 const px=node('strong',fmt(r.price)+' USD  '+pct(r.change))
 px.style.color=color(r.change)
 el('profileQuote').replaceChildren(px,node('small',venue==='kraken'?'UTC 00:00':'24h'))
 const values=[['日开',fmt(bar.o)],['日高',fmt(bar.h)],['日低',fmt(bar.l)],['日成交量',compact(bar.v)+' '+r.base],['美元汇率',fmt(r.rate)+' USD/'+r.sourceQuote],['报价来源',exchange],['成交额',r.amount>0?compact(r.amount)+' USD':'—'],['近 30 根日线最高',fmt(Math.max(...stock.data.slice(-30).map(x=>x.h)))],['近 30 根日线最低',fmt(Math.min(...stock.data.slice(-30).map(x=>x.l)))]]
 const cap=globalThis.spotCap?.(r)
 values.push(['流通市值（USD）',cap?compact(cap.value):'—'],['估算流通量',cap?.price>0?compact(cap.value/cap.price)+' '+r.base:'—'])
 el('profileFacts').replaceChildren(...values.map(([label,value])=>{
   const cell=node('div','')
   cell.append(node('small',t(label)),node('b',value))
   return cell
 }))
 renderDiagnosis(el('cnDiagnosis'),stock)
}
el('profileOpen').onclick=()=>{
 if(!current()||replay)return
 detail.showModal();renderDetail()
}
el('profileRefresh').onclick=()=>poll()
function hero(){
 $('star').hidden=!stock.spotBars?.length||!!replay||!byId.has(stock.name)
 if(!stock.spotBars)return
 globalThis.paperDesk?.selectSpot()
 globalThis.refreshMarketFacts?.()
 el('profileOpen').hidden=el('qualityBtn').hidden=el('quickPeer').hidden=!!replay||!current()
 if(detail.open)renderDetail()
 el('name').textContent=stock.title
 const badge=node('small',exchange)
 el('name').append(badge)
 el('note').textContent=t('现货行情按 UTC 全天展示，行情可能延迟。登录后同步自选，画线仅保存在本机。')
 el('ticker').hidden=el('minutes').hidden=false
 el('extended').hidden=basis.hidden=true
 el('reload').disabled=false
 el('remove').disabled=!savedNames.includes(stock.name)
 el('company').textContent=exchange+' · UTC'
 for(const b of document.querySelectorAll('[data-mode]')){
   const on=b.dataset.mode===String(mode)
   b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))
 }
 quote()
}
function updateTick(r,time){
 ticks.set(r.id,{name:r.id,unit:r.quote,venue,expires:r.expires,price:r.price,prev:r.change!=null&&r.change>-100?r.price/(1+r.change/100):null,change:r.change,time})
 scheduleTickCell(r.id)
 if(watchRank().has(r.id))deskTools.ticked(ticks.get(r.id))
}
let orderNames,orderSize,rankMap
function watchRank(){
 if(savedNames!==orderNames||savedNames.length!==orderSize){
   orderNames=savedNames;orderSize=savedNames.length
   rankMap=new Map(savedNames.map((name,i)=>[name,i]))
 }
 return rankMap
}
function keep(item){
 if(!watchRank().has(item.name)||stocks.includes(item))return
 updateTick(byId.get(item.name),received)
 const rank=watchRank()
 const at=stocks.findIndex(s=>rank.get(s.name)>rank.get(item.name))
 if(at<0)stocks.push(item)
 else stocks.splice(at,0,item)
}
async function show(id,period,background=false){
 if(replay||!byId.has(id))return
 if(background&&(selecting||drag||touchPts.size||heldCursor))return
 const ticket=++sequence
 selecting=!background
 if(!background)el('loadingBars').textContent=t('加载行情中')
 try{
   const scale=period==='W'?10080:period==='spotLine'?5:typeof period==='number'?period:1440
   const [daily,series]=await Promise.all([candles(id,1440,true),candles(id,scale,true)])
   if(ticket!==sequence||replay||document.hidden)return
   const item=itemFor(id,daily)
   updateTick(byId.get(id),byId.get(id).eventTime||received)
   const anchor=background&&stock===item&&end<item.spotBars?.length?item.spotBars[end-1]?.date:null
   if(state.id!==id){disconnect();$('threshold').value=''}
   state.id=id;state.period=periods.indexOf(period);desired=period
   item.historyQuote=series.quote
   item.spotBars=period==='M'?market.aggregate(daily.bars,'M'):period==='spotLine'?series.bars.filter(b=>b.t>series.bars.at(-1).t-86400000):series.bars
   keep(item)
   mode=period
   el('loadingBars').textContent=''
   if(background&&stock===item){
     refresh(true,true)
     if(anchor){const i=item.spotBars.findIndex(b=>b.date>=anchor);if(i>=0)end=i+1}
   }else{
     commitStock(item)
     if(!ready){ready=true;deskTools.restore()}
     save();renderRules();render()
   }
   connect()
 }catch(error){
   if(ticket!==sequence)return
   el('loadingBars').textContent=t('图表更新失败')
   if(stock===demoStock){el('bootText').textContent=t('图表更新失败');el('bootRetry').hidden=false}
   if(error.message)console.warn(error.message)
 }finally{if(ticket===sequence)selecting=false}
}
function select(id){
 if(!byId.has(id))return notice(t('交易对已下架或暂无行情'))
 return show(id,desired)
}
function period(p){
 const next=periods.find(v=>String(v)===String(p))
 if(next!=null&&current())return show(state.id,next)
}
let filling=false,fillAgain=false,flushTimer
function flushLoaded(){
 clearTimeout(flushTimer);flushTimer=null
 if(!document.hidden)renderList()
}
async function fill(){
 if(filling){fillAgain=true;return}
 filling=true
 try{
   const loaded=new Set(stocks.map(s=>s.name))
   const missing=savedNames.filter(id=>byId.has(id)&&!loaded.has(id))
   let cursor=0
   async function worker(){
     while(cursor<missing.length&&!document.hidden&&navigator.onLine){
       const id=missing[cursor++]
       if(!savedNames.includes(id))continue
       try{
         const data=await candles(id,1440)
         if(!document.hidden&&savedNames.includes(id)&&byId.has(id)){
           keep(itemFor(id,data))
           flushTimer??=setTimeout(flushLoaded,savingPower()?450:180)
         }
       }catch{}
     }
   }
   await Promise.all(savingPower()?[worker()]:[worker(),worker()])
 }finally{
   filling=false
   if(flushTimer)flushLoaded()
   if(fillAgain){fillAgain=false;fill()}
 }
}
function remember(names){
 state.watch=names.slice();save();hero();render()
}
function watch(names){
 savedNames=[...new Set(names.filter(n=>symbol.test(n)))]
 for(let i=stocks.length-1;i>=0;i--)if(!savedNames.includes(stocks[i].name))stocks.splice(i,1)
 if(stock.spotBars)keep(stock)
 rememberWatch();fill();renderList();connect()
}
function rememberWatch(){
 remember(savedNames)
 try{localStorage.setItem('watchdesk.v2',JSON.stringify(savedNames))}catch{}
}
async function trend(id){
 if(!byId.has(id))return []
 const {bars}=await candles(id,5)
 const start=Math.floor(Date.now()/86400000)*86400000
 return bars.filter(b=>b.t>=start).map(b=>({...b,fraction:(b.t-start)/86400000}))
}
function openPanel(){
 if(!$('panel').open)$('panel').showModal()
 if(mobile.matches)$('panel').focus()
 render()
}
function render(){
 if(!$('panel').open)return
 const query=$('search').value.trim().toUpperCase().replace(/[-/ ]/g,'').replace(/(?<=.)USD[TC]$/,'USD')
 const group=rows.filter(r=>r.quote===state.quote),watchSet=new Set(state.watch)
 const list=rows.filter(r=>query?(r.base+r.quote).toUpperCase().includes(query)||r.id.includes(query):
   tab==='watch'?watchSet.has(r.id):r.quote===state.quote&&(tab==='amount'||(tab==='radar'?Math.abs(moves.get(r.id))>=1:tab==='up'?r.change>0:r.change<0)))
 const rank=r=>query||tab==='watch'?(r.base===query?1:0):tab==='radar'?Math.abs(moves.get(r.id)):tab==='amount'?r.amount:tab==='up'?r.change:-r.change
 list.sort((a,b)=>rank(b)-rank(a))
 const radar=tab==='radar'&&!query
 $('count').textContent=list.length
 const totals=[group.filter(r=>r.change>0).length,group.filter(r=>r.change<0).length,state.watch.length]
 Array.from($('summary').children).forEach((b,i)=>{
   b.querySelector('b').textContent=totals[i]
   if(i<2)b.querySelector('b').style.color=color(i?-1:1)
   b.setAttribute('aria-pressed',String(!query&&tab===b.value))
 })
 $('breadth').textContent=radar?t('近一分钟涨跌幅 ≥ 1%'):query||tab==='watch'?String(list.length):
   state.quote+' · 24h ≈ '+compact(group.reduce((s,r)=>s+r.amount,0))
 $('sortLabel').textContent=radar?'≈ 60s':venue==='kraken'?'UTC 0h':'24h %'
 for(const b of $('tabs').children)b.setAttribute('aria-pressed',String(!query&&tab===b.value))
 const pages=Math.max(1,Math.ceil(list.length/40))
 page=Math.min(page,pages-1)
 $('prev').disabled=!page;$('next').disabled=page===pages-1
 $('pages').textContent=(page+1)+' / '+pages
 const fragment=document.createDocumentFragment()
 for(const r of list.slice(page*40,page*40+40)){
   const tr=node('tr',''),td=node('td',''),button=node('button',pair(r)),saved=state.watch.includes(r.id)
   const fav=node('button',saved?'★':'☆')
   fav.className='spotFav'
   fav.setAttribute('aria-label',t('自选')+' '+r.base)
   fav.setAttribute('aria-pressed',String(saved))
   fav.onclick=e=>{e.stopPropagation();watch(saved?savedNames.filter(n=>n!==r.id):[...savedNames,r.id])}
   td.append(fav)
   td.append(button,document.createElement('br'),node('small','≈ '+compact(r.amount)+' '+r.quote))
   const delta=radar?moves.get(r.id):r.change,cell=node('td',pct(delta))
   cell.style.color=color(delta)
   tr.append(td,node('td',fmt(r.price)),cell)
   if(state.id===r.id)tr.className='chosen'
   tr.onclick=()=>{
     select(r.id)
     $('panel').close();goChart()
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
$('prev').onclick=()=>{page--;render();$('panel').querySelector('.spotScroll').scrollTop=0}
$('next').onclick=()=>{page++;render();$('panel').querySelector('.spotScroll').scrollTop=0}
for(const button of [...$('tabs').children,...$('summary').children])button.onclick=()=>{tab=button.value;$('search').value='';resetPage()}
const baseline=new Map()
function check(r){
 for(const rule of state.rules){
   if(rule.id!==r.id)continue
   const last=baseline.get(rule)
   baseline.set(rule,r.price)
   if(rule.side==='up'?last<rule.value&&r.price>=rule.value:last>rule.value&&r.price<=rule.value){
     $('events').prepend(node('div',clock(Date.now())+' · '+pair(r)+' '+t(rule.side==='up'?'上穿':'下穿')+' '+fmt(rule.value)))
     notice($('events').firstChild.textContent)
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
let boardTimer
function nextBoard(){
 clearTimeout(boardTimer)
 if(!document.hidden&&navigator.onLine)boardTimer=setTimeout(poll,savingPower()?40000:20000)
}
async function poll(){
 if(document.hidden||!navigator.onLine||boardJob)return
 const job=boardJob=new AbortController()
 try{
   const data=await request('board?spot=1',job)
   if(job.signal.aborted)return
   const first=!current(),old=current()
   rows=data.rows.filter(r=>r.quote==='USD'&&r.rate>0)
   if(!rows.length)throw Error()
   byId=new Map(rows.map(r=>[r.id,r]))
   for(const name of ticks.keys())if(!byId.has(name))ticks.delete(name)
   if(first){
     const aliases=new Map()
     for(const r of rows){
       aliases.set(r.sourceId,r.id)
       for(const q of ['USDT','USDC'])aliases.set((venue==='kraken'&&r.base==='BTC'?'XBT':r.base)+(venue==='coinbase'?'-':'')+q,r.id)
     }
     const canonical=n=>aliases.get(n)||n
     state.id=canonical(state.id)
     const names=[...new Set(savedNames.map(canonical))]
     if(JSON.stringify(names)!==JSON.stringify(savedNames)){
       state.legacyWatch??=savedNames.slice()
       deskTools.migrateSpotGroups(canonical)
       savedNames=names;rememberWatch()
     }
   }
   if(old?.sourceId!==current()?.sourceId)disconnect()

   for(const r of rows){
     const tick=ticks.get(r.id)
     if(tick?.time>data.received&&tick.expires>Date.now())Object.assign(r,{price:tick.price,change:tick.change,eventTime:tick.time})
   }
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
   for(const id of new Set([...savedNames,...paperDesk.tracked(),state.id]))if(byId.has(id))updateTick(byId.get(id),byId.get(id).eventTime||received)
   paperDesk.check();fill();renderRules()
   if(ready&&!current()){
     detail.close();el('profileOpen').hidden=true
     disconnect();notice(t('交易对已下架或暂无行情'));$('add').disabled=true
   }else if(first||!current())select(current()?.id||rows.find(r=>r.base==='BTC'&&r.quote===state.quote)?.id||rows[0].id)
   else{quote();if(ready&&stock.name===state.id)show(state.id,desired,true);else if(!ready)select(state.id);connect()}
   render()
 }catch{
   if(!job.signal.aborted){
     $('status').textContent=t('行情不可用，请切换交易所')+(received?' · '+clock(received):'')
     if(detail.open)el('profileMeta').textContent=t('行情不可用，请切换交易所')+' · '+clock(received)
     el('feedState').className='waiting'
     el('feedState').textContent=t('行情不可用')
     el('source').textContent=t('请切换交易所')
     if(!ready){el('bootText').textContent=t('行情不可用，请切换交易所');el('bootRetry').hidden=false}
   }
 }finally{if(boardJob===job){boardJob=null;nextBoard()}}
}
let quoteFrame,quoteDelay
function scheduleQuote(ws,count){
 if(quoteFrame||quoteDelay)return
 const draw=()=>{
   quoteDelay=null
   quoteFrame=requestAnimationFrame(()=>{
     quoteFrame=null
     if(document.hidden||socket!==ws||!lastTick)return
     quote();$('tick').textContent='● '+clock(lastTick)+' · '+count
   })
 }
 if(savingPower())quoteDelay=setTimeout(draw,200)
 else draw()
}
function disconnect(){
 clearTimeout(quoteDelay);cancelAnimationFrame(quoteFrame);quoteDelay=quoteFrame=null
 clearTimeout(watchdog);clearTimeout(retry);retry=null
 socket?.close();socket=null;lastTick=0;$('tick').textContent=''
 el('feedState').textContent=t('快照');if(detail.open)el('profileMeta').textContent=t('行情不可用，请切换交易所')+' · '+clock(received)
     el('feedState').className='waiting'
}
function connect(){
 const r=current()
 if(!r||!$('live').checked||retry||document.hidden||!navigator.onLine)return
 const selected=[r],limit=savingPower()?4:16
 for(const id of savedNames){
   if(id!==r.id&&byId.has(id))selected.push(byId.get(id))
   if(selected.length===limit)break
 }
 const ids=selected.map(x=>x.sourceId)
 const key=ids.join(',')
 if(socket?.watchKey===key)return
 if(socket)disconnect()
 const lookup=new Map(selected.map(row=>[venue==='kraken'?row.base+'/'+row.sourceQuote:row.sourceId,row.id]))
 const streams=ids.map(id=>encodeURIComponent(id.toLowerCase())+'@ticker').join('/')
 const ws=socket=new WebSocket(venue==='binance'?'wss://data-stream.binance.vision/stream?streams='+streams:
   venue==='coinbase'?'wss://ws-feed.exchange.coinbase.com':'wss://ws.kraken.com/v2')
 ws.watchKey=key
 let activity=Date.now(),primary=activity
 const fail=()=>{
   if(socket!==ws)return
   disconnect();$('tick').textContent=t('暂用快照')
   retry=setTimeout(()=>{retry=null;connect()},15000)
 }
 ws.onclose=fail
 ws.onopen=()=>{
   if(ws!==socket)return
   if(venue==='coinbase')ws.send(JSON.stringify({type:'subscribe',product_ids:ids,channels:['ticker']}))
   if(venue==='kraken')ws.send(JSON.stringify({method:'subscribe',params:{channel:'ticker',symbol:[...lookup.keys()]}}))
 }
 ws.onmessage=e=>{
   if(ws!==socket||current()?.id!==r.id||document.hidden)return
   let msg
   try{msg=JSON.parse(e.data)}catch{return}
   if(!msg||typeof msg!=='object')return
   if(msg.success===false||msg.type==='error')return fail()
   if(venue==='kraken'&&(msg.channel!=='ticker'||!Array.isArray(msg.data)))return
   let accepted=false
   for(const tick of venue==='kraken'?msg.data:[msg.data||msg]){
     if(!tick)continue
     const source=venue==='binance'?tick.s:venue==='coinbase'?tick.product_id:tick.symbol
     const row=byId.get(lookup.get(source))
     if(!row||!ids.includes(row.sourceId))continue
     const price=Number(venue==='binance'?tick.c:venue==='coinbase'?tick.price:tick.last)*row.rate
     const now=Date.now(),time=venue==='binance'?Number(tick.E):tick.time?Date.parse(tick.time):now
     if(!Number.isFinite(time)||time<now-90000||time>now+5000||time<(row.eventTime||0))continue
     if(now>=Math.min(received+60000,row.expires))return fail()
     if(!(price>0&&Number.isFinite(price))||Math.abs(price/row.price-1)>.2)continue
     if(Number.isFinite(row.change))row.change=((1+row.change/100)*price/row.price-1)*100
     row.price=price;row.eventTime=time;activity=now;accepted=true
     updateTick(row,Math.min(now,time));check(row)
     globalThis.deskWidgets?.updateMatrixTick?.(row.id)
     if(row.id===r.id){primary=now;lastTick=Math.min(now,time);scheduleQuote(ws,ids.length)}
   }
   if(accepted)paperDesk.check()
 }
 watchdog=setTimeout(function stale(){
   if(ws!==socket)return
   if(Date.now()-activity>30000)return fail()
   if(lastTick&&Date.now()-primary>30000){lastTick=0;quote();$('tick').textContent=t('暂用快照')}
   watchdog=setTimeout(stale,15000)
 },31000)
}
$('live').onchange=()=>{$('live').checked?connect():disconnect()}
function stop(){
 clearTimeout(boardTimer)
 clearTimeout(flushTimer);flushTimer=null
 for(const task of pending.values())task.job.abort()
 for(const task of queue)task.reject(Error())
 queue.length=0;pending.clear()
 sequence++;selecting=false;boardJob?.abort();boardJob=null;disconnect();baseline.clear();history=[];moves.clear()
}

function goChart(){
 if(mobile.matches)document.querySelector('[data-mobtab="chart"]').click()
}
function toggle(){
 if(!stock.spotBars)return
 watch(savedNames.includes(stock.name)?savedNames.filter(n=>n!==stock.name):[stock.name,...savedNames])
}
const star=node('button','☆')
star.hidden=true;star.id='spot-star';star.setAttribute('aria-label',t('自选'));star.onclick=toggle
el('name').before(star)
el('remove').onclick=toggle
el('cnMarket').onclick=openPanel
el('feedSummary').onclick=openPanel
el('bootRetry').onclick=poll
$('refresh').onclick=poll
$('panel').querySelector('[data-close]').onclick=()=>$('panel').close()
$('venue').onchange=()=>{
 prefs.venue=$('venue').value;save()
 location.replace('/?market=crypto')
}
for(const [p,label] of [['spotLine',t('分时')],['240','4h'],['720','12h']]){
 const b=node('button',label)
 b.dataset.mode=p;b.onclick=()=>period(p)
 if(p==='spotLine')el('minutes').prepend(b)
 else el('minutes').append(b)
}
function search(e,suggest=false){
 if(composing||e?.isComposing)return hide()
 const q=query.value.trim().toUpperCase().replace(/[-/ ]/g,'').replace(/(?<=.)USD[TC]$/,'USD')
 hits.replaceChildren()
 if(!q&&!suggest){hide();return}
 const result=suggest?savedNames.map(n=>byId.get(n)).filter(Boolean):rows.filter(r=>(r.base+r.quote).toUpperCase().includes(q)||r.id.toUpperCase().includes(q))
 if(suggest&&!result.length)return hide()
 if(!suggest)result.sort((a,b)=>Number(b.quote===state.quote)-Number(a.quote===state.quote)||b.amount-a.amount)
 for(const r of result.slice(0,12)){
   const button=node('button',pair(r)+' · '+fmt(r.price))
   button.id='spot-hit-'+hits.childElementCount
   button.setAttribute('role','option');button.tabIndex=-1
   button.onmousedown=e=>e.preventDefault()
   button.onclick=()=>{hide();query.value='';query.blur();select(r.id);goChart()}
   hits.append(button)
 }
 if(!result.length)hits.textContent=t('暂无匹配行情')
 hits.hidden=false
 query.setAttribute('aria-expanded','true')
 query.removeAttribute('aria-activedescendant')
 if(result.length)highlightHit(0)
}
query.placeholder=t('搜索全部交易对');query.setAttribute('aria-label',query.placeholder)
query.oninput=search
query.onkeydown=e=>{
 if(composing||e.isComposing||e.keyCode===229)return
 if(!hits.hidden&&['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();e.stopPropagation()
   highlightHit([...hits.children].findIndex(b=>b.getAttribute('aria-selected')==='true')+(e.key==='ArrowDown'?1:-1))
 }
 if(e.key==='Enter'){e.preventDefault();hits.querySelector('[aria-selected=true]')?.click()}
 if(e.key==='Escape')hide()
}
document.title=t('观澜 · 加密货币')
document.querySelector('#watchModule .wdInlineTitle').textContent=t('虚拟货币')+' · '+t('自选')
window.spotDesk={radarRows:()=>rows,peek,candles,suggest:()=>search(null,true),asset:id=>byId.get(id),renderDetail,health:()=>({exchange,received,lastTick,connected:socket?.readyState===1}),hero,select,period,watch,remember,refresh:poll,trend,
 async api(route){
   const url=new URL(route,location.origin),id=url.searchParams.get('q')
   if(url.pathname==='/history'&&byId.has(id))return itemFor(id,await candles(id,1440))
   throw Error(t('仅支持股票市场'))
 },
 async load(id,background){
   if(!byId.has(id))return
   if(background&&!savedNames.includes(id))watch([...savedNames,id])
   if(!background)await select(id)
 }
}
document.addEventListener('visibilitychange',()=>document.hidden?stop():poll())
window.addEventListener('pagehide',stop)
window.addEventListener('pageshow',poll)
window.addEventListener('offline',stop)
window.addEventListener('online',poll)
mobile.addEventListener('change',connect)
el('mobilePower').addEventListener('change',()=>{connect();nextBoard()})
window.addEventListener('DOMContentLoaded',poll)

})()
