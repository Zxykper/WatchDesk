// Use two local signed release directories. Never modify the installed application.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
async function run(){
 const [before,after]=process.argv.slice(2).map(s=>path.resolve(s))
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wd-roundtrip-'))
 try{
   const root=path.join(dir,'app'),work=path.join(dir,'ota')
   fs.mkdirSync(work)
   fs.cpSync(path.join(before,'WatchDesk'),root,{recursive:true})
   const updater=folder=>require(path.join(folder,'WatchDesk/runtime/desktop/update.js'))
   const old=updater(before),next=updater(after)
   function read(folder){
     const raw=fs.readFileSync(path.join(folder,'watchdesk-update.json'))
     const m=old.manifest(raw)
     fs.writeFileSync(path.join(work,old.digest(raw)+'.json'),raw)
     return {raw,m}
   }
   const a=read(before),b=read(after)
   assert(old.version(a.m.version)<old.version(b.m.version))
   const probe=m=>async()=>{
     for(const f of m.files)assert.equal(old.digest(fs.readFileSync(path.join(root,f.name))),f.sha,f.name)
     const child=spawnSync(path.join(root,'WatchDesk.exe'),['--smoke-test'],{cwd:root,timeout:50000,windowsHide:true})
     assert.equal(child.status,0,String(child.stderr))
     console.log(m.version,m.files.length,'files verified, WebView2 started')
   }
   const stage=path.join(work,'stage-up')
   old.unpack(b.m,'lite',path.join(after,'WatchDesk-'+b.m.version+'-lite.wdz'),stage,root)
   await old.transaction(root,work,b.raw,stage,probe(b.m))
   const entry=next.catalog(work,b.m.version).backups.find(e=>e.from===a.m.version)
   assert(entry?.protect&&entry.older)
   assert.throws(()=>next.removeBackup(work,b.m.version,entry.id))
   const down=path.join(work,'stage-down')
   const rev=await next.prepareRollback(work,root,b.m.version,a.m.version,entry.id,down,async()=>{throw Error('Missing signed manifest')})
   await next.transaction(root,work,rev.raw,down,probe(a.m))
   console.log('Signed upgrade, backup protection and manual rollback passed')
 }finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:300})}
}
run().catch(e=>{console.error(e);process.exitCode=1})
