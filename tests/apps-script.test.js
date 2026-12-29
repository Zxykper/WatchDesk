const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const vm=require('node:vm')
const {createHmac,randomUUID}=require('node:crypto')
const {mailTransport}=require('../email-auth')
const env={WATCHDESK_GAS_URL:'https://script.google.com/macros/s/test/exec',WATCHDESK_GAS_SECRET:randomUUID()}
const msg={email:'sample@example.test',purpose:'register',code:'012345',english:false}
function fixture(){
 const sent=[],props=new Map()
 const gas={
   PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)})},
   Utilities:{getUuid:randomUUID,Charset:{UTF_8:'utf8'},computeHmacSha256Signature:(p,s)=>Array.from(new Int8Array(createHmac('sha256',s).update(p).digest()))},
   ContentService:{MimeType:{JSON:'application/json'},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})},
   LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
   MailApp:{getRemainingDailyQuota:()=>100,sendEmail:m=>sent.push(m)}
 }
 vm.runInNewContext(readFileSync(require.resolve('../scripts/watchdesk-mail.gs'),'utf8'),gas)
 gas.setup()
 props.set('WATCHDESK_GAS_SECRET',env.WATCHDESK_GAS_SECRET)
 gas.setup()
 const submit=contents=>gas.doPost({postData:{contents}})
 let last
 const send=mailTransport(env,async(url,options)=>{
   if(options.method==='POST'){
     assert.equal(url,env.WATCHDESK_GAS_URL)
     last=options.body
     return Response.redirect('https://script.googleusercontent.com/macros/echo',302)
   }
   assert.equal(options.method,'GET')
   assert.equal(options.body,undefined)
   return Response.json(submit(last))
 })
 return {submit,send,sent,gas,last:()=>last}
}
test('signed Apps Script mail, both languages, reusable setup, replay and tampering',async()=>{
 const {send,submit,last,sent}=fixture()
 for(const purpose of ['otp','reset','register'])for(const english of [true,false]){
   await send({...msg,purpose,english})
   const m=sent.at(-1)
   assert.equal(m.to,msg.email)
   assert.ok(!m.subject.includes(msg.code))
   assert.equal(m.body.split(msg.code).length,2)
   assert.equal(m.htmlBody.split(msg.code).length,2)
   assert.doesNotMatch(m.htmlBody,/<a\s|<img|<script/i)
   assert.match(m.body,english?/latest code/:/最新验证码/)
   assert.ok(m.htmlBody.includes(msg.code)&&m.body.includes(msg.code))
   assert.ok(m.body.includes(english?'minutes':'分钟'))
   assert.equal(submit(last()).status,'invalid')
   assert.equal(submit(last().replace(msg.email,'other@example.test')).status,'invalid')
 }
 assert.equal(sent.length,6)
})
test('expired signatures, multiple recipients and quota exhaustion fail closed',async()=>{
 const {submit,send,sent,gas}=fixture()
 for(const patch of [{timestamp:Date.now()-120000},{email:'a@example.test,b@example.test'}]){
   const payload=JSON.stringify({...msg,nonce:'0'.repeat(32),timestamp:Date.now(),...patch})
   const signature=createHmac('sha256',env.WATCHDESK_GAS_SECRET).update(payload).digest('hex')
   assert.equal(submit(JSON.stringify({payload,signature})).status,'invalid')
 }
 gas.MailApp.getRemainingDailyQuota=()=>0
 await assert.rejects(send(msg),/mail_quota/)
 gas.MailApp.getRemainingDailyQuota=()=>100
 for(let i=0;i<90;i++)await send(msg)
 await assert.rejects(send(msg),/mail_quota/)
 assert.equal(sent.length,90)
})
test('no unsafe endpoint, forwarded payload, fallback or false success',async()=>{
 assert.equal(mailTransport({...env,WATCHDESK_GAS_URL:'https://example.test'}),null)
 assert.equal(mailTransport({...env,WATCHDESK_GAS_SECRET:''}),null)
 for(const reply of [Response.redirect('https://example.test'),new Response('login'),Response.json({status:'failed'})]){
   let calls=0
   await assert.rejects(mailTransport({...env,RESEND_API_KEY:'test',WATCHDESK_MAIL_FROM:msg.email},async()=>{calls++;return reply})(msg))
   assert.equal(calls,1)
 }
})
