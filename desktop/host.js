// The GUI owns stdin. Losing the parent must also stop live price streams.
const {server}=require('../server')
process.stdin.on('end',()=>process.exit(0))
process.stdin.on('error',()=>process.exit(1))
process.stdin.resume()
server.on('error',e=>{
 console.log(e.code==='EADDRINUSE'?'BUSY':'ERROR')
 process.exitCode=1
 process.stdin.unref()
})
server.listen(process.argv.includes('--test')?0:18765,'127.0.0.1',()=>{
 console.log('READY '+server.address().port)
})
