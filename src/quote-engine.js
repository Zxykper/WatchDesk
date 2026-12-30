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
       .then(rows=>{
         const wanted=new Set(added),latest=new Map()
         for(const row of rows){
           if(!wanted.has(row?.name))continue
           const old=latest.get(row.name)
           if(!old||!Number.isFinite(old.time)||row.time>old.time)latest.set(row.name,row)
         }
         return latest
       })
       .finally(()=>{for(const name of added)inflight.delete(key(name))})
     for(const name of added)inflight.set(key(name),batch)
   }
   const tasks=unique.map(name=>inflight.get(key(name)))
   const indexes=new Map([...new Set(tasks)].map((task,i)=>[task,i]))
   const groups=await Promise.allSettled(indexes.keys())
   const result=unique.map((name,i)=>groups[indexes.get(tasks[i])].value?.get(name)).filter(Boolean)
   if(!result.length)throw groups.find(g=>g.status==='rejected')?.reason||Error('未返回快照')
   return result
 }
}
// Both snapshots come from the same provider cache. Restore only closed,
// traded bars bracketed by matching observations in one continuous session.
const {restoreMinutes}=require('./market')
// Recheck recent internal gaps only. A fresh read must agree on both sides.
// Never combine providers, rebuild a missing OHLCV or cross a session break.
function hasMinuteGap(item){
 const step=(item.scale||1)*60
 if(!Number.isSafeInteger(step)||step<=0)return false
 const bars=item.data.slice(-480)
 return bars.some((b,i)=>i&&b.t-bars[i-1].t>step&&(b.t-bars[i-1].t)%step===0&&
   item.periods.some(p=>p.session==='regular'&&p.start<=bars[i-1].t&&b.t<p.end))
}
const probes=new Map(),pendingProbes=new Map()
async function recheckMinutes(item,read,now=Date.now()){
 if(!hasMinuteGap(item))return item
 const key=[item.name,item.scale,item.provider,item.data.at(-1).t].join('/')
 let task=pendingProbes.get(key)
 if(!task){
   if(now-probes.get(key)<120000)return item
   task=Promise.resolve().then(read).finally(()=>pendingProbes.delete(key))
   pendingProbes.set(key,task)
   if(probes.size>=200&&!probes.has(key))probes.delete(probes.keys().next().value)
   probes.set(key,now)
 }

 try{
   const other=await task
   if(other.provider!==item.provider)return item
   const result=restoreMinutes(other,item,true)
   if(result!==item)return {...result,restored:item.restored||0,recovered:result.restored}
 }catch{} // Retain the validated primary result.
 return item
}
function minuteLag(item,now=Date.now()){
 const last=item.data.at(-1)
 const session=item.periods.find(p=>p.session==='regular'&&p.start<=now/1000&&now/1000<p.end)
 if(!session||!last||last.t>now/1000)return null
 // No current session bars yet: count only trading time, not the overnight gap.
 return Math.max(0,Math.floor(now/1000-Math.max(last.t,session.start)-(item.scale||1)*60))
}
function healthScore(row){
 const errors=50*row.failed/row.total
 const slow=Math.min(25,Math.max(0,(row.avg||0)-500)/100)
 const stale=Math.min(40,Math.max(0,(row.lag||0)-30)/3)
 return Math.max(0,Math.round(100-errors-slow-stale-(row.cooldown?40:0)))
}
// Fixed channel IDs only. Do not record symbols, URLs, credentials or error messages.
function createMonitor(now=Date.now){
 const channels=new Map(),events=[]
 const history=()=>events.filter(e=>now()-e.at<86400000).map(e=>({...e})).reverse()
 function record(id,kind,status=0,until=0){
   const at=now(),last=events.at(-1)
   if(last&&last.id===id&&last.kind===kind&&last.status===status&&at-last.at<60000){
     last.at=at;last.count++;last.until=until
   }else events.push({id,at,kind,status,until,count:1})
   if(events.length>200)events.shift()
 }
 function cooling(id){return (channels.get(id)?.until||0)>now()}
 async function measure(id,read){
   const start=now()
   const state=channels.get(id)||{samples:[],failures:0,until:0}
   channels.set(id,state)
   const epoch=state.epoch||0
   const probing=!!state.until&&start>=state.until
   if(probing)state.probeUntil=start+15000
   let ok=false,transient=false
   try{
     const value=await read()
     ok=true
     if(epoch===(state.epoch||0)&&!cooling(id)){
       if(probing){
         state.epoch=epoch+1
         state.recovered=now()
         state.observed=undefined
       }
       if(state.failures)record(id,'recovered')
       state.failures=state.until=state.probeUntil=state.badGateway=state.round=0
     }
     return value
   }catch(error){
     if(epoch!==(state.epoch||0)||cooling(id))throw error
     state.probeUntil=0
     state.badGateway=error.status===502?(now()-(state.lastFailure??0)>60000?1:(state.badGateway||0)+1):0
     // A missing ticker or a permission error isn't evidence of an outage.
     if(error.name==='TimeoutError'||error instanceof SyntaxError||error instanceof TypeError||error.status>=500||error.transient){
       transient=true
       if(now()-(state.lastFailure??0)>60000)state.failures=0
       state.lastFailure=now()
       state.failures++
       if((probing||state.failures>=2)&&/^(cn-(east-minute|sina-minute|east-day|tencent-day|sina-tick|tencent-tick)|us-yahoo[12](-minute)?)$/.test(id))
       {
         state.round=Math.min(4,(state.round||0)+1)
         state.until=now()+30000*2**(state.round-1)
         state.epoch=epoch+1
       }
       record(id,state.until>now()?'cooling':error.name==='TimeoutError'?'timeout':'failed',
         Number.isInteger(error.status)&&error.status>=500&&error.status<600?error.status:0,state.until)
     }else state.failures=0
     throw error
   }finally{
     const end=now()
     state.samples.push({ms:Math.max(0,end-start),ok,end,transient})
     if(state.samples.length>20)state.samples.shift()
   }
 }
 function observe(id,lag){
   const state=channels.get(id)
   if(!state||!Number.isFinite(lag)||lag<0)return
   if(cooling(id))return
   state.lag=lag;state.observed=now()
   state.ages||=[]
   state.ages.push({lag,end:state.observed})
   if(state.ages.length>20)state.ages.shift()
 }
 function preferBackup(a,b){
   if(cooling(b))return false
   if(cooling(a))return true
   const state=channels.get(a)
   if(state?.until){
     // Reserve the next ordinary read as a single recovery probe, not a polling timer.
     if(state.probeUntil>now())return true
     state.probeUntil=now()+15000
     return false
   }
   const recent=report(true),x=recent.find(r=>r.id===a),y=recent.find(r=>r.id===b)
   // Use one ordinary request to sample an idle backup when the primary stays slow.
   if(x?.successes>=5&&x.p50>=800&&(!y||y.ok&&y.successes<3&&y.p95<x.p50*.7&&(y.lag==null||y.lag<=90))&&now()>=(state.sampleAt||0)){
     state.sampleAt=now()+30000
     return true
   }
   // Require a sustained speed advantage and an equally fresh healthy backup.
   const faster=x?.successes>=5&&y?.successes>=3&&x.p50>=800&&y.p95<x.p50*0.7&&
     y.score>=x.score&&y.score>=85&&(x.lag==null||y.lag!=null&&y.lag<=x.lag+5)
   const degraded=!!(x&&x.total>=3&&y?.ok&&((x.score<80&&y.score>=x.score+15)||faster))
   if(!degraded){if(state)state.tryAt=0;return false}
   if(state.tryAt&&now()>=state.tryAt){state.tryAt=now()+30000;return false}
   state.tryAt||=now()+30000
   return true
 }
 function report(detailed=false){
   const rows=[]
   for(const [id,state] of channels){
     const recent=state.samples.filter(x=>now()-x.end<300000)
     if(!recent.length)continue
     const good=recent.filter(x=>x.ok)
     rows.push({id,ms:recent.at(-1).ms,ok:recent.at(-1).ok,total:recent.length,
       failed:recent.length-good.length,avg:good.length?Math.round(good.reduce((n,x)=>n+x.ms,0)/good.length):null,
       cooldown:Math.max(0,Math.ceil((state.until-now())/1000))})
   }
   if(detailed)for(const row of rows){
     const state=channels.get(row.id)
     const times=state.samples.filter(s=>s.ok&&now()-s.end<300000).map(s=>s.ms).sort((a,b)=>a-b)
     row.successes=times.length
     row.p50=times[Math.ceil(times.length*.5)-1]??null
     row.p95=times[Math.ceil(times.length*.95)-1]??null
     row.maxMs=times.at(-1)??null
     const ages=(state.ages||[]).filter(s=>now()-s.end<300000).map(s=>s.lag).sort((a,b)=>a-b)
     row.lagP95=ages[Math.ceil(ages.length*.95)-1]??null
     row.lag=now()-state.observed<90000?state.lag:null
     const failed=state.samples.filter(s=>now()-s.end<300000&&s.transient).length
     row.badGateway=state.badGateway||0
     row.phase=row.cooldown?'cooling':state.until?(state.probeUntil>now()?'probing':'ready'):
       state.recovered!=null&&now()-state.recovered<60000?'recovered':'normal'
     const fresh=state.samples.filter(s=>s.end>=state.recovered&&now()-s.end<300000)
     row.score=healthScore({...row,failed})
     if(state.recovered!=null&&!state.until&&fresh.length){
       const recent=fresh.filter(s=>s.ok)
       row.score=healthScore({...row,total:fresh.length,failed:fresh.filter(s=>s.transient).length,
         avg:recent.length?recent.reduce((n,s)=>n+s.ms,0)/recent.length:null})
     }
   }
   return rows
 }
 return {history,measure,cooling,report,observe,preferBackup}
}
const monitor=createMonitor()
module.exports={recheckMinutes,minuteLag,healthScore,singleFlight,readQuote,batchQuotes,restoreMinutes,createMonitor,monitor}
