const test=require('node:test'),assert=require('node:assert/strict')
require('../src/market')
const {smartTransition,smartTick,smartBar,linePrice}=require('../src/workspace')
const bars=Array.from({length:45},(_,i)=>({date:String(i),c:50+i*i,h:51+i*i,v:100}))
test('all selected indicators must agree, with no current volume in the reference mean',()=>{
 const c={tests:['macd','ma','rsi','volume','high'],factor:2}
 const data=[...bars,{date:'45',c:2075,h:2076,v:200}]
 assert.equal(smartBar(data,c).hit,true)
 assert.equal(smartBar(data,{...c,confirm:true}).hit,false)
 assert.equal(smartBar(data,{...c,down:true}).hit,false)
 assert.throws(()=>smartBar(bars.slice(-5),c))
 assert.throws(()=>smartBar([...bars,{c:2100}],c))
})
test('rapid alerts drop stale, duplicate and interrupted samples and allow reversal',()=>{
 const s={},now=Date.now()
 const tick=(price,age)=>smartTick({type:'rapid',threshold:2},s,{time:now-age,price})
 assert.equal(tick(70,92000),undefined)
 assert.equal(tick(95,40000),undefined)
 assert.equal(tick(100,9000),undefined)
 assert.match(tick(102,8000),/[+]2/)
 assert.equal(tick(91,8000),undefined)
 assert.equal(tick(104,6000),undefined)
 assert.match(tick(97,5000),/-3/)
})
test('line proximity triggers once per entry and catches crossings between quotes',()=>{
 const now=Date.now(),s={level:100}
 const tick=(price,i)=>smartTick({type:'line',threshold:.3},s,{time:now-5000+i,price})
 assert.equal(tick(99,1),undefined)
 assert.ok(tick(99.9,2))
 assert.equal(tick(100,3),undefined)
 assert.equal(tick(102,4),undefined)
 assert.ok(tick(98,5))
})
test('trend projection counts trading bars and rejects missing anchors',()=>{
 const line={tool:'trend',a:{date:'40',price:10},b:{date:'42',price:13}}
 assert.equal(linePrice(line,bars),16)
 assert.throws(()=>linePrice(line,bars.slice(-3)))
 assert.equal(linePrice({...line,tool:'flat'},[]),10)
})
test('resonance needs every period, starts silently and deduplicates within the same bars',()=>{
 const state={}
 const check=(hit,date)=>smartTransition(state,[{date,hit:true},{date:'D',hit}])
 assert.equal(check(true,'a'),false)
 assert.equal(check(false,'a'),false)
 assert.equal(check(true,'b'),true)
 assert.equal(check(false,'b'),false)
 assert.equal(check(true,'b'),false)
 assert.equal(check(false,'c'),false)
 assert.equal(check(true,'c'),true)
})

const {alertSnapshotData,recordMonitorDay,finalizeReports,syncLine}=require('../src/workspace')
test('alert snapshots copy the observed quote and bars, never substituting a stale price',()=>{
 const tick={time:100000,price:101,prev:99}
 const bar={date:'2026-01-05',o:100,h:103,l:98,c:102,v:22}
 const snap=alertSnapshotData(tick,[{period:'D',bar}],100010)
 tick.price=77;bar.c=80
 assert.equal(snap.quote.price,101)
 assert.equal(snap.bars[0].c,102)
 assert.equal(alertSnapshotData(tick,[],200000).quote,null)
})
test('reports respect exchange wall time, early closes and restart catch-up',()=>{
 const day='2026-07-02',book={}
 const d=recordMonitorDay(book,day)
 assert.equal(finalizeReports(book,day+' 14:59',true),false)
 assert.equal(finalizeReports(book,day+' 15:00',true),true)
 assert.equal(finalizeReports(book,day+' 15:01',true),false)
 delete d.closed
 assert.equal(finalizeReports(book,day+' 15:59',false),false)
 d.close='13:00'
 assert.equal(finalizeReports(book,day+' 13:00',false),true)
 delete d.closed
 assert.equal(finalizeReports(book,'2026-07-06 09:00',false),true)
 assert.equal(Object.keys(book).length,1)
})
test('reports retain 30 monitored days, count all events and bound daily details',()=>{
 const book={}
 for(let i=1;i<=31;i++)recordMonitorDay(book,'2026-03-'+String(i).padStart(2,'0'))
 assert.equal(Object.keys(book).length,30)
 for(let i=0;i<70;i++)recordMonitorDay(book,'2026-03-31',{name:'AAPL',kind:'smart'})
 const d=book['2026-03-31']
 assert.deepEqual([d.total,d.events.length,d.symbols.AAPL,d.kinds.smart],[70,60,70,70])
})
test('linked lines match by scope and ID, deletion pauses and undo does not reactivate',()=>{
 const r={active:true,smart:{link:{key:'a',id:'1'}}}
 const shape={alertId:'1',tool:'flat',a:{price:100}}
 assert.equal(syncLine(r,{a:[shape]}),true)
 shape.a.price=105
 assert.equal(r.smart.line.a.price,100)
 assert.equal(syncLine(r,{a:[shape]}),true)
 assert.equal(syncLine(r,{b:[shape]}),true)
 assert.equal(r.active,false)
 syncLine(r,{a:[shape]})
 assert.ok(!r.missing&&!r.active)
 assert.equal(syncLine({smart:{line:shape}},{}),false)
})

test('high breakout excludes current bar, honors confirmation, lookback and equality',()=>{
 const data=Array.from({length:62},(_,i)=>({date:String(i),h:i===0?130:i===2?120:100,c:99}))
 data[61]={date:'61',c:120,h:125}
 const c={tests:['high']}
 assert.equal(smartBar(data,c).hit,true)
 assert.equal(smartBar(data,{...c,highWindow:60}).hit,false)
 assert.equal(smartBar(data,{...c,highWindow:'all'}).peak,130)
 assert.equal(smartBar(data,{...c,confirm:true}).hit,false)
 assert.throws(()=>smartBar(data,{...c,highWindow:250}))
 assert.throws(()=>smartBar(data,{...c,highWindow:0}))
 const state={}
 const check=date=>smartTransition(state,[{period:'D',date,peak:110,hit:true}])
 assert.equal(check('2026-01-05'),false)
 assert.equal(check('2026-01-06'),true)
 assert.equal(check('2026-01-06'),false)
})
test('cooldown survives serialization, weekly and monthly keys follow chart buckets',()=>{
 const {barKey,alertAllowed}=require('../src/workspace')
 for(const period of ['W','M']){
   const key=date=>barKey({period,date})
   const r=JSON.parse(JSON.stringify({active:true,cooldown:5,nextAlert:300000,lastTrigger:key('2026-01-05')}))
   assert.equal(alertAllowed(r,key('2026-01-09'),301000),false)
   assert.equal(alertAllowed(r,key('2026-02-02'),299000),false)
   assert.equal(alertAllowed(r,key('2026-02-02'),300000),true)
 }
 const book={}
 for(const time of ['09:31:00','14:59:01'])recordMonitorDay(book,'2026-01-05',{entry:'2026-01-05 '+time,name:'TEST',kind:'high'})
 assert.equal(book['2026-01-05'].first,'09:31:00')
 assert.equal(book['2026-01-05'].last,'14:59:01')
})

test('crypto reports close on UTC date rollover including weekends',()=>{
 const book={'2026-12-26':{closed:false}}
 assert.equal(finalizeReports(book,'2026-12-26 23:59',false,true),false)
 assert.equal(finalizeReports(book,'2026-12-27 00:00',false,true),true)
})
