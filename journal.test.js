const test=require('node:test'),assert=require('node:assert/strict')
const {account,summary,mark}=require('./journal')
const buy={name:'600519.SH',time:'2026-01-03T10:00',side:'buy',qty:100,price:10,fee:5,tag:'突破',note:''}
const sell={...buy,side:'sell',price:15,qty:50,time:'2026-02-03T10:00'}
test('cross-month partial sale uses weighted buy fees and deducts sell fees once',()=>{
 const {events,positions:[p]}=account([sell,buy,{...buy,price:12}],true)
 assert.equal(p.qty,150)
 assert.equal(p.cost,1657.5)
 assert.equal(events.at(-1).index,0)
 assert.deepEqual(summary(events.slice(-1)),{profit:192.5,fees:5,rate:192.5/552.5,wins:1,sales:1})
 assert.equal(mark(p,{date:'2026-02-02',c:18}),null)
 assert.equal(mark(p,{date:'2026-02-03',c:18}),1042.5)
})
test('same minute trades preserve order and cannot sell unavailable shares',()=>{
 assert.throws(()=>account([sell],true),/不足/)
 assert.throws(()=>account([buy,{...sell,qty:101}],true),/不足/)
 const b={...buy,name:'AAPL',qty:.3}
 const s={...b,side:'sell',qty:.1,price:7}
 assert.throws(()=>account([s,b],false))
 const book=account([b,s,{...s,qty:.2}],false)
 assert.equal(book.positions.length,0)
 assert.equal(summary(book.events).wins,0)
})
test('invalid quantities, dates, fees and cross-market symbols are rejected',()=>{
 for(const field of [{qty:0},{qty:.5},{price:Infinity},{fee:-1},{name:'AAPL'},{name:'600519.BJ'},{time:'2026-02-30T10:00'}])assert.throws(()=>account([{...buy,...field}],true))
 assert.throws(()=>account([buy],false))
 assert.equal(summary([buy]).rate,null)
})
