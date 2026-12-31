const test=require('node:test')
const assert=require('node:assert/strict')
const http=require('node:http')
const path=require('node:path')
const {spawn}=require('node:child_process')

// Public mode is read from the environment at start, so it runs in its own process on a free port.
test('public mode rejects malformed and foreign origins without stopping',async t=>{
 const child=spawn(process.execPath,[path.join(__dirname,'../server.js')],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','ignore']})
 t.after(()=>child.kill())
 const port=await new Promise((resolve,reject)=>{
   child.once('exit',()=>reject(Error('server stopped before listening')))
   let output=''
   child.stdout.on('data',data=>{
     output+=data
     const match=output.match(/127\.0\.0\.1:(\d+)/)
     if(match)resolve(+match[1])
   })
 })
 const host='desk.example'
 const status=(headers,path='/')=>new Promise((resolve,reject)=>{
   http.get({port,host:'127.0.0.1',path,agent:false,timeout:5000,headers:{Host:host,...headers}},res=>{res.resume();resolve(res.statusCode)}).on('error',reject)
 })
 for(const origin of ['null','not a url','https://','https://other.example'])assert.equal(await status({Origin:origin}),403,origin)
 assert.equal(await status({Origin:'https://'+host}),200)
 assert.equal(await status({}),200)
 for(const route of ['/about','/privacy','/terms'])assert.equal(await status({'Sec-Fetch-Site':'cross-site'},route),200)
 assert.equal(await status({'Sec-Fetch-Site':'cross-site'},'/api/version'),403)
 assert.equal(await status({},'/?market=crypto'),200)
 assert.equal(await status({},'/api/crypto/board?venue=unknown'),400)
 assert.equal(await status({Origin:'https://other.example'},'/api/crypto/bars?venue=kraken'),403)
 assert.equal(await status({},'/crypto-feed.js'),404)
 assert.equal(child.exitCode,null)
})
