const test=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const cn=require('../src/china')
const {server}=require('../server')
test('normal chart reads cannot create or replace scanner rows; removal checks origin and version',async t=>{
 assert.ok(process.env.NODE_TEST_CONTEXT)
 const name='000001.SZ',db=require('../src/cnstore').store()
 const request=global.fetch
 let last=12
 t.mock.method(global,'fetch',async()=>Response.json({data:{code:'000001',name:'平安银行',klines:['2026-12-15,11,12,13,10,11','2026-12-16,12,'+last+',13,10,12']}}))
 await cn.api('history',name,true)
 assert.deepEqual(db.list(),[])
 await cn.api('sync',name,true)
 const row=db.list()[0]
 assert.ok(row.bytes>0)
 last=13
 assert.equal((await cn.api('history',name,true)).data.at(-1).c,13)
 assert.equal((await cn.api('local',name))[0].data.at(-1).c,12)
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>server.close())
 const origin='http://127.0.0.1:'+server.address().port
 const remove=(stamp,source=origin)=>request(origin+'/api/cn/selection?q='+name+'&fetched='+stamp,{method:'DELETE',headers:{origin:source,'X-WatchDesk-Action':'remove-selection'}})
 assert.equal((await remove(row.fetched,'https://example.org')).status,403)
 assert.equal((await remove(row.fetched-1)).status,409)
 assert.equal(db.list().length,1)
 assert.equal((await remove(row.fetched)).status,200)
 assert.deepEqual(db.list(),[])
})
