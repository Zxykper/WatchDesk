// Node only. Share reads, never share a mutable response body or persist failures.
function singleFlight(){
 const pending=new Map()
 return function run(key,read){
   if(pending.has(key))return pending.get(key)
   const task=Promise.resolve().then(read).finally(()=>pending.delete(key))
   pending.set(key,task)
   return task
 }
}

// Only for idempotent price reads. A dual-source caller handles its own failover.
async function readQuote(url,decode,{headers,timeout=4000,retry=true}={}){
 for(let attempt=0;;attempt++){
   let response
   try{
     response=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(timeout)})
     if(response.ok||!retry||attempt||![502,503,504].includes(response.status))return await decode(response)
     await response.body?.cancel()
   }catch(error){
     if(!retry||attempt||!(error.name==='TimeoutError'||['ECONNRESET','ETIMEDOUT','EAI_AGAIN','UND_ERR_SOCKET'].includes(error.cause?.code)))throw error
   }
   await new Promise(resolve=>setTimeout(resolve,120+Math.random()*100))
 }
}

// Coalesce overlapping watchlists by symbol, preserving each caller's order.
function batchQuotes(read){
 const inflight=new Map()
 return async function get(names,source){
   const unique=[...new Set(names)]
   const key=name=>source+'/'+name
   const added=unique.filter(name=>!inflight.has(key(name)))
   if(added.length){
     const batch=Promise.resolve().then(()=>read(added,source))
       .then(rows=>new Map(rows.map(row=>[row.name,row])))
       .finally(()=>{for(const name of added)inflight.delete(key(name))})
     for(const name of added)inflight.set(key(name),batch)
   }
   const groups=await Promise.allSettled([...new Set(unique.map(name=>inflight.get(key(name))))])
   const found=new Map()
   for(const group of groups)if(group.status==='fulfilled'){
     for(const [name,tick] of group.value)found.set(name,tick)
   }
   const result=unique.map(name=>found.get(name)).filter(Boolean)
   if(!result.length)throw groups.find(g=>g.status==='rejected')?.reason||Error('未返回快照')
   return result
 }
}
// Both snapshots come from the same provider cache. Restore only closed,
// traded bars bracketed by matching observations in one continuous session.
function restoreMinutes(old,item){
 if(!old||old.name!==item.name||old.scale!==item.scale||old.stale)return item
 const step=(item.scale||1)*60
 const previous=new Map(old.data.map(b=>[b.t,b]))
 const matches=b=>{
   const prior=previous.get(b.t)
   return prior&&['o','h','l','c','v'].every(field=>prior[field]===b[field])
 }
 const data=[]
 for(const bar of item.data){
   const left=data.at(-1)
   if(left&&bar.t-left.t>step&&bar.t<old.data.at(-1).t&&matches(left)&&matches(bar)){
     const session=item.periods.find(p=>p.start<=left.t&&bar.t<p.end)
     if(session&&old.periods.some(p=>p.start===session.start&&p.end===session.end&&p.session===session.session)){
       for(let t=left.t+step;t<bar.t;t+=step){
         const known=previous.get(t)
         if(known?.v>0)data.push({...known,restored:true})
       }
     }
   }
   data.push(bar)
 }
 const restored=data.length-item.data.length
 return restored?{...item,data,restored}:item
}
module.exports={singleFlight,readQuote,batchQuotes,restoreMinutes}
