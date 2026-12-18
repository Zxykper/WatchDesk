const test=require('node:test'),assert=require('node:assert/strict')
const {account,summary,mark}=require('../src/journal')
const buy={name:'600519.SH',time:'2026-01-03T10:00',side:'buy',qty:100,price:10,fee:5,tag:'突破',note:''}
const sell={...buy,side:'sell',price:15,qty:50,time:'2026-02-03T10:00'}
test('cross-month partial sale uses weighted buy fees and deducts sell fees once',()=>{
 const {events,positions:[p]}=account([sell,buy,{...buy,price:12}],true)
 assert.equal(p.qty,150)
 assert.equal(p.cost,1657.5)
 assert.equal(events.at(-1).index,0)
 assert.deepEqual(summary(events.slice(-1)),{profit:192.5,fees:5,rate:192.5/552.5,wins:1,sales:1})
 assert.equal(mark(p,{date:'2026-02-02',c:18}),null)
 assert.equal(mark(p,{date:'2026-02-03',c:18}),1042.5)
})
test('same minute trades preserve order and cannot sell unavailable shares',()=>{
 assert.throws(()=>account([sell],true),/不足/)
 assert.throws(()=>account([buy,{...sell,qty:101}],true),/不足/)
 const b={...buy,name:'AAPL',qty:.3}
 const s={...b,side:'sell',qty:.1,price:7}
 assert.throws(()=>account([s,b],false))
 const book=account([b,s,{...s,qty:.2}],false)
 assert.equal(book.positions.length,0)
 assert.equal(summary(book.events).wins,0)
})
test('invalid quantities, dates, fees and cross-market symbols are rejected',()=>{
 for(const field of [{qty:0},{qty:.5},{price:Infinity},{fee:-1},{name:'AAPL'},{name:'600519.BJ'},{time:'2026-02-30T10:00'}])assert.throws(()=>account([{...buy,...field}],true))
 assert.throws(()=>account([buy],false))
 assert.equal(summary([buy]).rate,null)
})

const {calendar}=require('../src/journal')
test('calendar uses market dates, handles leap days and keeps purchases separate',()=>{
 const b={...buy,time:'2024-02-01T09:30'}
 const s={...sell,time:'2024-02-29T14:59'}
 const r=calendar(account([b,s],true).events,'2024-02')
 assert.equal(r.days.length,29)
 assert.equal(r.offset,3)
 assert.equal(r.days[0].sales,0)
 assert.equal(r.days[28].profit,242.5)
 assert.deepEqual([r.gains,r.losses,r.flat],[1,0,0])
})
test('calendar drawdown is based on daily totals with a zero starting peak',()=>{
 const events=[['01',-8],['02',15],['03',-20],['03',12],['04',-4],['05',0]].map(([d,pnl])=>({time:'2026-02-'+d+'T11:00',side:'sell',pnl}))
 const r=calendar(events,'2026-02')
 assert.equal(r.offset,6)
 assert.equal(r.days.length,28)
 assert.equal(r.days[2].sales,2)
 assert.deepEqual([r.gains,r.losses,r.flat,r.drawdown],[1,3,1,12])
 assert.equal(calendar(events,'2026-03').drawdown,0)
 assert.equal(calendar(events.slice(0,1),'2026-02').drawdown,8)
})

const {tradeBars}=require('../src/journal')
test('trade markers preserve same-bar entries, symbol isolation and missing days',()=>{
 const daily=['2026-01-02','2026-01-05','2026-01-06'].map(date=>({date}))
 const orders=daily.map(b=>({...buy,time:b.date+'T10:00'}))
 orders.push(buy,{...orders[2],name:'000001.SZ'},{...orders[2],side:'sell'})
 const day=tradeBars(orders,buy.name,daily,'D',daily)
 assert.deepEqual([...day.values()].map(g=>g.length),[1,1,2])
 const week=tradeBars(orders,buy.name,[daily[0],daily[2]],'W',daily)
 assert.deepEqual([...week.values()].map(g=>g.length),[1,3])
 assert.equal(tradeBars(orders,buy.name,[daily[2]],'M',daily).get(0).length,4)
})
test('intraday markers exclude lunch, placeholders and missing intervals',()=>{
 const bars=['10:30','13:00','14:00'].map(t=>({date:'2026-01-03 '+t}))
 bars[1].placeholder=true
 const trades=['11:29','11:30','12:15','13:01','14:30','15:01'].map(t=>({...buy,time:'2026-01-03T'+t}))
 const groups=tradeBars(trades,buy.name,bars,60,[])
 assert.deepEqual([...groups.values()].flat(),[trades[0],trades[4]])
 const us={...buy,name:'AAPL',time:'2026-01-03T10:45'}
 assert.equal(tradeBars([us],'AAPL',bars,15,[]).size,0)
})

const {portfolio}=require('../src/journal')
test('allocation weights use market value, exclude missing quotes and preserve all costs',()=>{
 const positions=['A','B','C','D','E','F'].map(name=>({name,date:'2025-01-01',qty:2,cost:100}))
 const quotes=new Map(positions.map((p,i)=>[p.name,{bar:{date:'2025-01-01',c:[10,40,100,50,60,0][i]}}]))
 quotes.get('E').bar.date='2024-12-31'
 const r=portfolio(positions,quotes)
 assert.equal(r.cost,600)
 assert.equal(r.priced,4)
 assert.equal(r.covered,400)
 assert.equal(r.value,400)
 assert.equal(r.profit,0)
 assert.equal(r.items[0].name,'C')
 assert.equal(r.items[0].weight,.5)
 assert.equal(r.items[0].rate,1)
 assert.equal(r.items[4].weight,null)
 assert.ok(Math.abs(r.top3-.95)<1e-10)
})
test('unpriced portfolio is not a total loss and empty positions have no weight',()=>{
 for(const positions of [[],[{name:'A',date:'2025-01-01',qty:1,cost:100}]]){
   const r=portfolio(positions,new Map())
   assert.deepEqual([r.value,r.profit,r.rate,r.top3],[null,null,null,null])
 }
})

const {riskPlan,assessRisk}=require('../src/journal')
test('risk ratio uses average cost, permits protective stops above cost, rejects inverted targets',()=>{
 const p={cost:1000,qty:10}
 assert.deepEqual(riskPlan(p,{stop:90,target:120}),{cost:100,loss:100,gain:200,ratio:2})
 assert.equal(riskPlan(p,{stop:105,target:120}).ratio,null)
 for(const rule of [{},{limit:101},{target:95,stop:100},{stop:0},{target:Infinity}])assert.throws(()=>riskPlan(p,rule))
})
test('alerts rearm only after a fresh recovery and missing weights cannot reset a latch',()=>{
 const positions=[{name:'A',qty:1},{name:'B',qty:1}]
 const r={enabled:true,stop:90,target:110,limit:50}
 const ticks=new Map()
 function check(a,b,age=0){
   ticks.set('A',{time:100000-age,price:a})
   ticks.set('B',{time:100000,price:b})
   const result=assessRisk(positions,{A:r},ticks,100000)
   if(result.values.get('A')?.flags)r.flags=result.values.get('A').flags
   return result.hits.map(h=>h.key)
 }
 assert.deepEqual(check(90,90,90001),[])
 assert.deepEqual(check(90,0),['stop'])
 assert.deepEqual(check(88,80),['limit'])
 assert.deepEqual(check(88,null),[])
 assert.deepEqual(check(87,80),[])
 assert.deepEqual(check(100,150),[])
 assert.deepEqual(check(110,110),['target','limit'])
 assert.deepEqual(check(110,110),[])
 r.enabled=false
 assert.deepEqual(check(80,100),[])
})

test('plan attribution consumes earlier non-plan lots and prorates fees across partial exits',()=>{
 const plan={entry:11,stop:10,target:14,qty:120,fee:5}
 const linked={...buy,time:'2026-01-05T10:00',plan,price:12,fee:2}
 const first={...sell,qty:150,fee:3}
 const result=account([linked,buy,first],true).executions[0]
 assert.equal(result.left,50)
 assert.equal(result.sold,50)
 assert.equal(result.proceeds,750)
 assert.ok(Math.abs(result.pnl-148)<1e-8)
 const last={...sell,time:'2026-03-03T10:00',price:11,fee:1}
 const all=account([linked,buy,first,last],true).executions[0]
 assert.equal(all.left,0)
 assert.ok(Math.abs(all.pnl-96)<1e-8)
 assert.throws(()=>account([{...buy,plan:{...plan,qty:-1}}],true))
})
