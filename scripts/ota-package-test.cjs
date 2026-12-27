// Exercise the signed artifacts on Windows without opening the user's WebView2 profile.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const {digest,manifest,unpack,transaction}=require('../desktop/update')
async function run(){
 const release=path.resolve(process.argv[2])
 const raw=fs.readFileSync(path.join(release,'watchdesk-update.json'))
 const m=manifest(raw)
 assert.equal(m.version,require('../package.json').version)
 for(const type of ['lite','full']){
   const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wd-ota-smoke-'))
   try{
     const app=path.join(dir,'app'),stage=path.join(dir,'stage')
     fs.cpSync(path.join(release,'WatchDesk'),app,{recursive:true})
     const changed=['WatchDesk.exe','runtime/desktop/update.js','runtime/src/index.html']
     if(type==='full')changed.push('runtime/node.exe')
     for(const name of changed)fs.writeFileSync(path.join(app,name),'old fixture')
     const pkg=path.join(release,'WatchDesk-'+m.version+'-'+type+'.wdz')
     unpack(m,type,pkg,stage,app)
     const probe=async()=>{
       for(const f of m.files)assert.equal(digest(fs.readFileSync(path.join(app,f.name))),f.sha,f.name)
       const child=spawnSync(path.join(app,'WatchDesk.exe'),['--smoke-test'],{cwd:app,timeout:50000,windowsHide:true})
       assert.equal(child.status,0,String(child.stderr))
     }
     await assert.rejects(transaction(app,dir,raw,stage,async()=>{
       await probe()
       throw Error('forced failure after smoke')
     }),/forced failure after smoke/)
     for(const name of changed)assert.equal(fs.readFileSync(path.join(app,name),'utf8'),'old fixture')
     await transaction(app,dir,raw,stage,probe)
     console.log(type,'verified signed files, desktop startup and rollback')
   }finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:300})}
 }
}
run().catch(e=>{console.error(e);process.exitCode=1})
