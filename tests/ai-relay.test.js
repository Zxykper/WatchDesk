const test=require('node:test')
const assert=require('node:assert/strict')
const {server}=require('../server')
const {PassThrough}=require('node:stream')

test('custom AI relay restricts destinations and returns only model data',async t=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>server.close())
 const origin='http://127.0.0.1:'+server.address().port
 const endpoint='https://relay.example/v1/chat/completions'
 const headers={Origin:origin,'x-watchdesk-action':'ai',Authorization:'Bearer dummy-test-key','Content-Type':'application/json'}
 const call=(extra={},h=headers)=>fetch(origin+'/api/ai',{method:'POST',headers:h,body:JSON.stringify({endpoint,action:'models',...extra})})
 assert.equal((await call({},{...headers,Origin:'https://other.example'})).status,403)
 assert.equal((await call({endpoint:'http://relay.example/v1/chat/completions'})).status,400)
 let address='127.0.0.1'
 t.mock.method(require('node:dns').promises,'lookup',async()=>({address,family:4}))
 assert.equal((await call()).status,403)
 address='8.8.8.8'
 let status=200,reply={data:[{id:'demo'}]},path
 t.mock.method(require('node:https'),'request',(url,opts,cb)=>{
   path=url.pathname
   const out=new PassThrough()
   out.resume()
   out.on('finish',()=>{
     const stream=new PassThrough()
     stream.statusCode=status
     cb(stream)
     stream.end(JSON.stringify(reply))
   })
   return out
 })
 assert.deepEqual(await (await call()).json(),{models:['demo']})
 assert.equal(path,'/v1/models')
 reply={choices:[{message:{content:'OK'}}],extra:'discard'}
 const chat={action:'chat',body:{model:'demo',messages:[{role:'user',content:'test'}]}}
 assert.deepEqual(await (await call(chat)).json(),{choices:reply.choices})
 assert.equal(path,'/v1/chat/completions')
 status=401
 reply={error:'dummy-test-key'}
 assert.deepEqual(await (await call()).json(),{reason:''})
 status=307
 assert.deepEqual(await (await call()).json(),{reason:'redirect'})
})
