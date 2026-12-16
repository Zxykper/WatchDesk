const online=location.protocol==='http:'||location.protocol==='https:'
const query=$('#query'), hits=$('#hits'), basis=$('#basis')
const aliases={__proto__:null,苹果:'AAPL',微软:'MSFT',英伟达:'NVDA',特斯拉:'TSLA',亚马逊:'AMZN',谷歌:'GOOGL',台积电:'TSM',阿里巴巴:'BABA',奈飞:'NFLX',博通:'AVGO'}
const symbol=/^[A-Z][A-Z0-9]{0,8}(?:-[A-Z]{1,2})?$/
let generation=0, timer, selection=0
const notice=text=>$('#message').textContent=text
async function api(route){
 const res=await fetch('/api/'+route,{signal:AbortSignal.timeout(18000)})
 const payload=await res.json()
 if(!res.ok) throw Error(payload.error)
 return payload
}
function displayData(item){
 if(!item.remote||basis.value==='close')return item.data
 return market.adjust(item.data)
}
function details(){
 const remote=stock.remote
 basis.disabled=!remote
 $('#reload').disabled=!remote
 $('#remove').disabled=!remote
 $('#company').textContent=remote?stock.title+'   ·   '+stock.venue+'   /   USD':stock.local?'CSV · 本地数据':'演示模式 · 虚构行情'
 if(!remote){basis.selectedIndex=0;basis.hidden=true;return}
 basis.hidden=false
 const time=new Date(stock.fetched).toLocaleString('sv-SE',{timeZone:'America/New_York'}).slice(0,16)
 $('#source').textContent='Yahoo Finance   ·   历史行情'
 $('#note').textContent='日线截至 '+stock.data.at(-1).date+'（纽约）\n'+stock.status+' · 获取于 '+time+' ET\n'+(stock.skipped?'跳过 '+stock.skipped+' 条异常记录。\n':'')+'盘中当日数据可能不完整。列表使用原始收盘字段，图表按所选口径计算。'
 $('#note').classList.toggle('warning',stock.status.includes('失败'))
}
let savedNames=[]
function remember(){
 try{localStorage.setItem('watchdesk.v2',JSON.stringify(savedNames))}catch{}
}
function choose(item){
 selection++
 stock=item
 notice('')
 if(item.remote&&basis.value==='adj'&&!market.adjust(item.data)){
   basis.value='close';notice('复权数据不完整，已切回收盘价')
 }
 refresh()
}
async function load(name,force=false,background=false){
 const ticket=background?0:++selection
 if(!background)notice('正在获取 '+name+' …')
 try{
   const item=await api('history?q='+encodeURIComponent(name)+(force?'&refresh=1':''))
   item.remote=true
   const existing=stocks.find(x=>x.remote&&x.name===name)
   if(existing&&background)return
   if(existing)Object.assign(existing,item)
   else {if(stocks.includes(demoStock))stocks.splice(stocks.indexOf(demoStock),1);stocks.push(item)}
   if((ticket===selection&&!background)||(background&&stock===demoStock&&selection===1)){
     choose(existing||item)
     if(item.status.includes('失败'))notice('更新失败，正在显示旧缓存')
   }else renderList()
   if(!savedNames.includes(name))savedNames.push(name)
   remember()
 }catch(e){
   if(ticket===selection&&!background)notice(name+' · '+e.message)
 }
}
function hide(){generation++;clearTimeout(timer);hits.replaceChildren();hits.hidden=true}
function openName(name){hide();query.value='';load(name)}
function results(items){
 hits.replaceChildren()
 hits.hidden=false
 for(const item of items){
   const b=document.createElement('button')
   const code=document.createElement('strong')
   code.textContent=item.name
   b.append(code,document.createTextNode(item.title||item.venue||''))
   b.onclick=()=>openName(item.name)
   hits.append(b)
 }
 if(!items.length)hits.textContent='未找到匹配的美国上市股票或 ETF'
}
const codeFor=q=>aliases[q]||q.toUpperCase().replace('.','-')
query.oninput=()=>{
 hide()
 const q=query.value.trim()
 if(!q)return
 const id=generation,name=codeFor(q)
 const direct=symbol.test(name)?[{name,title:'按代码打开'}]:[]
 if(direct.length)results(direct)
 const suggest=async()=>{
   try{
     const list=await api('search?q='+encodeURIComponent(aliases[q]||q))
     if(id===generation){const exact=list.find(x=>x.name===name);results(exact?[exact,...list.filter(x=>x!==exact)]:[...list,...direct])}
   }catch(e){if(id===generation&&!direct.length){hits.hidden=false;hits.textContent=e.message}}
 }
 timer=setTimeout(suggest,320)
}
query.onkeydown=async e=>{
 if(e.isComposing)return
 if(e.key==='Escape')hide()
 if(e.key==='ArrowDown'){e.preventDefault();hits.querySelector('button')?.focus()}
 if(e.key==='Enter'){
   const q=query.value.trim(),name=codeFor(q)
   if(!q)return
   if((q===q.toUpperCase()&&symbol.test(name)&&name.length<=5)||aliases[q]||stocks.some(s=>s.remote&&s.name===name))return openName(name)
   const first=hits.querySelector('button')
   if(first&&!first.textContent.includes('按代码打开'))return first.click()
   hide()
   const id=generation
   hits.hidden=false;hits.textContent='正在搜索…'
   let list=[]
   try{list=await api('search?q='+encodeURIComponent(q))}catch{}
   if(id!==generation)return
   if(list.length)return openName(list.find(s=>s.name===name)?.name||list[0].name)
   if(symbol.test(name))return openName(name)
   results([])
 }
}
document.addEventListener('click',e=>{if(!e.target.closest('#finder'))hide()})
$('#reload').onclick=()=>load(stock.name,true)
basis.onchange=()=>choose(stock)
$('#remove').onclick=()=>{
 const i=stocks.indexOf(stock)
 savedNames=savedNames.filter(n=>n!==stock.name)
 stocks.splice(i,1)
 if(!stocks.length)stocks.push(demoStock)
 choose(stocks[0]);remember()
}
if(online){
 let saved
 try{saved=JSON.parse(localStorage.getItem('watchdesk.v2'))}catch{}
 const initial=Array.isArray(saved)?saved.filter(s=>symbol.test(s)):['AAPL','MSFT','SPY']
 savedNames=[...initial]
 const queue=[...initial]
 async function start(){
   if(!queue.length){notice('自选为空，搜索股票代码即可添加');return}
   await load(queue.shift())
   for(const s of queue)await load(s,false,true)
 }
 start()
}else{
 query.disabled=true
 query.placeholder='运行 Start-WatchDesk.cmd 启用搜索'
 notice('离线模式 · 运行 Start-WatchDesk.cmd 获取美股历史行情')
}
details()
