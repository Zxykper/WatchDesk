// One market panel, independent of active chart period and selected stock.
;(()=>{
 const cn=globalThis.chinaMarket,panel=$('#marketPanel'),tabs=$('#insightTabs'),home=$('#marketHome'),view=$('#insightView')
 const status=$('#insightStatus'),list=$('#insightList'),stats=$('#insightStats'),sort=$('#insightSort')
 const dateInput=$('#insightDate'),search=$('#insightSearch'),refresh=$('#insightRefresh')
 const labels=cn?{home:'指数与自选',sector:'行业板块',flow:'资金流向',bill:'龙虎榜',mood:'市场情绪'}:
   {base:'宽基 ETF',sector:'行业 ETF',watch:'自选排行',mood:'市场情绪'}
 const columns={inflow:'流入',outflow:'流出',rate:'净额占比',change:'日涨跌',price:'收盘 / 最新',week:'5 日',month:'20 日',relative:'20 日超额',net:'主力净额',
   amount:'成交额',huge:'超大单',large:'大单',medium:'中单',small:'小单',rise:'涨',flat:'平',fall:'跌',
   leader:'领涨股',buy:'榜买入',sell:'榜卖出',reason:'上榜原因',series:'近 20 日',share:'上涨占比'}
 const first=cn?'home':'base'
 let requestedDay='',sinaSource=false,tab=first,member=null,ticket=0,page=0,rows=[],fields=[],controller,previous
 function node(tag,value){
   const e=document.createElement(tag)
   if(value!=null)e.textContent=value
   return e
 }
 function button(label,fn){
   const b=node('button',label)
   b.onclick=fn
   return b
 }
 function ink(e,n){if(Number.isFinite(n)&&n!==0)e.style.color=contrast(n>0?up:down)}
 const signed=n=>(n>0?'+':'')+n.toFixed(2)
 function format(k,n){
   if(n==null||n==='')return '—'
   if(['change','week','month','share','rate'].includes(k))return (k==='share'?n.toFixed(1):signed(n))+'%'
   if(k==='relative')return signed(n)+' 个百分点'
   if(['inflow','outflow','net','buy','sell','amount','huge','large','medium','small'].includes(k)){
     const x=Math.abs(n)
     return x>=1e8?(n/1e8).toFixed(2)+' 亿':x>=1e4?(n/1e4).toFixed(1)+' 万':n.toFixed(0)
   }
   return k==='price'?n.toFixed(2):String(n)
 }
 function spark(cell,r){
   const data=r.series
   if(!data?.length||data.some(v=>!Number.isFinite(v)||v<=0)){cell.title='近 20 日数据不完整，暂无法绘制走势';cell.className='insightMissingSpark';return}
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
   const line=document.createElementNS(svg.namespaceURI,'polyline'),lo=Math.min(...data),delta=Math.max(...data)-lo
   svg.setAttribute('viewBox','0 0 88 26')
   line.setAttribute('points',data.map((v,i)=>[2+i*84/(data.length-1),delta?24-22*(v-lo)/delta:13].join(',')).join(' '))
   line.setAttribute('fill','none');line.setAttribute('stroke','currentColor');line.setAttribute('stroke-width','1.6')
   ink(cell,data.at(-1)-data[0]);svg.append(line);cell.replaceChildren(svg)
 }
 function watch(){
   const result=[]
   for(const s of stocks){
     if(!s.remote||s.index||!s.data?.length)continue
     const last=s.data.at(-1),price=last.c
     if(!Number.isFinite(price)||price<=0)continue
     const move=n=>s.data.at(-1-n)?.c>0?(price/s.data.at(-1-n).c-1)*100:null
     result.push({symbol:s.name,title:s.title||s.name,day:last.date,price,change:move(1),week:move(5),month:move(20),series:s.data.slice(-21).map(x=>x.c)})
   }
   return result
 }
 function summary(dataSource){
   const values=rows.filter(r=>Number.isFinite(r.change)),breadth=cn&&tab==='mood'
   const total=k=>rows.reduce((sum,r)=>sum+r[k],0)
   const pos=breadth?total('rise'):values.filter(r=>r.change>0).length
   const neg=breadth?total('fall'):values.filter(r=>r.change<0).length
   const flat=breadth?total('flat'):values.length-pos-neg,n=pos+neg+flat
   const data=tab==='bill'||!member&&tab==='flow'||member&&!dataSource.sina?
     [['净流入',rows.filter(r=>r.net>0).length,1],['净流出',rows.filter(r=>r.net<0).length,-1],
      ['净额最高',rows.reduce((best,r)=>r.net!=null&&(!best||r.net>best.net)?r:best,null)?.title||'—'],['记录',rows.length]]:
     [['上涨',pos,1],['平盘',flat],['下跌',neg,-1],['上涨占比',n?format('share',100*pos/n):'—',pos-neg]]
   for(const [label,value,direction] of data){
     const box=node('div'),v=node('strong',value)
     ink(v,direction);box.append(node('small',label),v);stats.append(box)
   }
   const isBreadthSummary=!(tab==='bill'||!member&&tab==='flow'||member&&!dataSource.sina)
   if(isBreadthSummary&&n){
     const bar=node('div');bar.className='insightBar'
     for(const [v,c] of [[pos,up],[flat,'var(--muted)'],[neg,down]]){
       const part=node('span');part.style.background=c;part.style.width=100*v/n+'%';bar.append(part)
     }
     stats.append(bar)
   }
 }
 function open(r){
   if(cn&&!member&&['sector','flow'].includes(tab)){
     previous={q:search.value,sort:sort.value,page}
     member=r;show(tab);return
   }
   panel.close()
   const found=stocks.find(s=>s.remote&&s.name===r.symbol)
   if(found)choose(found);else openName(r.symbol)
 }
 function columnLabel(k){
   if(k==='net'&&sinaSource)return '资金净额'
   if(k==='net'&&tab==='bill')return '榜净买入'
   return columns[k]
 }
 function render(){
   const q=search.value.trim().toLowerCase(),[key,order]=sort.value.split(':')
   const matches=rows.filter(r=>!q||[r.title,r.symbol,r.reason,r.leader].some(t=>t?.toLowerCase().includes(q)))
   matches.sort((a,b)=>a[key]==null?+(b[key]!=null):b[key]==null?-1:(a[key]-b[key])*Number(order))
   const count=innerWidth<=950||innerHeight<745?8:12
   const max=Math.max(1,Math.ceil(matches.length/count))
   page=Math.max(0,Math.min(page,max-1))
   const paged=max>1
   $('#insightPrev').hidden=$('#insightNext').hidden=!paged
   $('#insightPrev').disabled=!page;$('#insightNext').disabled=page+1>=max
   $('#insightPage').textContent=paged?(matches.length+' 条 · '+(page+1)+' / '+max):(matches.length+' 条')
   const table=node('table'),head=table.createTHead().insertRow(),body=table.createTBody()
   head.append(node('th',member?'成分股':tab==='bill'?'上榜股票':cn?(tab==='mood'?'市场':'行业'):'标的'))
   for(const k of fields){
     const th=node('th',columnLabel(k))
     if(k==='reason')th.className='insightReason'
     head.append(th)
   }
   for(const r of matches.slice(page*count,(page+1)*count)){
     const tr=body.insertRow(),cell=tr.insertCell(),fixed=cn&&tab==='mood'
     const name=fixed?node('strong',r.title):button(r.title,()=>open(r))
     if(!fixed)name.title=cn&&!member&&['sector','flow'].includes(tab)?'查看成分股':stocks.some(s=>s.name===r.symbol)?'查看 K 线':'加入自选并看图'
     const showCode=r.symbol&&!(cn&&!member&&['sector','flow'].includes(tab)&&/^new_/i.test(r.symbol))
     cell.append(name)
     if(showCode)cell.append(node('small',r.symbol))
     for(const k of fields){
       const c=tr.insertCell()
       if(k==='series'){if(r.series?.length<2){c.textContent='—';c.title='近 20 日数据不完整，暂无法绘制走势';c.className='insightMissingSpark';continue}c.textContent='—';spark(c,r);continue}
       if(k==='leader'&&r.leaderCode&&r.leader){
         const b=button(r.leader,()=>{panel.close();openName(r.leaderCode)})
         b.title='查看领涨股 · 未自选时加入自选';c.append(b)
       }else c.textContent=format(k,r[k])
       if(k==='reason')c.className='insightReason'
       if(['change','week','month','relative','net','huge','large','medium','small'].includes(k))ink(c,r[k])
     }
   }
   list.replaceChildren(matches.length?table:node('p',rows.length?'没有符合条件的记录':'暂无记录'))
 }
 function display(data,restore){
   const bill=tab==='bill',mood=tab==='mood'
   sinaSource=!!data.sina
   rows=data.rows
   if(!cn&&tab!=='watch')rows=rows.filter(r=>tab==='base'?!r.sector:r.sector)
   if(cn&&mood)rows=rows.map(r=>({...r,share:r.rise+r.fall+r.flat?100*r.rise/(r.rise+r.fall+r.flat):null}))
   fields=!cn?['series','price','change','week','month',...(tab==='watch'?[]:['relative'])]:
     bill?['change','buy','sell','net','reason']:mood?['change','amount','rise','flat','fall','share']:
     tab==='flow'?['change','net','huge','large','medium','small']:member?['change','amount','net','huge','large']:['change','amount','net','rise','fall','leader']
   if(data.sina)fields=member?['price','change','amount']:['change','inflow','outflow','net','rate']
   const primary=bill||tab==='flow'&&fields.includes('net')?'net':'change'
   sort.replaceChildren()
   for(const k of new Set([primary,...fields])){
     if(['series','reason','leader'].includes(k))continue
     for(const dir of [-1,1])sort.add(new Option(columnLabel(k)+(dir<0?' ↓':' ↑'),k+':'+dir))
   }
   if(restore){if([...sort.options].some(x=>x.value===restore.sort))sort.value=restore.sort;search.value=restore.q;page=restore.page}
   if(bill&&data.day)dateInput.value=data.day
   status.textContent=[data.source,data.day,tab==='watch'?'按各股末根日线':new Date(data.fetched).toLocaleTimeString('zh-CN',{hour12:false})+' 本机获取',
     data.excluded?'已排除非支持证券 '+data.excluded+' 条':'',data.stale?'更新失败，显示旧快照':'',data.partial?'部分数据 '+data.rows.length+'/'+data.total:'',data.truncated?'仅前 300 条':''].filter(Boolean).join(' · ')
   status.classList.toggle('insightWarn',!!(data.stale||data.partial))
   $('#insightNote').textContent=tab==='watch'?'仅已加载的联网自选，末日可能不同':
     !cn?'涨跌按 ETF 样本统计 · 20 日超额为相对 SPY 的百分点差 · 点击标的加自选看图':
     bill?'同股可有多条上榜原因，按记录计数 · 点击股票加自选看图':
     mood?'按行情源沪、深、北涨跌家数统计 · 不按行业累加':
     data.sina?(member?'新浪行业 · 按成交额取前 80 只 · 无分单数据':'备用源 · 新浪行业及资金口径，不区分主力单 · 点击行业查看成分股'):
     member?'金额单位为元 · 点击股票加自选看图':'行业可能重叠，金额不可累加 · 点击行业查看成分股'
   if(rows.length)summary(data)
   render()
   $('#insightPages').hidden=!rows.length
   search.hidden=rows.length<=4&&!search.value
   sort.disabled=search.disabled=!rows.length
 }
 async function show(next,force=false,restore=null){
   const id=++ticket
   controller?.abort();controller=new AbortController()
   tab=next;page=0;rows=[]
   home.hidden=tab!=='home';view.hidden=!home.hidden;$('#marketRefresh').hidden=home.hidden
   for(const el of tabs.children)el.setAttribute('aria-pressed',String(el.dataset.tab===tab))
   if(!home.hidden){$('#marketRefresh').click();return}
   const bill=tab==='bill'
   dateInput.hidden=$('#insightLatest').hidden=!bill
   $('#insightBack').hidden=!member
   $('#insightName').textContent=member?.title||(tab==='mood'?(cn?'沪深北涨跌分布':'行业 ETF 涨跌分布'):labels[tab])
   list.replaceChildren();stats.replaceChildren();sort.replaceChildren();search.value=''
   $('#insightPages').hidden=true
   search.disabled=sort.disabled=refresh.disabled=true
   status.textContent='正在加载…';status.classList.remove('insightWarn')
   if(tab==='watch'){display({rows:watch(),source:'本地日线'},restore);refresh.disabled=false;return}
   const scope=!cn?'us':member?.symbol||(bill?'billboard'+(requestedDay?':'+requestedDay:''):tab==='mood'?'breadth':'sectors')
   try{
     const res=await fetch('/api/overview?q='+encodeURIComponent(scope)+(force?'&refresh=1':''),{signal:controller.signal})
     const data=await res.json()
     if(id!==ticket)return
     if(!res.ok||data.version!==1||data.scope!==scope||!Array.isArray(data.rows))throw Error()
     display(data,restore)
   }catch{if(id===ticket)status.textContent='暂时无法获取数据，请稍后刷新。'}
   finally{if(id===ticket)refresh.disabled=false}
 }
 for(const [key,title] of Object.entries(labels)){
   const b=button(title,()=>{member=null;show(key)})
   b.dataset.tab=key;tabs.append(b)
 }
 dateInput.onchange=()=>{requestedDay=dateInput.value;show('bill')}
 $('#insightLatest').onclick=()=>{requestedDay=dateInput.value='';show('bill',true)}
 $('#insightBack').onclick=()=>{member=null;show(tab,false,previous)}
 refresh.onclick=()=>show(tab,true,sort.value?{q:search.value,sort:sort.value,page}:null)
 search.oninput=sort.onchange=()=>{page=0;render()}
 $('#insightPrev').onclick=()=>{page--;render()}
 $('#insightNext').onclick=()=>{page++;render()}
 $('#cnMarket').hidden=false
 function syncSchemeBadge(){
   const badge=$('#marketSchemeBadge')
   if(!badge)return
   const dot=(c)=>{const i=document.createElement('i');i.style.backgroundColor=c;return i}
   badge.replaceChildren(dot(up),'涨 ',dot(down),'跌 · '+(cn?'A 股':'美股'))
   badge.title='当前市场涨跌色：上涨 '+up+' / 下跌 '+down
 }
 $('#cnMarket').onclick=()=>{
   if(replay)return
   syncSchemeBadge()
   panel.showModal();member=null;requestedDay=dateInput.value=''
   show(first)
 }
 $('#marketClose').onclick=()=>panel.close()
 panel.addEventListener('close',()=>{ticket++;controller?.abort();$('#marketRefresh').disabled=false})
})()
