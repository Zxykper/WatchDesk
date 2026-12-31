// Run via desktop/release-ota.ps1. Signing key is supplied only on stdin.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {gzipSync}=require('node:zlib')
const {digest,manifest}=require('../desktop/update')
const revision=Number(process.argv[5]||0)
if(!Number.isInteger(revision)||revision<0||revision>99)throw Error('Invalid hotfix')
const version=require('../package.json').version+(revision?'.'+revision:'')
const [root,out,notes]=process.argv.slice(2)
const files=fs.readdirSync(root,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()).map(e=>
 path.relative(root,path.join(e.parentPath,e.name)).replaceAll('\\','/')).sort()
const m={product:'WatchDesk-win-x64-1',version,notes,files:[]}
const chunks=[]
for(const name of files){
 const bytes=fs.readFileSync(path.join(root,name))
 chunks.push(bytes)
 m.files.push({name,size:bytes.length,sha:digest(bytes)})
}
for(const type of ['lite','full']){
 const data=gzipSync(Buffer.concat(chunks.filter((_,i)=>type==='full'||files[i]!=='runtime/node.exe')))
 const name='WatchDesk-'+version+'-'+type+'.wdz'
 m[type]={size:data.length,sha:digest(data)}
 fs.writeFileSync(path.join(out,name),data)
 console.log(name,data.length)
}
const body=JSON.stringify(m)
const key=crypto.createPrivateKey({key:Buffer.from(fs.readFileSync(0,'utf8').trim(),'base64'),format:'der',type:'pkcs8'})
const signature=crypto.sign(null,Buffer.from(body),key).toString('base64')
const raw=Buffer.from(JSON.stringify({body,signature}))
manifest(raw)
fs.writeFileSync(path.join(out,'watchdesk-update.json'),raw)
console.log('Verified signed release',version,m.files.length,'files')
