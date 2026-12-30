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

test('trend score and batch use only 21 valid closes and public ticker data',()=>{
 const {reviewGroups,reviewDay}=require('../src/research')
 const reviewBatch=(list,cn)=>reviewDay(reviewGroups(list,cn),'2026-01-21','watch').rows
 const data=Array.from({length:21},(_,i)=>({date:'2026-01-'+String(i+1).padStart(2,'0'),c:i+1}))
 const stock={name:'MSFT',remote:true,title:'private',data}
 assert.equal(market.trendScore(data),100)
 assert.equal(market.trendScore(data.slice(1)),null)
 assert.equal(market.trendScore(data.slice().reverse()),0)
 const rows=reviewBatch([stock,stock,{...stock,name:'AA',stale:true},{...stock,name:'BAD DATA'},{...stock,name:'QQQ',remote:false}],false)
 assert.equal(rows.length,1)
 assert.match(rows[0],/^MSFT .*100$/)
 assert.doesNotMatch(rows[0],/private/)
 assert.deepEqual(reviewBatch([stock],true),[])
})
test('market brief isolates market, filters unknown tickers and mismatched dates',()=>{
 const {marketBrief}=require('../src/research')
 const day='2026-01-05',row={day,symbol:'SPY',change:0}
 const snapshot={day,stale:true,rows:[row,{...row,symbol:'private'},{...row,symbol:'QQQ',day:'2026-01-02'},{...row,symbol:'000001',rise:5,fall:3,flat:0}]}
 assert.match(marketBrief(snapshot,true),/5 [/] 3 [/] 0/)
 assert.doesNotMatch(marketBrief(snapshot,true),/SPY/)
 assert.match(marketBrief(snapshot,false),/旧缓存[\s\S]*SPY/)
 assert.doesNotMatch(marketBrief(snapshot,false),/private|000001|QQQ/)
 assert.equal(marketBrief({},false),'')
})

test('review groups split dates, preserve watch order and count excluded samples',()=>{
 const {reviewGroups,reviewDay}=require('../src/research')
 const stock=(name,c,month='01')=>({name,remote:true,data:Array.from({length:21},(_,i)=>({date:'2026-'+month+'-'+String(i+1).padStart(2,'0'),c:i===20?c:10}))})
 const groups=reviewGroups([stock('ABC',9),stock('XYZ',11),stock('FLAT',10),stock('OLD',20,'02'),{...stock('STALE',3),stale:true},stock('BAD',null)],false)
 assert.deepEqual([groups.total,groups.invalid,groups.stale],[6,1,1])
 for(const order of ['score','change','watch']){
   const {up,down,flat,rows}=reviewDay(groups,'2026-01-21',order)
   assert.deepEqual([up,down,flat,rows.length],[1,1,1,3])
   assert.equal(rows[0].split(' ')[0],order==='watch'?'ABC':'XYZ')
 }
 assert.equal(reviewDay(groups,'2026-02-21','watch').rows.length,1)
})
