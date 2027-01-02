;(function(){
const account=typeof module!=='undefined'?require('./journal').account:globalThis.journalAccount
const round=n=>Math.round(n*1e6)/1e6
const coinStep=1e-8
const quantityOK=(n,spot)=>Number.isFinite(n)&&n>0&&(spot?n<=9e7&&+n.toFixed(8)===n:Number.isSafeInteger(n)&&n<=1e9)
const settle=(s,n)=>s.spot?+n.toFixed(12):round(n)
function ledger(state,cn){
 const book=account(state.fills,cn,!!state.spot)
 let cash=state.seed,locked=0,realized=0
 const available=new Map(book.positions.map(p=>[p.name,p.qty]))
 for(const t of book.events){
   cash=settle(state,cash+(t.side==='buy'?-1:1)*t.qty*t.price-t.fee)
   realized+=t.pnl||0
 }
 for(const o of state.orders)if(o.status==='pending'){
   if(o.side==='buy')locked=settle(state,locked+o.limit*o.qty+o.fee)
   else available.set(o.name,settle(state,(available.get(o.name)||0)-o.qty))
 }
 return {cash,free:settle(state,cash-locked),available,realized,book}
}
function validateBackup(s,cn,venue,unit){
 if(venue?(!s.spot||s.spot!==venue||s.unit!==unit):s.spot)throw Error()
 const validRates=r=>r&&[r.rate,r.min,r.tax].every(n=>Number.isFinite(n)&&n>=0)
 const symbol=venue?/^[\p{L}\p{N}._-]{1,37}USD$/u:cn?/^(?:(?:60|68)\d{4}\.SH|(?:00|30)\d{4}\.SZ|92\d{4}\.BJ)$/:/^[A-Z][A-Z0-9]{0,8}(-[A-Z]{1,2})?$/
 if(!Number.isFinite(s.seed)||s.seed<=0||!Array.isArray(s.fills)||!Array.isArray(s.orders)||Object.hasOwn(s,'__proto__'))throw Error()
 if(s.rules!=null&&!validRates(s.rules))throw Error()
 if(venue&&(s.rules?.t1||s.rules?.lots||s.fills.some(f=>!symbol.test(f.name)||!quantityOK(f.qty,true)||f.qty*f.price<1e-8)))throw Error()
 for(const [i,o] of s.orders.entries()){
   if(o.id!==i||!['pending','filled','cancelled'].includes(o.status)||!['buy','sell'].includes(o.side)||
     typeof o.name!=='string'||!symbol.test(o.name)||!quantityOK(o.qty,venue)||!Number.isFinite(o.fee)||o.fee<0)throw Error()
   if(o.rates!=null&&!validRates(o.rates))throw Error()
   if(o.trigger&&(!Object.hasOwn(triggers,o.trigger)||!validRates(o.rates)))throw Error()
   if(o.trigger==='exit'&&(o.side!=='sell'||!(o.tp>0||o.sl>0)))throw Error()
   if(o.status!=='pending')continue
   if(!Number.isFinite(o.limit)||o.limit<=0||o.type!=='limit'||!Number.isFinite(o.created))throw Error()
   if(typeof o.time!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(o.time)||new Date(o.time+'Z').toISOString().slice(0,16)!==o.time)throw Error()
   if(o.relative&&![o.relative.tp,o.relative.sl].every(n=>Number.isFinite(n)&&n>=0))throw Error()
   if([o.tp,o.sl,o.trail].some(n=>n!=null&&(!Number.isFinite(n)||n<0))||o.trail>99)throw Error()
 }
 const a=ledger(s,cn)
 if(!Number.isFinite(a.free)||a.free<0||[...a.available.values()].some(n=>n<0))throw Error()
}
function validateTransfer(value,cn,market='',key=''){
 if(!market.startsWith('crypto:'))return validateBackup(value,cn)
 const venue=market.slice(7),unit=key.split('.').at(-1)
 if(!['binance','coinbase','kraken'].includes(venue)||unit!=='USD')throw Error()
 validateBackup(value,false,venue,unit)
}
function fresh(t,ms){
 return t&&(!t.unit||t.expires==null||ms<t.expires)&&!t.noTrades&&Number.isFinite(t.time)&&ms>=t.time&&ms-t.time<=90000&&Number.isFinite(t.price)&&t.price>0?t.price:null
}
function fees(amount,side,r){
 const fee=Math.max(r.min,amount*r.rate/10000)+(side==='sell'?amount*r.tax/100:0)
 return r.spot?+fee.toFixed(12):Math.round(fee*100)/100
}
function maxBuy(cash,price,r,step){
 if(!(price>0))return 0
 let lo=0,hi=Math.floor(Math.min(step<1?9e7:1e9,cash/price)/step)
 while(lo<hi){
   const mid=lo+Math.ceil((hi-lo)/2),v=mid*price*step
   if((step<1?v+fees(v,'buy',r):round(v+fees(v,'buy',r)))<=cash)lo=mid
   else hi=mid-1
 }
 return step<1?+(lo*step).toFixed(8):lo*step
}
function frozenShares(events,position,day){
 return Math.min(position.qty,events.filter(t=>t.side==='buy'&&t.name===position.name&&t.time.slice(0,10)===day).reduce((s,t)=>s+t.qty,0))
}
// Only exits attached to today's buys overlap the T+1 lock.
function sellable(s,a,p,day,t1,frozen=frozenShares(a.book.events,p,day)){
 const free=a.available.get(p.name)||0
 if(!t1)return Math.max(0,free)
 const attached=s.orders.filter(o=>o.name===p.name&&o.status==='pending'&&o.trigger==='exit'&&!o.existing&&o.time.startsWith(day)).reduce((sum,o)=>sum+o.qty,0)
 return Math.max(0,free-Math.max(0,frozen-attached))
}
function protectPosition(s,cn,name,qty,tp,sl,rates,created,time,trail=0){
 if(!Number.isFinite(trail)||trail<0||trail>99||trail&&!sl)throw Error('移动止损需设置初始止损价并填写有效回撤比例')
 const a=ledger(s,cn),p=a.book.positions.find(p=>p.name===name)
 if(!p||!quantityOK(qty,s.spot)||qty>sellable(s,a,p,time.slice(0,10),rates.t1))throw Error('请检查可卖股数、T+1 冻结及其他挂单')
 if(![tp,sl].every(n=>Number.isFinite(n)&&n>=0)||!(tp||sl))throw Error('请至少填写一个有效的保护价')
 if(tp&&sl&&tp<=sl)throw Error('止盈价必须高于止损价')
 return submit(s,cn,{id:s.orders.length,name,qty,tp,sl,trail,rates,created,time,existing:true,trigger:'exit',side:'sell',type:'limit',limit:tp||sl,fee:0,tag:'持仓保护'},null,'')
}
function compareNav(series,bars){
 const first=series[0]?.[1]
 if(!(first>0))return []
 let i=-1,base
 return series.map(([date,v],index)=>{
   while(i+1<bars.length&&bars[i+1].date<=date)i++
   const close=date<=bars.at(-1)?.date?bars[i]?.c:null
   if(!index)base=close
   return [date,v/first,base>0&&close>0?close/base:null]
 })
}
function review(events,nav,start,end,seed){
 const groups=new Map()
 let win=0,loss=0,count=0,profit=0,lost=0,fees=0,basis=0,fills=0
 for(const t of events){
   const day=t.time.slice(0,10)
   if(day<start||day>end)continue
   fills++;fees+=t.fee
   if(t.side!=='sell')continue
   count++;basis+=t.basis
   const g=groups.get(t.name)||{name:t.name,count:0,pnl:0,basis:0}
   g.count++;g.pnl=round(g.pnl+t.pnl);g.basis+=t.basis;groups.set(t.name,g)
   const pnl=round(t.pnl)
   if(pnl>0){win++;profit+=pnl}
   if(pnl<0){loss++;lost-=pnl}
 }
 const series=Object.entries(nav||{}).filter(([d,v])=>d>=start&&d<=end&&Number.isFinite(v)&&v>=0).sort(([a],[b])=>a.localeCompare(b))
 let peak=seed||0,drawdown=null,peakDay=seed?'初始资金':'',from='',to=''
 for(const [d,v] of series){
   if(v>peak){peak=v;peakDay=d}
   if(!peak)continue
   const drop=1-v/peak
   if(drop>(drawdown||0)){drawdown=drop;from=peakDay;to=d}
   else if(drawdown===null&&(seed||d!==series[0][0]))drawdown=0
 }
 return {win,loss,count,fees,basis,fills,pnl:round(profit-lost),ratio:win&&loss?(profit/win)/(lost/loss):null,
   groups:[...groups.values()].sort((a,b)=>b.pnl-a.pnl),series,drawdown,from,to}
}
function execute(s,o,price,time,stamp){
 if(o.rates)o.fee=fees(price*o.qty,o.side,o.rates)
 o.status='filled';o.price=price
 if(o.relative){
   o.tp=o.relative.tp?+(price*(1+o.relative.tp/100)).toFixed(s.spot?14:2):0
   o.sl=o.relative.sl?+(price*(1-o.relative.sl/100)).toFixed(s.spot?14:2):0
 }
 if(o.side==='buy'&&o.protect&&(o.tp||o.sl)){
   s.orders.push({id:s.orders.length,type:'limit',side:'sell',trigger:'exit',parent:o.id,name:o.name,qty:o.qty,
     tp:o.tp,sl:o.sl,limit:o.tp||o.sl,fee:0,rates:o.rates,tag:o.tag,time,created:o.executedAt||o.created,status:'pending'})
 }
 s.fills.push({name:o.name,time,side:o.side,price,qty:o.qty,fee:o.fee,tag:o.tag,note:(o.reason||({daily:'日线练习',limit:'限价成交',market:'最新报价'})[o.type])+' · '+stamp})
}
const triggers={ge:'价格 ≥',le:'价格 ≤',gold:'MA5 上穿 MA20',dead:'MA5 下穿 MA20',exit:'止盈止损'}
function crossAt(bars,day,price){
 const prev=(bars||[]).filter(b=>b.date<day).slice(-20).map(b=>b.c)
 if(prev.length<20)return ''
 const diff=a=>4*a.slice(-5).reduce((s,v)=>s+v,0)-a.reduce((s,v)=>s+v,0)
 const before=diff(prev),after=diff([...prev.slice(1),price])
 return before<=0&&after>0?'gold':before>=0&&after<0?'dead':''
}
function match(state,ticks,ms,time,stamp,history=()=>[]){
 let changed=false
 for(const o of state.orders.slice()){
   if(o.status!=='pending')continue
   const t=ticks.get(o.name),price=fresh(t,ms)
   if(price==null||state.spot&&(t.unit!==state.unit||t.venue!==state.spot||o.qty*price<1e-8)||t.time<o.created||time<o.time)continue
   const k=o.trigger,day=time.slice(0,10)
   if(k&&t.time<=o.created)continue
   if(k==='exit'&&!o.existing&&o.rates?.t1&&(day<=o.time.slice(0,10)||stamp(t).slice(0,10)<=o.time.slice(0,10)))continue
   const reason=k==='exit'?(o.tp&&price>=o.tp?'止盈':o.sl&&price<=o.sl?'止损':''):
     k==='ge'?price>=o.limit&&'价格达到上限':k==='le'?price<=o.limit&&'价格达到下限':
     k?crossAt(history(o.name),day,price)===k&&triggers[k]:o.side==='buy'?price<=o.limit:price>=o.limit
   if(!reason&&k==='exit'&&o.trail>0&&o.trail<=99&&o.sl){
     const next=state.spot?+(price*(1-o.trail/100)).toFixed(14):Math.floor(price*(100-o.trail)+1e-8)/100
     if(next>o.sl&&next<price){o.sl=next;changed=true}
   }
   if(reason){
     if(k){
       const value=price*o.qty,fee=fees(value,o.side,o.rates)
       if(o.side==='buy' ? settle(state,value+fee)>settle(state,ledger(state,/\.(SH|SZ|BJ)$/.test(o.name)).free+o.limit*o.qty+o.fee) : value<fee)continue
       o.reason=reason
     }
     o.executedAt=ms
     execute(state,o,price,time,stamp(t));changed=true
   }
 }
 return changed
}
function submit(state,cn,o,price,stamp){
 const {free,available}=ledger(state,cn)
 const limit=o.type==='limit',v=limit?o.limit:price
 if(!['buy','sell'].includes(o.side)||!['market','daily','limit'].includes(o.type))throw Error('委托无效')
 if(!Number.isFinite(v)||v<=0)throw Error(limit?'请输入有效限价':'暂无有效价格')
 if(!quantityOK(o.qty,state.spot)||state.spot&&o.qty*v<1e-8||!Number.isFinite(o.fee)||o.fee<0||o.fee>1e9)throw Error('请检查数量和费用')
 if(o.side==='sell'&&o.qty>(available.get(o.name)||0))throw Error('可卖数量不足，请检查持仓和待成交委托')
 if(o.side==='buy'&&settle(state,o.qty*v+o.fee)>free)throw Error('可用模拟资金不足')
 if(o.side==='sell'&&o.qty*v<o.fee)throw Error('卖出金额低于费用')
 const order={...o,status:'pending'}
 state.orders.push(order)
 if(!limit||!o.trigger&&price!=null&&(o.side==='buy'?price<=v:price>=v))execute(state,order,price,o.time,stamp)
 return order.status
}
if(typeof module!=='undefined'){module.exports={validateTransfer,validateBackup,compareNav,protectPosition,sellable,review,crossAt,frozenShares,fees,maxBuy,ledger,fresh,match,submit};return}
globalThis.validatePaperTransfer=(s,cn=chinaMarket,market,key)=>{validateTransfer(s,cn,market,key);return true}
const picker=$('#ptSlot'),slotKey='watchdesk.paper.slot'
const slot=['2','3'].includes(localStorage.getItem(slotKey))?localStorage.getItem(slotKey):'1'
picker.value=slot
picker.onchange=()=>{
 if(!confirm('切换将刷新页面，未保存的编辑会丢失。本页仅撮合所选模拟账户的委托，继续吗？')){picker.value=slot;return}
 localStorage.setItem(slotKey,picker.value);location.reload()
}
const cn=chinaMarket,spot=!!globalThis.cryptoMarket,baseKey='watchdesk.paper.v1'+(slot==='1'?'':'.'+slot),msg=$('#ptToast')
const unit=cn?'CNY':'USD',key=spot?baseKey+'.'+unit:baseKey
const identity=()=>spot?{spot:spotVenue,unit}:{}
const digits=spot?14:2
const budget=$('#ptBudget')
const coinQty=()=>spot?0.01:rules().lots?100:1
const asset=n=>spot?' '+(globalThis.spotDesk?.asset(n)?.base||n):' 股'
const utc=ms=>new Date(ms).toISOString().slice(0,19).replace('T',' ')

const fmt=n=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:spot?12:6})
const local=ms=>(spot?utc(ms):etStamp(ms)).slice(0,16).replace(' ','T')
const stamp=t=>spot?utc(t.time)+' UTC':etStamp(t.time)
const node=(tag,t)=>{const el=document.createElement(tag);el.textContent=t;return el}
let state,view='hold',version,busy=false
function read(){
 const raw=localStorage.getItem(key)
 if(state&&version===raw)return
 const data=JSON.parse(raw||JSON.stringify({...identity(),seed:cn?500000:100000,fills:[],orders:[]}))
 if(spot)validateBackup(data,false,spotVenue,unit)
 else ledger(data,cn)
 state=data;version=raw
}
function change(fn){
 if(version!==localStorage.getItem(key))throw Error('账户已变更，请重新打开模拟盘')
 const next=structuredClone(state)
 const result=fn(next)
 if(result===false)return false
 if(spot)validateBackup(next,false,spotVenue,unit)
 else ledger(next,cn)
 const json=JSON.stringify(next)
 localStorage.setItem(key,json)
 version=json;state=next
 return result
}
function names(){
 return [...new Set((state?.orders||[]).filter(o=>o.status==='pending').map(o=>o.name))]
}
function sync(){
 if(spot)return
 if(cn){if(online&&names().length)queueSnapshot()}
 else subscribe()
}
function quote(name,daily=false){
 const tick=ticks.get(name),price=spot&&(tick?.unit!==unit||tick?.venue!==spotVenue)?null:fresh(tick,Date.now())
 if(!daily)return {price,source:price?stamp(tick):'等待有效报价'}
 const item=[stock,...stocks].find(s=>s.remote&&(!spot||s.quote===unit)&&!s.index&&s.name===name)
 const bar=item?.data.at(-1)
 return {price:bar?.c,source:bar?bar.date+' 日线'+(item.stale?' · 旧缓存':''):'请先加载该股日线'}
}
const panel=$('#paperAccount'),dock=$('#paperDock'),ticketPane=$('#ticket'),price=$('#ptPrice'),qty=$('#ptQty')
const defaults={spot,rate:spot?10:cn?2.5:0,min:cn?5:0,tax:cn?.05:0,t1:cn,lots:cn}
const rules=()=>spot?{...defaults,...state.rules,spot:true,t1:false,lots:false}:state.rules||defaults
const today=()=>local(Date.now()).slice(0,10)
const money=n=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:spot?10:2})
const cur=cn?'¥':'$'
const cashFmt=n=>n==null?'—':cur+money(n)
const intFmt=n=>Number.isFinite(n)?spot?n.toLocaleString('en-US',{maximumFractionDigits:8}):Math.round(n).toLocaleString('en-US'):'—'
const fmtPrice=v=>Number.isFinite(v)&&v>0?spot?String(v):v.toFixed(2):''
const pct=n=>n==null?'—':(n*100).toFixed(2)+'%'
const button=(title,click)=>{const b=node('button',title);b.onclick=click;return b}
const pressed=(id,on)=>$('#'+id).setAttribute('aria-pressed',String(on))
let enabled=false,side='buy',marketOrder=false,name='',marks=true,toastTimer,benchmark=[],lastFrame='',points=[]
let dailyMode=false
const daily=()=>dailyMode
const getItem=n=>[stock,...stocks].find(s=>s.remote&&s.name===n)
function toast(str){
 $('#ptToast').textContent=str;clearTimeout(toastTimer)
 toastTimer=setTimeout(()=>$('#ptToast').textContent='',3000)
}
function profitLabel(value,basis){
 const el=node('span','—')
 if(!Number.isFinite(value))return el
 const gain=spot?value:round(value),sign=gain>0?'+':''
 const rate=basis>0?gain/basis*100:null
 const percent=rate==null?'—':sign+rate.toFixed(rate&&Math.abs(rate)<.01?3:2)+'%'
 el.textContent=sign+money(gain)+' ('+percent+')'
 if(gain)el.style.color=contrast(gain>0?up:down)
 return el
}
function accountView(){
 const a=ledger(state,cn)
 const day=today()
 let value=0,complete=true
 a.positions=a.book.positions.map(p=>{
   const q=quote(p.name),v=q.price||quote(p.name,true).price
   const amount=v?p.qty*v:null
   if(amount==null)complete=false
   value+=amount||0
   const frozen=rules().t1?frozenShares(a.book.events,p,day):0
   return {...p,amount,v,frozen,free:sellable(state,a,p,day,rules().t1,frozen)}
 })
 a.total=complete?value+a.cash:null
 return a
}
function activate(on){
 enabled=on;document.body.classList.toggle('ptActive',on)
 pressed('paperOpen',on)
 if(on){
   if(document.body.classList.contains('sideOff'))$('#sideToggle').click()
   tab(true);selectStock()
   queueMicrotask(()=>{if(enabled)dock.dispatchEvent(new Event('paperactivated'))})
 }
 render();scheduleDraw()
}
function tab(order){
 document.body.classList.toggle('ptOrder',order)
 pressed('ptWatch',!order);pressed('ptTrade',order)
 if(order)ticketPane.scrollTop=0
}
function selectStock(){
 budget.value=''
 name=stock.name
 price.value=fmtPrice(quote(name).price||quote(name,true).price)
 qty.value=coinQty()
 $('#ptTrigger').value='';$('#ptAuto').checked=false;$('#ptAttach').checked=false
 $('#ptTp').value=$('#ptSl').value=$('#ptTag').value=''
 side='buy';marketOrder=false;dailyMode=false
}
function ticket(n,d,v,amount){
 if(replay)return
 const item=getItem(n)
 if(spot&&stock.name!==n){spotDesk.select(n)?.then(()=>{if(stock.name===n)ticket(n,d,v,amount)});return}
 if(!item||item.index){toast('请先搜索并加载 '+n);return}
 if(item!==stock){
   $('#calendarPeriods [data-mode="D"]').click()
   choose(item)
 }
 if(!enabled)activate(true)
 if(document.body.classList.contains('sideOff'))$('#sideToggle').click()
 tab(true)
 if(name!==n)selectStock()
 if(v!=null)dailyMode=false
 $('#ptTrigger').value=''
 side=d;marketOrder=daily()
 price.value=fmtPrice(v??quote(n).price??quote(n,true).price)
 budget.value='';qty.value=amount??coinQty()
 ticketPane.scrollTop=0
 render();flash()
}
function flash(){price.animate([{boxShadow:'0 0 0 2px var(--accent-ui)'},{boxShadow:'none'}],650)}
function setPrice(v){if(!v)return;dailyMode=false;marketOrder=false;price.value=fmtPrice(v);flash();preview()}
function calculate(a){
 const buying=side==='buy',r=rules(),t=ticks.get(name),pos=a.positions.find(p=>p.name===name)
 const q=quote(name,daily()),v=marketOrder?q.price:price.valueAsNumber
 const byCash=spot&&buying&&budget.value!==''
 const n=byCash?maxBuy(Math.max(0,budget.valueAsNumber||0),v,r,coinStep):qty.valueAsNumber
 const step=spot?coinStep:buying&&r.lots?100:1
 const maximum=buying?maxBuy(a.free,v,r,step):pos?.free||0
 const amount=v>0&&n>0?v*n:0,fee=amount>0?fees(amount,side,r):0
 const attach=buying&&$('#ptAttach').checked
 const percent=$('#ptUnit').value==='pct'
 const level=(id,d)=>{const x=+$(id).value;return !attach||!x?0:percent?+(v*(1+d*x/100)).toFixed(digits):x}
 const tp=level('#ptTp',1),sl=level('#ptSl',-1)
 const caps=cn&&t?.upper&&stamp(t).slice(0,10)===today()?t:null
 let error=''
 if(!stock.remote||stock.index||name!==stock.name||spot&&(!stock.spot||stock.quote!==unit))error='请选择可交易个股'
 else if(replay)error='回放中暂停模拟交易'
 else if(!buying&&!maximum)error=state.orders.some(o=>o.name===name&&o.status==='pending'&&o.trigger==='exit')?'保护单锁仓，请先到委托页撤单':pos?.frozen?'T+1 冻结，今日无可卖股份':pos?'可卖数量已被委托冻结':'暂无持仓，无法卖出'
 else if(!v||v<=0)error=daily()?'请先加载该股日线':marketOrder?spot?'等待有效报价':'暂无有效报价，可选择日线练习':'请输入有效委托价'
 else if(!marketOrder&&caps&&(v>caps.upper||v<caps.lower))error='委托价格超出涨跌停范围'
 else if(byCash&&(!budget.validity.valid||!n||amount+fee>budget.valueAsNumber+1e-10))error='请检查美元预算与费用'
 else if(!quantityOK(n,spot))error=spot?'数量须为正数，最多 8 位小数':'请输入正整数股数'
 else if(spot&&amount<1e-8)error='模拟金额过小'
 else if(!spot&&n%step)error='买入数量应为 100 股的整数倍'
 else if(n>maximum)error=buying?'可用资金不足':'超过可卖数量'
 else if(!buying&&fee>amount)error='费用超过卖出金额'
 else if(attach&&percent&&(+$('#ptSl').value>=100||+$('#ptSl').value<0||+$('#ptTp').value<0))error='请填写正数幅度，止损小于 100%'
 else if(attach&&(!tp&&!sl||tp&&tp<=v||sl&&(sl<0||sl>=v)))error='止盈应高于买价，止损应低于买价'
 return {buying,t,q,v,n,maximum,amount,step,fee,tp,sl,error,caps,pos}
}
function preview(a=accountView()){
 if(!enabled)return
 if(name!==stock.name)selectStock()
 const {buying,t,q,v,n,maximum,amount,step,fee,error,caps,pos}=calculate(a)
 if(spot){
   $('#ptBudgetRow').hidden=!buying
   if(buying&&budget.value!=='')qty.value=n||''
 }
 const buy=contrast(up),sell=contrast(down)
 for(const [k,c] of [['buy',buy],['sell',sell]]){
   document.body.style.setProperty('--paper-'+k,c)
   document.body.style.setProperty('--pt-'+k+'-ink',priceInk(c))
 }
 $('#ptName').textContent=stock.title||name;$('#ptCode').textContent=spot?[stock.venue,unit].filter(Boolean).join(' · '):name
 const lastPx=q.price||quote(name,true).price,prevPx=t?.prev||stock.data.at(-2)?.c
 $('#ptLast').textContent=money(lastPx)
 $('#ptLast').style.color=prevPx&&lastPx&&lastPx!==prevPx?contrast(lastPx>prevPx?up:down):'var(--subtle-ui)'
 $('#ptStamp').textContent=daily()?q.source:q.price?q.source.slice(5):t?.book&&t?.time?'盘口快照 · '+stamp(t).slice(5):'日线参考 · 等待报价'
 pressed('ptBuy',buying);pressed('ptSell',!buying);pressed('ptLimit',!marketOrder);pressed('ptMarket',marketOrder&&!daily());pressed('ptDaily',daily())
 $('#ptPriceLabel').textContent=daily()?'日线收盘价':marketOrder?'最新报价':'委托价'
 $('#ptNow').hidden=marketOrder
 $('#ptCaps').hidden=!caps||marketOrder
 if(caps){$('#ptLower').textContent='跌停 '+money(caps.lower);$('#ptUpper').textContent='涨停 '+money(caps.upper)}
 $('#ptNow').disabled=!q.price
 price.disabled=marketOrder
 for(const el of document.querySelectorAll('#ticket [data-step]'))el.disabled=marketOrder
 if(marketOrder)price.value=fmtPrice(q.price)
 $('#ptHint').textContent=daily()?'按所示日线收盘价练习，成交时间记为当前市场时间':marketOrder?'按 90 秒内有效报价模拟成交':spot?'限价单未成交时冻结资金或数量':'限价单未成交时冻结资金或股数'
 $('#ptMax').textContent=(buying?'最多可买 ':'可卖 ')+intFmt(maximum)+asset(name)+(!buying&&pos?.frozen?' · T+1 冻结 '+intFmt(pos.frozen):'')
 qty.step=step
 const noQty=maximum<=0
 for(const el of document.querySelectorAll('#ptRatios button,#ticket [data-qty]'))el.disabled=noQty
 $('#ptProtect').hidden=!buying
 $('#ptTriggerRow').hidden=marketOrder
 $('#ptTriggerHelp').hidden=marketOrder||!$('#ptTrigger').value
 if(!$('#ptTriggerHelp').hidden){
   $('#ptPriceLabel').textContent=['gold','dead'].includes($('#ptTrigger').value)?'预估价':'触发价'
   $('#ptTriggerHelp').textContent=error==='可用资金不足'?'当前预估金额超过可用资金，请减少股数或调整价格后再提交。':'按下一笔满足条件的有效报价模拟成交。均线按昨日与当前报价试算，买单按填写价格预留资金。'
 }
 const percent=$('#ptUnit').value==='pct'
 for(const [el,d] of [[$('#ptTp'),1],[$('#ptSl'),-1]]){
   el.placeholder=percent?'幅度 %':'价格'
   el.nextElementSibling.textContent=+el.value&&v?(percent?money(v*(1+d*el.value/100)):pct(el.value/v-1)):'—'
 }
 const bill=$('#ptBill')
 bill.replaceChildren()
 const rate=amount>0&&Number.isFinite(fee)?(fee/amount*100).toFixed(4).replace(/0{1,2}$/,'')+'%':'—'
 for(const [label,val] of [['预计金额',amount],['预估税费（'+rate+'）',fee],['可用资金',a.free]]){
   const line=node('div','');line.append(node('span',label),node('b',Number.isFinite(val)?cashFmt(val):'—'));bill.append(line)
 }
 $('#ptError').textContent=error
 const send=$('#ptSend')
 send.disabled=!!error;send.dataset.side=side
 send.textContent=(!$('#ptTriggerHelp').hidden?'条件':daily()?'收盘价':marketOrder?'市价':'限价')+'模拟'+(buying?'买入 ':'卖出 ')+(n>0?intFmt(n):0)+asset(name)
 $('#ptDepth').hidden=daily()
 const levels=$('#ptLevels')
 if(cn&&(!levels.textContent||levels.tick!==t)){
   levels.tick=t;levels.textContent=t?.book?'':'暂无盘口快照'
   if(t?.book){
     const max=Math.max(1,...[...t.book.asks,...t.book.bids].map(l=>l?.lots||0))
     const ref=t.prev||stock.data.at(-2)?.c
     for(const k of ['asks','bids'])for(let j=0;j<3;j++){
       const ask=k==='asks',i=ask?2-j:j,l=t.book[k][i]
       const b=button('',()=>setPrice(l.price))
       b.disabled=!l;b.style.setProperty('--depth',(l?.lots||0)/max*100+'%')
       b.style.setProperty('--direction',ask?sell:buy)
       const px=node('b',money(l?.price))
       if(l&&ref&&l.price!==ref)px.style.color=contrast(l.price>ref?up:down)
       b.append(node('span',(ask?'卖':'买')+(i+1)),px,node('span',l?.lots!=null?intFmt(l.lots):'—'))
       levels.append(b)
     }
   }
 }
}
function setView(v){view=v;dock.classList.remove('ptFold');render()}
function cancel(id){
 try{change(s=>{if(s.orders[id].status!=='pending')throw Error('委托状态已改变');s.orders[id].status='cancelled'});sync();toast('已撤单');render();scheduleDraw()}catch(e){toast(e.message)}
}
let sortKey='amount',descending=true
function holdingMetrics(p,events){
 let qty=0,start='',cash=0,delta=0,realized=0,invested=0,dayBuys=0
 const day=today()
 for(const t of events)if(t.name===p.name){
   if(!qty)start=t.time.slice(0,10)
   const n=t.side==='buy'?t.qty:-t.qty
   qty+=n;realized+=t.pnl||0
   if(n>0){invested+=n*t.price+t.fee;if(t.time.startsWith(day))dayBuys+=n*t.price+t.fee}
   if(t.time.startsWith(day)){delta+=n;cash-=n*t.price+t.fee}
 }
 const tick=ticks.get(p.name),bars=getItem(p.name)?.data||[]
 const prev=tick&&stamp(tick).startsWith(day)?tick.prev:bars.findLast(b=>b.date<day)?.c
 const mark=tick&&stamp(tick).startsWith(day)?tick.price:bars.at(-1)?.date===day?bars.at(-1).c:null
 const todayPL=mark&&(prev||qty===delta)?mark*qty-(qty-delta)*(prev||0)+cash:null
 const floating=p.amount==null?null:p.amount-p.cost
 return {...p,invested,dayBasis:(qty-delta)*(prev||0)+dayBuys,days:Math.floor((Date.parse(day)-Date.parse(start))/86400000)+1,todayPL,floating,totalPL:floating==null?null:realized+floating}
}
function render(){
 const count=state.orders.filter(o=>o.status==='pending').length
 if(count)$('#paperOpen').dataset.count=count;else delete $('#paperOpen').dataset.count
 if(!enabled)return
 const a=accountView()
 preview(a)
 for(const el of document.querySelectorAll('.ptBadge'))el.textContent=(slot==='1'?'模拟盘':'模拟'+slot)+' · '+(spot?unit:cn?'A 股':'美股')+(rules().t1?' T+1':' T+0')
 const metrics=[['总资产 · '+unit,cashFmt(a.total)],['可用资金',cashFmt(a.free)],['累计盈亏',profitLabel(a.total==null?null:a.total-state.seed,state.seed)]]
 $('#ptSummary').replaceChildren(...metrics.map(([label,value])=>{
   const group=node('strong',''),amount=node('b','')
   amount.append(value);group.append(node('small',label),amount)
   return group
 }))
 const folded=dock.classList.contains('ptFold')
 $('#ptFold').setAttribute('aria-expanded',String(!folded))
 $('#ptFold').setAttribute('aria-label',folded?'展开模拟盘':'收起模拟盘')
 const table=$('#ptTable')
 table.replaceChildren()
 function row(list,head=false){
   const tr=table.insertRow()
   for(const v of list){const td=node(head?'th':'td','');td.append(v);tr.append(td)}
 }
 ;[...$('#ptViews').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(view===['hold','orders','fills','cash'][i])))
  const stockCell=code=>{
   const title=getItem(code)?.title
   if(!title||title===code)return code
   const wrap=node('span',title)
   wrap.className='ptSym'
   wrap.append(node('small',code))
   return wrap
 }
 if(view==='hold'){
   const heading=(label,key)=>button(label+(sortKey===key?(descending?' ↓':' ↑'):''),()=>{descending=key===sortKey?!descending:true;sortKey=key;render()})
   row([spot?'币种':'股票',heading('持仓','qty'),'可卖',heading('天数','days'),'成本','估值价',heading('市值','amount'),heading('当日盈亏','todayPL'),heading('浮动盈亏','floating'),heading('累计盈亏','totalPL'),'操作'],true)
   const list=a.positions.map(p=>holdingMetrics(p,a.book.events))
   list.sort((a,b)=>a[sortKey]==null?+(b[sortKey]!=null):b[sortKey]==null?-1:(a[sortKey]-b[sortKey])*(descending?-1:1))
   for(const p of list){
     const actions=node('div',''),link=button('',()=>{const item=getItem(p.name);if(item)choose(item);else load(p.name)})
     link.append(stockCell(p.name))
     const half=button('半仓',()=>ticket(p.name,'sell',null,spot?Math.floor(p.free*5e7)/1e8:Math.floor(p.free/2)))
     half.disabled=p.free<(spot?2e-8:2)
     const protect=button('止盈止损',()=>openProtection(p))
     protect.disabled=!p.free;protect.title=p.free?'为可卖股份挂保护单':'暂无可卖股数，请检查 T+1 和挂单'
     actions.append(protect,half,button('平仓',()=>ticket(p.name,'sell',null,p.free)),button('加仓',()=>ticket(p.name,'buy')))
     link.title='切换到该股 K 线'
     row([link,String(p.qty),String(p.free),String(p.days),money(p.cost/p.qty),money(p.v),money(p.amount),profitLabel(p.todayPL,p.dayBasis),profitLabel(p.floating,p.cost),profitLabel(p.totalPL,p.invested),actions])
   }
 }else if(view==='orders'){
   row(['委托时间',spot?'币种':'股票','方向','数量','限价 / 条件','成交价','状态','操作'],true)
   for(const o of state.orders.slice().reverse()){
     const stateText=o.status==='pending'?'待成交':o.status==='filled'?'已成交':'已撤单'
     const act=o.status==='pending'?button('撤单',()=>cancel(o.id)):'—'
     row([o.time.replace('T',' '),stockCell(o.name),o.side==='buy'?'买入':'卖出',String(o.qty),o.trigger==='exit'?('止盈 '+(o.tp||'—')+' / 止损 '+(o.sl||'—')+(o.trail?' · 回撤 '+o.trail+'%':'')):(triggers[o.trigger]||'')+' '+money(o.limit),money(o.price),o.reason||stateText,act])
   }
 }else if(view==='fills'){
   row(['成交时间',spot?'币种':'股票','方向','数量','成交价','费用','已实现盈亏'],true)
   for(const t of a.book.events.slice().reverse())row([t.time.replace('T',' '),stockCell(t.name),t.side==='buy'?'买入':'卖出',String(t.qty),money(t.price),money(t.fee),profitLabel(t.pnl,t.basis)])
 }else{
   row(['时间',spot?'币种':'股票','摘要','费用','资金变动','余额'],true)
   let balance=state.seed
   const list=a.book.events.map(t=>{
     const delta=(t.side==='buy'?-1:1)*t.qty*t.price-t.fee
     balance+=delta
     return [t.time.replace('T',' '),stockCell(t.name),t.side==='buy'?'买入':'卖出',money(t.fee),money(delta),money(balance)]
   })
   for(const r of list.reverse())row(r)
   row(['—','—','初始资金','—',money(state.seed),money(state.seed)])
 }
 if(table.rows.length===1){const c=table.insertRow().insertCell();c.colSpan=table.rows[0].cells.length;c.className='ptEmpty';c.textContent=typeof matchMedia==='function'&&matchMedia('(max-width:720px)').matches?'暂无记录 · 点击上方「模拟下单」提交首笔模拟委托':'暂无记录 · 可在右侧下单或右键 K 线快速填价'}
}
function announce(f){
 const text=f.name+' '+(f.side==='buy'?'买入':'卖出')+f.qty+asset(f.name)+' @ '+money(f.price)+' · '+f.note.split(' · ')[0]
 globalThis.deskTools?.notify('模拟成交',text)
 if(enabled)toast(text);else notice(text)
}
function check(){
 if(busy||replay||!names().length)return
 busy=true
 try{
   read()
   const pending=state.orders.filter(o=>o.status==='pending')
   if(!pending.length)return
   const ms=Date.now(),eligible=new Map(pending.map(o=>[o.name,ticks.get(o.name)]))
   if(!spot)for(const n of quoteCoverage().missing)eligible.delete(n)
   const start=state.fills.length
   // Avoid copying the whole account on unrelated or stale quote updates.
   if(!state.orders.some(o=>o.status==='pending'&&fresh(eligible.get(o.name),ms)!=null))return
   if(change(s=>match(s,eligible,ms,local(ms),stamp,n=>getItem(n)?.data))){
     sync();render();scheduleDraw();globalThis.refreshPaperLog?.()
     for(const f of state.fills.slice(start))announce(f)
   }
 }catch(e){toast(e.message)}finally{busy=false}
}
$('#paperOpen').onclick=()=>activate(!enabled)
$('#ptWatch').onclick=()=>tab(false)
$('#ptTrade').onclick=()=>{tab(true);preview()}
$('#simLog').onclick=()=>globalThis.openPaperLog()
$('#ptBuy').onclick=()=>{budget.value='';side='buy';qty.value=coinQty();preview()}
$('#ptSell').onclick=()=>{budget.value='';side='sell';qty.value=calculate(accountView()).maximum;preview()}
$('#ptUnit').onchange=()=>{$('#ptTp').value=$('#ptSl').value='';preview()}
$('#ptLimit').onclick=()=>{dailyMode=false;marketOrder=false;preview()}
$('#ptMarket').onclick=()=>{dailyMode=false;marketOrder=true;preview()}
$('#ptDaily').onclick=()=>{dailyMode=true;marketOrder=true;preview()}
$('#ptNow').onclick=()=>setPrice(quote(name,daily()).price)
$('#ptLower').onclick=()=>setPrice(ticks.get(name)?.lower)
$('#ptUpper').onclick=()=>setPrice(ticks.get(name)?.upper)
ticketPane.oninput=e=>{if(e.target===qty)budget.value='';preview()}
for(const b of ticketPane.querySelectorAll('[data-step]'))b.onclick=()=>setPrice(spot?Math.max(1e-12,+(+price.value+10**Math.max(-12,Math.floor(Math.log10(+price.value||1))-4)*b.dataset.step).toFixed(12)):Math.max(.01,+price.value+.01*b.dataset.step))
for(const b of ticketPane.querySelectorAll('[data-qty]'))b.onclick=()=>{
 const step=calculate(accountView()).step
 budget.value='';qty.value=+Math.max(0,+qty.value+step*b.dataset.qty).toFixed(8);preview()
}
;[...$('#ptRatios').children].forEach((b,i)=>b.onclick=()=>{
 const {step,maximum}=calculate(accountView())
 budget.value='';qty.value=i===3?maximum:+(Math.floor(maximum*(i+1)/4/step)*step).toFixed(8);preview()
})
$('#ptSend').onclick=()=>{
 try{
   const {q,v,n,fee,tp,sl,error}=calculate(accountView())
   if(error){preview();return}
   const ms=Date.now(),orderTime=local(ms)
   const order={id:state.orders.length,created:ms,time:orderTime,name,type:marketOrder?(daily()?'daily':'market'):'limit',side,qty:n,fee,limit:marketOrder?null:v,tag:$('#ptTag').value.trim(),tp,sl,relative:(tp||sl)&&$('#ptUnit').value==='pct'?{tp:+$('#ptTp').value,sl:+$('#ptSl').value}:null,trigger:marketOrder?'':$('#ptTrigger').value,protect:side==='buy'&&$('#ptAuto').checked,rates:rules()}
   const status=change(s=>submit(s,cn,order,q.price,q.source))
   sync();setView(status==='pending'?'orders':'hold');if(status==='pending')toast('模拟委托已挂出');else announce(state.fills.at(-1))
   scheduleDraw()
 }catch(e){toast(e.message)}
}
;[...$('#ptViews').children].forEach((b,i)=>b.onclick=()=>setView(['hold','orders','fills','cash'][i]))
$('#ptMarks').onclick=()=>{marks=!marks;pressed('ptMarks',marks);$('#ptMarks').title=$('#ptMarks span').textContent=marks?'隐藏标记':'显示标记';scheduleDraw()}
$('#ptFold').onclick=()=>{dock.classList.toggle('ptFold');render()}
const compactDock=matchMedia('(max-width:1180px),(max-height:820px)')
dock.classList.toggle('ptFold',compactDock.matches)
if(cn&&innerHeight<=780){const bk=$('#cnBook');if(bk)bk.open=false}
compactDock.addEventListener('change',e=>{dock.classList.toggle('ptFold',e.matches);if(enabled)render()})
const grip=$('#ptGrip')
grip.onpointerdown=e=>{
 const base=dock.offsetHeight,start=e.clientY
 grip.setPointerCapture(e.pointerId)
 grip.onpointermove=m=>{
   const h=Math.min(innerHeight*.42,base+start-m.clientY)
   dock.classList.toggle('ptFold',h<90)
   dock.style.setProperty('--ptHeight',Math.max(110,h)+'px')
 }
}
grip.onlostpointercapture=()=>{grip.onpointermove=null;render()}
let mapCache
function overlay({start,end,x,y,width,A}){
 const layer=$('#ptLayer')
 if(enabled&&stock.name!==name){selectStock();render()}
 if(!enabled||!marks||replay||!stock.remote||stock.index||A<85||!Number.isInteger(mode)&&basis.value!=='close'){
   layer.replaceChildren();lastFrame='';return
 }
 if(mapCache?.rows!==rows||mapCache.state!==state||mapCache.name!==name){
   mapCache={rows,state,name,position:ledger(state,cn).book.positions.find(i=>i.name===name),groups:paperBars(state.fills,name,rows,mode,stock.data)}
   lastFrame=''
 }
 const p=mapCache.position,valuation=p&&(quote(name).price||quote(name,true).price)
 const frame=[start,end,width,A,y(0),y(1),valuation,up,down,themeName,x(0),x(end-start-1)].join('/')
 if(lastFrame===frame)return
 lastFrame=frame
 layer.style.width=width+'px';layer.style.height=A+'px'
 const items=[]
 const used=[]
 function line(v,label,color,kind,id,drag){
   function bind(el){
     if(!drag)return
     el.classList.add('ptDrag')
     el.title='上下拖动调整，松开后确认'
     el.onpointerdown=e=>{
       e.preventDefault();e.stopPropagation()
       const start=e.clientY,scale=y(1)-y(0)
       if(!scale)return
       const end=ev=>{
         window.removeEventListener('pointermove',move)
         window.removeEventListener('pointercancel',end)
         window.removeEventListener('pointerup',end)
         el.textContent=label
         if(ev.type==='pointercancel'||Math.abs(ev.clientY-start)<3)return
         const next=+(v+(ev.clientY-start)/scale).toFixed(digits)
         if(next>0&&confirm('将 '+label+' 调整至 '+next+'？'))drag(next)
       }
       const move=ev=>el.textContent='调整至 '+money(v+(ev.clientY-start)/scale)
       window.addEventListener('pointermove',move)
       window.addEventListener('pointercancel',end)
       window.addEventListener('pointerup',end)
     }
   }
   const height=y(v)
   const outTop=height<28,outBot=height>A-12
   if(outTop||outBot){
     const edgeY=outTop?28:A-22
     let top=edgeY
     for(let i=0;i<used.length+1&&used.some(h=>Math.abs(h-top)<21);i++)top=outTop?top+21:top-21
     if(top<26||top>A-20)return
     used.push(top)
     const edge=node('div',(outTop?'▲ ':'▼ ')+label)
     edge.className='ptEdge '+kind
     edge.style.top=top+'px';edge.style.color=color
     if(id!=null){const close=button('×',()=>cancel(id));close.title='撤销模拟挂单';edge.append(close)}
     bind(edge);items.push(edge)
     return
   }
   const l=node('div','')
   l.className='ptLine '+kind
   l.style.top=height+'px';l.style.color=color
   const pill=node('div',label)
   let top=Math.min(A-21,Math.max(28,height-10))
   const anchor=top
   for(let step=1;step<=Math.ceil(A/21)&&used.some(h=>Math.abs(h-top)<21);step++){
     for(const y of [anchor+step*21,anchor-step*21]){
       if(y>=28&&y<=A-21&&!used.some(h=>Math.abs(h-y)<21)){top=y;break}
     }
   }
   if(!used.some(h=>Math.abs(h-top)<21)){
     used.push(top);pill.style.top=top-height+'px'
     if(id!=null){const close=button('×',()=>cancel(id));close.title='撤销模拟挂单';pill.append(close)}
     bind(pill);l.append(pill)
   }
   items.push(l)
 }
 if(p){
   const cost=p.cost/p.qty
   line(cost,'持仓 '+p.qty+' · 均价 '+money(cost)+(valuation?' · '+pct(valuation/cost-1):''),'var(--accent-ui)','ptCost')
   const last=state.orders.findLast(o=>o.name===name&&o.side==='buy'&&o.status==='filled')
   for(const [v,k,c] of [[last?.tp,'TP',up],[last?.sl,'SL',down]])if(v&&!last.protect)line(v,k+' '+money(v)+' · '+pct(v/cost-1),contrast(c),'ptExit')
 }
 for(const o of state.orders)if(o.name===name&&o.status==='pending'){
   if(o.trigger==='exit'){
     for(const [key,label,c] of [['tp','自动止盈',up],['sl','自动止损',down]])if(o[key])line(o[key],label+' '+money(o[key])+' · '+o.qty+asset(o.name),contrast(c),'ptExit',null,next=>{
       try{
         change(s=>{
           const order=s.orders[o.id]
           if(order.status!=='pending'||order[key]!==o[key])throw Error('委托已变化')
           order[key]=next
           if(order.tp&&order.sl&&order.tp<=order.sl)throw Error('止盈价必须高于止损价')
           order.limit=order.tp||order.sl
         })
         render();scheduleDraw()
       }catch(e){toast(e.message)}
     })
   }else if(!['gold','dead'].includes(o.trigger))line(o.limit,(triggers[o.trigger]||'限价')+(o.side==='buy'?'买':'卖')+' '+o.qty+' @ '+money(o.limit),contrast(o.side==='buy'?up:down),'ptPending',o.id)
 }
 for(let i=start;i<end;i++){
   const list=mapCache.groups.get(i)
   if(!list)continue
   for(const buy of [true,false])if(list.some(t=>(t.side==='buy')===buy)){
     const entries=list.filter(t=>(t.side==='buy')===buy)
     const el=node('b',(buy?'B':'S')+(entries.length>1?entries.length:''))
     el.title=entries.map(t=>t.time.replace('T',' ')+'  '+(buy?'模拟买入':'模拟卖出')+' '+t.qty+asset(t.name)+' @ '+fmt(t.price)+' · 费用 '+money(t.fee)+' '+t.note).join('\n')
     el.style.pointerEvents='auto'
     const color=contrast(buy?up:down)
     Object.assign(el.style,{left:x(i-start)-9+'px',top:Math.min(A-19,Math.max(30,y(buy?rows[i].l:rows[i].h)+(buy?21:-39)))+'px',background:color,color:priceInk(color)})
     items.push(el)
   }
 }
 layer.replaceChildren(...items)
}
let protectionName=''
function openProtection(p){
 protectionName=p.name
 $('#ptProtectionForm').reset()
 $('#ptExitStock').textContent=p.name+' · 可卖 '+p.free+asset(p.name)+' · 成本 '+money(p.cost/p.qty)+' · 估值 '+money(p.v)+' '+unit
 $('#ptExitQty').value=$('#ptExitQty').max=p.free
 $('#ptExitError').textContent=''
 $('#ptProtection').showModal()
}
$('#ptExitClose').onclick=()=>$('#ptProtection').close()
$('#ptProtectionForm').onsubmit=e=>{
 e.preventDefault()
 try{
   if(replay)throw Error('回放时暂停模拟下单')
   const ms=Date.now(),n=protectionName,tp=+$('#ptExitTp').value,sl=+$('#ptExitSl').value
   const current=quote(n).price||quote(n,true).price
   if(current&&(tp&&tp<=current||sl&&sl>=current))throw Error('止盈价应高于、止损价应低于参考价 '+fmt(current))
   change(s=>protectPosition(s,cn,n,+$('#ptExitQty').value,tp,sl,rules(),ms,local(ms),+$('#ptTrail').value))
   $('#ptProtection').close();sync();setView('orders');scheduleDraw();toast('模拟保护单已提交')
 }catch(err){$('#ptExitError').textContent=err.message}
}
function periodStart(days){
 return days?new Date(Date.parse(today())-(days-1)*86400000).toISOString().slice(0,10):''
}
function practice(side){
 const bar=replay.all[replay.position-1],price=bar.c
 const s=replay.practice??={seed:state.seed,orders:[],fills:[],rates:{...rules()}}
 const day=bar.date.slice(0,10),time=day+'T'+(bar.date.slice(11,16)||'15:00')
 const info=$('#practiceError')
 info.textContent=''
 if(side)try{
   const qty=+$('#practiceQty').value,a=ledger(s,cn),pos=a.book.positions[0]
   if(!(price>0)||bar.placeholder||bar.v===0)throw Error('当前柱无有效成交')
   if(!Number.isSafeInteger(qty)||qty<=0||qty>1e9)throw Error('请输入有效整数股数')
   if(side==='buy'&&s.rates.lots&&qty%100)throw Error('请按 100 股整手买入')
   if(side==='sell'&&(!pos||qty>sellable(s,a,pos,day,s.rates.t1)))throw Error('可卖股数不足，请检查 T+1')
   const fee=fees(price*qty,side,s.rates)
   if(a.cash+(side==='buy'?-1:1)*qty*price-fee<-.000001)throw Error('资金不足')
   const fill={name:stock.name,bar:replay.position,time,side,price,qty,fee,tag:'',note:''}
   account([...s.fills,fill],cn);s.fills.push(fill)
 }catch(e){info.textContent=e.message}
 const a=ledger(s,cn),held=a.book.positions[0]?.qty||0
 $('#practiceQuote').textContent=stock.name+' · '+bar.date+' · '+money(price)
 $('#practiceBalance').textContent='现金 '+cashFmt(a.cash)+' · 持仓 '+held+' 股 · 盈亏 '+cashFmt(a.cash+held*price-s.seed)
 $('#practiceLog').replaceChildren(...s.fills.slice(-5).reverse().map(t=>node('p',t.time+' · '+(t.side==='buy'?'买':'卖')+' '+t.qty+' 股 × '+money(t.price)+' · 费用 '+money(t.fee))))
 $('#practiceNext').disabled=replay.position>=replay.all.length
}
$('#practiceOpen').onclick=()=>{
 pauseReplay()
 if(!stock.remote||stock.spot||stock.index)return alert('回放交易仅支持联网个股')
 read();practice();$('#practice').showModal()
}
$('#practiceClose').onclick=()=>$('#practice').close()
$('#practiceBuy').onclick=()=>practice('buy')
$('#practiceSell').onclick=()=>practice('sell')
$('#practiceNext').onclick=()=>{seekReplay(replay.position+1);practice()}
function report(){
 const days=+$('#ptReviewRange').value,start=periodStart(days),end=today()
 const events=ledger(state,cn).book.events
 const r=review(events,state.nav,start,end,days?null:state.seed)
 const groups=new Map()
 for(const t of events)if(t.side==='sell'&&t.time.slice(0,10)>=start&&t.time.slice(0,10)<=end){
   const key=t.tag||'未标注'
   groups.set(key,(groups.get(key)||0)+t.pnl)
 }
 i18n.own($('#ptAttribution')).textContent=groups.size?i18n.t('按卖出策略标签统计已实现盈亏')+' · '+Array.from(groups,([tag,value])=>(tag==='未标注'?i18n.t(tag):tag)+' '+cashFmt(value)).join(' / '):''
 const rows=[['已实现净盈亏',profitLabel(r.pnl,r.basis)],['卖出胜率',r.count?pct(r.win/r.count):'—'],['平均盈亏比',r.ratio==null?'—':money(r.ratio)],['最大回撤',pct(r.drawdown)],['总成交 / 卖出',r.fills+' / '+r.count+' 笔'],['盈利 / 亏损 / 保本',r.win+' / '+r.loss+' / '+(r.count-r.win-r.loss)],['成交费用合计',money(r.fees)],['估值记录',r.series.length+' 天']]
 const lines=['WatchDesk 模拟交易复盘 · '+unit,(start||'起始')+' 至 '+end]
 $('#ptReviewCards').replaceChildren(...rows.map(([label,value])=>{
   const card=node('div',''),v=node('b','')
   v.append(value);card.append(node('small',label),v);lines.push(label+'  '+v.textContent);return card
 }))
 const comparison=compareNav(r.series,benchmark)
 const last=comparison.at(-1)
 const relative=last?.[2]!=null&&comparison.length>1?'区间收益 '+pct(last[1]-1)+' · '+benchName+' '+pct(last[2]-1)+' · 相差 '+((last[1]-last[2])*100).toFixed(2)+' 个百分点。 ':''
 const note=relative+'最大回撤按'+(days?'区间内首笔估值':'初始资金')+'及每日最后一次模拟估值计算，不含日内波动。'+(r.to?'回撤区间 '+r.from+' → '+r.to:r.drawdown==null?'估值记录不足。':'')
 $('#ptReviewNote').textContent=note
 lines.push(note,'','股票 / 卖出笔数 / 卖出对应成本 / 净盈亏（收益率）')
 const body=$('#ptContribution tbody')
 body.replaceChildren()
 for(const g of r.groups){
   const row=body.insertRow()
   for(const v of [g.name,String(g.count),money(g.basis),profitLabel(g.pnl,g.basis)])row.insertCell().append(v)
   lines.push([...row.cells].map(c=>c.textContent).join(' / '))
 }
 if(!r.groups.length){
   const cell=body.insertRow().insertCell()
   cell.colSpan=4;cell.textContent='该时段暂无卖出成交';lines.push(cell.textContent)
 }
 lines.push('',$('#ptReviewBody p:last-child').textContent)
 return lines.join('\r\n')
}
$('#ptReportSave').onclick=()=>{
 const link=node('a','')
 link.href=URL.createObjectURL(new Blob(['\ufeff'+i18n.lines(report())],{type:'text/plain;charset=utf-8'}))
 link.download=i18n.t('WatchDesk-模拟复盘-'+unit+'-'+today()+'.txt')
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
function stats(){
 const a=accountView(),cards=$('#ptCards'),sales=a.book.events.filter(t=>t.side==='sell')
 cards.replaceChildren()
 for(const [k,v] of [['总资产 · '+unit,cashFmt(a.total)],['累计盈亏',profitLabel(a.total==null?null:a.total-state.seed,state.seed)],['仓位占比',a.total?pct(1-a.cash/a.total):'—'],['已实现盈亏 · 胜率 '+(sales.length?pct(sales.filter(s=>s.pnl>0).length/sales.length):'—'),profitLabel(a.realized,sales.reduce((sum,t)=>sum+t.basis,0))]]){
   const tile=node('div',''),value=node('b','');value.append(v);tile.append(node('small',k),value);cards.append(tile)
 }
 const stack=$('#ptStack'),legend=$('#ptLegend')
 stack.replaceChildren();legend.replaceChildren()
 if(a.total){
   const weights=[['现金',a.cash],...a.positions.sort((a,b)=>b.amount-a.amount).map(p=>[p.name,p.amount])]
   if(weights.length>6)weights.splice(6,Infinity,['其他',weights.slice(6).reduce((v,r)=>v+r[1],0)])
   weights.forEach(([name,value],i)=>{
     const color=['#8396ac','#35c6b2','#739aff','#ffc16a','#c794fa','#f57891','#9aaf63'][i]
     const bar=node('span','');bar.style.cssText='background:'+color+';width:'+value/a.total*100+'%';stack.append(bar)
     const label=node('span',name+' '+pct(value/a.total));label.style.borderLeft='8px solid '+color;legend.append(label)
   })
 }else legend.textContent='部分持仓缺少行情，暂不计算总资产与仓位。'
 const body=$('#ptHoldings tbody')
 $('#ptHoldTitle').textContent='当前持仓（'+a.positions.length+'）'
 body.replaceChildren()
 if(!a.positions.length){
   const empty=body.insertRow().insertCell()
   empty.colSpan=7;empty.className='ptEmpty';empty.textContent='暂无模拟持仓'
 }
 for(const p of a.positions){
   const row=body.insertRow(),title=getItem(p.name)?.title
   const symbol=row.insertCell()
   symbol.textContent=title||p.name
   if(title&&title!==p.name)symbol.append(node('small',p.name))
   for(const value of [p.qty+' / '+p.free,money(p.cost/p.qty),money(p.v),money(p.amount),a.total?pct(p.amount/a.total):'—'])row.insertCell().textContent=value
   row.insertCell().append(profitLabel(p.amount==null?null:p.amount-p.cost,p.cost))
 }
 chart()
}
const benchName=cn?'000001.SH':'SPY'
function chart(){
 const svg=$('#ptChart'),range=+$('#ptRange').value
 const all=Object.entries(state.nav||{}).sort()
 const start=periodStart(range),end=today()
 const data=all.filter(([d,v])=>d>=start&&d<=end&&Number.isFinite(v)&&v>=0)
 svg.onpointermove=null
 $('#ptRead').textContent=''
 if(!data.length){points=[];svg.replaceChildren();$('#ptBench').textContent='暂无完整估值记录';return}
 points=compareNav(data,benchmark)
 if(!points.length){svg.replaceChildren();$('#ptBench').textContent='首日估值为零，无法归一化';return}
 const base=points[0][2]
 const values=points.flatMap(r=>r.slice(1)).filter(Number.isFinite)
 const lo=Math.min(.998,...values),hi=Math.max(1.002,...values)
 const x=i=>points.length===1?395:58+i*666/Math.max(1,points.length-1),y=v=>138-(v-lo)*116/(hi-lo)
 svg.replaceChildren()
 const ns=svg.namespaceURI
 for(const [val,dashed] of [[hi,false],[1,true],[lo,false]]){
   const gy=y(val)
   const gl=document.createElementNS(ns,'line')
   gl.setAttribute('x1','54');gl.setAttribute('x2','730');gl.setAttribute('y1',gy);gl.setAttribute('y2',gy)
   gl.setAttribute('stroke','var(--edge-ui)');gl.setAttribute('stroke-width','1')
   if(dashed)gl.setAttribute('stroke-dasharray','4 4')
   const lbl=document.createElementNS(ns,'text')
   lbl.setAttribute('x','48');lbl.setAttribute('y',gy+4);lbl.setAttribute('text-anchor','end')
   lbl.setAttribute('fill','var(--subtle-ui)');lbl.setAttribute('font-size','11')
   lbl.textContent=val.toFixed(4)
   svg.append(gl,lbl)
 }
 for(const [k,col] of [[2,'var(--subtle-ui)'],[1,'var(--accent-ui)']]){
   const path=document.createElementNS(ns,'polyline')
   path.setAttribute('points',points.map((p,i)=>p[k]==null?'':x(i)+','+y(p[k])).join(' '))
   path.setAttribute('fill','none');path.setAttribute('stroke',col);path.setAttribute('stroke-width',k===1?3:2)
   if(k===2)path.setAttribute('stroke-dasharray','5 4')
   svg.append(path)
   const dot=document.createElementNS(ns,'circle')
   dot.setAttribute('r',4.5);dot.setAttribute('fill',col);svg.append(dot)
   dot.id='ptDot'+k
 }
 if(points.length===1){
   const note=document.createElementNS(ns,'text')
   note.setAttribute('x','395');note.setAttribute('y','42');note.setAttribute('text-anchor','middle')
   note.setAttribute('fill','var(--subtle-ui)');note.setAttribute('font-size','12')
   note.textContent='首日估值记录 · 跨交易日后自动绘制净值对比曲线'
   svg.append(note)
 }
 const read=i=>{
   const p=points[i]
   $('#ptRead').textContent=p[0]+' · 净值 '+p[1].toFixed(4)+' / 基准 '+(p[2]?.toFixed(4)||'—')
   for(const k of [1,2]){
     const dot=$('#ptDot'+k);dot.setAttribute('cx',x(i));dot.setAttribute('cy',p[k]!=null?y(p[k]):-10)
   }
 }
 read(points.length-1)
 svg.onpointermove=e=>read(Math.max(0,Math.min(points.length-1,Math.round((e.clientX-svg.getBoundingClientRect().left)/svg.clientWidth*(points.length-1)))))
 const benchEl=$('#ptBench')
 benchEl.replaceChildren()
 const s1=node('span','模拟净值（区间首日为 1，每日最后一次估值）');s1.className='ptLegItem ptLegSolid'
 const s2=node('span',benchName+(base?' 基准归一化':' 暂无基准行情'));s2.className='ptLegItem ptLegDash'
 benchEl.append(s1,s2)
}
function snapshot(){
 const a=accountView()
 if(a.total==null||state.nav?.[today()]===a.total)return
 change(s=>{s.nav??={};s.nav[today()]=a.total})
}
function config(on){
 pressed('ptOverview',!on);pressed('ptConfig',on===true);pressed('ptReview',on==='review')
 $('#ptStats').hidden=!!on;$('#ptRules').hidden=on!==true;$('#ptReviewBody').hidden=on!=='review'
 const r=rules()
 for(const k of ['rate','min','tax'])$('#pt'+k[0].toUpperCase()+k.slice(1)).value=r[k]
 const minUnit=$('#ptMinUnit');if(minUnit)minUnit.textContent=cn?'元':unit
 $('#ptLock').checked=r.t1;$('#ptLots').checked=r.lots;$('#ptSeed').value=state.seed
}
function portfolio(){
 const container=$('#ptLedger')
 container.replaceChildren()
 const columns=['模拟账户','现金','持仓成本','已实现盈亏']
 const markets=[['cn:','A 股','CNY'],['','美股','USD'],...['binance','coinbase','kraken'].map(v=>['crypto:'+v+':',v,'USD'])]
 const table=node('table','')
 const head=table.createTHead().insertRow()
 for(const label of columns)head.append(node('th',label))
 const body=table.createTBody()
 for(const [prefix,title,currency] of markets)for(let i=1;i<=3;i++){
   const crypto=prefix.startsWith('crypto:'),market=prefix.slice(0,-1)||'us'
   const id='watchdesk.paper.v1'+(i===1?'':'.'+i)+(crypto?'.USD':'')
   const values=[i18n.t(title)+' '+i+' · '+currency]
   try{
     const raw=window.localStorage.getItem(prefix+id)
     if(!raw)continue
     const data=JSON.parse(raw)
     validateTransfer(data,market==='cn',market,id)
     const a=ledger(data,market==='cn')
     for(const n of [a.cash,a.book.positions.reduce((sum,p)=>sum+p.cost,0),a.realized])values.push(n.toLocaleString(i18n.locale,{minimumFractionDigits:2,maximumFractionDigits:crypto?8:2}))
   }catch{values.push('—','—','—')}
   const row=body.insertRow()
   for(const text of values)row.insertCell().textContent=text
 }
 container.append(body.rows.length?table:node('p','暂无记录'))
}
$('#ptMarkets').ontoggle=()=>{if($('#ptMarkets').open)portfolio()}
const openAccount=async()=>{
 if($('#ptMarkets').open)portfolio()
 benchmark=[];snapshot();config(false);stats();panel.showModal();$('#ptMessage').textContent=''
 if(spot)return
 try{const result=await api('history?q='+benchName);if(result.name===benchName){benchmark=result.data;chart();if(!$('#ptReviewBody').hidden)report()}}catch{}
}
if($('#ptCenter'))$('#ptCenter').onclick=openAccount
$('#ptAccount').onclick=openAccount
$('#ptClose').onclick=()=>panel.close()
$('#ptOverview').onclick=()=>{config(false);stats()}
$('#ptConfig').onclick=()=>config(true)
$('#ptReview').onclick=()=>{config('review');report()}
$('#ptReviewRange').onchange=report
$('#ptRange').onchange=chart
$('#ptSettings').onsubmit=e=>{
 e.preventDefault()
 try{
   const r={rate:+$('#ptRate').value,min:+$('#ptMin').value,tax:+$('#ptTax').value,t1:$('#ptLock').checked,lots:$('#ptLots').checked}
   if(state.orders.some(o=>o.status==='pending')&&r.t1!==rules().t1)throw Error('变更 T+1 前请先撤销挂单')
   change(s=>{s.rules=r});render();$('#ptMessage').textContent='模拟规则已保存'
 }catch(e){$('#ptMessage').textContent=e.message}
}
$('#ptExport').onclick=()=>{
 const link=node('a','')
 link.href=URL.createObjectURL(new Blob([JSON.stringify({unit,state})],{type:'application/json'}))
 link.download='WatchDesk-simulation-'+unit+'-'+today()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
function restore(next){
 change(s=>{for(const k of Object.keys(s))delete s[k];Object.assign(s,next)})
 sync();config(true);render();scheduleDraw();$('#ptMessage').textContent='模拟账户已更新'
}
$('#ptReset').onclick=()=>{
 const input=$('#ptSeed')
 if(!input.value||!input.checkValidity()){input.reportValidity();return}
 if(confirm('清空当前市场全部模拟持仓、委托和模拟日志？'))restore({...identity(),seed:+input.value,orders:[],fills:[],rules:rules()})
}
$('#ptImport').onclick=()=>$('#ptFile').click()
$('#ptFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 try{
   if(file.size>5000000)throw Error()
   const {unit:u,state:s}=JSON.parse(await file.text())
   if(u!==unit)throw Error()
   validateBackup(s,cn,spot?spotVenue:null,unit)
   if(confirm('使用备份替换当前市场的模拟账户？'))restore(s)
 }catch{$('#ptMessage').textContent='无法恢复，请检查备份内容及市场'}
}
try{read()}catch{}
if(spot){
 $('#ptQtyLabel').textContent='数量'
 $('#ptDaily').hidden=true
 for(const field of [price,qty,$('#ptExitQty'),$('#ptTp'),$('#ptSl'),$('#ptExitTp'),$('#ptExitSl')]){
   field.step='any';field.min='0'
 }
 for(const id of ['ptLock','ptLots']){
   $('#'+id).disabled=true
   $('#'+id).closest('label').hidden=true
 }
}
// Share one depth request between visible views. Quotes are never used for fills.
function mountDepth(){
 if(cn)return ()=>{}
 const venue=spot?spotVenue:'us'
 const title=spot?'订单簿':'买卖报价'
 const ticketLevels=$('#ptLevels'),views=[ticketLevels]
 $('#ptDepth summary').textContent=i18n.t(title)
 if(spot){
   const body=node('div','')
   $('#dataInfo').append(body)
   views.push(body)
 }
 for(const anchor of [$('#sideTrend'),$(spot?'#profileMeta':'#usMeta')]){
   if(!anchor)continue
   const details=node('details',''),body=node('div','')
   details.className='wdBook'
   details.append(node('summary',i18n.t(title)),body);anchor.after(details)
   views.push(body)
 }
 let controller,timer,symbol='',next=0,report=null
 function drawBook(el,d){
   const source=spot?d?.source?.replace(/^(binance|coinbase|kraken)\b/,s=>s[0].toUpperCase()+s.slice(1)):d?.source
   const head=el.parentElement?.id==='dataInfo'?el.parentElement.querySelector('summary'):null
   if(head)head.querySelector('small')?.remove()
   el.replaceChildren()
   if(!d?.book){el.textContent=(source?source+' · ':'')+i18n.t(d===null?'加载中…':'暂无盘口快照');return}
   const {asks,bids,spread}=d.book
   const max=Math.max(...[...asks,...bids].map(x=>x.size||0),1e-12)
   const time=new Date(d.received).toISOString().slice(11,19)+' UTC'+(d.delayed?' · '+i18n.t('延迟'):'')
   if(head)head.append(node('small',time))
   el.append(node('small',head?source:source+' · '+time))
   for(const [list,ask] of [[asks,true],[bids,false]]){
     if(!ask)el.append(node('small',i18n.t('买卖价差')+' '+fmt(spread)+' USD'))
     for(let j=0;j<list.length;j++){
       const i=ask?list.length-1-j:j,l=list[i]
       const line=node(el===ticketLevels?'button':'div','')
       line.className='wdBookLine'
       line.style.setProperty('--direction',contrast(ask?down:up))
       line.style.setProperty('--depth',(l.size||0)/max*100+'%')
       line.append(node('span',i18n.t(ask?'卖':'买')+(i+1)),node('b',money(l.price)),node('span',l.size===null?'—':intFmt(l.size)))
       if(el===ticketLevels)line.onclick=()=>{
         if(d.id===stock.name&&Date.now()-d.received<30000&&(!d.validUntil||Date.now()<d.validUntil))setPrice(l.price)
         else refresh(true)
       }
       el.append(line)
     }
   }
 }
 function refresh(force=false){
   const id=stock.remote&&!replay&&!stock.index?stock.name:''
   if(symbol!==id){symbol=id;next=0;report=null;controller?.abort();controller=null;views.forEach(el=>drawBook(el,null))}
   if(!force&&timer)return
   clearTimeout(timer);timer=setTimeout(run,50)
 }
 async function run(){
   timer=null
   const visible=views.filter(el=>el.getClientRects().length&&el.closest('details')?.open&&(!el.closest('dialog')||el.closest('dialog').open))
   if(!symbol||document.hidden||!visible.length){controller?.abort();controller=null;return}
   if(controller)return
   if(Date.now()<next&&(!report?.validUntil||report.validUntil>Date.now())){
     visible.forEach(el=>drawBook(el,report));timer=setTimeout(run,next-Date.now());return
   }
   const id=symbol,job=controller=new AbortController()
   const timeout=setTimeout(()=>job.abort(),9000)
   try{
     const res=await fetch('/api/depth?venue='+venue+'&q='+encodeURIComponent(id),{signal:job.signal,cache:'no-store'})
     if(!res.ok)throw Error()
     const data=await res.json()
     if(job!==controller)return
     if(data.id!==id||data.venue!==venue||data.validUntil<=Date.now())throw Error()
     report=data
   }catch{if(job===controller)report={}}
   finally{
     clearTimeout(timeout)
     if(job===controller){
       controller=null
       visible.forEach(el=>drawBook(el,report))
       const delay=savingPower()?30000:spot&&report?.book?5000:15000
       next=Date.now()+delay;timer=setTimeout(run,delay)
     }
   }
 }
 const observer=new IntersectionObserver(()=>refresh(true))
 for(const el of views){
   observer.observe(el)
   el.closest('details').addEventListener('toggle',()=>refresh(true))
 }
 document.addEventListener('visibilitychange',()=>refresh(true))
 refresh()
 return refresh
}
globalThis.paperDesk={
 refreshDepth:mountDepth(),
 selectSpot(){
   if(!spot)return
   if(name!==stock.name)selectStock()
   render()
 },
 tracked(){return [...new Set([...names(),...ledger(state,cn).book.positions.map(p=>p.name)])]},
 receiveCloud(){read();sync();render();scheduleDraw();globalThis.refreshPaperLog?.()},
 refreshAppearance(){if(enabled)render()},
 layout:()=>({enabled,order:document.body.classList.contains('ptOrder'),fold:dock.classList.contains('ptFold'),height:dock.style.getPropertyValue('--ptHeight')}),
 applyLayout(s){
   if(enabled!==s.enabled)activate(s.enabled)
   tab(s.enabled&&s.order)
   dock.classList.toggle('ptFold',s.fold)
   dock.style.setProperty('--ptHeight',s.height||'')
   render();scheduleDraw()
 },
 names,check,book(){read();return ledger(state,cn).book},ticket,overlay}
if(names().length)sync()
render()
setInterval(()=>{if(enabled&&!replay&&!document.hidden){render();scheduleDraw();if(state.fills.length)snapshot();if(panel.open&&!$("#ptCards").parentElement.hidden)stats();if(panel.open&&!$("#ptReviewBody").hidden)report()}},5000)
window.addEventListener('storage',e=>{
 if(e.key===(spot?'crypto:'+spotVenue+':':cn?'cn:':'')+key||e.key===null){read();sync();render();scheduleDraw();globalThis.refreshPaperLog?.()}
})
})()
