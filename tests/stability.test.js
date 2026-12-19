const test=require('node:test'),assert=require('node:assert/strict')
const {compareTicks}=require('../src/china')
const {mergeRecent}=require('../server')
const {reconcileAlerts}=require('../src/workspace')
require('../src/tdx')
test('dual source verification distinguishes asynchronous and missing quotes',()=>{
 const a={name:'600519.SH',price:10,time:2000}
 const compare=b=>compareTicks(a.name,a,b).status
 assert.equal(compare(a),'同秒价格一致')
 assert.equal(compare({...a,price:9}),'同秒价格有差异')
 assert.equal(compare({...a,time:1000,price:9}),'时间不同')
 assert.equal(compare({...a,noTrades:true}),'暂无成交')
 assert.equal(compare({...a,name:'000001.SZ'}),'来源不足')
 assert.equal(compare(null),'来源不足')
})
test('history joins only validated overlapping unadjusted and adjusted bars',()=>{
 const bars=Array.from({length:6},(_,i)=>({date:'2026-01-0'+(i+1),c:10,adj:9}))
 const item=data=>({name:'TEST',data})
 const join=data=>mergeRecent(item(bars.slice(0,5)),item(data))
 assert.deepEqual(join(bars.slice(1)).data,bars)
 assert.equal(join(bars.slice(5)),null)
 for(const change of [{c:12},{adj:7},{split:true}])assert.equal(join([{...bars[1],...change},...bars.slice(2)]),null)
 assert.equal(join([bars[1],...bars.slice(3)]),null)
})
test('chip mass is normalized and shifts toward the traded mean',()=>{
 const model=amount=>tdx.estimateChips([{h:11,l:9,c:10},{h:11,l:9,c:10,v:100,turn:100,amount}])
 for(const value of [900,950,1000,1075,1100,5000,undefined]){
   const m=model(value)
   assert.ok(Math.abs(m.bins.reduce((s,b)=>s+b.mass,0)-1)<1e-9)
   assert.ok(m.bins.every(b=>b.mass>=0))
 }
 assert.ok(model(1075).avg>model(950).avg)
 assert.equal(model(5000).weighted,0)
 assert.ok(Math.abs(model(5000).avg-10)<1e-8)
})
test('subscriptions preserve paused members and unrelated manual alerts',()=>{
 const template={kind:'above',level:10,active:true,follow:'link'}
 const links=[{id:'link',group:'自选',templates:[template]}]
 const group=names=>[{name:'自选',names}]
 const manual={name:'A',kind:'below',level:8,active:true}
 const sync=(rules,names)=>reconcileAlerts(rules,links,group(names),new Set(names),new Map(),100)
 const first=sync([manual],['A','B']).rules
 assert.equal(first.length,3)
 first[2].active=false
 const next=sync(first,['B','C']).rules
 assert.deepEqual(next.map(r=>r.name),['A','B','C'])
 assert.equal(next[1].active,false)
 assert.deepEqual(sync(next,[]).rules,[manual])
 assert.equal(sync(next,Array.from({length:31},(_,i)=>String(i))).warnings.size,1)
})
test('linked timelines stop at the visible boundary even with insufficient history',()=>{
 const {anchoredBars}=require('../src/workspace')
 const rows=['2026-01-01','2026-01-02','2026-01-05'].map(date=>({date}))
 assert.deepEqual(anchoredBars(rows,100,'2026-01-02 11:00'),rows.slice(0,1))
 assert.deepEqual(anchoredBars(rows,1,'2026-01-04'),[rows[1]])
 assert.deepEqual(anchoredBars(rows,100,'2025-12-29'),[])
 const minutes=['09:31','09:32','10:30'].map(t=>({date:'2026-01-02 '+t}))
 assert.deepEqual(anchoredBars(minutes,5,'2026-01-02 10:00'),minutes.slice(0,2))
 assert.deepEqual(anchoredBars(minutes,5,'2026-01-02'),minutes)
})
test('recent US cache requests one month, then retries five years on revision',async t=>{
 const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os')
 const {history}=require('../server')
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'watchdesk-tail-'))
 t.after(()=>fs.rm(dir,{recursive:true,force:true}))
 const file=path.join(dir,'us-TEST.json')
 const make=(size,price)=>({
   chart:{result:[{meta:{symbol:'TEST',currency:'USD',instrumentType:'EQUITY',exchangeName:'NMS'},
     timestamp:Array.from({length:size},(_,i)=>Date.UTC(2025,0,301-size+i,16)/1000),
     indicators:{quote:[Object.fromEntries(['open','high','low','close','volume'].map(k=>[k,Array(size).fill(price)]))],
     adjclose:[{adjclose:Array(size).fill(price)}]}}]}})
 const age=async()=>{const item=JSON.parse(await fs.readFile(file));item.fetched-=3600000;await fs.writeFile(file,JSON.stringify(item))}
 await history('TEST',true,async()=>make(300,10),dir)
 await age()
 const calls=[]
 const run=p=>history('TEST',false,async url=>{calls.push(url.match(/range=(\w+)/)[1]);return make(url.includes('1mo')?20:300,p)},dir)
 const fresh=await run(10)
 assert.equal(fresh.data.length,300)
 assert.ok(fresh.incremental)
 await age()
 const revised=await run(12)
 assert.deepEqual(calls,['1mo','1mo','5y'])
 assert.equal(revised.data[0].c,12)
})
