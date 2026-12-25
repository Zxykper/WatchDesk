const {test}=require('node:test')
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const net=require('node:net')
const path=require('node:path')
function launch(t,testMode){
 const p=spawn(process.execPath,[path.join(__dirname,'..','desktop','host.js'),...(testMode?['--test']:[])],{windowsHide:true})
 t.after(()=>{if(p.exitCode===null)p.kill()})
 p.stdout.setEncoding('utf8')
 return p
}
test('desktop host serves the workspace and exits when the window pipe closes',{timeout:10000},async t=>{
 const p=launch(t,true)
 const [message]=await once(p.stdout,'data')
 assert.match(message,/^READY \d+/)
 const root='http://127.0.0.1:'+Number(message.split(' ')[1])
 const html=await (await fetch(root)).text()
 assert.match(html,/watchdesk-ready/)
 for(const [,name] of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)){
   assert.equal((await fetch(root+'/'+name)).status,200,name)
 }
 for(const name of ['server.js','desktop/host.js','private/history-v2/us-AAPL.json','node.exe']){
   assert.equal((await fetch(root+'/'+name)).status,404)
 }
 const done=once(p,'exit')
 p.stdin.end()
 assert.equal((await done)[0],0)
})
test('desktop refuses to reuse a busy port',{timeout:10000},async t=>{
 const guard=net.createServer()
 guard.listen(18765,'127.0.0.1')
 try{await once(guard,'listening');t.after(()=>guard.close())}
 catch(e){if(e.code!=='EADDRINUSE')throw e}
 const p=launch(t,false)
 const done=once(p,'exit')
 assert.match((await once(p.stdout,'data'))[0],/^BUSY/)
 assert.equal((await done)[0],1)
})

test('installer and uninstaller include every bundled web runtime file',()=>{
 const read=file=>require('node:fs').readFileSync(path.join(__dirname,'..','desktop',file),'utf8')
 const build=read('build.ps1'),setup=read('Setup.nsi')
 const list=build.match(/foreach \(\$name in @\(([^)]+)\)/)
 assert.ok(list)
 assert.deepEqual([...list[1].matchAll(/'([^']+)'/g)].map(m=>m[1]).sort(),require('node:fs').readdirSync(path.join(__dirname,'..','src')).sort())
 for(const [,file] of list[1].matchAll(/'([^']+)'/g)){
   assert.ok(setup.includes('File "${APP}\\runtime\\src\\'+file+'"'),file)
   assert.ok(setup.includes('Delete "$INSTDIR\\runtime\\src\\'+file+'"'),file)
 }
})

test('setup offers a language choice and translates every message',()=>{
 const setup=require('node:fs').readFileSync(path.join(__dirname,'../desktop/Setup.nsi'),'utf8')
 assert.match(setup,/Function \.onInit[\s\S]*?MUI_LANGDLL_DISPLAY[\s\S]*?FunctionEnd/)
 const names=lang=>[...setup.matchAll(new RegExp('LangString (\\w+) \\$\\{LANG_'+lang+'\\}','g'))].map(m=>m[1])
 assert.ok(names('ENGLISH').length)
 assert.deepEqual(names('ENGLISH'),names('SIMPCHINESE'))
})

test('English chosen in setup applies to the first start and keeps an existing choice',()=>{
 const read=file=>require('node:fs').readFileSync(path.join(__dirname,'../desktop',file),'utf8')
 assert.match(read('Setup.nsi'),/LANG_ENGLISH\}\s+\$\{AndIfNot\} \$\{FileExists\} "\$LOCALAPPDATA\\WatchDesk\\language\.txt"/)
 const script=read('WatchDesk.cs').match(/if\(english\)await web\.AddScriptToExecuteOnDocumentCreatedAsync\("([^"]+)"\)/)[1]
 const run=saved=>{
   const localStorage={getItem:()=>saved,setItem:(key,value)=>{saved=key+'='+value}}
   Function('localStorage',script)(localStorage)
   return saved
 }
 assert.equal(run(null),'watchdesk.lang=en')
 assert.equal(run('zh'),'zh')
})
