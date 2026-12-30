const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const os=require('node:os')
const path=require('node:path')
const {batchQuotes,readQuote}=require('../src/quote-engine')
const {history}=require('../server')
const cn=require('../src/china')

test('overlapping snapshots share symbols, preserve order, isolate source and release failures',async()=>{
 const calls=[]
 const read=batchQuotes(async(names,source)=>{
   calls.push([names,source])
   if(names.includes('ERR'))throw Error('offline')
   return names.map(name=>({name,source}))
 })
 const [a,b,c]=await Promise.all([read(['B','A','B'],false),read(['A','B','C'],false),read(['A'],true)])
 assert.deepEqual(calls,[[['B','A'],false],[['C'],false],[['A'],true]])
 assert.deepEqual(a.map(t=>t.name),['B','A'])
 assert.deepEqual(b.map(t=>t.name),['A','B','C'])
 assert.ok(c[0].source)
 await assert.rejects(read(['ERR','A'],false),/offline/)
 assert.equal((await read(['A'],false)).length,1)
})

test('only transient errors retry once, even when the second request fails',async t=>{
 let calls=0,status=502
 t.mock.method(global,'fetch',async()=>{calls++;return new Response('',{status})})
 const read=()=>readQuote('https://example.invalid',r=>r.status)
 assert.equal(await read(),502)
 assert.equal(calls,2)
 for(status of [404,429,403])assert.equal(await read(),status)
 assert.equal(calls,5)
})

test('Shanghai snapshot delay check excludes lunch, halted shares and weekends',()=>{
 const check=(time,extras={})=>{
   const now=Date.parse(time+'+08:00')
   return cn.delayedSnapshot({time:now-95000,...extras},now)
 }
 assert.ok(check('2025-03-10T10:15:00'))
 assert.equal(check('2025-03-10T12:15:00'),false)
 assert.equal(check('2025-03-10T14:15:00',{noTrades:true}),false)
 assert.equal(check('2025-03-09T14:15:00'),false)
})

test('CN minute bars retry 502 once, coalesce requests and reject an older tail',async t=>{
 let calls=0
 t.mock.method(global,'fetch',async()=>{
   if(++calls===1)return new Response('',{status:502})
   return Response.json([{day:'2025-03-10 '+(calls===2?'10:15':'10:00')+':00',open:10,close:11,high:12,low:9,volume:8}])
 })
 const get=()=>cn.api('minutes','600036.SH',true,15)
 const [a,b]=await Promise.all([get(),get()])
 assert.equal(calls,2)
 assert.deepEqual(a,b)
 const old=await get()
 assert.ok(old.stale)
 assert.equal(old.fetched,a.fetched)
 assert.deepEqual(old.data,a.data)
})

const sample=(dates,missing=-1,name='TEST')=>({chart:{result:[{
 meta:{symbol:name,currency:'USD',instrumentType:'EQUITY',exchangeName:'NMS'},
 timestamp:dates.map(d=>Date.parse('2025-03-'+d+'T14:30Z')/1000),
 indicators:{quote:[{open:dates.map((_,i)=>i===missing?null:9),high:dates.map(()=>12),low:dates.map(()=>8),close:dates.map(()=>10),volume:dates.map(()=>100)}]}
}]}})
async function temp(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'wd-quotes-'))
 t.after(()=>fs.rm(dir,{recursive:true,force:true}))
 return dir
}
test('US daily repair accepts only a verified superset, with one read per concurrent group',async t=>{
 const dir=await temp(t),days=['10','11','12']
 let calls=0
 const read=()=>history('TEST',true,async()=>sample(days,++calls===1?1:-1),dir)
 const [a,b]=await Promise.all([read(),read()])
 assert.equal(calls,2)
 assert.equal(a.recovered,1)
 assert.equal(b.data.length,3)
 assert.deepEqual(a.gapDates,[])
 const broken=await history('TEST',true,async url=>url.includes('includePrePost')?sample(days,-1,'OTHER'):sample(['10','12']),dir)
 assert.ok(broken.stale)
 assert.equal(broken.data.length,3)
 assert.equal(broken.fetched,a.fetched)
 const cold=await history('TEST',true,async url=>url.includes('includePrePost')?sample(days,-1,'OTHER'):sample(days,1),await temp(t))
 assert.deepEqual(cold.gapDates,['2025-03-11'])
 assert.equal(cold.data.length,2)
 assert.equal(cold.recovered,0)
 const restored=await history('TEST',true,async url=>url.includes('includePrePost')?sample(days):sample(['10','12']),dir)
 assert.equal(restored.recovered,1)
 assert.equal(restored.data.length,3)
 const stale=await history('TEST',true,async()=>{throw Error('offline')},dir)
 assert.ok(stale.stale)
 assert.equal(stale.fetched,restored.fetched)
})
test('a forced US refresh cannot be satisfied by a simultaneous disk cache hit',async t=>{
 const dir=await temp(t)
 await history('TEST',true,async()=>sample(['10','11']),dir)
 const get=force=>history('TEST',force,async()=>sample(['10','11','12']),dir)
 const [cached,newer]=await Promise.all([get(false),get(true)])
 assert.equal(cached.status,'缓存')
 assert.equal(newer.data.length,3)
})

test('minute restoration requires matching anchors, volume, scale and a single session',()=>{
 const {restoreMinutes}=require('../src/quote-engine')
 const data=[0,60,120,180,240].map(t=>({t,o:1,h:3,l:1,c:2,v:t===120?0:50}))
 const old={name:'TEST',data,periods:[{start:0,end:300,session:'regular'}]}
 const fresh={...old,data:[data[0],data[3],data[4]]}
 const result=restoreMinutes(old,fresh)
 assert.deepEqual(result.data.map(b=>b.t),[0,60,180,240])
 assert.equal(result.restored,1)
 assert.equal(fresh.data.length,3)
 assert.equal(data[1].restored,undefined)
 for(const change of [{name:'OTHER'},{scale:5},{stale:true},{periods:[]},{data:data.slice(0,4)},{data:[{...data[0],c:3},...data.slice(1)]}])
   assert.equal(restoreMinutes({...old,...change},fresh),fresh)
})

test('CN daily repair ignores zero volume, duplicate dates and unmatched symbols',async()=>{
 const data=[1,2,3,4].map(i=>({date:'2025-04-0'+i,v:50,c:i}))
 const item={name:'600036.SH',data:[data[0],data[3]]}
 const result=await cn.repairDaily(item,data,async()=>({name:item.name,data:[data[1],data[1],{...data[2],v:0}]}),async()=>({name:'OTHER',data}))
 assert.deepEqual(result.data,[data[0],data[1],data[3]])
 assert.deepEqual(result.gapDates,[data[2].date])
 assert.equal(result.recovered,1)
})
test('same-day stale snapshot switches only to a newer secondary observation',async t=>{
 const now=Date.parse('2025-03-10T10:15:00+08:00')
 t.mock.method(Date,'now',()=>now)
 const calls=[]
 t.mock.method(global,'fetch',async url=>{
   calls.push(url)
   const f=Array(50).fill('0')
   if(url.includes('gtimg')){
     f[2]='600036';f[3]='10';f[4]='9';f[6]='10';f[30]='20250310101000'
     return new Response('v_sh600036="'+f.join('~')+'";')
   }
   f[2]='9';f[3]='11';f[8]='100';f[30]='2025-03-10';f[31]='10:14:59'
   return new Response('var hq_str_sh600036="'+f.join(',')+'";')
 })
 const [a,b]=await Promise.all([cn.api('snapshot','600036.SH'),cn.api('snapshot','600036.SH')])
 assert.equal(calls.length,2)
 assert.equal(a[0].price,11)
 assert.equal(a[0].time,now-1000)
 assert.deepEqual(a,b)
})

test('monitor separates samples, ignores 404 for failover, bounds history and probes after cooldown',async()=>{
 let now=0
 const health=require('../src/quote-engine').createMonitor(()=>now)
 const id='cn-east-day'
 const read=(ms,status=200)=>health.measure(id,async()=>{
   now+=ms
   if(status!==200)throw Object.assign(Error('private failure'),{status})
 })
 for(let i=0;i<22;i++)await read(25)
 await assert.rejects(read(100,404))
 await assert.rejects(read(100,502))
 assert.equal(health.cooling(id),false)
 await assert.rejects(read(300,503))
 assert.equal(health.cooling(id),true)
 assert.deepEqual(health.report(),[{id,ms:300,avg:25,total:20,failed:3,ok:false,cooldown:30}])
 now+=30001
 assert.equal(health.cooling(id),false)
 await read(10)
 assert.equal(health.report()[0].ok,true)
 now+=300000
 assert.deepEqual(health.report(),[])
})

test('CN bypasses a repeatedly failed preferred source, explicit refresh probes it again',async t=>{
 const name='600016.SH',day=[['2025-03-10','5','6','7','4','100'],['2025-03-11','6','7','8','5','120']]
 let offline=true
 const calls=[]
 t.mock.method(global,'fetch',async url=>{
   if(url.includes('gtimg')){
     calls.push('tencent')
     return Response.json({data:{sh600016:{qt:{sh600016:['1','test','600016']},day}}})
   }
   calls.push('east')
   if(offline)return new Response('',{status:502})
   return Response.json({data:{name:'test',code:'600016',klines:day.map(row=>row.join(','))}})
 })
 for(let i=0;i<2;i++)assert.ok((await cn.api('history',name,true)).fallback)
 // Same channel, separate request key avoids a cache hit.
 const next=await cn.api('history',name,false,1,false,true)
 assert.equal(next.provider,'腾讯')
 assert.equal(calls[4],'tencent')
 offline=false
 assert.equal((await cn.api('history',name,true)).provider,'东方财富')
})

test('day comparison stays within both ranges, skips weekends, and leaves actual price gaps alone',()=>{
 require('../src/market')
 const bars=days=>days.map(day=>({date:'2025-03-'+day,c:Number(day)*10}))
 const data=bars(['07','11','13'])
 const ref=bars(['06','07','08','09','10','11','13','14'])
 assert.deepEqual(market.historyAudit(data,ref),{start:'2025-03-07',end:'2025-03-13',total:4,missing:['2025-03-10']})
 assert.equal(data.length,3)
 assert.equal(market.historyAudit(data,[]),null)
 assert.equal(market.historyAudit(data,bars(['14','17'])),null)
})

test('internal gaps never bridge lunch, an early close, or extended sessions',()=>{
 require('../src/market')
 const periods=[[0,300,'regular'],[3600,3720,'regular'],[3720,4200,'post']].map(([start,end,session])=>({start,end,session}))
 const snap={periods,data:[0,120,3600,3660,3720,3900].map(t=>({t}))}
 assert.deepEqual(market.sessionGaps(snap,false),[{first:60,last:60,count:1}])
 assert.deepEqual(market.sessionGaps(snap,true).at(-1),{first:3780,last:3840,count:2})
 assert.deepEqual(market.sessionGaps({...snap,scale:2},false),[])
})

test('US gateway fallback preserves the symbol and never retries permission errors',async t=>{
 const dir=await temp(t),hosts=[]
 let status=502
 t.mock.method(global,'fetch',async url=>{
   const u=new URL(url)
   hosts.push(u.hostname)
   if(u.hostname.startsWith('query1'))return new Response('',{status})
   assert.match(u.pathname,/\/TEST$/)
   return Response.json(sample(['10','11']))
 })
 const first=await history('TEST',true,undefined,dir)
 assert.equal(first.gateway,'us-yahoo2')
 assert.deepEqual(hosts,['query1.finance.yahoo.com','query2.finance.yahoo.com'])
 status=403
 const saved=await history('TEST',true,undefined,dir)
 assert.equal(saved.stale,true)
 assert.equal(hosts.length,3)
})

test('recheck uses bracketed real bars once, separating providers and trading sessions',async()=>{
 const {recheckMinutes,minuteLag}=require('../src/quote-engine')
 const bar=t=>({t,o:10,h:12,l:9,c:11,v:100})
 const periods=[{start:0,end:600,session:'regular'}]
 const item={provider:'新浪',name:'TEST',scale:1,periods,data:[0,120,180].map(bar)}
 const full={...item,data:[0,60,120,180].map(bar)}
 let calls=0
 const read=async()=>{calls++;return full}
 const result=await recheckMinutes(item,read,0)
 assert.equal(result.recovered,1)
 assert.equal(result.data[1].v,100)
 assert.equal(item.data.length,3)
 assert.equal(await recheckMinutes(item,read,2000),item)
 assert.equal(calls,1)
 assert.equal(await recheckMinutes(item,async()=>({...full,provider:'东方财富'}),130000),item)
 assert.equal(minuteLag(item,350000),110)
 assert.equal(minuteLag(item,650000),null)
 const lunch={...item,periods:[{start:0,end:60,session:'regular'},{start:120,end:240,session:'regular'}]}
 assert.equal(await recheckMinutes(lunch,read,260000),lunch)
 assert.equal(calls,1)
})
test('Eastmoney fallback enforces market, symbol, interval, volume and session boundaries',async t=>{
 const name='600888.SH'
 const raw={data:{code:'600888',market:1,klines:['2025-03-10 09:45,10,11,12,9,20']}}
 const hits=[]
 t.mock.method(global,'fetch',async url=>{
   hits.push(new URL(url))
   return url.includes('sina.cn')?new Response('',{status:503}):Response.json(raw)
 })
 const result=await cn.api('minutes',name,true,15)
 assert.equal(hits.length,3)
 assert.equal(hits.at(-1).searchParams.get('klt'),'15')
 assert.equal(result.provider,'东方财富')
 assert.equal(result.data[0].v,2000)
 assert.equal(result.data[0].t,Date.parse('2025-03-10T09:30:00+08:00')/1000)
 assert.throws(()=>cn.eastMinutes('600889.SH',raw,15))
 assert.throws(()=>cn.eastMinutes(name,raw,30))
 raw.data.market=0
 assert.throws(()=>cn.eastMinutes(name,raw,15))
})
test('health scores distinguish transport and data lag, age samples out and require a healthy alternative',async()=>{
 let now=0
 const m=require('../src/quote-engine').createMonitor(()=>now)
 const a='cn-sina-minute',b='cn-east-minute'
 for(let i=0;i<3;i++)await m.measure(a,()=>{now+=15})
 m.observe(a,180)
 assert.equal(m.preferBackup(a,b),false)
 await m.measure(b,()=>{now+=300})
 assert.equal(m.preferBackup(a,b),true)
 assert.equal(m.report(true)[0].lag,180)
 assert.equal(m.report(true)[0].ms,15)
 now+=91000
 assert.equal(m.preferBackup(a,b),false)
 assert.equal(m.report(true)[0].lag,null)
})
test('financial fills preserve zeros, disclosure date, currency, symbol and annual period',async()=>{
 const rows=[{date:'2025-12-31',notice:'2026-03-01',profit:0,revenue:null}]
 const extra={...rows[0],profit:22,revenue:66}
 assert.equal(cn.completeReports(rows,[{...extra,notice:'2026-03-02'}]),0)
 assert.equal(cn.completeReports(rows,[extra]),1)
 assert.equal(rows[0].profit,0)
 const point=(raw,currencyCode='USD')=>({asOfDate:'2025-12-31',reportedValue:{raw},currencyCode,periodType:'12M'})
 let calls=0
 const result=await require('../server').statements('TEST',async()=>({timeseries:{result:[
   {meta:{symbol:['TEST']},...(!calls++?{annualNetIncome:[point(0)]}:
     {annualNetIncome:[point(30)],annualDilutedEPS:[point(2)],annualGrossProfit:[point(3,'EUR')],annualOperatingRevenue:[{...point(5),periodType:'3M'}]})},
   {meta:{symbol:['OTHER']},annualOperatingCashFlow:[point(60)]}
 ]}}))
 assert.equal(calls,2)
 assert.deepEqual(result,[{date:'2025-12-31',unit:'USD',profit:0,eps:2}])
})

test('US daily recheck uses cached SPY dates but never benchmark prices',async t=>{
 const dir=await temp(t)
 await fs.writeFile(path.join(dir,'us-SPY.json'),JSON.stringify({name:'SPY',data:[{date:'2025-03-11',c:500,v:200}]}))
 let n=0
 const result=await history('TEST',true,async()=>sample(++n===1?['10','12']:['10','11','12']),dir)
 assert.equal(n,2)
 assert.equal(result.recovered,1)
 assert.equal(result.data[1].c,10)
})
test('US minutes verify a missing bar with the other gateway and preserve the source',async()=>{
 const {minutes}=require('../src/intraday')
 const calls=[]
 const snap=await minutes('DEMO',async(path,avoid)=>{
   calls.push(avoid)
   const stamp=Date.parse('2025-03-10T14:30:00Z')/1000
   const raw=sample(avoid?['10','11','12','13']:['10','12','13'],-1,'DEMO')
   const result=raw.chart.result[0]
   Object.assign(result.meta,{dataGranularity:'1m',exchangeTimezoneName:'America/New_York',tradingPeriods:{regular:[[{start:stamp,end:stamp+300}]]}})
   result.timestamp=(avoid?[0,60,120,180]:[0,120,180]).map(s=>stamp+s)
   raw.gateway=avoid?'us-yahoo2-minute':'us-yahoo1-minute'
   return raw
 },true)
 assert.deepEqual(calls,[undefined,'us-yahoo1-minute'])
 assert.equal(snap.recovered,1)
 assert.equal(snap.data.length,4)
 assert.equal(snap.gateway,'us-yahoo1-minute')
})

test('prior session needs verification during trading, but not at lunch or for a halt',()=>{
 const now=Date.parse('2026-01-05T09:35:03+08:00'),tick={time:Date.parse('2025-12-31T15:00:00+08:00')}
 assert.ok(cn.delayedSnapshot(tick,now))
 assert.equal(cn.delayedSnapshot({...tick,noTrades:true},now),false)
 assert.equal(cn.delayedSnapshot(tick,now+3*3600000),false)
 const item={periods:[{start:20000,end:27000,session:'regular'}],data:[{t:1000}]}
 assert.equal(require('../src/quote-engine').minuteLag(item,20200000),140)
 assert.throws(()=>cn.minutes('600036.SH',[{day:'2026-01-05 13:07:00',open:1,high:1,low:1,close:1,volume:1}],5))
})

test('US minutes recover immediately after a failed forced read within cache TTL',async()=>{
 const {minutes}=require('../src/intraday')
 const raw=sample(['10','11'],-1,'TTL'),r=raw.chart.result[0],start=r.timestamp[0]
 r.timestamp=[start,start+60]
 Object.assign(r.meta,{dataGranularity:'1m',exchangeTimezoneName:'America/New_York',tradingPeriods:{regular:[[{start,end:start+300}]]}})
 const a=await minutes('TTL',async()=>raw)
 const b=await minutes('TTL',async()=>{throw Error('offline')},true)
 assert.ok(b.stale)
 assert.equal(b.fetched,a.fetched)
 let count=0
 const c=await minutes('TTL',async()=>{count++;return raw})
 assert.equal(count,1)
 assert.ok(!c.stale)
})

test('US invalid OHLC payload with HTTP 200 switches gateway and invalid adjustment stays missing',async t=>{
 const dir=await temp(t)
 t.mock.method(global,'fetch',async url=>{
   const raw=sample(['10','11'],-1,'CHECK'),r=raw.chart.result[0]
   if(url.includes('query1.'))r.indicators.quote[0].high=[2,2]
   r.indicators.adjclose=[{adjclose:[-1,10]}]
   return Response.json(raw)
 })
 const result=await history('CHECK',true,undefined,dir)
 assert.equal(result.gateway,'us-yahoo2')
 assert.equal(result.data[0].adj,null)
})

test('US SSE closes upstream and releases listeners for a stalled client',t=>{
 let socket,closed=0
 const original=global.WebSocket
 t.after(()=>{global.WebSocket=original})
 global.WebSocket=class{
   constructor(){socket=this}
   send(){}
   close(){closed++}
 }
 const res=new (require('node:events').EventEmitter)()
 Object.assign(res,{writeHead(){},write(){this.writableNeedDrain=true},destroy(){this.destroyed=true;this.emit('close')}})
 require('../src/intraday').stream(res,['AAPL'])
 socket.onopen()
 assert.equal(closed,1)
 assert.equal(socket.onmessage,null)
})


test('forced CN minute polling respects source cooldown',async t=>{
 const {monitor}=require('../src/quote-engine')
 const source='cn-sina-minute'
 for(let i=0;i<2;i++)await assert.rejects(monitor.measure(source,async()=>{throw Object.assign(Error(),{status:502})}))
 assert.ok(monitor.cooling(source))
 const hits=[]
 t.mock.method(global,'fetch',async url=>{
   hits.push(new URL(url).hostname)
   return Response.json({data:{code:'600989',market:1,klines:['2025-03-10 09:45,10,11,12,9,20']}})
 })
 const result=await cn.api('minutes','600989.SH',true,15)
 assert.equal(result.provider,'东方财富')
 assert.deepEqual(hits,['push2his.eastmoney.com'])
})

test('overlapping batches ignore unsolicited symbols and stale duplicates',async()=>{
 const read=batchQuotes(async names=>names.includes('A')
   ?[{name:'A',time:2},{name:'A',time:1},{name:'B',time:8}]
   :[{name:'B',time:3},{name:'A',time:10}])
 const [,rows]=await Promise.all([read(['A'],'s'),read(['B','A'],'s')])
 assert.deepEqual(rows,[{name:'B',time:3},{name:'A',time:2}])
})

test('exchange holidays, weekend makeup workdays and NYSE half days use exchange dates',()=>{
 const m=require('../src/market')
 for(const d of ['2026-02-23','2026-02-28','2027-02-08','2027-10-07']){
   assert.equal(m.quoteHealth(d+' 10:30',true,180).regular,false)
   const now=Date.parse(d+'T10:30:00+08:00')
   assert.equal(cn.delayedSnapshot({time:now-120000},now),false)
 }
 assert.equal(m.quoteHealth('2027-02-15 10:00',true,120).regular,true)
 assert.equal(m.quoteHealth('2027-02-15 10:00',false,120).regular,false)
 assert.equal(m.quoteHealth('2026-11-27 12:59',false,180).regular,true)
 assert.equal(m.quoteHealth('2026-11-27 13:00',false,180).regular,false)
 assert.equal(m.tradingDay('2030-02-04',true).known,false)
 const ref=['2026-11-25','2026-11-26','2026-11-27'].map(date=>({date,c:1}))
 assert.deepEqual(m.historyAudit([ref[0],ref[2]],ref,false).missing,[])
 assert.deepEqual(m.historyAudit([ref[0],ref[2]],ref,true).missing,['2026-11-26'])
})
test('bounded successful latency percentiles, sparse backup sampling and recovery',async()=>{
 let now=0
 const m=require('../src/quote-engine').createMonitor(()=>now)
 const a='cn-tencent-tick',b='cn-sina-tick'
 for(const ms of [900,800,1200,1000,950])await m.measure(a,()=>{now+=ms})
 m.observe(a,2);m.observe(a,7)
 const row=m.report(true)[0]
 assert.deepEqual([row.p50,row.p95,row.maxMs,row.lagP95],[950,1200,1200,7])
 assert.equal(m.preferBackup(a,b),true)
 assert.equal(m.preferBackup(a,b),false)
 for(let i=0;i<3;i++)await m.measure(b,()=>{now+=100})
 m.observe(b,3)
 assert.equal(m.preferBackup(a,b),true)
 now+=30001
 assert.equal(m.preferBackup(a,b),false)
 now+=300001
 assert.deepEqual(m.report(true),[])
})

test('concurrent repairs share a read but validate their own anchors',async()=>{
 const {recheckMinutes}=require('../src/quote-engine')
 const bar=t=>({t,o:10,h:12,l:9,c:11,v:100})
 const item={provider:'S',name:'SHARED',scale:1,periods:[{start:0,end:600,session:'regular'}],data:[0,120,180].map(bar)}
 const changed={...item,data:[{...bar(0),c:10},bar(120),bar(180)]}
 let calls=0
 const read=async()=>{calls++;return {...item,data:[0,60,120,180].map(bar)}}
 const [a,b,c]=await Promise.all([item,item,changed].map(x=>recheckMinutes(x,read,10)))
 assert.equal(calls,1)
 assert.equal(a.recovered,1)
 assert.equal(b.recovered,1)
 assert.equal(c,changed)
})

test('misaligned minute gaps do not spend a repair request or start cooldown',async()=>{
 const {recheckMinutes}=require('../src/quote-engine')
 const item={name:'ALIGN',provider:'P',scale:1,periods:[{start:0,end:600,session:'regular'}],data:[{t:5},{t:120},{t:180}]}
 let calls=0
 const read=async()=>{calls++;return item}
 await recheckMinutes(item,read,0)
 assert.equal(calls,0)
 item.data[0].t=0
 await recheckMinutes(item,read,1)
 assert.equal(calls,1)
})
