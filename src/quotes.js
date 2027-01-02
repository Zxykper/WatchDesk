const query=$('#query'), hits=$('#hits'), basis=$('#basis')
const aliases=chinaMarket?Object.create(null):{__proto__:null,苹果:'AAPL',微软:'MSFT',英伟达:'NVDA',特斯拉:'TSLA',亚马逊:'AMZN',谷歌:'GOOGL',台积电:'TSM',阿里巴巴:'BABA',奈飞:'NFLX',博通:'AVGO'}
let generation=0, timer, selection=0
const notice=text=>$('#message').textContent=text
const sourceDialog=$('#providers'),probeResult=$('#probeResult')
let providerInit=null
function syncProviderDirty(){
 const cur=chinaMarket?{day:$('#dayFirst').value,tick:$('#tickFirst').value}:{choice:sourceDialog.querySelector('input[type=radio]:checked')?.value||'default',backup:$('#usBackup').checked}
 $('#providerSave').disabled=JSON.stringify(cur)===JSON.stringify(providerInit)
}
function openProviders(){
 $('#providerMarket').textContent=chinaMarket?'A 股 · 当前日线 '+(stock.provider||'—')+' · 快照 '+(ticks.has(stock.name)?ticks.get(stock.name).provider||'腾讯':'—'):'美股 · 当前使用 '+(useFutu?'富途 OpenD':'Yahoo Finance')
 $('#providerUS').hidden=chinaMarket
 $('#providerCN').hidden=!chinaMarket
 $('#dayFirst').value=feedPrefs.day==='tencent'?'tencent':'east'
 $('#tickFirst').value=feedPrefs.tick==='sina'?'sina':'tencent'
 $('#usBackup').checked=feedPrefs.backup===true
 for(const radio of sourceDialog.querySelectorAll('input[type=radio]'))radio.checked=radio.value===(useFutu?'futu':'default')
 providerInit=chinaMarket?{day:$('#dayFirst').value,tick:$('#tickFirst').value}:{choice:useFutu?'futu':'default',backup:$('#usBackup').checked}
 $('#providerSave').disabled=true
 probeResult.textContent=''
 sourceDialog.showModal()
}
sourceDialog.addEventListener('change',syncProviderDirty)
$('#feedSummary').onclick=openProviders
$('#feedSummary').onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();openProviders()}}
$('#chooseProvider').onclick=()=>{$('#qualityPanel').close();openProviders()}
$('#providerClose').onclick=()=>sourceDialog.close()
if($('#providerCancel'))$('#providerCancel').onclick=()=>sourceDialog.close()
async function probeOpenD(){
 $('#providerProbe').disabled=$('#providerSave').disabled=true
 probeResult.textContent='正在检测本机 OpenD…'
 try{
   const result=await api('opend/probe')
   probeResult.textContent='已连接 · 127.0.0.1:'+result.port+' · 版本 '+result.version
   return true
 }catch(e){probeResult.textContent=e.message;return false}
 finally{$('#providerProbe').disabled=false;syncProviderDirty()}
}
$('#providerProbe').onclick=probeOpenD
$('#providerSave').onclick=async()=>{
 const selected=()=>sourceDialog.querySelector('input[type=radio]:checked').value
 const choice=chinaMarket?'cn':selected()
 if(choice==='futu'&&!useFutu&&!await probeOpenD())return
 if(!sourceDialog.open||(!chinaMarket&&selected()!==choice))return
 try{
   localStorage.setItem('watchdesk.sources',JSON.stringify({day:$('#dayFirst').value,tick:$('#tickFirst').value,backup:$('#usBackup').checked}))
   if(!chinaMarket)localStorage.setItem('watchdesk.feed',choice)
 }catch{probeResult.textContent='无法保存数据源偏好';return}
 location.replace('?market='+(chinaMarket?'cn':'us'))
}
if(useFutu){
 basis.options[0].textContent='不复权 · 富途'
 basis.options[1].disabled=true
 $('#source').textContent='富途 OpenD'
}
// Coalesce daily reference requests across the editor, chart and watchlist.
globalThis.formulaStock=bars=>{
 if(!chinaMarket||!stock.remote||stock.index||bars.at(-1)!==rows.at(-1))return
 const t=ticks.get(stock.name)
 const tick=t&&Number.isFinite(t.time)&&!stock.stale&&!snapshotFailed&&!quoteHolds.has(stock.name)?{...t,day:etStamp(t.time).slice(0,10)}:null
 return {name:stock.name,title:stock.title,replay:!!replay||mode!=='D'||!!stock.localDaily,tick,
   members(block){
     const set=new Map(stocks.filter(x=>x.remote&&!x.index&&/^\d{6}\.(SH|SZ|BJ)$/.test(x.name)).map(x=>[x.name,x]))
     if(block==='自选股')return [...set.values()]
     if(!/^MY\./i.test(block)||typeof lists==='undefined')return
     const group=lists.groups.find(g=>g.name.toUpperCase()===block.slice(3).toUpperCase())
     if(group)return [...new Set(group.names)].map(name=>set.get(name)||{name})
   }}
}
globalThis.formulaShares=bars=>{
 if(!chinaMarket||mode!=='D'||replay||stock.index||bars.at(-1)!==rows.at(-1))return
 const t=ticks.get(stock.name)
 if(!t?.price||etStamp(t.time).slice(0,10)!==bars.at(-1)?.date)return
 return {CAPITAL:t.floatCapYi*1e6/t.price,TOTALCAPITAL:t.capYi*1e6/t.price}
}
const referenceRequests=new Map()
function referenceData(route){
 const old=referenceRequests.get(route)
 if(old&&Date.now()-old.time<300000)return old.promise
 if(referenceRequests.size>=64)referenceRequests.delete(referenceRequests.keys().next().value)
 const promise=api(route).catch(error=>{if(referenceRequests.get(route)?.promise===promise)referenceRequests.delete(route);throw error})
 referenceRequests.set(route,{time:Date.now(),promise})
 return promise
}
function prepareAuction(item,bars,src){
 if(!src.startsWith('{"'))src=src.replace(/\{[^{}]*\}|'[^'\n]*'/g,' ')
 if(!bars.length||item.index||!/\b(?:INBLOCK|STKNAME|SETCODE|CODE)\b|NAMELIKE|NAMEINCLUDE|CODELIKE|GPJYVALUE|DYNAINFO|PERIOD|FINANCE\s*\(\s*(1|2|3|7|36|40|46)\s*\)/i.test(src))return
 const last=bars.at(-1),name=item.name
 last.tdxSecurity={name,title:item.title}
 const equity=/FINANCE\s*\(\s*(1|7|40|46)\s*\)/i.test(src)&&!Object.hasOwn(last,'tdxEquity')
 if(last.tdxRetryAt&&Date.now()>=last.tdxRetryAt){delete last.tdxOpen;delete last.tdxRetryAt}
 const auction=/GPJYVALUE|DYNAINFO\s*\(\s*15/i.test(src)&&!Object.hasOwn(last,'tdxOpen')
 if(!equity&&!auction)return
 const loadField=(route,label)=>referenceData(route+'?q='+name).catch(e=>{
   const reason=e.message.includes('无效的 A 股请求')?'请重启 WatchDesk 服务并刷新页面':e.message
   throw Error(label+'加载失败 · '+reason)
 })
 const allowFallback=auction&&tdx.hasAuctionFallback(src)
 const five=auction?loadField('five','竞价分时').catch(e=>{
   if(!allowFallback)throw e
   return {name,points:[]}
 }):null
 return Promise.all([equity?loadField('equity','股本变动'):null,five])
   .then(([capital,minutes])=>{
     if((equity&&capital?.name!==name)||(auction&&minutes?.name!==name))throw Error('股本或竞价数据不匹配')
     if(equity&&(capital?.stale||!capital?.rows?.length))throw Error('没有有效股本变动记录')
     if(auction&&!allowFallback&&!minutes?.points?.length)throw Error('没有竞价分时记录')
     tdx.joinAuction(bars,item,capital?.rows,minutes?.points)
     if(allowFallback&&!minutes?.points?.length)last.tdxRetryAt=Date.now()+60000
   })
}
function prepareReferences(item,bars,code){
 if(!chinaMarket||!item?.remote||!bars?.length||bars.at(-1).date.length!==10)return
 const name=item.name,src=typeof code==='string'?code:JSON.stringify(code||'')
 const needsIndex=/\b(?:INDEX[COHLVA]|BETA)\b/i.test(src)&&!Object.hasOwn(bars.at(-1),'tdxIndex')
 const fields=item.index?new Set():tdx.referenceTables(src)
 const tasks=[['tdxReport','reports'],['tdxIncome','income'],['tdxBalance','balance'],['tdxCash','cash'],['tdxNet','flow']]
 const required=tasks.map(([field])=>fields.has(field)&&!Object.hasOwn(bars.at(-1),field))
 const flow=!item.index&&globalThis.prepareFlow?.(name,bars,src)
 const auction=prepareAuction(item,bars,src)
 if(!needsIndex&&!required.some(Boolean))return flow&&auction?Promise.all([flow,auction]):flow||auction
 const symbol=name.endsWith('.BJ')?'899050.BJ':/^68[89]/.test(name)?'000688.SH':/^30[01]/.test(name)?'399006.SZ':name.endsWith('.SZ')?'399001.SZ':'000001.SH'
 const statements=tasks.map(([,route],i)=>required[i]?referenceData(route+'?q='+name).then(result=>{
   if(result.name&&result.name!==name||!Array.isArray(result.rows)||result.stale)throw Error('指数或财报数据不可用')
   return result.rows
 }):null)
 return Promise.all([needsIndex?referenceData('history?q='+symbol):null,Promise.all(statements),flow,auction])
   .then(([index,tables])=>{
     if(needsIndex&&!Array.isArray(index?.data))throw Error('指数或财报数据不可用')
     tdx.joinReferences(bars,index?.data,...tables)
   })
}
function displayData(item){
 if(!item.remote||basis.value==='close')return item.data
 if(chinaMarket)return item.index?item.data:item.forward||item.data
 return market.adjust(item.data)
}
const minuteGroup=$('#minutes'), extended=$('#extended')
const sessions={pre:'盘前',regular:'常规',post:'盘后'}
const nyClock=new Intl.DateTimeFormat('sv-SE',{timeZone:globalThis.cryptoMarket?'UTC':chinaMarket?'Asia/Shanghai':'America/New_York',hour:'2-digit',minute:'2-digit',second:'2-digit'})
const stampFormat=new Intl.DateTimeFormat('sv-SE',{
 timeZone:globalThis.cryptoMarket?'UTC':chinaMarket?'Asia/Shanghai':'America/New_York',
 year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'
})
function etStamp(t){
 const d=new Date(t)
 return Number.isFinite(d.getTime())?stampFormat.format(d):'—'
}
let feed,subscribed='',state='正在连接',retrying=false,paint,requestId=0,wanted=0
const ticks=new Map()
function minuteMode(){return Number.isInteger(mode)}
function sessionName(ms){
 const period=stock.minutes?.periods.find(p=>p.start<=ms/1000&&ms/1000<p.end)
 if(period)return sessions[period.session]
 const local=etStamp(ms),hm=local.slice(11,16),day=market.tradingDay(local.slice(0,10),false)
 if(!day.known||!day.open||hm<'04:00'||hm>='20:00')return '推送价'
 return hm<'09:30'?sessions.pre:hm<day.close?sessions.regular:sessions.post
}
function showSnapshotTime(tick){
 const age=Math.max(0,Math.floor((Date.now()-tick.time)/1000))
 const label=age.toLocaleString(i18n.locale)+' 秒'
 const el=$('#tickTime')
 el.textContent=etStamp(tick.time).slice(5)+' 北京时间 · '+(snapshotFailed?'更新失败 · 上次有效报价距今 '+label:cnTradingWindow()?'快照距今 '+label:'非实时推送')
 el.title=el.textContent
}
const mobilePower=$('#mobilePower')
try{mobilePower.checked=window.localStorage.getItem('watchdesk.mobilePower.v1')==='on'}catch{}
mobilePower.onchange=()=>{
 try{window.localStorage.setItem('watchdesk.mobilePower.v1',mobilePower.checked?'on':'off')}catch{}
 if(!chinaMarket&&!document.hidden&&!replay&&navigator.onLine)subscribe()
}
function savingPower(){return (mobilePower.checked&&matchMedia('(max-width:720px)').matches)||globalThis.mobileConstrained?.()}
function cnTradingWindow(){
 if(globalThis.cryptoMarket)return true
 const now=etStamp(Date.now()),time=now.slice(11,16)
 return market.tradingDay(now.slice(0,10),true).open&&((time>='09:15'&&time<='11:31')||(time>='13:00'&&time<='15:01'))
}
const quoteRejects=new Map(),acceptedTimes=new Map()
function rememberQuoteState(map,name,value){
 if(!map.has(name)&&map.size>=2048)map.delete(map.keys().next().value)
 map.set(name,value)
}
const quoteHolds=new Map(),quoteBases=new Map()
let nextAutoCheck=0
function holdQuote(next,reason){
 const name=next.name
 const count=(quoteRejects.get(name)?.count||0)+1
 rememberQuoteState(quoteRejects,name,{reason,count,time:Date.now()})
 // Late packets cannot invalidate a newer, validated price.
 if(next.time<acceptedTimes.get(name))return false
 const time=Number.isFinite(next.time)&&next.time<=Date.now()+300000?next.time:(acceptedTimes.get(name)||0)
 const prev=quoteHolds.get(name)
 if(prev&&time<prev.time)return false
 rememberQuoteState(quoteHolds,name,{reason,time,price:next.price})
 ticks.delete(name)
 const cell=tickCells.get(name)
 if(cell)globalThis.dashboard?.resetTick(cell.cell,cell.item)
 if(name===stock.name)quoteStatus()
 return false
}
function inspectPair(name,pair){
 const [a,b]=pair?.ticks||[]
 if(!a||!b||a.noTrades||b.noTrades||a.time!==b.time||!Number.isFinite(a.time)||a.time>Date.now()+300000||
    ![a.price,b.price].every(v=>Number.isFinite(v)&&v>0))return
 if(a.price!==b.price){
   holdQuote({...a,name},'同秒价格有差异')
 }else{
   const held=quoteHolds.get(name)
   if(held&&a.time>=held.time&&a.time>=(acceptedTimes.get(name)||0)){
     // A comparison is evidence only. Wait for a regular snapshot before publishing.
     held.confirmed={price:a.price,time:a.time}
   }
 }
}
function acceptQuote(next){
 if(!next?.name)return false
 const name=next.name
 const invalid=market.rejectQuote(next,{time:acceptedTimes.get(name)})
 if(invalid)return holdQuote(next,invalid)
 const held=quoteHolds.get(name)
 if(held&&next.time<held.time)return false
 const reason=market.tickAnomaly(next,quoteBases.get(name))
 const confirmed=held?.confirmed
 const samePrice=confirmed&&next.time>=confirmed.time&&next.time-confirmed.time<30000&&next.price===confirmed.price
 if(held&&next.time===held.time&&!samePrice)return false
 if(reason&&!(reason==='短时价格跳变'&&samePrice)){
   holdQuote(next,reason)
   if(chinaMarket&&Date.now()>=nextAutoCheck&&!replay&&navigator.onLine){
     nextAutoCheck=Date.now()+12000
     api('verify?q='+encodeURIComponent(name)).then(pair=>inspectPair(name,pair)).catch(()=>{})
   }
   return false
 }
 quoteHolds.delete(name)
 rememberQuoteState(acceptedTimes,name,next.time)
 rememberQuoteState(quoteBases,name,{time:next.time,price:next.price})
 return true
}
let snapshotTimer,snapshotId=0,snapshotBusy=false,retrySnapshotAt=0,snapshotFailures=0
const visibleWatch=new Set()
function pruneTicks(allowed){
 for(const name of ticks.keys()){
   if(allowed.has(name))continue
   ticks.delete(name)
   globalThis.deskWidgets?.updateMatrixTick?.(name)
   const target=tickCells.get(name)
   if(target)globalThis.dashboard?.resetTick(target.cell,target.item)
 }
}
let watchOffset=0
function quoteCoverage(){
 const visible=document.getElementById('miniMatrix')?.open?[]:Array.from(document.querySelectorAll('#watchCenter[open] #wcItems [data-symbol]'),el=>el.dataset.symbol)
 const primary=new Set(stock.remote?[stock.name]:[])
 const risk=[...new Set([...(globalThis.positionRisk?.names()||[]),...(globalThis.planAlerts?.active()||[]),...(globalThis.paperDesk?.names()||[])])]
 const alerts=globalThis.deskTools?.livePrices()||[]
 // US live streams have one 30-symbol budget. Scrolling must not evict protected quotes.
 if(!chinaMarket)for(const name of [...risk,...alerts]){
   if(primary.size>=30)break
   primary.add(name)
 }
 const limit=savingPower()?12:30
 for(const name of globalThis.deskWidgets?.miniSymbols?.()||[]){
   if(primary.size>=limit)break
   primary.add(name)
 }
 for(const name of visible){
   if(primary.size>=limit)break
   primary.add(name)
 }
 for(const slot of visibleWatch){
   if(primary.size>=limit)break
   if(slot.isConnected)primary.add(slot.dayTrend.name)
 }
 let rotationStep=Math.max(0,limit-primary.size)
 for(let i=0;i<stocks.length&&primary.size<limit;i++){
   const item=stocks[(watchOffset+i)%stocks.length]
   if(item.remote)primary.add(item.name)
 }
 const base=[...primary]
 const extra=chinaMarket?[...new Set([...alerts,...risk])].filter(n=>!primary.has(n)).slice(0,30):[]
 if(chinaMarket&&stocks.length>30&&!savingPower()&&cnTradingWindow()&&extra.length<30){
   const used=new Set([...base,...extra])
   rotationStep+=30-extra.length
   for(let i=0;i<stocks.length&&extra.length<30;i++){
     const item=stocks[(watchOffset+i)%stocks.length]
     if(item.remote&&!used.has(item.name)){extra.push(item.name);used.add(item.name)}
   }
 }
 return {base,extra,rotationStep,missing:risk.filter(n=>!base.includes(n)&&!extra.includes(n))}
}
let coverageTimer
function watchScrolled(){
 if(stocks.length<=(savingPower()?12:30)||document.hidden)return
 clearTimeout(coverageTimer)
 coverageTimer=setTimeout(()=>{
   if(document.hidden||replay||!navigator.onLine)return
   if(!chinaMarket)subscribe()
   else if(Date.now()>=retrySnapshotAt&&quoteCoverage().base.some(name=>!ticks.has(name)))queueSnapshot()
 },450)
}
for(const id of ['#watchSidebar','#watchGrid','#list','#wcScroll'])$(id)?.addEventListener('scroll',watchScrolled,{passive:true})
let activeSnapshot
function queueSnapshot(){
 if(activeSnapshot?.id===snapshotId){
   const {base,extra}=quoteCoverage()
   if(activeSnapshot.key===base.join(',')+'|'+extra.join(','))return
 }
 snapshotBusy=true
 const id=++snapshotId
 clearTimeout(snapshotTimer)
 snapshotTimer=setTimeout(async()=>{
   const {base:names,extra,rotationStep}=quoteCoverage()
   if(!names.length&&!extra.length){pruneTicks(new Set());snapshotBusy=false;return}
   activeSnapshot={id,key:names.join(',')+'|'+extra.join(',')}
   try{
     const batches=await Promise.all([names,extra].map(group=>group.length?api('snapshot?q='+group.join(',')).catch(()=>[]):[]))
     if(id!==snapshotId)return
     const allowed=new Set([...names,...extra])
     const list=[...new Map(batches.flat().filter(t=>allowed.has(t?.name)&&acceptQuote(t)).map(t=>[t.name,t])).values()]
     if(!list.length)throw Error('未返回快照')
     if(stocks.length>(savingPower()?12:30))watchOffset=(watchOffset+rotationStep)%stocks.length
     snapshotFailures=0;retrySnapshotAt=0
     snapshotFailed=false
     pruneTicks(allowed)
     for(const tick of list){ticks.set(tick.name,tick);globalThis.deskTools?.cnTick(tick)}
     globalThis.positionRisk?.quote();globalThis.planAlerts?.checkAlerts();globalThis.paperDesk?.check()
     globalThis.cnView?.scan(list)
     for(const tick of list){scheduleTickCell(tick.name);globalThis.deskWidgets?.updateMatrixTick?.(tick.name)}
   }catch{
     if(id!==snapshotId)return
     retrySnapshotAt=Date.now()+Math.min(60000,5000*2**Math.min(snapshotFailures++,4))
     snapshotFailed=true
     // Keep the last validated snapshot with its original timestamp during retries.
     pruneTicks(new Set([...names,...extra]))
   }finally{
     if(activeSnapshot?.id===id)activeSnapshot=null
     if(id===snapshotId)snapshotBusy=false
   }
   if(!replay&&mode==='D'&&/DYNAINFO|FROMOPEN|HORCALC|INSUM|INSORT|BLOCKSETNUM/i.test(JSON.stringify(formulas))){
     recalculate();draw()
   }
   quoteStatus()
 },250)
}
// Keep the provider's complete adjusted OHLC series separate from raw quotes.
let preferForward=false
if(chinaMarket)try{preferForward=localStorage.getItem('wd.forward')==='yes'}catch{}
const forwardRequests=new WeakMap()
function loadForward(item){
 if(item.forward)return Promise.resolve(item.forward)
 const raw=item.data
 if(forwardRequests.has(raw))return forwardRequests.get(raw)
 const task=api('adjusted?q='+encodeURIComponent(item.name)+(item.forceForward?'&refresh=1':'')).then(result=>{
   if(raw!==item.data||result.name!==item.name||result.stale||result.data.length!==raw.length||result.data.some((r,i)=>r.date!==raw[i].date))
     throw Error('前复权与原始日线日期不一致')
   item.forward=result.data
   return result.data
 }).finally(()=>forwardRequests.delete(raw))
 forwardRequests.set(raw,task)
 return task
}
async function applyForward(item){
 if(!item.remote||item.index||!preferForward||replay)return
 const raw=item.data
 basis.disabled=true
 notice('加载前复权行情…')
 try{
   await loadForward(item)
   if(stock!==item||raw!==item.data||!preferForward||replay)return
   basis.value='adj'
   notice('')
   chartSync(true)
 }catch{
   if(stock===item&&raw===item.data&&preferForward){
     basis.value='close'
     notice('前复权暂不可用，保留不复权行情')
   }
 }finally{if(stock===item&&raw===item.data)basis.disabled=false}
}
const exNames={XD:'除息',XR:'除权',DR:'除权除息'}
const exPattern=/^(XD|XR|DR)\s*(?=.)/i
const exTitles=new Map(),exLookups=new Map()
function stripEx(title){return String(title||'').replace(exPattern,'')}
function normalizeEx(item){
 if(!chinaMarket||item.index||!item.title)return
 const prefix=item.title.match(exPattern)
 if(!prefix)return
 item.exCode=prefix[1].toUpperCase()
 item.exDay=item.data.at(-1).date
 const name=item.name,short=stripEx(item.title)
 item.title=exTitles.get(name)||short
 if(exTitles.has(name))return
 if(!exLookups.has(name)){
   exLookups.set(name,api('search?q='+encodeURIComponent(name)).then(list=>{
     const title=stripEx(list.find(s=>s.name===name&&!s.index)?.title)
     if(title&&title!=='按代码打开'&&title.length>=short.length){
       if(exTitles.size>=512)exTitles.delete(exTitles.keys().next().value)
       exTitles.set(name,title)
     }
   }).catch(()=>{}).finally(()=>exLookups.delete(name)))
 }
 exLookups.get(name).then(()=>{
   const title=exTitles.get(name)
   if(!title||title===item.title)return
   item.title=title
   const loaded=stocks.find(s=>s.name===name&&s.exDay===item.exDay)
   if(!loaded)return
   loaded.title=title
   if(stock===loaded)details()
   renderList()
 })
}
function actionBadge(host,item,full=false){
 if(!chinaMarket||!host||!item||item.index)return
 const tick=ticks.get(item.name)
 if(!tick?.exCode&&!item.exCode){if(full)host.querySelector('.exBadge')?.remove();return}
 const today=etStamp(Date.now()).slice(0,10)
 const code=tick?.exCode&&etStamp(tick.time).slice(0,10)===today?tick.exCode:item.exDay===today?item.exCode:null
 const old=host.querySelector('.exBadge')
 if(old&&old.dataset.code===code)return
 old?.remove()
 if(!Object.hasOwn(exNames,code))return
 const badge=document.createElement('span')
 badge.className='exBadge'
 badge.dataset.code=code
 badge.title=code+' · '+exNames[code]
 badge.setAttribute('aria-label',badge.title)
 badge.textContent=full?code+' '+exNames[code]:code
 if(host.id==='stockIdentity')$('#name').after(badge)
 else host.append(badge)
}
function chinaStatus(){
 actionBadge($('#stockIdentity'),stock,true)
 globalThis.cnView?.book()
 const tick=ticks.get(stock.name)
 const limits=$('#cnLimits')
 limits.hidden=!tick?.upper||stock.index||!!replay
 if(!limits.hidden){
   const tags=[[tick.upper,'涨停',up],[tick.lower,'跌停',down]].map(([price,label,color])=>{
     const tag=document.createElement('span')
     tag.textContent=label+' '+fmt(price)
     if(tick.price===price){tag.className='hit';tag.textContent+=' · 已达'}
     tag.style.color=contrast(color)
     return tag
   })
   limits.replaceChildren(...tags)
   limits.title=etStamp(tick.time).slice(0,10)+' 腾讯快照 · 当日限价，未复权'
 }
 $('#feedState').textContent=tick?(tick.provider||'腾讯')+'快照':'暂无快照'
 $('#feedState').className='waiting'
 $('#tickPrice').hidden=!tick
 $('#tickPrice').textContent=tick?fmt(tick.price):''
 const change=tick?tick.price/tick.prev-1:0
 $('#tickMove').textContent=tick?(change>0?'+':'')+fmt(change*100)+'% · 较昨收':''
 $('#tickMove').style.color=$('#tickPrice').style.color=!change?'':contrast(change>0?up:down)
 if(tick)showSnapshotTime(tick)
 else $('#tickTime').textContent=''
 $('#minuteStatus').textContent=minuteMode()?rows.length+' 根 · 末根起点 '+rows.at(-1).date.slice(5,16)+(stock.minutes.stale?' · 旧数据':''):''
}
const autoRepair=$('#autoRepair')
autoRepair.checked=true
try{autoRepair.checked=localStorage.getItem('watchdesk.autoRepair')!=='off'}catch{}
const prefRepair=$('#prefRepair'),estimateDaily=$('#estimateDaily'),estimateStatus=$('#estimateStatus')
const dayChecks=new WeakMap()
try{estimateDaily.checked=localStorage.getItem('wd.cn.estimateDaily')==='on'}catch{}
function syncRepair(){
 prefRepair.checked=autoRepair.checked
 estimateDaily.disabled=!autoRepair.checked
}
syncRepair()
prefRepair.onchange=()=>{autoRepair.checked=prefRepair.checked;autoRepair.onchange()}
estimateDaily.onchange=()=>{
 try{localStorage.setItem('wd.cn.estimateDaily',estimateDaily.checked?'on':'off')}catch{}
 updateQuality()
 draw()
}
function dailyView(){
 if(globalThis.cryptoMarket)return null
 if(mode!=='D'||replay||!autoRepair.checked||!estimateDaily.checked||basis.value!=='close'||rows!==stock.data)return null
 return dayChecks.get(rows)?.view||null
}
function checkDailyDisplay(item){
 if(!chinaMarket||!autoRepair.checked||!estimateDaily.checked){estimateStatus.textContent='';return}
 if(item.index||mode!=='D'||basis.value!=='close'||item.stale||item.localDaily){
   estimateStatus.textContent='请切换到联网的 A 股个股不复权日线'
   return
 }
 const raw=item.data,known=dayChecks.get(raw)
 if(known){estimateStatus.textContent=known.message;return}
 const check={message:'正在核对交易日期…'}
 dayChecks.set(raw,check)
 estimateStatus.textContent=check.message
 const finish=message=>{
   check.message=message
   if(stock===item&&item.data===raw&&!replay){updateQuality();draw()}
 }
 if(!Array.isArray(item.gapDates)){
   // Watchlist preloads skip repair. Recheck only the selected stock.
   if(item.checkedDaily||!savedNames.includes(item.name))return finish('暂无核查结果，请刷新行情')
   const task=dailyRequest(item.name,false,false).then(result=>({...result,checkedDaily:true}))
   load(item.name,false,true,task,true).finally(()=>{
     if(item.data===raw)finish('复查未完成，请刷新行情')
   })
   return
 }
 if(!item.gapDates.length){
   check.message=estimateStatus.textContent='当前日线未发现缺失交易日'
   return
 }
 // Cross-check volume only. Never mix adjusted or intraday prices into raw daily bars.
 const gaps=item.gapDates
 async function verify(){
   const evidence=[]
   let verified=false
   try{
     const result=await api('adjusted?q='+encodeURIComponent(item.name))
     if(result.name===item.name&&!result.stale&&Array.isArray(result.data)){
       evidence.push(...result.data)
       verified=true
     }
   }catch{}
   const traded=new Set(evidence.filter(b=>b.v>0).map(b=>b.date))
   if(item.data!==raw)return
   if(gaps.some(date=>!traded.has(date))&&stock===item&&estimateDaily.checked&&autoRepair.checked){
     try{
       const result=await api(minuteURL(item,60,false))
       if(result.name===item.name&&!result.stale&&result.scale===60){
         for(const bar of result.data)if(bar.v>0)evidence.push({date:new Date((bar.t+28800)*1000).toISOString().slice(0,10),v:bar.v})
         verified=true
       }
     }catch{}
   }
   if(!verified)return finish('成交核验失败，未推算日线')
   check.view=market.dailyDisplay(raw,gaps,evidence)
   const n=check.view?check.view.bars.length-raw.length:0
   finish('缺少 '+gaps.length+' 日 · 虚线推算 '+n+' 根 · 未核实的日期不补')
 }
 verify().catch(()=>finish('成交核验失败，未推算日线'))
}
autoRepair.onchange=()=>{
 syncRepair()
 draw()
 try{localStorage.setItem('watchdesk.autoRepair',autoRepair.checked?'on':'off')}catch{}
 updateQuality()
}
const qualityPanel=$('#qualityPanel'),qualityBtn=$('#qualityBtn')
let refreshingQuality=false,snapshotFailed=false
let gapPage=0,shownGaps=null
const gapSize=5
function renderGaps(gaps){
 const day=$('#gapDay')
 if(shownGaps!==gaps){
   const saved=day.value
   const days=[...new Set(gaps.map(g=>g.first.slice(0,10)))].reverse()
   day.replaceChildren(new Option('全部日期',''),...days.map(d=>new Option(d,d)))
   if(days.includes(saved))day.value=saved
 }
 shownGaps=gaps
 $('#gapBrowser').hidden=!gaps.length
 $('#gapSummary').textContent='查看缺口 · '+gaps.length+' 段'
 const visible=day.value?gaps.filter(g=>g.first.startsWith(day.value)):gaps
 const pages=Math.max(1,Math.ceil(visible.length/gapSize))
 gapPage=Math.max(0,Math.min(gapPage,pages-1))
 $('#gapPrev').disabled=!gapPage
 $('#gapNext').disabled=gapPage+1>=pages
 $('#gapPage').textContent=(gapPage+1)+' / '+pages
 const ordered=[...visible].reverse()
 if($('#gapSort').value==='long')ordered.sort((a,b)=>b.count-a.count)
 const buttons=ordered.slice(gapPage*gapSize,(gapPage+1)*gapSize).map(gap=>{
   const button=document.createElement('button')
   const period=gap.first.slice(5)+(gap.count>1?'–'+gap.last.slice(11):'')
   for(const text of [period,gap.count+' 根',gap.filled?'已补位 ›':'未补位 ›']){
     const span=document.createElement('span')
     span.textContent=text
     button.append(span)
   }
   button.title=gap.first+' · 定位到主图'
   button.onclick=()=>{
     if(!chinaMarket||!minuteMode()||replay||minuteProjection().gaps!==gaps)return
     qualityPanel.close()
     focusMinuteGap(gap)
   }
   return button
 })
 $('#gapRows').replaceChildren(...buttons)
}
$('#gapDay').onchange=$('#gapSort').onchange=()=>{gapPage=0;renderGaps(shownGaps)}
$('#gapPrev').onclick=()=>{gapPage--;renderGaps(shownGaps)}
$('#gapNext').onclick=()=>{gapPage++;renderGaps(shownGaps)}
function updateQuality(){
 if(globalThis.cryptoMarket)return
 qualityBtn.hidden=!stock.remote||!!replay||!!globalThis.cnView?.active
 if(qualityBtn.hidden){if(qualityPanel.open)qualityPanel.close();return}
 checkDailyDisplay(stock)
 const tick=ticks.get(stock.name),snap=minuteMode()?stock.minutes:stock
 const age=tick?Math.floor((Date.now()-tick.time)/1000):null
 const stale=snap?.stale||snap?.status?.includes('失败')
 const {issue,regular}=market.quoteHealth(etStamp(Date.now()),chinaMarket,age,!navigator.onLine,snapshotFailed||(!chinaMarket&&retrying),stale)
 const coverage=chinaMarket&&minuteMode()?minuteProjection().coverage:null
 const usGap=!chinaMarket&&!minuteMode()&&stock.gapDates?.length>0
 const sparse=coverage?.filled>0||usGap
 const paused=snapshotFailed&&snapshotFailures>=4&&!cnTradingWindow()&&navigator.onLine
 const cached=!minuteMode()&&(stock.localDaily||stock.status==='缓存'||stock.status?.includes('旧缓存'))
 const held=quoteHolds.has(stock.name)
 const label=held?'报价已隔离':cached?(navigator.onLine?'本地缓存':'离线缓存'):paused?'快照失败':issue||(sparse?'记录稀疏':regular?'常规时段':'非常规时段')
 qualityBtn.dataset.warn=String(held||!!issue||sparse||!!cached)
 qualityBtn.textContent=held?label:cached?'缓存 · '+stock.data.at(-1).date+(navigator.onLine?'':' · 离线'):issue||sparse?'行情质量 · '+label:'行情质量'
 qualityBtn.title=held?'异常报价已隔离，等待有效行情':'行情可能延迟 · 查看报价时间与连接状态'
 if(!qualityPanel.open)return
 if(auditData!==(minuteMode()?stock.minutes:stock.data)||auditMode!==mode||auditExtended!==withExtended)resetHistoryAudit()
 showHealth()
 $('#qualityStock').textContent=stock.name+' · '+(minuteMode()?mode+' 分钟':({D:'日线',W:'周线',M:'月线'})[mode])
 const rejected=quoteRejects.get(stock.name)
 $('#quoteChecks').textContent=rejected?'本次已拦截 '+rejected.count+' 条 · 最近 '+etStamp(rejected.time)+' · '+rejected.reason:'本次尚未发现异常报价'
 $('#qualityState').textContent=label+(cached?' · 日线截至 '+stock.data.at(-1).date:chinaMarket?' · 非实时快照':age==null?' · 等待报价':age>90?' · 延迟报价':' · 推送报价')+(stock.incremental&&!stock.stale&&!stock.status?.includes('失败')?' · 日线增量更新':'')+(age==null?'':' · 报价距今 '+Math.max(0,age)+' 秒')
 $('#qualityState').dataset.warn=qualityBtn.dataset.warn
 $('#qualityFeed').textContent=useFutu?'富途 OpenD · '+state:chinaMarket?(tick?.provider||'腾讯')+'快照 · '+(snapshotFailed?(tick?'获取失败 · 上次有效报价':'获取失败'):tick?'已获取':snapshotBusy?'请求中':'暂无快照'):state
 if(!chinaMarket&&snap?.gateway&&channelNames[snap.gateway])$('#qualityFeed').textContent+=' · '+channelNames[snap.gateway]
 if(snap?.fallback)$('#qualityFeed').textContent+=' · 备用 K 线 '+(chinaMarket?snap.provider:'Yahoo')
 $('#qualityTime').textContent=tick?etStamp(tick.time):'—'
 const fmtAge=sec=>{
   if(sec<120)return sec.toLocaleString(i18n.locale)+' 秒'
   if(sec<3600){const m=Math.floor(sec/60),s=sec%60;return m+' 分'+(s?' '+s+' 秒':'')+'前'}
   const h=Math.floor(sec/3600),m=Math.floor((sec%3600)/60)
   return h+' 小时'+(m?' '+m+' 分':'')+'前'
 }
 const ageEl=$('#qualityAge')
 ageEl.textContent=age===null?'—':age<0?'时间超前，请检查本机时钟':fmtAge(age)
 ageEl.title=age!==null&&age>=0?age.toLocaleString(i18n.locale)+' 秒':''
 $('#qualityFetch').textContent=snap?.fetched?etStamp(snap.fetched)+(stale?' · 旧缓存':''):'—'
 const latest=rows.at(-1),prior=rows.at(-2)
 const dailyGap=mode==='D'&&prior?.c>0&&latest.o!==prior.c?' · 开盘较前收 '+((latest.o/prior.c-1)*100).toFixed(2)+'%':''
 $('#qualityLast').textContent=(latest?.date||'—')+' · '+rows.length+' 根'+dailyGap+(tick?.noTrades?' · 暂无成交，需核实是否停牌':'')
 if(minuteMode()&&snap?.recovered)$('#qualityLast').textContent+=' · '+i18n.t('联网补回分钟线')+' '+snap.recovered
 if(minuteMode()&&snap?.restored)$('#qualityLast').textContent+=' · '+i18n.t('同源缓存补回分钟线')+' '+snap.restored
 if(!chinaMarket&&!minuteMode()){
   if(stock.recovered)$('#qualityLast').textContent+=' · '+i18n.t('日线补回')+' '+stock.recovered
   if(usGap)$('#qualityLast').textContent+=' · '+i18n.t('日线待核实')+' '+stock.gapDates.length+' · '+stock.gapDates.slice(-3).join(', ')
 }
 $('#guideRow').hidden=!chinaMarket||!minuteMode()
 $('#dayRepair').hidden=!chinaMarket||minuteMode()||stock.index||basis.value!=='close'
 const report=stock.stale?'旧缓存，暂未复查':stock.missing==null?'可点击重新获取行情以核查':
   '对照上证指数缺少 '+stock.missing+' 日，联网补回 '+stock.recovered+' 根'+(stock.retryFailed?'（复查失败）':'')
 $('#repairInfo').textContent=(autoRepair.checked?'':'自动复查已关闭 · ')+'本地补回 '+(stock.restored||0)+' 根 · '+report+(stock.secondary?'，其中腾讯 '+stock.secondary+' 根':'')+'。缺记录可能是停牌，未确认时不补。相邻交易日价格跳空保持原样。'+estimateStatus.textContent
 $('#qualityCoverage').hidden=!coverage
 if(coverage){
   const gaps=minuteProjection().gaps
   if(shownGaps!==gaps)renderGaps(gaps)
   $('#qualityRate').textContent=coverage.rate.toFixed(1)+'%'
   $('#qualityCoverage progress').value=coverage.rate
   $('#qualityCount').textContent=rows.length+' / '+coverage.total+' 根 · 缺 '+coverage.missing+' 根 · 已补位 '+coverage.filled+' 根'
 }
 const date=etStamp(Date.now()).slice(0,10),day=market.tradingDay(date,chinaMarket)
 $('#exchangeSchedule').textContent=date+' · '+i18n.t(day.known?'交易所日历':'工作日估算')+' · '+
   (day.open?(chinaMarket?'09:30–11:30 / 13:00–15:00':'09:30–'+day.close):i18n.t('休市'))
 $('#qualityNote').textContent=(chinaMarket?'北京时间':'美东时间')+' · 按当地常规时段判断。报价距今超过 90 秒时提示，可能受停牌或成交稀少影响。'+(coverage?'覆盖率按各时段首尾记录之间的原始数据计算，不含午休与隔夜。':'')
 $('#qualityRetry').disabled=refreshingQuality||!!wanted||!navigator.onLine
}
const channelNames={
 'cn-east-day':'东方财富 · 日线','cn-tencent-day':'腾讯 · 日线',
 'cn-east-minute':'东方财富 · 分钟线','cn-sina-minute':'新浪 · 分钟线','cn-tencent-trend':'腾讯 · 分时',
 'cn-sina-tick':'新浪 · 快照','cn-tencent-tick':'腾讯 · 快照',
 'us-yahoo1-minute':'Yahoo · 1 · 1m','us-yahoo2-minute':'Yahoo · 2 · 1m',
 'us-yahoo1':'Yahoo · 1','us-yahoo2':'Yahoo · 2','us-opend':'OpenD'
}
const healthBox=$('#sourceHealth'),healthRows=$('#sourceRows')
let healthBusy=false,lastHealth=0
async function showHealth(){
 if(!qualityPanel.open||!healthBox.open||healthBusy||document.hidden||Date.now()-lastHealth<4500)return
 healthBusy=true
 lastHealth=Date.now()
 try{await readChannels(healthRows)}
 catch{healthRows.textContent=i18n.t('监控暂不可用')}
 finally{healthBusy=false}
}
async function readChannels(healthRows){
   const response=await fetch('/api/quote-health',{cache:'no-store',signal:AbortSignal.timeout(4000)})
   if(!response.ok)throw Error()
   const list=await response.json()
   const nodes=[]
   for(const item of list){
     if(!item.id?.startsWith(chinaMarket?'cn-':'us-')||!channelNames[item.id])continue
     const row=document.createElement('div'),title=document.createElement('b'),line=document.createElement('span')
     row.dataset.warn=String(!item.ok||item.ms>=1500||item.cooldown>0||item.lag>90||item.score<70)
     title.textContent=i18n.t(channelNames[item.id])+' · '+i18n.t(item.ok?(item.ms>=1500?'响应较慢':'最近成功'):'最近失败')+' '+item.ms+' ms'
     line.textContent=i18n.t('成功均耗时')+' '+(item.avg==null?'—':item.avg+' ms')+' · '+i18n.t('失败次数')+' '+item.failed+'/'+item.total+
       (item.cooldown?' · '+i18n.t('暂缓首选')+' '+item.cooldown+' s':'')
     if(Number.isFinite(item.p50))line.textContent+=' · P50 '+item.p50+' / P95 '+item.p95+' / Max '+item.maxMs+' ms'
     if(Number.isFinite(item.score))line.textContent+=' · '+i18n.t('健康评分')+' '+item.score+'/100'
     if(Number.isFinite(item.lag))line.textContent+=' · '+i18n.t('行情时间差')+' '+item.lag+' s'+(Number.isFinite(item.lagP95)?' (P95 '+item.lagP95+' s)':'')
     if(item.badGateway)line.textContent+=' · '+i18n.t('连续 502')+' × '+item.badGateway
     const phase={cooling:'冷却中',probing:'试探中',ready:'等待试探',recovered:'已恢复'}[item.phase]
     if(phase)line.textContent+=' · '+i18n.t(phase)
     row.append(title,line)
     nodes.push(row)
   }
   healthRows.replaceChildren(...nodes)
   if(!nodes.length)healthRows.textContent=i18n.t('暂无近期请求样本')
}
healthBox.ontoggle=()=>{if(healthBox.open)showHealth()}

const auditButton=$('#checkHistory'),auditResult=$('#historyResult'),auditDates=$('#historyDates')
let auditId=0,auditData,auditMode,auditExtended
function resetHistoryAudit(){
 auditId++
 auditData=minuteMode()?stock.minutes:stock.data
 auditMode=mode
 auditExtended=withExtended
 auditButton.disabled=false
 auditResult.textContent=auditDates.textContent=''
 auditDates.hidden=true
}
qualityPanel.addEventListener('close',resetHistoryAudit)
auditButton.onclick=async()=>{
 if(!stock.remote||replay)return
 const target=stock,id=++auditId
 const valid=()=>id===auditId&&qualityPanel.open&&!replay&&target===stock&&auditMode===mode&&auditData===(minuteMode()?stock.minutes:stock.data)
 auditButton.disabled=true
 auditResult.textContent=i18n.t('正在核查历史记录')
 auditDates.hidden=true
 try{
   let dates=[],report
   if(minuteMode()){
     const gaps=market.sessionGaps(target.minutes,withExtended)
     const stamp=t=>etStamp(t*1000).slice(0,16)
     dates=gaps.map(g=>stamp(g.first)+' – '+stamp(g.last).slice(11)+' × '+g.count)
     report=i18n.t('原始分钟周期')+' '+(target.minutes.scale||1)+' min · '+i18n.t('时段内待核实')+' '+gaps.reduce((n,g)=>n+g.count,0)
   }else{
     const ref=chinaMarket?(target.name==='000001.SH'?'399001.SZ':'000001.SH'):(target.name==='SPY'?'QQQ':'SPY')
     let peer=stocks.find(s=>s.remote&&s.name===ref&&!s.stale&&!s.localDaily&&Date.now()-s.fetched<300000)
     if(!peer)peer=await api('history?q='+encodeURIComponent(ref))
     if(!valid())return
     if(peer.name!==ref||peer.stale||!peer.data?.length)throw Error()
     const check=market.historyAudit(target.data,peer.data,chinaMarket)
     if(!check)throw Error()
     dates=check.missing
     report=ref+' · '+check.start+' – '+check.end+' · '+i18n.t('对照日线')+' '+check.total+' · '+i18n.t('日线待核实')+' '+dates.length
   }
   if(!valid())return
   auditResult.textContent=report+' · '+i18n.t('仅核查重叠区间，停牌或无成交也可能产生缺口，不改写行情。')
   auditDates.textContent=dates.join('\n')
   auditDates.hidden=!dates.length
 }catch{if(valid())auditResult.textContent=i18n.t('缺少可用对照记录，暂无法核查')}
 finally{if(id===auditId)auditButton.disabled=false}
}
// Health checks share the normal request queue. No polling timer or new subscriptions.
;(()=>{
 const panel=$('#healthCenter'),refresh=$('#healthRefresh'),verify=$('#healthVerify')
 const progress=$('#healthProgress'),repair=$('#healthRepair'),stop=$('#healthStop'),comparison=$('#healthComparison')
 const t=s=>i18n.t(s),el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n}
 const primary=chinaMarket?'000001.SH':'SPY',alternate=chinaMarket?'399001.SZ':'QQQ'
 const reference=name=>name===primary?alternate:primary
 let serial=0,comparisonId=0,page=0,items=[],busy=false,bench=new Map()
 // One bounded sampler per page. Never wake a background tab for diagnostics.
 const samples=[],runtime=$('#runtimeStats'),minuteButton=$('#minuteRepair'),summary=$('#minuteSummary')
 let timer,due,minuteId=0,eventId=0
 function runtimeView(){
   const last=samples.at(-1)
   if(!last)return
   const peak=k=>Math.max(...samples.map(s=>s[k]))
   const lines=[
     t('页面运行分钟')+' '+Math.floor(performance.now()/60000)+' · '+t('采样次数')+' '+samples.length,
     t('请求中 / 排队')+' '+activeQuotes+' / '+quoteQueue.length+' · '+t('采样峰值')+' '+peak('active')+' / '+peak('waiting'),
     t('最大定时偏差')+' '+peak('delay')+' ms · '+t('连续排队采样')+' '+last.streak,
     t('JS 堆内存 / 峰值')+' '+(last.heap==null?t('浏览器未提供'):last.heap+' / '+peak('heap')+' MB · '+t('窗口内变化')+' '+(last.heap-(samples[0].heap??last.heap))+' MB')
   ]
   if(last.streak>=4||last.delay>=3000)lines.push(t('近期有持续排队或明显卡顿，请检查行情源及页面负载'))
   runtime.replaceChildren(...lines.map(s=>el('div',s)))
 }
 function sample(){
   if(document.hidden)return
   const now=performance.now(),heap=performance.memory?.usedJSHeapSize
   while(samples.length&&now-samples[0].at>=3600000)samples.shift()
   samples.push({at:now,active:activeQuotes,waiting:quoteQueue.length,
     streak:quoteQueue.length&&due?(samples.at(-1)?.streak||0)+1:0,
     delay:due?Math.max(0,Math.round(now-due)):0,heap:heap?Math.round(heap/1048576):null})
   if(samples.length>240)samples.shift()
   if(panel.open&&$('#runtimePanel').open)runtimeView()
   due=now+15000
   timer=setTimeout(sample,15000)
 }
 document.addEventListener('visibilitychange',()=>{clearTimeout(timer);due=0;sample()})
 sample()
 $('#runtimePanel').ontoggle=runtimeView
 $('#saveRuntime').onclick=()=>{
   const report={created:new Date().toISOString(),viewport:[innerWidth,innerHeight],
     market:chinaMarket?'cn':'us',watchCount:stocks.length,online:navigator.onLine,
     reducedLoad:!!savingPower(),units:{at:'ms',delay:'ms',heap:'MiB'},samples}
   const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
   const a=document.createElement('a')
   a.download='WatchDesk-runtime-'+Date.now()+'.json';a.href=url;a.click()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 async function events(){
   const id=++eventId,log=$('#faultLog')
   log.textContent=t('正在加载…')
   try{
     const response=await fetch('/api/quote-events',{cache:'no-store',signal:AbortSignal.timeout(4000)})
     if(!response.ok)throw Error()
     const list=await response.json()
     if(id!==eventId||!panel.open)return
     const labels={failed:'请求失败',timeout:'请求超时',cooling:'进入冷却',recovered:'恢复成功'}
     const entries=list.filter(e=>e.id?.startsWith(chinaMarket?'cn-':'us-')&&channelNames[e.id]&&labels[e.kind])
     log.replaceChildren(...entries.map(e=>el('div',new Date(e.at).toLocaleString()+' · '+t(channelNames[e.id])+
       ' · '+t(labels[e.kind])+(e.status?' HTTP '+e.status:'')+(e.count>1?' ×'+e.count:'')+
       (e.until>e.at?' · '+Math.round((e.until-e.at)/1000)+' s':''))))
     if(!entries.length)log.textContent=t('暂无故障记录')
   }catch{if(id===eventId)log.textContent=t('监控暂不可用')}
 }
 function minuteView(prefix=''){
   const snap=minuteMode()&&stock.remote&&stock.minutes
   const gaps=snap?market.sessionGaps(snap,false):[]
   minuteButton.disabled=!gaps.length||!!wanted||!!replay
   summary.textContent=prefix+(!snap?t('请先打开在线分钟图'):stock.name+' · '+(snap.scale||1)+'m · '+
     t('疑似缺失')+' '+gaps.reduce((n,g)=>n+g.count,0)+' · '+t('仅补同源且两端一致的真实成交，跳过午休和隔夜'))
 }
 minuteButton.onclick=async()=>{
   const id=++minuteId,target=stock,snap=stock.minutes,interval=mode
   if(!minuteMode()||!snap||wanted||replay)return
   minuteButton.disabled=true
   summary.textContent=t('正在加载…')
   let result=t('未找到可安全补入的分钟线')
   try{
     const fresh=await api(minuteURL(target,interval,true),undefined,2)
     if(id!==minuteId||!panel.open||target!==stock||snap!==stock.minutes||mode!==interval||wanted||replay)return
     const fixed=market.restoreMinutes(fresh,snap,true)
     if(fixed!==snap){
       target.minutes=fixed
       if(chinaMarket)(target.cnBars??={})[interval]=fixed
       chartSync(true,true)
       result=t('已补回分钟线')+' '+fixed.restored
     }
   }catch{result=t('更新失败，保留原图')}
   finally{if(id===minuteId&&panel.open)minuteView(result+' · ')}
 }
 const valid=id=>panel.open&&id===serial&&!replay
 function controls(running){
   busy=running
   refresh.disabled=running
   repair.disabled=running||!items.some(r=>r.audit?.missing.length)
   stop.hidden=!running
 }
 function rejected(){
   const out=$('#healthBlocked')
   out.replaceChildren()
   for(const [name,r] of [...quoteRejects].sort((a,b)=>b[1].time-a[1].time).slice(0,20)){
     out.append(el('p',name+' · '+t(quoteHolds.has(name)?'隔离中':'曾拦截')+' × '+r.count+' · '+t(r.reason)+' · '+etStamp(r.time)))
   }
 }
 function render(){
   const per=12,pages=Math.max(1,Math.ceil(items.length/per))
   page=Math.min(pages-1,Math.max(0,page))
   $('#healthPrev').disabled=page===0
   $('#healthNext').disabled=page===pages-1
   $('#healthPage').textContent=(page+1)+' / '+pages
   const list=$('#healthItems')
   list.replaceChildren()
   for(const row of items.slice(page*per,page*per+per)){
     const {name,audit}=row
     const card=el('div','')
     card.dataset.warn=String(!!audit?.missing.length||!!quoteHolds.get(name))
     const title=el('b',name+' · '+(audit?audit.score+'%':t('无法评分')))
     card.append(title)
     if(audit){
       card.append(el('span',reference(name)+' · '+audit.start+' – '+audit.end+' · '+t('日线待核实')+' '+audit.missing.length+'/'+audit.total))
       if(audit.missing.length){
         const details=el('details','')
         details.append(el('summary',t('查看缺失日期')),el('small',audit.missing.join(' · ')))
         card.append(details)
       }
     }
     if(row.status)card.append(el('small',t(row.status)))
     list.append(card)
   }
 }
 function evaluate(item){
   return item?.remote&&!item.stale&&!item.localDaily?market.coverageScore(item.data,bench.get(reference(item.name)),chinaMarket):null
 }
 async function scan(){
   const id=++serial
   controls(true)
   page=0;items=[];bench=new Map()
   render();rejected()
   progress.textContent=t('正在核查历史记录')
   const names=[...new Set(savedNames)]
   const requests=[...new Set(names.map(reference))]
   const results=await Promise.all(requests.map(async name=>{
     const loaded=stocks.find(s=>s.name===name&&s.remote&&!s.stale&&!s.localDaily&&Date.now()-s.fetched<300000)
     const item=loaded||await api('history?q='+encodeURIComponent(name)).catch(()=>null)
     return item?.name===name&&!item.stale&&item.data?.length?[name,item.data.slice(-120)]:null
   }))
   if(!valid(id))return
   bench=new Map(results.filter(Boolean))
   const loaded=new Map(stocks.map(s=>[s.name,s]))
   items=names.map(name=>{
     const item=loaded.get(name),audit=evaluate(item)
     return {name,audit,data:item?.data,status:!audit?'缺少可用对照记录，暂无法核查':''}
   }).sort((a,b)=>(a.audit?.score??101)-(b.audit?.score??101))
   const scored=items.filter(r=>r.audit)
   progress.textContent=t('已评分')+' '+scored.length+'/'+names.length+' · '+t('待核实标的')+' '+scored.filter(r=>r.audit.missing.length).length
   controls(false);render()
 }
 async function sources(){
   const node=$('#healthChannels')
   node.textContent=t('正在加载…')
   try{await readChannels(node)}catch{node.textContent=t('监控暂不可用')}
 }
 function resetCompare(){
   comparisonId++
   verify.disabled=!stock.remote
   $('#healthSymbol').textContent=stock.remote?stock.name:'—'
   comparison.textContent=t(chinaMarket?'腾讯 / 新浪 · 仅核对同秒成交价':useFutu?
     (feedPrefs.backup?'OpenD / Yahoo · 对照同日历史收盘价':'未启用 Yahoo 备用，跳过外部核验'):'Yahoo 双网关 · 同源历史收盘价，非独立行情源')
   if(!chinaMarket&&useFutu&&!feedPrefs.backup)verify.disabled=true
 }
 verify.onclick=async()=>{
   const id=++comparisonId,target=stock,name=target.name
   const active=()=>id===comparisonId&&panel.open&&stock===target&&!replay
   verify.disabled=true;comparison.textContent=t('正在读取两个来源…')
   try{
     const result=await api('verify?q='+encodeURIComponent(name))
     if(!active())return
     if(chinaMarket){
       inspectPair(name,result)
       comparison.textContent=t(result.status)+' · '+result.ticks.map((v,j)=>(j?t('新浪'):t('腾讯'))+' '+(v?fmt(v.price)+' '+etStamp(v.time):'—')).join(' / ')
       rejected()
     }else{
       const a=useFutu?(target.provider==='futu'&&!target.fallback?target:null):result[0],b=useFutu?(result[0]||result[1]):result[1]
       const match=market.compareClose(a,b,etStamp(Date.now()).slice(0,10))
       comparison.textContent=match?(useFutu?'OpenD / Yahoo':t('Yahoo 双网关 · 同源历史收盘价，非独立行情源'))+' · '+match.date+' · '+fmt(match.first)+' / '+fmt(match.second)+' · '+t('价差')+' '+match.diff.toFixed(3)+'% · '+t('仅核对，不替换行情'):t('来源不足')
     }
   }catch{if(active())comparison.textContent=t('核验失败，请稍后重试')}
   finally{if(id===comparisonId){verify.disabled=false;if(stock!==target)resetCompare()}}
 }
 repair.onclick=async()=>{
   if(busy||replay)return
   const queue=items.filter(r=>r.audit?.missing.length)
   const id=++serial,total=queue.length
   controls(true)
   let done=0,gain=0,failed=0
   const update=()=>{progress.textContent=t('批量修复')+' '+done+'/'+total+' · '+t('补回日线')+' '+gain+' · '+t('未修复')+' '+failed}
   update()
   async function worker(){
     while(valid(id)&&queue.length){
       const row=queue.shift(),{name}=row
       const target=stocks.find(s=>s.name===name)
       try{
         if(!target||target.data!==row.data||!savedNames.includes(name))throw Error()
         const fresh=await api(historyRoute(name,true,false,true)+(chinaMarket?'&batch=1':''),undefined,0)
         if(!valid(id))return
         const n=market.repairGain(target,fresh,row.audit.missing)
         if(!n||target.data!==row.data||!stocks.includes(target)||!savedNames.includes(name))throw Error()
         await load(name,true,true,Promise.resolve(fresh),true,true)
         if(!valid(id))return
         if(target.data!==fresh.data)throw Error()
         row.data=target.data;row.audit=evaluate(target)
         row.status=row.audit?.missing.length?'部分补回':'已补回'
         gain+=n
       }catch{row.status='未取得更完整的日线，保留原数据';failed++}
       done++;update();render()
     }
   }
   await Promise.all([worker(),worker()])
   if(valid(id)){controls(false);sources()}
 }
 $('#healthPrev').onclick=()=>{page--;render()}
 $('#healthNext').onclick=()=>{page++;render()}
 stop.onclick=()=>{serial++;controls(false);progress.textContent=t('已停止')+' · '+progress.textContent}
 refresh.onclick=()=>{minuteId++;minuteView();runtimeView();events();resetCompare();scan();sources()}
 $('#healthOpen').onclick=()=>{
   if(replay)return notice(t('回放期间暂停行情核查'))
   panel.showModal();refresh.click()
 }
 $('#healthClose').onclick=()=>panel.close()
 panel.addEventListener('close',()=>{serial++;comparisonId++;minuteId++;eventId++;items=[];bench.clear();controls(false)})
})()

let verifyId=0
$('#verifyTick').onclick=async()=>{
 const id=++verifyId,name=stock.name,output=$('#verifyStatus')
 output.textContent='正在读取两个来源…'
 $('#verifyTick').disabled=true
 try{
   const pair=await api('verify?q='+encodeURIComponent(name))
   const {ticks,status}=pair
   if(id!==verifyId||name!==stock.name)return
   inspectPair(name,pair)
   output.textContent=status+' · '+ticks.map((t,i)=>(i?'新浪 ':'腾讯 ')+(t?fmt(t.price)+'（'+etStamp(t.time)+'）':'不可用')).join(' / ')+' · 仅核对，不替换行情'
 }catch{if(id===verifyId)output.textContent='核验失败，请稍后重试'}
 finally{if(id===verifyId)$('#verifyTick').disabled=false}
}
qualityBtn.onclick=()=>{
 cacheInfo()
 if(chinaMarket){
   $('#scanStorage').hidden=false
   $('#scanUsage').textContent='正在读取…'
   api('catalog?q=all').then(list=>$('#scanUsage').textContent=scanStorageSize(list)).catch(()=>$('#scanUsage').textContent='选股库暂不可用')
 }
 verifyId++;$('#verifyTick').disabled=false;$('#dualCheck').hidden=!chinaMarket;$('#verifyStatus').textContent='仅比较同一秒的成交报价'
 $('#qualityResult').textContent=''
 if(shownGaps!==projected?.gaps){gapPage=0;$('#gapBrowser').open=false}
 lastHealth=0
 qualityPanel.showModal()
 updateQuality()
}
$('#qualityClose').onclick=()=>qualityPanel.close()
// A minute close may stand in for a disconnected display, never for a fill.
let usReference,referenceExpiry,checkingReference,nextReference=0,referenceSymbol
async function refreshReference(){
 if(chinaMarket||globalThis.cryptoMarket||checkingReference||document.hidden||!online||!navigator.onLine||!stock.remote||replay||useFutu||referenceSymbol===stock.name&&Date.now()<nextReference)return
 const name=stock.name,tick=ticks.get(name)
 if(tick&&Date.now()-tick.time<90000||!retrying&&!market.quoteHealth(etStamp(Date.now()),false,0).regular)return
 checkingReference=referenceSymbol=name;nextReference=Date.now()+(savingPower()?90000:30000)
 try{
   const data=await api('minutes?q='+encodeURIComponent(name)),bar=data.data?.at(-1)
   if(document.hidden||replay||useFutu||stock.name!==name||data.name!==name||data.stale||!bar||!(bar.c>0)||Date.now()-bar.t*1000>150000||bar.t*1000>Date.now())return
   usReference={name,price:bar.c,time:bar.t*1000}
   clearTimeout(referenceExpiry)
   referenceExpiry=setTimeout(()=>{
     usReference=null
     if(stock.name===name&&!replay)quoteStatus()
   },Math.max(0,usReference.time+150000-Date.now()))
   quoteStatus()
 }catch{}finally{
   checkingReference=null
   if(name!==stock.name&&retrying)refreshReference()
 }
}
if(online&&!chinaMarket&&!globalThis.cryptoMarket){
 setInterval(refreshReference,30000)
 const resumeReference=()=>{if(!document.hidden&&navigator.onLine){nextReference=0;refreshReference()}}
 document.addEventListener('visibilitychange',resumeReference)
 window.addEventListener('online',resumeReference)
}
function quoteStatus(){
 if(globalThis.cryptoMarket)return globalThis.spotDesk?.hero();
 updateQuality()
 const selected=stock.remote
 $('#feedState').hidden=!selected
 $('#ticker').hidden=!selected
 minuteGroup.hidden=!selected
 extended.hidden=useFutu||!selected||!minuteMode()
 extended.classList.toggle('on',withExtended)
 extended.setAttribute('aria-pressed',String(withExtended))
 basis.hidden=!selected||minuteMode()||!!stock.index
 for(const b of document.querySelectorAll('[data-mode]')){
   const active=!document.body.classList.contains('trendMode')&&b.dataset.mode===String(mode)
   b.classList.toggle('on',active)
   b.setAttribute('aria-pressed',String(active))
   b.classList.toggle('loadingPeriod',!!wanted&&!active&&b.dataset.mode===String(wanted))
 }
 if(!selected)return
 if(chinaMarket)return chinaStatus()
 const tick=ticks.get(stock.name)
 const stale=tick&&market.quoteHealth(etStamp(Date.now()),false,(Date.now()-tick.time)/1000).issue==='报价较早'
 $('#feedState').textContent=useFutu?'富途 · '+state:state
 $('#feedState').className=state==='推送已连接'?'connected':'waiting'
 const ref=stock.data.at(-1),prevBar=stock.data.at(-2)
 const fallback=usReference?.name===stock.name&&Date.now()-usReference.time<150000&&(!tick||stale&&usReference.time>tick.time)&&!useFutu?usReference:null
 const showPx=fallback?.price??tick?.price??ref?.c
 const diff=tick?(ref?.c?tick.price-ref.c:null):(ref?.c&&prevBar?.c?ref.c-prevBar.c:null)
 const baseC=tick?ref?.c:prevBar?.c
 $('#tickPrice').hidden=showPx==null
 $('#tickPrice').textContent=showPx!=null?fmt(showPx):''
 const delta=$('#tickMove')
 delta.textContent=diff!=null&&baseC?(diff>0?'+':'')+fmt(diff)+'  ('+(diff>0?'+':'')+fmt(diff/baseC*100)+'%) · '+(tick?'较 '+ref.date.slice(5)+' 日收':'日线收盘'):''
 delta.title=tick?'推送价与 '+ref.date+' 日线收盘价 '+fmt(ref.c)+' 比较':'最近日线收盘价（实时推送暂不可用）'
 delta.style.color=$('#tickPrice').style.color=stale?'var(--warn-ui,#c48c37)':!diff?'':contrast(diff>0?up:down)
 const tickTimeEl=$('#tickTime')
 tickTimeEl.textContent=tick?sessionName(tick.time)+' · '+etStamp(tick.time).slice(5)+' ET'+(stale?' · 报价较早':''):ref?ref.date.slice(5)+' 日线参考 · 等待推送':'等待 '+stock.name+' 报价'
 if(fallback){
   delta.textContent=i18n.t('分钟收盘参考')
   delta.title=etStamp(fallback.time)+' ET'
   tickTimeEl.textContent=delta.title
   delta.style.color=$('#tickPrice').style.color='var(--subtle-ui)'
   $('#feedState').textContent=i18n.t('分钟收盘参考')
 }
 tickTimeEl.title=tickTimeEl.textContent
 tickTimeEl.classList.toggle('warning',!!stale)
 $('#minuteStatus').textContent=minuteMode()?'最新分钟 '+etStamp(rows.at(-1).latest*1000).slice(5,16)+' ET'+(stock.minutes.stale?' · 更新失败，使用旧数据':''):''
}
function chartSync(keep,minuteUpdate=false){
 if(replay)return
 const anchor=keep&&end<rows.length?rows[end-1].date:null
 const pointer=hover
 refresh(keep,minuteUpdate)
 if(anchor){
   const pos=rows.findIndex(r=>r.date>=anchor)
   if(pos>=0)end=Math.max(Math.min(rows.length,count),pos+1)
 }
 if(keep){hover=pointer;draw()}
}
function queuePaint(){
 if(paint)return
 paint=setTimeout(()=>{
   paint=null
   if(minuteMode()&&!drag)chartSync(true,true)
 },800)
}
let subscribeTimer,streamAsleep=false
function pauseIdleStream(){
 if(chinaMarket||globalThis.cryptoMarket||!mobileResumeEnabled()||!savingPower()||!document.hidden||
    globalThis.deskTools?.livePrices().length||globalThis.positionRisk?.names().length||
    globalThis.planAlerts?.active().length||globalThis.paperDesk?.names().length)return false
 clearTimeout(subscribeTimer)
 feed?.close();feed=null;subscribed='';streamAsleep=true
 return true
}
function subscribe(){
 if(globalThis.cryptoMarket)return
 if(chinaMarket)return
 if(!online||!window.EventSource||pauseIdleStream())return
 streamAsleep=false
 const {base,extra}=quoteCoverage()
 const names=base.concat(extra).sort().join(',')
 if(names===subscribed)return
 subscribed=names
 clearTimeout(subscribeTimer)
 if(useFutu&&names&&feed){
   subscribeTimer=setTimeout(()=>connectQuotes(names),750)
   return
 }
 connectQuotes(names)
}
function connectQuotes(names){
 feed?.close()
 const allowed=new Set(names.split(','))
 pruneTicks(allowed)
 if(!names){feed=null;return}
 state='正在连接'
 const current=feed=new EventSource((useFutu?'/api/opend/live?q=':'/api/live?q=')+encodeURIComponent(names))
 current.onerror=()=>{
   if(feed!==current)return
   retrying=true;state='推送断开 · 重连中';quoteStatus();refreshReference()
 }
 current.onmessage=e=>{
   if(feed!==current)return
   const msg=JSON.parse(e.data)
   if(msg.state==='failed'){
     retrying=true;state='富途连接异常'
     notice(msg.message+' · 在全部功能 → 行情数据源中检查连接')
     ticks.clear();renderList();quoteStatus();return
   }
   if(msg.state==='open'){
     state='推送已连接'
     if(retrying&&minuteMode()&&!wanted)requestMinutes(mode,true)
     retrying=false
     quoteStatus();return
   }
   if(!allowed.has(msg.name)||!acceptQuote(msg))return
   ticks.set(msg.name,msg)
   globalThis.positionRisk?.quote();globalThis.planAlerts?.checkAlerts();globalThis.paperDesk?.check()
   if(msg.name===stock.name){
     quoteStatus()
     if(minuteMode()&&market.addTick(stock.minutes,msg)&&(withExtended||sessionName(msg.time)==='常规'))queuePaint()
   }
   globalThis.deskTools?.ticked(msg)
   scheduleTickCell(msg.name)
   globalThis.deskWidgets?.updateMatrixTick?.(msg.name)
 }
}
// Process every alert and order above. Paint the latest value per symbol once per frame.
const dirtyTicks=new Set()
let tickFrame=null
function scheduleTickCell(name){
 if(!tickCells.has(name)||document.hidden)return
 dirtyTicks.add(name)
 if(tickFrame===null)tickFrame=requestAnimationFrame(()=>{
   tickFrame=null
   for(const symbol of dirtyTicks)updateTickCell(symbol)
   dirtyTicks.clear()
 })
}
function refreshTickCells(){
 if(document.hidden)return
 for(const name of tickCells.keys())if(ticks.has(name))scheduleTickCell(name)
}
function updateTickCell(name){
 const target=tickCells.get(name),tick=ticks.get(name)
 if(!target||!tick)return
 const {cell,item}=target
 if(cell.livePrice!==tick.price)cell.textContent=fmt(tick.price)
 globalThis.dashboard?.paintTick(cell,item,tick)
}
function setPeriod(period){
 if(globalThis.cryptoMarket)return globalThis.spotDesk?.period(period);
 if(replay)return
 if(['1','5','15','30','60'].includes(period)){
   const snap=stock.minutes
   if(!minuteMode()||!snap||(chinaMarket&&snap.scale!==Number(period))||snap.stale||Date.now()-snap.fetched>=20000)return requestMinutes(Number(period))
   period=Number(period)
 }
 requestId++;wanted=0
 $('#loadingBars').textContent=''
 mode=period;refresh()
}
function minuteURL(item,interval,force,more=false){
 const base='minutes?q='+encodeURIComponent(item.name)+(force?'&refresh=1':'')
 return chinaMarket?base+'&scale='+interval+(more||item.cnBars?.[interval]?.expanded?'&more=1':''):base
}
function extendMinutes(){
 if(!chinaMarket||!minuteMode()||wanted||replay||!stock.remote||end-count>120)return
 const snap=stock.minutes
 if(!snap||snap.expanded||Date.now()-(snap.moreAttempt||0)<30000)return
 snap.moreAttempt=Date.now()
 requestMinutes(mode,true,true)
}
async function requestMinutes(interval,keep=false,more=false,target=stock,acceptBars=null){
 if(globalThis.cryptoMarket)return globalThis.spotDesk?.period(interval);
 if(replay)return
 const previous=stock,switching=target!==previous,ticket=selection
 if(!target.remote)return
 const id=++requestId
 const obsolete=()=>id!==requestId||stock!==previous||(switching&&ticket!==selection)
 wanted=interval
 quoteStatus()
 $('#loadingBars').textContent=switching?'正在载入 '+target.name+' · '+interval+' 分钟线…':more?'加载更早行情…':keep?'同步中…':'正在载入 '+interval+' 分钟线…'
 try{
   const snap=await api(minuteURL(target,interval,keep&&!more,more),undefined,target===stock||phoneChart.matches?2:0)
   if(obsolete())return
   if(replay){$('#loadingBars').textContent='';return}
   if(snap.name&&snap.name!==target.name)throw Error('返回的分钟线代码不匹配')
   if(chinaMarket&&snap.scale!==interval)throw Error('返回周期不匹配')
   const tick=ticks.get(target.name)
   const prior=chinaMarket?target.cnBars?.[interval]||target.minutes:target.minutes
   if(prior&&(!chinaMarket||prior.scale===interval)&&prior.data.at(-1)?.t>snap.data.at(-1)?.t){
     if(acceptBars&&!acceptBars(market.intraday(prior,interval,withExtended))){$('#loadingBars').textContent='';return}
     if(!market.intraday(prior,interval,withExtended).length)throw Error('暂无所选时段的数据')
     prior.stale=true
     target.minutes=prior
     if(switching){mode=interval;commitStock(target)}
     else if(mode!==interval){mode=interval;chartSync(false)}
     $('#loadingBars').textContent='更新失败，保留原图'
     quoteStatus()
     return false
   }
   if(!chinaMarket&&tick&&tick.time>=Math.max(snap.fetched-1000,snap.data.at(-1).t*1000))market.addTick(snap,tick)
   const visibleBars=market.intraday(snap,interval,withExtended)
   if(acceptBars&&!acceptBars(visibleBars)){$('#loadingBars').textContent='';return}
   if(!visibleBars.length)throw Error('暂无所选时段的数据')
   if(!switching&&snap.stale&&target.minutes&&(!chinaMarket||target.minutes.scale===interval)&&target.minutes.fetched>=snap.fetched){target.minutes.stale=true;quoteStatus();$('#loadingBars').textContent='更新失败，保留原图';return}
   if(more&&snap.data[0].t>=target.minutes.data[0].t){
     target.minutes.expanded=true
     $('#loadingBars').textContent='已到可用历史起点'
     return
   }
   if(chinaMarket)(target.cnBars??={})[interval]=snap
   const oldLength=rows.length
   target.minutes=snap
   globalThis.deskTools?.checkAlerts(target)
   mode=interval
   $('#loadingBars').textContent=''
   if(switching)commitStock(target)
   else chartSync(keep,true)
   if(more&&drag)drag.end+=rows.length-oldLength
   return !snap.stale
 }catch(e){
   if(obsolete())return
   if(switching){$('#loadingBars').textContent=target.name+' 分钟行情加载失败，保留原图 · '+e.message;return}
   if(more){$('#loadingBars').textContent='更早行情暂不可用';return}
   if(minuteMode()&&mode===interval)target.minutes.stale=true
   $('#loadingBars').textContent='分钟行情加载失败 · '+e.message
   quoteStatus()
 }finally{if(id===requestId){
   if(switching&&ticket!==selection)$('#loadingBars').textContent=''
   wanted=0;quoteStatus()
 }}
}
extended.onclick=()=>{
 if(!minuteMode())return
 if(!market.intraday(stock.minutes,mode,!withExtended).length)return
 withExtended=!withExtended
 refresh()
}
function quotesVisible(){return !document.hidden||!!globalThis.deskTools?.visibleMonitor?.()}
function mobileResumeEnabled(){return phoneChart.matches&&!window.watchDeskWindows}
function catchUp(){
 if(globalThis.cryptoMarket)return
 if(replay)return
 if(navigator.onLine&&minuteMode()&&!wanted&&quotesVisible()&&!drag)requestMinutes(mode,true)
}
if(online&&!globalThis.cryptoMarket){
 if(!chinaMarket)setInterval(()=>{
   if(stocks.length<=30||document.hidden||replay||!navigator.onLine||savingPower()||!market.quoteHealth(etStamp(Date.now()),false,0).regular)return
   watchOffset=(watchOffset+quoteCoverage().rotationStep)%stocks.length
   subscribe()
 },60000)
 setInterval(()=>{if(!chinaMarket||!globalThis.cnView?.active&&cnTradingWindow())catchUp()},chinaMarket?15000:60000)
 let badgeDay=etStamp(Date.now()).slice(0,10)
 function refreshBadges(){
   if(document.hidden)return
   if(chinaMarket){
     const today=etStamp(Date.now()).slice(0,10)
     if(today!==badgeDay){badgeDay=today;renderList()}
   }
   if(!wanted)quoteStatus()
   refreshTickCells()
 }
 setInterval(refreshBadges,15000)
 document.addEventListener('visibilitychange',refreshBadges)
 window.addEventListener('offline',updateQuality)
 window.addEventListener('online',()=>{
   if(mobileResumeEnabled())return
   if(chinaMarket&&stock.remote&&!replay)queueSnapshot()
   if(!chinaMarket&&feed?.readyState===2){subscribed='';subscribe()}
   updateQuality()
   catchUp()
 })
 setInterval(()=>{
   if(!quotesVisible()||!navigator.onLine||!stock.remote||replay)return
   if(!chinaMarket&&feed?.readyState===2){subscribed='';subscribe()}
   if(qualityPanel.open)updateQuality()
 },5000)
 document.addEventListener('visibilitychange',()=>{if(!mobileResumeEnabled())catchUp()})
}

function getTick(name){return ticks.get(name)}
let reportGeneration=0
function compareReports(el,rows,cn,selected){
 const wrap=document.createElement('div')
 wrap.className='reportScroll'
 const table=document.createElement('table')
 function line(values){
   const row=table.insertRow()
   for(const v of values)row.insertCell().textContent=v
   return row
 }
 const fmt=n=>Number.isFinite(n)?n.toFixed(2):'—'
 const signedPct=n=>Number.isFinite(n)?(n>0?'+':'')+fmt(n)+'%':'—'
 const growthVal=(v,base)=>Number.isFinite(v)&&base>0?100*(v/base-1):null
 const growth=(v,base)=>signedPct(growthVal(v,base))
 const hasEps=cn||rows.some(r=>Number.isFinite(r.eps))
 if(cn)line(['报告期','营收 / 亿','同比','归母净利 / 亿','同比','加权 ROE','毛利率','EPS','每股经营现金流'])
 else line(['报告期','币种','营业收入 / 亿','同比','净利润 / 亿','同比','毛利率',...(hasEps?['EPS']:[]),'经营现金流 / 亿'])
 const tintYoY=(tr,idx,val)=>{
   if(!Number.isFinite(val)||val===0||!tr.cells[idx])return
   tr.cells[idx].style.color=contrast(val>0?up:down)
   tr.cells[idx].className=val>0?'yoyUp':'yoyDown'
 }
 for(const r of rows){
   const prior=rows.find(p=>p.unit===r.unit&&+p.date.slice(0,4)===+r.date.slice(0,4)-1&&p.date.slice(5,7)===r.date.slice(5,7))
   const amount=v=>Number.isFinite(v)?fmt(v/1e8):'—'
   const percent=v=>Number.isFinite(v)?fmt(v)+'%':'—'
   const revYoy=cn?r.salesGrowth:growthVal(r.revenue,prior?.revenue)
   const profYoy=cn?r.profitGrowth:growthVal(r.profit,prior?.profit)
   const tr=cn
     ?line([r.date,amount(r.revenue),signedPct(r.salesGrowth),amount(r.profit),signedPct(r.profitGrowth),percent(r.roe),percent(r.margin),fmt(r.eps),fmt(r.cash)])
     :line([r.date,r.unit,amount(r.revenue),growth(r.revenue,prior?.revenue),amount(r.profit),growth(r.profit,prior?.profit),percent(r.revenue>0?r.gross/r.revenue*100:null),...(hasEps?[fmt(r.eps)]:[]),amount(r.cash)])
   tintYoY(tr,cn?2:3,revYoy)
   tintYoY(tr,cn?4:5,profYoy)
   if(selected===r.date)tr.className='selectedPeriod'
 }
 wrap.append(table)
 const note=document.createElement('small')
 note.className='reportNote'
 note.textContent=cn?'币种：CNY · 营收与归母净利润为年初至报告期末累计值，单位亿元。':'按报告币种列示'+(hasEps?'，稀释 EPS 按每股计':'')+'。同比基数非正或缺少可比期时显示 —。'
 if(!hasEps)note.textContent+=' · '+i18n.t('行情源未提供稀释 EPS')
 const analysis=document.createElement('div')
 analysis.className='financialSummary'
 const foot=document.createElement('div'),toggle=document.createElement('button')
 const details=document.createElement('div')
 details.id=el.id+'Details'
 details.append(wrap,note)
 details.hidden=!el.querySelector('.reportToggle[aria-expanded="true"]')
 foot.className='reportFoot'
 toggle.type='button'
 toggle.className='reportToggle'
 toggle.setAttribute('aria-controls',details.id)
 const head=document.createElement('div'),cards=document.createElement('div')
 const metric=document.createElement('select')
 metric.setAttribute('aria-label','财务趋势指标')
 for(const [key,title] of [['revenue','营业收入'],['profit','净利润'],['net','净利率'],['margin','毛利率'],['cash',cn?'每股经营现金流':'经营现金流']])metric.add(new Option(title,key))
 const previous=el.querySelector('.financialSummary select')
 if(previous)metric.value=previous.value
 const current=rows.find(r=>r.date===selected)||rows.slice().sort((a,b)=>b.date.localeCompare(a.date))[0]
 if(!current){el.textContent='暂无可用财报';return}
 const periods=rows.filter(r=>r.date<=current.date&&r.date.slice(5,7)===current.date.slice(5,7)&&r.unit===current.unit).sort((a,b)=>a.date.localeCompare(b.date)).slice(-6)
 const caption=document.createElement('strong')
 caption.textContent='历史同期 · '+(cn?'人民币':current.unit||'报告币种')
 head.append(caption,metric)
 const summary=document.createElement('small')
 function update(){
   const k=metric.value,rate=k==='net'||k==='margin',perShare=cn&&k==='cash'
   const shown=details.hidden?periods.slice(-3):periods
   toggle.setAttribute('aria-expanded',String(!details.hidden))
   toggle.textContent=details.hidden?'展开全部 '+rows.length+' 期财报':'收起财报明细'
   const data=shown.map(r=>{
     let v=r[k]
     if(k==='net'||(k==='margin'&&!cn)){
       const numerator=k==='net'?r.profit:r.gross
       v=r.revenue>0&&Number.isFinite(numerator)?100*numerator/r.revenue:null
     }
     return Number.isFinite(v)?v/(rate||perShare?1:1e8):null
   })
   const max=Math.max(1e-9,...data.map(v=>Math.abs(v||0)))
   cards.replaceChildren(...shown.map((r,i)=>{
     const box=document.createElement('div'),bar=document.createElement('i'),value=document.createElement('b')
     value.textContent=data[i]==null?'—':fmt(data[i])+(rate?'%':perShare?' 元':' 亿')
     bar.style.width=100*Math.abs(data[i]||0)/max+'%'
     bar.style.background=data[i]<0?contrast(down):'var(--accent-ui)'
     box.append(r.date,value,bar);return box
   }))
   const prior=shown.findIndex(r=>+r.date.slice(0,4)===+current.date.slice(0,4)-1)
   const v=data.at(-1),p=data[prior]
   const change=v==null||p==null?'—':rate?(v>p?'+':'')+fmt(v-p)+' 个百分点':growth(v,p)
   summary.textContent=change==='—'?'暂无可比同比数据':'同比变化 '+change
   summary.style.color=change==='—'||v===p?'':contrast(v>p?up:down)
   cards.title='横条长度表示数值绝对值，缺失项显示 —'
 }
 metric.onchange=update;update()
 toggle.onclick=()=>{details.hidden=!details.hidden;update()}
 foot.append(summary,toggle)
 analysis.append(head,cards,foot)
 el.replaceChildren(analysis,details)
}
function renderDiagnosis(box,item){
 const data=item.data||[],items=market.dailyReview(data).concat(market.reviewEvidence(data))
 const heading=document.createElement('b'),grid=document.createElement('div'),note=document.createElement('small')
 heading.textContent=(item.spot?'行情诊断 · ':'个股诊断 · ')+(data.at(-1)?.date||'暂无日线')+(item.stale?' · 旧缓存':'')
 grid.className='diagnosisGrid'
 for(const {title,value,detail} of items){
   const cell=document.createElement('div'),number=document.createElement('strong'),hint=document.createElement('small')
   number.textContent=value;hint.textContent=detail
   const match=typeof value==='string'&&value.match(/([+-]\d+(?:\.\d+)?)%/)
   if(match){
     const n=parseFloat(match[1])
     if(Number.isFinite(n)&&n!==0){
       const tone=contrast(n>0?up:down)
       number.style.color=tone
       cell.style.setProperty('--diag-tint',tone)
       cell.className=n>0?'diagUp':'diagDown'
     }
   }
   cell.append(title,number,hint);grid.append(cell)
 }
 note.textContent=(items.length<4?'部分指标数据不足。':'')+(item.spot?'按已加载的美元日线计算，最新一根可能未收盘。':'按已加载日线计算，末根可能未收盘，除权或停牌可能影响比较。')
 const review=document.createElement('button')
 review.textContent='✦ AI 投研助手'
 review.disabled=!data.length||!!replay
 review.onclick=()=>$('#aiReviewOpen').click()
 if(!item.spot)heading.append(review)
 box.replaceChildren(heading,grid,note)
}
function showUSProfile(){
 renderDiagnosis($('#usDiagnosis'),stock)
 const bars=stock.data,last=bars.at(-1),stats=$('#usStats'),ranges=$('#usRanges')
 $('#usTitle').textContent=stock.title&&stock.title!==stock.name?stock.title+' · '+stock.name:stock.name
 $('#usMeta').textContent=(stock.venue||'—')+' / USD · '+last.date+' 日线'
 stats.replaceChildren()
 for(const [key,value] of [['开盘',last.o],['最高',last.h],['最低',last.l],['收盘',last.c],['前收',bars.at(-2)?.c],['成交量',last.v],['近 30 根日线最高',Math.max(...bars.slice(-30).map(b=>b.h))],['近 30 根日线最低',Math.min(...bars.slice(-30).map(b=>b.l))]]){
   const cell=document.createElement('div'),v=document.createElement('strong')
   v.textContent=key==='成交量'?value?.toLocaleString(i18n.locale)??'—':fmt(value)
   cell.append(key,v);stats.append(cell)
 }
 ranges.replaceChildren()
 for(const n of [0,5,20,60,252]){
   const row=document.createElement('div'),period=n?n+' 日':'周期'
   const start=bars.at(-1-n),window=bars.slice(-n),move=n&&start?.c?last.c/start.c-1:null
   const values=!n?[period,'涨跌幅','最低','最高']:[period,move==null?'—':(move>0?'+':'')+(move*100).toFixed(2)+'%',window.length<n?'—':fmt(Math.min(...window.map(b=>b.l))),window.length<n?'—':fmt(Math.max(...window.map(b=>b.h)))]
   values.forEach((text,i)=>{
     const cell=document.createElement('span')
     cell.textContent=text
     if(i===1&&move)cell.style.color=contrast(move>0?up:down)
     row.append(cell)
   })
   ranges.append(row)
 }
 const generation=++reportGeneration,report=$('#usReports')
 report.textContent='正在获取年报…'
 api('statements?q='+encodeURIComponent(stock.name)).then(rows=>{
   if(generation===reportGeneration)compareReports(report,rows,false)
 }).catch(e=>{if(generation===reportGeneration)report.textContent=e.message+' · 可点击刷新重试'})
 $('#usProfile').showModal()
}
if(!chinaMarket){
 $('#profileOpen').onclick=showUSProfile
 $('#closeUS').onclick=()=>$('#usProfile').close()
 const usRefresh=$('#usRefresh')
 if(usRefresh)usRefresh.onclick=async()=>{
   usRefresh.disabled=true
   try{await load(stock.name,true);if($('#usProfile').open)showUSProfile()}finally{usRefresh.disabled=false}
 }
}
const pendingRadarAdds=new Set()
function radarStar(id){
 const b=document.createElement('button')
 b.type='button';b.className='radarStar';b.dataset.radarSymbol=id
 function paint(b){
   const saved=savedNames.includes(id)
   b.textContent=saved?'★':'☆'
   b.disabled=saved||pendingRadarAdds.has(id)
   b.title=i18n.t(saved?'已加入自选':'加入自选')
   b.setAttribute('aria-label',b.title+' '+id)
   b.setAttribute('aria-pressed',String(saved))
 }
 function repaint(){
   for(const star of document.querySelectorAll('.radarStar'))if(star.dataset.radarSymbol===id)paint(star)
 }
 paint(b)
 b.onclick=async()=>{
   if(replay||savedNames.includes(id)||pendingRadarAdds.has(id))return
   pendingRadarAdds.add(id);repaint()
   try{
     if(globalThis.cryptoMarket){
       if(globalThis.spotDesk.asset(id))globalThis.spotDesk.watch([...savedNames,id])
     }else{
       await load(id,false,true)
       if(savedNames.includes(id)){flushWatch();syncFavorite()}
     }
   }finally{
     pendingRadarAdds.delete(id);repaint()
     if(!savedNames.includes(id)){b.textContent='↻';b.title=i18n.t('加入失败，请重试')}
   }
 }
 return b
}
function syncFavorite(){
 const star=$('#quoteStar')
 if(!star)return
 const saved=savedNames.includes(stock.name)
 star.hidden=!stock.remote||!!replay
 star.textContent=saved?'★':'☆'
 star.setAttribute('aria-pressed',String(saved))
 star.title=i18n.t(saved?'移出自选':'加入自选')
 star.setAttribute('aria-label',star.title)
 $('#remove').disabled=!saved||!stock.remote
}
function details(){
 if(globalThis.cryptoMarket)return globalThis.spotDesk?.hero();
 if(!stock.remote)$('#stockIdentity .exBadge')?.remove()
 globalThis.cnView?.sync()
 globalThis.syncUSLine?.()
 subscribe();quoteStatus()
 const remote=stock.remote
 basis.disabled=!remote||forwardRequests.has(stock.data)
 $('#reload').disabled=!remote
 syncFavorite()
 const venue=stock.venue||'—'
 const fullInfo=remote?(stock.title||stock.name)+'   ·   '+venue+(stock.index?'   /   指数':chinaMarket?'   /   CNY':'   /   USD'):stock.local?'CSV · 本地数据':'演示模式 · 虚构行情'
 $('#company').textContent=remote&&!chinaMarket&&stock.title&&stock.title!==stock.name?venue+' · USD':fullInfo
 $('#company').title=$('#name').title=fullInfo
 if(chinaMarket&&remote){
   const id=document.createElement('small')
   id.textContent=stock.name
   $('#name').textContent=stock.title||stock.name
   if(stock.title&&stock.title!==stock.name)$('#name').append(id)
   $('#name').title=[stock.title,stock.name,stock.venue].filter(Boolean).join(' · ')
 }else if(!chinaMarket){
   $('#profileOpen').hidden=!remote||!!replay
   if(remote){
     const id=document.createElement('small')
     id.textContent=stock.name
     $('#name').textContent=stock.title||stock.name
     if(stock.title&&stock.title!==stock.name)$('#name').append(id)
   }
   globalThis.refreshMarketFacts?.()
 }
 if(!remote){basis.selectedIndex=0;basis.hidden=true;return}
 basis.hidden=minuteMode()||!!stock.index
 const time=etStamp(stock.fetched).slice(0,16)
 if(chinaMarket){
   if(globalThis.cnView?.active){
     $('#source').textContent='腾讯 · 分时'
     $('#note').textContent='腾讯分时与五档快照 · 北京时间，成交量和挂单量按手显示。蓝线为价格，黄线为当日累计成交均价。五日右轴基准为首日前收。指数或缺少成交额时不显示均价。仅展示常规交易时段，数据可能延迟。'
     $('#note').classList.remove('warning')
     return
   }
   $('#source').textContent=minuteMode()?(stock.minutes?.provider==='东方财富'?'东方财富 · 分钟线':'新浪 · 分钟线'):(basis.value==='adj'?'东方财富':stock.provider||'东方财富')+(stock.fallback&&basis.value!=='adj'?' · 备用':' · 日线')
   $('#note').textContent=(minuteMode()?(stock.minutes?.provider==='东方财富'?'东方财富备用分钟线，时间为区间起点。':'新浪原生分钟线，时间为区间起点。'):(stock.provider||'东方财富')+'日线截至 '+stock.data.at(-1).date+' · '+stock.status+' · 获取于 '+time)+'\n北京时间 · '+(!minuteMode()&&basis.value==='adj'?'前复权':'不复权')+' · 成交量（股）。行情可能延迟，盘中数据可能不完整。快照与 K 线独立更新。'
   $('#note').classList.toggle('warning',stock.status.includes('失败')||!!stock.minutes?.stale)
   return
 }
 $('#source').textContent=useFutu?'富途 OpenD':'Yahoo Finance · 延迟'
 $('#note').textContent='日线截至 '+stock.data.at(-1).date+'（纽约）\n'+stock.status+' · 获取于 '+time+' ET\n'+(stock.skipped?'跳过 '+stock.skipped+' 条异常记录。\n':'')+'盘中当日数据可能不完整。列表使用原始收盘字段，图表按所选口径计算。'
 if(useFutu)$('#note').textContent='富途 OpenD · 纽约时间 · 不复权 · '+(minuteMode()?'常规时段分钟线':'日线截至 '+stock.data.at(-1).date)+' · 行情时效以账户授权为准'
 else if(minuteMode())$('#note').textContent='近 5 个交易日 · 纽约时间 · 未额外复权\n'+(withExtended?'蓝底为盘前，紫底为盘后。\n':'仅显示常规交易时段。\n')+'分钟同步于 '+nyClock.format(stock.minutes.fetched)+' ET。成交量按分钟源更新，缺失或零值显示为 —。'
 if(useFutu&&(minuteMode()?stock.minutes:stock)?.fallback){
   $('#source').textContent='Yahoo · 备用'
   $('#note').textContent='纽约时间 · 不复权 · 推送仍来自 OpenD · '+(minuteMode()?stock.minutes:stock).status
 }
 $('#note').textContent+='\n推送价独立于日线，可能延迟。常规时段内超过 90 秒未更新会提示。'
 $('#note').classList.toggle('warning',stock.status.includes('失败'))
}
let savedNames=[]
let watchGeneration=0
function receiveWatch(names){
 if(globalThis.cryptoMarket)return globalThis.spotDesk?.watch(names);
 const generation=++watchGeneration
 savedNames=[...new Set(names.filter(n=>symbol.test(n)))]
 const allowed=new Set(savedNames)
 for(let i=stocks.length-1;i>=0;i--){
   if(stocks[i].remote&&!allowed.has(stocks[i].name))stocks.splice(i,1)
 }
 const loaded=new Set(stocks.map(s=>s.name))
 const missing=savedNames.filter(n=>!loaded.has(n))
 if(stock.remote&&!stocks.includes(stock))choose(stocks[0]||demoStock,false)
 renderList();subscribe()
 if(!missing.length)return
 loadBatch(missing).then(()=>{
   if(generation!==watchGeneration||replay)return
   if(stock===demoStock&&stocks[0]?.remote){
     choose(stocks[0],false)
     globalThis.deskTools?.restore()
   }
 }).catch(()=>notice('暂无日线数据'))
}

function remember(){
 if(globalThis.cryptoMarket)globalThis.spotDesk?.remember(savedNames)
 try{localStorage.setItem('watchdesk.v2',JSON.stringify(savedNames))}catch{}
}
function choose(item,selectionOnly=true){
 if(globalThis.cryptoMarket)return globalThis.spotDesk?.select(item?.name);
 if(replay)return
 const desired=wanted||(minuteMode()?mode:0)
 requestId++;wanted=0
 $('#loadingBars').textContent=''
 selection++
 if(desired&&item.remote){
   const cached=chinaMarket?item.cnBars?.[desired]:item.minutes
   if(!cached||!market.intraday(cached,desired,withExtended).length)return requestMinutes(desired,false,false,item)
   item.minutes=cached
   mode=desired
 }else if(desired)mode='D'
 commitStock(item,selectionOnly===true)
 if(desired&&item.remote&&(item.minutes.stale||Date.now()-item.minutes.fetched>=20000))requestMinutes(desired,true)
}
async function loadChartNotices(item){
 if(!chinaMarket||!item.remote||item.index||item.notices||item.loadingNotices)return
 item.loadingNotices=true
 try{
   const report=await referenceData('reports?q='+item.name)
   item.notices=new Set(report.rows.map(r=>r.notice).filter(Boolean))
   if(stock===item&&showEvents)draw()
 }catch{if(stock===item&&showEvents)notice('未获取到财报公告日期')}
 finally{item.loadingNotices=false}
}
function commitStock(item,selectionOnly=false){
 if(item!==stock)releaseChartTouch()
 stock=item
 if(showEvents)loadChartNotices(item)
 if(chinaMarket&&item.remote&&!ticks.has(item.name))queueSnapshot()
 notice('')
 if(chinaMarket)basis.value=preferForward&&item.forward&&!item.index?'adj':'close'
 if(!chinaMarket&&item.remote&&basis.value==='adj'&&!market.adjust(item.data)){
   basis.value='close';notice('复权数据不完整，已切回收盘价')
 }
 refresh(false,selectionOnly)
 if(chinaMarket&&preferForward&&!item.forward&&navigator.onLine)applyForward(item)
}
// Only raw daily responses, never credentials, portfolios or derived indicators.
const dailyCache=(()=>{
 const scope=(chinaMarket?'cn':'us')+':'+(chinaMarket?feedPrefs.day||'east':useFutu?'opend'+!!feedPrefs.backup:'yahoo')
 const id=name=>scope+':'+name,ttl=7*86400000
 const limit=()=>{
   try{
     const n=Number(localStorage.getItem('watchdesk.dailyMB')??1024)
     if(Number.isInteger(n)&&n>=0&&n<=4096)return n
   }catch{}
   return 1024
 }
 const db=new Promise((resolve,reject)=>{
   const req=indexedDB.open('watchdesk-daily-'+currentMarket,1)
   req.onupgradeneeded=()=>req.result.createObjectStore('days').createIndex('time',['at','bytes'])
   req.onerror=req.onblocked=()=>reject(Error('缓存不可用'))
   req.onsuccess=()=>resolve(req.result)
 }).catch(()=>null)
 let lastBytes=0
 async function prune(clear=false,entry=null){
   const conn=await db
   if(!conn)return '本地缓存不可用'
   const max=clear?0:limit()*1048576
   return new Promise((resolve,reject)=>{
     const tx=conn.transaction('days','readwrite'),store=tx.objectStore('days')
     let used=0,count=0
     const time=store.index('time')
     // No timestamp on the usage record: only daily entries are indexed.
     function commit(){
       if(entry)store.put(entry,entry.id)
       store.put({used,count},'usage')
     }
     function trim(){
       if(entry){used+=entry.bytes;count++}
       if(used<max||!count)return commit()
       const target=Math.max(entry?.bytes||0,Math.floor(max*.9))
       const oldest=time.openKeyCursor()
       oldest.onsuccess=()=>{
         const cur=oldest.result
         if(!cur||used<=target)return commit()
         used-=cur.key[1];count--
         store.delete(cur.primaryKey)
         cur.continue()
       }
     }
     function recount(){
       const cutoff=Date.now()-ttl
       const req=time.openKeyCursor()
       req.onsuccess=()=>{
         const cur=req.result
         if(!cur)return trim()
         const [at,size]=cur.key
         if(at<cutoff)store.delete(cur.primaryKey)
         else{used+=size;count++}
         cur.continue()
       }
     }
     if(entry&&entry.bytes>max)return resolve()
     if(!max){store.clear();commit()}
     else if(!entry){
       // Load compact totals and walk only the expired prefix of the time index.
       const stats=store.get('usage')
       stats.onsuccess=()=>{
         if(!stats.result)return recount()
         ;({used,count}=stats.result)
         const cutoff=Date.now()-ttl
         const expired=time.openKeyCursor(IDBKeyRange.upperBound([cutoff],true))
         expired.onsuccess=()=>{
           const cur=expired.result
           if(!cur)return trim()
           used-=cur.key[1];count--
           store.delete(cur.primaryKey)
           cur.continue()
         }
       }
     }
     else{
       const stats=store.get('usage'),old=store.get(entry.id)
       old.onsuccess=()=>{
         if(old.result)store.delete(entry.id)
         if(!stats.result)return recount()
         used=stats.result.used-(old.result?.bytes||0)
         count=stats.result.count-(old.result?1:0)
         trim()
       }
     }
     tx.oncomplete=()=>{lastBytes=used;resolve(count+' 只 · '+(used/1048576).toFixed(1)+' MB')}
     tx.onabort=()=>reject(tx.error)
   })
 }
 async function read(name){
   const conn=await db
   if(!conn||!limit())return
   const row=await new Promise(resolve=>{
     const req=conn.transaction('days').objectStore('days').get(id(name))
     req.onsuccess=()=>resolve(req.result)
     req.onerror=()=>resolve(null)
   })
   if(!row||row.at<Date.now()-ttl)return
   const item=JSON.parse(row.raw)
   if(item?.name!==name||!Array.isArray(item.data)||!item.data.length)return
   return {...item,stale:true,localDaily:true,status:'本地缓存 · '+item.data.at(-1).date}
 }
 async function save(item){
   if(item.stale||!limit()||item.status?.includes('失败'))return
   const raw=JSON.stringify(item),bytes=new Blob([raw]).size
   return prune(false,{id:id(item.name),raw,bytes,at:Date.now()})
 }
 return {read:name=>read(name).catch(()=>null),save:item=>save(item).catch(()=>{}),prune,limit,ratio:()=>lastBytes/((limit()||1)*1048576)}
})()
function scanStorageSize(list){
 const bytes=list.reduce((total,row)=>total+(row.bytes||0),0)
 return list.length+' 只 · '+(list.some(row=>row.bytes==null)?'重启本地服务后显示容量':(bytes<1048576?(bytes/1024).toFixed(1)+' KB':(bytes/1048576).toFixed(2)+' MB')+'（压缩数据）')
}
$('#scanManage').onclick=()=>{qualityPanel.close();$('#dbOpen').click()}
async function cacheInfo(clear=false){
 try{$('#dailyUsage').textContent=await dailyCache.prune(clear)}
 catch{$('#dailyUsage').textContent='本地缓存不可用'}
}
const cacheControls=['daily','pref'].map(prefix=>({
 select:$('#'+prefix+'Limit'),custom:$('#'+prefix+'Custom'),field:$('#'+prefix+'MB'),
 apply:$(prefix==='daily'?'#dailyApply':'#prefApplyMB')
}))
$('#prefLimit').replaceChildren(...Array.from($('#dailyLimit').options,o=>o.cloneNode(true)))
function syncCapacity(){
 const n=dailyCache.limit()
 for(const {select,custom,field} of cacheControls){
   select.value=String(n)
   if(!select.value)select.value='custom'
   custom.hidden=select.value!=='custom'
   field.value=n||1024
 }
}
let cacheRequest=0
async function cacheInfo(clear=false){
 const request=++cacheRequest
 let message
 try{message=await dailyCache.prune(clear)}catch{message='本地缓存不可用'}
 if(request!==cacheRequest)return
 $('#dailyUsage').textContent=message
 const cap=dailyCache.limit()
 const capLabel=cap>=1024&&cap%1024===0?(cap/1024)+' GB':cap+' MB'
 $('#prefUsage').textContent=cap&&message.includes(' MB')?message+' / '+capLabel:message
 const meter=$('#cacheMeter')
 meter.hidden=!dailyCache.limit()||!message.includes(' MB')
 meter.value=dailyCache.ratio()
}
function saveLimit(value){
 try{localStorage.setItem('watchdesk.dailyMB',String(value));cacheInfo()}
 catch{$('#dailyUsage').textContent=$('#prefUsage').textContent='无法保存容量设置'}
 syncCapacity()
}
for(const {select,custom,field,apply} of cacheControls){
 field.required=true
 apply.onclick=()=>{if(select.value==='custom'&&field.reportValidity())saveLimit(field.valueAsNumber)}
 select.onchange=()=>{
   custom.hidden=select.value!=='custom'
   if(!custom.hidden)return field.focus()
   saveLimit(Number(select.value))
 }
}
$('#dailyClear').onclick=()=>cacheInfo(true)
$('#prefClearCache').onclick=()=>{
 if(confirm('清空当前市场的普通日线缓存？自选股和手动选股库会保留。'))cacheInfo(true)
}
$('#prefManageDB').onclick=()=>{$('#preferences').close();$('#dbOpen').click()}
function refreshCacheSettings(){
 syncCapacity()
 cacheInfo()
 if(chinaMarket)api('catalog?q=all').then(list=>$('#prefScanUsage').textContent=scanStorageSize(list)).catch(()=>$('#prefScanUsage').textContent='选股库暂不可用')
}
syncCapacity()
cacheInfo()
let watchFlush
function flushWatch(){
 clearTimeout(watchFlush);watchFlush=null
 renderList();subscribe();remember()
 if(chinaMarket)queueSnapshot()
}
async function loadBatch(names,progress,prepared){
 const generation=watchGeneration
 let done=0
 // Prefetch a bounded window, but commit in watchlist order. Handle early failures immediately.
 const prefetch=name=>{
   const request=prepared?.get(name)||dailyRequest(name,false,true)
   request.catch(()=>{})
   return request
 }
 const initialSaved=new Set(savedNames)
 const queue=names.slice(0,savingPower()?1:3).map(prefetch)
 let next=queue.length,lastYield=performance.now()
 for(const name of names){
   if(generation!==watchGeneration)break
   const pending=queue.shift()
   if(!initialSaved.has(name)||savedNames.includes(name))await load(name,false,true,pending)
   if(next<names.length)queue.push(prefetch(names[next++]))
   progress?.(++done)
   // Cached history can settle in a single microtask chain.
   if(performance.now()-lastYield>=12){
     if(globalThis.scheduler?.yield)await globalThis.scheduler.yield()
     else await new Promise(resolve=>setTimeout(resolve,0))
     lastYield=performance.now()
   }
 }
 if(watchFlush)flushWatch()
}
async function dailyRequest(name,force,background){
 const route=historyRoute(name,force,background,autoRepair.checked)
 const task=startupWatch.pending.get(route)
 startupWatch.pending.delete(route)
 try{
   if(!navigator.onLine)throw Error('网络离线')
   return await (task||api(route,undefined,background?0:2))
 }catch(error){
   if(!force){
     const cached=await dailyCache.read(name)
     if(cached)return cached
   }
   throw error
 }
}
async function load(name,force=false,background=false,prepared,revalidate=false,repairOnly=false){
 if(globalThis.cryptoMarket)return globalThis.spotDesk?.load(name,background);
 const generation=watchGeneration
 const wasSaved=background&&savedNames.includes(name)
 const ticket=background?0:++selection
 if(!background)notice('正在获取 '+name+' …')
 try{
   const item=prepared?await prepared:await dailyRequest(name,force,background)
   if(background&&(generation!==watchGeneration||wasSaved&&!savedNames.includes(name)))return
   if(item?.name!==name||!Array.isArray(item.data)||!item.data.length)throw Error('返回的股票代码不匹配或日线为空')
   if(revalidate&&!savedNames.includes(name)&&stock.name!==name)return
   normalizeEx(item)
   item.status??=''
   item.localDaily=!!item.localDaily
   item.remote=true
   item.stale=!!item.stale
   item.fallback=!!item.fallback
   if(!chinaMarket){item.gapDates??=[];item.recovered??=0;item.gateway??=null}
   if(chinaMarket){item.gapDates??=null;item.checkedDaily??=false;item.forward=null;item.forceForward=force;item.missing??=null;item.restored??=0;item.retryFailed??=false;item.secondary??=0;item.provider??='东方财富'}
   const existing=stocks.find(x=>x.remote&&x.name===name)||((!background||revalidate)&&stock.remote&&stock.name===name?stock:null)
   if(existing&&background&&!revalidate&&!existing.localDaily)return
   if(existing&&!existing.localDaily&&item.localDaily)return
   if(existing&&((existing.fetched>item.fetched&&existing.fetched<=Date.now())||existing.data.at(-1)?.date>item.data.at(-1).date)){
     if(ticket===selection&&!background){choose(existing);notice('返回行情较旧，保留当前日线')}
     return false
   }
   if(existing&&!item.exCode){delete existing.exCode;delete existing.exDay}
   if(!item.localDaily)dailyCache.save(item)
   if(existing&&background){
     if(item.localDaily||!savedNames.includes(name)&&stock.name!==name||replay)return
     Object.assign(existing,item)
     if(stock===existing){
       if(chinaMarket&&preferForward)basis.value='close'
       chartSync(true)
       if(chinaMarket&&preferForward)applyForward(existing)
     }else watchFlush??=setTimeout(flushWatch,180)
     if(!repairOnly)globalThis.deskTools?.checkAlerts(existing)
     return
   }
   // Browsing a quote must not create a watchlist or cloud entry.
   if(!background&&!savedNames.includes(name)){
     if(ticket!==selection||replay)return
     const preview=existing?Object.assign(existing,item):item
     choose(preview,false)
     return !item.stale&&!item.status.includes('失败')
   }
   if(existing)Object.assign(existing,item)
   else {if(stocks.includes(demoStock))stocks.splice(stocks.indexOf(demoStock),1);stocks.push(background&&stock.remote&&stock.name===name?Object.assign(stock,item):item)}
   const current=(ticket===selection&&!background)||(background&&stock===demoStock&&selection===1)
   if(current){
     choose(existing||item,false)
     if(item.status.includes('失败'))notice('更新失败，正在显示旧缓存')
   }else if(background){watchFlush??=setTimeout(flushWatch,180)}else {renderList();subscribe()}
   if(!savedNames.includes(name))savedNames.push(name)
   globalThis.deskTools?.checkAlerts(existing||item)
   if(!background||current){remember();if(chinaMarket)queueSnapshot()}
   return current&&!item.stale&&!item.status.includes('失败')
 }catch(e){
   if(ticket===selection&&!background)notice(name+' · '+e.message)
 }
}
let composing=false
function hide(){
 generation++;clearTimeout(timer);hits.replaceChildren();hits.hidden=true
 query.setAttribute('aria-expanded','false')
 query.removeAttribute('aria-activedescendant')
 query.removeAttribute('data-navigated')
}
function highlightHit(index){
 const options=hits.querySelectorAll('button')
 if(!options.length)return
 const selected=options[(index+options.length)%options.length]
 for(const b of options)b.setAttribute('aria-selected',String(b===selected))
 query.setAttribute('aria-activedescendant',selected.id)
 selected.scrollIntoView({block:'nearest'})
}
query.setAttribute('role','combobox')
query.setAttribute('aria-controls','hits')
query.setAttribute('aria-autocomplete','list')
query.setAttribute('aria-expanded','false')
query.autocomplete='off'
hits.setAttribute('role','listbox')
 query.onblur=e=>{if(!hits.contains(e.relatedTarget))hide()}
 query.addEventListener('compositionstart',()=>{composing=true;hide()})
 query.addEventListener('compositionend',()=>{composing=false;query.oninput()})
if(chinaMarket){
 query.onfocus=async()=>{
   if(query.value.trim()){if(hits.hidden)query.oninput();return}
   const id=++generation
   try{
     const list=await api('search?q='+encodeURIComponent('指数'))
     if(id===generation&&document.activeElement===query&&!query.value)results(list)
   }catch{}
 }
}
if(!chinaMarket)query.onfocus=()=>{
 if(query.value.trim()){if(hits.hidden)query.oninput();return}
 if(globalThis.cryptoMarket)return globalThis.spotDesk?.suggest()
 const watch=stocks.filter(s=>s.remote).slice(0,10)
 if(watch.length)results(watch)
}
function openName(name){hide();query.value='';query.blur();load(name)}
function results(items){
 hits.replaceChildren()
 hits.hidden=false
 for(const item of items){
   const b=document.createElement('button')
   const code=document.createElement('strong')
   code.textContent=item.name
   if(chinaMarket){
     const [number,venue]=item.name.split('.')
     const label=document.createElement('span'),tag=document.createElement('small')
     code.textContent=number
     label.textContent=item.index?item.title:stripEx(item.title)
     actionBadge(label,stocks.find(s=>s.name===item.name)||item)
     tag.textContent=item.index?'指数':{SH:'沪市',SZ:'深市',BJ:'北交所'}[venue]
     b.id='cn-hit-'+number+(item.index?'-index':'');b.setAttribute('role','option');b.tabIndex=-1
     b.onmousedown=e=>e.preventDefault()
     b.append(label,code,tag)
   }else{
     b.id='us-hit-'+hits.childElementCount
     b.setAttribute('role','option');b.tabIndex=-1;b.onmousedown=e=>e.preventDefault()
     const label=document.createElement('span')
     label.textContent=item.title||item.venue||'';label.title=label.textContent
     b.append(code,label)
   }
   b.onclick=()=>openName(item.name)
   hits.append(b)
 }
 {
   query.setAttribute('aria-expanded','true')
   hits.scrollTop=0
   if(items.length)highlightHit(0)
 }
 if(!items.length)hits.textContent=chinaMarket?'未找到匹配的 A 股，试试简称或六位代码':'未找到匹配的美国上市股票或 ETF'
}
const codeFor=q=>chinaMarket?q.toUpperCase():aliases[q]||q.toUpperCase().replace('.','-')
query.oninput=e=>{
 hide()
 if(composing||e?.isComposing)return
 const q=query.value.trim()
 if(!q)return
 const id=generation,name=codeFor(q)
 const direct=!chinaMarket&&symbol.test(name)?[{name,title:'按代码打开'}]:[]
 if(direct.length)results(direct)
 const suggest=async()=>{
   try{
     const list=await api('search?q='+encodeURIComponent(aliases[q]||q))
     if(id===generation&&!query.dataset.navigated){const exact=list.find(x=>x.name===name);results(exact?[exact,...list.filter(x=>x!==exact)]:[...list,...direct])}
   }catch(e){if(id===generation&&!direct.length){hits.hidden=false;hits.textContent=e.message}}
 }
 timer=setTimeout(suggest,chinaMarket?100:320)
}
query.onkeydown=async e=>{
 if(composing||e.isComposing||e.keyCode===229)return
 if(e.key==='Escape'){hide();e.stopPropagation();return}
 if(['ArrowDown','ArrowUp'].includes(e.key)&&!hits.hidden&&hits.querySelector('button')){
   e.stopPropagation()
   query.dataset.navigated='1'
   e.preventDefault()
   const i=Array.from(hits.children).findIndex(b=>b.getAttribute('aria-selected')==='true')
   highlightHit(i+(e.key==='ArrowDown'?1:-1))
   return
 }

 if(e.key==='Enter'){
   const q=query.value.trim(),name=codeFor(q)
   if(!q||query.dataset.navigated)return hits.querySelector('[aria-selected=true]')?.click()
   if((useFutu&&symbol.test(name))||(!chinaMarket&&q===q.toUpperCase()&&symbol.test(name)&&name.length<=5)||aliases[q]||stocks.some(s=>s.remote&&s.name===name))return openName(name)
   const first=hits.querySelector('[aria-selected=true]')||hits.querySelector('button')
   if(first&&(chinaMarket||!i18n.source(first).includes('按代码打开')))return first.click()
   hide()
   const id=generation
   hits.hidden=false;hits.textContent='正在搜索…'
   let list=[]
   try{list=await api('search?q='+encodeURIComponent(q))}catch(err){
     if(chinaMarket){
       if(id===generation)hits.textContent=err.message
       return
     }
   }
   if(id!==generation)return
   if(list.length)return openName(list.find(s=>s.name===name)?.name||list[0].name)
   if(!chinaMarket&&symbol.test(name))return openName(name)
   results([])
 }
}
document.addEventListener('click',e=>{if(!e.target.closest('#finder'))hide()})
async function refreshQuality(){
 if(globalThis.cryptoMarket)return globalThis.spotDesk?.refresh();
 if(refreshingQuality||replay||wanted||!stock.remote)return
 const target=stock,period=mode
 refreshingQuality=true
 $('#qualityResult').textContent='正在重新获取…'
 updateQuality()
 try{
   if(chinaMarket)queueSnapshot()
   else if(retrying||!feed||feed.readyState===2){subscribed='';subscribe()}
   const ok=await (minuteMode()?requestMinutes(mode,true):load(stock.name,true))
   $('#qualityResult').textContent=target!==stock||period!==mode?'已切换图表':ok?'图表已更新':'未获取新数据，保留原图'
 }finally{
   refreshingQuality=false
   updateQuality()
 }
}
$('#qualityRetry').onclick=refreshQuality
$('#reload').onclick=refreshQuality
basis.onchange=()=>{
 if(!chinaMarket)return choose(stock)
 preferForward=basis.value==='adj'
 try{localStorage.setItem('wd.forward',preferForward?'yes':'no')}catch{}
 basis.value='close'
 if(preferForward)return applyForward(stock)
 notice('')
 chartSync(true)
}
if(!globalThis.cryptoMarket){
 const star=document.createElement('button')
 star.id='quoteStar';star.type='button';star.hidden=true
 $('#name').before(star)
 star.onclick=()=>{
   if(replay||!stock.remote)return
   const name=stock.name
   if(savedNames.includes(name)){
     savedNames=savedNames.filter(n=>n!==name)
     const i=stocks.indexOf(stock)
     if(i>=0)stocks.splice(i,1)
   }else{
     savedNames.push(name)
     if(stocks.includes(demoStock))stocks.splice(stocks.indexOf(demoStock),1)
     if(!stocks.some(s=>s.name===name))stocks.push(stock)
   }
   remember();syncFavorite();renderList();subscribe()
   if(chinaMarket)queueSnapshot()
 }
}
$('#remove').onclick=()=>{
 const i=stocks.indexOf(stock)
 if(i<0)return
 savedNames=savedNames.filter(n=>n!==stock.name)
 stocks.splice(i,1)
 if(!stocks.length&&!online)stocks.push(demoStock)
 choose(stocks[0]||demoStock);remember()
 if(stock===demoStock)$('#bootText').textContent='自选为空，请搜索股票代码或名称'
}
if(online&&!globalThis.cryptoMarket){
 const {queue}=startupWatch
 savedNames=startupWatch.initial
 startupWatch.initial=startupWatch.queue=null
 let starting=false,reconnect=false
 const boot=(text,retry=false)=>{
   $('#bootText').textContent=text
   $('#bootRetry').hidden=!retry
 }
 async function start(){
   if(starting){reconnect=true;return}
   if(!queue.length){boot('自选为空，请搜索股票代码或名称');return}
   starting=true
   const generation=watchGeneration
   const first=queue[0]
   boot(navigator.onLine?'正在载入 '+first+' …':'正在读取本地日线…')
   const prepared=new Map()
   const tasks=queue.slice(0,3).map((name,i)=>{
     const task=dailyRequest(name,false,i!==0).then(item=>{
       if(item?.name!==name||!item.data?.length)throw Error('日线不可用')
       return item
     })
     prepared.set(name,task)
     return task.then(item=>({name,item}))
   })
   const any=Promise.any(tasks).catch(()=>null)
   const primary=tasks[0].catch(()=>any)
   const local=dailyCache.read(first).then(item=>item?{name:first,item}:primary)
   const fallback=new Promise(resolve=>setTimeout(()=>resolve(any),700))
   const result=await Promise.race([primary,local,fallback])
   let update
   if(generation!==watchGeneration){starting=false;return}
   if(result&&selection===0&&stock===demoStock){
     const {name,item}=result
     await load(name,false,false,Promise.resolve(item))
     queue.splice(queue.indexOf(name),1)
     if(stock.remote)globalThis.deskTools?.restore()
     if(item.localDaily&&navigator.onLine)update=load(name,false,true,prepared.get(name),true)
   }
   if(!selection)selection++
   if(generation===watchGeneration)await loadBatch(queue,undefined,prepared)
   await update
   starting=false
   if(stock===demoStock)boot(navigator.onLine?'暂时无法获取行情':'当前离线，暂无可用日线缓存',true)
   if(reconnect){reconnect=false;recover()}
 }
 async function recover(){
   if(starting){reconnect=true;return}
   if(replay||!navigator.onLine)return
   const loaded=new Set(stocks.filter(s=>s.remote&&!s.localDaily&&!s.stale).map(s=>s.name))
   const missing=savedNames.filter(name=>!loaded.has(name))
   if(stock===demoStock){selection=0;queue.splice(0,queue.length,...missing);await start();return}
   const active=stock
   if(active.remote){lastResume=Date.now();await load(active.name,false,true,dailyRequest(active.name,true,false),true)}
   const remaining=new Set(savedNames)
   await loadBatch(missing.filter(n=>n!==active.name&&remaining.has(n)))
 }
 $('#bootRetry').onclick=()=>{if(navigator.onLine)recover();else boot('网络离线，连接后将自动重试',true)}
 let awaySince=0,resumeTimer,networkBack=false,lastStreamReset=0
 function pausePhone(){
   pauseIdleStream()
   clearTimeout(resumeTimer)
   if(mobileResumeEnabled()&&!awaySince)awaySince=Date.now()
 }
 function resumePhone(attempt=0){
   if(!mobileResumeEnabled()||document.hidden||!navigator.onLine)return
   clearTimeout(resumeTimer)
   resumeTimer=setTimeout(()=>{
     if(!mobileResumeEnabled()||document.hidden||!navigator.onLine||replay)return
     if(drag||touchPts.size||wanted){
       if(attempt<40)resumePhone(attempt+1)
       return
     }
     const now=Date.now(),longPause=awaySince&&now-awaySince>=60000
     const reconnecting=networkBack,wasAsleep=streamAsleep
     networkBack=false;awaySince=0
     if(streamAsleep)subscribe()
     if(starting){if(reconnecting)reconnect=true;return}
     if(stock.remote){
       if(chinaMarket){retrySnapshotAt=0;queueSnapshot()}
       else if(!wasAsleep&&(longPause||reconnecting||feed?.readyState===2)&&now-lastStreamReset>5000){
         lastStreamReset=now;subscribed='';subscribe()
       }
       catchUp()
     }
     updateQuality()
     if(reconnecting||stock===demoStock){recover();return}
     if(stock.remote&&!minuteMode()&&now-lastResume>=30000&&
        (stock.stale||stock.localDaily||now-stock.fetched>=60000)){
       lastResume=now
       const active=stock
       load(active.name,false,true,dailyRequest(active.name,true,false),true)
     }
   },450)
 }
 window.addEventListener('online',()=>{
   if(!mobileResumeEnabled())return recover()
   networkBack=true;resumePhone()
 })
 window.addEventListener('offline',pausePhone)
 window.addEventListener('pagehide',pausePhone)
 window.addEventListener('pageshow',e=>{if(e.persisted)resumePhone()})
 document.addEventListener('visibilitychange',()=>document.hidden?pausePhone():resumePhone())
 if(window.watchDeskWindows&&window.chrome?.webview){
   let wakeTimer,wakePending=false,lastWake=0
   function resumeQuotes(){
     if(!wakePending||!quotesVisible()||!navigator.onLine)return
     clearTimeout(wakeTimer)
     wakeTimer=setTimeout(()=>{
       if(!quotesVisible()||!navigator.onLine)return
       wakePending=false
       if(replay||Date.now()-lastWake<10000)return
       lastWake=Date.now()
       if(starting){reconnect=true;return}
       if(chinaMarket){retrySnapshotAt=0;queueSnapshot()}
       else{subscribed='';subscribe()}
       if(minuteMode())catchUp()
       else if(!wanted&&stock.remote&&Date.now()-lastResume>=10000){
         lastResume=Date.now()
         const active=stock
         load(active.name,false,true,dailyRequest(active.name,true,false),true)
       }
     },900)
   }
   window.chrome.webview.addEventListener('message',e=>{
     if(e.data==='deskpop:wake'){wakePending=true;resumeQuotes()}
   })
   document.addEventListener('visibilitychange',resumeQuotes)
   window.addEventListener('online',resumeQuotes)
 }
 // Resume the selected daily chart after sleep without refreshing the whole watchlist.
 let lastResume=0
 document.addEventListener('visibilitychange',()=>{
   if(mobileResumeEnabled()||document.hidden||starting||replay||!navigator.onLine||!stock.remote||minuteMode()||wanted)return
   const now=Date.now()
   if(now-lastResume<30000||(!stock.stale&&!stock.localDaily&&now-stock.fetched<300000))return
   lastResume=now
   const active=stock
   load(active.name,false,true,dailyRequest(active.name,true,false),true)
 })
 if(chinaMarket){
   function pollCN(includeViews){
     if(!quotesVisible()||replay||!navigator.onLine)return
     const trading=cnTradingWindow()
     if((stock.remote||globalThis.positionRisk?.names().length||globalThis.planAlerts?.active().length||globalThis.paperDesk?.names().length)&&!snapshotBusy&&Date.now()>=retrySnapshotAt&&(trading||snapshotFailed&&snapshotFailures<4))queueSnapshot()
     if(!trading)return
     if(includeViews)globalThis.cnView?.poll()
   }
   setInterval(()=>{
     if(!document.hidden&&!replay&&stock.remote&&ticks.has(stock.name))showSnapshotTime(ticks.get(stock.name))
   },1000)
   let includeViews=false
   let powerRound=0
   setInterval(()=>{
     if(savingPower()&&++powerRound%3&&!globalThis.deskTools?.livePrices().length&&!globalThis.positionRisk?.names().length&&!globalThis.planAlerts?.active().length&&!globalThis.paperDesk?.names().length)return
     pollCN(includeViews=!includeViews)
   },5000)
   document.addEventListener('visibilitychange',()=>{if(!mobileResumeEnabled())pollCN(true)})
   window.addEventListener('online',()=>{if(!mobileResumeEnabled())pollCN(true)})
 }
 window.addEventListener("DOMContentLoaded",()=>start().finally(()=>globalThis.deskTools?.restore()))
}else if(!globalThis.cryptoMarket){
 query.disabled=true
 query.placeholder='运行 Start-WatchDesk.cmd 启用搜索'
 notice('离线模式 · 运行 Start-WatchDesk.cmd 获取美股历史行情')
}
details()

// Shared by the sidebar and market center. Never substitute daily candles.
const observeDayTrend=(()=>{
 if(typeof IntersectionObserver==='undefined')return ()=>{}
 const visible=new Set(),cache=new Map(),pending=new Set()
 let version=0
 function release(slot){
   observer.unobserve(slot)
   visible.delete(slot)
   visibleWatch.delete(slot)
   slot.dayTrend=null
 }
 const observer=new IntersectionObserver(entries=>{
   for(const {target,isIntersecting} of entries){
     if(!target.dayTrend)continue
     if(!target.isConnected){release(target);continue}
     if(isIntersecting){
       visible.add(target)
       if(target.closest('#list'))visibleWatch.add(target)
     }else{
       visible.delete(target)
       visibleWatch.delete(target)
     }
   }
   update()
 })
 async function read(name,day){
   if(globalThis.cryptoMarket)return globalThis.spotDesk?.trend(name)??[]
   const result=await api((chinaMarket?'trend':'minutes')+'?q='+encodeURIComponent(name))
   if(result.name!==name)return []
   const regular=chinaMarket?[]:market.intraday(result,1,false)
   const latest=regular.findLast(r=>r.date.slice(0,10)<=day)?.date.slice(0,10)
   const rows=chinaMarket
     ?result.day===day?result.points.map(p=>({date:day+' '+p.time,c:p.price,prev:result.prev})):[]
     :regular.filter(r=>r.date.slice(0,10)===latest)
   // Use exchange time, never the number of samples received so far.
   const session=!chinaMarket&&result.periods.find(p=>p.session==='regular'&&rows[0]?.t>=p.start&&rows[0].t<p.end)
   return rows.filter(r=>Number.isFinite(r.c)&&r.c>0).map(r=>{
     const [h,m]=r.date.slice(11,16).split(':').map(Number)
     const minute=h*60+m
     const fraction=chinaMarket?(minute-570-(minute>=780?90:0))/240
       :session?(r.t+60-session.start)/(session.end-session.start):(minute-570+1)/390
     return {...r,stale:!!result.stale,closeET:session?etStamp(session.end*1000).slice(11,16):"16:00",fraction:Math.max(0,Math.min(1,fraction))}
   })
 }
 function update(){
   if(document.hidden||!visible.size)return
   const day=globalThis.cryptoMarket?new Date().toISOString().slice(0,10):etStamp(Date.now()).slice(0,10)
   const low=savingPower(),matrixOpen=document.getElementById("miniMatrix")?.open
   for(const slot of visible){
     if(!slot.isConnected){release(slot);continue}
     if(matrixOpen&&!slot.closest("#mmGrid"))continue
     const {name,paint}=slot.dayTrend
     const hit=cache.get(name)
     if(slot.drawn!==hit?.version||slot.day!==day){
       slot.drawn=hit?.version;slot.day=day
       const rows=hit?.day===day?hit.rows:[]
       slot.setAttribute('title',rows.length>1?(globalThis.cryptoMarket?'UTC · ':chinaMarket?'当日分时 · ':'常规分时 · 美东时间 ')+rows.at(-1).date:'暂无分时')
       paint(rows)
     }
     if(!online||pending.size>=(low?1:3)||pending.has(name)||hit?.day===day&&Date.now()-hit.time<(low?180000:60000))continue
     pending.add(name)
     read(name,day).catch(()=>hit?.day===day?hit.rows.map(r=>({...r,stale:true})):[]).then(rows=>{
       cache.delete(name)
       cache.set(name,{day,time:Date.now(),rows,version:++version})
       if(cache.size>256)cache.delete(cache.keys().next().value)
       pending.delete(name)
       update()
     })
   }
 }
 let trendTimer
 function scheduleTrends(){
   clearTimeout(trendTimer)
   if(document.hidden)return
   update()
   trendTimer=setTimeout(scheduleTrends,savingPower()?45000:15000)
 }
 document.addEventListener('visibilitychange',scheduleTrends)
 window.addEventListener('pageshow',scheduleTrends)
 window.addEventListener('pagehide',()=>clearTimeout(trendTimer))
 trendTimer=setTimeout(scheduleTrends,15000)
 function observe(slot,name,paint){
   if(slot.dayTrend)release(slot)
   slot.day=null
   slot.dayTrend={name,paint}
   observer.observe(slot)
 }
 observe.refresh=slot=>{
   const name=slot.dayTrend?.name
   if(!name||pending.has(name))return
   const hit=cache.get(name)
   if(hit)hit.time=0
   update()
 }
 observe.release=release
 return observe
})()
