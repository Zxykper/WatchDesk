;(function(){
const epsilon=1e-8
function account(records,cn){
 const positions=new Map(),events=[]
 const format=cn?/^(?:(?:60|68)\d{4}\.SH|(?:00|30)\d{4}\.SZ|92\d{4}\.BJ)$/:/^[A-Z][A-Z0-9]{0,8}(-[A-Z]{1,2})?$/
 for(const t of records.map((t,index)=>({...t,index})).sort((a,b)=>a.time.localeCompare(b.time))){
   const {name,time,side,price,qty,fee}=t
   if(typeof name!=='string'||!format.test(name))throw Error(cn?'请输入 A 股代码，如 600519.SH':'请输入美股代码，如 AAPL')
   if(typeof time!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(time)||!Number.isFinite(Date.parse(time+'Z'))||new Date(time+'Z').toISOString().slice(0,16)!==time)throw Error('请检查成交时间')
   if(!['buy','sell'].includes(side)||![qty,price,fee].every(n=>Number.isFinite(n)&&n<=1e12)||qty<1e-6||price<1e-6||fee<0||cn&&!Number.isInteger(qty))throw Error('请检查成交价、数量和税费，A 股数量须为整数股')
   if(typeof t.tag!=='string'||t.tag.length>32||typeof t.note!=='string'||t.note.length>300)throw Error('标签或笔记格式不正确')
   const p=positions.get(name)||{name,qty:0,cost:0}
   let basis=0,pnl=null
   if(side==='buy'){
     p.cost+=qty*price+fee;p.qty+=qty
   }else{
     if(qty>p.qty+epsilon)throw Error(name+' 在 '+time.replace('T',' ')+' 可卖数量不足，请先补录买入')
     basis=Math.abs(qty-p.qty)<epsilon?p.cost:p.cost*qty/p.qty
     pnl=qty*price-fee-basis
     p.qty-=qty;p.cost-=basis
     if(p.qty<epsilon){p.qty=0;p.cost=0}
   }
   p.date=time.slice(0,10)
   positions.set(name,p)
   events.push({...t,pnl,basis})
 }
 return {events,positions:[...positions.values()].filter(p=>p.qty>0)}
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
function mark(p,bar){
 return bar&&bar.date>=p.date&&Number.isFinite(bar.c)?bar.c*p.qty-p.cost:null
}
if(typeof module!=='undefined'){module.exports={account,summary,mark,calendar};return}
const key='watchdesk.journal.v1',cn=chinaMarket,unit=cn?'CNY':'USD'
const dlg=$('#journal'),form=$('#jForm'),error=$('#jError'),filter=$('#jSymbol'),month=$('#jMonth')
const val=id=>$('#j'+id).value.trim()
const num=n=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const precise=n=>n.toLocaleString('en-US',{maximumFractionDigits:6})
const pct=n=>n==null?'—':(100*n).toFixed(2)+'%'
const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el}
let entries=[],snapshot,editing=-1,tab='history',book
function load(){
 snapshot=localStorage.getItem(key)
 const data=JSON.parse(snapshot??'[]')
 book=account(data,cn)
 entries=data
}
function save(data){
 const next=account(data,cn),json=JSON.stringify(data)
 if(localStorage.getItem(key)!==snapshot)throw Error('日志已在其他窗口更新，请重新打开')
 localStorage.setItem(key,json)
 snapshot=json;entries=data;book=next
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
 for(const label of '一二三四五六日')grid.append(node('small',label))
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
function render(){
 const last=filter.value
 filter.replaceChildren(new Option('全部股票',''))
 for(const name of [...new Set(entries.map(t=>t.name))].sort())filter.add(new Option(name,name,false,name===last))
 const match=t=>!filter.value||t.name===filter.value
 const scoped=book.events.filter(match)
 const isCalendar=tab==='calendar'
 if(isCalendar&&!month.value)month.value=scoped.at(-1)?.time.slice(0,7)||now().slice(0,7)
 const events=scoped.filter(t=>t.time.startsWith(month.value))
 cal.hidden=!isCalendar
 $('#jTrend').hidden=isCalendar
 const detail=isCalendar?paintMonth(events):events
 const stat=summary(events)
 $('#jCount').textContent=events.length+' 笔成交 · '+stat.sales+' 笔卖出'
 const metrics=$('#jMetrics')
 metrics.replaceChildren()
 for(const [title,value] of [['已实现盈亏',num(stat.profit)],['卖出收益率',pct(stat.rate)],['卖出胜率',pct(stat.wins)],['成交税费',num(stat.fees)]]){
   const tile=node('div','')
   tile.append(node('small',title),node('b',value))
   metrics.append(tile)
 }
 trend(events)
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
   row(['时间','代码','方向','数量','成交价','税费','已实现','策略 / 笔记','操作'],true)
   for(const t of detail.slice().reverse()){
     const tools=node('div','')
     const edit=node('button','编辑'),remove=node('button','删除')
     edit.onclick=()=>editor(t.index)
     remove.onclick=()=>{
       if(!confirm('删除 '+t.name+' '+t.time.replace('T',' ')+' 这笔成交？'))return
       try{save(entries.filter((_,i)=>i!==t.index))}catch(e){error.textContent=e.message}
     }
     tools.append(edit,remove)
     row([t.time.replace('T',' '),t.name,t.side==='buy'?'买入':'卖出',precise(t.qty),precise(t.price),num(t.fee),num(t.pnl),[t.tag,t.note].filter(Boolean).join(' · ')||'—',tools])
   }
 }else if(tab==='open'){
   row(['代码','持仓数量','平均成本','成本合计','日线日期','收盘价','浮动盈亏','收益率'],true)
   let total=0,missing=0,priced=0
   for(const p of book.positions.filter(match)){
     const b=stocks.find(s=>s.remote&&s.name===p.name)?.data.at(-1)
     const unreal=mark(p,b)
     if(unreal==null)missing++;else{total+=unreal;priced++}
     row([p.name,precise(p.qty),precise(p.cost/p.qty),num(p.cost),b?.date||'—',unreal==null?'—':precise(b.c),num(unreal),pct(unreal==null?null:unreal/p.cost)])
   }
   hint='当前持仓跨月汇总，按已加载的不复权日线估值。浮动盈亏合计 '+num(priced?total:null)+(missing?'，已排除 '+missing+' 只缺价或行情早于成交的股票':'')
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
     row([k,String(list.length),String(s.sales),num(s.fees),num(s.profit),pct(s.rate),pct(s.wins)])
   }
   if(byTag)hint='盈亏按卖出时填写的策略归类，同一股票共用平均成本。'
 }
 if(table.rows.length===1)hint='暂无记录。'+hint
 $('#jHint').textContent=hint
}
function now(){
 const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:cn?'Asia/Shanghai':'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts()
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]))
 return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute
}
function editor(i){
 editing=i
 const t=entries[i]||{name:filter.value||(stock.remote&&!stock.index?stock.name:''),time:now(),side:'buy',fee:0}
 for(const [id,k] of Object.entries({Code:'name',Side:'side',Time:'time',Price:'price',Qty:'qty',Fee:'fee',Tag:'tag',Note:'note'}))$('#j'+id).value=t[k]??''
 form.hidden=false;error.textContent=''
 $('#jSave').textContent=i<0?'保存成交':'保存修改'
 $('#jPrice').focus()
}
form.onsubmit=e=>{
 e.preventDefault()
 let name=val('Code').toUpperCase()
 if(cn&&/^\d{6}$/.test(name))name+=/^(60|68)/.test(name)?'.SH':name.startsWith('92')?'.BJ':'.SZ'
 const t={name,time:val('Time'),side:val('Side'),qty:+val('Qty'),price:+val('Price'),fee:+val('Fee'),tag:val('Tag'),note:val('Note')}
 try{
   if(t.time>now())throw Error('成交时间不能晚于当前市场时间')
   const data=entries.slice()
   data[editing<0?data.length:editing]=t
   save(data)
   filter.value='';month.value='';tab='history';render()
 }catch(e){error.textContent=e.message}
}
$('#jCancel').onclick=()=>{form.hidden=true;error.textContent=''}
$('#jNew').onclick=()=>editor(-1)
$('#jAll').onclick=()=>{month.value='';selectedDay='';if(tab==='calendar')tab='history';render()}
$('#jTabs').onclick=e=>{if(e.target.dataset.tab){tab=e.target.dataset.tab;selectedDay='';render()}}
filter.onchange=month.onchange=()=>{if(!month.validity.valid)month.value='';selectedDay='';render()}
$('#jClose').onclick=()=>dlg.close()
$('#jMarket').textContent=cn?'A 股 · 人民币 · 北京时间':'美股 · 美元 · 美东时间'
$('#jCode').placeholder=cn?'600519.SH':'AAPL'
$('#journalOpen').onclick=()=>{
 try{
   load();form.hidden=true;error.textContent=''
   render();dlg.showModal()
   if(!entries.length)editor(-1)
 }catch{notice('交易日志读取失败，原始记录已保留')}
}
$('#jExport').onclick=()=>{
 const a=node('a','')
 a.href=URL.createObjectURL(new Blob([JSON.stringify({unit,entries},null,2)],{type:'application/json'}))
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
   if(data.unit!==unit||!Array.isArray(data.entries))throw Error('请选择本市场的日志备份')
   account(data.entries,cn)
   const current=now()
   if(data.entries.some(t=>t.time>current))throw Error('备份中包含未来成交')
   if(confirm('用备份中的 '+data.entries.length+' 笔成交替换当前市场的 '+entries.length+' 笔记录？'))save(data.entries)
 }catch(e){error.textContent=e.message}
}
})()
