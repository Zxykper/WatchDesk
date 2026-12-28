const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {createSyncServer}=require('../sync-server')
const origin='https://desk.example',invite='isolated-test-registration-code'
const body=Buffer.alloc(48,7).toString('base64')
async function fixture(t,file=':memory:'){
 const server=createSyncServer({file,origins:[origin],invite})
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const close=()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)})
 t.after(()=>server.listening?close():undefined)
 const api=async(action,extra={},id='a',headers={})=>{
   const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/watchdesk-sync',{
     method:'POST',headers:{origin,'content-type':'application/json','x-watchdesk-action':'sync-v1',authorization:'Bearer '+id.repeat(64),...headers},
     body:JSON.stringify({action,slot:'cn/watch',...extra})})
   assert.equal(r.headers.get('cache-control'),'no-store')
   return [r.status,await r.json()]
 }
 api.close=close
 return api
}
test('sync service is opt-in and validates origin, action, enrollment and slots',async t=>{
 assert.throws(()=>createSyncServer({}))
 assert.throws(()=>createSyncServer({file:':memory:',invite,origins:['http://example.org']}))
 const api=await fixture(t)
 for(const headers of [{origin:'null'},{origin:'https://another.example'},{'x-watchdesk-action':''},{'content-type':'text/plain'}])
   assert.equal((await api('register',{code:invite},'a',headers))[0],403)
 assert.equal((await api('register',{code:'wrong'}))[0],401)
 assert.equal((await api('login'))[0],401)
 assert.equal((await api('register',{code:invite}))[0],201)
 assert.equal((await api('login'))[0],200)
 for(const slot of ['cn/journal','cn/paper0','us/paper4','cn/secret','all'])assert.equal((await api('pull',{slot}))[0],400)
 assert.equal((await api('push',{rev:0,data:'invalid'}))[0],400)
})
test('sync isolates accounts, markets and paper slots, serializes writers and removes account data',async t=>{
 const api=await fixture(t)
 for(const id of ['a','b'])await api('register',{code:invite},id)
 const write=rev=>api('push',{data:body,rev,slot:'us/paper2'})
 for(const rev of [0,1]){
   const writes=await Promise.all([write(rev),write(rev)])
   assert.deepEqual(writes.map(x=>x[0]).sort(),[200,409])
 }
 assert.equal((await api('pull',{slot:'us/paper2'}))[1].rev,2)
 assert.equal((await api('pull',{slot:'us/paper2'},'b'))[1].rev,0)
 for(const slot of ['cn/paper2','us/paper1','us/layout'])assert.equal((await api('pull',{slot}))[1].rev,0)
 await api('delete')
 assert.equal((await api('login'))[0],401)
 assert.equal((await api('login',{},'b'))[0],200)
 await api('register',{code:invite})
 assert.equal((await api('pull',{slot:'us/paper2'}))[1].rev,0)
})

test('encrypted records survive restart and deletion persists',async t=>{
 const fs=require('node:fs'),path=require('node:path')
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'wd-sync-test-'))
 const file=path.join(dir,'sync.sqlite')
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const first=await fixture(t,file)
 await first('register',{code:invite})
 assert.equal((await first('push',{rev:0,data:body}))[0],200)
 await first.close()
 const second=await fixture(t,file)
 assert.equal((await second('pull'))[1].data,body)
 await second('delete')
 await second.close()
 const third=await fixture(t,file)
 assert.equal((await third('login'))[0],401)
 await third.close()
})

test('Postgres integration preserves compare-and-set and account deletion',{skip:!process.env.WD_TEST_PG},async t=>{
 const databaseUrl=process.env.WD_TEST_PG
 assert.equal(new URL(databaseUrl).hostname,'127.0.0.1')
 const {randomBytes}=require('node:crypto')
 const authorization='Bearer '+randomBytes(32).toString('hex')
 const service=createSyncServer({databaseUrl,invite,origins:[origin]})
 service.listen(0,'127.0.0.1')
 await once(service,'listening')
 t.after(()=>{service.closeAllConnections();service.close()})
 const url='http://127.0.0.1:'+service.address().port+'/api/watchdesk-sync'
 const post=(action,extra={})=>fetch(url,{method:'POST',headers:{origin,authorization,'content-type':'application/json','x-watchdesk-action':'sync-v1'},body:JSON.stringify({action,slot:'us/watch',...extra})})
 assert.equal((await fetch(url+'/health')).status,200)
 assert.equal((await post('register',{code:invite})).status,201)
 for(const rev of [0,1]){
   const writes=await Promise.all(Array.from({length:4},()=>post('push',{rev,data:body})))
   assert.deepEqual(writes.map(r=>r.status).sort(),[200,409,409,409])
 }
 assert.equal((await (await post('pull')).json()).rev,2)
 assert.equal((await post('delete')).status,200)
 assert.equal((await post('login')).status,401)
})
