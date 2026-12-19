// Run the standalone browser checks with their own isolated servers and contexts.
const {readdirSync}=require('node:fs')
const {spawnSync}=require('node:child_process')
const path=require('node:path')
const audits=readdirSync(__dirname).filter(f=>f.endsWith('-audit.cjs')).sort()
const failed=[]
for(const file of audits){
 console.log('\n'+file)
 const run=spawnSync(process.execPath,[path.join(__dirname,file)],{stdio:'inherit'})
 if(run.error)console.error(run.error.message)
 if(run.status!==0)failed.push(file)
}
console.log('UI '+(audits.length-failed.length)+'/'+audits.length,failed.join(', '))
if(failed.length||!audits.length)process.exitCode=1
