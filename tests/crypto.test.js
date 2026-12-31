const test=require('node:test'),assert=require('node:assert/strict')
const {dollars,translated}=require('../src/crypto-feed')
test('one USD quote per asset, real FX and fallback without a dollar peg',()=>{
 const t={base:'BTC',quote:'USDT',id:'BTCUSDT',price:100,change:0,amount:500}
 const c={...t,quote:'USDC',id:'BTCUSDC'}
 const rates={USDT:{rate:.98,prior:1},USDC:{rate:1.01,prior:1}}
 const rows=dollars([c,t],rates)
 assert.equal(rows.length,1)
 assert.equal(rows[0].id,'BTCUSD')
 assert.equal(rows[0].price,98)
 assert.equal(dollars([t,c],{USDC:rates.USDC})[0].price,101)
 assert.deepEqual(dollars([t,c],{}),[])
 assert.deepEqual(translated([{t:1,o:2,h:4,l:1,c:3,v:7},{t:2}],[{t:1,c:.5}]),[{t:1,o:1,h:2,l:.5,c:1.5,v:7}])
})
test('USD wallets reject cross-exchange restores and fractional overprecision',()=>{
 const {validateTransfer,maxBuy}=require('../src/paper')
 const s={seed:100,spot:'binance',unit:'USD',orders:[],fills:[]}
 const validate=venue=>validateTransfer(s,false,venue,'watchdesk.paper.v1.USD')
 validate('crypto:binance')
 assert.throws(()=>validate('crypto:kraken'))
 assert.throws(()=>validate('us'))
 s.fills.push({name:'BTCUSD',qty:.000000001,price:50000})
 assert.throws(()=>validate('crypto:binance'))
 assert.equal(maxBuy(100000,1e-10,{rate:10,min:0,tax:0,spot:true},1e-8),9e7)
})
const {normalize,candles,board,history}=require('../src/crypto-feed')
test('spot directory excludes halted and derivative products',()=>{
 const spot={product_type:'SPOT',product_id:'BTC-USDC',base_currency_id:'BTC',quote_currency_id:'USDC',price:'12.51'}
 const result=normalize('coinbase',{products:[spot,{...spot,quote_currency_id:'USD'},{...spot,trading_disabled:true},{...spot,product_type:'FUTURE'}]})
 assert.equal(result.length,1)
 assert.equal(result[0].price,12.51)
 assert.equal(result[0].change,null)
 const btc=normalize('kraken',{X:{c:['11'],o:'10',v:[0,2],p:[0,10],h:[0,11],l:[0,9]}},{X:{status:'online',wsname:'XBT/USDT'}})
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
 await assert.rejects(history('coinbase','BTC-USDC',7),RangeError)
})

test('failed USDT candles fall back to USDC and convert using its own rate',async t=>{
 const now=Math.floor(Date.now()/300000)*300
 const products=['USDC','USDT'].map(q=>({product_type:'SPOT',product_id:'BTC-'+q,base_currency_id:'BTC',quote_currency_id:q,price:100}))
 t.mock.method(global,'fetch',async url=>{
   if(url.includes('BTC-USDT/candles'))return {ok:false,status:502}
   const k=url.includes('USDCUSD')?.99:1.01
   const result=url.includes('kraken')?{result:{fx:[[now,k,k,k,k,0,10]]}}:
     url.includes('BTC-USDC/candles')?[[now,98,102,99,100,8]]:{products}
   return {ok:true,json:async()=>result}
 })
 const data=await history('coinbase','BTCUSD',5)
 assert.equal(data.quote,'USDC')
 assert.equal(data.bars[0].c,99)
})
test('native weekly candles are aligned to Monday rather than epoch Thursday',()=>{
 const t=Date.UTC(2026,0,5)
 assert.equal(candles('binance',[[t,1,3,1,2,50]],10080,10080,t+86400000)[0].t,t)
})
