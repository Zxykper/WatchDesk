;(function(){
const rules={sh:/^60\d{4}\.SH$/,sz:/^00\d{4}\.SZ$/,growth:/^30\d{4}\.SZ$/,star:/^68\d{4}\.SH$/,bj:/^92\d{4}\.BJ$/}
const valid=name=>typeof name==='string'&&Object.values(rules).some(re=>re.test(name))
function selectNames(rows,boards){
 const selected=boards.includes('all')?Object.keys(rules):boards
 return [...new Set(rows.map(row=>row.name).filter(name=>selected.some(key=>rules[key]?.test(name))))]
}
function restore(raw){
 if(!raw||!Array.isArray(raw.boards))return null
 const boards=raw.boards.filter(x=>x==='all'||Object.hasOwn(rules,x))
 const state={boards,speed:raw.speed==='slow'?'slow':'normal',auto:raw.auto===true}
 const j=raw.job
 if(j&&Array.isArray(j.names)&&j.names.length&&j.names.length<=15000&&j.names.every(valid)&&
   new Set(j.names).size===j.names.length&&Number.isInteger(j.cursor)&&j.cursor>=0&&j.cursor<=j.names.length&&
   Array.isArray(j.failed)&&j.failed.every(valid)&&Number.isInteger(j.total)&&j.total>=j.names.length&&j.total<=15000&&
   Number.isSafeInteger(j.started)&&j.started>0){
   const completed=new Set(j.names.slice(0,j.cursor))
   if(j.failed.every(n=>completed.has(n)))state.job={...j,failed:[...new Set(j.failed)],running:j.running===true}
 }
 return state
}
if(typeof module!=='undefined'){module.exports={selectNames,restore};return}
if(!chinaMarket||!online)return

const key='watchdesk.downloads.v1'
const el=id=>document.getElementById(id)
const panel=el('downloadPanel'),offer=el('downloadOffer'),badge=el('downloadBadge')
const choices=[...el('downloadBoards').querySelectorAll('input')]
const tr=text=>i18n.t(text)
const read=()=>{try{return restore(JSON.parse(localStorage.getItem(key)))}catch{return null}}
let state=read()||{boards:['all'],auto:false,speed:'normal'}
let busy=false,stop=false,problem='',current='',elsewhere=false
function save(){
 try{localStorage.setItem(key,JSON.stringify(state));return true}
 catch{problem=tr('无法保存下载进度，请检查浏览器存储空间');stop=true;return false}
}
function render(){
 const j=state.job,done=j?j.total-j.names.length+j.cursor:0
 const finished=j&&j.cursor===j.names.length
 const active=!!j&&(!finished||j.failed.length>0)
 const status=elsewhere?tr('其他页面正在下载'):busy?(stop?tr('正在暂停'):current||tr('正在读取股票目录')):!j?tr('尚未开始'):finished?(j.failed.length?tr('部分下载失败'):tr('下载完成')):tr('已暂停')
 for(const input of choices)input.checked=state.boards.includes(input.value)
 el('downloadBoards').disabled=!!(active||busy||elsewhere)
 el('downloadSpeed').value=state.speed
 el('downloadAuto').checked=state.auto
 el('downloadSpeed').disabled=el('downloadAuto').disabled=elsewhere
 el('downloadState').textContent=status
 el('downloadMeter').max=j?.total||1
 el('downloadMeter').value=done
 const progress=j?done+' / '+j.total+' · '+Math.floor(done*100/j.total)+'%':''
 el('downloadStats').textContent=j?progress+' · '+tr('成功')+' '+(done-j.failed.length)+' · '+tr('失败')+' '+j.failed.length:''
 el('downloadProblem').textContent=problem
 el('downloadFailed').hidden=!j?.failed.length
 el('downloadFailed').lastElementChild.textContent=j?.failed.join(' · ')||''
 el('downloadRun').textContent=busy?tr('暂停下载'):!active?tr('开始下载'):finished?tr('重试失败项'):tr('继续下载')
 el('downloadRun').disabled=elsewhere||stop&&busy||!busy&&!state.boards.length
 el('downloadCancel').hidden=!active||busy||elsewhere
 el('downloadHint').textContent=j?status+' · '+progress:tr('近 60 个交易日 · 按板块下载 · 断点续传')
 badge.hidden=panel.open||!busy&&!elsewhere
 badge.textContent=tr('行情缓存下载')+' '+progress
}
function open(){
 offer.hidden=true
 if(!read())save()
 if(!panel.open)panel.showModal()
 render()
}
for(const id of ['downloadsOpen','dbDownload','downloadChoose','downloadBadge'])el(id).onclick=open
el('downloadLater').onclick=()=>{offer.hidden=true;save()}
el('downloadClose').onclick=()=>panel.close()
panel.addEventListener('close',()=>{
 render()
 if(el('dbPanel').open)el('dbRead').click()
 if(el('preferences').open)refreshCacheSettings()
})
el('downloadBoards').onchange=e=>{
 if(e.target.value==='all'&&e.target.checked)choices.slice(1).forEach(b=>b.checked=false)
 if(e.target.value!=='all')choices[0].checked=false
 state.boards=choices.filter(b=>b.checked).map(b=>b.value)
 save();render()
}
el('downloadAuto').onchange=e=>{state.auto=e.target.checked;save();render()}
el('downloadSpeed').onchange=e=>{state.speed=e.target.value;save();render()}
el('downloadCancel').onclick=()=>{
 if(!confirm(tr('取消剩余任务？已下载的日线会保留。')))return
 delete state.job
 problem=''
 save();render()
}

async function download(name){
 const url='/api/cn/download?q='+encodeURIComponent(name)+(feedPrefs.day==='tencent'?'&prefer=tencent':'')
 const response=await fetch(url,{method:'POST',headers:{'X-WatchDesk-Action':'download-daily'},signal:AbortSignal.timeout(18000)})
 if(!response.ok)throw Error()
 const item=await response.json()
 if(item.name!==name||!(item.count>0)||!item.last)throw Error()
}
async function work(){
 busy=true;stop=false;problem='';current=''
 render()
 try{
   if(!navigator.onLine){problem=tr('网络离线');return}
   let j=state.job
   if(!j||j.cursor===j.names.length&&!j.failed.length){
     const names=selectNames(await api('universe?q=all'),state.boards)
     if(stop)return
     if(!names.length){problem=tr('所选板块没有可下载的股票');return}
     state.job=j={names,total:names.length,cursor:0,failed:[],started:Date.now()}
   }else if(j.cursor===j.names.length){
     j.names=j.failed;j.failed=[];j.cursor=0
   }
   j.running=true
   if(!save())return
   // A response may have been lost after SQLite committed the last symbol.
   const catalog=await api('catalog?q=all')
   const saved=new Set(catalog.filter(row=>row.fetched>=j.started&&row.fetched<=Date.now()).map(row=>row.name))
   let streak=0
   while(j.cursor<j.names.length&&!stop){
     if(!navigator.onLine){problem=tr('网络离线');break}
     const name=j.names[j.cursor]
     current=tr('正在下载')+' · '+name
     render()
     if(!saved.has(name)){
       try{await download(name);streak=0}
       catch{
         if(!navigator.onLine){problem=tr('网络离线');break}
         j.failed.push(name);streak++
       }
     }
     j.cursor++
     if(!save())break
     render()
     if(streak>=5){problem=tr('连续失败，已暂停。请检查网络或服务后继续。');break}
     if(!stop&&j.cursor<j.names.length&&!saved.has(name))
       await new Promise(resolve=>setTimeout(resolve,state.speed==='slow'?1800:350))
   }
 }catch{problem=tr('无法读取股票目录或选股库，请稍后重试')}
 finally{
   if(state.job)state.job.running=!stop&&!navigator.onLine&&state.job.cursor<state.job.names.length
   busy=false;stop=false;current=''
   save();render()
 }
}
let acquiring=false,watchTimer
async function checkOwner(){
 clearTimeout(watchTimer)
 if(busy||acquiring||!navigator.locks?.query)return
 const locks=await navigator.locks.query()
 if(busy||acquiring)return
 elsewhere=locks.held.some(lock=>lock.name===key)
 state=read()||state
 render()
 if(elsewhere)watchTimer=setTimeout(checkOwner,2500)
}
async function run(automatic=false){
 if(busy||elsewhere||acquiring)return
 if(!navigator.locks)return work()
 acquiring=true
 try{
   await navigator.locks.request(key,{ifAvailable:true},async lock=>{
     if(!lock){elsewhere=true;render();return}
     state=read()||state
     if(automatic&&(!state.auto||!state.job?.running))return
     await work()
   })
 }finally{
   acquiring=false
   if(elsewhere)checkOwner()
 }
}
el('downloadRun').onclick=()=>{
 if(busy){stop=true;if(state.job)state.job.running=false;save();render()}
 else run()
}
window.addEventListener('storage',e=>{
 if(busy||e.key!=='cn:'+key)return
 state=read()||state
 if(state.job?.running&&navigator.locks)elsewhere=true
 if(elsewhere)checkOwner()
 offer.hidden=true
 render()
})
function resume(){
 if(!busy&&state.auto&&state.job?.running&&navigator.onLine)run(true)
}
window.addEventListener('online',resume)
document.addEventListener('DOMContentLoaded',()=>{
 render()
 if(!read()){
   const show=()=>{if(!read()&&!panel.open){offer.hidden=false;save()}}
   function afterIntro(){
     const busy=[el('cloudPanel'),el('tour')].find(d=>d?.open)
     if(busy)busy.addEventListener('close',afterIntro,{once:true})
     else show()
   }
   afterIntro()
 }
 if(state.job?.running)checkOwner()
 if(state.auto&&state.job?.running)setTimeout(resume,1500)
},{once:true})
})()
