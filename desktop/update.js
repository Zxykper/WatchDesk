// Desktop-only. Never expose these operations on the HTTP server.
'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {spawn}=require('node:child_process'),{gunzipSync}=require('node:zlib')
const key=crypto.createPublicKey({key:Buffer.from('MCowBQYDK2VwAyEAchcbbpnzZtnQl2yeh7s+r4hLiDlSMiIb3AtdrHWdjR8=','base64'),format:'der',type:'spki'})
const base='https://github.com/Zxykper/WatchDesk/releases/'
const digest=b=>crypto.createHash('sha256').update(b).digest('hex')
const limit=256*1024*1024
const runtime='runtime/node.exe'
const wait=ms=>new Promise(done=>setTimeout(done,ms))
function check(ok){if(!ok)throw Error('Invalid update')}
function version(v){
 check(typeof v==='string'&&/^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})(?:\.([1-9]\d?))?$/.test(v))
 const [major,minor,patch,fix=0]=v.split('.').map(Number)
 return ((major*10000+minor)*10000+patch)*100+fix
}
function manifest(raw,publicKey=key){
 check(raw.length<=65536)
 const {body,signature}=JSON.parse(raw)
 check(typeof body==='string'&&crypto.verify(null,Buffer.from(body),publicKey,Buffer.from(signature,'base64')))
 const m=JSON.parse(body)
 check(m.product==='WatchDesk-win-x64-1'&&version(m.version)>0&&Array.isArray(m.files))
 const seen=new Set()
 let total=0
 for(const f of [...m.files,m.full,m.lite]){
   check(Number.isSafeInteger(f.size)&&f.size>0&&f.size<=limit&&/^[a-f0-9]{64}$/.test(f.sha))
   if(f===m.full||f===m.lite)continue
   check(typeof f.name==='string'&&/^(?:WatchDesk\.exe|[\w.-]+\.dll|README\.md|example\.(?:csv|txt)|WebView2-(?:LICENSE|NOTICE)\.txt|runtime\/(?:node\.exe|Node-LICENSE\.txt|server\.js|desktop\/(?:host|update)\.js|src\/[a-zA-Z0-9][\w.-]*\.(?:js|css|png|html|webmanifest)))$/.test(f.name))
   check(!seen.has(f.name.toLowerCase()))
   seen.add(f.name.toLowerCase());total+=f.size
 }
 for(const name of ['WatchDesk.exe',runtime,'runtime/desktop/update.js','runtime/desktop/host.js','runtime/server.js','runtime/src/index.html'])check(seen.has(name.toLowerCase()))
 check(total<=limit&&typeof m.notes==='string'&&m.notes.length<=800)
 return m
}
function matches(file,f){
 try{return fs.statSync(file).size===f.size&&digest(fs.readFileSync(file))===f.sha}catch{return false}
}
function kind(m,root){
 return matches(path.join(root,runtime),m.files.find(f=>f.name===runtime))?'lite':'full'
}
// Release builds may pin a domestic HTTPS origin for signed package bytes only.
const packageMirror=''
async function packageResponse(relative,headers,get,mirror=packageMirror){
 if(mirror){
   const u=new URL(mirror)
   check(u.protocol==='https:'&&u.origin===mirror&& !u.port)
   try{
     const r=await get(mirror+'/'+relative,{headers,redirect:'error',signal:AbortSignal.timeout(30000)})
     if(r.status===200||r.status===206)return r
     await r.body?.cancel()
   }catch{} // No redirects. Fall back to the original signed release.
 }
 return request(base+relative,headers,get)
}
function failureCode(e){
 if(['ENOSPC','EACCES','EPERM','EBUSY','EROFS','EIO','ENOENT'].includes(e.code))return 'disk'
 if(['TimeoutError','AbortError'].includes(e.name)||e.cause||['fetch failed','Download failed','Source unavailable','terminated'].includes(e.message))return 'network'
 return 'verify'
}
async function request(url,headers={},get=fetch){
 const signal=AbortSignal.timeout(url.endsWith('.json')?15000:180000)
 for(let hops=0;hops<5;hops++){
   const u=new URL(url)
   check(u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&
     ['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(u.hostname))
   const r=await get(u,{redirect:'manual',headers,signal})
   if(![301,302,303,307,308].includes(r.status))return r
   await r.body?.cancel()
   url=new URL(r.headers.get('location'),u)
 }
 throw Error('Redirect limit')
}
async function releaseManifest(relative,get,publicKey,optional=false){
 const r=await request(base+relative,{},get)
 if(optional&&r.status===404){await r.body?.cancel();return null}
 if(r.status!==200)throw Error("Source unavailable")
 const chunks=[]
 let size=0
 for await(const b of r.body){size+=b.length;check(size<=65536);chunks.push(b)}
 const raw=Buffer.concat(chunks)
 return {raw,m:manifest(raw,publicKey)}
}
// Keep latest readable by older clients. Hotfix tags are consecutive prereleases.
async function latest(current,get=fetch,publicKey=key){
 version(current)
 const stable=await releaseManifest('latest/download/watchdesk-update.json',get,publicKey)
 const parts=current.split('.'),line=parts.slice(0,3).join('.')
 if(stable.m.version!==line)return stable
 let found=stable
 const installed=Number(parts[3]||0)
 for(let i=installed+1;i<=Math.min(installed+5,99);i++){
   const target=line+'.'+i
   const fix=await releaseManifest('download/v'+target+'/watchdesk-update.json',get,publicKey,true)
   if(!fix)break
   check(fix.m.version===target)
   found=fix
 }
 return found
}
async function download(m,type,file,get=fetch,restart=false,progress=()=>{}){
 const f=m[type]
 if(matches(file,f)){progress(f.size,f.size);return}
 let offset=fs.existsSync(file)?fs.statSync(file).size:0
 if(restart||offset>=f.size)offset=0
 const r=await packageResponse('download/v'+m.version+'/WatchDesk-'+m.version+'-'+type+'.wdz',offset?{Range:'bytes='+offset+'-'}:{},get)
 if(r.status===200)offset=0
 else if(r.status!==206||r.headers.get('content-range')!=='bytes '+offset+'-'+(f.size-1)+'/'+f.size){
   await r.body?.cancel()
   if(offset&&(r.status===416||r.status===206))return download(m,type,file,get,true,progress)
   throw Error('Download failed')
 }
 const resumed=offset>0
 let last=0
 progress(offset,f.size)
 const fd=fs.openSync(file,offset?'a':'w')
 try{
   for await(const b of r.body){
     offset+=b.length;check(offset<=f.size)
     fs.writeFileSync(fd,b)
     if(Date.now()-last>=150||offset===f.size){progress(offset,f.size);last=Date.now()}
   }
 }finally{
   try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
 }
 check(offset===f.size)
 if(!matches(file,f)){
   if(resumed)return download(m,type,file,get,true,progress)
   throw Error('Corrupt update')
 }
}
function unpack(m,type,file,stage,root){
 const data=fs.readFileSync(file)
 check(data.length===m[type].size&&digest(data)===m[type].sha)
 const bytes=gunzipSync(data,{maxOutputLength:limit})
 let i=0
 for(const f of m.files){
   if(type==='lite'&&f.name===runtime){check(matches(path.join(root,runtime),f));continue}
   const buf=bytes.subarray(i,i+f.size)
   check(buf.length===f.size&&digest(buf)===f.sha)
   const dest=path.join(stage,f.name)
   fs.mkdirSync(path.dirname(dest),{recursive:true})
   fs.writeFileSync(dest,buf,{flag:'wx'})
   i+=f.size
 }
 check(i===bytes.length)
}

function safeTarget(root,name){
 let dest=root
 for(const part of name.split('/')){
   dest=path.join(dest,part)
   if(fs.existsSync(dest))check(!fs.lstatSync(dest).isSymbolicLink())
 }
 return dest
}
async function replace(src,dest,token=crypto.randomUUID()){
 fs.mkdirSync(path.dirname(dest),{recursive:true})
 const tmp=dest+'.'+token+'.tmp'
 try{
   fs.copyFileSync(src,tmp,fs.constants.COPYFILE_EXCL)
   const fd=fs.openSync(tmp,'r+')
   try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
   for(let i=0;;i++){
     try{fs.renameSync(tmp,dest);return}catch(e){
       if(i>=24||!['EBUSY','EPERM','EACCES'].includes(e.code))throw e
       await wait(200)
     }
   }
 }finally{fs.rmSync(tmp,{force:true})}
}
async function restore(root,backup,m,savedSha,tempToken){
 const bytes=fs.readFileSync(safeTarget(backup,'saved.json'))
 if(savedSha!==undefined)check(digest(bytes)===savedSha)
 const saved=JSON.parse(bytes)
 check(saved&&typeof saved==='object'&&!Array.isArray(saved))
 // Verify the entire rollback set before changing the first file.
 for(const f of m.files){
   if(!Object.hasOwn(saved,f.name))continue
   const dest=safeTarget(root,f.name)
   if(saved[f.name]===null){
     if(fs.existsSync(dest))check(matches(dest,f))
   }else check(matches(safeTarget(backup,f.name),saved[f.name]))
 }
 for(const f of m.files){
   if(!Object.hasOwn(saved,f.name))continue
   const dest=safeTarget(root,f.name),old=path.join(backup,f.name)
   if(tempToken){
     const tmp=dest+'.'+tempToken+'.tmp'
     if(matches(tmp,f))fs.rmSync(tmp)
   }
   if(saved[f.name]===null){
     if(matches(dest,f))fs.unlinkSync(dest)
   }else{
     if(!matches(dest,saved[f.name]))await replace(old,dest)
     check(matches(dest,saved[f.name]))
   }
 }
}
async function transaction(root,work,raw,stage,probe,publicKey=key){
 const m=manifest(raw,publicKey)
 const journal=path.join(work,'pending')
 check(!fs.existsSync(journal))
 const backup=path.join(work,'backup-'+crypto.randomUUID())
 fs.mkdirSync(backup)
 const saved=Object.create(null),changes=[]
 for(const f of m.files){
   const dest=safeTarget(root,f.name)
   if(matches(dest,f))continue
   const src=path.join(stage,f.name)
   check(matches(src,f))
   const old=path.join(backup,f.name)
   if(fs.existsSync(dest)){
     const original=fs.readFileSync(dest)
     saved[f.name]={size:original.length,sha:digest(original)}
     fs.mkdirSync(path.dirname(old),{recursive:true})
     fs.writeFileSync(old,original,{flag:'wx',flush:true})
     check(matches(old,saved[f.name]))
   }else saved[f.name]=null
   changes.push({src,dest,f})
 }
 const index=Buffer.from(JSON.stringify(saved)),savedSha=digest(index)
 fs.writeFileSync(path.join(backup,'saved.json'),index,{flush:true})
 fs.writeFileSync(path.join(backup,'manifest.json'),raw,{flush:true})
 check(digest(fs.readFileSync(path.join(backup,'saved.json')))===savedSha)
 check(digest(fs.readFileSync(path.join(backup,'manifest.json')))===digest(raw))
 const tempToken=crypto.randomUUID()
 const prepared=journal+'.'+tempToken
 fs.writeFileSync(prepared,JSON.stringify({id:path.basename(backup),root:path.resolve(root),savedSha,tempToken,manifestSha:digest(raw)}),{flag:'wx',flush:true})
 check(!fs.existsSync(journal))
 fs.renameSync(prepared,journal)
 try{
   for(const {src,dest,f} of changes){
     await replace(src,dest,tempToken)
     check(matches(dest,f))
   }
   await probe(m.version)
 }catch(error){
   await restore(root,backup,m,savedSha,tempToken)
   fs.unlinkSync(journal)
   throw error
 }
 fs.unlinkSync(journal)
 return backup
}
async function recover(root,work,publicKey=key){
 const journal=path.join(work,'pending'),record=JSON.parse(fs.readFileSync(journal,'utf8'))
 check(record.root===path.resolve(root))
 const id=record.id
 check(/^backup-[a-f0-9-]{36}$/.test(id))
 const backup=safeTarget(work,id)
 const raw=fs.readFileSync(safeTarget(backup,'manifest.json'))
 if(record.manifestSha!==undefined){
   check(record.manifestSha===digest(raw)&&typeof record.savedSha==='string')
 }
 const m=manifest(raw,publicKey)
 if(record.tempToken!==undefined)check(/^[a-f0-9-]{36}$/.test(record.tempToken))
 await restore(root,backup,m,record.savedSha,record.tempToken)
 fs.rmSync(path.join(work,'recovery-failed'),{force:true})
 fs.unlinkSync(journal)
 return m.version
}
function alive(pid){
 try{process.kill(pid,0);return true}catch(e){return e.code!=='ESRCH'}
}
async function launch(root,work,v){
 const token=crypto.randomUUID(),ready=path.join(work,token+'.ready')
 const child=spawn(path.join(root,'WatchDesk.exe'),[],{cwd:root,detached:true,stdio:'ignore',
   env:{...process.env,WD_OTA_PROBE:token,WD_OTA_VERSION:v}})
 let stopped=false
 child.on('error',()=>{stopped=true})
 child.on('exit',()=>{stopped=true})
 try{
   for(let i=0;i<240&&!stopped;i++){
     await wait(250)
     if(fs.existsSync(ready)&&!stopped&&fs.readFileSync(ready,'utf8')===v){
       await wait(1500)
       if(!stopped){child.unref();return}
     }
   }
   if(!stopped){
     child.kill()
     for(let i=0;i<50&&!stopped;i++)await wait(100)
   }
   throw Error('Startup failed')
 }finally{fs.rmSync(ready,{force:true})}
}

// Backups are deltas. Their saved.json is an index, never a trust anchor.
const backupPattern=/^backup-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
function events(work){
 try{return JSON.parse(fs.readFileSync(path.join(work,'history.json'))).filter(e=>
   Number.isSafeInteger(e.at)&&['download','install','rollback','recover','delete','failed'].includes(e.op)&&
   [e.from,e.to].every(s=>/^\d{1,4}\.\d{1,4}\.\d{1,4}(?:\.[1-9]\d?)?$/.test(s))).slice(0,100)}
 catch{return []}
}
function logEvent(work,op,from,to){
 try{
   const tmp=path.join(work,'history-'+crypto.randomUUID()+'.tmp')
   fs.writeFileSync(tmp,JSON.stringify([{at:Date.now(),op,from,to},...events(work)].slice(0,100)),{flag:'wx',flush:true})
   fs.renameSync(tmp,path.join(work,'history.json'))
 }catch{} // A history write must not interrupt recovery.
}
function inspectBackup(work,id,publicKey=key){
 check(backupPattern.test(id))
 const dir=safeTarget(work,id)
 const record=safeTarget(dir,'saved.json')
 const saved=JSON.parse(fs.readFileSync(record))
 const to=manifest(fs.readFileSync(safeTarget(dir,'manifest.json')),publicKey)
 const known=new Set(to.files.map(f=>f.name))
 const allowed=new Set(['manifest.json','saved.json'])
 for(const [name,meta] of Object.entries(saved)){
   check(known.has(name))
   if(meta!==null)allowed.add(name)
 }
 const previous=safeTarget(dir,'runtime/server.js')
 check(saved['runtime/server.js']&&matches(previous,saved['runtime/server.js']))
 const from=fs.readFileSync(previous,'utf8').match(/const pkgVersion=.*?\.version\|\|'([0-9.]+)'/)?.[1]
 check(version(from)>=version('1.5.43')&&from!==to.version)
 let bytes=0
 const entries=[]
 function walk(folder,prefix){
   for(const item of fs.readdirSync(folder,{withFileTypes:true})){
     const name=prefix+item.name,file=path.join(folder,item.name)
     check(!item.isSymbolicLink())
     if(item.isDirectory()){
       check(['runtime','runtime/src','runtime/desktop'].includes(name))
       walk(file,name+'/')
     }else{
       check(item.isFile()&&allowed.has(name))
       bytes+=fs.statSync(file).size
     }
     entries.push(file)
   }
 }
 walk(dir,'')
 return {id,from,to:to.version,at:Math.trunc(fs.statSync(record).mtimeMs),bytes,entries,dir,saved}
}
function catalog(work,current,publicKey=key){
 const list=[]
 let invalid=0
 for(const id of fs.readdirSync(work).filter(s=>backupPattern.test(s))){
   try{list.push(inspectBackup(work,id,publicKey))}catch{invalid++}
 }
 list.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id))
 const newest=list.find(b=>version(b.from)<version(current))
 const history=events(work)
 // Older workers recorded the backup, but did not log whether that launch succeeded.
 for(const b of list){
   if(!history.some(e=>e.from===b.from&&e.to===b.to&&Math.abs(e.at-b.at)<120000))
     history.push({op:'backup',from:b.from,to:b.to,at:b.at})
 }
 history.sort((a,b)=>b.at-a.at)
 return {invalid,history:history.slice(0,100),backups:list.map(({id,from,to,at,bytes})=>({id,from,to,at,bytes,
   protect:id===newest?.id,older:version(from)<version(current)}))}
}
function removeBackup(work,current,id,publicKey=key){
 const lock=path.join(work,'updating')
 fs.writeFileSync(lock,String(process.pid),{flag:'wx'})
 try{
   check(!fs.existsSync(path.join(work,'pending')))
   const entry=catalog(work,current,publicKey).backups.find(b=>b.id===id)
   check(entry&&!entry.protect)
   const backup=inspectBackup(work,id,publicKey)
   // Never recursively remove a directory that may contain unrelated data.
   for(const file of backup.entries){
     if(fs.lstatSync(file).isDirectory())fs.rmdirSync(file)
     else fs.unlinkSync(file)
   }
   fs.rmdirSync(backup.dir)
   logEvent(work,'delete',current,entry.from)
 }finally{fs.rmSync(lock,{force:true})}
}
async function previousRelease(work,target,get=fetch,publicKey=key){
 version(target)
 for(const name of fs.readdirSync(work).filter(s=>/^[a-f0-9]{64}\.json$/.test(s)||backupPattern.test(s))){
   try{
     const file=safeTarget(work,name.endsWith('.json')?name:name+'/manifest.json')
     const raw=fs.readFileSync(file),m=manifest(raw,publicKey)
     if(m.version===target)return {raw,m}
   }catch{}
 }
 const r=await request(base+'download/v'+target+'/watchdesk-update.json',{},get)
 check(r.status===200)
 let n=0
 const chunks=[]
 for await(const b of r.body){n+=b.length;check(n<=65536);chunks.push(b)}
 const raw=Buffer.concat(chunks),m=manifest(raw,publicKey)
 check(m.version===target)
 fs.writeFileSync(path.join(work,digest(raw)+'.json'),raw)
 return {raw,m}
}
async function prepareRollback(work,root,current,target,id,stage,get=fetch,publicKey=key){
 check(version(target)<version(current)&&version(target)>=version('1.5.43'))
 const selected=inspectBackup(work,id,publicKey)
 check(selected.from===target)
 const {raw,m}=await previousRelease(work,target,get,publicKey)
 const sources=[selected.dir,root]
 for(const other of fs.readdirSync(work).filter(s=>backupPattern.test(s)&&s!==id)){
   try{sources.push(inspectBackup(work,other,publicKey).dir)}catch{}
 }
 for(const f of m.files){
   const src=sources.map(d=>safeTarget(d,f.name)).find(file=>matches(file,f))
   check(src)
   if(src===path.join(root,f.name))continue
   const dest=path.join(stage,f.name)
   fs.mkdirSync(path.dirname(dest),{recursive:true})
   fs.copyFileSync(src,dest,fs.constants.COPYFILE_EXCL)
   check(matches(dest,f))
 }
 return {raw,m}
}
async function main(){
 const [op,current,target,hash,type]=process.argv.slice(2)
 version(current)
 const root=process.env.WD_OTA_ROOT,work=process.env.WD_OTA_WORK
 check(path.isAbsolute(root)&&path.isAbsolute(work))
 fs.mkdirSync(work,{recursive:true})
 if(op==='catalog')return console.log(JSON.stringify(catalog(work,current)))
 if(op==='delete'){
   removeBackup(work,current,target)
   return console.log('OK')
 }
 if(op==='check'){
   const {raw,m}=await latest(current)
   if(version(m.version)<=version(current))return console.log('CURRENT')
   const mode=kind(m,root)
   const id=digest(raw)
   fs.writeFileSync(path.join(work,id+'.json'),raw)
   return console.log([m.version,id,mode,m[mode].size,Buffer.from(m.notes).toString('base64')].join('|'))
 }
 const recovery=op==='recover',manual=op==='rollback'
 let raw,m,file
 if(!recovery&&!manual){
   check(version(target)>version(current)&&/^[a-f0-9]{64}$/.test(hash)&&['full','lite'].includes(type))
   raw=fs.readFileSync(path.join(work,hash+'.json'))
   check(digest(raw)===hash)
   m=manifest(raw)
   check(m.version===target)
   file=path.join(work,m[type].sha+'.part')
   if(op==='download'){
     try{
       const cached=matches(file,m[type])
       await download(m,type,file,fetch,false,(n,total)=>console.log('PROGRESS|'+n+'|'+total))
       if(!cached)logEvent(work,'download',current,target)
     }catch(e){logEvent(work,'failed',current,target);throw e}
     return console.log('OK')
   }
   check(op==='install'&&matches(file,m[type]))
 }
 const pid=Number(process.env.WD_OTA_PARENT)
 check(Number.isSafeInteger(pid)&&pid>0)
 const lock=path.join(work,'updating')
 fs.writeFileSync(lock,String(process.pid),{flag:'wx'})
 let stage,exited=false,restart=false,failedVersion=target
 try{
   if(!recovery)check(!fs.existsSync(path.join(work,'pending')))
   if(manual){
     stage=fs.mkdtempSync(path.join(work,'stage-'))
     const prior=await prepareRollback(work,root,current,target,hash,stage)
     raw=prior.raw;m=prior.m
   }
   console.log('WAIT')
   for(let i=0;i<300&&alive(pid);i++)await wait(100)
   check(!alive(pid))
   exited=true
   if(recovery){
     failedVersion=await recover(root,work)
     logEvent(work,'recover',current,failedVersion)
     restart=true
   }else{
     if(!manual){
       stage=fs.mkdtempSync(path.join(work,'stage-'))
       unpack(m,type,file,stage,root)
     }else fs.writeFileSync(path.join(work,'ignored'),current)
     await transaction(root,work,raw,stage,v=>launch(root,work,v))
     logEvent(work,op,current,target)
     // A locked download is not an installation failure after a successful restart.
     if(!manual)try{fs.rmSync(file,{force:true})}catch{}
   }
 }catch(e){
   if(!recovery)logEvent(work,'failed',current,target)
   if(recovery&&exited&&fs.existsSync(path.join(work,'pending'))){
     // Reopen the recovery prompt once. The marker prevents silent retry loops.
     fs.writeFileSync(path.join(work,'recovery-failed'),'1',{flush:true})
     restart='prompt'
   }else restart=exited&&!fs.existsSync(path.join(work,'pending'))
   throw e
 }finally{
   fs.rmSync(lock,{force:true})
   if(restart){
     if(restart!=='prompt')try{
       fs.writeFileSync(path.join(work,'rollback'),failedVersion||'recovered')
       if(failedVersion)fs.writeFileSync(path.join(work,'ignored'),failedVersion)
     }catch{} // A full disk must not prevent relaunch after successful restoration.
     const app=spawn(path.join(root,'WatchDesk.exe'),[],{cwd:root,detached:true,stdio:'ignore'})
     app.unref()
   }
   if(stage)fs.rmSync(stage,{recursive:true,force:true})
 }
}
module.exports={latest,packageResponse,failureCode,catalog,logEvent,prepareRollback,removeBackup,recover,launch,digest,manifest,kind,download,unpack,transaction,restore,version,request}
if(require.main===module)main().catch(e=>{
 if(['check','download'].includes(process.argv[2]))console.log('ERROR|'+failureCode(e))
 process.exitCode=1
})
