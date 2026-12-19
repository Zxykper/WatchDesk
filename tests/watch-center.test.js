const test=require('node:test'),assert=require('node:assert/strict')
const {centerRow,centerCompare}=require('../src/workspace')
test('watch center uses dated daily fields and a fresh snapshot for change',()=>{
 const item={name:'A',data:Array.from({length:6},(_,i)=>({c:10+i,v:i===5?200:100,turn:0,amount:500}))}
 const tick={time:10000,price:12,prev:10}
 const live=centerRow(item,tick,10000)
 assert.equal(live.price,12)
 assert.equal(live.ratio,2)
 assert.equal(live.five,50)
 assert.equal(live.turn,0)
 assert.equal(live.amount,500)
 assert.equal(centerRow(item,tick,100001).price,15)
 assert.equal(centerRow({data:[{c:1}]},null,0).ratio,null)
})
test('multi-key ordering uses the next key for ties and always puts missing values last',()=>{
 const rows=[{price:null},{price:1,move:3},{price:2,move:2},{price:1,move:-1}]
 for(const dir of [-1,1]){
   const sorted=rows.slice().sort((a,b)=>centerCompare(a,b,[['price',dir],['move',-1]]))
   assert.equal(sorted.at(-1).price,null)
   assert.deepEqual(sorted.filter(r=>r.price===1).map(r=>r.move),[3,-1])
 }
})
