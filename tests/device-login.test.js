'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {createSyncServer}=require('../sync-server')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
async function check(t,databaseUrl){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wd-stay-'))
 const accountSecret=crypto.randomUUID(),email=crypto.randomUUID()+'@example.org',password='A9'+crypto.randomUUID()
 const native='http://127.0.0.1:18765'
 let clock=Date.now(),server,origin,code
 async function start(){
   server=createSyncServer({file:path.join(dir,'devices.sqlite'),databaseUrl,accountSecret,origins:[native,'https://desk.example'],now:()=>clock,mailer:async m=>{code=m.code}})
   server.listen(0,'127.0.0.1');await once(server,'listening')
   origin='http://127.0.0.1:'+server.address().port
 }
 async function stop(){server.closeAllConnections();await new Promise(r=>server.close(r))}
 await start()
 t.after(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true})})
 async function send(action,data={},status=200,token,webCookie){
   const web=webCookie!==undefined
   const headers={origin:web?'https://desk.example':native,'content-type':'application/json','x-watchdesk-action':'sync-v1'}
   if(web){headers.host='desk.example';headers.cookie=webCookie}
   if(token)headers.authorization='Bearer '+token
   const result=await new Promise((resolve,reject)=>{
     const req=require('node:http').request(origin+'/api/watchdesk-sync',{method:'POST',headers},res=>{
       let body='';res.on('data',part=>body+=part);res.on('end',()=>resolve([res.statusCode,JSON.parse(body),res.headers['set-cookie']?.[0]]))
     })
     req.on('error',reject);req.end(JSON.stringify({action,...data}))
   })
   assert.equal(result[0],status,action)
   return {body:result[1],cookie:result[2]}
 }
 await send('sendCode',{email,purpose:'register'})
 const normal=await send('register',{email,password,code})
 assert.ok(!normal.body.device&&!normal.cookie)
 const {body:{device,key}}=await send('password',{email,password,remember:true})
 assert.ok(device&&!device.includes(email))
 const web=await send('password',{email,password,remember:true},200,null,'')
 assert.match(web.cookie,/^__Host-wd-device=.+; Path=\/; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict$/)
 assert.equal(web.body.device,undefined)
 const cookie=web.cookie.split(';')[0]
 await stop();await start()
 clock+=15*86400000
 const renewed=await send('resume',{device})
 assert.ok(renewed.body.key===key&&renewed.body.email===email)
 await send('delete',{},403,renewed.body.token)
 await send('resume',{device:cookie.split('=')[1]},401)
 await send('resume',{},200,null,cookie)
 await send('forget',{},200,null,cookie)
 await send('resume',{},401,null,cookie)
 clock+=15*86400000
 await send('resume',{device},401)
 const login=await send('password',{email,password,remember:true})
 await send('sendCode',{email,purpose:'reset'})
 await send('reset',{email,code,password:'B3'+crypto.randomUUID()})
 await send('resume',{device:login.body.device},401)
 await send('pull',{slot:'us/watch'},401,login.body.token)
}
test('30-day opt-in survives restart, respects origin, absolute expiry, logout and reset',t=>check(t))
test('PostgreSQL device grants', {skip:!process.env.WD_TEST_PG},t=>{
 assert.equal(new URL(process.env.WD_TEST_PG).hostname,'127.0.0.1')
 return check(t,process.env.WD_TEST_PG)
})
