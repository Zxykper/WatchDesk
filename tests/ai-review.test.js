const test=require('node:test'),assert=require('node:assert/strict')
require('../src/market')
const {reviewSnapshot,reviewCost}=require('../src/research')
test('review includes fixed daily indicators and only the last six crossings',()=>{
 const data=Array.from({length:130},(_,i)=>({date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),c:i%2?9:11,h:12,v:100}))
 const summary=reviewSnapshot({name:'600519.SH',title:'private',remote:true,stale:true,data},true)
 assert.match(summary,/600519.SH.*旧缓存/)
 assert.match(summary,/MA20 10/)
 assert.match(summary,/RSI14/)
 assert.match(summary,/成交量对比 1.00 倍/)
 assert.equal(summary.match(/金叉|死叉/g).length,6)
 assert.doesNotMatch(summary,/private|NaN|undefined/)
})
test('incomplete history does not produce fabricated signals or metadata',()=>{
 const data=[{date:'2025-01-07',c:2}]
 const summary=reviewSnapshot({name:'personal-file.csv',data},false)
 assert.match(summary,/历史不足/)
 assert.doesNotMatch(summary,/personal|MACD|RSI14|NaN/)
 assert.throws(()=>reviewSnapshot({data:[]},true))
 assert.throws(()=>reviewSnapshot({data:[{date:'private',c:3}]},true))
})
test('cost summary selects only the requested open position',()=>{
 const book={positions:[{name:'A',cost:40,qty:0},{name:'B',cost:25,qty:2}]}
 assert.equal(reviewCost(book,'A'),null)
 assert.equal(reviewCost(book,'B'),12.5)
 assert.equal(reviewCost(book,'C'),null)
})

test('drawdown follows chronological closes and excludes missing volume',()=>{
 const data=Array.from({length:20},(_,i)=>({date:'2026-01-'+String(i+1).padStart(2,'0'),c:[1,10,8,9,5][i]||12,v:i}))
 const summary=reviewSnapshot({data},true)
 assert.match(summary,/近 20 根最大回撤 -50.00%/)
 assert.match(summary,/回撤期放量下跌 2 [/] 2/)
 data[2].v=null
 assert.doesNotMatch(reviewSnapshot({data},false),/放量下跌/)
 assert.throws(()=>reviewSnapshot({data:data.reverse()},false))
})

test('first peak recovery remains visible after a second decline',()=>{
 const data=Array.from({length:20},(_,i)=>({date:'2026-01-'+String(i+1).padStart(2,'0'),c:[10,5,8,10,11][i]||9}))
 const snapshot=()=>reviewSnapshot({data},true)
 assert.match(snapshot(),/首次收复回撤前峰 2026-01-04/)
 assert.match(snapshot(),/末根相对回撤前峰 -10.00%/)
 data[3].c=data[4].c=9
 assert.match(snapshot(),/尚未收复/)
 data.forEach(b=>b.c=10)
 assert.doesNotMatch(snapshot(),/首次收复/)
})
