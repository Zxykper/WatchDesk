const test=require('node:test'),assert=require('node:assert/strict')
require('./tdx')
const s=globalThis.signals=require('./signals')
const {simulate,scan}=require('./research')
const {recentSignals}=require('./dashboard')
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
