const {restoreMinutes,minuteLag,recheckMinutes,monitor}=require('./quote-engine')
// Yahoo pricing protobuf fields checked against https://github.com/ranaroussi/yfinance/blob/main/yfinance/pricing.proto
function decode(message){
 const buf=Buffer.from(message,'base64')
 let offset=0,name,price,time
 function integer(){
   let value=0
   for(let k=0;k<10&&offset<buf.length;k++){
     const byte=buf[offset++]
     value+=(byte&127)*2**(7*k)
     if(byte<128)return value
   }
   throw Error('invalid varint')
 }
 while(offset<buf.length){
   const tag=integer()
   if(tag===10){
     const length=integer()
     name=buf.toString('utf8',offset,offset+length)
     offset+=length
   }else if(tag===21){price=buf.readFloatLE(offset);offset+=4}
   else if(tag===24){const t=integer();time=t%2?-(t+1)/2:t/2}
   else if(tag%8===0)integer()
   else if(tag%8===1)offset+=8
   else if(tag%8===5)offset+=4
   else if(tag%8===2){const length=integer();offset+=length}
   else throw Error('unknown wire type')
   if(offset>buf.length)throw Error('truncated frame')
 }
 if(!name||!Number.isFinite(price)||price<=0||!Number.isSafeInteger(time)||time<=0)throw Error('invalid tick')
 return {name,price,time}
}

function stream(res,names){
 res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive','X-Accel-Buffering':'no'})
 res.write('retry: 4000\n\n')
 // Bound queued SSE bytes for a suspended tab or a stalled mobile connection.
 const write=chunk=>{
   if(res.destroyed||res.writableEnded)return
   if(res.writableNeedDrain){res.destroy();return}
   res.write(chunk)
 }
 const send=obj=>write('data: '+JSON.stringify(obj)+'\n\n')
 const ws=new WebSocket('wss://streamer.finance.yahoo.com/?version=2')
 const timeout=setTimeout(()=>res.end(),15000)
 const heartbeat=setInterval(()=>write(': ping\n\n'),20000)
 res.on('close',()=>{
   clearTimeout(timeout)
   clearInterval(heartbeat)
   ws.onopen=ws.onmessage=ws.onclose=ws.onerror=null
   ws.close()
 })
 ws.onopen=()=>{
   clearTimeout(timeout)
   ws.send(JSON.stringify({subscribe:names}))
   send({state:'open'})
 }
 ws.onmessage=event=>{
   try{
     const payload=JSON.parse(event.data)
     if(payload.type!=='pricing')return
     const tick=decode(payload.message)
     if(names.includes(tick.name))send(tick)
   }catch{}
 }
 ws.onerror=ws.onclose=()=>{if(!res.destroyed)res.end()}
}

const {tradingDay}=require('./market')
function parseMinutes(raw,name){
 const result=raw.chart.result?.[0],meta=result?.meta
 if(!meta||meta.symbol!==name||meta.currency!=='USD'||meta.dataGranularity!=='1m'||
   meta.exchangeTimezoneName!=='America/New_York'||!['ETF','EQUITY'].includes(meta.instrumentType))
   throw Error('该品种没有可用的美股分钟行情')
 const periods=['pre','regular','post'].flatMap(session=>
   (meta.tradingPeriods?.[session]||[]).flat().filter(Boolean).flatMap(({start,end})=>{
     if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||start>8640000000000)return []
     if(session!=='regular')return [{start,end,session}]
     // Regular NYSE sessions start and finish on the same UTC date.
     const day=tradingDay(new Date(start*1000).toISOString().slice(0,10),false)
     if(day.known&&!day.open)return []
     if(day.close==='13:00')end=Math.min(end,start+210*60)
     return [{start,end,session}]
   }))
 if(!periods.length)throw Error('缺少交易时段，暂时无法显示分钟行情')
 const q=result.indicators.quote[0], unique=new Map()
 for(const [i,ts] of result.timestamp.entries()){
   const t=Math.floor(ts/60)*60
   if(!periods.some(p=>p.start<=t&&t<p.end))continue
   const [o,h,l,c,v]=['open','high','low','close','volume'].map(key=>q[key]?.[i])
   if(![o,h,l,c].every(Number.isFinite)||l<=0||l>Math.min(o,c)||h<Math.max(o,c))continue
   const existing=unique.get(t)
   if(existing&&ts!==t){
     existing.h=Math.max(existing.h,c);existing.l=Math.min(existing.l,c);existing.c=c
   }else unique.set(t,{t,o,h,l,c,v:ts===t&&Number.isFinite(v)&&v>=0?v:0})
 }
 const data=[...unique.values()].sort((a,b)=>a.t-b.t)
 if(!data.length)throw Error('暂无有效分钟数据')
 return {data,periods,fetched:Date.now(),name}
}
const snapshots=new Map(),pending=new Map()
async function minutes(name,request,force=false){
 const old=snapshots.get(name)
 if(old&&!old.stale&&!force&&Date.now()-old.fetched<20000)return old
 if(pending.has(name))return pending.get(name)
 const stale=()=>{
   const item={...old,stale:true}
   if(snapshots.get(name)===old)snapshots.set(name,item)
   return item
 }
 const task=(async()=>{
   try{
     const path='/v8/finance/chart/'+name+'?range=5d&interval=1m&includePrePost=true'
     const parse=raw=>{
       const snap=parseMinutes(raw,name)
       if(raw.gateway){
         snap.gateway=raw.gateway
         monitor.observe(raw.gateway,minuteLag(snap))
       }
       return snap
     }
     const raw=await request(path)
     let first,probe
     const check=()=>probe??=request(path,raw.gateway).then(parse)
     try{first=parse(raw)}catch(error){
       if(!raw.gateway)throw error
       first=await check()
     }
     if(raw.gateway&&(minuteLag(first)>90||old&&first.data.at(-1).t<old.data.at(-1).t)){
       try{
         const other=await check()
         if(other.data.at(-1).t>first.data.at(-1).t)first=other
       }catch{}
     }
     const item=await recheckMinutes(restoreMinutes(old,first),check)
     if(old&&item.data.at(-1).t<old.data.at(-1).t)return stale()
     snapshots.delete(name)
     if(snapshots.size>=20)snapshots.delete(snapshots.keys().next().value)
     snapshots.set(name,item)
     return item
   }catch(e){
     if(old)return stale()
     throw e
   }
 })()
 pending.set(name,task)
 try{return await task}finally{pending.delete(name)}
}
module.exports={minutes,parseMinutes,stream,decode}
