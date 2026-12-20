const test=require('node:test'),assert=require('node:assert/strict')
require('../src/market');require('../src/tdx')
const {catalog,compute,validate,formula}=require('../src/indicators')
const data=market.demo(21,50).slice(0,180)
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,'expected '+y+' got '+x)
test('40 distinct presets and 10 per category',()=>{
 assert.equal(new Set(catalog.map(d=>d.id)).size,40)
 assert.deepEqual(Object.values(Object.groupBy(catalog,d=>d.group)).map(a=>a.length),[10,10,10,10])
})
for(const d of catalog)test(d.id+' handles gaps in warmup, constant prices and replay prefixes',()=>{
 const p=d.params.map(x=>x[1]),run=bars=>compute(d.id,p,bars)
 const lines=run(data)
 for(const line of lines){
   assert.ok(line.values.some(Number.isFinite))
   assert.equal(line.values.length,data.length)
 }
 assert.deepEqual(run(data.slice(0,93)),lines.map(l=>({...l,values:l.values.slice(0,93)})))
 for(const input of [[],data.slice(0,1),data.map(r=>({...r,c:10,l:10,h:10,v:0}))]){
   for(const line of run(input))assert.ok(line.values.every(v=>v===null||Number.isFinite(v)))
 }
 const src=formula(d.id,p)
 if(src)tdx(src,data).forEach((l,j)=>l.values.forEach((v,i)=>{
   const expected=lines[j].values[i]
   if(v==null||expected==null)assert.equal(v,expected)
   else near(v,expected)
 }))
})
test('VWAP resets on new trading day, RVOL excludes current bar',()=>{
 const bars=[10,12,15].map((c,i)=>({c,h:c,l:c,v:[10,30,100][i],date:i<2?'2026-01-02':'2026-01-05'}))
 assert.deepEqual(compute('VWAP',[],bars,5)[0].values,[10,11.5,15])
 near(compute('RVOL',[2],bars)[0].values[2],5)
 near(compute('WMA',[2],bars)[0].values[2],14)
 near(compute('ATR',[2],bars)[0].values[2],2)
 assert.throws(()=>validate('SAR',[10,5]))
 assert.throws(()=>validate('MACD',[20,10,9]))
 assert.throws(()=>validate('MA',[2.5]))
})

const {recipes,preset,persist,named}=require('../src/indicators')
test('six combinations use valid panes and preserve original settings',()=>{
 const base=[{n:20,on:true}],ids=[]
 for(const [i] of recipes.entries()){
   const s=preset(i,base)
   assert.ok(!s.base[0].on&&base[0].on)
   const panels=new Set()
   for(const x of s.active){
     assert.ok(['main','sub','sub2','sub3'].includes(x.panel))
     if(x.panel!=='main'){assert.ok(!panels.has(x.panel));panels.add(x.panel)}
     compute(x.id,x.p,data)
   }
   ids.push(s.active.map(x=>x.id).join(' ')+(s.panes.vol?'':' VOL'))
 }
 assert.deepEqual(ids,['EMA EMA EMA MACD','VWAP EMA EMA RVOL','RSI KDJ BOLL','DC ATR VOL','MA MA MA MA MA MA','MA MA MACD KDJ VOL'])
 assert.deepEqual(preset(4,base).active.map(x=>x.p[0]),[5,10,20,60,120,250])
})
test('named chart snapshots are independent and reject duplicate names',()=>{
 const s=preset(0,[]),a=named([],' A ',s)
 s.active[0].p[0]=7
 assert.equal(a[0].active[0].p[0],20)
 assert.throws(()=>named(a,'A',s))
 assert.throws(()=>named(a,' ',s))
 const changed=named(a,'B',a[0],0)
 assert.equal(changed[0].name,'B')
 assert.equal(a[0].name,'A')
 assert.equal(named(a,'A',s,0)[0].active[0].p[0],7)
})
test('failed chart switch rolls back all earlier storage writes',()=>{
 const values=new Map([['layout','original']])
 const storage={getItem:k=>values.get(k)??null,setItem(k,v){if(k==='bad')throw Error();values.set(k,v)},removeItem:k=>values.delete(k)}
 assert.throws(()=>persist(storage,{backup:{},layout:{},bad:1}))
 assert.deepEqual([...values],[['layout','original']])
})

test('live study passes match full history after edits, append, replay and period changes',()=>{
 const {createStudyCache,calculated}=require('../src/indicators'),begin=createStudyCache()
 const bars=data.slice(0,145).map(r=>({...r}))
 function check(period='D'){
   const pass=begin(bars,period)
   for(const d of catalog){
     const p=d.params.map(x=>x[1])
     assert.deepEqual(calculated(d.id,p,bars,period,pass),compute(d.id,p,bars,period),d.id)
   }
 }
 check()
 bars.at(-1).c+=1;bars.at(-1).v+=100
 check()
 bars.push(...data.slice(145))
 check()
 bars[12].h+=8;bars[30].c-=2
 check()
 check('W')
 bars.length=3
 check('W')
 bars[2].c+=1
 check('W')
})

test('rolling channel handles equal highs, missing prices and long windows',()=>{
 const bars=data.map((r,i)=>({...r,h:i===20?null:i%5+5,l:i%2}))
 for(const n of [2,12,90,250]){
   const [,high,low]=compute('DC',[n],bars)
   bars.forEach((_,i)=>{
     const w=bars.slice(Math.max(0,i+1-n),i+1)
     assert.equal(high.values[i],w.length<n||w.some(r=>r.h===null)?null:Math.max(...w.map(r=>r.h)))
     assert.equal(low.values[i],w.length<n?null:Math.min(...w.map(r=>r.l)))
   })
 }
})
test('unchanged pass reuses studies but never caches a changed last candle',()=>{
 const {createStudyCache,calculated}=require('../src/indicators')
 const bars=data.map(r=>({...r})),begin=createStudyCache()
 const next=()=>calculated('KDJ',[9,3,3],bars,'D',begin(bars,'D'))
 const first=next()
 assert.equal(first,next())
 bars.at(-1).c+=0.25
 const updated=next()
 assert.notEqual(updated,first)
 assert.deepEqual(updated,compute('KDJ',[9,3,3],bars))
})

test('live checkpoints preserve exact decimal windows, warm-up and old snapshots',()=>{
 const {createStudyCache,calculated}=require('../src/indicators')
 const begin=createStudyCache(),bars=[]
 const studies=[['RSI',[1]],['RSI',[14]],['ATR',[5]],['ATR',[1]],['OBV',[]],['A/D',[]],['PVT',[]],['VOL',[]],['MA',[1]],['MA',[17]],['VMA',[7]],['RVOL',[7]],['MACD',[3,9,4]],
   ['KDJ',[8,2,3]],['KDJ',[1,1,1]],['BOLL',[17,2.5]],['BBW',[17,2.5]],['%B',[17,2.5]]]
 let previous=[]
 function check(){
   const pass=begin(bars,'D')
   const next=studies.map(([id,p])=>{
     const value=calculated(id,p,bars,'D',pass),reference=compute(id,p,bars)
     assert.deepEqual(value,reference,id+' at '+bars.length)
     return {value,reference}
   })
   for(const {value,reference} of previous)assert.deepEqual(value,reference)
   previous=next
 }
 for(let i=0;i<65;i++){
   const c=i<12?10.11:Math.sin(i*.2)+11.12
   bars.push({date:String(i),c,o:c,h:c,l:c,v:i<18?0:i*10.75})
   check()
   if(i>=12){bars[i].c+=.001;bars[i].h+=.01;check()}
 }
 for(let i=0;i<30;i++){
   bars.at(-1).v+=.5;bars.at(-1).c-=.0001
   if(i===15)bars[3].c+=.01
   check()
 }
})

test('column snapshots keep published volume independent across replacement and truncation',()=>{
 const {calculated,createStudyCache}=require('../src/indicators')
 const bars=data.slice(0,20).map(r=>({...r})),begin=createStudyCache()
 const study=()=>calculated('VOL',[],bars,'D',begin(bars,'D'))[0].values
 const first=study(),copy=first.slice()
 bars[3].v+=200
 assert.deepEqual(study(),bars.map(r=>r.v))
 bars.length=5
 assert.deepEqual(study(),bars.map(r=>r.v))
 assert.deepEqual(first,copy)
})
test('basic Bollinger output stays bit-identical to the original variance window',()=>{
 const c=data.map(r=>r.c)
 for(const n of [2,20,250]){
   const m=market.sma(c,n)
   const s=m.map((v,i)=>v===null?null:2*Math.sqrt(c.slice(i-n+1,i+1).reduce((t,x)=>t+(x-v)**2,0)/n))
   assert.deepEqual(market.bands(c,n),[m,m.map((v,i)=>v===null?null:v+s[i]),m.map((v,i)=>v===null?null:v-s[i])])
 }
})
