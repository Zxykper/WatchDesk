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
 check(typeof v==='string'&&/^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/.test(v))
 return v.split('.').reduce((n,x)=>n*10000+Number(x),0)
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
async function latest(){
 const r=await request(base+'latest/download/watchdesk-update.json')
 check(r.status===200)
 const chunks=[]
 let size=0
 for await(const b of r.body){size+=b.length;check(size<=65536);chunks.push(b)}
 const raw=Buffer.concat(chunks)
 return {raw,m:manifest(raw)}
}
async function download(m,type,file,get=fetch,restart=false){
 const f=m[type]
 if(matches(file,f))return
 let offset=fs.existsSync(file)?fs.statSync(file).size:0
 if(restart||offset>=f.size)offset=0
 const r=await request(base+'download/v'+m.version+'/WatchDesk-'+m.version+'-'+type+'.wdz',offset?{Range:'bytes='+offset+'-'}:{},get)
 if(r.status===200)offset=0
 else if(r.status!==206||r.headers.get('content-range')!=='bytes '+offset+'-'+(f.size-1)+'/'+f.size){
   await r.body?.cancel()
   if(offset&&(r.status===416||r.status===206))return download(m,type,file,get,true)
   throw Error('Download failed')
 }
 const resumed=offset>0
 const fd=fs.openSync(file,offset?'a':'w')
 try{
   for await(const b of r.body){
     offset+=b.length;check(offset<=f.size)
     fs.writeFileSync(fd,b)
   }
 }finally{
   try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
 }
 check(offset===f.size)
 if(!matches(file,f)){
   if(resumed)return download(m,type,file,get,true)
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
async function main(){
 const [op,current,target,hash,type]=process.argv.slice(2)
 version(current)
 const root=process.env.WD_OTA_ROOT,work=process.env.WD_OTA_WORK
 check(path.isAbsolute(root)&&path.isAbsolute(work))
 fs.mkdirSync(work,{recursive:true})
 if(op==='check'){
   const {raw,m}=await latest()
   if(version(m.version)<=version(current))return console.log('CURRENT')
   const mode=kind(m,root)
   const id=digest(raw)
   fs.writeFileSync(path.join(work,id+'.json'),raw)
   return console.log([m.version,id,mode,m[mode].size,Buffer.from(m.notes).toString('base64')].join('|'))
 }
 const recovery=op==='recover'
 let raw,m,file
 if(!recovery){
   check(version(target)>version(current)&&/^[a-f0-9]{64}$/.test(hash)&&['full','lite'].includes(type))
   raw=fs.readFileSync(path.join(work,hash+'.json'))
   check(digest(raw)===hash)
   m=manifest(raw)
   check(m.version===target)
   file=path.join(work,m[type].sha+'.part')
   if(op==='download'){
     await download(m,type,file)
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
   console.log('WAIT')
   for(let i=0;i<300&&alive(pid);i++)await wait(100)
   check(!alive(pid))
   exited=true
   if(recovery){
     failedVersion=await recover(root,work)
     restart=true
   }else{
     stage=fs.mkdtempSync(path.join(work,'stage-'))
     unpack(m,type,file,stage,root)
     await transaction(root,work,raw,stage,v=>launch(root,work,v))
     // A locked download is not an installation failure after a successful restart.
     try{fs.rmSync(file,{force:true})}catch{}
   }
 }catch(e){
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
module.exports={recover,launch,digest,manifest,kind,download,unpack,transaction,restore,version,request}
if(require.main===module)main().catch(()=>{process.exitCode=1})
