const test=require('node:test'),assert=require('node:assert/strict')
const {normalize,candles,board,history}=require('../src/crypto-feed')
test('spot directory excludes halted and derivative products',()=>{
 const spot={product_type:'SPOT',product_id:'BTC-USD',base_currency_id:'BTC',quote_currency_id:'USD',price:'12.51'}
 const result=normalize('coinbase',{products:[spot,{...spot,trading_disabled:true},{...spot,product_type:'FUTURE'}]})
 assert.equal(result.length,1)
 assert.equal(result[0].price,12.51)
 assert.equal(result[0].change,null)
 const btc=normalize('kraken',{X:{c:['11'],o:'10',v:[0,2],p:[0,10],h:[0,11],l:[0,9]}},{X:{status:'online',wsname:'XBT/USD'}})
 assert.equal(btc[0].base,'BTC')
 assert.equal(btc[0].amount,20)
})
test('weekend UTC 12h bars reject missing and malformed samples',()=>{
 const t=Date.UTC(2026,0,3),hour=3600000
 const raw=Array.from({length:12},(_,i)=>[(t+i*hour)/1000,1,5,2,4,3])
 const run=a=>candles('coinbase',a,720,60,t+12*hour)
 assert.deepEqual(run(raw.reverse()),[{t,date:'2026-01-03 00:00',o:2,h:5,l:1,c:4,v:36,count:12}])
 assert.deepEqual(run([...raw.slice(1),raw[1]]),[])
 raw[0][5]=null
 assert.deepEqual(run(raw),[])
})
test('untrusted symbols, venues and intervals rejected before upstream',async()=>{
 await assert.rejects(board('unknown'),RangeError)
 await assert.rejects(history('binance','../BTC',5),RangeError)
 await assert.rejects(history('coinbase','BTC-USD',7),RangeError)
})

test('native weekly candles are aligned to Monday rather than epoch Thursday',()=>{
 const t=Date.UTC(2026,0,5)
 assert.equal(candles('binance',[[t,1,3,1,2,50]],10080,10080,t+86400000)[0].t,t)
})
