// Optional, manual, per-market cloud sync. Account credentials never enter browser storage.
function mountCloudSync({fields,marketId,snapshot,capture,restoring}){
 const el=id=>document.getElementById('cloud'+id)
 const panel=el('Panel'),key=el('Key'),opt=el('Opt'),scope=el('Scope'),url=el('Url')
 const enc=new TextEncoder(),hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
 const status=message=>{el('Status').textContent=message}
 const groups={
   watch:['watchdesk.v2','wd5.lists'],
   layout:['wd5.layout','wd5.paperView','wd5.geometry','wd5.workspaces.v1','watchdesk.widgets.v1','watchdesk.modules','watchdesk.shortcuts.v1','wd7.appearance'],
   paper1:['watchdesk.paper.v1'],paper2:['watchdesk.paper.v1.2'],paper3:['watchdesk.paper.v1.3']
 }
 const schema=new Map(fields.map(f=>[f.key,f]))
 schema.set('wd5.layout',{name:'工作台布局',validate:v=>v&&[1,2,3,4].includes(v.size)&&Array.isArray(v.companions)&&Array.isArray(v.periods)&&Array.isArray(v.indicators)})
 schema.set('wd5.paperView',{name:'模拟盘',validate:v=>typeof v?.enabled==='boolean'})
 let session=null,preview=null,request=null,first=false
 const preference='watchdesk.entryMode.v1'
 const conflicts=new Set()
 function choice(){
   try{return window.localStorage.getItem(preference)}catch{return null}
 }
 function remember(mode){
   try{window.localStorage.setItem(preference,mode)}catch{}
   first=false
 }
 function renderAccount(){
   const button=el('Open')
   const state=!session?(choice()==='account'?'out':'guest'):conflicts.size?'conflict':opt.checked?'sync':'online'
   const title={guest:'游客模式 · 账号中心',out:'未登录 · 账号中心',online:'已登录 · 账号中心',sync:'已登录 · 手动同步已开启',conflict:'已登录 · 同步冲突'}[state]
   button.dataset.account=state
   button.title=i18n.t(title);button.setAttribute('aria-label',button.title)
   el('State').textContent=conflicts.size?'数据冲突，请先预览':opt.checked?'手动同步已开启':'已登录，暂不同步'
   el('Later').hidden=opt.checked
   el('Session').hidden=!session
   el('Continue').hidden=!!session
   el('Backup').hidden=first
   el('Continue').textContent=first?'以游客身份进入':'继续使用游客模式'
   el('Greeting').textContent=first?'欢迎使用观澜':'游客模式'
   el('Trial').hidden=session?.origin!=='https://watchdesk-zkt4.onrender.com'
 }
 function showAuth(on){
   el('Auth').hidden=!!session||!on
   el('Guest').hidden=!!session||on
   renderAccount()
   if(on&&!crypto.subtle){status('账号同步需要安全连接');el('Login').disabled=el('New').disabled=true}
 }
 function conflict(){
   conflicts.add(slot());reset();warn('云端版本已变化，请先预览并核对')
 }
 const slot=()=>marketId+'/'+scope.value
 function reset(){
   preview=null
   el('Preview').hidden=true;el('Items').replaceChildren()
   el('Controls').hidden=!opt.checked
   el('Risk').hidden=!scope.value.startsWith('paper')
   status('')
   renderAccount()
 }
 function clear(){
   session=null;conflicts.clear()
   opt.checked=false;scope.value='watch'
   el('Identity').textContent=''
   dismiss()
   showAuth(false)
 }
 function dismiss(){
   request?.abort();request=null
   reset()
   key.value=el('Invite').value=''
   key.type='password';key.readOnly=el('Saved').checked=el('Show').checked=false
   el('Enroll').hidden=true;el('Login').hidden=false
   busy(false)
 }
 function busy(on){
   for(const input of panel.querySelectorAll('.cloudBody :is(button,input,select)'))input.disabled=on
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
   try{res=await fetch(auth.origin+'/api/watchdesk-sync',{method:'POST',redirect:'error',credentials:'omit',
     referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(90000)]),
     headers:{'Content-Type':'application/json','X-WatchDesk-Action':'sync-v1',Authorization:'Bearer '+auth.token},body:JSON.stringify(body)})}
   catch(e){
     if(body.action==='push')warn('上传结果未知，请先预览云端版本再决定是否重试')
     if(body.action==='register')warn('注册结果未知，请保留当前密钥并尝试登录')
     throw e
   }
   if(res.status===503)warn('同步服务暂不可用，本机数据已保留')
   if(res.status===429)warn('同步请求过多，请稍后重试')
   if(res.status===401){if(session){session=null;opt.checked=false;conflicts.clear();el('Identity').textContent='';reset();showAuth(true)}warn('无法验证账号或邀请码')}
   if(res.status===409){if(session)conflict();warn('注册结果未知，请保留当前密钥并尝试登录')}
   if(!res.ok||Number(res.headers.get('content-length'))>9*1024*1024)throw Error()
   const reply=await res.json()
   signal.throwIfAborted()
   return reply
 }
 async function login(register,signal){
   if(!crypto.subtle)warn('账号同步需要安全连接')
   if(!URL.canParse(url.value))warn('请输入可信的 HTTPS 服务地址')
   const u=new URL(url.value)
   if((u.protocol!=='https:'&&!(u.protocol==='http:'&&u.hostname==='127.0.0.1'))||u.href!==u.origin+'/')warn('请输入可信的 HTTPS 服务地址')
   if(!/^wd1-[0-9a-f]{64}$/.test(key.value))warn('密钥格式不正确')
   if(register&&(!el('Saved').checked||!el('Invite').value))warn('请先保存账号密钥并填写邀请码')
   status('正在连接同步服务')
   const root=await crypto.subtle.importKey('raw',enc.encode(key.value),'HKDF',false,['deriveBits','deriveKey'])
   const params=purpose=>({name:'HKDF',hash:'SHA-256',salt:enc.encode(u.origin),info:enc.encode('WatchDesk/v1/'+purpose)})
   const token=hex(await crypto.subtle.deriveBits(params('login'),root,256))
   const cipher=await crypto.subtle.deriveKey(params('data'),root,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
   const id=hex(await crypto.subtle.digest('SHA-256',enc.encode(token))).slice(0,12)
   const auth={origin:u.origin,token,cipher}
   const reply=await api(auth,register?{action:'register',code:el('Invite').value}:{action:'login'},signal)
   if(reply.ok!==true)throw Error()
   session=auth;remember('account')
   opt.checked=false
   key.value=el('Invite').value=''
   showAuth(false)
   panel.querySelector('.cloudBody').scrollTop=0
   el('Identity').textContent=u.host+' · '+id+' · '+marketId.toUpperCase()
   status('已登录，尚未开启同步')
 }
 function check(items){
   try{
     if(!items||!Object.keys(items).length||!Object.hasOwn(items,groups[scope.value][0]))throw Error()
     for(const [k,v] of Object.entries(items)){
       if(!groups[scope.value].includes(k)||typeof v!=='string'||!schema.get(k).validate(JSON.parse(v)))throw Error()
     }
   }catch{warn('校验失败或数据无效，未恢复')}
 }
 function local(){
   const fallback=capture(scope.value)
   return Object.fromEntries(groups[scope.value].map(k=>[k,localStorage.getItem(k)??fallback[k]]).filter(([,v])=>v!=null))
 }
 function alg(iv,rev){return {name:'AES-GCM',iv,additionalData:enc.encode('WatchDesk/v1/'+slot()+'/'+rev)}}
 async function encrypt(items,rev){
   const iv=crypto.getRandomValues(new Uint8Array(12))
   const encrypted=new Uint8Array(await crypto.subtle.encrypt(alg(iv,rev),session.cipher,enc.encode(JSON.stringify(items))))
   let raw=String.fromCharCode(...iv)
   for(let i=0;i<encrypted.length;i+=8192)raw+=String.fromCharCode(...encrypted.subarray(i,i+8192))
   return btoa(raw)
 }
 async function decrypt(reply){
   try{
     const bytes=Uint8Array.from(atob(reply.data),c=>c.charCodeAt(0))
     const plain=await crypto.subtle.decrypt(alg(bytes.slice(0,12),reply.rev),session.cipher,bytes.slice(12))
     return JSON.parse(new TextDecoder().decode(plain))
   }catch{warn('校验失败或数据无效，未恢复')}
 }
 function ensure(){
   if(!session||!opt.checked||!Object.hasOwn(groups,scope.value))throw Error()
 }
 function current(before){
   if(JSON.stringify(before)!==JSON.stringify(local())){reset();warn('本机数据已变化，请重新预览')}
 }
 action('Pull',async signal=>{
   ensure();reset()
   const before=local()
   const result=await api(session,{action:'pull',slot:slot()},signal)
   if(result.rev===0)return status('云端尚无此项目')
   if(!Number.isSafeInteger(result.rev)||result.rev<1)throw Error()
   const items=await decrypt(result)
   signal.throwIfAborted();check(items);current(before)
   conflicts.delete(slot());renderAccount()
   preview={...result,items,before}
   let different=false
   for(const [k,v] of Object.entries(items)){
     const row=document.createElement('div')
     const label=before[k]===v?'相同':before[k]==null?'新增项目':'将覆盖'
     if(before[k]!==v)different=true
     row.textContent=i18n.t(schema.get(k).name)+' · '+i18n.t(label)+' · '+(new Blob([v]).size/1024).toFixed(1)+' KB'
     el('Items').append(row)
     if(k==='watchdesk.v2'||scope.value.startsWith('paper')){
       const detail=document.createElement('div')
       const describe=raw=>{
         if(!raw)return '—'
         const value=JSON.parse(raw)
         if(Array.isArray(value))return String(value.length)
         return [i18n.t('初始资金')+' '+value.seed,i18n.t('成交笔数')+' '+value.fills.length,
           i18n.t('待成交')+' '+value.orders.filter(o=>o.status==='pending').length].join(' · ')
       }
       detail.textContent=i18n.t('本机 → 云端')+' · '+describe(before[k])+' → '+describe(v)
       el('Items').append(detail)
     }
   }
   el('Restore').hidden=!different;el('Preview').hidden=false
   status(i18n.t('云端版本')+' '+result.rev+' · '+new Date(result.stamp).toLocaleString())
 })
 action('Push',async signal=>{
   ensure()
   const items=local()
   if(!Object.keys(items).length)warn('本机暂无此项目')
   check(items)
   if(preview)current(preview.before)
   if(!confirm(i18n.t('确认上传所选项目并替换对应云端版本？')))return
   const rev=preview?.rev||0,data=await encrypt(items,rev+1)
   signal.throwIfAborted();current(items)
   const reply=await api(session,{action:'push',slot:slot(),rev,data},signal)
   if(reply.rev!==rev+1)throw Error()
   conflicts.delete(slot());reset();status(i18n.t('上传完成')+' · '+reply.rev)
 })
 action('Restore',async signal=>{
   ensure()
   if(!preview||!confirm(i18n.t('确认覆盖本机预览项目并刷新？请先另行备份模拟账户。')))return
   const {items,before,rev,data}=preview
   current(before)
   if(!scope.value.startsWith('paper'))await snapshot(false)
   signal.throwIfAborted()
   const latest=await api(session,{action:'pull',slot:slot()},signal)
   if(latest.rev!==rev||latest.data!==data)conflict()
   current(before)
   const original=Object.fromEntries(Object.keys(items).map(k=>[k,localStorage.getItem(k)]))
   const written=[]
   try{
     for(const [k,v] of Object.entries(items)){
       if(original[k]===v)continue
       localStorage.setItem(k,v);written.push(k)
     }
   }catch{
     try{for(const k of written.reverse())original[k]==null?localStorage.removeItem(k):localStorage.setItem(k,original[k])}
     catch{warn('警告：回滚失败，请核对本机数据')}
     warn('存储空间不足，已取消恢复')
   }
   if(scope.value==='layout')restoring()
   clear();location.reload()
 })
 action('Delete',async signal=>{
   if(!confirm(i18n.t('永久删除两个市场的云端数据和账号？本机数据保留。')))return
   if(!(await api(session,{action:'delete'},signal)).ok)throw Error()
   remember('guest');clear();status('已注销，保留本机数据')
 })
 el('New').onclick=()=>{
   if(key.value&&!confirm(i18n.t('生成新密钥会清空当前输入，继续吗？')))return
   key.value='wd1-'+hex(crypto.getRandomValues(new Uint8Array(32)))
   el('Saved').checked=false;key.readOnly=true
   el('Enroll').hidden=false;el('Login').hidden=false
   status('新密钥已生成，请显示并安全保存')
 }
 el('Show').onchange=e=>key.type=e.target.checked?'text':'password'
 el('Logout').onclick=()=>{remember('guest');clear();status('已退出账号')}
 action('Login',s=>login(false,s))
 action('Register',s=>login(true,s))
 opt.onchange=scope.onchange=reset
 el('Close').onclick=()=>panel.close()
 el('Continue').onclick=()=>{remember('guest');panel.close()}
 el('SignIn').onclick=()=>showAuth(true)
 el('Later').onclick=()=>{opt.checked=false;panel.close()}
 el('Backup').onclick=()=>{
   panel.close()
   document.getElementById('prefBackup').click()
 }
 panel.addEventListener('close',()=>{
   if(first)remember('guest')
   dismiss()
 })
 window.addEventListener('pagehide',clear)
 window.addEventListener('storage',event=>{if(event.key===preference&&!session)renderAccount()})
 el('Open').onclick=()=>{
   if(!url.value&&location.protocol==='https:')url.value=location.origin
   showAuth(choice()==='account'&&!session)
   panel.showModal()
   panel.querySelector('.cloudBody').scrollTop=0
 }
 document.addEventListener('DOMContentLoaded',()=>{
   renderAccount()
   if(['guest','account'].includes(choice()))return
   first=true
   el('Open').click()
 },{once:true})
}
