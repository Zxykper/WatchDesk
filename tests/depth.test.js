const test=require('node:test')
const assert=require('node:assert/strict')
const {depth,levels}=require('../src/crypto-feed')
test('USD order books retain quantities and reject crossed, invalid and unordered levels',()=>{
 const book=levels({bids:[[100,2]],asks:[[102,1]]},.99)
 assert.deepEqual(book.bids,[{price:99,size:2}])
 assert.ok(Math.abs(book.spread-1.98)<1e-10)
 for(const bids of [[],[[105,1]],[[99,0]],[[99,1],[100,1]]])assert.throws(()=>levels({bids,asks:[[101,2]]}))
})
test('concurrent USD book requests share depth and use Bitstamp when Kraken fails',async t=>{
 const timestamp=Math.floor(Date.now()/300000)*300
 let calls=0
 t.mock.method(global,'fetch',async url=>{
   if(url.includes('kraken'))return {ok:false,status:502}
   if(url.includes('/book?'))calls++
   const result=url.includes('bitstamp')?{data:{pair:url.includes('usdc')?'USDC/USD':'USDT/USD',ohlc:[{timestamp,open:.99,high:.99,low:.99,close:.99,volume:10}]}}:
     url.includes('/book?')?{bids:[[100,2]],asks:[[102,3]]}:{products:[{product_type:'SPOT',product_id:'BTC-USDT',base_currency_id:'BTC',quote_currency_id:'USDT',price:100}]}
   return {ok:true,json:async()=>result}
 })
 const [a,b]=await Promise.all([depth('coinbase','BTCUSD'),depth('coinbase','BTCUSD')])
 assert.equal(calls,1)
 assert.equal(a.book.bids[0].price,99)
 assert.deepEqual(a,b)
})
test('missing US quotes are never synthesized from last trade',async t=>{
 t.mock.method(global,'fetch',async()=>({ok:true,json:async()=>({data:{symbol:'AAPL',primaryData:{lastSalePrice:'100',bidPrice:'N/A'}}})}))
 assert.equal((await depth('us','AAPL')).book,null)
 await assert.rejects(depth('us','../'),RangeError)
})

test('stale and anomalous short-term FX rates fail closed',()=>{
 const {safeFX}=require('../src/crypto-feed')
 const t=Date.now(),prev={t:t-300000,c:.99}
 assert.ok(safeFX([prev,{t,c:.98}],5))
 assert.ok(!safeFX([prev,{t,c:8}],5))
 assert.ok(!safeFX([prev],5))
})

test('capitalization rejects ambiguous symbols and stale crypto records',async t=>{
 const {capitalization}=require('../src/crypto-feed')
 const row=(symbol,id,age=0)=>({symbol,id,last_updated:new Date(Date.now()-age).toISOString(),quotes:{USD:{market_cap:123456,price:2}}})
 t.mock.method(global,'fetch',async url=>({ok:true,json:async()=>url.includes('nasdaq')?
   {data:{symbol:'MSFT',summaryData:{MarketCap:{value:'1,200,000'}}}}:
   [row('ABC','one'),row('ABC','two'),row('SOL','sol-solana'),row('SOL','wrapper'),row('OLD','old',7200000)]}))
 assert.equal((await capitalization('binance','ABCUSD')).value,null)
 assert.equal((await capitalization('binance','OLDUSD')).value,null)
 assert.equal((await capitalization('binance','SOLUSD')).value,123456)
 assert.equal((await capitalization('us','MSFT')).value,1200000)
 await assert.rejects(capitalization('us','WRONG'),/symbol/)
 await assert.rejects(capitalization('us','../'),RangeError)
})
