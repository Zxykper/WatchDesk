'use strict'
const {randomBytes}=require('node:crypto')
const path='/api/watchdesk-sync/google'
const uid=()=>randomBytes(24).toString('hex')

// The Google client runs only in a separate page opened by the user.
function googleIdentity({clientId,keys,now=Date.now}={}){
 const enabled=/^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId||'')
 const challenges=new Map(),tickets=new Map()
 function prune(map){
   for(const [key,item] of map)if(item.until<=now())map.delete(key)
 }
 function page(req,res){
   const english=req.url.endsWith('en'),inline=req.url.includes('?inline')
   const nonce=uid(),scriptNonce=uid()
   res.setHeader('Cache-Control','no-store')
   res.setHeader('Referrer-Policy','strict-origin')
   res.setHeader('X-Frame-Options',inline?'SAMEORIGIN':'DENY')
   res.setHeader('Content-Type','text/html; charset=utf-8')
   res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors "+(inline?"'self'":"'none'")+"; base-uri 'none'; script-src 'nonce-"+scriptNonce+"' https://accounts.google.com/gsi/client; style-src 'unsafe-inline' https://accounts.google.com/gsi/style; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/; img-src data: https://accounts.google.com")
   prune(challenges)
   if(!enabled||challenges.size>=1000){
     res.statusCode=503
     return res.end(english?'Google sign-in unavailable. Use email instead.':'Google 登录暂不可用，请返回使用邮箱登录。')
   }
   challenges.set(nonce,{until:now()+300000})
   res.end(`<!doctype html><html lang="${english?'en':'zh-CN'}"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>WatchDesk · Google</title>
<style>
html{color-scheme:light dark;background:#f1f5f9;color:#172336;font:16px/1.55 system-ui}
body{max-width:360px;margin:clamp(12px,9vh,80px) auto;padding:16px}
main{background:white;border:1px solid #8192a44d;padding:clamp(14px,5vw,26px);border-radius:16px;box-shadow:0 12px 36px #0a213512}
h2{margin:0;color:#08766a;font-size:22px}p{font-size:15px;overflow-wrap:anywhere}
#sign{display:grid;justify-content:center;margin:22px 0 0}#sign[hidden],#info:empty{display:none}
input{width:100%;font:600 clamp(16px,5vw,21px) monospace;text-align:center;padding:12px 4px;box-sizing:border-box;border:1px solid #689a95;border-radius:8px;user-select:all}
@media(prefers-color-scheme:dark){html{background:#0b1220;color:#e7eef9}main{background:#152131}h2{color:#64dfca}}
${inline?'html,body,main{background:transparent;margin:0;padding:0;max-width:none;border:0;box-shadow:none;overflow:hidden}h2,main>p,input{display:none}#sign{display:block;margin:0;transform-origin:0 0}':''}
</style><main>
<h2>WatchDesk</h2><p>${english?'Verify your Google account. New Gmail and Workspace users can create a WatchDesk account.':'验证 Google 身份。首次使用的 Gmail 或 Workspace 用户可创建观澜账号。'}</p>
<div id="sign"></div><p id="info" role="status"></p><input hidden readonly aria-label="${english?'Connection code':'连接码'}" id="ticket"></main>
<script nonce="${scriptNonce}">
const en=${english},info=document.getElementById('info'),field=document.getElementById('ticket')
const inline=${inline}&&parent!==window
function notify(type,ticket){parent.postMessage({type,ticket},location.origin)}
function fail(){if(inline)notify('google-failed');info.textContent=en?'Verification failed. Close and try again or use email.':'验证失败，请关闭重试或使用邮箱登录。'}
async function receive({credential}){
 try{
   const res=await fetch('/api/watchdesk-sync',{method:'POST',credentials:'omit',redirect:'error',
     headers:{'Content-Type':'application/json','X-WatchDesk-Action':'sync-v1'},
     body:JSON.stringify({action:'googleVerify',credential,nonce:'${nonce}'})})
   if(!res.ok)throw Error()
   const {ticket}=await res.json()
   if(inline)return notify('watchdesk-google',ticket)
   document.getElementById('sign').hidden=true
   info.textContent=en?'Return to WatchDesk. If asked, enter this code within 2 minutes. Never share it.':'请返回观澜。如需连接码，请在 2 分钟内输入下方内容。切勿分享。'
   field.value=ticket;field.hidden=false;field.onclick=()=>field.select()
   if(window.opener)window.opener.postMessage({type:'watchdesk-google',ticket},location.origin)
   setTimeout(()=>{field.value='';field.hidden=true;fail()},120000)
 }catch{fail()}
}
function start(){
 google.accounts.id.initialize({client_id:'${clientId}',nonce:'${nonce}',callback:receive,auto_select:false})
 const sign=document.getElementById('sign'),width=Math.max(200,Math.min(inline?400:300,inline?innerWidth:sign.clientWidth-4))
 if(inline){
   // Stretch the 40px official button over the whole themed button behind this frame.
   const fit=()=>{sign.style.width=width+'px';sign.style.height='40px';sign.style.transform='scale('+innerWidth/width+','+innerHeight/40+')'}
   fit();addEventListener('resize',fit)
 }
 google.accounts.id.renderButton(sign,{theme:'outline',size:'large',width,text:'continue_with',locale:en?'en':'zh_CN'})
 if(inline)notify('google-ready')
}
const script=document.createElement('script')
script.src='https://accounts.google.com/gsi/client';script.onload=start;script.onerror=fail;document.head.append(script)
</script></html>`)
 }
 async function verify({credential,nonce},send){
   const item=challenges.get(nonce)
   if(!enabled||!item||item.until<=now()||typeof credential!=='string'||credential.length>6500)return send(403)
   challenges.delete(nonce)
   try{
     const {createRemoteJWKSet,jwtVerify}=await import('jose')
     keys??=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'),{timeoutDuration:7000})
     const {payload:p}=await jwtVerify(credential,keys,{algorithms:['RS256'],issuer:['accounts.google.com','https://accounts.google.com'],
       audience:clientId,maxTokenAge:300,requiredClaims:['sub','exp','iat','nonce'],currentDate:new Date(now())})
     if(p.nonce!==nonce||p.email_verified!==true||typeof p.email!=='string'||typeof p.sub!=='string'||!p.sub||p.sub.length>255||
       (p.azp&&p.azp!==clientId)||p.aud!==clientId||item.until<=now())return send(403)
     const email=p.email.toLowerCase()
     if(email.length>254||!/^([a-z0-9_+.-]{1,64})@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email))return send(403)
     const ticket=randomBytes(12).toString('base64url')
     prune(tickets)
     if(tickets.size>=1000)return send(429)
     tickets.set(ticket,{email,sub:p.sub,hosted:email.endsWith('@gmail.com')||!!p.hd,until:now()+120000})
     return send(200,{ticket})
   }catch{return send(403)}
 }
 function take(ticket){
   const identity=tickets.get(ticket)
   tickets.delete(ticket)
   if(identity?.until>now())return identity
 }
 return {page,verify,take,enabled}
}
module.exports={googleIdentity,path}
