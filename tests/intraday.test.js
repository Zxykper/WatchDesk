const test=require('node:test')
const assert=require('node:assert/strict')
const {minutes,parseMinutes,decode}=require('../src/intraday')
require('../src/market')
const epoch=s=>Date.parse(s)/1000
const open=epoch('2026-11-27T14:30:00Z'), close=open+210*60
function raw(){
 const timestamp=[open-60,open,open+60,open+120,close-60,close,close+60,close+75]
 const a=[11,12,13,14,15,16,17,18]
 return {chart:{result:[{
   meta:{symbol:'TEST',currency:'USD',exchangeTimezoneName:'America/New_York',
     dataGranularity:'1m',instrumentType:'EQUITY',tradingPeriods:{
       pre:[[{start:open-3600,end:open}]],regular:[[{start:open,end:close}]],
       post:[[{start:close,end:close+3600}]]}},
   timestamp,indicators:{quote:[{open:a,close:a,high:a,low:a,volume:[1,2,3,4,5,6,7,999]}]}
 }]}}
}
const fixture=()=>parseMinutes(raw(),'TEST')
test('deduplicate final quote and preserve actual bar volume',()=>{
 const bars=fixture().data
 assert.equal(bars.length,7)
 assert.deepEqual(bars.at(-1),{t:close+60,o:17,h:18,l:17,c:18,v:7})
})
test('separate premarket and early close, no synthetic gap fill',()=>{
 for(const n of [1,5,15,30,60]){
   const a=market.intraday(fixture(),n,false)
   assert.equal(a[0].date,'2026-11-27 09:30')
   assert.equal(a.at(-1).c,15)
   assert.ok(a.every(x=>x.session==='regular'))
   assert.equal(a.reduce((sum,r)=>sum+r.v,0),14)
   const b=market.intraday(fixture(),n,true)
   assert.equal(b[0].session,'pre')
   assert.equal(b.find(x=>x.session==='post').date,'2026-11-27 13:00')
 }
 const hours=market.intraday(fixture(),60,false)
 assert.equal(hours.length,2)
 assert.equal(hours.at(-1).date,'2026-11-27 12:30')
 assert.deepEqual([hours[0].o,hours[0].h,hours[0].l,hours[0].c],[12,14,12,14])
})
test('summer session starts at 09:30 ET',()=>{
 const t=epoch('2026-07-01T13:30:00Z')
 const input={periods:[{session:'regular',start:t,end:t+3600}],data:[{t,c:5}]}
 assert.equal(market.intraday(input,5,false)[0].date,'2026-07-01 09:30')
})
test('stream price patches active candle without inflating volume',()=>{
 const snap=fixture()
 const send=(seconds,price,name='TEST')=>market.addTick(snap,{name,time:(close+seconds)*1000,price})
 assert.equal(send(10,2),false)
 assert.equal(send(75,19,'WRONG'),false)
 assert.equal(send(85,19),true)
 assert.equal(send(90,16),true)
 assert.deepEqual(snap.data.at(-1),{t:close+60,o:17,h:19,l:16,c:16,v:7})
 assert.equal(send(123,20),true)
 assert.equal(snap.data.length,8)
 assert.equal(snap.data.at(-1).v,0)
 assert.equal(send(3601,20),false)
})
test('pricing stream decodes ticker, timestamp and float, rejects incomplete frames',()=>{
 const tick=decode('CgROVkRBFUhh60IY4KPbw89oKgNOTVMwCDgCRYJEpL9lANfDv9gBBPUCkMK9wP0Cr4CZwA==')
 assert.equal(tick.name,'NVDA')
 assert.equal(tick.time,1797380598000)
 assert.equal(tick.price.toFixed(2),'117.69')
 assert.throws(()=>decode('CA=='))
})
test('cache fallback on outages and corrected snapshot after reconnect',async()=>{
 const first=await minutes('TEST',raw,true)
 const cached=await minutes('TEST',async()=>{throw Error('offline')},true)
 assert.equal(cached.stale,true)
 assert.equal(cached.fetched,first.fetched)
 const result=await minutes('TEST',()=>{const r=raw();r.chart.result[0].indicators.quote[0].volume[1]=999;return r},true)
 assert.equal(result.data[1].v,999)
 assert.ok(!result.stale)
})

test('minute guide distinguishes missing records and never links sessions',()=>{
 const bar=(time,minutes,day='15')=>({date:'2026-12-'+day+' '+time,t:minutes*60})
 const a=bar('10:01',601)
 assert.equal(market.minuteLink(a,bar('10:02',602),1),0)
 assert.equal(market.minuteLink(a,bar('10:03',603),1),1)
 assert.equal(market.minuteLink(bar('10:00',600),bar('10:30',630),15),1)
 assert.equal(market.minuteLink(bar('11:29',689),bar('13:00',780),1),null)
 assert.equal(market.minuteLink(a,bar('10:01',2041,'16'),1),null)
})

test('sparse A-share periods project flat gaps at 10% without changing real samples',()=>{
 const at=i=>({t:Date.parse('2026-12-15T09:30:00+08:00')/1000+i*60,date:'2026-12-15 09:'+String(30+i),c:9+i,v:100})
 const rows=Array.from({length:10},(_,i)=>at(i)).filter((_,i)=>i!==2)
 const view=market.minuteDisplay(rows,1)
 assert.equal(view.bars.length,10)
 assert.deepEqual(view.bars[2],{t:at(2).t,date:at(2).date,o:10,h:10,l:10,c:10,v:0,session:'regular',placeholder:true})
 assert.equal(rows.length,9)
 rows.forEach((bar,i)=>assert.equal(view.bars[view.slots[i]],bar))
 assert.equal(view.source[2],1)
 assert.equal(market.minuteDisplay([...rows,at(10)],1).bars.length,10)
 assert.equal(market.minuteDisplay([at(0),at(15)],5).bars.length,4)
 assert.equal(market.minuteDisplay([at(0),{...at(210),date:'2026-12-15 13:00'}],1).bars.length,2)
})

test('zoom anchors stay on the projected timeline across sparse gaps',()=>{
 const slots=[0,1,2,3,4,10,11,12,13,14,15,16]
 assert.equal(market.zoomEnd(slots,9,7,4,0),6)
 assert.equal(market.zoomEnd(slots,9,7,4,1),9)
 assert.equal(market.zoomEnd(slots,9,7,4,.5),8)
 assert.equal(market.zoomEnd(slots,9,7,12,.5),12)
})

test('coverage counts only internal gaps, separately from display fills',()=>{
 const at=i=>({t:Date.parse('2026-12-15T09:30:00+08:00')/1000+i*60,date:'2026-12-15 '+(i>=210?'13':'09')+':30',c:10})
 const bars=[at(0),at(2),...Array.from({length:12},(_,i)=>at(210+i)).filter((_,i)=>i!==3)]
 const {coverage}=market.minuteDisplay(bars,1)
 assert.equal(coverage.total,15)
 assert.equal(coverage.missing,2)
 assert.equal(coverage.filled,1)
 assert.equal(coverage.rate,13/15*100)
})
test('quote freshness uses exchange clock and distinguishes offline, stale and quiet periods',()=>{
 const check=(time,age,cn=true)=>market.quoteHealth('2026-12-15 '+time,cn,age).issue
 assert.equal(check('09:31',91),'报价较早')
 assert.equal(check('09:31',90),'')
 assert.equal(check('12:15',900),'')
 assert.equal(check('12:15',900,false),'报价较早')
 assert.equal(check('16:00',900,false),'')
 assert.equal(check('14:00',null),'等待报价')
 assert.equal(check('14:00',-180),'检查时钟')
 assert.equal(market.quoteHealth('2026-12-19 10:00',true,999).issue,'')
 assert.equal(market.quoteHealth('2026-12-15 10:00',true,0,true,true,true).issue,'网络离线')
 assert.equal(market.quoteHealth('2026-12-15 10:00',true,0,false,true,true).issue,'重连中')
 assert.equal(market.quoteHealth('2026-12-15 10:00',true,0,false,false,true).issue,'旧数据')
})

test('minute gap browser lists missing starts, not bounding trades or lunch',()=>{
 const sample=i=>({t:Date.parse('2026-12-15T09:30:00+08:00')/1000+i*60,date:i>=210?'2026-12-15 13:00':'2026-12-15 09:30',c:10})
 const bars=[sample(0),sample(3),...Array.from({length:12},(_,i)=>sample(i+210)).filter((_,i)=>i!==3)]
 const {gaps,coverage}=market.minuteDisplay(bars,1)
 assert.deepEqual(gaps.map(g=>[g.first,g.last,g.count,g.filled,g.index]),[
  ['2026-12-15 09:31','2026-12-15 09:32',2,true,1],
  ['2026-12-15 13:03','2026-12-15 13:03',1,false,5]
 ])
 assert.equal(gaps.reduce((sum,g)=>sum+g.count,0),coverage.missing)
 assert.equal(market.minuteDisplay([sample(0),sample(5)],5).gaps.length,0)
 assert.equal(market.minuteDisplay([sample(0),sample(45)],15).gaps[0].last,'2026-12-15 10:00')
})
