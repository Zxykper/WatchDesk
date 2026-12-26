const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {selectNames,restore}=require('../src/downloads')
const {server}=require('../server')
const cn=require('../src/china')
const {store}=require('../src/cnstore')

test('board selection uses exact exchanges and removes duplicates and indices',()=>{
 const names=['600519.SH','000001.SZ','300001.SZ','688001.SH','920001.BJ']
 const rows=names.concat('688001.SH','000001.SH','600519.SZ','AAPL','399001.SZ').map(name=>({name}))
 assert.deepEqual(selectNames(rows,['all']),names)
 assert.deepEqual(selectNames(rows,['growth','star']),names.slice(2,4))
 assert.deepEqual(selectNames(rows,['bj']),[names[4]])
 assert.deepEqual(selectNames(rows,[]),[])
})
test('checkpoint validation rejects bad cursors, foreign names and invalid settings',()=>{
 const job={names:['600519.SH','300001.SZ'],cursor:1,failed:['600519.SH'],total:2,started:Date.now(),running:true}
 const input={boards:['sh','growth'],speed:'slow',auto:true,job}
 assert.deepEqual(restore(input),input)
 for(const patch of [{cursor:4},{cursor:-1},{names:['AAPL']},{failed:['300001.SZ']},{total:1},{started:null}])
   assert.equal(restore({...input,job:{...job,...patch}}).job,undefined)
 assert.deepEqual(restore({boards:['unknown'],auto:'yes',speed:'x'}),{boards:[],auto:false,speed:'normal'})
})
test('recent downloads validate origin and action, persist only 60 bars and preserve longer history',async t=>{
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>{server.closeAllConnections();server.close()})
 const origin='http://127.0.0.1:'+server.address().port
 const name='600519.SH'
 const url=origin+'/api/cn/download?q='+name
 const headers={origin,'x-watchdesk-action':'download-daily'}
 const get=global.fetch,limits=[]
 t.mock.method(global,'fetch',async (input,options)=>{
   if(input.startsWith(origin))return get(input,options)
   const q=new URL(input).searchParams
   limits.push(q.get('lmt'))
   assert.equal(q.get('fqt'),'0')
   const klines=Array.from({length:90},(_,i)=>new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10)+',10,11,12,9,30')
   return Response.json({data:{name:'fixture',market:1,code:'600519',klines}})
 })
 for(const bad of [{origin},{...headers,origin:'https://foreign.invalid'}])
   assert.equal((await get(url,{method:'POST',headers:bad})).status,403)
 assert.equal((await get(url.replace(name,'AAPL'),{method:'POST',headers})).status,400)
 assert.deepEqual(limits,[])
 const download=async()=>{
   const res=await get(url,{method:'POST',headers})
   assert.equal(res.status,200)
   return res.json()
 }
 const first=await download()
 assert.equal(first.count,60)
 assert.equal(first.data,undefined)
 assert.equal(store().get(name).data.length,60)
 await cn.api('sync',name,true)
 assert.equal(store().get(name).data.length,90)
 assert.equal((await download()).count,90)
 assert.deepEqual(limits,['60','1250','60'])
 assert.equal(store().get(name).data.length,90)
})
