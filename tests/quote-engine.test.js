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
