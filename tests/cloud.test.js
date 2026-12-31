const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {createSyncServer}=require('../sync-server')
const origin='https://desk.example'
const body=Buffer.alloc(48,7).toString('base64')
const accountSecret=crypto.randomUUID(),password=crypto.randomUUID()
async function fixture(t,file=':memory:',databaseUrl){
 let now=Date.now(),latest
 const tokens={}
 const server=createSyncServer({file,databaseUrl,origins:[origin],accountSecret,now:()=>now,mailer:async m=>{latest=m.code}})
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const close=()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)})
 t.after(()=>server.listening?close():undefined)
 const api=async(action,extra={},id='a',headers={})=>{
   const protectedAction=['push','pull','pushAll','pullAll','delete','logout'].includes(action)
   const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/watchdesk-sync',{
     method:'POST',headers:{origin,'content-type':'application/json','x-watchdesk-action':'sync-v1',...(protectedAction&&tokens[id]?{authorization:'Bearer '+tokens[id]}:{}),...headers},
     body:JSON.stringify({action,slot:'cn/watch',...(!protectedAction?{email:id+'@example.test',password}:{}),...extra})})
   assert.equal(r.headers.get('cache-control'),'no-store')
   const reply=await r.json()
   if(reply.token)tokens[id]=reply.token
   return [r.status,reply]
 }
 api.health=()=>fetch('http://127.0.0.1:'+server.address().port+'/api/watchdesk-sync/health').then(async r=>{await r.text();return r.status})
 api.close=close
 api.code=async(purpose,id='a')=>{
   now+=61000
   assert.equal((await api('sendCode',{purpose},id))[0],200)
   return latest
 }
 api.enroll=async(id='a')=>{
   const [status,result]=await api('register',{code:await api.code('register',id)},id)
   assert.equal(status,200)
   return result
 }
 api.advance=ms=>now+=ms
 return api
}
test('email lookup validates input, returns only exists, sends no mail and enforces limits',async t=>{
 let mailCount=0,now=Date.now()
 const server=createSyncServer({file:':memory:',origins:[origin],accountSecret,now:()=>now,mailer:async()=>{mailCount++}})
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}))
 const call=async(email,headers={})=>{
   const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/watchdesk-sync',{
     method:'POST',headers:{origin,'content-type':'application/json','x-watchdesk-action':'sync-v1',...headers},
     body:JSON.stringify({action:'lookup',email})})
   assert.equal(r.headers.get('cache-control'),'no-store')
   return [r.status,await r.json()]
 }
 for(const headers of [{origin:'https://another.example'},{'x-watchdesk-action':''},{'content-type':'text/plain'}])
   assert.equal((await call('a@example.test',headers))[0],403)
 for(const bad of ['','invalid','a@b','a@example.','a'.repeat(65)+'@example.test',123,null])
   assert.equal((await call(bad))[0],400)
 const missing=await call('nobody@example.test')
 assert.deepEqual(missing,[200,{exists:false}])
 assert.deepEqual(Object.keys(missing[1]),['exists'])
 const api=await fixture(t)
 assert.deepEqual(await api('lookup',{},'a'),[200,{exists:false}])
 await api.enroll('a')
 const found=await api('lookup',{email:' A@EXAMPLE.TEST '},'a')
 assert.deepEqual(found,[200,{exists:true}])
 assert.deepEqual(Object.keys(found[1]),['exists'])
 for(let i=0;i<9;i++)assert.equal((await api('lookup',{},'a'))[0],200)
 assert.equal((await api('lookup',{},'a'))[0],429)
 assert.deepEqual(await api('lookup',{},'b'),[200,{exists:false}])
 api.advance(61000)
 for(let i=0;i<60;i++)assert.equal((await api('lookup',{email:`u${i}@example.test`}))[0],200)
 assert.equal((await api('lookup',{email:'u60@example.test'}))[0],429)
 assert.equal(mailCount,0)
})
test('registration and reset enforce mixed passwords before consuming the code',async t=>{
 const api=await fixture(t)
 for(const [action,valid] of [['register','a12345!6'],['reset','Z1234567']]){
   const code=await api.code(action)
   for(const password of ['a123456','12345678','abcdefgh!','1234567!','a1'+'b'.repeat(127),'a1😀😀😀']){
     assert.deepEqual(await api(action,{code,password}),[400,{error:'password_policy'}])
   }
   assert.equal((await api(action,{code,password:valid}))[0],200)
   assert.equal((await api('password',{password:valid}))[0],200)
 }
})
test('previously valid all-letter passwords still authenticate',async t=>{
 const fs=require('node:fs'),path=require('node:path')
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'wd-legacy-'))
 const file=path.join(dir,'legacy.sqlite'),api=await fixture(t,file)
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const {key}=await api.enroll()
 const password='LegacyLettersOnly',salt=crypto.randomUUID()
 const hash=require('node:crypto').scryptSync(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024})
 const db=new (require('node:sqlite').DatabaseSync)(file)
 try{db.prepare('UPDATE wd_email_accounts SET password=?').run(salt+':'+hash.toString('hex'))}finally{db.close()}
 assert.ok((await api('password',{password}))[1].key===key)
})
test('codes expire, are scoped, rate limited and cannot be reused',async t=>{
 const api=await fixture(t)
 let code=await api.code('register')
 assert.equal((await api('sendCode',{purpose:'otp'}))[0],429)
 assert.equal((await api('reset',{code}))[0],401)
 api.advance(300001)
 assert.equal((await api('register',{code}))[0],401)
 code=await api.code('register')
 for(let i=0;i<5;i++)assert.equal((await api('register',{code:'invalid'}))[0],401)
 assert.equal((await api('register',{code}))[0],401)
 const first=await api.enroll()
 code=await api.code('otp')
 const second=(await api('otp',{code}))[1]
 assert.ok(second.token&&second.token!==first.token&&second.key===first.key)
 assert.equal((await api('otp',{code}))[0],401)
 const next=crypto.randomUUID()
 assert.equal((await api('reset',{code:await api.code('reset'),password:next}))[0],200)
 for(const {token} of [first,second])assert.equal((await api('pull',{},'a',{authorization:'Bearer '+token}))[0],401)
 assert.equal((await api('password'))[0],401)
 assert.ok((await api('password',{password:next}))[1].key===first.key)
 await api('logout')
 assert.equal((await api('pull'))[0],401)
})
test('Resend uses fixed endpoint, refuses redirects and fails closed',async()=>{
 const {resend}=require('../email-auth')
 assert.equal(resend({}),null)
 const mail=resend({RESEND_API_KEY:'test',WATCHDESK_MAIL_FROM:'test@example.test'},async(url,r)=>{
   assert.equal(url,'https://api.resend.com/emails')
   assert.equal(r.redirect,'error')
   assert.match(JSON.parse(r.body).text,/Reset password/)
   return {ok:false}
 })
 await assert.rejects(mail({purpose:'reset',code:'000000',email:'test@example.test',english:true}),/Mail unavailable/)
})
test('sync service is opt-in and validates origin, action, enrollment and slots',async t=>{
 assert.throws(()=>createSyncServer({}))
 assert.throws(()=>createSyncServer({file:':memory:',accountSecret,origins:['http://example.org']}))
 const api=await fixture(t)
 for(const headers of [{origin:'null'},{origin:'https://another.example'},{'x-watchdesk-action':''},{'content-type':'text/plain'}])
   assert.equal((await api('register',{},'a',headers))[0],403)
 assert.equal((await api('login',{},'a',{authorization:'Bearer '+'a'.repeat(64)}))[0],401)
 assert.equal((await api('register',{code:'wrong'}))[0],401)
 assert.equal((await api('password'))[0],401)
 await api.enroll()
 assert.equal((await api('password'))[0],200)
 for(const slot of ['cn/journal','cn/paper0','us/paper4','cn/secret','all'])assert.equal((await api('pull',{slot}))[0],400)
 assert.equal((await api('push',{rev:0,data:'invalid'}))[0],400)
})
test('sync isolates accounts, markets and paper slots, serializes writers and removes account data',async t=>{
 const api=await fixture(t)
 for(const id of ['a','b'])await api.enroll(id)
 const write=rev=>api('push',{data:body,rev,slot:'us/paper2'})
 for(const rev of [0,1]){
   const writes=await Promise.all([write(rev),write(rev)])
   assert.deepEqual(writes.map(x=>x[0]).sort(),[200,409])
 }
 assert.equal((await api('pull',{slot:'us/paper2'}))[1].rev,2)
 assert.equal((await api('pull',{slot:'us/paper2'},'b'))[1].rev,0)
 for(const slot of ['cn/paper2','us/paper1','us/layout'])assert.equal((await api('pull',{slot}))[1].rev,0)
 await api('delete')
 assert.equal((await api('password'))[0],401)
 assert.equal((await api('password',{},'b'))[0],200)
 await api.enroll()
 assert.equal((await api('pull',{slot:'us/paper2'}))[1].rev,0)
})

test('encrypted records survive restart and deletion persists',async t=>{
 const fs=require('node:fs'),path=require('node:path')
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'wd-sync-test-'))
 const file=path.join(dir,'sync.sqlite')
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const first=await fixture(t,file)
 await first.enroll()
 assert.equal((await first('push',{rev:0,data:body}))[0],200)
 await first.close()
 const second=await fixture(t,file)
 await second('password')
 assert.equal((await second('pull'))[1].data,body)
 await second('delete')
 await second.close()
 const third=await fixture(t,file)
 assert.equal((await third('password'))[0],401)
 await third.close()
})

async function batchCheck(api){
 const row=(slot,rev=0)=>({slot,rev,data:body})
 const send=rows=>api('pushAll',{rows})
 const read=async()=>(await api('pullAll'))[1].rows.map(({slot,rev})=>[slot,rev])
 assert.equal((await send([row('cn/watch'),row('cn/watch')]))[0],400)
 assert.equal((await send([row('cn/watch'),row('us/journal')]))[0],400)
 assert.equal((await api('push',{slot:'us/layout',rev:0,data:body}))[0],200)
 assert.equal((await send([row('cn/watch'),row('us/layout')]))[0],409)
 assert.deepEqual(await read(),[['us/layout',1]])
 assert.equal((await send([row('cn/watch'),row('us/layout',1)]))[0],200)
 assert.deepEqual(await read(),[['cn/watch',1],['us/layout',2]])
 assert.equal((await api('pullAll',{known:{'cn/watch':1,'us/layout':2}}))[1].unchanged,true)
 assert.equal((await api('pullAll',{known:{'cn/watch':1}}))[1].rows.length,2)
 assert.equal((await api('pullAll',{known:{'cn/watch':2,'us/layout':2}}))[1].rows.length,2)
 const delta=(await api('pullAll',{known:{'cn/watch':1,'us/layout':1},delta:true}))[1]
 assert.deepEqual(delta.slots,['cn/watch','us/layout'])
 assert.deepEqual(delta.rows.map(r=>r.slot),['us/layout'])
 const wallet='crypto:binance/paper1-USD'
 const pushSpot=rows=>api('pushAll',{rows,spot:true})
 assert.equal((await send([row(wallet)]))[0],400)
 assert.equal((await pushSpot([row(wallet+'T')]))[0],400)
 assert.equal((await pushSpot([row(wallet),row('crypto:kraken/watch')]))[0],200)
 assert.equal((await pushSpot([row(wallet,1),row('us/layout',1)]))[0],409)
 assert.equal((await api('pullAll',{spot:true}))[1].rows.find(r=>r.slot===wallet).rev,1)
 assert.deepEqual(await read(),[['cn/watch',1],['us/layout',2]])
 assert.equal((await api('pull'))[1].rev,1)
}
test('two-market batch rolls back stale writes and reads legacy slots',async t=>{
 const api=await fixture(t)
 await api.enroll()
 await batchCheck(api)
})
test('Postgres integration preserves compare-and-set and account deletion',{skip:!process.env.WD_TEST_PG},async t=>{
 const databaseUrl=process.env.WD_TEST_PG
 assert.equal(new URL(databaseUrl).hostname,'127.0.0.1')
 const instances=await Promise.all(Array.from({length:4},()=>fixture(t,undefined,databaseUrl)))
 assert.deepEqual(await Promise.all(instances.map(s=>s.health())),[200,200,200,200])
 const [api]=instances
 await api.enroll()
 await batchCheck(api)
 for(const rev of [1,2]){
   const writes=await Promise.all(Array.from({length:4},()=>api('push',{rev,data:body})))
   assert.deepEqual(writes.map(r=>r[0]).sort(),[200,409,409,409])
 }
 assert.equal((await api('pull'))[1].rev,3)
 assert.equal((await api('delete'))[0],200)
 assert.equal((await api('password'))[0],401)
})
