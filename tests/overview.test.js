const {test}=require('node:test')
const assert=require('node:assert/strict')
const {createOverview,etfs,parseBoards,billboard}=require('../src/overview')
const day=1797579597
const board={f12:'BK1001',f14:'电子',f3:-1,f6:500,f62:0,f124:day,f140:'600519'}
const hit={TRADE_DATE:'2026-12-18 00:00:00',SECURITY_CODE:'600519',SECURITY_NAME_ABBR:'样本',EXPLANATION:'日涨幅',BILLBOARD_NET_AMT:2}
const item=(symbol,last)=>({symbol,timestamp:Array.from({length:21},(_,i)=>day+(i-20)*86400),close:[...Array(20).fill(100),last]})
test('sector records keep zero distinct from missing, discard older dates and deduplicate pages',()=>{
 const data=parseBoards([board,board,{...board,f12:'BK2001',f124:day-86400},{...board,f12:'BAD'}],'sectors')
 assert.equal(data.rows.length,1)
 assert.equal(data.rows[0].net,0)
 assert.equal(data.rows[0].large,null)
 assert.equal(data.rows[0].leaderCode,'600519.SH')
 assert.equal(parseBoards([board],'breadth').rows.length,0)
})
test('a single five-page snapshot serves 100 simultaneous readers, then stale fallback expires',async()=>{
 let now=100,calls=0,fail=false
 const read=createOverview(async url=>{
   if(fail)throw Error('offline')
   calls++
   const p=+new URL(url).searchParams.get('pn')
   return {rc:0,data:{total:500,diff:Array.from({length:100},(_,i)=>({...board,f12:'BK'+(p*100+1000+i)}))}}
 },()=>now)
 const data=await Promise.all(Array.from({length:100},()=>read('sectors')))
 assert.equal(data[0].rows.length,500)
 assert.ok(data.every(x=>x===data[0]))
 assert.equal(await read('sectors'),data[0])
 assert.equal(calls,5)
 fail=true;now+=61000
 assert.equal((await read('sectors')).stale,true)
 now+=86400000
 await assert.rejects(read('sectors'),/暂不可用/)
})
test('fallback taxonomy has no Eastmoney main-order labels and refreshes independently',async()=>{
 const read=createOverview(async url=>{
   if(!url.includes('sina.com.cn'))throw Error()
   return [{name:'金融',category:'new_jrhy',avg_changeratio:'0.02',netamount:'-12',inamount:'0',outamount:'12'}]
 })
 const data=await read('sectors')
 assert.equal(data.sina,true);assert.equal(data.rows[0].change,2)
 assert.equal(data.rows[0].huge,undefined)
 assert.equal((await read('sectors',true)).stale,undefined)
})
test('US comparisons align to SPY endpoints, skip mismatches and do not interpolate missing closes',()=>{
 const old=item('DIA',120);old.timestamp=old.timestamp.map(x=>x-86400)
 const tech=item('XLK',115);tech.close[15]=null
 const result=etfs({SPY:item('SPY',110),DIA:old,QQQ:item('AAPL',90),XLK:tech})
 assert.equal(result.rows.length,2)
 const r=result.rows[1]
 assert.equal(r.week,null);assert.equal(Math.round(r.relative),5)
 tech.timestamp[0]-=86400
 assert.equal(etfs({SPY:item('SPY',110),XLK:tech}).rows[1].relative,null)
})
test('billboard separates distinct reasons and excludes non-equities and other days',async()=>{
 const data=await billboard('',async()=>({result:{data:[hit,hit,{...hit,EXPLANATION:'三日'},{...hit,SECURITY_CODE:'113712'},{...hit,TRADE_DATE:'2026-12-17'}]}}))
 assert.equal(data.rows.length,2);assert.equal(data.excluded,1)
 assert.equal((await billboard('2026-12-13',async()=>({code:9201,result:null}))).total,0)
 await assert.rejects(billboard('2026-12-13',async()=>({result:{data:[hit]}})))
})
test('market API validates scope before network access and keeps local page isolated',async t=>{
 const read=createOverview(()=>assert.fail('no external I/O'))
 for(const bad of ['billboard:2026-02-30','new_../','BK1','us?','http://invalid'])await assert.rejects(read(bad),/无效/)
 const {server}=require('../server')
 await new Promise(done=>server.listen(0,'127.0.0.1',done));t.after(()=>server.close())
 const url='http://127.0.0.1:'+server.address().port
 assert.equal((await fetch(url+'/api/overview?q=unknown')).status,400)
 assert.equal((await fetch(url+'/overview.js')).status,404)
 assert.equal((await fetch(url+'/',{headers:{Origin:'https://example.org'}})).status,403)
 const response=await fetch(url+'/insights.js')
 assert.equal(response.status,200)
 assert.equal(response.headers.get('cross-origin-resource-policy'),'same-origin')
 assert.match(response.headers.get('content-security-policy'),/frame-ancestors 'none'/)
})

test('US radar filters invalid rows, merges concurrent readers and flags stale snapshots',async()=>{
 let calls=0,now=100000
 const row={symbol:'AAPL',lastsale:'$123.45',pctchange:'-5.2%',volume:'5000'}
 const read=createOverview(async url=>{
   calls++
   assert.match(url,/api.nasdaq.com/)
   if(calls>1)throw Error('offline')
   return {data:{rows:[row,row,{...row,symbol:'../A'},{...row,symbol:'MSFT',volume:'N/A'},{...row,symbol:'AMD',pctchange:'N/A'}]}}
 },()=>now)
 const [a,b]=await Promise.all([read('usRadar'),read('usRadar')])
 assert.equal(a,b)
 assert.equal(a.total,5)
 assert.deepEqual(a.rows,[{id:'AAPL',price:123.45,change:-5.2,volume:5000},{id:'MSFT',price:123.45,change:-5.2,volume:null}])
 await read('usRadar',true)
 assert.equal(calls,1)
 now+=61000
 assert.equal((await read('usRadar')).stale,true)
 now+=86400000
 await assert.rejects(read('usRadar'))
})

test('radar combines activity and direction, suppresses initial, stale and repeated notifications',()=>{
 const {radarMatch,radarTransition}=require('../src/market')
 const states=new Map(),rule={pct:3,min:100,side:1}
 const sample=(s,change,volume)=>radarTransition(states,{id:'A',change,volume},rule,s*1000)
 assert.equal(radarMatch({change:-5,volume:150},rule),false)
 assert.equal(radarMatch({change:5,volume:null},rule),false)
 assert.equal(sample(1,4,101),false)
 assert.equal(sample(2,4,99),false)
 assert.equal(sample(3,3,100),true)
 assert.equal(sample(4,4,110),false)
 assert.equal(sample(5,2,200),false)
 assert.equal(sample(6,5,120),false)
 assert.equal(sample(400,2,100),false)
 assert.equal(sample(600,4,101),false)
 assert.equal(sample(601,2,101),false)
 assert.equal(sample(602,5,101),true)
 assert.equal(sample(601,0,0),false)
})
