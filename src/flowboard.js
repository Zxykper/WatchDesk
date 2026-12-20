'use strict'
;(()=>{
const keys=['dark','light','net','darkPct','lightPct','netPct']
function rank(rows,quotes){
 const byCode=new Map(quotes.map(q=>[q.code,q]))
 const data=rows.map(r=>{
   const q=byCode.get(r.code),item={...r,...q,stars:null}
   if(q?.cap>0)for(const key of keys.slice(0,3))if(Number.isFinite(item[key]))item[key+'Pct']=100*item[key]/q.cap
   return item
 })
 const eligible=data.filter(r=>keys.every(k=>Number.isFinite(r[k])))
 if(eligible.length){
   for(const r of eligible)r.stars=0
   for(const key of keys){
     eligible.sort((a,b)=>b[key]-a[key]||a.code.localeCompare(b.code))
     for(const r of eligible.slice(0,10))r.stars++
   }
 }
 return data
}
function join(bars,name,days){
 const code=name.split('.')[0]
 for(const bar of bars){
   const row=days.get(bar.date)?.get(code)
   bar.tdxFlow=row?{dark:row.dark,light:row.light}:null
 }
}
if(typeof module!=='undefined'&&module.exports){module.exports={rank,join};return}
if(!globalThis.chinaMarket)return
const sample=document.createElement('button')
sample.id='flowSample';sample.textContent='明暗资金 · 5 日';sample.title='仅 A 股日线，单位万元'
$('#samples').append(sample)
sample.onclick=()=>{
 const target=editing==='main'?openStudySlot():editing
 if(!target){$('#error').textContent='请先选择一个副图位置';return}
 drafts[editing]=draft.value
 drafts[target]='暗盘:DARKFLOW/10000,COLORSTICK;\n明盘:LIGHTFLOW/10000,COLORYELLOW,LINETHICK2;'
 showPane(target)
}
const el=k=>document.getElementById('flow'+k),panel=el('Board'),info=el('Info')
const cache=new Map(),finite=Number.isFinite
function request(key){
 const old=cache.get(key)
 if(old&&Date.now()<old.until)return old.promise
 if(cache.size>=20)cache.delete(cache.keys().next().value)
 const promise=fetch('/api/cn/darkflow?q='+encodeURIComponent(key),{signal:AbortSignal.timeout(75000)})
 .then(async r=>{
   const data=await r.json()
   if(!r.ok||!Array.isArray(data.rows))throw Error(data.error||'资金数据不可用')
   return {...data,map:new Map(data.rows.map(x=>[x.code,x]))}
 }).catch(e=>{if(cache.get(key)?.promise===promise)cache.delete(key);throw e})
 cache.set(key,{promise,until:Date.now()+120000})
 return promise
}
async function history(first,n){
 const list=[first]
 for(let i=1;i<=16&&list.length<n;){
   const tasks=[]
   while(tasks.length<Math.min(3,n-list.length)&&i<=16){
     const date=new Date(Date.parse(first.date)-i++*86400000)
     if(![0,6].includes(date.getUTCDay()))tasks.push(request(date.toISOString().slice(0,10)))
   }
   for(const item of await Promise.all(tasks))if(item.rows.length)list.push(item)
 }
 return list
}
const prepared=new WeakMap()
globalThis.prepareFlow=(name,bars,source)=>{
 if(!/\b(?:DARKFLOW|LIGHTFLOW)\b/i.test(source)||!bars.length)return
 const old=prepared.get(bars.at(-1))
 if(old?.name===name&&old.length===bars.length&&Date.now()<old.until)return
 return request('latest').then(async first=>{
   if(!first.rows.length)throw Error('暂无近期资金快照')
   const days=await history(first,5)
   join(bars,name,new Map(days.map(d=>[d.date,d.map])))
   prepared.set(bars.at(-1),{name,length:bars.length,until:Date.now()+120000})
 })
}
let ticket=0,selection=0,first,all=[],sort='dark',desc=true,page=0,watch=false,streak=[],chosen
const cols={title:'股票',stars:'六星',dark:'暗盘',darkPct:'暗占比',light:'明盘',lightPct:'明占比',net:'主力净额',netPct:'主力占比',price:'现价',change:'涨幅',industry:'概念'}
const money=n=>!finite(n)?'—':(n>0?'+':'')+(Math.abs(n)>=1e8?(n/1e8).toFixed(2)+'亿':Math.abs(n)>=1e4?(n/1e4).toFixed(1)+'万':n.toFixed(0))
const node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n}
const tint=v=>v?contrast(v>0?up:down):'inherit'
function render(){
 const term=el('Search').value.trim().toUpperCase(),filter=el('Filter').value
 const saved=new Map(stocks.filter(s=>!s.index).map(s=>[s.name.split('.')[0],s.title]))
 const pool=new Set(saved.keys())
 for(const r of all){
   if(/^(XD|XR|DR)/.test(r.title)&&saved.get(r.code))r.title=saved.get(r.code)
 }
 const list=all.filter(r=>(!watch||pool.has(r.code))&&(!term||(r.title+r.code+r.industry).toUpperCase().includes(term))&&
   (!filter||(filter==='both'?r.dark>0&&r.light>0:filter==='opp'?r.dark>0&&r.light<0:streak.length>=+filter&&streak.slice(0,+filter).every(d=>d.map.get(r.code)?.dark>0))))
 list.sort((a,b)=>a[sort]==null?b[sort]==null?0:1:b[sort]==null?-1:(desc?-1:1)*(typeof a[sort]==='string'?a[sort].localeCompare(b[sort],'zh'):a[sort]-b[sort])||b.dark-a.dark)
 const pages=Math.max(1,Math.ceil(list.length/50))
 page=Math.min(pages-1,Math.max(0,page))
 el('Count').textContent=list.length+' 只 · '+(page+1)+' / '+pages
 el('Next').disabled=page>=pages-1;el('Prev').disabled=!page
 el('Head').replaceChildren(...Object.entries(cols).map(([k,label])=>{
   const th=node('th',''),btn=node('button',label+(sort===k?desc?' ↓':' ↑':''))
   btn.onclick=()=>{desc=k===sort?!desc:true;sort=k;page=0;render()}
   th.append(btn);return th
 }))
 el('Rows').replaceChildren(...list.slice(page*50,page*50+50).map(r=>{
   const tr=node('tr','')
   for(const k of Object.keys(cols)){
     const v=r[k],td=node('td','')
     if(k==='title')td.append(node('button',r.title+' '+r.code))
     else if(k==='industry')td.textContent=v||'—'
     else if(!finite(v))td.textContent='—'
     else if(k==='stars'){td.textContent=v?'★ '+v:'·';if(v)td.style.color='var(--warn-ui)'}
     else if(k==='price')td.textContent=v.toFixed(2)
     else {td.textContent=k.endsWith('Pct')||k==='change'?v.toFixed(k==='change'?2:3)+'%':money(v);td.style.color=tint(v)}
     tr.append(td)
   }
   tr.onclick=()=>detail(r)
   return tr
 }))
 if(!list.length){const td=node('td','暂无匹配记录');td.colSpan=Object.keys(cols).length;el('Rows').append(node('tr',''));el('Rows').lastChild.append(td)}
 el('Rows').parentElement.parentElement.scrollTop=0
}
async function detail(r){
 const id=++selection
 chosen=r;el('Detail').hidden=false;el('Name').textContent=r.title+' · 近 5 个交易日（暗盘 / 明盘）'
 const box=el('Bars');box.textContent='正在读取历史快照…'
 try{
   const days=await history(first,5)
   if(id!==selection)return
   const max=Math.max(1,...days.flatMap(d=>['dark','light'].map(k=>Math.abs(d.map.get(r.code)?.[k]||0))))
   box.replaceChildren(...days.reverse().map(d=>{
     const card=node('div',d.date)
     for(const k of ['dark','light']){
       const v=d.map.get(r.code)?.[k],line=node('div',(k==='dark'?'暗 ':'明 ')+money(v))
       line.style.color=tint(v)
       const bar=node('i','');bar.style.width=(100*Math.abs(v||0)/max)+'%';line.append(bar);card.append(line)
     }
     return card
   }))
 }catch{if(id===selection)box.textContent='历史快照加载失败，请重试'}
}
async function filterRows(){
 const n=+el('Filter').value,id=ticket
 page=0
 if(n&&first&&streak.length<n){
   info.textContent='正在核对连续交易日…'
   try{
     const days=await history(first,n)
     if(ticket!==id)return
     streak=days
     info.textContent=days.length<n?'历史不足，无法判断连续流入':days.map(d=>d.date).join(' · ')
   }catch{if(ticket===id)info.textContent='历史快照加载失败，未判断连续流入'}
 }
 render()
}
async function show(key){
 const id=++ticket
 selection++;el('Detail').hidden=true;first=null;all=[];page=0;streak=[]
 el('Coverage').textContent='';info.textContent='正在读取东方财富资金快照…';render()
 try{
   const data=await request(key)
   if(id!==ticket)return
   if(!data.rows.length){info.textContent='该日期暂无资金快照，请选择其他交易日';return}
   first=data;el('Date').value=data.date
   all=rank(data.rows,[])
   el('Coverage').textContent=data.date+' · '+all.length+' 只'
   info.textContent='暗盘与明盘已就绪 · 正在匹配同日市值和主力数据…'
   filterRows()
   const quotes=await request('quotes')
   if(id!==ticket)return
   all=rank(data.rows,quotes.rows.filter(q=>q.date===data.date))
   const count=all.filter(r=>r.stars!==null).length
   info.textContent=count?'东方财富 · 六星覆盖 '+count+' / '+all.length+' 只 · 占比按总市值计算':'无同日行情，仅展示明暗资金'
   render()
 }catch{if(id===ticket)info.textContent=first?'同日行情暂不可用，保留明暗资金':'资金快照加载失败，请稍后重试'}
}
el('Open').hidden=false
el('Open').onclick=()=>{panel.showModal();show('latest')}
el('Close').onclick=()=>panel.close()
panel.addEventListener('close',()=>{ticket++;selection++})
el('Watch').onclick=()=>{watch=!watch;el('Watch').setAttribute('aria-pressed',watch);page=0;render()}
el('Search').oninput=()=>{page=0;render()}
el('Filter').onchange=filterRows
el('Prev').onclick=()=>{page--;render()}
el('Next').onclick=()=>{page++;render()}
el('Date').onchange=()=>show(el('Date').value||'latest')
el('Now').onclick=()=>show('latest')
el('Refresh').onclick=()=>{cache.clear();show(first?.date||'latest')}
el('Hide').onclick=()=>{selection++;el('Detail').hidden=true}
el('Chart').onclick=()=>{
 const code=chosen.code,name=code+(/^6/.test(code)?'.SH':/^[489]/.test(code)?'.BJ':'.SZ')
 panel.close();$('#marketPanel').close()
 const saved=stocks.find(s=>s.name===name&&s.remote)
 if(saved)choose(saved);else load(name)
}
})()
