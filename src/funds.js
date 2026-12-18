;(function(){
function estimate(data,index=data.length-1){
 const bars=data.slice(Math.max(0,index-249),index+1)
 if(!bars.length)return null
 const low=Math.min(...bars.map(r=>r.l)),high=Math.max(...bars.map(r=>r.h))
 const delta=(high-low)/119||.01
 const bins=Array.from({length:120},(_,i)=>({price:low+i*delta,mass:0}))
 let left=1,missing=0
 for(let i=bars.length-1;i>=0;i--){
   const b=bars[i]
   // Start with the oldest day's price distribution, replace a fraction each day.
   if(i&&!Number.isFinite(b.turn))missing++
   const weight=i?left*Math.min(1,(b.turn??0)/100):left
   left-=weight
   if(!weight)continue
   const a=Math.round((b.l-low)/delta),z=Math.round((b.h-low)/delta)
   const amount=weight/(z-a+1)
   for(let j=a;j<=z;j++)bins[j].mass+=amount
 }
 if(missing||bars.length<2)return null
 const avg=bins.reduce((s,b)=>s+b.price*b.mass,0)
 const profit=bins.reduce((s,b)=>s+(b.price<=bars.at(-1).c?b.mass:0),0)
 function quantile(q){
   let n=0
   return bins.find(b=>(n+=b.mass)>=q)?.price??high
 }
 function band(p){
   const l=quantile((1-p)/2),h=quantile((1+p)/2)
   return {l,h,spread:100*(h-l)/(h+l)}
 }
 return {avg,profit,bins,n:bars.length,wide:band(.9),tight:band(.7)}
}
function totals(list){
 const sum=n=>list.length<n?null:list.slice(-n).reduce((v,r)=>v+r.net,0)
 let days=0
 for(let i=list.length-1;i>=0&&list[i].net>0;i--)days++
 return {days,sums:[5,10,20].map(sum)}
}
if(typeof module!=='undefined'){module.exports={estimate,totals};return}
if(!chinaMarket)return
const panel=$('#capital'),chip=$('#chips'),flow=$('#flows'),info=$('#fundInfo')
const keys={net:'主力',huge:'超大单',large:'大单',medium:'中单',small:'小单'}
const money=v=>!Number.isFinite(v)?'—':(v>0?'+':'')+(Math.abs(v)>=1e8?(v/1e8).toFixed(2)+'亿':(v/1e4).toFixed(2)+'万')
const band=b=>fmt(b.l)+'–'+fmt(b.h)+'  ('+b.spread.toFixed(1)+'%)'
const cache=new Map()
function history(name,force=false){
 const old=cache.get(name)
 if(!force&&old&&Date.now()-old.time<60000)return old
 const entry={time:Date.now()}
 entry.ready=api('flow?q='+name+(force?'&refresh':'')).then(r=>{
   entry.list=r.rows;entry.stale=r.stale
 }).catch(()=>{entry.error=true}).finally(()=>{if(stock.name===name&&flow.checked)scheduleDraw()})
 if(cache.size>=100)cache.delete(cache.keys().next().value)
 cache.set(name,entry)
 return entry
}
function describe(model){
 return model?'估算成本 '+fmt(model.avg)+' · 获利 '+(100*model.profit).toFixed(1)+'% · 70% '+band(model.tight)+' · 90% '+band(model.wide)+' · '+model.n+' 根':'缺少历史换手率或日线不足，请刷新日线'
}
let lastData,lastIndex,model
function layout(W,H){
 const active=stock.remote&&!stock.index&&mode==='D'&&!replay&&basis.value==='close'
 const on=chip.checked||flow.checked
 info.hidden=!on
 info.classList.toggle('bothStudies',!!(active&&chip.checked&&flow.checked))
 $('#capitalOpen').classList.toggle('on',on)
 if(on&&!active)info.textContent='筹码与资金副图仅在 A 股个股不复权日线显示，回放时暂停'
 return {lane:active&&chip.checked&&W>=360?Math.min(138,Math.round(W*.16)):0,
   extra:active&&flow.checked&&H>=300?Math.min(104,Math.round(H*.18)):0,active:active&&on}
}
function paint(g,{W,A,y,start,end,i,x,step,width,bottom,lane,extra,active}){
 if(!active)return
 const date=rows[i].date
 const text=[date]
 g.save()
 g.font='12px "Microsoft YaHei",sans-serif'
 const ink=themeName==='light'?'#344156':'#b5c7df'
 const red=themeName==='light'?'#be3348':'#fb7185',green=themeName==='light'?'#008576':'#36cfb3'
 if(chip.checked){
   if(lastData!==rows||lastIndex!==i){lastData=rows;lastIndex=i;model=estimate(rows,i)}
   text.push(describe(model))
   if(!lane)text.push('加宽窗口查看筹码')
   if(model&&lane&&A){
     g.save();g.beginPath();g.rect(0,0,W,A);g.clip()
     const max=Math.max(...model.bins.map(b=>b.mass))
     const h=Math.max(1,Math.abs(y(model.bins[1].price)-y(model.bins[0].price)))
     for(const b of model.bins){
       if(!b.mass)continue
       g.fillStyle=b.price<=rows[i].c?red:green
       g.fillRect(W-lane,y(b.price)-h/2,b.mass/max*(lane-6),Math.max(1,h-.5))
     }
     g.strokeStyle=themeName==='light'?'#995d00':'#ffcc62';g.setLineDash([5,4])
     g.beginPath();g.moveTo(0,y(model.avg));g.lineTo(width,y(model.avg));g.stroke()
     g.restore()
   }
 }
 if(flow.checked){
   const entry=history(stock.name),key=$('#flowKind').value
   const map=new Map(entry.list?.map(r=>[r.date,r[key]]))
   const matched=entry.list?.filter(r=>r.date<=date)||[]
   const stat=totals(matched)
   const title=(entry.stale?'旧缓存 · ':'')+keys[key]+'净额 '+money(map.get(date))
   text.push(entry.error?'资金流暂不可用':!entry.list?'资金流加载中':title+(matched.at(-1)?.date===date?' · 主力 5 / 10 / 20 日 '+stat.sums.map(money).join(' / ')+' · 连入 '+stat.days+' 日':' · 当日无记录'))
   if(!extra)text.push('增高窗口查看资金副图')
   else{
     const top=bottom-extra,mid=top+extra/2+9
     const vals=rows.slice(start,end).map(b=>map.get(b.date))
     const max=Math.max(1,...vals.filter(Number.isFinite).map(Math.abs))
     g.fillStyle=themeColor('#202c3e');g.fillRect(0,top,width,1);g.fillRect(0,mid,width,1)
     g.fillStyle=ink;g.fillText('资金流  '+title,9,top+15)
     vals.forEach((v,j)=>{
       if(!v)return
       g.fillStyle=v>0?red:green
       g.fillRect(x(j)-step*.33,mid,Math.max(1,step*.66),-v/max*(extra/2-12))
     })
   }
 }
 g.restore()
 const line=text.join('  |  ')
 if(info.dataset.line!==line||!info.childElementCount){
   info.dataset.line=line
   info.replaceChildren(...text.map(group=>{
     const block=node('span','')
     for(const part of group.split(' · '))block.append(node('em',part))
     return block
   }))
 }
}
globalThis.capitalView={layout,paint}
function node(tag,t){const n=document.createElement(tag);n.textContent=t;return n}
function render(list,items){
 list.replaceChildren()
 for(const [name,value,sign] of items){
   const row=node('div',''),val=node('strong',value)
   if(Number.isFinite(sign)&&sign!==0)val.style.color=contrast(sign>0?up:down)
   row.append(node('span',name),val);list.append(row)
 }
}
let version=0
async function openPanel(force=false){
 const id=++version
 $('#cashStamp').textContent=''
 if(!panel.open)panel.showModal()
 const item=stock
 const box=$('#cashStats'),rank=$('#cashRank')
 box.textContent=rank.textContent='读取中…'
 const chipEl=$('#chipStats')
 chipEl.replaceChildren()
 if(!item.remote||item.index||!item.data.length){
   chipEl.textContent='请选择 A 股个股'
 }else{
   const m=estimate(item.data)
   if(!m){
     chipEl.textContent=item.title+' · '+item.data.at(-1).date+' · 缺少换手率数据，请点击刷新'
   }else{
     const head=node('div',item.title+' · '+item.data.at(-1).date+'（近 '+m.n+' 根不复权日线）')
     head.className='chipHead'
     const grid=node('div','')
     grid.className='chipKpis'
     for(const [k,v,sub] of [
       ['估算均价',fmt(m.avg),'筹码加权成本'],
       ['获利比例',(m.profit*100).toFixed(1)+'%','估算成本不高于收盘价'],
       ['70% 集中度',m.tight.spread.toFixed(1)+'%',fmt(m.tight.l)+' – '+fmt(m.tight.h)],
       ['90% 集中度',m.wide.spread.toFixed(1)+'%',fmt(m.wide.l)+' – '+fmt(m.wide.h)]
     ]){
       const card=node('div','')
       card.append(node('small',k),node('b',v),node('span',sub))
       grid.append(card)
     }
     chipEl.append(head,grid)
   }
 }
 const showErr=(el,label)=>{
   const wrap=node('div','')
   wrap.className='fundErr'
   wrap.append(node('span',label))
   const retry=node('button','点击重试')
   retry.onclick=()=>openPanel(true)
   wrap.append(retry)
   el.replaceChildren(wrap)
 }
 api('review?q=capital'+(force?'&refresh':'')).then(r=>{
   if(version!==id)return
   const top=Array.isArray(r?.rows)?r.rows.slice(0,8):[]
   if(!top.length){showErr(rank,'行业资金流数据暂不可用');return}
   $('#cashStamp').textContent=(r.stale?'旧缓存 · ':'')+(top[0]?.time?new Date(top[0].time*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+' 北京时间':'东方财富')
   render(rank,top.map(b=>[b.title,money(b.net),b.net]))
 }).catch(()=>{if(version===id)showErr(rank,'行业资金流数据暂不可用（上游接口异常）')})
 if(!item.remote||item.index){box.textContent='请选择 A 股个股';return}
 const entry=history(item.name,force)
 await entry.ready
 if(version!==id)return
 if(entry.error||!entry.list?.length){showErr(box,'个股资金流暂不可用，');return}
 const r=entry.list.at(-1),s=totals(entry.list)
 render(box,[[r.date,entry.stale?'旧缓存':'净额'],...Object.keys(keys).map(k=>[keys[k],money(r[k]),r[k]]),['主力连续流入',s.days+' 日',s.days>0?1:0],...s.sums.map((v,i)=>['主力 '+[5,10,20][i]+' 日',money(v),v])])
}
for(const id of ['capitalOpen','capitalLab']){
 $('#'+id).hidden=false
 $('#'+id).onclick=()=>openPanel()
}
$('#cashRefresh').onclick=()=>openPanel(true)
$('#capitalClose').onclick=()=>panel.close()
for(const el of [flow,chip,$('#flowKind')]){
 const v=localStorage.getItem('fund.'+el.id)
 if(el===flow||el===chip)el.checked=v==='true'
 else if(Object.hasOwn(keys,v))el.value=v
 el.onchange=()=>{localStorage.setItem('fund.'+el.id,el.type==='checkbox'?el.checked:el.value);draw()}
}
let run=0
panel.addEventListener('close',()=>{run++;$('#cashScan').disabled=false})
$('#cashScan').onclick=async()=>{
 const id=++run,items=deskTools.listItems().filter(s=>s.remote&&!s.index)
 const [cash,cost,tight,macd]=['byCash','byCost','byTight','byMacd'].map(k=>$('#'+k).checked)
 const result=$('#cashResults'),status=$('#cashStatus')
 result.replaceChildren()
 if(!cash&&!cost&&!tight&&!macd){status.textContent='请至少选择一个条件';return}
 $('#cashScan').disabled=true
 let skipped=0,done=0
 async function worker(){
   while(items.length&&id===run){
     const item=items.shift(),data=item.data,b=data.at(-1)
     try{
       if(cost||tight){
         const m=estimate(data)
         if(!m){skipped++;continue}
         if(cost&&b.c<=m.avg||tight&&m.wide.spread>=10)continue
       }
       if(macd&&!signals.evaluate({...signals.defaults(),type:'MACD'},data).at(-1).endsWith('金叉'))continue
       if(cash){
         const e=history(item.name)
         await e.ready
         if(id!==run)return
         if(e.stale||!e.list||e.list.length<3||!data.slice(-3).every((r,i)=>r.date===e.list.at(i-3).date)){skipped++;continue}
         if(totals(e.list).days<3)continue
       }
       const btn=node('button',item.title+' · '+item.name+' · '+b.date)
       btn.onclick=()=>{panel.close();if($('#lab').open)$('#lab').close();choose(item)}
       result.append(btn)
     }catch{skipped++}finally{if(id===run)status.textContent='已扫描 '+(++done)+' 只'}
   }
 }
 await Promise.all([worker(),worker(),worker()])
 if(id===run){
   status.textContent='扫描 '+done+' 只 · 命中 '+result.childElementCount+' 只 · 数据不足或异常 '+skipped+' 只'
   $('#cashScan').disabled=false
 }
}
if(rows?.length)draw()
})()
