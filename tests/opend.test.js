const test=require('node:test'),assert=require('node:assert/strict')
const net=require('node:net'),{once}=require('node:events')
const {probe,history,bars,packet,stream}=require('../src/opend')
async function mock(t,respond){
 const listener=net.createServer(socket=>{
   let buf=Buffer.alloc(0)
   socket.on('data',part=>{
     buf=Buffer.concat([buf,part])
     while(buf.length>=44&&buf.length>=44+buf.readUInt32LE(12)){
       const length=44+buf.readUInt32LE(12)
       assert.equal(buf.toString('ascii',0,2),'FT')
       assert.equal(buf[6],1)
       const id=buf.readUInt32LE(2),seq=buf.readUInt32LE(8)
       const body=JSON.parse(buf.subarray(44,length))
       buf=buf.subarray(length)
       const data=respond(id,body.c2s,seq)
       const reply=Buffer.isBuffer(data)?data:packet(id,seq,{retType:0,s2c:data})
       socket.write(reply.subarray(0,17))
       setImmediate(()=>socket.write(reply.subarray(17)))
     }
   })
 })
 listener.listen(0,'127.0.0.1');await once(listener,'listening')
 t.after(()=>listener.close())
 return listener.address().port
}
const init={serverVer:1000,keepAliveInterval:10,loginUserID:'private',connAESKey:'private'}
const bar=time=>({time,openPrice:5,lowPrice:4,highPrice:7,closePrice:6,volume:'100'})
test('local handshake exposes only version, paginates and verifies symbol',async t=>{
 const port=await mock(t,(id,body)=>{
   if(id===1001){assert.equal(body.pushProtoFmt,1);return init}
   assert.equal(id,3103)
   const security={market:11,code:'AAPL'}
   return body.nextReqKey?{security,klList:[bar('2026-01-06')]}:{security,nextReqKey:'YQ==',klList:[bar('2026-01-05')]}
 })
 assert.deepEqual(await probe(port),{version:1000})
 const result=await history(port,'AAPL')
 assert.deepEqual(result.data.map(x=>x.date),['2026-01-05','2026-01-06'])
 await assert.rejects(history(port,'MSFT'),/不匹配/)
})
test('minute bars convert ending times to New York session starts across DST',()=>{
 const result=bars('AAPL',[bar('2026-01-05 09:31:00'),bar('2026-07-01 09:31:00'),bar('2026-07-01 16:01:00')],true)
 assert.deepEqual(result.data.map(x=>new Date(x.t*1000).toISOString().slice(11,16)),['14:30','13:30'])
 assert.deepEqual(result.periods.map(p=>p.start),result.data.map(x=>x.t))
})
test('invalid checksum and permission denial fail without data fallback',async t=>{
 const bad=await mock(t,(id,body,seq)=>{
   const r=packet(id,seq,{retType:0,s2c:init});r[16]^=1;return r
 })
 await assert.rejects(probe(bad),/无效/)
 const denied=await mock(t,(id,body,seq)=>packet(id,seq,{retType:-1,retMsg:'没有权限'}))
 await assert.rejects(probe(denied),/没有权限/)
})
test('subscribe to basic quotes only and route requested symbols to SSE',async t=>{
 const port=await mock(t,(id,body,seq)=>{
   if(id===1001)return init
   if(id===3001){
     assert.deepEqual(body.subTypeList,[1])
     const tick={security:{market:11,code:'AAPL'},curPrice:121,lastClosePrice:120,updateTimestamp:1767623400}
     return Buffer.concat([packet(id,seq,{retType:0}),packet(3005,0,{retType:0,s2c:{basicQotList:[tick,{...tick,security:{market:11,code:'BAD'}}]}})])
   }
   assert.equal(id,3004);return {basicQotList:[]}
 })
 const out=new (require('node:events').EventEmitter)(),messages=[]
 Object.assign(out,{writeHead(){},write(s){if(s.startsWith('data: '))messages.push(JSON.parse(s.slice(6)))},end(){}})
 await stream(out,port,['AAPL'])
 out.destroyed=true;out.emit('close')
 assert.deepEqual(messages,[{state:'open'},{name:'AAPL',time:1767623400000,price:121,prev:120}])
})
