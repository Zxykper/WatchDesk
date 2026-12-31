// Optional, automatic, per-market cloud sync. Account credentials never enter browser storage.
function mountCloudSync({fields,marketId,snapshot,capture,restoring,applyLive}){
 const el=id=>document.getElementById('cloud'+id)
 const panel=el('Panel'),mode=el('Mode'),email=el('Email'),password=el('Password'),code=el('Code'),url=el('Url')
 const enc=new TextEncoder()
 const status=message=>{el('Status').textContent=message}
 const groups={
   watch:['watchdesk.v2','wd5.lists'],
   layout:['wd5.layout','wd5.paperView','wd5.geometry','wd5.workspaces.v1','watchdesk.widgets.v1','watchdesk.modules','watchdesk.shortcuts.v1','wd7.appearance'],
   paper1:['watchdesk.paper.v1'],paper2:['watchdesk.paper.v1.2'],paper3:['watchdesk.paper.v1.3']
 }
 const schema=new Map(fields.map(f=>[f.key,f]))
 let session=null,request=null,first=false,authStep='entry',lastLoginMode='otp'
 const preference='watchdesk.entryMode.v1'
 const native=window.watchDeskNativeNotifications&&window.chrome?.webview
 const defaultOrigin=location.protocol==='https:'?location.origin:'https://watchdesk-zkt4.onrender.com'
 const canStay=!!native||location.protocol==='https:'
 const stayKey='watchdesk.stay.v1'
 function savedChoice(){
   try{return window.localStorage.getItem(stayKey)==='yes'}catch{return false}
 }
 function markStay(on){
   try{if(on)window.localStorage.setItem(stayKey,'yes');else window.localStorage.removeItem(stayKey)}catch{}
 }
 function deviceCommand(command){
   if(!native)return Promise.resolve('')
   return new Promise((resolve,reject)=>{
     const prefix='watchdesk-device:'+crypto.randomUUID()+':'
     function done(value){
       clearTimeout(timer);native.removeEventListener('message',receive)
       if(value==='error')reject(Error());else resolve(value)
     }
     function receive({data}){if(typeof data==='string'&&data.startsWith(prefix))done(data.slice(prefix.length))}
     const timer=setTimeout(()=>done('error'),3000)
     native.addEventListener('message',receive)
     native.postMessage(prefix+command)
   })
 }
 let forgetting=null
 function forgetDevice(){
   if(!forgetting)forgetting=removeGrant().finally(()=>{forgetting=null})
   return forgetting
 }
 async function removeGrant(){
   markStay(false)
   el('Stay').checked=false
   try{
     const device=native?await deviceCommand('read'):''
     if(native)await deviceCommand('clear')
     const r=await fetch(defaultOrigin+'/api/watchdesk-sync',{method:'POST',credentials:'same-origin',redirect:'error',keepalive:true,
       headers:{'Content-Type':'application/json','X-WatchDesk-Action':'sync-v1'},body:JSON.stringify({action:'forget',device})})
     if(!r.ok)throw Error()
   }catch{status('已在本机退出，未能确认服务器撤销，请联网后重新登录并退出')}
   finally{await deviceCommand('clear').catch(()=>{})}
 }
 async function resume(){
   if(!window.deskPrivacy?.accepted||!canStay||!savedChoice()||choice()!=='account'||session||request)return
   const op=request=new AbortController()
   busy(true)
   try{
     const device=await deviceCommand('read')
     const reply=await api({origin:defaultOrigin},{action:'resume',device},op.signal)
     await finishLogin(defaultOrigin,reply.email,reply,op.signal)
   }catch(e){
     if(!op.signal.aborted)status(e.publicMessage||'暂时无法恢复登录，本机资料仍可使用')
   }finally{if(request===op){request=null;busy(false)}}
 }
 function choice(){
   try{return window.localStorage.getItem(preference)}catch{return null}
 }
 function remember(mode){
   try{window.localStorage.setItem(preference,mode)}catch{}
   first=false
 }
 function syncFooter(){
   el('Backup').hidden=!session
   el('GuestHint').hidden=!!session||el('Auth').hidden||authStep!=='entry'
 }
 function renderAccount(){
   const button=el('Open')
   const state=!session?(choice()==='account'?'out':'guest'):session.refresh?'conflict':'sync'
   const title={guest:'游客模式 · 账号中心',out:'未登录 · 账号中心',sync:'已登录 · 自动云同步',conflict:'已登录 · 同步冲突'}[state]
   button.dataset.account=state
   button.title=i18n.t(session?.refresh?'刷新后继续同步':title);button.setAttribute('aria-label',button.title)
   el('Refresh').hidden=!session?.refresh
   el('State').textContent=i18n.t(session?.refresh?'刷新后继续同步':session?.message||'正在自动同步')
   el('Link').textContent=session?.linked?'解除 Google 绑定':'绑定 Google 账号'
   el('Session').hidden=!session
   if(el('Lifetime'))el('Lifetime').textContent=i18n.t(session&&savedChoice()?'已开启保持登录（最长 30 天）':'仅当前页面有效')
   el('Trial').hidden=session?.origin!=='https://watchdesk-zkt4.onrender.com'
   syncFooter()
 }
 function showAuth(on){
   el('Auth').hidden=!!session||!on
   if(on&&!session){
     authStep='entry'
     mode.value='otp'
     switchMode()
     if(!crypto.subtle){status('账号同步需要安全连接');el('EmailContinue').disabled=el('Login').disabled=el('Send').disabled=true}
   }else{
     cancelGoogle()
     renderAccount()
   }
 }
 function unconfirmed(){warn('上传结果未知，将自动核对云端版本')}
 function conflict(){warn('云端版本已变化，将重新核对')}
 function reset(){
   status('')
   renderAccount()
 }
 function clear(){
   if(session)fetch(session.origin+'/api/watchdesk-sync',{method:'POST',credentials:'omit',redirect:'error',keepalive:true,
     headers:{'Content-Type':'application/json','X-WatchDesk-Action':'sync-v1',Authorization:'Bearer '+session.token},body:'{"action":"logout"}'}).catch(()=>{})
   stopSync();session=null
   el('Identity').textContent=''
   dismiss()
   showAuth(true)
 }
 function dismiss(){
   request?.abort();request=null
   reset()
   email.value=code.value=password.value=''
   el('Stay').checked=false
   authStep='entry'
   mode.value='otp';switchMode()
   busy(false);clearTimeout(timer)
 }
 function busy(on){
   for(const input of panel.querySelectorAll('.cloudBody :is(button,input,select)'))input.disabled=on
   if(googleFrame)googleFrame.style.pointerEvents=on?'none':''
   tick()
 }
 function action(id,fn){
   el(id).onclick=async()=>{
     if(request)return
     const op=request=new AbortController()
     busy(true)
     try{await fn(op.signal)}
     catch(e){if(!op.signal.aborted)status(e.publicMessage||'同步失败，请检查网络、服务地址或容量限制')}
     finally{if(request===op){request=null;busy(false)}}
   }
 }
 function warn(message){const err=new Error();err.publicMessage=message;throw err}
 async function api(auth,body,signal){
   let res
   const signing=['password','otp','register','googleLogin'].includes(body.action)
   if(signing&&canStay&&auth.origin===defaultOrigin){
     if(forgetting)await forgetting
     body.remember=el('Stay').checked
     if(native&&savedChoice())body.device=await deviceCommand('read')
   }
   try{res=await fetch(auth.origin+'/api/watchdesk-sync',{method:'POST',redirect:'error',credentials:signing||body.action==='resume'?'same-origin':'omit',
     referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(90000)]),
     headers:{'Content-Type':'application/json','X-WatchDesk-Action':'sync-v1',...(auth.token?{Authorization:'Bearer '+auth.token}:{})},body:JSON.stringify(body)})}
   catch(e){
     if(body.action==='pushAll')unconfirmed(auth)
     if(body.action==='register')warn('请尝试登录或找回密码')
     throw e
   }
   if(body.action==='pushAll'&&res.status>=500)unconfirmed(auth)
   if(!res.ok&&body.action.startsWith('google')&&res.status!==401&&res.status!==429){
     const reason=(await res.json()).error
     if(reason==='email_first')warn('请先用邮箱登录或注册，再从账号中心绑定 Google')
     if(reason==='fresh_email')warn('请用邮箱重新登录，并在 5 分钟内操作')
     if(reason==='different_email')warn('Google 邮箱与当前账号不一致')
     if(res.status===409)warn('此 Google 身份已关联账号，请核对登录方式')
     if(res.status===503)warn('Google 登录暂不可用，请使用邮箱')
     warn('Google 验证失败或已过期，请重试')
   }
   if(res.status===503){
     const {error}=await res.json()
     if(error==='mail_quota')warn('今日邮件额度已用完，请稍后重试或使用密码登录')
     warn(error==='mail_off'?'邮件服务暂不可用，请稍后重试':'同步服务暂不可用，本机数据已保留')
   }
   if(res.status===400&&!session)warn((await res.json()).error==='password_policy'?'密码须为 8 至 128 位，包含英文字母和数字':'请填写有效邮箱')
   if(res.status===404)warn('该邮箱尚未注册')
   if(res.status===413)warn('各市场数据超过同步容量，请使用本地备份迁移')
   if(res.status===429)warn('同步请求过多，请稍后重试')
   if(res.status===403&&body.action==='delete')warn('请退出后重新验证身份再注销账号')
   if(res.status===401){
     if(body.action==='resume'){markStay(false);if(native)void deviceCommand('clear').catch(()=>{});warn('保持登录已失效，请重新登录')}
     cancelGoogle()
     if(session){stopSync();session=null;el('Identity').textContent='';reset();showAuth(true)}
     warn('登录已失效，或邮箱、密码、验证码有误')
   }
   if(res.status===409){if(session)conflict();warn('请尝试登录或找回密码')}
   if(body.action==='pushAll'&&res.ok){
     if(Number(res.headers.get('content-length'))>9*1024*1024)unconfirmed(auth)
     const ack=await res.json().catch(()=>null)
     if(ack?.count!==body.rows.length)unconfirmed(auth)
     signal.throwIfAborted()
     return ack
   }
   if(!res.ok||Number(res.headers.get('content-length'))>9*1024*1024)throw Error()
   const reply=await res.json()
   signal.throwIfAborted()
   return reply
 }
 function authTarget(){
   if(!crypto.subtle)warn('账号同步需要安全连接')
   if(!URL.canParse(url.value))warn('请输入可信的 HTTPS 服务地址')
   const u=new URL(url.value)
   if((u.protocol!=='https:'&&!(u.protocol==='http:'&&u.hostname==='127.0.0.1'))||u.href!==u.origin+'/')warn('请输入可信的 HTTPS 服务地址')
   const address=email.value.trim()
   if(!address||!email.validity.valid||!address.includes('.'))warn('请填写有效邮箱')
   return {origin:u.origin,address}
 }
 async function login(sending,signal){
   const {origin,address}=authTarget()
   const purpose=mode.value
   const body={email:address,action:sending?'sendCode':purpose}
   if(sending){
     body.purpose=purpose
     body.lang=document.documentElement.lang.startsWith('en')?'en':'zh'
   }else{
     if(purpose!=='password'){
       if(!/^\d{6}$/.test(code.value))warn('请输入六位验证码')
       body.code=code.value
     }
     if(purpose!=='otp'){
       if(purpose==='password'){
         if(!password.value)warn('请输入密码')
       }else if(!passwordRules(password.value).valid)warn('密码须为 8 至 128 位，包含英文字母和数字')
       body.password=password.value
     }
   }
   status('正在连接同步服务')
   const reply=await api({origin},body,signal)
   if(sending){
     code.value=''
     el('Delivery').hidden=false
     cooldown=Date.now()+60000
     status('验证码已发送，5 分钟内有效')
     return
   }
   code.value=password.value=''
   if(purpose==='reset'){
     mode.value='password';switchMode()
     status('密码已重置，请重新登录')
     return
   }
   await finishLogin(origin,address,reply,signal)
 }
 async function finishLogin(origin,address,reply,signal){
   cancelGoogle()
   code.value=password.value=''
   if(!/^[a-f0-9]{64}$/.test(reply.key)||!/^[a-f0-9]{64}$/.test(reply.token))throw Error()
   const cipher=await crypto.subtle.importKey('raw',Uint8Array.from(reply.key.match(/../g),n=>parseInt(n,16)),'AES-GCM',false,['encrypt','decrypt'])
   signal.throwIfAborted()
   let saveFailed=false
   if(native&&reply.device){
     try{await deviceCommand('save:'+reply.device)}catch{saveFailed=true}
   }else if(native&&!reply.remembered&&savedChoice())await deviceCommand('clear').catch(()=>{})
   signal.throwIfAborted()
   markStay(!!reply.remembered&&!saveFailed)
   el('Stay').checked=false
   const owner=await digest('WatchDesk/sync-base/'+origin+'/'+reply.key)
   signal.throwIfAborted()
   session={owner,origin,token:reply.token,cipher,linked:!!reply.googleLinked};remember('account')
   email.value=''
   clearTimeout(timer)
   showAuth(false)
   panel.querySelector('.cloudBody').scrollTop=0
   el('Identity').textContent=address
   if(el('MarketTag'))el('MarketTag').textContent=i18n.t(marketId.startsWith('crypto:')?'虚拟货币':marketId==='cn'?'A 股':'美股')
   reset()
   schedule()
   if(saveFailed)return status('已登录，本次无法保存设备授权')

 }
 // Keep v1 ciphertext and per-market revisions readable by existing clients.
 const equityGroups=Object.keys(groups),spotGroups=['watch','layout']
 for(const unit of ['USD'])for(const i of [1,2,3]){
   const name='paper'+i+'-'+unit
   spotGroups.push(name)
   groups[name]=[groups['paper'+i][0]+'.'+unit]
 }
 const markets=['cn','us','crypto:binance','crypto:coinbase','crypto:kraken']
 const prefixFor=market=>market==='us'?'':market+':'
 const slots=new Map(markets.flatMap(market=>(market.startsWith('crypto:')?spotGroups:equityGroups).map(group=>[
   market+'/'+group,{market,group,prefix:prefixFor(market)}
 ])))
 function check(slot,items){
   const {market,group}=slots.get(slot)
   try{
     if(!items||!Object.hasOwn(items,groups[group][0]))throw Error()
     for(const [k,v] of Object.entries(items)){
       if(!groups[group].includes(k)||typeof v!=='string')throw Error()
       const parsed=JSON.parse(v)
       if(group.startsWith('paper'))globalThis.validatePaperTransfer(parsed,market==='cn',market,k)
       else if(!schema.get(k).validate(parsed))throw Error()
     }
   }catch{warn('校验失败或数据无效，未恢复')}
 }
 function local(){
   const result={}
   for(const [slot,{market,group,prefix}] of slots){
     const fallback=market===marketId?capture(group):{}
     const items={}
     for(const k of groups[group]){
       const v=window.localStorage.getItem(prefix+k)??fallback[k]
       if(v!=null){
         items[k]=v
         if(k==='wd7.appearance'){
           const pref=appearanceEngine.shared(JSON.parse(v))
           items[k]=JSON.stringify({...pref,theme:appearanceEngine.current(pref)})
         }
       }
     }
     if(Object.hasOwn(items,groups[group][0]))result[slot]=items
   }
   return result
 }
 function alg(slot,iv,rev){return {name:'AES-GCM',iv,additionalData:enc.encode('WatchDesk/v1/'+slot+'/'+rev)}}
 async function encrypt(slot,items,rev){
   const iv=crypto.getRandomValues(new Uint8Array(12))
   const encrypted=new Uint8Array(await crypto.subtle.encrypt(alg(slot,iv,rev),session.cipher,enc.encode(JSON.stringify(items))))
   let raw=String.fromCharCode(...iv)
   for(let i=0;i<encrypted.length;i+=8192)raw+=String.fromCharCode(...encrypted.subarray(i,i+8192))
   return btoa(raw)
 }
 async function decrypt(reply){
   try{
     const bytes=Uint8Array.from(atob(reply.data),c=>c.charCodeAt(0))
     const plain=await crypto.subtle.decrypt(alg(reply.slot,bytes.slice(0,12),reply.rev),session.cipher,bytes.slice(12))
     return JSON.parse(new TextDecoder().decode(plain))
   }catch{warn('校验失败或数据无效，未恢复')}
 }
 async function readAll(signal,known){
   const cache=session.cache
   const reply=await api(session,{action:'pullAll',spot:true,known,delta:!!known},signal)
   if(known&&reply.unchanged===true)return null
   let rows=reply.rows
   if(known&&reply.slots!==undefined){
     const keys=reply.slots
     if(!Array.isArray(keys)||keys.length>slots.size||new Set(keys).size!==keys.length||
        !Array.isArray(rows)||rows.length>keys.length||new Set(rows.map(r=>r.slot)).size!==rows.length||
        rows.some(r=>!keys.includes(r.slot)))throw Error()
     const changed=new Map(rows.map(r=>[r.slot,r]))
     rows=keys.map(k=>changed.get(k)||cache.get(k))
     if(rows.some(r=>!r))throw Error()
   }
   if(!Array.isArray(rows)||rows.length>slots.size||new Set(rows.map(r=>r.slot)).size!==rows.length||
     rows.some(r=>!slots.has(r.slot)||!Number.isSafeInteger(r.rev)||r.rev<1||typeof r.data!=='string'))throw Error()
   return rows.sort((a,b)=>a.slot.localeCompare(b.slot))
 }
 // A device stores only an account discriminator, revision and content digest.
 const syncKey='watchdesk.syncBase.v1'
 async function digest(text){
   return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(text)))))
 }
 function stopSync(){
   clearTimeout(session?.timer)
   session?.controller?.abort()
 }
 function schedule(delay=0){
   const auth=session
   if(!auth||auth.controller||auth.refresh)return
   clearTimeout(auth.timer)
   auth.timer=setTimeout(()=>runSync(auth),delay)
 }
 function wake(){
   if(session){session.next=0;schedule()}
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake()})
 window.addEventListener('online',wake)
 async function runSync(auth){
   if(auth!==session||auth.controller||auth.refresh)return
   if(document.hidden)return
   if(request||replay||document.body.classList.contains('wdDragging')){schedule(4000);return}
   const op=auth.controller=new AbortController()
   const run=async()=>{
     op.signal.throwIfAborted()
     const before=local(),raw=JSON.stringify(before)
     if(raw===auth.last&&Date.now()<auth.next)return
     const baseRaw=window.localStorage.getItem(syncKey),base=JSON.parse(baseRaw||'{}')
     const known=auth.base===baseRaw?auth.known:undefined
     const received=await readAll(op.signal,known)
     const latest=received||(raw===auth.last?null:[...auth.cache.values()].sort((a,b)=>a.slot.localeCompare(b.slot)))
     const interval=savingPower()?60000:20000
     if(!latest){
       auth.next=Date.now()+interval
       auth.message='已自动同步'
       renderAccount()
       return
     }
     const remote={},incoming=[],outgoing=[],next={}
     for(const row of latest){
       const items=await decrypt(row)
       check(row.slot,items)
       remote[row.slot]={...row,items}
     }
     for(const [slot,{group}] of slots){
       const here=before[slot],there=remote[slot],rev=there?.rev||0
       if(!here&&!there)continue
       if(here)check(slot,here)
       const prev=base[slot],foreign=prev&&prev.owner!==auth.owner
       const hash=async items=>digest(JSON.stringify(groups[group].map(k=>items?.[k])))
       const localHash=await hash(here)
       let direction
       if(!here)direction='take'
       else if(there&&localHash===await hash(there.items))direction='same'
       // Never send another account's local-only slots to this account.
       else if(!there&&(foreign||prev?.rev>0))continue
       else if(!there)direction='keep'
       else if(foreign||!prev||prev.rev!==rev)direction='take'
       else direction=prev.hash===localHash?'same':'keep'
       if(direction==='take'&&there)incoming.push(there)
       if(direction==='keep'){
         const merged={...there?.items,...here}
         // A phone's constrained view must not replace desktop docking geometry.
         if(group==='layout'&&there&&matchMedia('(max-width:720px)').matches){
           for(const key of ['wd5.layout','wd5.geometry','wd5.paperView','watchdesk.widgets.v1']){
             if(there.items[key]!=null)merged[key]=there.items[key]
             else delete merged[key]
           }
           if(await hash(merged)===await hash(there.items)){
             next[slot]={owner:auth.owner,rev,hash:localHash}
             continue
           }
         }
         const data=await encrypt(slot,merged,rev+1)
         outgoing.push({slot,rev,data})
       }
       next[slot]={owner:auth.owner,rev:rev+Number(direction==='keep'),hash:direction==='take'&&there?await hash({...here,...there.items}):localHash}
     }
     function guard(){
       op.signal.throwIfAborted()
       if(session!==auth||window.localStorage.getItem(syncKey)!==baseRaw||JSON.stringify(local())!==raw)throw Error()
     }
     guard()
     const editing=()=>replay||document.body.classList.contains('wdDragging')||
       !!document.querySelector('#watchCenter[open],#miniMatrix[open],#editor[open],#editGroup[open]')||
       !!document.activeElement?.closest('textarea,[contenteditable=true],input:not([type=button]):not([type=checkbox])')
     if(incoming.length&&editing())return
     if(incoming.length){
       for(const market of new Set(incoming.map(r=>slots.get(r.slot).market))){
         const backup={}
         for(const {slot,items} of incoming){
           if(slots.get(slot).market!==market)continue
           for(const key of Object.keys(items)){
             const value=before[slot]?.[key]
             if(value!=null&&value!==items[key])backup[key]=value
           }
         }
         if(Object.keys(backup).length)await snapshot(false,market,backup)
       }
       const verify=await readAll(op.signal)
       if(verify.length!==latest.length||verify.some((r,i)=>r.slot!==latest[i].slot||r.rev!==latest[i].rev||r.data!==latest[i].data))conflict()
     }
     guard()
     if(outgoing.length)await api(auth,{action:'pushAll',spot:true,rows:outgoing},op.signal)
     guard()
     if(incoming.length&&editing())return
     const changes=applyRemote(incoming,remote,baseRaw,JSON.stringify({...base,...next}))
     const prefix=prefixFor(marketId)
     const active=new Set(changes.filter(c=>prefix?c.name.startsWith(prefix):!c.name.includes(':')).map(c=>c.name.slice(prefix.length)))
     if(changes.some(c=>c.name===appearanceEngine.themeKey))active.add('wd7.appearance')
     if(active.size){
       try{applyLive(active)}
       catch{auth.refresh=true;restoring()}
     }
     auth.known=Object.fromEntries(latest.map(r=>[r.slot,r.rev]))
     auth.cache=new Map(latest.map(r=>[r.slot,r]))
     for(const r of outgoing){
       auth.known[r.slot]=r.rev+1
       auth.cache.set(r.slot,{...r,rev:r.rev+1})
     }
     auth.base=window.localStorage.getItem(syncKey)
     auth.last=JSON.stringify(local())
     auth.next=Date.now()+interval
     auth.message='已自动同步'
     renderAccount()
   }
   try{
     if(navigator.locks)await navigator.locks.request(syncKey,{signal:op.signal},run)
     else await run()
   }catch(e){
     if(session===auth&&!op.signal.aborted){
       auth.message=e.publicMessage||'同步暂未完成，将自动重试'
       auth.next=0
       auth.failed=true
       renderAccount()
     }
   }finally{
     auth.controller=null
     if(session===auth){schedule(auth.failed?30000:savingPower()?8000:3000);auth.failed=false}
   }
 }
 el('Refresh').onclick=()=>location.reload()
 function applyRemote(rows,remote,oldBase,newBase){
   const changes=[]
   for(const {slot} of rows){
     const {prefix}=slots.get(slot)
     for(const [key,value] of Object.entries(remote[slot].items)){
       const name=prefix+key,old=window.localStorage.getItem(name)
       if(old!==value)changes.push({name,value,old})
     }
   }
   // A legacy pair can have different themes. Prefer the open market in that case.
   const themeSlot=rows.find(r=>r.slot===marketId+'/layout'&&remote[r.slot].items['wd7.appearance'])||
     rows.find(r=>remote[r.slot].items['wd7.appearance'])
   if(themeSlot){
     const name=appearanceEngine.themeKey,old=window.localStorage.getItem(name)
     const value=JSON.stringify(appearanceEngine.normalize(JSON.parse(remote[themeSlot.slot].items['wd7.appearance'])))
     if(old!==value)changes.push({name,value,old})
   }
   if(oldBase!==newBase)changes.push({name:syncKey,old:oldBase,value:newBase})
   const written=[]
   try{
     for(const item of changes){window.localStorage.setItem(item.name,item.value);written.push(item)}
   }catch{
     let failed=false
     for(const {name,old} of written.reverse()){
       try{old==null?window.localStorage.removeItem(name):window.localStorage.setItem(name,old)}
       catch{failed=true}
     }
     if(failed)warn('警告：回滚失败，请核对本机数据')
     warn('存储空间不足，已取消恢复')
   }

   return changes.filter(c=>c.name!==syncKey)
 }
 action('Delete',async signal=>{
   if(!confirm(i18n.t('永久删除所有市场的云端数据和账号？本机数据保留。')))return
   if(!(await api(session,{action:'delete'},signal)).ok)throw Error()
   if(savedChoice())void forgetDevice()
   remember('guest');clear();status('已注销，保留本机数据')
 })
 let googlePopup=null,googleTarget=null,googleFrame=null,googleTimer
 const providers=[{
   id:'cloudGoogle',
   label:'使用 Google 继续',
   icon:'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>',
   start:openGoogle,
   slotClass:'cloudGoogleSlot'
 }]
 function renderProviders(){
   const box=el('Providers')
   if(!box)return
   box.replaceChildren(...providers.map(p=>{
     const slot=document.createElement('div')
     slot.className='cloudProviderSlot'+(p.slotClass?' '+p.slotClass:'')
     const button=document.createElement('button')
     button.type='button'
     button.id=p.id
     button.className='cloudProviderBtn'
     button.innerHTML=p.icon+'<span></span>'
     button.lastElementChild.textContent=i18n.t(p.label)
     button.onclick=p.start
     slot.append(button)
     return slot
   }))
 }
 function removeButton(){
   clearTimeout(googleTimer)
   googleFrame?.remove()
   googleFrame=null
   const g=el('Google')
   if(!g)return
   g.disabled=!!request
   g.removeAttribute('tabindex');g.removeAttribute('aria-hidden')
   g.hidden=authStep!=='entry'
 }
 function inlineGoogle(){
   const g=el('Google')
   if(native||location.protocol!=='https:'||session||googleFrame||!panel.open||el('Auth').hidden||authStep!=='entry'||!g)return
   const frame=googleFrame=document.createElement('iframe')
   frame.title=i18n.t('使用 Google 继续')
   frame.className='cloudGoogleEmbed'
   frame.allow='identity-credentials-get'
   frame.src='/api/watchdesk-sync/google?inline'+(document.documentElement.lang.startsWith('en')?'&en':'')
   frame.style.visibility='hidden'
   g.after(frame)
   googleTimer=setTimeout(removeButton,12000)
 }
 window.addEventListener('message',event=>{
   if(!googleFrame||event.source!==googleFrame.contentWindow||event.origin!==location.origin||!panel.open||session||authStep!=='entry')return
   const {type,ticket}=event.data||{}
   if(type==='google-ready'){
     clearTimeout(googleTimer)
     // Clicks reach the official button. Until then the themed one opens the separate page.
     el('Google').tabIndex=-1;el('Google').setAttribute('aria-hidden','true')
     googleFrame.removeAttribute('style')
     if(request)googleFrame.style.pointerEvents='none'
     googleTimer=setTimeout(()=>{removeButton();inlineGoogle()},280000)
   }else if(type==='google-failed'){
     removeButton();status('Google 验证失败，请重试或使用邮箱')
   }else if(type==='watchdesk-google'&&!request&&/^[a-zA-Z0-9_-]{16}$/.test(ticket)){
     googleTarget={origin:location.origin,session:null}
     el('Ticket').value=ticket
     el('Redeem').click()
   }
 })
 function cancelGoogle(){
   removeButton()
   el('Browser').hidden=true;el('Browser').removeAttribute('href')
   el('LinkPrompt').hidden=true
   googlePopup?.close()
   googlePopup=null;googleTarget=null
   el('Pair').hidden=true;el('Ticket').value=''
 }
 function openGoogle(){
   if(request)return
   if(session?.linked){
     if(confirm(i18n.t('解除 Google 绑定并退出所有设备？本机和云端资料会保留。')))el('Unlink').click()
     return
   }
   if(session&&el('LinkPrompt').hidden){
     el('LinkPrompt').hidden=false
     el('LinkConfirm').focus()
     return
   }
   if(!crypto.subtle||!URL.canParse(url.value))return status('账号同步需要安全连接')
   const origin=session?.origin||new URL(url.value).origin
   if(origin!==location.origin&&origin!=='https://watchdesk-zkt4.onrender.com')return status('请输入可信的 HTTPS 服务地址')
   cancelGoogle()
   googleTarget={origin,session}
   const destination=origin+'/api/watchdesk-sync/google'+(document.documentElement.lang.startsWith('en')?'?en':'')
   if(window.watchDeskNativeNotifications&&window.chrome?.webview){
     window.chrome.webview.postMessage('watchdesk-google:'+destination)
   }else{
     googlePopup=window.open(destination,'_blank','popup,width=480,height=600')
     if(!googlePopup){el('Browser').href=destination;el('Browser').hidden=false}
   }
   el('Pair').hidden=false
   el('Pair').scrollIntoView({block:'nearest'})
   status(el('Browser').hidden?'请在浏览器中完成 Google 验证':'弹窗被拦截，请点链接验证并返回填写连接码')
 }
 window.addEventListener('message',event=>{
   if(!googlePopup||event.source!==googlePopup||event.origin!==googleTarget?.origin||event.data?.type!=='watchdesk-google')return
   if(!/^[a-zA-Z0-9_-]{16}$/.test(event.data.ticket)||request||!panel.open)return
   el('Ticket').value=event.data.ticket
   el('Redeem').click()
 })
 el('LinkCancel').onclick=()=>{cancelGoogle();el('Link').focus()}
 renderProviders()
 el('Link').onclick=el('LinkConfirm').onclick=openGoogle
 action('Redeem',async signal=>{
   const ticket=el('Ticket').value.trim(),target=googleTarget
   if(!target||session!==target.session||!/^[a-zA-Z0-9_-]{16}$/.test(ticket))warn('请输入浏览器显示的 16 位连接码')
   cancelGoogle()
   let reply
   try{reply=await api(session||target,{action:session?'googleLink':'googleLogin',ticket},signal)}
   catch(e){if(!signal.aborted)inlineGoogle();throw e}
   if(session){
     session.linked=true
     renderAccount()
     status('Google 账号已绑定')
   }else await finishLogin(target.origin,reply.email,reply,signal)
 })
 action('Unlink',async signal=>{
   await api(session,{action:'googleUnlink'},signal)
   if(savedChoice())void forgetDevice()
   clear();status('已解除绑定，请用邮箱重新登录')
 })
 let timer,cooldown=0
 function tick(){
   clearTimeout(timer)
   const seconds=Math.ceil((cooldown-Date.now())/1000)
   el('Send').disabled=!!request||seconds>0
   el('Send').textContent=seconds>0?i18n.t('重新发送')+' · '+seconds+' s':i18n.t('发送验证码')
   if(seconds>0&&panel.open&&!session)timer=setTimeout(tick,1000)
 }
 function setPasswordVisible(show){
   password.type=show?'text':'password'
   const toggle=el('PassToggle')
   if(!toggle)return
   toggle.setAttribute('aria-pressed',String(show))
   const open=toggle.querySelector('.eyeOpen'),closed=toggle.querySelector('.eyeClosed')
   if(open)open.hidden=show
   if(closed)closed.hidden=!show
 }
 function passwordRules(v){
   const length=Array.from(v).length
   const hasLen=length>=8&&v.length<=128,hasAlpha=/[A-Za-z]/.test(v),hasDigit=/[0-9]/.test(v)
   return {length,hasLen,hasAlpha,hasDigit,valid:hasLen&&hasAlpha&&hasDigit}
 }
 function updateStrength(){
   const box=el('Strength')
   if(!box)return
   const v=password.value
   const {length,hasLen,hasAlpha,hasDigit,valid}=passwordRules(v)
   let level=0,label='待输入'
   if(v.length){
     if(!hasLen){level=1;label='偏短'}
     else if(!valid){level=1;label='未达标'}
     else if(length>=15){level=3;label='强'}
     else{level=2;label='中等'}
   }
   box.dataset.level=String(level)
   if(el('StrengthLabel'))el('StrengthLabel').textContent=i18n.t(label)
   if(el('RuleLen'))el('RuleLen').dataset.ok=String(hasLen)
   if(el('RuleAlpha'))el('RuleAlpha').dataset.ok=String(hasAlpha)
   if(el('RuleSym'))el('RuleSym').dataset.ok=String(hasDigit)
 }
 function switchMode(){
   cancelGoogle()
   code.value=password.value=''
   setPasswordVisible(false)
   updateStrength()
   status('')
   el('Delivery').hidden=true
   const isEntry=authStep==='entry',m=mode.value
   const isReset=!isEntry&&m==='reset',isRegister=!isEntry&&m==='register',isLogin=!isEntry&&(m==='otp'||m==='password')
   if(isLogin)lastLoginMode=m
   const hasProviders=providers.length>0
   el('Providers').hidden=!isEntry||!hasProviders
   el('Divider').hidden=!isEntry||!hasProviders
   el('EmailField').hidden=!isEntry
   el('EmailContinue').hidden=!isEntry
   el('EmailChip').hidden=isEntry
   if(!isEntry)el('EmailDisplay').textContent=email.value.trim()
   el('EmailChange').hidden=isReset
   el('DetailFields').hidden=isEntry
   el('Login').hidden=isEntry
   el('AuthNote').hidden=false
   const tabs=el('ModeTabs')
   if(tabs){
     tabs.hidden=!isLogin
     for(const b of tabs.querySelectorAll('[data-auth-tab]'))b.setAttribute('aria-selected',String(b.dataset.authTab===m))
   }
   if(el('ResetBack'))el('ResetBack').hidden=!isReset
   if(el('ResetDesc'))el('ResetDesc').hidden=!isReset
   el('StayRow').hidden=isReset||!canStay
   if(el('AuthTitle'))el('AuthTitle').textContent=i18n.t(isEntry?'登录或注册':isReset?'重置密码':isRegister?'创建新账号':'欢迎回来')
   if(el('PassLabel'))el('PassLabel').textContent=i18n.t(isReset?'设置新密码（8 至 128 个字符）':isRegister?'设置密码（8 至 128 个字符）':'密码')
   if(el('Strength'))el('Strength').hidden=!(isRegister||isReset)
   el('PassRow').hidden=m==='otp'
   password.placeholder=i18n.t(isLogin?'请输入密码':'请输入 8 至 128 位密码')
   password.autocomplete=m==='password'?'current-password':'new-password'
   el('Verify').hidden=m==='password'
   el('Forgot').hidden=m!=='password'
   el('Login').textContent=i18n.t(isReset?'确认重置密码':isRegister?'完成注册':'立即登录')
   renderAccount()
   if(isEntry)inlineGoogle()
   tick()
 }
 mode.onchange=switchMode
 for(const b of panel.querySelectorAll('[data-auth-tab]'))b.onclick=()=>{if(mode.value!==b.dataset.authTab){mode.value=b.dataset.authTab;switchMode()}}
 el('EmailChange').onclick=()=>{request?.abort();request=null;busy(false);authStep='entry';mode.value='otp';switchMode();email.focus()}
 if(el('ResetBack'))el('ResetBack').onclick=()=>{request?.abort();request=null;busy(false);mode.value=lastLoginMode;switchMode()}
 if(el('PassToggle'))el('PassToggle').onclick=()=>setPasswordVisible(password.type==='password')
 password.addEventListener('input',updateStrength)
 email.addEventListener('keydown',event=>{
   if(event.key==='Enter'&&authStep==='entry'&&!event.isComposing){
     event.preventDefault()
     el('EmailContinue').click()
   }
 })
 url.oninput=email.oninput=()=>{el('Delivery').hidden=true;status('');code.value=password.value='';updateStrength()}
 el('Forgot').onclick=()=>{mode.value='reset';switchMode()}
 el('Logout').onclick=()=>{const saved=savedChoice();remember('guest');clear();status('已退出账号');if(saved)void forgetDevice()}
 action('EmailContinue',async signal=>{
   const {origin,address}=authTarget()
   status('正在连接同步服务')
   const reply=await api({origin},{action:'lookup',email:address},signal)
   if(signal.aborted||!panel.open||session||authStep!=='entry'||el('Auth').hidden)return
   if(typeof reply?.exists!=='boolean')throw Error()
   authStep='detail'
   mode.value=reply.exists?'otp':'register'
   switchMode()
   panel.querySelector('.cloudBody').scrollTop=0
 })
 action('Login',s=>login(false,s))
 action('Send',s=>login(true,s))
 el('Close').onclick=()=>panel.close()
 el('Continue').onclick=()=>{if(savedChoice())void forgetDevice();remember('guest');panel.close()}
 el('Backup').onclick=()=>{
   panel.close()
   document.getElementById('prefBackup').click()
 }
 panel.addEventListener('close',()=>{
   if(first)remember('guest')
   dismiss()
 })
 window.addEventListener('pagehide',clear)
 window.addEventListener('pageshow',event=>{if(event.persisted)void resume()})
 window.addEventListener('online',()=>{if(!panel.open)void resume()})
 window.addEventListener('storage',event=>{
   if(event.key===syncKey&&session&&event.newValue){
     try{
       const old=JSON.parse(event.oldValue||'{}'),updated=JSON.parse(event.newValue)
       for(const [slot,record] of Object.entries(updated)){
         if(JSON.stringify(record)===JSON.stringify(old[slot]))continue
         if(record.owner!==session.owner){clear();return}
       }
     }catch{return}
     wake()
   }
   if(event.key===preference&&event.newValue==='guest'&&session)clear()
   if(event.key===preference&&!session)renderAccount()
 })
 el('Open').onclick=()=>{
   if(!url.value)url.value=defaultOrigin
   showAuth(!session)
   panel.showModal();tick();inlineGoogle()
   panel.querySelector('.cloudBody').scrollTop=0
 }
 document.addEventListener('DOMContentLoaded',()=>{
   if(!window.deskPrivacy?.accepted)return
   renderAccount()
   url.value=defaultOrigin
   if(choice()==='account'){void resume();return}
   if(choice()==='guest')return
   first=true
   el('Open').click()
 },{once:true})
}
