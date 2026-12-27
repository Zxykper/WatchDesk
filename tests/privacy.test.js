const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const read=f=>fs.readFileSync(require.resolve('../'+f),'utf8')
for(const [name,variable,end] of [['TERMS','terms','const disclaimer='],['DISCLAIMER','disclaimer','const sections='],['PRIVACY','sections','function read(']])
test(name+' published documents match both languages in the dialog',()=>{
 const sections=JSON.parse(read('src/privacy.js').split('const '+variable+'=')[1].split(end)[0].trim())
 let dict
 vm.runInNewContext(read('src/i18n-en.js'),{i18n:{start(d){dict=d}}})
 for(const english of [false,true]){
   const file=read('docs/'+name+(english?'.en':'')+'.md')
   assert.equal(file.match(/^## /gm).length,sections.length)
   for(const text of sections.flat())assert.ok(file.includes(english?dict[text]:text))
 }
})
test('privacy assets are served and included in desktop builds and installer cleanup',()=>{
 for(const asset of ['privacy.js','privacy.css']){
   for(const f of ['server.js','desktop/build.ps1','src/index.html','src/welcome.html'])assert.ok(read(f).includes(asset))
   assert.equal(read('desktop/Setup.nsi').split(asset).length,3)
 }
})
