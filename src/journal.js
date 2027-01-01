;(function(){
const epsilon=1e-8
// Plan attribution only. The account ledger retains weighted-average cost.
function executions(events,tolerance){
 const queues=new Map(),results=[]
 for(const t of events){
   const plan=t.plan
   if(plan!=null){
     if(t.side!=='buy'||![plan.entry,plan.stop,plan.target,plan.qty,plan.fee].every(Number.isFinite)||
       !(plan.stop>0&&plan.stop<plan.entry&&plan.entry<plan.target&&plan.fee>=0&&plan.qty>0))throw Error('交易计划快照无效')
   }
   if(!queues.has(t.name))queues.set(t.name,{lots:[],head:0})
   const q=queues.get(t.name)
   if(t.side==='buy'){
     const lot={buy:t,left:t.qty,sold:0,proceeds:0,pnl:0}
     q.lots.push(lot)
     if(plan)results.push(lot)
     continue
   }
   let rest=t.qty
   while(rest>tolerance&&q.head<q.lots.length){
     const lot=q.lots[q.head],qty=Math.min(rest,lot.left)
     lot.proceeds+=qty*t.price
     lot.pnl+=qty*(t.price-lot.buy.price-t.fee/t.qty-lot.buy.fee/lot.buy.qty)
     lot.sold+=qty;lot.left-=qty;rest-=qty
     if(lot.left<tolerance){lot.left=0;q.head++}
   }
 }
 return results
}
function account(records,cn,spot=false){
 const tolerance=spot?1e-10:epsilon
 const positions=new Map(),events=[]
 const format=spot?/^[\p{L}\p{N}._-]{1,40}$/u:cn?/^(?:(?:60|68)\d{4}\.SH|(?:00|30)\d{4}\.SZ|92\d{4}\.BJ)$/:/^[A-Z][A-Z0-9]{0,8}(-[A-Z]{1,2})?$/
 for(const t of records.map((t,index)=>({...t,index})).sort((a,b)=>a.time.localeCompare(b.time))){
   const {name,time,side,price,qty,fee}=t
   if(typeof name!=='string'||!format.test(name))throw Error(spot?'请输入币种代码':cn?'请输入 A 股代码，如 600519.SH':'请输入美股代码，如 AAPL')
   if(typeof time!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(time)||!Number.isFinite(Date.parse(time+'Z'))||new Date(time+'Z').toISOString().slice(0,16)!==time)throw Error('请检查成交时间')
   if(!['buy','sell'].includes(side)||![qty,price,fee].every(n=>Number.isFinite(n)&&n<=1e12)||qty<(spot?1e-8:1e-6)||price<(spot?1e-14:1e-6)||fee<0||cn&&!Number.isInteger(qty))throw Error(spot?'请检查币价、数量和费用':'请检查成交价、数量和税费，A 股数量须为整数股')
   if(typeof t.tag!=='string'||t.tag.length>32||typeof t.note!=='string'||t.note.length>300)throw Error('标签或笔记格式不正确')
   const p=positions.get(name)||{name,qty:0,cost:0}
   let basis=0,pnl=null
   if(side==='buy'){
     p.cost+=qty*price+fee;p.qty+=qty
   }else{
     if(qty>p.qty+tolerance)throw Error(name+' 在 '+time.replace('T',' ')+' 可卖数量不足，请先补录买入')
     basis=Math.abs(qty-p.qty)<tolerance?p.cost:p.cost*qty/p.qty
     pnl=qty*price-fee-basis
     p.qty-=qty;p.cost-=basis
     if(p.qty<tolerance){p.qty=0;p.cost=0}
   }
   if(spot)p.qty=+p.qty.toFixed(8)
   p.date=time.slice(0,10)
   positions.set(name,p)
   events.push({...t,pnl,basis})
 }
 return {events,executions:executions(events,tolerance),positions:[...positions.values()].filter(p=>p.qty>0)}
}
function summary(events){
 const sales=events.filter(t=>t.side==='sell')
 const sum=k=>events.reduce((s,r)=>s+(r[k]??0),0)
 const profit=sum('pnl'),basis=sum('basis')
 return {profit,fees:sum('fee'),rate:basis?profit/basis:null,wins:sales.length?sales.filter(t=>t.pnl>epsilon).length/sales.length:null,sales:sales.length}
}
// Group already costed events so earlier purchases still affect this month.
function calendar(events,ym){
 const first=new Date(ym+'-01T00:00:00Z')
 const end=new Date(first)
 end.setUTCMonth(end.getUTCMonth()+1,0)
 const days=Array.from({length:end.getUTCDate()},(_,i)=>({
   date:ym+'-'+String(i+1).padStart(2,'0'),events:[],sales:0,profit:0
 }))
 for(const t of events){
   if(!t.time.startsWith(ym+'-'))continue
   const day=days[Number(t.time.slice(8,10))-1]
   day.events.push(t)
   if(t.side==='sell'){day.sales++;day.profit+=t.pnl}
 }
 let gains=0,losses=0,flat=0,total=0,peak=0,drawdown=0
 for(const d of days){
   if(!d.sales)continue
   if(d.profit>epsilon)gains++
   else if(d.profit< -epsilon)losses++
   else flat++
   total+=d.profit
   peak=Math.max(peak,total)
   drawdown=Math.max(drawdown,peak-total)
 }
 return {days,offset:(first.getUTCDay()+6)%7,gains,losses,flat,drawdown}
}
function tradeBars(events,name,bars,period,daily){
 const groups=new Map()
 const minutes=Number.isInteger(period)
 const dates=new Set(daily.map(b=>b.date))
 const key=date=>period==='W'?Math.floor((Date.parse(date)/86400000+3)/7):period==='M'?date.slice(0,7):date
 const byDate=new Map()
 if(!minutes)bars.forEach((b,i)=>{if(!b.placeholder)byDate.set(key(b.date),i)})
 for(const t of events){
   if(t.name!==name)continue
   const day=t.time.slice(0,10)
   if(!minutes&&!dates.has(day))continue
   let index
   if(minutes){
     // Exchange-local wall time, independent of the viewer's timezone.
     const stamp=t.time.replace('T',' ')
     let a=0,b=bars.length
     while(a<b){
       const mid=(a+b)>>1
       if(bars[mid].date<=stamp)a=mid+1
       else b=mid
     }
     index=a-1
     const bar=bars[index]
     if(!bar||bar.placeholder||!bar.date.startsWith(day))continue
     const min=s=>Number(s.slice(11,13))*60+Number(s.slice(14,16))
     if(min(stamp)-min(bar.date)>=period)continue
     const clock=stamp.slice(11)
     if(name.includes('.')&&(clock<'09:30'||clock>='11:30'&&clock<'13:00'||clock>='15:00'))continue
     if(bar.session==='regular'&&!name.includes('.')&&clock>='16:00')continue
   }else index=byDate.get(key(day))
   if(index==null)continue
   if(!groups.has(index))groups.set(index,[])
   groups.get(index).push(t)
 }
 return groups
}
function riskPlan(p,rule){
 const cost=p.cost/p.qty
 const {stop,target,limit}=rule
 if([stop,target,limit].every(v=>v==null))throw Error('请至少填写一个阈值')
 if([stop,target,limit].some(v=>v!=null&&(!Number.isFinite(v)||v<=0)))throw Error('阈值必须是正数')
 if(limit>100)throw Error('仓位上限不能超过 100%')
 if(stop!=null&&target!=null&&stop>=target)throw Error('止盈价须高于止损价')
 const loss=stop==null?null:(cost-stop)*p.qty
 const gain=target==null?null:(target-cost)*p.qty
 return {cost,loss,gain,ratio:loss>epsilon&&gain>epsilon?gain/loss:null}
}
function assessRisk(positions,plans,ticks,now){
 const values=new Map()
 let total=0
 for(const p of positions){
   const tick=ticks.get(p.name)
   if(!tick||tick.noTrades||!Number.isFinite(tick.time)||tick.time>now||now-tick.time>90000||!Number.isFinite(tick.price)||tick.price<=0)continue
   total+=p.qty*tick.price
   values.set(p.name,{price:tick.price,weight:null})
 }
 const hits=[]
 for(const p of positions){
   const v=values.get(p.name),r=plans[p.name]
   if(!v)continue
   if(values.size===positions.length)v.weight=p.qty*v.price/total*100
   if(!r?.enabled)continue
   const flags={...r.flags}
   for(const key of ['stop','target','limit']){
     if(r[key]==null)continue
     const n=key==='limit'?v.weight:v.price
     if(n==null)continue
     const on=key==='stop'?n<=r[key]:n>=r[key]
     if(on&&!flags[key])hits.push({name:p.name,key,value:n,threshold:r[key]})
     flags[key]=on
   }
   v.flags=flags
 }
 return {values,hits}
}
function portfolio(positions,quotes){
 let cost=0,covered=0,value=0,priced=0
 const items=positions.map(p=>{
   const q=quotes.get(p.name)
   const b=q?.bar
   const pnl=b?.c>0?mark(p,b):null
   const amount=pnl==null?null:p.qty*b.c
   cost+=p.cost
   if(amount!=null){covered+=p.cost;value+=amount;priced++}
   return {...p,title:q?.title,stale:q?.stale,bar:b,pnl,amount,rate:pnl==null?null:pnl/p.cost}
 }).sort((a,b)=>(b.amount??-1)-(a.amount??-1))
 for(const p of items)p.weight=p.amount==null?null:p.amount/value
 return {items,cost,covered,priced,value:priced?value:null,profit:priced?value-covered:null,
   rate:covered?(value-covered)/covered:null,
   top3:priced?items.slice(0,3).reduce((s,p)=>s+(p.weight??0),0):null}
}
function mark(p,bar){
 return bar&&bar.date>=p.date&&Number.isFinite(bar.c)?bar.c*p.qty-p.cost:null
}
if(typeof module!=='undefined'){module.exports={account,summary,mark,calendar,tradeBars,portfolio,riskPlan,assessRisk};return}
globalThis.paperBars=tradeBars
globalThis.journalAccount=account
const spotJournal=!!globalThis.cryptoMarket
const key='watchdesk.journal.v1',cn=chinaMarket,unit=cn?'CNY':'USD'
const dlg=$('#journal'),form=$('#jForm'),error=$('#jError'),filter=$('#jSymbol'),month=$('#jMonth')
const val=id=>$('#j'+id).value.trim()
const num=n=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const precise=n=>n.toLocaleString('en-US',{maximumFractionDigits:spotJournal?14:6})
const pct=n=>n==null?'—':(100*n).toFixed(2)+'%'
const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el}
let entries=[],snapshot,editing=-1,tab='history',book
globalThis.journalReviewPosition=symbol=>account(JSON.parse(localStorage.getItem(key)??'[]'),cn,spotJournal).positions.find(p=>p.name===symbol)
function load(){
 snapshot=localStorage.getItem(key)
 const data=JSON.parse(snapshot??'[]')
 book=account(data,cn,spotJournal)
 entries=data
}
function save(data){
 if(paperBook)throw Error('模拟日志只读')
 const next=account(data,cn,spotJournal),json=JSON.stringify(data)
 if(localStorage.getItem(key)!==snapshot)throw Error('日志已在其他窗口更新，请重新打开')
 localStorage.setItem(key,json)
 snapshot=json;entries=data;book=next
 bindRisk(next.positions)
 error.textContent='';form.hidden=true
 render()
}
function trend(events){
 const graph=$('#jGraph'),sales=events.filter(t=>t.pnl!=null)
 graph.replaceChildren()
 if(!sales.length){graph.textContent='记录卖出后，这里会显示累计盈亏曲线。';return}
 const path=[0]
 let low=0,high=0
 for(const t of sales){
   const v=path.at(-1)+t.pnl
   path.push(v);low=Math.min(v,low);high=Math.max(v,high)
 }
 const y=v=>82-72*(v-low)/(high-low||1)
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 760 92');svg.setAttribute('preserveAspectRatio','none')
 function line(points,color){
   const l=document.createElementNS(svg.namespaceURI,'polyline')
   l.setAttribute('points',points);l.setAttribute('fill','none');l.setAttribute('stroke',color);l.setAttribute('stroke-width','2')
   svg.append(l)
 }
 line('0,'+y(0)+' 760,'+y(0),'var(--edge-ui)')
 line(path.map((v,i)=>i*760/sales.length+','+y(v)).join(' '),'var(--accent-ui)')
 graph.append(svg,node('small',sales[0].time.slice(0,10)+' — '+sales.at(-1).time.slice(0,10)+'　最低 '+num(low)+'　最高 '+num(high)))
}
let selectedDay=''
const cal=$('#jCalendar')
function paintMonth(events){
 const report=calendar(events,month.value)
 const grid=$('#jDays')
 grid.replaceChildren()
 $('#jPeriod').textContent=month.value.replace('-',' 年 ')+' 月'
 $('#jDayStats').textContent='盈利 '+report.gains+' 天　亏损 '+report.losses+' 天　持平 '+report.flat+' 天　最大回撤 '+num(report.drawdown)+' '+unit
 for(const label of i18n.lang==='en'?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:'一二三四五六日')grid.append(node('small',label))
 for(let i=0;i<report.offset;i++)grid.append(node('span',''))
 for(const d of report.days){
   const count=d.events.length
   const cell=node(count?'button':'div','')
   cell.className='jDay'
   const day=node('span',String(Number(d.date.slice(-2))))
   cell.append(day)
   if(count){
     const amount=d.sales?(d.profit>epsilon?'+':'')+num(Math.abs(d.profit)<epsilon?0:d.profit):'仅买入'
     const color=d.profit>epsilon?up:d.profit< -epsilon?down:null
     if(color)cell.style.setProperty('--result',color)
     cell.title=d.date+' · '+count+' 笔 · '+amount
     cell.setAttribute('aria-label',cell.title)
     cell.setAttribute('aria-pressed',String(selectedDay===d.date))
     cell.append(node('strong',amount),node('small',count+' 笔'))
     cell.onclick=()=>{
       selectedDay=selectedDay===d.date?'':d.date
       render()
       grid.querySelectorAll('.jDay')[Number(d.date.slice(-2))-1].focus({preventScroll:true})
       if(selectedDay)$('#jDrill').scrollIntoView({block:'nearest'})
     }
   }
   grid.append(cell)
 }
 const picked=report.days.find(d=>d.date===selectedDay&&d.events.length)
 $('#jDrill').textContent=picked?picked.date+' · '+picked.events.length+' 笔成交 · '+(picked.sales?'已实现 '+num(picked.profit)+' '+unit:'仅买入')+'　再次点击日期查看整月':'本月成交明细 · 点击有成交的日期查看当日记录'
 return picked?.events??events
}
function shiftMonth(step){
 const d=new Date(month.value+'-01T00:00:00Z')
 d.setUTCMonth(d.getUTCMonth()+step)
 if(d.getUTCFullYear()<1||d.getUTCFullYear()>9999)return
 month.value=d.toISOString().slice(0,7)
 selectedDay=''
 render()
}
$('#jPrev').onclick=()=>shiftMonth(-1)
$('#jNext').onclick=()=>shiftMonth(1)
const holdings=$('#jHoldings'),update=$('#jUpdate'),quotes=new Map(),failed=new Set()
let batch=0
function rememberQuote(item){
 const bar=item?.data?.at(-1)
 if(!bar||!Number.isFinite(bar.c)||bar.c<=0||!bar.date)return false
 const old=quotes.get(item.name)
 if(old&&(old.bar.date>bar.date||old.bar.date===bar.date&&old.fetched>item.fetched))return false
 quotes.set(item.name,{bar,title:item.title,fetched:item.fetched,stale:!!item.stale||/旧缓存|联网失败/.test(item.status)})
 return true
}
function inspect(name){
 filter.value=name;month.value='';selectedDay='';tab='history';render()
}
const riskKey='watchdesk.risk.v1',riskSelect=$('#riskSymbol'),riskMsg=$('#riskMsg')
let plans={},riskBook=[],lastStatus='',riskTimer
function riskNames(){
 const active=riskBook.filter(p=>plans[p.name]?.enabled)
 return (active.some(p=>plans[p.name].limit!=null)?riskBook:active).map(p=>p.name)
}
function bindRisk(positions){
 riskBook=positions
 const held=new Set(positions.map(p=>p.name))
 for(const name of Object.keys(plans))if(!held.has(name))delete plans[name]
 try{localStorage.setItem(riskKey,JSON.stringify(plans))}catch{riskMsg.textContent='设置保存失败'}
 deskTools.refreshRisk()
 if(cn&&online&&Object.keys(plans).length)queueSnapshot()
 else subscribe()
}
function riskSettings(){
 const read=id=>$(id).value===''?null:Number($(id).value)
 return {stop:read('#riskStop'),target:read('#riskTarget'),limit:read('#riskLimit'),enabled:$('#riskEnabled').checked}
}
function riskPreview(){
 const p=riskBook.find(p=>p.name===riskSelect.value)
 if(!p)return
 const line=$('#riskCalc'),cost=p.cost/p.qty
 const base='均价 '+precise(cost)+' · '+precise(p.qty)+(spotJournal?'':' 股')
 try{
   const {loss,gain,ratio}=riskPlan(p,riskSettings())
   line.textContent=base+'　止损位盈亏 '+num(loss==null?null:-loss)+'　止盈位盈亏 '+num(gain)+'　风险∶收益 '+(ratio==null?'—':'1 ∶ '+ratio.toFixed(2))
   if(ratio==null&&loss!=null&&gain!=null)line.textContent+='（需止损价 < 均价 < 止盈价）'
 }catch(e){line.textContent=base+'　'+e.message}
}
function selectRisk(){
 const saved=plans[riskSelect.value]
 $('#riskStop').value=saved?.stop??''
 $('#riskTarget').value=saved?.target??''
 $('#riskLimit').value=saved?.limit??''
 $('#riskEnabled').checked=saved?.enabled??true
 $('#riskClear').disabled=!saved
 riskMsg.textContent=''
 riskPreview()
}
function showRisk(){
 const name=riskSelect.value
 const names=riskBook.map(p=>p.name)
 if(names.join(',')!==riskSelect.dataset.names){
   riskSelect.dataset.names=names.join(',')
   riskSelect.replaceChildren(...names.map(n=>new Option(n,n,false,n===name)))
   selectRisk()
 }
 $('#riskPanel').hidden=!names.length
 lastStatus=''
 checkRisk()
}
function riskSummary(){
 return Object.entries(plans).filter(([,r])=>r.enabled).map(([name])=>name)
}
function checkRisk(){
 if(!riskBook.length){$('#riskList').replaceChildren();$('#riskCapacity').textContent='';return}
 const missing=quoteCoverage().missing.filter(name=>riskNames().includes(name))
 const available=replay?new Map():missing.length?new Map(ticks):ticks
 for(const name of missing)available.delete(name)
 const {values,hits}=assessRisk(riskBook,plans,available,Date.now())
 let changed=false
 for(const [name,v] of values){
   if(v.flags&&JSON.stringify(v.flags)!==JSON.stringify(plans[name].flags)){
     plans[name].flags=v.flags;changed=true
   }
 }
 if(changed)try{localStorage.setItem(riskKey,JSON.stringify(plans))}catch{}
 for(const h of hits){
   const label={stop:'止损价',target:'止盈价',limit:'仓位上限'}[h.key]
   const value=h.key==='limit'?pct(h.value/100):precise(h.value)
   deskTools.riskAlert(h.name,label+' '+h.threshold+(h.key==='limit'?'%':'')+' · 当前 '+value)
 }
 if(!dlg.open||tab!=='open')return
 $('#riskCapacity').textContent=missing.length?'行情订阅已满，以下持仓未监测，涉及的仓位提醒暂停。'+missing.join('、'):''
 const lines=[]
 for(const p of riskBook){
   const r=plans[p.name],v=values.get(p.name)
   if(!r)continue
   const state=!r.enabled?'已暂停':replay?'回放暂停':missing.includes(p.name)?'未订阅':!v?'等待新报价':r.limit!=null&&v.weight==null?'等待完整仓位报价':'监测中'
   const parts=[p.name,state]
   if(v)parts.push('报价 '+precise(v.price))
   for(const [k,label] of [['stop','止损'],['target','止盈'],['limit','仓位上限']]){
     if(r[k]!=null)parts.push(label+' '+r[k]+(k==='limit'?'%':'')+(v?.flags?.[k]&&(k!=='limit'||v.weight!=null)?' 已达':''))
   }
   if(v?.weight!=null&&r.limit!=null)parts.push('当前 '+pct(v.weight/100))
   lines.push([p.name,parts.join(' · ')])
 }
 $('#riskCount').textContent='已启用 '+riskSummary().length+' 只'
 const status=JSON.stringify(lines)
 if(lastStatus===status)return
 lastStatus=status
 $('#riskList').replaceChildren(...lines.map(([name,label])=>{
   const button=node('button',label)
   if(label.includes('已达'))button.className='riskHit'
   button.onclick=()=>{$('#riskPanel').open=true;riskSelect.value=name;selectRisk();riskSelect.focus()}
   return button
 }))
}
function updatePlan(next){
 if(localStorage.getItem(key)!==snapshot){riskMsg.textContent='成交已变更，请重新打开日志';return}
 const name=riskSelect.value,old=plans[name]
 if(next){
   riskPlan(riskBook.find(p=>p.name===name),next)
   if(old?.enabled&&next.enabled){
     next.flags={}
     for(const k of ['stop','target','limit'])if(old[k]===next[k])next.flags[k]=old.flags?.[k]
   }
 }
 const updated={...plans}
 if(next)updated[name]=next
 else delete updated[name]
 localStorage.setItem(riskKey,JSON.stringify(updated))
 plans=updated
 bindRisk(book.positions)
 selectRisk();showRisk()
 riskMsg.textContent=next?'已保存':'已移除'
}
riskSelect.onchange=selectRisk
$('#riskForm').oninput=()=>{riskMsg.textContent='';riskPreview()}
$('#riskForm').onsubmit=e=>{e.preventDefault();try{updatePlan(riskSettings())}catch(e){riskMsg.textContent=e.message}}
$('#riskClear').onclick=()=>{try{updatePlan(null)}catch(e){riskMsg.textContent=e.message}}
function reloadRisk(){
 try{
   plans=JSON.parse(localStorage.getItem(riskKey)||'{}')
   const data=JSON.parse(localStorage.getItem(key)||'[]')
   riskBook=account(data,cn,spotJournal).positions
   for(const name of Object.keys(plans)){
     const p=riskBook.find(p=>p.name===name)
     if(!p)delete plans[name]
     else riskPlan(p,plans[name])
   }
 }catch{plans={};riskBook=[]}
 deskTools.refreshRisk()
 if(!cn&&riskSummary().length)subscribe()
}
function monitorRisk(){
 const available=new Map(ticks)
 for(const name of quoteCoverage().missing)available.delete(name)
 const {values}=assessRisk(riskBook,plans,available,Date.now())
 const result=new Map()
 for(const name of riskSummary()){
   const v=values.get(name),r=plans[name],labels=[]
   if(v){
     if(r.stop!=null&&v.price<=r.stop)labels.push('止损')
     if(r.target!=null&&v.price>=r.target)labels.push('止盈')
     if(r.limit!=null&&v.weight!=null&&v.weight>=r.limit)labels.push('仓位上限')
   }
   const pending=!v?'待报价':r.limit!=null&&v.weight==null?'仓位待核':''
   result.set(name,{hit:!!labels.length,text:[...labels,pending].filter(Boolean).join(' · ')||'未触发'})
 }
 return result
}
globalThis.positionRisk={monitor:monitorRisk,names:riskNames,active:riskSummary,quote(){
 if(riskTimer||!riskSummary().length)return
 riskTimer=setTimeout(()=>{riskTimer=null;checkRisk()},250)
}}
reloadRisk()
window.addEventListener('storage',e=>{
 const prefix=cn?'cn:':''
 if(!e.key||e.key===prefix+key||e.key===prefix+riskKey){reloadRisk();if(dlg.open&&tab==='open')checkRisk()}
})
setInterval(()=>{if(riskSummary().length)checkRisk()},15000)
function showPositions(row){
 showRisk()
 for(const s of stocks)if(s.remote&&!s.index)rememberQuote(s)
 const {items,cost,covered,priced,value,profit,rate,top3}=portfolio(book.positions,quotes)
 const partial=priced<items.length
 const tone=(el,n)=>{
   if(n!=null&&Math.abs(n)>epsilon){el.classList.add('jPnl');el.style.setProperty('--pnl',n>0?up:down)}
   return el
 }
 $('#jCount').textContent=items.length+' 只持仓 · 已估值 '+priced+' 只 · '+unit
 update.disabled=!items.length||update.dataset.busy==='1'
 const metrics=$('#jMetrics')
 metrics.replaceChildren()
 for(const [label,v,n] of [['持仓总成本',num(cost)],['已估市值',num(value)],['浮动盈亏',num(profit),profit],['持仓收益率',pct(rate),rate]]){
   const tile=node('div','')
   tile.append(node('small',label),tone(node('b',v),n))
   metrics.append(tile)
 }
 const key=$('#jWeights'),ring=$('#jRing')
 key.replaceChildren()
 const colors=['#48c8b5','#709bff','#f4b962','#bd94fa','#f0859d','#8495aa']
 const groups=items.slice(0,Math.min(5,priced))
 if(priced>5){
   const rest=items.slice(5,priced).reduce((v,p)=>v+p.amount,0)
   groups.push({name:'其他 '+(priced-5)+' 只',amount:rest,weight:rest/value})
 }
 let cursor=0
 const parts=groups.map((p,i)=>{
   const entry=node('div',''),dot=node('i','')
   dot.style.background=colors[i]
   entry.append(dot,node('span',p.title&&p.title!==p.name?p.title:p.name),node('strong',pct(p.weight)))
   entry.title=p.name+' · '+num(p.amount)+' '+unit
   key.append(entry)
   const start=cursor
   cursor+=p.weight*100
   return colors[i]+' '+start+'% '+(i===groups.length-1?100:cursor)+'%'
 })
 ring.style.background=priced?'conic-gradient('+parts.join(',')+')':'var(--edge-ui)'
 $('#jTop3').previousElementSibling.textContent=priced>3?'前 3 大占比':'已估值持仓'
 $('#jTop3').textContent=priced>3?pct(top3):priced+' 只'
 if(!priced)key.textContent=items.length?'暂无有效报价，请刷新估值。':'记录买入成交后可查看持仓分布。'
 const counts=[items.filter(p=>p.pnl>epsilon).length,items.filter(p=>p.pnl< -epsilon).length]
 $('#jBreadth').textContent='盈利 '+counts[0]+'　亏损 '+counts[1]+'　持平 '+(priced-counts[0]-counts[1])
 $('#jCoverage').textContent=partial?'缺价 '+(items.length-priced)+' 只，市值、占比和盈亏仅覆盖成本 '+num(covered)+' '+unit+' 的持仓。':'占比以持仓市值为分母，不含现金。'
 const sort=$('#jSort').value
 if(sort!=='amount')items.sort((a,b)=>a[sort]==null?Number(b[sort]!=null):b[sort]==null?-1:b[sort]-a[sort])
 row([spotJournal?'币种 / 明细':'股票 / 明细','数量','平均成本','成本合计','日线日期','收盘价','市值','占比','浮动盈亏','收益率'],true)
 for(const p of items){
   const link=node('button',p.name)
   link.title=(p.title||p.name)+' · 查看成交明细'
   link.onclick=()=>inspect(p.name)
   const valid=p.pnl!=null
   const stamp=node('span',p.bar?.date||'缺价')
   if(!valid||failed.has(p.name)||p.stale){
     stamp.className='jStale'
     if(!valid&&p.bar)stamp.textContent+=' · 早于成交'
     else if(failed.has(p.name))stamp.textContent+=' · 刷新失败'
     else if(p.stale)stamp.textContent+=' · 旧缓存'
   }
   row([link,precise(p.qty),precise(p.cost/p.qty),num(p.cost),stamp,valid?precise(p.bar.c):'—',num(p.amount),pct(p.weight),tone(node('strong',num(p.pnl)),p.pnl),tone(node('strong',pct(p.rate)),p.rate)])
 }
 return '按全部成交计算当前持仓，使用各标的最近可用的原始日线收盘价。盘中价格可能变化，日期可能不同。点击代码查看成交明细。'
}
function stopUpdate(){
 batch++
 update.dataset.busy='0';update.textContent='刷新估值'
}
dlg.addEventListener('close',stopUpdate)
$('#jSort').onchange=render
update.onclick=async()=>{
 const id=++batch,queue=book.positions.map(p=>p.name),total=queue.length
 let done=0
 update.disabled=true;update.dataset.busy='1';update.textContent='刷新中 0/'+total
 async function worker(){
   while(queue.length&&batch===id){
     const name=queue.shift()
     try{
       const item=await api('history?q='+encodeURIComponent(name)+'&refresh=1')
       if(batch!==id)return
       if(item.name!==name||item.index||!rememberQuote(item))throw Error()
       failed.delete(name)
     }catch{if(batch===id)failed.add(name)}
     if(batch===id)update.textContent='刷新中 '+(++done)+'/'+total
   }
 }
 await Promise.all([worker(),worker(),worker()])
 if(batch===id){stopUpdate();if(tab==='open')render()}
}
let paperBook=null,previousView
globalThis.openPaperLog=()=>{
 if(dlg.open)return
 paperBook=paperDesk.book()
 previousView={tab,month:month.value,last:filter.value,selectedDay}
 tab='history';month.value='';filter.value='';selectedDay=''
 form.hidden=true;error.textContent=''
 $('#simExport').hidden=false
 dlg.classList.add('paperMode')
 $('#journalTitle').textContent='模拟盘交易日志'
 render();dlg.showModal()
}
globalThis.refreshPaperLog=()=>{
 if(paperBook&&dlg.open){paperBook=paperDesk.book();render()}
}
dlg.addEventListener('close',()=>{
 if(!paperBook)return
 paperBook=null
 $('#simExport').hidden=true
 dlg.classList.remove('paperMode')
 $('#journalTitle').textContent='交易日志'
 tab=previousView.tab;month.value=previousView.month;selectedDay=previousView.selectedDay
 filter.replaceChildren(new Option(previousView.last,previousView.last))
})
function render(){
 const source=paperBook||book
 const last=filter.value
 filter.replaceChildren(new Option(spotJournal?i18n.t('全部币种'):'全部股票',''))
 for(const name of [...new Set(source.events.map(t=>t.name))].sort())filter.add(new Option(name,name,false,name===last))
 const match=t=>!filter.value||t.name===filter.value
 const scoped=source.events.filter(match)
 const isCalendar=tab==='calendar'
 if(isCalendar&&!month.value)month.value=scoped.at(-1)?.time.slice(0,7)||now().slice(0,7)
 const events=scoped.filter(t=>t.time.startsWith(month.value))
 cal.hidden=!isCalendar
 const isOpen=tab==='open'
 holdings.hidden=!isOpen
 filter.hidden=$('#jMonthPick').hidden=$('#jAll').hidden=isOpen
 $('#jMonthText').textContent=month.value?month.value.replace('-',' 年 ')+' 月':'全部月份'
 const comparing=tab==='execution'
 $('#jTrend').hidden=isCalendar||isOpen||comparing
 $('#jMetrics').hidden=comparing
 const detail=isCalendar?paintMonth(events):events
 if(comparing){$('#jCount').textContent='按买入月份筛选 · 跨月匹配卖出'}
 else if(!isOpen){
 const stat=summary(events)
 $('#jCount').textContent=events.length+' 笔成交 · '+stat.sales+' 笔卖出'
 const metrics=$('#jMetrics')
 metrics.replaceChildren()
 for(const [title,value,raw] of [['已实现盈亏',num(stat.profit),stat.profit],['卖出收益率',pct(stat.rate)],['卖出胜率',pct(stat.wins)],['成交税费',num(stat.fees)]]){
   const tile=node('div',''),val=node('b',value)
   if(Number.isFinite(raw)&&Math.abs(raw)>epsilon)val.style.color=contrast(raw>0?up:down)
   tile.append(node('small',title),val)
   metrics.append(tile)
 }
 trend(events)
 }
 const table=$('#jTable')
 table.replaceChildren()
 function row(values,header=false){
   const tr=table.insertRow()
   for(const v of values){
     const cell=node(header?'th':'td','')
     cell.append(v);tr.append(cell)
   }
 }
 for(const btn of $('#jTabs').children)btn.classList.toggle('on',btn.dataset.tab===tab)
 let hint=''
 if(tab==='history'||isCalendar){
   row(['时间','代码','方向','数量','成交价','税费','已实现','策略 / 笔记',...(paperBook?[]:['操作'])],true)
   for(const t of detail.slice().reverse()){
     const tools=node('div','')
     const edit=node('button','编辑'),remove=node('button','删除')
     edit.onclick=()=>editor(t.index)
     remove.onclick=()=>{
       if(!confirm('删除 '+t.name+' '+t.time.replace('T',' ')+' 这笔成交？'))return
       try{save(entries.filter((_,i)=>i!==t.index))}catch(e){error.textContent=e.message}
     }
     const jump=node('button','定位')
     jump.title='打开日线并启用成交标记'
     jump.onclick=()=>locateTrade(t)
     tools.append(edit,remove,jump)
     row([t.time.replace('T',' '),t.name,t.side==='buy'?'买入':'卖出',precise(t.qty),precise(t.price),num(t.fee),num(t.pnl),i18n.own(node('span',[t.plan?i18n.t('计划买入'):'',t.tag,t.note].filter(Boolean).join(' · ')||'—')),...(paperBook?[]:[tools])])
   }
 }else if(comparing){
   row(['买入时间','代码','计划 / 实际买价','买价偏差','计划 / 实买股数','已卖 / 剩余','卖出均价','计划止损 / 止盈','计划盈亏区间','实际已实现'],true)
   for(const lot of book.executions.slice().reverse()){
     const t=lot.buy,p=t.plan
     if(!match(t)||!t.time.startsWith(month.value))continue
     const delta=(t.price-p.entry)/p.entry
     row([t.time.replace('T',' '),t.name,precise(p.entry)+' / '+precise(t.price),(delta>0?'+':'')+pct(delta),
       precise(p.qty)+' / '+precise(t.qty),precise(lot.sold)+' / '+precise(lot.left),lot.sold?precise(lot.proceeds/lot.sold):'—',
       precise(p.stop)+' / '+precise(p.target),num((p.stop-p.entry)*p.qty-p.fee)+' 至 '+num((p.target-p.entry)*p.qty-p.fee),lot.sold?num(lot.pnl):'未卖出'])
   }
   hint='从交易计划记录买入后，按同一股票全部买入的先后顺序匹配卖出，按股分摊税费。计划区间按计划股数估算，实际仅含已卖部分。与日志加权平均成本口径可能不同。'
 }else if(tab==='open'){
   hint=showPositions(row)
 }else{
   const byMonth=tab==='month',byTag=tab==='tag'
   row([byMonth?'月份':byTag?'策略':'代码','成交笔数','卖出笔数','税费','已实现盈亏','收益率','胜率'],true)
   const groups=new Map()
   for(const t of events){
     const k=byMonth?t.time.slice(0,7):byTag?t.tag||'未标注':t.name
     if(!groups.has(k))groups.set(k,[])
     groups.get(k).push(t)
   }
   for(const [k,list] of [...groups].reverse()){
     const s=summary(list)
     row([byTag&&k!=='未标注'?i18n.own(node('span',k)):k,String(list.length),String(s.sales),num(s.fees),num(s.profit),pct(s.rate),pct(s.wins)])
   }
   if(byTag)hint='盈亏按卖出时填写的策略归类，同一股票共用平均成本。'
 }
 if(table.rows.length===1){
   hint='暂无记录。'+hint
   if(comparing&&!paperBook){
     const td=table.insertRow().insertCell()
     td.colSpan=10;td.className='jEmptyCell'
     td.append(node('span','暂无关联交易计划的买入记录　'))
     const cta=node('button','＋ 新建交易计划')
     cta.className='on'
     cta.onclick=()=>$('#sizeJournal').click()
     td.append(cta)
   }
 }
 $('#jHint').textContent=hint+(paperBook?' 模拟成交自动记账，只读。按加权平均成本计算，使用模拟成交时的市场时间。':'')
}
function now(){
 const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:spotJournal?'UTC':cn?'Asia/Shanghai':'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts()
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]))
 return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute
}
let linkedPlan=null
function editor(i){
 linkedPlan=entries[i]?.plan||null
 $('#jCode').readOnly=$('#jSide').disabled=!!linkedPlan
 $('#jPlanHint').hidden=!linkedPlan
 if(linkedPlan)$('#jPlanHint').textContent='关联计划 · 买入 '+linkedPlan.entry+' × '+linkedPlan.qty+(spotJournal?'':' 股')
 editing=i
 const t=entries[i]||{name:(tab!=='open'&&filter.value)||(stock.remote&&!stock.index?stock.name:''),time:now(),side:'buy',fee:0}
 for(const [id,k] of Object.entries({Code:'name',Side:'side',Time:'time',Price:'price',Qty:'qty',Fee:'fee',Tag:'tag',Note:'note'}))$('#j'+id).value=t[k]??''
 form.hidden=false;error.textContent=''
 $('#jSave').textContent=i<0?'保存成交':'保存修改'
 $('#jPrice').focus()
}
globalThis.journalFill=(name,plan,note,source)=>{
 if(dlg.open&&!form.hidden&&($('#jQty').value||$('#jPrice').value||$('#jNote').value||$('#jTag').value||Number($('#jFee').value)>0||$('#jSide').value==='sell'||editing>=0))return false
 load()
 source.close()
 tab='history';filter.value='';month.value=''
 render()
 if(!dlg.open)dlg.showModal()
 editor(-1)
 linkedPlan=plan
 $('#jCode').value=name;$('#jCode').readOnly=true
 $('#jSide').value='buy';$('#jSide').disabled=true
 $('#jPrice').value=plan.entry;$('#jQty').value=plan.qty
 $('#jFee').value=''
 $('#jNote').value=note
 $('#jPlanHint').hidden=false
 $('#jPlanHint').textContent='计划预填 · 请核对实际成交时间、价格、数量，填写本次税费（无费用填 0）。确认保存后计入日志。'
 dlg.scrollTop=0
 $('#jPrice').focus()
 return true
}
form.onsubmit=e=>{
 e.preventDefault()
 let name=val('Code').toUpperCase()
 if(cn&&/^\d{6}$/.test(name))name+=/^(60|68)/.test(name)?'.SH':name.startsWith('92')?'.BJ':'.SZ'
 const t={name,time:val('Time'),side:val('Side'),qty:+val('Qty'),price:+val('Price'),fee:+val('Fee'),tag:val('Tag'),note:val('Note')}
 try{
   if(spotJournal&&+t.qty.toFixed(8)!==t.qty)throw Error('交易单位最多 8 位小数')
   if(t.time>now())throw Error('成交时间不能晚于当前市场时间')
   if(linkedPlan)t.plan=linkedPlan
   const data=entries.slice()
   data[editing<0?data.length:editing]=t
   save(data)
   filter.value='';month.value='';tab='history';render()
 }catch(e){error.textContent=e.message}
}
$('#jCancel').onclick=()=>{form.hidden=true;error.textContent=''}
$('#jNew').onclick=()=>editor(-1)
$('#jAll').onclick=()=>{month.value='';selectedDay='';if(tab==='calendar')tab='history';render()}
const stepMonth=delta=>{
 const base=month.value||now().slice(0,7)
 const [y,m]=base.split('-').map(Number)
 const d=new Date(Date.UTC(y,m-1+delta,1))
 month.value=d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')
 selectedDay='';render()
}
$('#jMonthPrev').onclick=()=>stepMonth(-1)
$('#jMonthNext').onclick=()=>stepMonth(1)
$('#jTabs').onclick=e=>{if(e.target.dataset.tab){tab=e.target.dataset.tab;selectedDay='';if(tab!=='history')form.hidden=true;render()}}
filter.onchange=()=>{selectedDay='';render()}
const showTrades=$('#jMarkers'),tip=$('#jTradeTip'),pref='watchdesk.journal.markers'
let cache,focusTrade=null
function syncTrades(){
 cache=null;focusTrade=null
 if(showTrades.checked)load()
 scheduleDraw()
}
showTrades.onchange=()=>{
 try{
   localStorage.setItem(pref,showTrades.checked?'1':'0')
   syncTrades()
 }catch{showTrades.checked=false;error.textContent='无法读取交易日志或保存显示偏好';scheduleDraw()}
}
try{
 showTrades.checked=localStorage.getItem(pref)==='1'
 if(showTrades.checked)syncTrades()
}catch{showTrades.checked=false}
window.addEventListener('storage',e=>{
 const prefix=cn?'cn:':''
 if(e.key!==null&&e.key!==prefix+pref&&e.key!==prefix+key)return
 // Never replace the state of an open editor from another window.
 if(dlg.open)return
 try{showTrades.checked=localStorage.getItem(pref)==='1';syncTrades()}catch{showTrades.checked=false;scheduleDraw()}
})
dlg.addEventListener('close',()=>{
 if(showTrades.checked){
   try{if(localStorage.getItem(key)!==snapshot)syncTrades()}catch{showTrades.checked=false}
 }
 scheduleDraw()
})
function locateTrade(t){
 if(replay){error.textContent='请先结束 K 线回放';return}
 const item=stocks.find(s=>s.remote&&!s.index&&s.name===t.name)
 if(!item){error.textContent='请先搜索并加载 '+t.name+' 的行情';return}
 const day=t.time.slice(0,10)
 if(!item.data.some(r=>r.date===day)){error.textContent=day+' 没有对应日线，无法定位';return}
 showTrades.checked=true;showTrades.onchange()
 if(!showTrades.checked)return
 deskTools.zoomBoard(null)
 $('#calendarPeriods [data-mode="D"]').click()
 if(stock!==item)choose(item)
 const index=rows.findIndex(b=>b.date===day)
 if(index<0||stock!==item||mode!=='D'){error.textContent='当前图表无法定位该笔成交';return}
 dlg.close()
 end=Math.min(rows.length,Math.max(count,index+Math.ceil(count/2)))
 hover=null
 focusTrade={item,day,expires:Date.now()+5000}
 draw()
 setTimeout(scheduleDraw,5100)
}
globalThis.journalOverlay=(g,{start,end,x,y,width,A,idx,empty})=>{
 tip.hidden=true
 if(!showTrades.checked||!book||!stock.remote||stock.index||replay||A<84||globalThis.cnView?.active)return
 if(!cache||cache.rows!==rows||cache.book!==book||cache.stock!==stock||cache.mode!==mode){
   cache={rows,book,stock,mode,groups:tradeBars(book.events,stock.name,rows,mode,stock.data)}
 }
 const groups=cache.groups
 if(!groups.size)return
 if(hover||focusTrade?.item!==stock||mode!=='D'||Date.now()>focusTrade?.expires)focusTrade=null
 g.save()
 g.beginPath();g.rect(0,0,width,A);g.clip()
 g.setLineDash([]);g.textAlign='center';g.textBaseline='middle';g.font='bold 11px Segoe UI'
 const readings=$('#readings')
 const top=Math.min(A-22,readings.offsetTop+readings.offsetHeight+9)
 let detail=null,anchor=0
 for(let j=start;j<end;j++){
   const list=groups.get(j)
   if(!list)continue
   const bar=rows[j],px=x(j-start)
   const active=hover?!empty&&hover.y<=A&&hover.x<width&&j===start+idx:focusTrade?.day===bar.date
   if(active){
     detail=list;anchor=px
     if(!hover){
       showReadings(bar,j)
       g.fillStyle='rgba(95,165,240,.15)'
       g.fillRect(px-step/2,0,step,A)
     }
   }
   for(const buy of [true,false]){
     if(!list.some(t=>(t.side==='buy')===buy))continue
     const color=buy?'#ffd36b':'#75caff'
     const py=Math.max(px<readings.offsetLeft+readings.offsetWidth+8?top:11,Math.min(A-11,y(buy?bar.l:bar.h)+(buy?29:-29)))
     const size=step<8&&!active?Math.max(2,step*.38):8
     g.fillStyle=color;g.strokeStyle='#101827';g.lineWidth=1.5
     g.beginPath();g.arc(px,py,size,0,Math.PI*2);g.fill();g.stroke()
     if(size===8){g.fillStyle='#101827';g.fillText(buy?'B':'S',px,py)}
   }
 }
 g.restore()
 if(!detail)return
 tip.replaceChildren(node('strong','成交日志 · 原始成交价 · '+unit))
 for(const t of detail.slice(0,Math.max(1,Math.min(5,Math.floor((A-58)/22))))){
   tip.append(node('div',t.time.replace('T',' ')+'　'+(t.side==='buy'?'买入':'卖出')+' '+precise(t.qty)+(spotJournal?' × ':' 股 × ')+precise(t.price)+'　税费 '+num(t.fee)+(t.pnl==null?'':'　盈亏 '+num(t.pnl))))
 }
 if(detail.length>=tip.childElementCount)tip.append(node('small','共 '+detail.length+' 笔，完整明细请查看日志'))
 tip.style.left=anchor>width/2?'8px':'auto'
 tip.style.right=anchor>width/2?'auto':(cv.clientWidth-width+8)+'px'
 tip.style.maxWidth=Math.max(1,width-16)+'px'
 tip.style.top=Math.max(5,A-46-22*tip.childElementCount)+'px'
 tip.hidden=false
}
$('#jClose').onclick=()=>dlg.close()
if(spotJournal){
 $('#jCode').parentNode.firstChild.textContent=i18n.t('币种')
 $('#jTime').parentNode.firstChild.textContent=i18n.t('成交时间')+' UTC'
 $('#jQty').min=$('#jQty').step='0.00000001'
 $('#jPrice').min='0.00000000000001'
 $('#jQty').parentNode.firstChild.textContent=i18n.t('数量')
}
$('#jMarket').textContent=spotJournal?i18n.t('虚拟货币 · 美元 · UTC'):cn?'A 股 · 人民币 · 北京时间':'美股 · 美元 · 美东时间'
$('#jCode').placeholder=spotJournal?'BTCUSD':cn?'600519.SH':'AAPL'
$('#positionsOpen').onclick=e=>{
 if(!dlg.open){e.stopPropagation();tab='open';$('#journalOpen').click()}
}
$('#journalOpen').onclick=()=>{
 try{
   load();form.hidden=true;error.textContent=''
   render();dlg.showModal()
   if(tab==='open'){selectRisk();checkRisk()}
 }catch{notice('交易日志读取失败，原始记录已保留')}
}
$('#simExport').onclick=()=>{
 if(!paperBook)return
 const a=node('a','')
 const data={type:'WatchDesk-paper',currency:unit,simulatedFills:paperBook.events}
 a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
 a.download='WatchDesk-paper-'+unit+'-'+now().slice(0,10)+'.json'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('#jExport').onclick=()=>{
 if(paperBook)return
 const a=node('a','')
 a.href=URL.createObjectURL(new Blob([JSON.stringify({unit,entries,venue:spotJournal?spotVenue:undefined},null,2)],{type:'application/json'}))
 a.download='WatchDesk-'+unit+'-'+now().slice(0,10)+'.json'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('#jRestore').onclick=()=>$('#jFile').click()
$('#jFile').onchange=async e=>{
 const file=e.target.files[0]
 e.target.value=''
 if(!file)return
 try{
   if(file.size>5000000)throw Error('文件过大')
   const data=JSON.parse(await file.text())
   if((data.venue!==undefined&&data.venue!==(spotJournal?spotVenue:undefined))||data.unit!==unit||!Array.isArray(data.entries))throw Error('请选择本市场的日志备份')
   if(spotJournal&&!data.venue&&!confirm(i18n.t('旧备份没有交易所标记，请确认属于当前交易所。旧时间将按原值保留。')))return
   account(data.entries,cn,spotJournal)
   const current=now()
   if(data.entries.some(t=>t.time>current))throw Error('备份中包含未来成交')
   if(confirm('用备份中的 '+data.entries.length+' 笔成交替换当前市场的 '+entries.length+' 笔记录？'))save(data.entries)
 }catch(e){error.textContent=e.message}
}
})()
