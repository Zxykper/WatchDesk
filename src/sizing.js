;(function(){
const fields=['capital','budget','entry','stop','target','lot','fee']
// Decimal prices are converted before subtraction so exact lot boundaries stay exact.
function calculate(plan,spot=false){
 const digits=spot?14:6,scale=10n**BigInt(digits),units=spot?100000000n:1n
 function fixed(value){
   if(!Number.isFinite(value)||value<0||value>1e12||Number(value.toFixed(digits))!==value)throw Error(spot?'价格最多 14 位小数':'请输入不超过 6 位小数的非负数')
   const [whole,fraction]=value.toFixed(digits).split('.')
   return BigInt(whole)*scale+BigInt(fraction)
 }
 if(spot&&(!(plan.lot>=1e-8&&plan.lot<=1e9)||+plan.lot.toFixed(8)!==plan.lot))throw Error('交易单位最多 8 位小数')
 if(!spot&&(!Number.isSafeInteger(plan.lot)||plan.lot<1||plan.lot>1e9))throw Error('交易单位须为正整数')
 const [capital,budget,entry,stop,target,,fee]=fields.map(k=>fixed(plan[k]))
 if(!capital||!budget||budget>capital)throw Error('本金与亏损预算须大于零，预算不能高于本金')
 if(!stop||stop>=entry||entry>=target)throw Error('请确保 0 < 止损价 < 买入价 < 止盈价')
 const lot=spot?fixed(plan.lot)*units/scale:BigInt(plan.lot)
 const cash=capital>fee?(capital-fee)*units/entry:0n
 const risk=budget>fee?(budget-fee)*units/(entry-stop):0n
 const qty=(cash<risk?cash:risk)/lot*lot
 if(qty>BigInt(Number.MAX_SAFE_INTEGER))throw Error('数量过大，请检查本金和价格')
 const money=n=>Number(n)/Number(scale*units)
 const loss=qty?money((entry-stop)*qty+fee*units):0
 const gain=qty?money((target-entry)*qty-fee*units):0
 const amount=money(entry*qty)
 return {qty:Number(qty)/Number(units),amount,loss,gain,ratio:loss&&gain>0?gain/loss:null,
   percent:amount/plan.capital*100,limit:cash===risk?'本金与风险预算':cash<risk?'可用本金':'风险预算'}
}
function reached(p,tick,now){
 if(!tick||tick.noTrades||!Number.isFinite(tick.price)||tick.price<=0||!Number.isFinite(tick.time)||tick.time>now||now-tick.time>90000)return false
 return p.alert==='above'?tick.price>=p.entry:p.alert==='below'&&tick.price<=p.entry
}
if(typeof module!=='undefined'){module.exports={calculate,reached};return}
const spotSize=!!globalThis.cryptoMarket
if(spotSize){
 $('#sizeStock').parentNode.firstChild.textContent=i18n.t('币种')
 $('#szLot').min=$('#szLot').step='0.00000001'
 $('#szLot').parentNode.firstChild.textContent=i18n.t('交易单位')
}
const dialog=$('#sizing'),select=$('#sizeStock'),result=$('#sizeResult'),message=$('#sizeMessage')
const key='watchdesk.sizing.v1'
const money=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:spotSize?14:6})
const input=k=>$('#sz'+k[0].toUpperCase()+k.slice(1))
let plans={},saved=''
function load(){
 saved=localStorage.getItem(key)
 plans=JSON.parse(saved||'{}')
 if(!plans||Array.isArray(plans)||typeof plans!=='object')throw Error('本地计划格式异常')
}
try{load()}catch{plans={}}
function read(){
 const plan={alert:$('#sizeAlert').value,note:$('#szNote').value.trim(),show:$('#sizeOverlay').checked}
 for(const k of fields){
   const el=input(k)
   if(!el.value)throw Error(spotSize?'请填写本金、风险预算和计划价格':'填写本金、风险预算和计划价格后查看可买股数。')
   plan[k]=el.valueAsNumber
 }
 return plan
}
function text(tag,str){const el=document.createElement(tag);el.textContent=str;return el}
function preview(){
 result.replaceChildren(text('small','计划买入数量'))
 message.textContent=''
 $('#sizeSave').disabled=true
 try{
   const v=calculate(read(),spotSize)
   result.append(text('strong',v.qty.toLocaleString('en-US',{maximumFractionDigits:8})+(spotSize?'':' 股')))
   for(const [name,value] of [['买入金额',money(v.amount)],['本金占用（不含费）',v.percent.toFixed(2)+'%'],['止损位预计亏损',money(v.loss)],['止盈位预计净收益',money(v.gain)],['风险 ∶ 收益',v.ratio?'1 ∶ '+v.ratio.toFixed(2):'—']]){
     const row=document.createElement('div')
     row.append(text('span',name),text('b',value));result.append(row)
   }
   result.append(text('small','限制因素 · '+v.limit))
   if(!v.qty)throw Error('当前预算不足以买入一个交易单位')
   if(v.gain<=0)throw Error('止盈收益不足以覆盖费用')
   $('#sizeSave').disabled=!select.value
 }catch(e){result.append(text('p',e.message))}
}
function current(){
 return [stock,...stocks].find(s=>s.remote&&!s.index&&s.name===select.value)
}
function populate(){
 const plan=plans[select.value],b=current()?.data.at(-1)
 const defaults={lot:spotSize?1e-8:chinaMarket?100:1,entry:b?.c,fee:0}
 for(const k of fields)input(k).value=plan?.[k]??defaults[k]??''
 $('#szNote').value=plan?.note||''
 $('#sizeOverlay').checked=plan?.show??true
 $('#sizeAlert').value=plan?.alert||''
 $('#sizeFill').disabled=!plan
 $('#sizeState').textContent=plan?.alert?(quoteCoverage().missing.includes(select.value)?'订阅已满，暂未监测':'提醒已启用'):plan?.triggered?'已触发 · '+etStamp(plan.triggered):plan?'已保存':'保存后可记录成交'
 $('#sizeRemove').hidden=!plan
 $('#sizeQuote').disabled=!b
 $('#sizeStamp').textContent=b?b.date+' · 原始收盘 '+money(b.c):'暂无已加载日线'
 preview()
 if(!select.value)message.textContent='可试算，保存前请先加载个股行情。'
}
function open(){
 try{load()}catch{notice('无法读取本地交易计划，已保留原数据');return}
 const symbols=new Set([stock,...stocks].filter(s=>s.remote&&!s.index).map(s=>s.name))
 for(const name of Object.keys(plans))symbols.add(name)
 select.replaceChildren(...[...symbols].map(n=>new Option(n+(plans[n]?' · 已保存':''),n)))
 if(!symbols.size)select.add(new Option('试算',''))
 $('#sizeUnit').textContent=spotSize?i18n.t('虚拟货币')+' · USD':chinaMarket?'A 股 · CNY':'美股 · USD'
 populate();dialog.showModal()
}
function persist(next){
 if(localStorage.getItem(key)!==saved)throw Error('其他窗口更新了计划，请重新打开')
 const json=JSON.stringify(next)
 localStorage.setItem(key,json)
 plans=next;saved=json
 syncAlerts()
 scheduleDraw()
}
function active(){
 return Object.keys(plans).filter(n=>['above','below'].includes(plans[n]?.alert))
}
function syncAlerts(){
 deskTools.refreshRisk()
 if(chinaMarket){
   if(online&&active().length)queueSnapshot()
 }else subscribe()
}
function checkAlerts(){
 if(replay)return
 const names=active()
 if(!names.length)return
 const {missing}=quoteCoverage()
 for(const name of names){
   const plan=plans[name],tick=ticks.get(name)
   if(missing.includes(name)||!reached(plan,tick,Date.now()))continue
   try{
     persist({...plans,[name]:{...plan,alert:'',triggered:tick.time}})
   }catch{continue}
   if(dialog.open&&select.value===name){
     $('#sizeAlert').value=''
     $('#sizeState').textContent='已触发 · '+etStamp(tick.time)
     message.textContent='计划价已触发，提醒已关闭。'
   }
   deskTools.riskAlert(name,(plan.alert==='above'?'报价 ≥ ':'报价 ≤ ')+plan.entry+' · 当前 '+tick.price,'交易计划')
 }
}
globalThis.planAlerts={active,checkAlerts,open(name){
 open()
 if(dialog.open){select.value=name;populate()}
}}
if(active().length)syncAlerts()
$('#sizeFill').onclick=()=>{
 try{
   const p=read(),v=calculate(p,spotSize),name=select.value
   if(!name||!v.qty||v.gain<=0)return
   if(localStorage.getItem(key)!==saved)throw Error('计划已变更，请重新打开后再记录')
   if(!plans[name]||fields.some(k=>plans[name][k]!==p[k])||p.note!==plans[name].note||p.show!==plans[name].show||p.alert!==(plans[name].alert||'')){
     message.textContent='请先保存计划，确认参数后再记录成交。'
     return
   }
   const snapshot={entry:p.entry,target:p.target,stop:p.stop,fee:p.fee,qty:v.qty}
   if(!globalThis.journalFill(name,snapshot,p.note,dialog))message.textContent='请先保存或取消正在编辑的成交。'
 }catch(e){message.textContent=e.message}
}
$('#sizeOpen').onclick=$('#sizeJournal').onclick=open
$('#sizeClose').onclick=()=>dialog.close()
$('#sizeForm').oninput=preview
select.onchange=populate
$('#sizeQuote').onclick=()=>{input('entry').value=current()?.data.at(-1)?.c??'';preview()}
$('#sizeForm').onsubmit=e=>{
 e.preventDefault()
 try{
   const plan=read(),v=calculate(plan,spotSize)
   if(!select.value||!v.qty||v.gain<=0)return
   persist({...plans,[select.value]:plan})
   dialog.close()
   checkAlerts()
   notice(select.value+' 计划已保存'+(plan.show?' · 在该股最新原始 K 线上查看':''))
 }catch(e){message.textContent=e.message}
}
$('#sizeRemove').onclick=()=>{
 if(!confirm('删除 '+select.value+' 的本地交易计划？'))return
 try{
   const next={...plans}
   delete next[select.value];persist(next);open()
 }catch(e){message.textContent=e.message}
}
dialog.addEventListener('close',()=>{
 if(localStorage.getItem(key)!==saved){
   try{load();syncAlerts();scheduleDraw()}catch{plans={}}
 }
})
window.addEventListener('storage',e=>{
 if(!dialog.open&&(!e.key||e.key===(chinaMarket?'cn:':'')+key)){
   try{load();syncAlerts();scheduleDraw()}catch{plans={}}
 }
})
const strip=$('#sizeStrip')
$('#sizeEdit').onclick=open
$('#sizeHide').onclick=()=>{
 try{persist({...plans,[stock.name]:{...plans[stock.name],show:false}})}catch(e){notice(e.message)}
}
globalThis.paintPlan=(g,{A,width,y,latest})=>{
 const p=plans[stock.name]
 const valid=p?.show&&stock.remote&&!stock.index&&!replay&&latest&&!globalThis.cnView?.active
 strip.hidden=!valid
 if(!valid)return
 const adjusted=!Number.isInteger(mode)&&basis.value!=='close'
 const title=adjusted?(chinaMarket?'交易计划 · 切至不复权查看':'交易计划 · 切至收盘价查看'):('计划 · 买入 '+p.entry+'　止损 '+p.stop+'　止盈 '+p.target)
 if($('#sizeEdit').textContent!==title)$('#sizeEdit').textContent=title
 if(adjusted||A<90||width<120)return
 const left=width*.68
 const light=themeName==='light'
 const reward=light?'#087b70':'#55decc',risk=light?'#ba3653':'#fb8099',entry=light?'#945900':'#ffcf70'
 g.save();g.beginPath();g.rect(left,0,width-left,A);g.clip()
 function zone(a,b,color){
   g.fillStyle=color+'22'
   g.fillRect(left,y(a),width-left,y(b)-y(a))
 }
 zone(p.target,p.entry,reward);zone(p.entry,p.stop,risk)
 g.font='bold 11px "Microsoft YaHei",sans-serif'
 g.textBaseline='middle'
 const levels=[[p.target,'盈',reward],[p.entry,'入',entry],[p.stop,'损',risk]]
 const labels=levels.map(([price])=>Math.max(11,Math.min(A-11,y(price))))
 for(let i=1;i<3;i++)labels[i]=Math.max(labels[i],labels[i-1]+20)
 labels[2]=Math.min(A-11,labels[2])
 for(let i=1;i>=0;i--)labels[i]=Math.min(labels[i],labels[i+1]-20)
 levels.forEach(([price,name,color],i)=>{
   const h=y(price)
   g.strokeStyle=color;g.setLineDash([4,3]);g.beginPath();g.moveTo(left,h);g.lineTo(width,h);g.stroke()
   const label=(h<0?'↑ ':h>A?'↓ ':'')+i18n.t(name)+' '+price
   const w=Math.min(width-left,Math.ceil(g.measureText(label).width)+12)
   g.fillStyle=light?'#f5f8fc':'#152031';g.fillRect(left,labels[i]-9,w,18)
   g.fillStyle=color;g.fillText(label,left+5,labels[i],w-10)
 })
 g.restore()
}
})()
