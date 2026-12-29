const assert=require('node:assert/strict')
const {test}=require('node:test')
const {once}=require('node:events')
const {createSyncServer}=require('../sync-server')
const clientId='123-local.apps.googleusercontent.com'
const origin='https://example.test'
async function fixture(t,databaseUrl){
 const {generateKeyPair,SignJWT}=await import('jose')
 const {publicKey,privateKey}=await generateKeyPair('RS256')
 let time=Date.now(),otp
 const server=createSyncServer({origins:[origin],file:':memory:',databaseUrl,now:()=>time,accountSecret:crypto.randomUUID(),
   googleOptions:{clientId,keys:publicKey},mailer:async m=>{otp=m.code}})
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}))
 const url='http://127.0.0.1:'+server.address().port+'/api/watchdesk-sync'
 const call=async(action,body={},token,status=200)=>{
   const r=await fetch(url,{method:'POST',headers:{origin,'Content-Type':'application/json','X-WatchDesk-Action':'sync-v1',
     ...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action,...body})})
   assert.equal(r.status,status,action)
   return r.json()
 }
 const email=crypto.randomUUID()+'@gmail.com',sub=crypto.randomUUID()
 const challenge=async(patch={})=>{
   const page=await fetch(url+'/google')
   assert.equal(page.status,200)
   assert.equal(page.headers.get('referrer-policy'),'strict-origin')
   assert.match(page.headers.get('content-security-policy'),/img-src data: https:\/\/accounts\.google\.com/)
   const nonce=(await page.text()).match(/nonce:'([a-f0-9]{48})'/)[1]
   const iat=Math.floor(time/1000)
   const credential=await new SignJWT({sub,email,email_verified:true,nonce,iat,exp:iat+600,iss:'https://accounts.google.com',aud:clientId,...patch})
     .setProtectedHeader({alg:'RS256'}).sign(privateKey)
   return {credential,nonce}
 }
 const ticket=async patch=>call('googleVerify',await challenge(patch))
 async function enroll(){
   await call('sendCode',{email,purpose:'register'})
   return call('register',{email,password:'a1'+crypto.randomUUID(),code:otp})
 }
 return {call,challenge,email,ticket,enroll,advance:ms=>time+=ms}
}
test('Google validates audience, expiry, issuer, email, nonce and signature and rejects replay',async t=>{
 const {call,challenge,email,ticket,advance}=await fixture(t)
 for(const patch of [{aud:'other'},{iss:'wrong'},{exp:1},{nonce:'wrong'},{email_verified:false},{sub:''}]){
   await call('googleVerify',await challenge(patch),null,403)
 }
 const bad=await challenge()
 await call('googleVerify',{...bad,credential:bad.credential+'X'},null,403)
 const good=await challenge()
 const result=await call('googleVerify',good)
 await call('googleVerify',good,null,403)
 advance(120001)
 await call('googleLogin',result,null,403)
 await call('googleLogin',await ticket({email:'other@example.test'}),null,409)
 const first=await ticket()
 const session=await call('googleLogin',first)
 await call('googleLogin',first,null,403)
 const looked=await call('lookup',{email})
 assert.deepEqual(looked,{exists:true})
 assert.deepEqual(Object.keys(looked),['exists'])
 assert.ok(session.googleLinked)
 await call('googleUnlink',{},session.token,403)
 await call('delete',{},session.token)
 assert.ok((await call('googleLogin',await ticket())).key!==session.key)
})
async function linking(t,pg){
 const {call,ticket,enroll,advance}=await fixture(t,pg)
 const user=await enroll()
 await call('googleLogin',await ticket(),null,409)
 await call('googleLink',await ticket({email:'other@gmail.com'}),user.token,403)
 await call('googleLink',await ticket(),user.token)
 await call('googleLogin',await ticket({sub:'different'}),null,409)
 const login=await call('googleLogin',await ticket())
 assert.ok(login.key===user.key&&login.token!==user.token)
 await call('googleUnlink',{},user.token)
 await call('pull',{slot:'cn/watch'},login.token,401)
 await call('googleLogin',await ticket(),null,409)
}
test('stale email sessions cannot link',async t=>{
 const f=await fixture(t),user=await f.enroll()
 f.advance(300001)
 await f.call('googleLink',await f.ticket(),user.token,403)
})
test('Google linking requires fresh same-email authentication and keeps sync keys',t=>linking(t))
test('PostgreSQL Google binding and revocation',{skip:!process.env.WD_TEST_PG},async t=>{
 assert.equal(new URL(process.env.WD_TEST_PG).hostname,'127.0.0.1')
 await linking(t,process.env.WD_TEST_PG)
})
