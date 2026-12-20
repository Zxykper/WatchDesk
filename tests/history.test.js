const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const path=require('node:path')
const os=require('node:os')
const {normalize,history,server}=require('../server')
require('../src/market')
const make=()=>({chart:{result:[{
 meta:{symbol:'TEST',currency:'USD',instrumentType:'EQUITY',exchangeName:'NMS'},
 timestamp:['2024-03-08T14:30Z','2024-03-11T13:30Z','2024-03-12T00:01Z'].map(x=>Date.parse(x)/1000),
 indicators:{quote:[{open:[10,20,null],high:[12,23,32],low:[9,17,28],close:[11,22,31],volume:[100,104,99]}],
 adjclose:[{adjclose:[5.5,22,31]}]}
}]}})
test('New York dates across DST and missing quotes',()=>{
 const {data,skipped}=normalize(make(),'TEST')
 assert.deepEqual(data.map(r=>r.date),['2024-03-08','2024-03-11'])
 assert.equal(skipped,1)
 const raw=make()
 raw.chart.result[0].timestamp[1]=Date.parse('2024-03-12T00:01Z')/1000
 assert.equal(normalize(raw,'TEST').data[1].date,'2024-03-11')
})
test('reject other currencies, wrong symbols and duplicate bars',()=>{
 const raw=make()
 assert.throws(()=>normalize(raw,'OTHER'))
 raw.chart.result[0].meta.currency='EUR'
 assert.throws(()=>normalize(raw,'TEST'))
 const dup=make()
 dup.chart.result[0].timestamp[1]=dup.chart.result[0].timestamp[0]
 assert.throws(()=>normalize(dup,'TEST'))
})
test('adjust all price fields before aggregation, preserve volume',()=>{
 const {data}=normalize(make(),'TEST')
 const a=market.adjust(data)
 assert.deepEqual([a[0].o,a[0].h,a[0].l,a[0].c,a[0].v],[5,6,4.5,5.5,100])
 assert.equal(market.aggregate(a,'M')[0].o,5)
 assert.equal(data[0].o,10)
 data[0].adj=null
 assert.equal(market.adjust(data),null)
})
test('cache hit, refresh failure and offline without cache',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'watchdesk-'))
 t.after(()=>fs.rm(dir,{recursive:true,force:true}))
 const fail=async()=>{throw Error('offline')}
 const a=await history('TEST',true,make,dir)
 assert.equal(a.status,'已更新')
 assert.equal((await history('TEST',false,fail,dir)).status,'缓存')
 const b=await history('TEST',true,fail,dir)
 assert.equal(a.fetched,b.fetched)
 assert.match(b.status,/旧缓存/)
 await assert.rejects(history('MISS',true,fail,dir),/offline/)
})
test('only serve application files on loopback',async t=>{
 await new Promise(done=>server.listen(0,'127.0.0.1',done))
 t.after(()=>server.close())
 const url='http://127.0.0.1:'+server.address().port
 for(const route of ['/','/app.js','/startup.js','/quotes.js','/market.js','/tdx.js','/style.css'])
   assert.equal((await fetch(url+route)).status,200)
 for(const route of ['/.git/config','/private/history-v2/us-AAPL.json','/api/history?q=..','/server.js'])
   assert.equal((await fetch(url+route)).status,404)
})

require('node:test')('annual statements exclude wrong symbols, mismatched units and quarter data',async()=>{
 const pt={asOfDate:'2025-09-30',periodType:'12M',currencyCode:'USD',reportedValue:{raw:123}}
 const rows=await require('../server').statements('AAPL',async()=>({timeseries:{result:[
   {meta:{symbol:['AAPL']},annualOperatingRevenue:[pt],annualNetIncome:[{...pt,currencyCode:'EUR'}],annualGrossProfit:[{...pt,periodType:'3M'}]},
   {meta:{symbol:['MSFT']},annualDilutedEPS:[pt]}
 ]}}))
 require('node:assert/strict').deepEqual(rows,[{date:'2025-09-30',unit:'USD',revenue:123}])
})

test('event markers use the session date and reject invalid dividends',()=>{
 const raw=make(),r=raw.chart.result[0]
 r.events={splits:{a:{date:r.timestamp[0]}},dividends:{b:{date:r.timestamp[1],amount:.25},c:{date:r.timestamp[0],amount:-1}}}
 const {data}=normalize(raw,'TEST')
 assert.equal(data[0].split,true)
 assert.equal(data[0].dividend,undefined)
 assert.equal(data[1].dividend,.25)
})
