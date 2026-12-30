// Local read-only OpenD transport. No general protocol relay or trading commands.
const net=require('node:net')
const {createHash,randomUUID}=require('node:crypto')
const digest=b=>createHash('sha1').update(b).digest()
function packet(id,seq,body){
 const bytes=Buffer.from(JSON.stringify(body)),head=Buffer.alloc(44)
 head.write('FT');head.writeUInt32LE(id,2);head[6]=1
 head.writeUInt32LE(seq,8);head.writeUInt32LE(bytes.length,12);digest(bytes).copy(head,16)
 return Buffer.concat([head,bytes])
}
function connection(port,onQuote=()=>{},onEnd=()=>{}){
 const socket=net.createConnection({host:'127.0.0.1',port})
 let buf=Buffer.alloc(0),seq=0,closed=false,timer
 const pending=new Map()
 function close(err=Error('OpenD 已断开')){
   if(closed)return
   closed=true;clearInterval(timer);socket.destroy()
   for(const p of pending.values()){clearTimeout(p.timeout);p.reject(err)}
   pending.clear();onEnd(err)
 }
 socket.on('error',()=>close(Object.assign(Error('无法连接本机 OpenD，请检查登录状态和端口'),{transient:true})))
 socket.on('close',()=>close())
 socket.on('data',chunk=>{
   try{
     buf=Buffer.concat([buf,chunk])
     while(buf.length>=44){
       const len=buf.readUInt32LE(12),id=buf.readUInt32LE(2),serial=buf.readUInt32LE(8)
       if(buf.toString('ascii',0,2)!=='FT'||buf[6]!==1||len>8*1024*1024)throw Error()
       if(buf.length<44+len)return
       const bytes=buf.subarray(44,44+len)
       if(!digest(bytes).equals(buf.subarray(16,36)))throw Error()
       const msg=JSON.parse(bytes.toString())
       buf=buf.subarray(44+len)
       if(id===3005){if(msg.retType===0)onQuote(msg.s2c);continue}
       const p=pending.get(serial)
       if(!p||p.id!==id)continue
       pending.delete(serial);clearTimeout(p.timeout)
       if(msg.retType!==0)p.reject(Error('富途 OpenD · '+String(msg.retMsg||'请求失败，请检查行情权限').slice(0,160)))
       else p.resolve(msg.s2c||{})
     }
   }catch{close(Error('OpenD 数据格式无效，请检查本机 TCP 端口和加密设置'))}
 })
 function request(id,c2s){
   return new Promise((resolve,reject)=>{
     if(closed)return reject(Error('OpenD 已断开'))
     const serial=++seq
     const timeout=setTimeout(()=>close(Object.assign(Error('OpenD 请求超时'),{name:'TimeoutError'})),id===1001?3500:8000)
     pending.set(serial,{id,resolve,reject,timeout})
     socket.write(packet(id,serial,{c2s}))
   })
 }
 async function init(){
   const result=await request(1001,{clientVer:50,clientID:'WatchDesk-'+randomUUID(),recvNotify:false,packetEncAlgo:-1,pushProtoFmt:1,programmingLanguage:'JavaScript'})
   if(!result.serverVer||!result.keepAliveInterval)throw Error('OpenD 握手未完成')
   timer=setInterval(()=>request(1004,{time:Math.floor(Date.now()/1000)}).catch(close),Math.max(1000,result.keepAliveInterval*500))
   return {version:result.serverVer}
 }
 return {init,request,close}
}
const sec=code=>({market:11,code})
const et=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
function epoch(r){
 const t=Number(r.timestamp??r.updateTimestamp)
 if(t>0&&Number.isFinite(t))return Math.floor(t)
 const text=r.time||r.updateTime
 if(!/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(text))return NaN
 for(const offset of ['-04:00','-05:00']){
   const ms=Date.parse(text.replace(' ','T')+offset)
   if(Number.isFinite(ms)&&et.format(ms)===text)return ms/1000
 }
 return NaN
}
const {tradingDay}=require('./market')
function bars(name,rows,minute,title){
 const data=[],sessions=new Map()
 for(const r of rows){
   if(r.isBlank)continue
   const o=r.openPrice,h=r.highPrice,l=r.lowPrice,c=r.closePrice,v=Number(r.volume)
   if(![o,h,l,c,v].every(Number.isFinite)||v<0||l<=0||l>Math.min(o,c)||h<Math.max(o,c))throw Error('富途 K 线字段异常')
   if(minute){
     // OpenD labels a one-minute bar by its end. WatchDesk stores its start.
     const t=epoch(r)-60
     if(!Number.isFinite(t))throw Error('富途分钟时间无效')
     const local=et.format(t*1000),date=local.slice(0,10),clock=local.slice(11,16)
     const day=tradingDay(date,false)
     if(!day.open||clock<'09:30'||clock>=day.close)continue
     if(t<=data.at(-1)?.t)throw Error('富途分钟顺序异常')
     const start=t-(Number(clock.slice(0,2))*60+Number(clock.slice(3))-570)*60
     sessions.set(date,{start,end:start+(day.close==='13:00'?12600:23400),session:'regular'})
     data.push({t,o,h,l,c,v})
   }else{
     const date=r.time?.slice(0,10)
     if(!/^\d{4}-\d\d-\d\d$/.test(date)||date<=data.at(-1)?.date)throw Error('富途日期异常')
     data.push({date,o,h,l,c,v})
   }
 }
 if(data.length<2)throw Error('富途 K 线不足，请检查标的和权限')
 const common={name,provider:'futu',fetched:Date.now()}
 return minute?{...common,data,periods:[...sessions.values()]}:{...common,data:data.slice(-1250),title:title||name,venue:'美股',status:'富途 OpenD · 不复权'}
}
const requests=new Map(),cache=new Map()
async function history(port,name,minute=false,force=false){
 const key=[port,name,minute].join('/')
 const cached=cache.get(key)
 if(!force&&cached&&Date.now()-cached.fetched<(minute?30000:300000))return cached
 if(requests.has(key))return requests.get(key)
 const task=require('./quote-engine').monitor.measure('us-opend',async()=>{
   const conn=connection(port)
   try{
     await conn.init()
     const now=Date.now(),date=ms=>et.format(ms).slice(0,10)
     const options={security:sec(name),rehabType:0,klType:minute?1:2,beginTime:date(now-(minute?10:1825)*86400000),endTime:date(now),maxAckKLNum:1000}
     const rows=[]
     let title
     for(let i=0;i<6;i++){
       const page=await conn.request(3103,options)
       if(page.security?.market!==11||page.security.code!==name)throw Error('富途返回标的不匹配')
       title=page.name||title;rows.push(...(page.klList||[]))
       if(!page.nextReqKey)break
       if(i===5)throw Error('富途分页未完成')
       options.nextReqKey=page.nextReqKey
     }
     const result=bars(name,rows,minute,title)
     if(minute){
       const {monitor,minuteLag}=require('./quote-engine')
       monitor.observe('us-opend',minuteLag(result))
     }
     if(cache.size>=64)cache.delete(cache.keys().next().value)
     cache.set(key,result)
     return result
   }finally{conn.close()}
 })
 requests.set(key,task)
 try{return await task}finally{requests.delete(key)}
}
async function probe(port){
 const c=connection(port)
 try{return await c.init()}finally{c.close()}
}
async function stream(res,port,names){
 res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','Connection':'keep-alive'})
 const send=obj=>{if(!res.destroyed&&!res.writableEnded)res.write('data: '+JSON.stringify(obj)+'\n\n')}
 res.write('retry: 12000\n\n')
 let ready=false
 const early=new Map(),latest=new Map()
 function publish(data){
   for(const r of data?.basicQotList||[]){
     const name=r.security?.code,time=epoch(r)*1000
     if(r.security?.market!==11||!names.includes(name)||!Number.isFinite(time)||!Number.isFinite(r.curPrice)||r.curPrice<=0||r.isSuspended)continue
     if(!ready){early.set(name,r);continue}
     const prior=latest.get(name)
     if(prior&&(prior.time>time||prior.time===time&&prior.price===r.curPrice))continue
     const quote={name,time,price:r.curPrice,prev:r.lastClosePrice}
     latest.set(name,quote);send(quote)
   }
 }
 const conn=connection(port,publish,err=>{send({state:'failed',message:err.message});res.end()})
 res.once('close',()=>conn.close())
 try{
   await conn.init()
   const securityList=names.map(sec)
   await conn.request(3001,{securityList,subTypeList:[1],isSubOrUnSub:true,isRegOrUnRegPush:true,isFirstPush:true})
   send({state:'open'});ready=true
   publish({basicQotList:[...early.values()]});early.clear()
   publish(await conn.request(3004,{securityList}))
 }catch(e){conn.close(e)}
}
module.exports={history,probe,stream,packet,bars}
