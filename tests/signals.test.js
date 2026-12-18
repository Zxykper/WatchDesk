const test=require('node:test'),assert=require('node:assert/strict')
require('../src/market');require('../src/tdx')
const s=globalThis.signals=require('../src/signals')
const {simulate,scan}=require('../src/research')
const {recentSignals}=require('../src/dashboard')
const cfg={...s.defaults(),type:'MACD',split:true}
const bars=Array.from({length:300},(_,i)=>{
 const c=100+10*Math.sin(i/16)+4*Math.sin(i/3)
 return {o:c+1,c,l:c-1,h:c+1,v:100+i,date:'D'+i}
})
test('crossing from equality, strict zero and full precision',()=>{
 for(const [x,y,label] of [[2,1,'水上金叉'],[-1,-2,'水下金叉'],[1,2,'水上死叉'],[-2,-1,'水下死叉'],[.00002,.00001,'水上金叉'],[0,-1,''],[-1,1,''],[1,0,''],[1,1,'']])
   assert.equal(s.classify(0,0,x,y,true),label)
 assert.equal(s.classify(0,0,1,-1,false),'金叉')
 assert.equal(s.classify(null,0,1,-1,false),'')
 assert.equal(s.classify(1,0,2,1,true),'')
})
test('all four zones, subset, none and restored settings',()=>{
 const all=s.evaluate(cfg,bars)
 assert.deepEqual(new Set(all.filter(Boolean)),new Set(cfg.zones))
 for(const zones of [[],cfg.zones.slice(0,1),cfg.zones.slice(1)]){
   globalThis.localStorage={getItem:()=>JSON.stringify({...cfg,zones})}
   assert.deepEqual(s.evaluate(s.load(),bars),all.map(x=>zones.includes(x)?x:''))
 }
 delete globalThis.localStorage
})
test('only MACD uses zones and recalculation has no stale values',()=>{
 for(const type of ['MA','EMA','KDJ','TDX']){
   const c={...cfg,type,zones:[]}
   assert.deepEqual(s.evaluate(c,bars),s.evaluate({...c,split:false},bars))
   assert.ok(s.evaluate(c,bars).some(Boolean))
   assert.deepEqual(s.evaluate(c,bars.slice(0,1)),[''])
 }
 assert.throws(()=>s.evaluate({...cfg,short:26},bars))
 assert.throws(()=>s.evaluate({...cfg,type:'TDX',code:'A:C;'},bars))
})
test('confirmation, retraction, repeat alerts and prefix invariance',()=>{
 const all=s.evaluate(cfg,bars),i=all.findIndex(Boolean),part=bars.slice(0,i+1)
 const confirmed={...cfg,confirm:true}
 assert.equal(s.evaluate(confirmed,part).at(-1),'')
 assert.deepEqual(s.evaluate(confirmed,bars.slice(0,i+2)).slice(0,-1),all.slice(0,i+1))
 const rule={config:cfg}
 assert.equal(s.alertHit(rule,part.slice(0,-1)),undefined)
 assert.ok(s.alertHit(rule,part).includes(all[i]))
 const reverse=part.with(-1,{...part.at(-1),c:1})
 assert.equal(s.evaluate(cfg,reverse).at(-1),'水下死叉')
 const changed=part.with(-1,{...part.at(-1),c:part.at(-2).c})
 assert.equal(s.evaluate(cfg,changed).at(-1),'')
 assert.equal(s.alertHit(rule,changed),undefined)
 assert.equal(s.alertHit(rule,part),undefined)
 const closed={config:confirmed}
 s.alertHit(closed,part)
 assert.ok(s.alertHit(closed,bars.slice(0,i+2)).includes(all[i]))
})
test('TDX repetition, volume, trend and resonance',()=>{
 const c={...cfg,type:'TDX',code:'买:C>0;卖:C<0;',unique:true}
 assert.equal(s.evaluate(c,bars).filter(Boolean).length,1)
 assert.equal(s.evaluate({...c,volume:true,multiple:2},bars).filter(Boolean).length,0)
 const combined=s.evaluate({...c,unique:false,trend:true,macd:true,kdj:true},bars)
 assert.ok(combined.some(Boolean)&&combined.slice(0,59).every(x=>!x))
})
test('chart, recent signals, scanner and next open execution agree',()=>{
 const c={...cfg,confirm:true},events=s.evaluate(c,bars)
 const i=events.findIndex(n=>n.endsWith('金叉'))
 const recent=recentSignals(bars,s.markers(c,bars),'金叉')
 assert.ok(recent.length&&recent.every(r=>r.text.endsWith('金叉')))
 assert.equal(scan(bars,{config:c,side:'金叉'},300),recent[0].stamp)
 const result=simulate(bars,c,null,0,0)
 assert.equal(result.trades[0].date,bars[i+1].date)
 assert.equal(result.trades[0].price,bars[i+1].o)
 assert.deepEqual(simulate(bars.slice(0,i+1),c,null,0,0).curve,result.curve.slice(0,i+1))
})

const hub=require('../src/indicators')
const linked=link=>({...s.defaults(),type:'LINK',link})
test('all 40 indicator defaults produce valid independent links',()=>{
 for(const d of hub.catalog){
   const c=linked(hub.linkFor(d.id))
   assert.ok(s.title(c).includes(d.id))
   assert.equal(s.evaluate(c,bars).length,bars.length)
   assert.deepEqual(s.evaluate(c,bars.slice(0,100)),s.evaluate(c,bars).slice(0,100))
 }
})
test('MACD and KDJ output links match their chart rules, without cache duplication',()=>{
 for(const type of ['MACD','KDJ']){
   const c=linked(hub.linkFor(type)),cache=new Map()
   const actual=s.evaluate(c,bars,'D',cache)
   assert.equal(cache.size,1)
   assert.deepEqual(actual,s.evaluate({...s.defaults(),type},bars))
   assert.equal(scan(bars,{config:c,side:'金叉'},300),bars[actual.lastIndexOf('金叉')].date)
   assert.deepEqual(simulate(bars,c,null,0,0),simulate(bars,{...s.defaults(),type},null,0,0))
 }
})
test('threshold directions, confirmation, equality and repeated quotes',()=>{
 const series=[10,10,12,8,11].map((c,i)=>({...bars[i],c}))
 const c=linked([{id:'close'},{id:'level',value:10}])
 assert.deepEqual(s.evaluate(c,series),['','','金叉','死叉','金叉'])
 const rule={config:c,direction:'死叉'}
 assert.equal(s.alertHit(rule,series.slice(0,2)),undefined)
 assert.equal(s.alertHit(rule,series.slice(0,3)),undefined)
 assert.match(s.alertHit(rule,series.slice(0,4)),/下穿/)
 assert.equal(s.alertHit(rule,series.slice(0,4)),undefined)
 const up={config:{...c,confirm:true},direction:'金叉'}
 s.alertHit(up,series.slice(0,3))
 assert.match(s.alertHit(up,series.slice(0,4)),/D2 · 上穿 · 已确认/)
})
test('period-aware comparisons and invalid links',()=>{
 const series=[30,10,16].map((c,i)=>({c,h:c,l:c,v:1,date:i<2?'2026-01-01':'2026-01-02'}))
 const c=linked(hub.linkFor('VWAP'))
 assert.equal(s.evaluate(c,series,5)[2],'')
 const points=hub.linkPair(c.link,series,5)
 assert.equal(points[1].values[2],16)
 assert.notEqual(hub.linkPair(c.link,series,'D')[1].values[2],16)
 assert.throws(()=>s.evaluate(linked([{id:'close'},{id:'close'}]),bars))
 assert.throws(()=>s.evaluate(linked([{id:'close'},{id:'level',value:NaN}]),bars))
 assert.throws(()=>s.evaluate(linked([{id:'close'},{id:'MA',line:8,p:[12]}]),bars))
})

test('BOLL lower band is unambiguous and rejects identical lines',()=>{
 const rule=linked(hub.linkFor('BOLL'))
 rule.link[1].line=2
 assert.equal(s.title(rule),'收盘价 穿越 BOLL(20/2) 下轨')
 assert.throws(()=>s.evaluate(linked([rule.link[1],rule.link[1]]),bars))
})

test('market summary checks MA alignment, confirmation and last five bars',()=>{
 const bars=values=>values.map((c,i)=>({date:String(i),c}))
 const rule={...s.defaults(),type:'MA',fast:1,slow:2}
 const sample=bars([2,1,3,1])
 assert.deepEqual(s.dailySummary(rule,sample),{trend:'数据不足',signal:'死叉',date:'3'})
 assert.equal(s.dailySummary({...rule,confirm:true},sample).signal,'金叉')
 assert.equal(s.dailySummary(rule,bars([2,1,3,4,5,6,7,8])).signal,'')
 const up=Array.from({length:20},(_,i)=>i+1)
 assert.equal(s.dailySummary(rule,bars(up)).trend,'多头排列')
 assert.equal(s.dailySummary(rule,bars(up.reverse())).trend,'空头排列')
 assert.equal(s.dailySummary(rule,bars(up.fill(1))).trend,'均线交错')
})
