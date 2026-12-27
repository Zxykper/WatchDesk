// Test the production HTTPS path without taking the machine offline.
// Usage: node scripts/ota-network-test.cjs 1.5.44 [path-to-older-update.js]
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const client=require(process.argv[3]?path.resolve(process.argv[3]):'../desktop/update')
async function run(){
 const version=process.argv[2]
 client.version(version)
 const r=await client.request('https://github.com/Zxykper/WatchDesk/releases/download/v'+version+'/watchdesk-update.json')
 assert.equal(r.status,200)
 const m=client.manifest(Buffer.from(await r.arrayBuffer()))
 assert.equal(m.version,version)
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wd-resume-'))
 try{
   const file=path.join(dir,'lite.part'),cut=new AbortController()
   let offset=0,range,received=0
   const get=async(url,options)=>{
     const res=await fetch(url,{...options,signal:AbortSignal.any([options.signal,cut.signal])})
     if(res.status===200){
       const reader=res.body.getReader()
       return new Response(new ReadableStream({
         async pull(controller){
           if(fs.existsSync(file)&&fs.statSync(file).size>=65536){
             cut.abort()
             controller.error(Error('interrupted'))
             return
           }
           const {value,done}=await reader.read()
           if(done)controller.close()
           else controller.enqueue(value)
         }
       }))
     }
     return res
   }
   await assert.rejects(client.download(m,'lite',file,get),/interrupted/)
   offset=fs.statSync(file).size
   assert.ok(offset>0&&offset<m.lite.size)
   await client.download(m,'lite',file,async(url,options)=>{
     const res=await fetch(url,options)
     if(res.status===206){
       range=res.headers.get('content-range')
       assert.equal(options.headers.Range,'bytes='+offset+'-')
       return new Response(res.body.pipeThrough(new TransformStream({transform(b,c){received+=b.length;c.enqueue(b)}})),{status:206,headers:res.headers})
     }
     return res
   })
   assert.equal(client.digest(fs.readFileSync(file)),m.lite.sha)
   console.log({version,offset,range,received,total:m.lite.size})
   assert.equal(received,m.lite.size-offset)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
