const test=require('node:test'),assert=require('node:assert/strict')
const {normalize,resolve,valid}=require('../src/appearance')
test('new and legacy appearance preferences',()=>{
 assert.equal(resolve({},false),'light')
 assert.equal(resolve({},true),'night')
 for(const theme of ['night','carbon','light']){
   const p={theme,up:'#123abc',down:'#456def'}
   assert.ok(valid(p))
   for(const dark of [true,false])assert.equal(resolve(p,dark),theme)
   assert.ok(valid({...p,...normalize(p)}))
   assert.ok(!valid({...p,mode:'schedule'}))
 }
})
test('local schedule including midnight, boundaries and invalid input',()=>{
 const p={mode:'schedule',darkTheme:'carbon'}
 const times=p=>[659,700,1859,1900,0].map(t=>resolve(p,false,new Date(2026,1,1,Math.floor(t/100),t%100)))
 assert.deepEqual(times(p),['carbon','light','light','carbon','carbon'])
 assert.deepEqual(times({...p,lightAt:'19:00',darkAt:'07:00'}),['light','carbon','carbon','light','light'])
 for(const lightAt of ['24:00','19:00','7:01'])assert.equal(normalize({...p,lightAt,darkAt:'19:00'}).lightAt,'07:00')
})
