const test=require('node:test'),assert=require('node:assert/strict')
const {calculate}=require('./sizing')
const p={capital:100000,budget:1000,entry:100,stop:98,target:106,lot:100,fee:0}
test('fixed expenses reduce both budgets before lot rounding',()=>{
 const a=calculate({...p,fee:10})
 assert.equal(a.qty,400)
 assert.equal(a.loss,810)
 assert.equal(a.gain,2390)
 assert.equal(a.ratio,2390/810)
 assert.equal(a.percent,40)
 assert.equal(calculate({...p,capital:10000,fee:1}).qty,0)
 assert.equal(calculate({...p,capital:10000,fee:1,lot:1}).qty,99)
})
test('decimal boundaries do not lose a lot',()=>{
 assert.equal(calculate({...p,entry:10.1,stop:9.8,target:11,budget:30}).qty,100)
 assert.equal(calculate({...p,entry:10.1,stop:9.8,target:11,budget:29.999999}).qty,0)
})
test('unfunded and invalid plans cannot produce positive sizing',()=>{
 for(const v of [{stop:100},{target:100},{stop:0},{lot:.5},{fee:-1},{budget:Infinity},{capital:0},{entry:100.0000001}])assert.throws(()=>calculate({...p,...v}))
 assert.equal(calculate({...p,fee:1000}).qty,0)
 assert.equal(calculate({...p,target:100.01,fee:100}).ratio,null)
})
test('both caps hold for varied prices, risk and lot steps',()=>{
 for(let i=1;i<300;i++){
   const v={...p,capital:1000+i*100,lot:i%3?1:100,budget:3*i,fee:i/10,stop:100-i/10}
   const s=calculate(v)
   assert.ok(s.amount+v.fee<=v.capital&&s.loss<=v.budget)
   assert.equal(s.qty%v.lot,0)
 }
})
