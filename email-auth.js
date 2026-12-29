'use strict'
const {randomBytes,randomInt,createHmac,timingSafeEqual,scrypt}=require('node:crypto')
const derive=require('node:util').promisify(scrypt)
const random=()=>randomBytes(32).toString('hex')

function resend({RESEND_API_KEY:key,WATCHDESK_MAIL_FROM:from},post=fetch){
 if(!key||!from)return null
 return async({email,code,purpose,english})=>{
   const {subject,body:text,htmlBody:html}=require('./scripts/watchdesk-mail.gs').verificationMail(code,purpose,english)
   const response=await post('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
     headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({from,to:[email],subject,text,html})})
   await response.body?.cancel()
   if(!response.ok)throw Error('Mail unavailable')
 }
}

// Select one transport. A timeout may mean delivery already happened, so never retry through another provider.
function mailTransport(env,post=fetch){
 const url=env.WATCHDESK_GAS_URL,secret=env.WATCHDESK_GAS_SECRET
 if(!url)return resend(env,post)
 if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)||!secret||secret.length<32)return null
 return async({email,code,purpose,english})=>{
   const payload=JSON.stringify({timestamp:Date.now(),nonce:randomBytes(16).toString('hex'),email,code,purpose,english})
   const signature=createHmac('sha256',secret).update(payload).digest('hex')
   const options={redirect:'manual',signal:AbortSignal.timeout(20000)}
   let response=await post(url,{...options,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload,signature})})
   if([302,303].includes(response.status)){
     await response.body?.cancel()
     const target=new URL(response.headers.get('location'))
     if(target.origin!=='https://script.googleusercontent.com'||target.username||target.password)throw Error('Unexpected mail redirect')
     response=await post(target.href,{...options,method:'GET'})
   }
   if(!response.ok||!response.headers.get('content-type')?.startsWith('application/json'))throw Error('Mail unavailable')
   const {status}=await response.json()
   if(status==='quota')throw Error('mail_quota')
   if(status!=='sent')throw Error('Mail unavailable')
 }
}

function accounts(db,{accountSecret,mailer,now=Date.now}){
 if(!accountSecret||accountSecret.length<32)throw Error('Missing WATCHDESK_ACCOUNT_SECRET')
 const mac=value=>createHmac('sha256',accountSecret).update(value).digest('hex')
 const sessions=new Map(),codes=new Map(),limits=new Map()
 let working=0
 function limited(id,max,period){
   const time=now()
   let entry=limits.get(id)
   if(!entry||entry.until<=time){
     if(limits.size>=5000){
       for(const [key,item] of limits)if(item.until<=time)limits.delete(key)
       if(limits.size>=5000)return true
     }
     limits.set(id,entry={count:0,until:time+period})
   }
   return ++entry.count>max
 }
 function revoke(id){
   codes.delete(id)
   for(const [token,item] of sessions)if(item.id===id)sessions.delete(token)
 }
 async function authenticate(body,send){
   const {action,code,password}=body
   const email=typeof body.email==='string'?body.email.trim().toLowerCase():''
   if(email.length>254||!/^([a-z0-9_+.-]{1,64})@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email))return send(400)
   const id=mac('email:'+email)
   if(limited('requests',180,60000)||limited('auth:'+id,20,60000))return send(429)
   if(action==='sendCode'){
     if(!mailer)return send(503,{error:'mail_off'})
     const purpose=body.purpose
     if(!['register','reset','otp'].includes(purpose))return send(400)
     if(limited('send:'+id,1,60000)||limited('hour:'+id,5,3600000)||limited('mail',30,3600000))return send(429)
     for(const [k,item] of codes)if(item.until<=now())codes.delete(k)
     const account=await db.account.get(id)
     const value=String(randomInt(1000000)).padStart(6,'0')
     const item={purpose,hash:mac(id+purpose+value),until:now()+300000,tries:5,version:account?.password}
     codes.set(id,item)
     try{await mailer({email,code:value,purpose,english:body.lang==='en'})}
     catch(err){
       if(codes.get(id)===item)codes.delete(id)
       return send(503,{error:err.message==='mail_quota'?'mail_quota':'mail_off'})
     }
     return send(200,{ok:true})
   }
   if(!['register','otp','password','reset'].includes(action))return send(401)
   // Previously enrolled passwords may contain only letters or only digits.
   if(action==='password'&&(typeof password!=='string'||password.length<8||password.length>128))return send(401)
   if((action==='register'||action==='reset')&&(
     typeof password!=='string'||password.length>128||Array.from(password).length<8||
     !/[A-Za-z]/.test(password)||!/[0-9]/.test(password)
   ))return send(400,{error:'password_policy'})
   if(action!=='otp'&&working>=2)return send(429)
   if(action==='password'&&limited('pw:'+id,8,900000))return send(429)
   let account=await db.account.get(id)
   if(action!=='password'){
     const item=codes.get(id)
     if(!item||item.until<=now()||item.purpose!==action||item.version!==account?.password)return send(401)
     if(--item.tries<=0)codes.delete(id)
     if(typeof code!=='string'||!/^\d{6}$/.test(code)||!timingSafeEqual(Buffer.from(item.hash),Buffer.from(mac(id+action+code))))return send(401)
     codes.delete(id)
     if(action==='register'&&account)return send(409)
     if(action!=='register'&&!account)return send(404)
   }
   if(action!=='otp'){
     if(working>=2)return send(429)
     const salt=action==='password'&&account?account.password.split(':')[0]:random()
     working++
     let hash
     try{hash=salt+':'+(await derive(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024})).toString('hex')}
     finally{working--}
     if(action==='password'){
       if(!account||account.password.startsWith('disabled:')||!timingSafeEqual(Buffer.from(hash),Buffer.from(account.password)))return send(401)
     }else if(action==='reset'){
       if(!(await db.reset.run(hash,id,account.password)).changes)return send(401)
       revoke(id);limits.delete('pw:'+id)
       return send(200,{ok:true})
     }else{
       const owner=randomBytes(32)
       await db.add.run(owner)
       if(!(await db.enroll.run(id,owner,hash)).changes){await db.drop.run(owner);return send(409)}
       account={owner,password:hash}
     }
   }
   return issue(id,account,send,action)
 }
 async function issue(id,account,send,method,email){
   for(const [key,item] of sessions)if(item.until<=now())sessions.delete(key)
   if(sessions.size>=2000)return send(429)
   const token=random(),owner=Buffer.from(account.owner)
   const linked=await db.google.get(id)
   const started=now()
   sessions.set(mac(token),{id,owner,method,version:account.password,started,until:started+12*3600000})
   return send(200,{token,key:mac('data:'+owner.toString('hex')),googleLinked:!!linked,email})
 }
 async function googleAction(body,token,send,google){
   const {action,ticket}=body
   if(!google.enabled&&action!=='googleUnlink')return send(503,{error:'google_off'})
   if(limited('google',180,60000))return send(429)
   if(action==='googleVerify')return await google.verify(body,send)
   const login=action==='googleLogin'
   let current
   if(!login){
     if(!token||!await authorize(token,action))return send(401)
     current=sessions.get(mac(token))
     if(!current||current.method==='google'||now()-current.started>300000)return send(403,{error:'fresh_email'})
     if(action==='googleUnlink'){
       if(!(await db.unlink.run(current.id,current.version)).changes)return send(409)
       revoke(current.id)
       return send(200,{ok:true})
     }
   }
   const identity=google.take(ticket)
   if(!identity)return send(403,{error:'invalid_ticket'})
   const {email,sub,hosted}=identity
   const id=mac('email:'+email),subject=mac('google:'+sub)
   if(!login&&id!==current.id)return send(403,{error:'different_email'})
   const linked=await db.google.get(id)
   let account=await db.account.get(id)
   if(linked){
     if(!login||linked.subject!==subject||!account)return send(409)
     return issue(id,account,send,'google',email)
   }
   if(await db.subject.get(subject))return send(409)
   if(login){
     // No automatic linking by email. Non-Google-hosted addresses require independent email verification.
     if(account||!hosted)return send(409,{error:'email_first'})
     const owner=randomBytes(32),password='disabled:'+random()
     await db.add.run(owner)
     if(!(await db.enroll.run(id,owner,password)).changes){await db.drop.run(owner);return send(409)}
     account={owner,password}
   }else if(!account||account.password!==current.version)return send(401)
   if(!(await db.link.run(subject,id,account.password)).changes)return send(409)
   if(!login)return send(200,{ok:true})
   return issue(id,account,send,'google',email)
 }
 async function authorize(token,action){
   const key=mac(token),item=sessions.get(key)
   if(!item||item.until<=now()){sessions.delete(key);return}
   if(action==='logout')sessions.delete(key)
   const current=await db.account.get(item.id)
   if(current?.password!==item.version)return
   if(action==='delete')revoke(item.id)
   return item.owner
 }
 return {authenticate,authorize,googleAction}
}
module.exports={accounts,resend,mailTransport}
