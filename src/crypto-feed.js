// Public spot feeds. Resolve every instrument against an exchange directory before constructing URLs.
const venues=['binance','coinbase','kraken']
const periods=[1,5,15,30,60,240,720,1440,10080]
const cache=new Map(),pending=new Map()
let busy=0
const bin='https://data-api.binance.vision/api/v3/',kr='https://api.kraken.com/0/public/'
const coin='https://api.coinbase.com/api/v3/brokerage/market/products'
async function read(url){
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!r.ok)throw Error('upstream '+r.status)
 const d=await r.json()
 if(d.error?.length)throw Error('feed error')
 return d.result||d
}
async function shared(key,ttl,load){
 const hit=cache.get(key)
 if(hit&&hit.expires>Date.now()&&(!hit.value?.validUntil||hit.value.validUntil>Date.now())){
   if(hit.failed)throw Error('cooldown')
   return hit.value
 }
 if(pending.has(key))return pending.get(key)
 if(busy>=16)throw Error('busy')
 busy++
 const job=Promise.resolve().then(load).then(value=>{
   cache.set(key,{expires:Date.now()+ttl,value})
   return value
 }).catch(e=>{cache.set(key,{expires:Date.now()+5000,failed:true});throw e}).finally(()=>{
   busy--;pending.delete(key)
   while(cache.size>220)cache.delete(cache.keys().next().value)
 })
 pending.set(key,job)
 return job
}
const valid=s=>typeof s==='string'&&/^[\p{L}\p{N}._-]{1,40}$/u.test(s)
function normalize(venue,source,directory){
 const rows=[]
 function add(id,base,quote,price,change,volume,amount,high,low,time){
   if(!['USDT','USDC'].includes(quote)||![id,base,quote].every(valid)||!(+price>0&&Number.isFinite(+price)))return
   if(+low>0&&+high>0&&(+price<+low||+price>+high))return
   rows.push({id,base,quote,price:+price,change:Number.isFinite(+change)&&change!=null?+change:null,
     volume:+volume||0,amount:+amount||0,high:+high||null,low:+low||null,time:+time||null})
 }
 if(venue==='binance'){
   const active=new Map(directory.symbols.filter(s=>s.status==='TRADING'&&s.isSpotTradingAllowed).map(s=>[s.symbol,s]))
   for(const r of source){
     const s=active.get(r.symbol)
     if(s)add(s.symbol,s.baseAsset,s.quoteAsset,r.lastPrice,r.priceChangePercent,r.volume,r.quoteVolume,r.highPrice,r.lowPrice,r.closeTime)
   }
 }else if(venue==='coinbase'){
   for(const s of source.products)if(s.product_type==='SPOT'&&!s.is_disabled&&!s.trading_disabled)
     add(s.product_id,s.base_currency_id,s.quote_currency_id,s.price,s.price_percentage_change_24h,s.volume_24h,s.approximate_quote_24h_volume)
 }else{
   for(const [id,s] of Object.entries(directory)){
     const r=source[id]
     if(!r||s.status!=='online'||!s.wsname)continue
     const [base,quote]=s.wsname.split('/')
     add(id,base==='XBT'?'BTC':base,quote==='XBT'?'BTC':quote,r.c[0],+r.o>0?(+r.c[0]/r.o-1)*100:null,r.v[1],+r.v[1]*r.p[1],r.h[1],r.l[1])
   }
 }
 return rows
}
// Kraken quotes both stablecoins against fiat USD. Share the same FX series across venues.
// A sudden conversion jump requires an independent feed before using it.
function safeFX(series,minutes){
 if(!series.length)return false
 if(minutes!==5)return true
 const last=series.at(-1),before=series.at(-2)
 return Date.now()-last.t<300000&&(!before||last.t-before.t!==300000||Math.abs(last.c/before.c-1)<=.2)
}
async function fxSeries(unit,minutes){
 const step=minutes===720?240:minutes===10080?1440:minutes
 return shared('fx:'+unit+':'+minutes,minutes===5?15000:20000,async()=>{
   let series
   try{
   const raw=await read(kr+'OHLC?pair='+unit+'USD&interval='+step)
   const data=Object.values(raw).find(Array.isArray)
   series=candles('kraken',data.map(x=>[...x.slice(0,5),x[6]]),minutes,step)
   if(!safeFX(series,minutes))throw Error('stale FX')
   series.source='Kraken'
   }catch{
     const interval=minutes===10080?1440:minutes===720?360:minutes
     const raw=await read('https://www.bitstamp.net/api/v2/ohlc/'+unit.toLowerCase()+'usd/?step='+interval*60+'&limit=1000')
     if(raw.data?.pair!==unit+'/USD')throw Error('FX pair')
     series=candles('kraken',raw.data.ohlc.map(x=>[x.timestamp,x.open,x.high,x.low,x.close,x.volume]),minutes,interval)
     if(!safeFX(series,minutes))throw Error('missing FX')
     series.source='Bitstamp'
   }
   if(minutes===5&&series.length)series.validUntil=series.at(-1).t+300000
   return series
 })
}
async function fxQuote(unit){
 const bars=await fxSeries(unit,5),last=bars.at(-1)
 if(!last||Date.now()-last.t>=300000)throw Error('stale FX')
 return {rate:last.c,source:bars.source,open:bars.find(b=>b.t===Math.floor(last.t/86400000)*86400000)?.o,prior:bars.find(b=>b.t===last.t-86400000)?.c,expires:last.t+300000}
}
function dollars(rows,rates,venue){
 const selected=new Map()
 for(const r of rows){
   const fx=rates[r.quote]
   if(!(fx?.rate>0)||!Number.isFinite(fx.rate)||selected.get(r.base)?.sourceQuote==='USDT')continue
   const prior=venue==='kraken'?fx.open:fx.prior
   const price=r.price*fx.rate
   if(!Number.isFinite(price)||price<=0)continue
   selected.set(r.base,{...r,id:r.base+'USD',sourceId:r.id,sourceQuote:r.quote,quote:'USD',rate:fx.rate,fxSource:fx.source,expires:fx.expires,
     price,amount:r.amount*fx.rate,high:null,low:null,
     change:r.change!=null&&prior>0?((1+r.change/100)*fx.rate/prior-1)*100:null})
 }
 return [...selected.values()]
}
function translated(bars,fx){
 const rates=new Map(fx.map(b=>[b.t,b.c]))
 return bars.filter(b=>rates.has(b.t)).map(b=>{
   const k=rates.get(b.t)
   return {...b,o:b.o*k,h:b.h*k,l:b.l*k,c:b.c*k}
 })
}
async function board(venue){
 if(!venues.includes(venue))throw RangeError()
 return shared(venue,15000,async()=>{
   const [source,directory,usdt,usdc]=await Promise.all([
     read(venue==='binance'?bin+'ticker/24hr':venue==='coinbase'?coin+'?limit=1000&product_type=SPOT':kr+'Ticker'),
     venue==='coinbase'?null:shared('dir:'+venue,3600000,()=>read(venue==='binance'?bin+'exchangeInfo?permissions=SPOT&showPermissionSets=false':kr+'AssetPairs')),
     fxQuote('USDT').catch(()=>null),fxQuote('USDC').catch(()=>null)
   ])
   if(venue==='coinbase'){
     let next=source.pagination?.next_cursor
     for(let n=0;next&&n<10;n++){
       const more=await read(coin+'?limit=1000&product_type=SPOT&cursor='+encodeURIComponent(next))
       source.products.push(...more.products)
       next=more.pagination?.next_cursor
     }
   }
   const instruments=normalize(venue,source,directory)
   const rows=dollars(instruments,{USDT:usdt,USDC:usdc},venue)
   const reserve=new Map(instruments.filter(r=>r.quote==='USDC').map(r=>[r.base,r.id]))
   for(const r of rows)if(r.sourceQuote==='USDT'&&reserve.has(r.base))r.reserve=reserve.get(r.base)
   if(!rows.length)throw Error('empty')
   return {venue,rows,received:Date.now(),validUntil:Math.min(...rows.map(r=>r.expires))}
 })
}
function candles(venue,raw,minutes,step,now=Date.now()){
 const data=new Map(),out=[]
 for(const row of raw){
   const [time,o,h,l,c,v]=venue==='coinbase'?[row[0],row[3],row[2],row[1],row[4],row[5]]:row
   const t=+time*(venue==='binance'?1:1000)
   if([time,o,h,l,c,v].some(x=>x==null||x==='')||(t-(step===10080?4*86400000:0))%(step*60000)!==0||![t,+o,+h,+l,+c,+v].every(Number.isFinite)||t<1||t>now||+l<=0||+l>Math.min(o,c)||+h<Math.max(o,c)||+v<0)continue
   data.set(t,{t,o:+o,h:+h,l:+l,c:+c,v:+v})
 }
 const span=minutes*60000,offset=minutes===10080?4*86400000:0
 for(const b of [...data.values()].sort((a,b)=>a.t-b.t)){
   const t=Math.floor((b.t-offset)/span)*span+offset,prev=out.at(-1)
   if(prev?.t===t){
     prev.h=Math.max(prev.h,b.h);prev.l=Math.min(prev.l,b.l);prev.c=b.c;prev.v+=b.v;prev.count++
   }else out.push({...b,t,date:new Date(t).toISOString().slice(0,minutes>=1440?10:16).replace('T',' '),count:1})
 }
 return out.filter(b=>b.count===Math.ceil(Math.min(span,now-b.t)/(step*60000))).slice(-360)
}
async function history(venue,id,minutes){
 if(!valid(id)||!periods.includes(minutes))throw RangeError()
 const listing=await board(venue)
 const row=listing.rows.find(r=>r.id===id)
 if(!row)throw RangeError()
 try{return await series(venue,id,minutes,row,row.sourceId,row.sourceQuote)}
 catch(error){
   if(!row.reserve)throw error
   return series(venue,id,minutes,row,row.reserve,'USDC')
 }
}
function series(venue,id,minutes,row,instrument,quote){
 return shared(venue+':'+row.sourceId+':'+instrument+':'+minutes,20000,async()=>{
   let data,step=minutes
   const symbol=encodeURIComponent(instrument)
   if(venue==='binance'){
     const interval=['1m','5m','15m','30m','1h','4h','12h','1d','1w'][periods.indexOf(minutes)]
     data=await read(bin+'klines?symbol='+symbol+'&interval='+interval+'&limit=360')
   }else if(venue==='coinbase'){
     if(minutes===30)step=15
     if(minutes===240||minutes===720)step=60
     if(minutes===10080)step=1440
     data=await read('https://api.exchange.coinbase.com/products/'+symbol+'/candles?granularity='+step*60)
   }else{
     if(minutes===720)step=240
     if(minutes===10080)step=1440
     const r=await read(kr+'OHLC?pair='+symbol+'&interval='+step)
     data=Object.values(r).find(Array.isArray).map(x=>[...x.slice(0,5),x[6]])
   }
   const fx=await fxSeries(quote,minutes),bars=translated(candles(venue,data,minutes,step),fx)
   if(!bars.length)throw Error('empty')
   return {venue,id,sourceId:row.sourceId,instrument,quote,fxSource:fx.source,minutes,bars,received:Date.now()}
 })
}
function levels(raw,rate=1){
 function side(items,sign){
   const out=[]
   for(const [p,q] of items.slice(0,5)){
     const price=Number(p)*rate,size=q==null?null:Number(q)
     if(!Number.isFinite(price)||price<=0||size!=null&&(!Number.isFinite(size)||size<=0))throw Error('bad level')
     if(out.length&&sign*(price-out.at(-1).price)<=0)throw Error('bad order')
     out.push({price,size})
   }
   return out
 }
 const bids=side(raw.bids,-1),asks=side(raw.asks,1)
 if(!bids.length||!asks.length||asks[0].price<bids[0].price)throw Error('crossed book')
 return {bids,asks,spread:asks[0].price-bids[0].price}
}
// Market-wide reference figures, never inputs to trade matching or studies.
async function capitalization(venue,id){
 if(!valid(id))throw RangeError()
 if(venue==='us'){
   if(!/^[A-Z][A-Z0-9]{0,8}(-[A-Z]{1,2})?$/.test(id))throw RangeError()
   return shared('cap:us:'+id,300000,async()=>{
     const {data}=await read('https://api.nasdaq.com/api/quote/'+id+'/summary?assetclass=stocks')
     if(data?.symbol!==id)throw Error('symbol')
     const value=Number(String(data.summaryData?.MarketCap?.value).replace(/[$,]/g,''))
     return {id,venue,source:'Nasdaq',value:Number.isFinite(value)&&value>0?value:null,at:Date.now()}
   })
 }
 if(!venues.includes(venue)||!id.endsWith('USD'))throw RangeError()
 const base=id.slice(0,-3)
 const directory=await shared('caps:spot',300000,async()=>{
   const bySymbol=new Map()
   for(const r of await read('https://api.coinpaprika.com/v1/tickers')){
     const usd=r.quotes?.USD
     if(!r.symbol||!(usd?.market_cap>0&&usd.price>0))continue
     if(!bySymbol.has(r.symbol))bySymbol.set(r.symbol,[])
     bySymbol.get(r.symbol).push({slug:r.id,value:usd.market_cap,price:usd.price,at:Date.parse(r.last_updated)})
   }
   return bySymbol
 })
 const rows=directory.get(base)||[]
 const known={BTC:'btc-bitcoin',ETH:'eth-ethereum',SOL:'sol-solana',HYPE:'hype-hyperliquid',BNB:'bnb-binance-coin',XRP:'xrp-xrp'}
 const r=known[base]?rows.find(x=>x.slug===known[base]):rows.length===1?rows[0]:null
 if(!r||!(Math.abs(Date.now()-r.at)<3600000))return {id,venue,value:null}
 return {id,venue,source:'CoinPaprika',...r}
}
async function depth(venue,id){
 if(!valid(id))throw RangeError()
 if(venue==='us'){
   if(!/^[A-Z][A-Z0-9]{0,8}(?:-[A-Z]{1,2})?$/.test(id))throw RangeError()
   return shared('usbook:'+id,15000,async()=>{
     const r=await read('https://api.nasdaq.com/api/quote/'+id+'/info?assetclass=stocks')
     if(r.data?.symbol!==id)throw Error('symbol')
     const d=r.data.primaryData
     const num=x=>Number(String(x).replace(/[$,]/g,''))
     const side=k=>[[num(d[k+'Price']),num(d[k+'Size'])||null]]
     const book=num(d.bidPrice)>0&&num(d.askPrice)>0?levels({bids:side('bid'),asks:side('ask')}):null
     return {id,venue,book,source:'Nasdaq',delayed:!d.isRealTime,received:Date.now()}
   })
 }
 const row=(await board(venue)).rows.find(r=>r.id===id)
 if(!row)throw RangeError()
 return shared('book:'+venue+':'+row.sourceId,4000,async()=>{
   const symbol=encodeURIComponent(row.sourceId)
   let raw
   if(venue==='binance')raw=await read(bin+'depth?symbol='+symbol+'&limit=5')
   else if(venue==='coinbase')raw=await read('https://api.exchange.coinbase.com/products/'+symbol+'/book?level=2')
   else raw=Object.values(await read(kr+'Depth?pair='+symbol+'&count=5'))[0]
   if(Date.now()>=row.expires)throw Error('expired rate')
   return {id,venue,source:venue+' · '+row.sourceQuote,book:levels(raw,row.rate),received:Date.now(),validUntil:row.expires}
 })
}
module.exports={capitalization,safeFX,board,history,normalize,candles,dollars,translated,levels,depth}
