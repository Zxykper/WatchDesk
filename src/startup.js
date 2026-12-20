var chinaMarket=new URLSearchParams(location.search).get('market')==='cn'
// Existing US keys remain unchanged. Scope all workspace and indicator storage per market.
const localStorage=Object.fromEntries(['getItem','setItem','removeItem'].map(method=>
 [method,(key,...args)=>window.localStorage[method]((chinaMarket?'cn:':'')+key,...args)]))
const online=location.protocol==='http:'||location.protocol==='https:'
const symbol=chinaMarket?/^\d{6}\.(SH|SZ|BJ)$/:/^[A-Z][A-Z0-9]{0,8}(?:-[A-Z]{1,2})?$/
const useFutu=!chinaMarket&&(()=>{try{return localStorage.getItem('watchdesk.feed')==='futu'}catch{return false}})()
const feedPrefs=(()=>{try{return JSON.parse(localStorage.getItem('watchdesk.sources'))||{}}catch{return {}}})()
const quoteRequests=new Map()
async function requestQuote(route){
 if(!useFutu||!/^(history|minutes)\?/.test(route))return fetchQuote(route)
 try{return await fetchQuote('opend/'+route)}
 catch(error){
   if(feedPrefs.backup!==true)throw error
   try{
     const item=await fetchQuote(route)
     item.fallback=true
     item.status='Yahoo 备用 · '+(item.status||'分钟线')
     return item
   }catch{throw Error('OpenD 和 Yahoo 均不可用 · '+error.message)}
 }
}
async function fetchQuote(route,format){
 const res=await fetch((chinaMarket?'/api/cn/':'/api/')+route,{signal:AbortSignal.timeout(18000)})
 if(res.ok&&format==='buffer')return res.arrayBuffer()
 const payload=await res.json()
 if(!res.ok) throw Error(payload.error)
 return payload
}
async function api(route,format){
 if(chinaMarket){
   if(feedPrefs.day==='tencent'&&/^(history|sync)\?/.test(route))route+='&prefer=tencent'
   if(feedPrefs.tick==='sina'&&route.startsWith('snapshot?'))route+='&prefer=sina'
 }
 if(format==='buffer'||!/^(history|minutes|snapshot|adjusted|spark|trend|five)\?/.test(route))return fetchQuote(route,format)
 // Consumers attach local indicators and live ticks. Only duplicate callers need a copy.
 if(quoteRequests.has(route))return structuredClone(await quoteRequests.get(route))
 const task=requestQuote(route)
 quoteRequests.set(route,task)
 try{return await task}finally{quoteRequests.delete(route)}
}

// Start just the first window before styles, charts and dialogs are ready.
// Keep settled results only until the ordered loader takes ownership.
function historyRoute(name,force,background,repair){
 return 'history?q='+encodeURIComponent(name)+(force?'&refresh=1':'')+(chinaMarket&&!background&&(repair||force)?'&repair=1':'')
}
const startupWatch=(()=>{
 const pending=new Map()
 if(!online)return {initial:[],queue:[],pending}
 let saved
 try{saved=JSON.parse(localStorage.getItem('watchdesk.v2'))}catch{}
 const initial=Array.isArray(saved)?saved.filter(s=>typeof s==='string'&&symbol.test(s)):chinaMarket?['600519.SH','000001.SZ','920001.BJ']:['AAPL','MSFT','SPY']
 const names=[...new Set(initial)]
 const queue=names.slice()
 let pref,repair=true
 try{
   pref=JSON.parse(localStorage.getItem('wd5.layout'))?.name
   repair=localStorage.getItem('watchdesk.autoRepair')!=='off'
 }catch{}
 if(queue.includes(pref))queue.unshift(...queue.splice(queue.indexOf(pref),1))
 queue.slice(0,3).forEach((name,i)=>{
   const route=historyRoute(name,false,i!==0,repair)
   const task=api(route)
   pending.set(route,task)
   // Retry only failures that occurred before the regular loader took over.
   task.catch(()=>pending.delete(route))
 })
 return {initial:names,queue,pending}
})()
