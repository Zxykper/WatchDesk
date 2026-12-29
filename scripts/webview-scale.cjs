// Simulate effective CSS scale in a fresh native WebView2. Does not change system DPI.
const {spawnSync}=require('node:child_process'),path=require('node:path')
const exe=path.resolve(process.argv[2]||'dist/WatchDesk/WatchDesk.exe')
for(const scale of [100,125,150,175,200])for(const safe of [false,true]){
 const result=spawnSync(exe,['--smoke-test',...(safe?['--safe-mode']:[])],{
   cwd:path.dirname(exe),windowsHide:true,timeout:40000,env:{...process.env,WD_TEST_SCALE:String(scale)}
 })
 console.log(scale+'%',safe?'native':'standard','exit',result.status)
 if(result.status!==0)process.exitCode=1
}
