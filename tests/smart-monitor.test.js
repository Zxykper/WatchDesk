const test=require('node:test'),assert=require('node:assert/strict')
require('../src/market')
const {smartTransition,smartTick,smartBar,linePrice}=require('../src/workspace')
const bars=Array.from({length:45},(_,i)=>({date:String(i),c:50+i*i,h:51+i*i,v:100}))
test('all selected indicators must agree, with no current volume in the reference mean',()=>{
 const c={tests:['macd','ma','rsi','volume','high'],factor:2}
 const data=[...bars,{date:'45',c:2075,h:2076,v:200}]
 assert.equal(smartBar(data,c).hit,true)
 assert.equal(smartBar(data,{...c,confirm:true}).hit,false)
 assert.equal(smartBar(data,{...c,down:true}).hit,false)
 assert.throws(()=>smartBar(bars.slice(-5),c))
 assert.throws(()=>smartBar([...bars,{c:2100}],c))
})
test('rapid alerts drop stale, duplicate and interrupted samples and allow reversal',()=>{
 const s={},now=Date.now()
 const tick=(price,age)=>smartTick({type:'rapid',threshold:2},s,{time:now-age,price})
 assert.equal(tick(70,92000),undefined)
 assert.equal(tick(95,40000),undefined)
 assert.equal(tick(100,9000),undefined)
 assert.match(tick(102,8000),/[+]2/)
 assert.equal(tick(91,8000),undefined)
 assert.equal(tick(104,6000),undefined)
 assert.match(tick(97,5000),/-3/)
})
test('line proximity triggers once per entry and catches crossings between quotes',()=>{
 const now=Date.now(),s={level:100}
 const tick=(price,i)=>smartTick({type:'line',threshold:.3},s,{time:now-5000+i,price})
 assert.equal(tick(99,1),undefined)
 assert.ok(tick(99.9,2))
 assert.equal(tick(100,3),undefined)
 assert.equal(tick(102,4),undefined)
 assert.ok(tick(98,5))
})
test('trend projection counts trading bars and rejects missing anchors',()=>{
 const line={tool:'trend',a:{date:'40',price:10},b:{date:'42',price:13}}
 assert.equal(linePrice(line,bars),16)
 assert.throws(()=>linePrice(line,bars.slice(-3)))
 assert.equal(linePrice({...line,tool:'flat'},[]),10)
})
test('resonance needs every period, starts silently and deduplicates within the same bars',()=>{
 const state={}
 const check=(hit,date)=>smartTransition(state,[{date,hit:true},{date:'D',hit}])
 assert.equal(check(true,'a'),false)
 assert.equal(check(false,'a'),false)
 assert.equal(check(true,'b'),true)
 assert.equal(check(false,'b'),false)
 assert.equal(check(true,'b'),false)
 assert.equal(check(false,'c'),false)
 assert.equal(check(true,'c'),true)
})
