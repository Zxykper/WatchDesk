;(function(){
const account=typeof module!=='undefined'?require('./journal').account:globalThis.journalAccount
const round=n=>Math.round(n*1e6)/1e6
function ledger(state,cn){
 const book=account(state.fills,cn)
 let cash=state.seed,locked=0,realized=0
 const available=new Map(book.positions.map(p=>[p.name,p.qty]))
 for(const t of book.events){
   cash=round(cash+(t.side==='buy'?-1:1)*t.qty*t.price-t.fee)
   realized+=t.pnl||0
 }
 for(const o of state.orders)if(o.status==='pending'){
   if(o.side==='buy')locked=round(locked+o.limit*o.qty+o.fee)
   else available.set(o.name,(available.get(o.name)||0)-o.qty)
 }
 return {cash,free:round(cash-locked),available,realized,book}
}
function fresh(t,ms){
 return t&&Number.isFinite(t.time)&&ms>=t.time&&ms-t.time<=90000&&Number.isFinite(t.price)&&t.price>0?t.price:null
}
function execute(s,o,price,time,stamp){
 o.status='filled';o.price=price
 s.fills.push({name:o.name,time,side:o.side,price,qty:o.qty,fee:o.fee,tag:o.tag,note:({daily:'日线练习',limit:'限价成交',market:'最新报价'})[o.type]+' · '+stamp})
}
function match(state,ticks,ms,time,stamp){
 let changed=false
 for(const o of state.orders){
   if(o.status!=='pending')continue
   const t=ticks.get(o.name),price=fresh(t,ms)
   if(price==null||t.time<o.created||time<o.time)continue
   if(o.side==='buy'?price<=o.limit:price>=o.limit){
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
 if(!Number.isSafeInteger(o.qty)||o.qty<1||o.qty>1e9||!Number.isFinite(o.fee)||o.fee<0||o.fee>1e9)throw Error('请检查数量和费用')
 if(o.side==='sell'&&o.qty>(available.get(o.name)||0))throw Error('可卖数量不足，请检查持仓和待成交委托')
 if(o.side==='buy'&&round(o.qty*v+o.fee)>free)throw Error('可用模拟资金不足')
 if(o.side==='sell'&&o.qty*v<o.fee)throw Error('卖出金额低于费用')
 const order={...o,status:'pending'}
 state.orders.push(order)
 if(!limit||price!=null&&(o.side==='buy'?price<=v:price>=v))execute(state,order,price,o.time,stamp)
 return order.status
}
if(typeof module!=='undefined'){module.exports={ledger,fresh,match,submit};return}
const cn=chinaMarket,key='watchdesk.paper.v1',unit=cn?'CNY':'USD',panel=$('#paper'),symbol=$('#simSymbol'),msg=$('#simMsg')
const type=$('#simType'),side=$('#simSide'),qty=$('#simQty'),fee=$('#simFee'),limit=$('#simLimit')
const fmt=n=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:6})
const local=ms=>etStamp(ms).slice(0,16).replace(' ','T')
const stamp=t=>etStamp(t.time)
const node=(tag,t)=>{const el=document.createElement(tag);el.textContent=t;return el}
let state,view='hold',version,busy=false
function read(){
 const raw=localStorage.getItem(key)
 if(state&&version===raw)return
 const data=JSON.parse(raw||'{"seed":100000,"fills":[],"orders":[]}')
 ledger(data,cn)
 state=data;version=raw
}
function change(fn){
 if(version!==localStorage.getItem(key))throw Error('账户已变更，请重新打开模拟盘')
 const next=structuredClone(state)
 const result=fn(next)
 if(result===false)return false
 ledger(next,cn)
 const json=JSON.stringify(next)
 localStorage.setItem(key,json)
 version=json;state=next
 return result
}
function names(){
 return [...new Set((state?.orders||[]).filter(o=>o.status==='pending').map(o=>o.name))]
}
function sync(){
 if(cn){if(online&&names().length)queueSnapshot()}
 else subscribe()
}
function quote(name,daily=false){
 const tick=ticks.get(name),price=fresh(tick,Date.now())
 if(!daily)return {price,source:price?stamp(tick):'等待有效报价'}
 const item=[stock,...stocks].find(s=>s.remote&&!s.index&&s.name===name)
 const bar=item?.data.at(-1)
 return {price:bar?.c,source:bar?bar.date+' 日线'+(item.stale?' · 旧缓存':''):'请先加载该股日线'}
}
function preview(){
 const pending=type.value==='limit'
 $('#simLimitBox').hidden=limit.disabled=!pending
 const {price,source}=quote(symbol.value,type.value==='daily')
 const v=pending?limit.valueAsNumber:price
 const available=ledger(state,cn).available.get(symbol.value)||0
 const amount=v*qty.valueAsNumber+(side.value==='buy'?1:-1)*fee.valueAsNumber
 $('#simPreview').textContent=source+' · '+fmt(price)+'　可卖 '+available+' 股　'+(pending?'限价金额':'预计金额')+' '+fmt(v&&Number.isFinite(amount)?amount:null)
 $('#simSend').disabled=!symbol.value||!!replay||(!pending&&!price)
}
function render(){
 const {cash,free,realized,book}=ledger(state,cn)
 let value=0,missing=0
 const table=$('#simTable')
 table.replaceChildren()
 function row(list,head=false){
   const tr=table.insertRow()
   for(const v of list){const td=node(head?'th':'td','');td.append(v);tr.append(td)}
 }
 if(view==='hold')row(['股票','股数','均价','估值价','价格来源','市值','浮动盈亏','操作'],true)
 for(const p of book.positions){
   let q=quote(p.name)
   if(!q.price)q=quote(p.name,true)
   const amount=q.price?q.price*p.qty:null
   if(amount==null)missing++;else value+=amount
   if(view==='hold'){
     const sell=node('button','卖出')
     sell.onclick=()=>{symbol.value=p.name;side.value='sell';qty.value=ledger(state,cn).available.get(p.name)||0;preview()}
     row([p.name,String(p.qty),fmt(p.cost/p.qty),fmt(q.price),q.source+(q.price&&q.source.slice(0,10)<p.date?' · 较早日线':''),fmt(amount),fmt(amount==null?null:amount-p.cost),sell])
   }
 }
 const cards=$('#simMetrics')
 cards.replaceChildren()
 for(const [k,v] of [['模拟总资产',missing?null:cash+value],['可用资金',free],['委托冻结',round(cash-free)],['已实现盈亏',realized],['累计收益',missing?null:cash+value-state.seed]]){
   const tile=node('div','');tile.append(node('small',k),node('b',fmt(v)));cards.append(tile)
 }
 for(const b of $('#simTabs').children)b.classList.toggle('on',b.dataset.view===view)
 if(view==='orders'){
   row(['委托时间','股票','方向','数量','限价','成交价','状态'],true)
   for(const o of state.orders.slice().reverse()){
     const status=node('span',o.status==='filled'?'已成交':'已撤单')
     if(o.status==='pending'){
       const cancel=node('button','撤单')
       cancel.onclick=()=>act(()=>{change(s=>{s.orders[o.id].status='cancelled'});sync();return '已撤单'})
       status.textContent=quoteCoverage().missing.includes(o.name)?'订阅已满，暂停 ':'待成交 '
       status.append(cancel)
     }
     row([o.time.replace('T',' '),o.name,o.side==='buy'?'买入':'卖出',String(o.qty),fmt(o.limit),fmt(o.price),status])
   }
 }
 if(view==='fills'){
   row(['时间','股票','方向','数量','价格','费用','已实现盈亏'],true)
   for(const t of book.events.slice(-30).reverse())row([t.time.replace('T',' '),t.name,t.side==='buy'?'买入':'卖出',String(t.qty),fmt(t.price),fmt(t.fee),fmt(t.pnl)])
 }
 if(table.rows.length===1)row(['暂无记录'])
 preview()
}
function act(fn){
 try{msg.textContent=fn();render()}catch(e){msg.textContent=e.message}
}
function check(){
 if(busy||replay||!names().length)return
 busy=true
 try{
   read()
   const ms=Date.now()
   const eligible=new Map(ticks)
   for(const n of quoteCoverage().missing)eligible.delete(n)
   if(!state.orders.some(o=>{
     const price=fresh(eligible.get(o.name),ms)
     return o.status==='pending'&&price!=null&&(o.side==='buy'?price<=o.limit:price>=o.limit)
   }))return
   if(change(s=>match(s,eligible,ms,local(ms),stamp))){
     sync()
     if(panel.open)act(()=> '模拟限价单已成交，已写入模拟日志')
     else notice('模拟限价单已成交，已写入模拟日志')
     globalThis.refreshPaperLog?.()
   }
 }catch(e){if(panel.open)msg.textContent=e.message}
 finally{busy=false}
}
function open(){
 try{read()}catch{notice('模拟账户数据读取失败，已保留原记录');return}
 const names=new Set([stock,...stocks].filter(s=>s.remote&&!s.index).map(s=>s.name))
 for(const p of ledger(state,cn).book.positions)names.add(p.name)
 symbol.replaceChildren(...[...names].map(n=>new Option(n,n)))
 $('#simSeed').value=state.seed
 $('#simMarket').textContent=cn?'A 股 · CNY':'美股 · USD'
 type.value='market';side.value='buy';qty.value=cn?100:1;fee.value=0;limit.value='';$('#simTag').value=''
 msg.textContent=replay?'回放中暂停模拟交易':names.size?'仅模拟成交，不发送真实订单':'请先加载股票行情'
 view='hold';render();panel.showModal()
}
$('#paperOpen').onclick=open
$('#simClose').onclick=()=>panel.close()
$('#simLog').onclick=()=>globalThis.openPaperLog()
$('#simOrder').oninput=preview
$('#simOrder').onsubmit=e=>{
 e.preventDefault()
 act(()=>{
   if(replay||!symbol.value)throw Error('当前不可交易')
   const ms=Date.now(),name=symbol.value
   const q=quote(name,type.value==='daily')
   const order={id:state.orders.length,created:ms,time:local(ms),name,type:type.value,side:side.value,qty:qty.valueAsNumber,fee:fee.valueAsNumber,limit:limit.disabled?null:limit.valueAsNumber,tag:$('#simTag').value.trim()}
   const status=change(s=>submit(s,cn,order,q.price,q.source))
   view=status==='pending'?'orders':'fills'
   sync()
   return status==='pending'?'模拟限价单已挂出，已冻结对应资金或股数':'模拟成交成功，已写入模拟盘交易日志'
 })
}
$('#simTabs').onclick=e=>{if(e.target.dataset.view){view=e.target.dataset.view;render()}}
$('#simReset').onclick=()=>{
 const seed=$('#simSeed').valueAsNumber
 if(!$('#simSeed').checkValidity()||!Number.isFinite(seed)){msg.textContent='初始资金须在 1 至 10 亿之间';return}
 if(confirm('清空本市场全部模拟持仓、委托和模拟日志，重置为 '+fmt(seed)+' '+unit+'？真实交易日志不受影响。'))act(()=>{
   change(s=>Object.assign(s,{seed,orders:[],fills:[]}));sync();view='hold';return '模拟账户已重置'
 })
}
try{read()}catch{}
globalThis.paperDesk={names,check,book(){read();return ledger(state,cn).book}}
if(names().length)sync()
setInterval(()=>{if(panel.open&&!$('#journal').open){if(view==='hold'&&!$('#simTable').contains(document.activeElement))render();else preview()}},3000)
window.addEventListener('storage',e=>{
 if(e.key===(cn?'cn:':'')+key||e.key===null){read();sync();if(panel.open)render();globalThis.refreshPaperLog?.()}
})
})()
