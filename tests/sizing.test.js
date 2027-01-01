const test=require('node:test'),assert=require('node:assert/strict')
const {calculate}=require('../src/sizing')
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

test('one-shot price checks ignore stale, future, disabled and invalid quotes',()=>{
 const {reached}=require('../src/sizing')
 const hit=(alert,price,time=100000)=>reached({alert,entry:100},{price,time},100000)
 assert.equal(hit('below',100),true)
 assert.equal(hit('above',101),true)
 assert.equal(hit('above',99),false)
 assert.equal(hit('below',0),false)
 assert.equal(hit('',100),false)
 assert.equal(hit('below',99,9999),false)
 assert.equal(hit('above',110,100001),false)
})

test('crypto budgets use fractional lot units and exact fee boundaries',()=>{
 const plan={capital:100,budget:10,entry:90000,stop:81000,target:108000,lot:1e-8,fee:1}
 const v=calculate(plan,true)
 assert.equal(v.qty,.001)
 assert.equal(v.amount,90)
 assert.equal(v.loss,10)
 assert.equal(v.gain,17)
 assert.throws(()=>calculate(plan))
 assert.throws(()=>calculate({...plan,lot:1e-9},true))
 const {account}=require('../src/journal')
 const entries=[{name:'BTCUSD',time:'2026-01-01T00:00',side:'buy',qty:1e-8,price:90000,fee:0,tag:'',note:''}]
 assert.equal(account(entries,false,true).positions[0].qty,1e-8)
 assert.throws(()=>account(entries,false))
})
