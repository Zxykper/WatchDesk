const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto')
const {gzipSync}=require('node:zlib')
const {digest,manifest,version,download,unpack,transaction,request,kind}=require('../desktop/update')
const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519')
function envelope(m){
 const body=JSON.stringify(m)
 return Buffer.from(JSON.stringify({body,signature:crypto.sign(null,Buffer.from(body),privateKey).toString('base64')}))
}
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wd-ota-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const root=path.join(dir,'app'),stage=path.join(dir,'stage'),file=path.join(dir,'payload')
 const names=['WatchDesk.exe','runtime/node.exe','runtime/desktop/host.js','runtime/desktop/update.js','runtime/server.js','runtime/src/index.html']
 const chunks=names.map(name=>Buffer.from('new-'+name))
 const m={product:'WatchDesk-win-x64-1',notes:'Test',version:'2.0.0',files:[]}
 for(const [i,name] of names.entries()){
   m.files.push({name,size:chunks[i].length,sha:digest(chunks[i])})
   fs.mkdirSync(path.dirname(path.join(root,name)),{recursive:true})
   if(i!==5)fs.writeFileSync(path.join(root,name),'old-'+name)
 }
 for(const type of ['lite','full']){
   const payload=gzipSync(Buffer.concat(chunks.filter((_,i)=>type==='full'||i!==1)))
   m[type]={size:payload.length,sha:digest(payload)}
   fs.writeFileSync(file+type,payload)
 }
 const raw=envelope(m)
 return {root,stage,file,dir,m,raw}
}
test('OTA authenticates exact release, checks platform, paths, key and numeric versions',t=>{
 const {raw,m}=fixture(t)
 assert.equal(manifest(raw,publicKey).version,'2.0.0')
 assert.throws(()=>manifest(raw))
 assert.throws(()=>manifest(Buffer.from(raw.toString().replace('2.0.0','3.0.0')),publicKey))
 for(const name of ['../app.exe','runtime/../runtime/server.js','C:/app.exe','runtime/src/foo.js:ads','runtime/desktop/host.js']){
   m.files[0].name=name
   assert.throws(()=>manifest(envelope(m),publicKey))
 }
 assert.ok(version('1.10.0')>version('1.9.99'))
 for(const s of ['1.0','01.2.3','1.2.3-beta','1.2.3\n'])assert.throws(()=>version(s))
})
test('signed hotfixes are ordered, pinned to the current line and cannot replace a newer stable release',async t=>{
 const {latest}=require('../desktop/update')
 const {m}=fixture(t)
 const reply=v=>new Response(envelope({...m,version:v}))
 const calls=[]
 const get=async url=>{
   calls.push(url)
   if(String(url).includes('/latest/'))return reply('2.0.0')
   if(String(url).includes('/v2.0.0.1/'))return reply('2.0.0.1')
   if(String(url).includes('/v2.0.0.2/'))return reply('2.0.0.2')
   return new Response(null,{status:404})
 }
 assert.equal((await latest('1.9.9.4',get,publicKey)).m.version,'2.0.0')
 assert.equal(calls.length,1)
 assert.equal((await latest('2.0.0',get,publicKey)).m.version,'2.0.0.2')
 assert.equal((await latest('2.0.0.1',get,publicKey)).m.version,'2.0.0.2')
 assert.ok(version((await latest('2.0.0.2',get,publicKey)).m.version)<=version('2.0.0.2'))
 assert.ok(version('2.0.0.10')>version('2.0.0.9'))
 assert.ok(version('2.0.1')>version('2.0.0.99'))
 for(const v of ['2.0.0.0','2.0.0.01','2.0.0.100','2.0.0.1.2'])assert.throws(()=>version(v))
 for(const bad of [()=>reply('2.0.0.2'),()=>new Response('{}'),()=>new Response(null,{status:502})]){
   await assert.rejects(latest('2.0.0',url=>String(url).includes('/latest/')?get(url):bad(),publicKey))
 }
})
test('OTA restricts redirects to HTTPS GitHub asset hosts',async()=>{
 for(const to of ['http://github.com/','https://127.0.0.1/','https://github.com.invalid/','https://example.org/']){
   let calls=0
   await assert.rejects(request('https://github.com/',{},async()=>{calls++;return Response.redirect(to)}))
   assert.equal(calls,1)
 }
})
test('OTA resumes a partial download, accepts clean restart and rejects altered payloads',async t=>{
 const {m,file}=fixture(t),bytes=fs.readFileSync(file+'full')
 fs.writeFileSync(file,bytes.subarray(0,8))
 await download(m,'full',file,async(u,o)=>{
   assert.equal(o.headers.Range,'bytes=8-')
   return new Response(bytes.subarray(8),{status:206,headers:{'content-range':'bytes 8-'+(bytes.length-1)+'/'+bytes.length}})
 })
 assert.deepEqual(fs.readFileSync(file),bytes)
 fs.writeFileSync(file,'bad')
 await assert.rejects(download(m,'full',file,async()=>new Response(Buffer.alloc(bytes.length))))
 await download(m,'full',file,async()=>new Response(bytes))
 assert.deepEqual(fs.readFileSync(file),bytes)
})
test('OTA rechecks runtime before lite install, including same-length tampering',t=>{
 const {m,file,root,stage}=fixture(t)
 assert.equal(kind(m,root),'full')
 const node=path.join(root,'runtime/node.exe')
 fs.writeFileSync(node,'new-runtime/node.exe')
 assert.equal(kind(m,root),'lite')
 fs.writeFileSync(node,'bad-runtime/node.exe')
 assert.throws(()=>unpack(m,'lite',file+'lite',stage,root))
})
for(const failed of [false,true])test('OTA replaces program only, restart failure='+failed,async t=>{
 const {m,file,root,stage,dir,raw}=fixture(t)
 const app=path.join(root,'WatchDesk.exe'),index=path.join(root,'runtime/src/index.html')
 const local=path.join(root,'local-unrelated.txt')
 fs.writeFileSync(local,'untouched')
 unpack(m,'full',file+'full',stage,root)
 let called=false
 const result=transaction(root,dir,raw,stage,async()=>{
   assert.equal(fs.readFileSync(app,'utf8'),'new-WatchDesk.exe')
   assert.ok(fs.existsSync(path.join(dir,'pending')))
   called=true
   if(failed)throw Error('simulated startup failure')
 },publicKey)
 if(failed)await assert.rejects(result,/simulated startup failure/)
 else assert.equal(fs.readFileSync(path.join(await result,'WatchDesk.exe'),'utf8'),'old-WatchDesk.exe')
 assert.ok(called)
 assert.equal(fs.existsSync(index),!failed)
 assert.equal(fs.readFileSync(app,'utf8'),(failed?'old':'new')+'-WatchDesk.exe')
 assert.equal(fs.readFileSync(local,'utf8'),'untouched')
 assert.equal(fs.existsSync(path.join(dir,'pending')),false)
})
test('OTA rejects a changed staging file before writing to the installed app',async t=>{
 const {m,file,root,stage,dir,raw}=fixture(t)
 unpack(m,'full',file+'full',stage,root)
 fs.writeFileSync(path.join(stage,'runtime/server.js'),'tampered')
 await assert.rejects(transaction(root,dir,raw,stage,async()=>{},publicKey))
 assert.equal(fs.readFileSync(path.join(root,'WatchDesk.exe'),'utf8'),'old-WatchDesk.exe')
})

test('OTA recovers an interrupted install only in the original directory and with a verified manifest',async t=>{
 const {root,dir,m,raw}=fixture(t)
 const backup=path.join(dir,'backup-'+crypto.randomUUID())
 fs.mkdirSync(backup)
 fs.writeFileSync(path.join(backup,'manifest.json'),raw)
 const old=fs.readFileSync(path.join(root,'WatchDesk.exe'))
 fs.writeFileSync(path.join(backup,'WatchDesk.exe'),old)
 fs.writeFileSync(path.join(backup,'saved.json'),JSON.stringify({'WatchDesk.exe':{size:old.length,sha:digest(old)}}))
 fs.writeFileSync(path.join(dir,'pending'),JSON.stringify({id:path.basename(backup),root}))
 fs.writeFileSync(path.join(root,'WatchDesk.exe'),'interrupted')
 const {recover}=require('../desktop/update')
 await assert.rejects(recover(dir,dir,publicKey))
 await assert.rejects(recover(root,dir))
 await recover(root,dir,publicKey)
 assert.deepEqual(fs.readFileSync(path.join(root,'WatchDesk.exe')),old)
 assert.equal(fs.existsSync(path.join(dir,'pending')),false)
})
test('OTA supports matching runtime without rewriting node and preserves pending transaction lock',async t=>{
 const {m,file,root,stage,dir,raw}=fixture(t)
 const node=path.join(root,'runtime/node.exe')
 fs.writeFileSync(node,'new-runtime/node.exe')
 unpack(m,'lite',file+'lite',stage,root)
 assert.equal(fs.existsSync(path.join(stage,'runtime/node.exe')),false)
 fs.writeFileSync(path.join(dir,'pending'),'existing')
 await assert.rejects(transaction(root,dir,raw,stage,async()=>{},publicKey))
 assert.equal(fs.readFileSync(path.join(dir,'pending'),'utf8'),'existing')
 assert.equal(fs.readFileSync(path.join(root,'WatchDesk.exe'),'utf8'),'old-WatchDesk.exe')
})
test('OTA desktop copy, installer and removal include the worker; only native app starts it',()=>{
 const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8')
 assert.match(read('desktop/build.ps1'),/Updates\.cs/)
 assert.match(read('desktop/build.ps1'),/update\.js/)
 assert.match(read('desktop/Setup.nsi'),/File .*desktop\\update\.js/)
 assert.match(read('desktop/Setup.nsi'),/Delete .*desktop\\update\.js/)
 assert.doesNotMatch(read('server.js'),/desktop\/update|watchdesk-ota/)
})

test('OTA resumes after an interrupted stream and restarts once for bad prefixes or rejected ranges',async t=>{
 const {m,file}=fixture(t),bytes=fs.readFileSync(file+'full')
 async function broken(){
   return {status:200,body:(async function*(){yield bytes.subarray(0,8);throw Error('disconnect')})()}
 }
 await assert.rejects(download(m,'full',file,broken),/disconnect/)
 assert.deepEqual(fs.readFileSync(file),bytes.subarray(0,8))
 for(const failure of ['prefix','416','range']){
   fs.writeFileSync(file,Buffer.alloc(8))
   let calls=0
   await download(m,'full',file,async(u,o)=>{
     if(++calls===1){
       assert.equal(o.headers.Range,'bytes=8-')
       if(failure==='416')return new Response(null,{status:416})
       const start=failure==='prefix'?8:12
       return new Response(bytes.subarray(start),{status:206,headers:{'content-range':'bytes '+start+'-'+(bytes.length-1)+'/'+bytes.length}})
     }
     assert.equal(o.headers.Range,undefined)
     return new Response(bytes)
   })
   assert.equal(calls,2)
   assert.deepEqual(fs.readFileSync(file),bytes)
 }
})
test('OTA checks every backup before rollback and refuses modified recovery metadata',async t=>{
 const {m,file,root,stage,dir,raw}=fixture(t)
 unpack(m,'full',file+'full',stage,root)
 const journal=path.join(dir,'pending')
 await assert.rejects(transaction(root,dir,raw,stage,async()=>{
   const record=JSON.parse(fs.readFileSync(journal))
   fs.writeFileSync(path.join(dir,record.id,'runtime/server.js'),'corrupt')
   throw Error('forced failure')
 },publicKey))
 assert.equal(fs.readFileSync(path.join(root,'WatchDesk.exe'),'utf8'),'new-WatchDesk.exe')
 const record=JSON.parse(fs.readFileSync(journal))
 fs.writeFileSync(path.join(dir,record.id,'saved.json'),'{}')
 await assert.rejects(require('../desktop/update').recover(root,dir,publicKey))
 assert.ok(fs.existsSync(journal))
})

test('OTA interrupted between two actual replacements recovers from disk after backup repair',async t=>{
 const {m,file,root,stage,dir,raw}=fixture(t)
 unpack(m,'full',file+'full',stage,root)
 const exec=require('node:child_process').spawnSync
 const task=exec(process.execPath,['-e',String.raw`
   const fs=require('node:fs'),path=require('node:path')
   const [moduleFile,root,dir,stage]=process.argv.slice(1)
   const {raw,pem}=JSON.parse(fs.readFileSync(0,'utf8'))
   const original=fs.renameSync
   fs.renameSync=(src,dest)=>{
     original(src,dest)
     if(dest===path.join(root,'WatchDesk.exe'))process.exit(83)
   }
   require(moduleFile).transaction(root,dir,Buffer.from(raw,'base64'),stage,async()=>{},pem)
 `,require.resolve('../desktop/update'),root,dir,stage],{
   input:JSON.stringify({raw:raw.toString('base64'),pem:publicKey.export({type:'spki',format:'pem'})}),
   timeout:15000,windowsHide:true
 })
 assert.equal(task.status,83,String(task.stderr))
 const app=path.join(root,'WatchDesk.exe'),journal=path.join(dir,'pending')
 const backup=path.join(dir,JSON.parse(fs.readFileSync(journal)).id)
 const oldNode=path.join(backup,'runtime/node.exe')
 assert.equal(fs.readFileSync(app,'utf8'),'new-WatchDesk.exe')
 assert.equal(fs.readFileSync(path.join(root,'runtime/node.exe'),'utf8'),'old-runtime/node.exe')
 const {recover}=require('../desktop/update')
 const {tempToken}=JSON.parse(fs.readFileSync(journal))
 const tmp=path.join(root,'runtime/node.exe.'+tempToken+'.tmp')
 const unrelated=app+'.'+tempToken+'.tmp'
 fs.writeFileSync(tmp,'new-runtime/node.exe')
 fs.writeFileSync(unrelated,'unrelated')
 const bytes=fs.readFileSync(oldNode)
 fs.writeFileSync(oldNode,'broken')
 await assert.rejects(recover(root,dir,publicKey))
 assert.equal(fs.readFileSync(app,'utf8'),'new-WatchDesk.exe')
 fs.writeFileSync(oldNode,bytes)
 fs.writeFileSync(path.join(dir,'recovery-failed'),'1')
 assert.equal(await recover(root,dir,publicKey),m.version)
 assert.equal(fs.readFileSync(app,'utf8'),'old-WatchDesk.exe')
 assert.ok(!fs.existsSync(tmp))
 assert.equal(fs.readFileSync(unrelated,'utf8'),'unrelated')
 for(const name of ['pending','recovery-failed'])assert.equal(fs.existsSync(path.join(dir,name)),false)
})
test('OTA validates original index before immediate rollback, even when replacement metadata is valid JSON',async t=>{
 const {m,file,root,stage,dir,raw}=fixture(t)
 unpack(m,'full',file+'full',stage,root)
 const journal=path.join(dir,'pending')
 await assert.rejects(transaction(root,dir,raw,stage,async()=>{
   const record=JSON.parse(fs.readFileSync(journal))
   fs.writeFileSync(path.join(dir,record.id,'saved.json'),'{}')
   throw Error('failed probe')
 },publicKey))
 assert.ok(fs.existsSync(journal))
 assert.equal(fs.readFileSync(path.join(root,'WatchDesk.exe'),'utf8'),'new-WatchDesk.exe')
})

const {catalog,logEvent,prepareRollback,removeBackup}=require('../desktop/update')
async function pastVersion(t){
 const {m,raw,dir,root,stage,file}=fixture(t)
 fs.writeFileSync(path.join(root,'runtime/server.js'),"const pkgVersion=app.version||'1.5.45'")
 fs.writeFileSync(path.join(root,'runtime/src/index.html'),'old-ui')
 const prior={...m,version:'1.5.45',files:m.files.map(({name})=>{
   const b=fs.readFileSync(path.join(root,name))
   return {name,sha:digest(b),size:b.length}
 })}
 unpack(m,'full',file+'full',stage,root)
 const backup=await transaction(root,dir,raw,stage,async()=>{},publicKey)
 return {dir,root,backup,prior,id:path.basename(backup)}
}
test('manual rollback authenticates old hashes, preserves data, backs up current program and undoes failed restart',async t=>{
 const {dir,root,backup,prior,id}=await pastVersion(t)
 const profile=path.join(dir,'Profile')
 fs.mkdirSync(profile)
 fs.writeFileSync(path.join(profile,'records'),'unchanged')
 const stage=path.join(dir,'manual')
 const app=path.join(root,'WatchDesk.exe')
 const {raw}=await prepareRollback(dir,root,'2.0.0','1.5.45',id,stage,async()=>new Response(envelope(prior)),publicKey)
 assert.equal(fs.readFileSync(app,'utf8'),'new-WatchDesk.exe')
 await assert.rejects(transaction(root,dir,raw,stage,async()=>{throw Error('startup')},publicKey),/startup/)
 assert.equal(fs.readFileSync(app,'utf8'),'new-WatchDesk.exe')
 const saved=await transaction(root,dir,raw,stage,async()=>{},publicKey)
 assert.equal(fs.readFileSync(app,'utf8'),'old-WatchDesk.exe')
 assert.equal(fs.readFileSync(path.join(saved,'WatchDesk.exe'),'utf8'),'new-WatchDesk.exe')
 assert.equal(fs.readFileSync(path.join(profile,'records'),'utf8'),'unchanged')
 assert.ok(fs.existsSync(backup))
})
test('rollback refuses forged or missing target files, changed backup indices and invalid target versions',async t=>{
 const {dir,root,backup,prior,id}=await pastVersion(t)
 const run=(v,raw)=>prepareRollback(dir,root,'2.0.0',v,id,path.join(dir,'manual'),async()=>new Response(raw),publicKey)
 await assert.rejects(run('2.0.0',envelope(prior)))
 await assert.rejects(run('1.5.45',Buffer.from('{}')))
 const exe=path.join(backup,'WatchDesk.exe')
 fs.writeFileSync(exe,'modified')
 const index=path.join(backup,'saved.json'),saved=JSON.parse(fs.readFileSync(index))
 saved['WatchDesk.exe']={size:8,sha:digest('modified')}
 fs.writeFileSync(index,JSON.stringify(saved))
 await assert.rejects(run('1.5.45',envelope(prior)))
 assert.equal(fs.readFileSync(path.join(root,'WatchDesk.exe'),'utf8'),'new-WatchDesk.exe')
})
test('backup cleanup protects latest rollback, pending, unrelated files and snapshots',async t=>{
 const {dir,backup,id}=await pastVersion(t)
 assert.throws(()=>removeBackup(dir,'2.0.0',id,publicKey))
 const other='backup-'+crypto.randomUUID(),copy=path.join(dir,other)
 fs.cpSync(backup,copy,{recursive:true})
 fs.utimesSync(path.join(copy,'saved.json'),1000,1000)
 fs.writeFileSync(path.join(copy,'user-note'),'keep')
 assert.throws(()=>removeBackup(dir,'2.0.0',other,publicKey))
 assert.equal(catalog(dir,'2.0.0',publicKey).invalid,1)
 fs.unlinkSync(path.join(copy,'user-note'))
 const pending=path.join(dir,'pending')
 fs.writeFileSync(pending,'active')
 assert.throws(()=>removeBackup(dir,'2.0.0',other,publicKey))
 fs.unlinkSync(pending)
 fs.mkdirSync(path.join(dir,'snapshots'))
 fs.writeFileSync(path.join(dir,'snapshots','test.dpapi'),'protected')
 removeBackup(dir,'2.0.0',other,publicKey)
 assert.ok(!fs.existsSync(copy)&&fs.existsSync(backup))
 assert.equal(fs.readFileSync(path.join(dir,'snapshots','test.dpapi'),'utf8'),'protected')
 for(let i=0;i<105;i++)logEvent(dir,'install','1.5.45','2.0.0')
 assert.equal(catalog(dir,'2.0.0',publicKey).history.length,100)
})
test('download progress includes resumed bytes and finishes with exact totals',async t=>{
 const {m,file}=fixture(t),b=fs.readFileSync(file+'lite'),states=[]
 fs.writeFileSync(file,b.subarray(0,7))
 await download(m,'lite',file,async()=>new Response(b.subarray(7),{status:206,headers:{'content-range':'bytes 7-'+(b.length-1)+'/'+b.length}}),false,(n,total)=>states.push([n,total]))
 assert.deepEqual(states[0],[7,b.length])
 assert.deepEqual(states.at(-1),[b.length,b.length])
})

test('OTA pinned HTTPS package mirror keeps Range, forbids redirects and falls back to GitHub',async()=>{
 const {packageResponse,failureCode}=require('../desktop/update')
 const seen=[],range={Range:'bytes=4-'}
 const result=await packageResponse('download/v1.5.48/file',range,async(url,opts)=>{
   assert.deepEqual(opts.headers,range)
   seen.push([String(url),opts.redirect])
   return new Response('test',{status:seen.length===1?503:206})
 },'https://mirror.example')
 assert.equal(result.status,206)
 assert.deepEqual(seen,[['https://mirror.example/download/v1.5.48/file','error'],['https://github.com/Zxykper/WatchDesk/releases/download/v1.5.48/file','manual']])
 await assert.rejects(packageResponse('file',{},fetch,'http://mirror.example'))
 assert.equal(failureCode({code:'ENOSPC'}),'disk')
 assert.equal(failureCode(Error('Corrupt update')),'verify')
 assert.equal(failureCode(Error('fetch failed')),'network')
})
