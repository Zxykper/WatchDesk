const test=require('node:test')
const assert=require('node:assert/strict')
require('../src/market');require('../src/tdx')
const {evaluateRule,series,locate}=require('../src/workspace')
test('price alerts trigger on threshold crossings only',()=>{
 const a={kind:'above',level:100},b={kind:'below',level:100}
 assert.deepEqual([101,99,100,103,104].map(v=>evaluateRule(a,v)),[false,false,true,false,false])
 assert.deepEqual([99,101,100,100,98].map(v=>evaluateRule(b,v)),[false,false,true,false,false])
})
test('MA cross and custom rule use a false to true transition',()=>{
 const r={kind:'gold',source:'信号:CROSS(MA(C,2),MA(C,3));'}
 const bars=[4,3,2,1].map(c=>({c}))
 assert.equal(evaluateRule(r,null,bars),false)
 bars.push({c:9})
 assert.equal(evaluateRule(r,null,bars),true)
 assert.equal(evaluateRule(r,null,bars),false)
 const custom={kind:'formula',source:'X:=5;提示:C>X;'}
 assert.equal(evaluateRule(custom,null,bars),false)
 assert.equal(evaluateRule(custom,null,[{c:4}]),false)
 assert.equal(evaluateRule(custom,null,[{c:6}]),true)
 assert.throws(()=>evaluateRule({source:'X:C;Y:C;'},null,bars))
 assert.throws(()=>evaluateRule({source:'X:BAD(C,1);'},null,bars))
})
test('chart anchors use trading time and survive viewport changes',()=>{
 const data=market.demo(31,30)
 assert.equal(locate(data,data[313].date),313)
 assert.equal(locate(data.slice(300),data[313].date),13)
 assert.equal(locate(data,'2040-01-01'),-1)
 assert.equal(locate(data,'2026-01-03'),-1)
 assert.equal(series({data},'W',false,false).at(-1).date,data.at(-1).date)
 assert.equal(series({data},5,false,false).length,0)
})

const {orderedStocks,reorder,tileRange,alternate}=require('../src/workspace')
test('custom watchlist order survives filtering without mutating source list',()=>{
 const stocks=['MSFT','AAPL','NVDA'].map(name=>({name,remote:true}))
 const sorted=reorder(stocks.map(s=>s.name),'MSFT','NVDA')
 assert.deepEqual(sorted,['AAPL','NVDA','MSFT'])
 assert.deepEqual(orderedStocks(stocks,sorted,true).map(s=>s.name),sorted)
 assert.deepEqual(orderedStocks(stocks,['NVDA'],true),[stocks[2]])
 assert.deepEqual(orderedStocks(stocks,['NVDA'],false),[stocks[2],stocks[0],stocks[1]])
 assert.equal(stocks[0].name,'MSFT')
})
test('independent panels clamp zoom and offset at series boundaries',()=>{
 const a=[1,2,3,4,5]
 assert.deepEqual(tileRange(a,3,0),[3,4,5])
 assert.deepEqual(tileRange(a,3,1),[2,3,4])
 assert.deepEqual(tileRange(a,3,25),[1,2,3])
 assert.deepEqual(tileRange(a,20,25),a)
})
test('one US ticker can fill four panels with unique default periods',()=>{
 for(const mode of ['D','W','M',1,5,15,30,60]){
   const all=[mode,...[0,1,2].map(i=>alternate(i,mode,true))]
   assert.equal(new Set(all).size,4)
 }
})

const {segmentDistance,difference}=require('../src/workspace')
test('line hit testing clamps to finite segment and handles single point',()=>{
 assert.equal(segmentDistance(4,5,0,0,8,0),5)
 assert.equal(segmentDistance(12,3,0,0,8,0),5)
 assert.equal(segmentDistance(1,2,4,6,4,6),5)
})
test('measurement calculates signed change and handles a zero baseline',()=>{
 assert.deepEqual(difference(80,100),{diff:20,pct:25})
 assert.deepEqual(difference(100,75),{diff:-25,pct:-25})
 assert.deepEqual(difference(0,8),{diff:8,pct:null})
})
function loadChart(){
 const vm=require('node:vm'),fs=require('node:fs')
 const noop=()=>{},els=new Map(),classes={toggle:noop,add:noop,remove:noop}
 const el=()=>({clientWidth:930,clientHeight:670,classList:classes,style:{},firstChild:{},replaceChildren(){},
  close:noop,getContext:()=>new Proxy({measureText:()=>({width:15})},{get:(t,k)=>t[k]??noop})})
 const context=vm.createContext({market,tdx,console,i18n:{locale:'zh-CN',t:s=>s,source:el=>el.textContent,own:el=>el},clearInterval,selection:0,wanted:0,minuteMode:()=>false,devicePixelRatio:1,
   ResizeObserver:class{observe(){}},document:{body:{classList:classes},documentElement:{style:{setProperty:noop}},
   querySelector(s){if(!els.has(s))els.set(s,el());return els.get(s)},createElement:el,querySelectorAll:()=>[],addEventListener:noop}})
 const run=s=>vm.runInContext(s,context)
 run(fs.readFileSync('src/app.js','utf8'))
 run("formulas={main:examples.cross[1],sub:examples.macd[1],sub2:examples.kdj[1],sub3:'动量:C-REF(C,5);'};refresh()")
 return run
}
test('reapplying appearance keeps each indicator in its own pane exactly once',()=>{
 const run=loadChart()
 const count=run('lines.length')
 run("document.body.dataset={};for(let i=0;i<3;i++)$('#applyTheme').onclick()")
 assert.equal(run('lines.length'),count)
 const main=run("$('#legend').innerHTML")
 assert.equal(main.match(/快线/g)?.length,1)
 assert.doesNotMatch(main,/DIF|MACD|RSI|动量/)
 assert.equal(run("$('#legend-sub').innerHTML").match(/MACD/g)?.length,1)
 assert.match(run("$('#legend-sub3').innerHTML"),/动量/)
 run("formulas.sub3='';refresh()")
 assert.equal(run("$('#legend-sub3').hidden"),true)
})
test('app replay isolates signals, preserves source and restores live data',()=>{
 const run=loadChart()
 const full=run('rows.length')
 const endValue=run('rows.at(-1).c')
 run("$('#replay').onclick();seekReplay(140)")
 assert.equal(run('rows.length'),140)
 assert.equal(run('lines.every(l=>l.values.length===140)'),true)
 assert.equal(run('new Set(lines.filter(l=>l.custom).map(l=>l.panel)).size'),4)
 const expected=run("market.sma(stock.data.slice(0,140).map(r=>r.c),20).at(-1)")
 assert.equal(run('lines[0].values.at(-1)'),expected)
 run("$('#nextBar').onclick()")
 assert.equal(run('rows.length'),141)
 run("$('#prevBar').onclick();seekReplay(-1)")
 assert.equal(run('rows.length'),1)
 run("$('#dateJump').onchange({target:{value:replay.all[90].date}})")
 assert.equal(run('rows.length'),91)
 run("$('#stopReplay').onclick()")
 assert.equal(run('rows.length'),full)
 assert.equal(run('rows.at(-1).c'),endValue)
})

const {geometry,matchTime}=require('../src/dashboard')
test('panes respect order, minimum price space, folded height and saved ratios',()=>{
 const sequence=['sub','vol','rsi']
 const layout=geometry(500,sequence,{vol:'fold',subSize:30})
 assert.deepEqual(layout.slots.map(s=>s.panel),sequence)
 assert.equal(layout.slots[0].base-layout.A,150)
 assert.equal(layout.slots[1].base-layout.slots[1].top,26)
 assert.equal(layout.slots.at(-1).base,500)
 for(let h=100;h<1200;h+=13){
   const {A,slots}=geometry(h,sequence,{volSize:80,rsiSize:70})
   assert.ok(A>=88)
   assert.ok(slots.every((p,i)=>p.top===(i?slots[i-1].base:A)&&p.base-p.top>=62))
   assert.equal(slots.at(-1)?.base??A,h)
 }
})
test('multi chart compact and zoom layouts preserve pane settings',()=>{
 const state={rsi:'fold'}
 assert.equal(geometry(150,['vol','rsi'],state).compact,true)
 assert.deepEqual(geometry(150,['vol','rsi'],state,'rsi'),{A:0,slots:[{panel:'rsi',top:0,base:150,fold:false}]})
 assert.equal(state.rsi,'fold')
 assert.equal(geometry(600,['vol','rsi'],state).slots.length,2)
})
test('crosshair maps minutes, skips gaps and never carries across days',()=>{
 const data=['09:30','09:35','09:50'].map(t=>({date:'2026-12-14 '+t}))
 assert.equal(matchTime(data,5,'2026-12-14 09:34'),0)
 assert.equal(matchTime(data,5,'2026-12-14 09:35'),1)
 assert.equal(matchTime(data,5,'2026-12-14 09:40'),-1)
 assert.equal(matchTime(data,5,'2026-12-14'),2)
 assert.equal(matchTime(data,5,'2026-12-15 09:35'),-1)
})
test('crosshair matches dates, Monday-based weeks and calendar months',()=>{
 const data=[undefined,{date:'2026-12-11'},{date:'2026-12-18'}]
 assert.equal(matchTime(data,'W','2026-12-14 13:22'),2)
 assert.equal(matchTime(data,'D','2026-12-14 13:22'),-1)
 assert.equal(matchTime(data,'D','2026-12-11 13:22'),1)
 assert.equal(matchTime(data.slice(-1),'M','2026-12-02'),0)
})
test('chart navigation and alert forms have unique IDs',()=>{
 const html=require('node:fs').readFileSync('src/index.html','utf8')
 const ids=Array.from(html.matchAll(/\sid="([^"]+)"/g),m=>m[1])
 assert.equal(ids.length,new Set(ids).size)
 assert.ok(ids.includes('alertPeriods')&&ids.includes('periods'))
})
test('signal feed filters before limiting, displays bar close and keeps custom signals',()=>{
 const {recentSignals}=require('../src/dashboard')
 const bars=Array.from({length:16},(_,i)=>({date:'2026-12-'+String(i+1).padStart(2,'0'),c:100+i}))
 const markers=[
  {text:'金叉',panel:'main',values:bars.map((_,i)=>i===0?0:null)},
  {text:'死叉',panel:'sub',values:bars.map((_,i)=>i?999:null)},
  {text:'突破',panel:'sub2',values:bars.map((_,i)=>i===15?1:null)}
 ]
 const all=recentSignals(bars,markers)
 assert.equal(all.length,12)
 assert.equal(all[0].close,115)
 assert.equal(all[1].text,'突破')
 assert.equal(recentSignals(bars,markers,'金叉')[0].index,0)
 assert.equal(recentSignals(bars,markers,'死叉').length,12)
 assert.deepEqual(recentSignals(bars,markers,'无'),[])
})

function notificationFixture(permission='default'){
 const calls={requests:0,notes:[],saved:[],focus:0}
 class Notification{
   static permission=permission
   static async requestPermission(){calls.requests++;return this.permission='granted'}
   constructor(title,options){calls.notes.push({title,...options});calls.current=this}
   close(){calls.closed=true}
 }
 const host={Notification,isSecureContext:true,focus(){calls.focus++}}
 const control=require('../src/workspace').desktopAlerts(host,{enabled:false,details:false},
   value=>calls.saved.push({...value}),state=>calls.state=state)
 return {control,host,calls}
}
test('notifications require explicit opt-in and conceal details by default',async()=>{
 const {control,calls}=notificationFixture()
 control.sync();control.notify('AAPL','125')
 assert.equal(calls.requests,0)
 assert.equal(calls.notes.length,0)
 await Promise.all([control.toggle(),control.toggle()])
 assert.equal(calls.requests,1)
 assert.equal(calls.state.active,true)
 control.notify('AAPL','125')
 assert.doesNotMatch(JSON.stringify(calls.notes),/AAPL|125/)
 calls.current.onclick()
 assert.ok(calls.closed&&calls.focus===1)
 control.details(true)
 control.notify('AAPL','125')
 assert.deepEqual(calls.notes[1],{title:'AAPL',body:'125'})
 await control.toggle()
 control.notify('AAPL','126')
 assert.equal(calls.notes.length,2)
 assert.deepEqual(calls.saved.at(-1),{enabled:false,details:true})
})
test('denied, unavailable and dismissed permissions never send notifications',async()=>{
 for(const state of ['denied','unsupported','dismissed','rejected']){
   const {control,host,calls}=notificationFixture(state==='denied'?'denied':'default')
   if(state==='unsupported')delete host.Notification
   if(state==='dismissed')host.Notification.requestPermission=async()=> 'default'
   if(state==='rejected')host.Notification.requestPermission=async()=>{throw Error('blocked')}
   await control.toggle()
   control.notify('stock','price')
   assert.equal(calls.notes.length,0)
   assert.equal(calls.state.active,false)
   assert.equal(calls.state.busy,false)
   assert.equal(calls.saved.length,0)
 }
})
test('revoked permissions and delivery errors do not break an alert',async()=>{
 const {control,host,calls}=notificationFixture('granted')
 await control.toggle()
 assert.equal(calls.requests,0)
 control.notify('test','test')
 calls.current.onerror()
 assert.match(calls.state.hint,/不可用/)
 host.Notification.permission='denied'
 control.notify('test','test')
 assert.equal(calls.notes.length,1)
 assert.equal(calls.state.active,false)
 host.Notification=class {static permission='granted';static requestPermission(){} constructor(){throw Error('blocked')}}
 assert.doesNotThrow(()=>control.notify('test','test'))
 assert.match(calls.state.hint,/不可用/)
})

const {rayEnd,channelGap,snapPrice,drawingHistory}=require('../src/workspace')
test('rays extend in the indicated direction including vertical and leftward lines',()=>{
 const a={x:50,y:40}
 assert.deepEqual(rayEnd(a,{x:40,y:40},100,80),{x:0,y:40})
 assert.deepEqual(rayEnd(a,{x:50,y:30},100,80),{x:50,y:0})
 assert.deepEqual(rayEnd(a,{x:60,y:50},100,80),{x:90,y:80})
 assert.deepEqual(rayEnd(a,a,100,80),a)
})
test('channel width uses price and candle index, not screen scale',()=>{
 const a={price:20,index:5},b={price:30,index:10}
 assert.equal(channelGap(a,b,{price:25,index:6}),3)
 assert.equal(channelGap(b,a,{price:19,index:6}),-3)
 assert.equal(channelGap(a,a,b),0)
})
test('magnet selects nearest extreme within ten pixels only',()=>{
 const bar={h:20,l:10}
 assert.equal(snapPrice(19,bar,v=>v*10),20)
 assert.equal(snapPrice(10.5,bar,v=>v*10),10)
 assert.equal(snapPrice(19,bar,v=>v*11),19)
})
test('drawing edits have deep snapshots, redo branching and bounded history',()=>{
 const h=drawingHistory(),a=[{a:{price:1}}]
 h.record(a);a[0].a.price=2
 const old=h.step(a,false)
 assert.equal(old[0].a.price,1)
 assert.equal(h.step(old,true)[0].a.price,2)
 h.step(a,false);h.record(old)
 assert.equal(h.can(true),false)
 for(let i=0;i<55;i++)h.record([i])
 for(let i=0;i<50;i++)assert.deepEqual(h.step([],false),[54-i])
 assert.equal(h.can(false),false)
})

const {cnTasks,alertBars,evaluateCN}=require('../src/workspace')
test('A-share alert groups share daily data and isolate each native minute scale',()=>{
 const rules=[15,30,60,'D','W','M',15].map(period=>({period,name:'000002.SZ',active:true}))
 const tasks=cnTasks([...rules,{...rules[0],active:false},{...rules[1],name:'600519.SH'}],new Set(['000002.SZ']))
 assert.deepEqual(tasks.map(t=>[t.scale,t.rules.length]),[[15,2],[30,1],[60,1],[0,3]])
 const snap={china:true,scale:15,data:[{t:1700000000,c:4}]}
 assert.equal(alertBars(snap,15)[0].c,4)
 assert.throws(()=>alertBars(snap,30),/周期/)
 assert.throws(()=>alertBars({...snap,stale:true},15),/更新/)
})
test('confirmed price uses prior close and each A-share period keeps its own baseline',()=>{
 const bars=[9,11,12].map((c,i)=>({date:'D'+i,c}))
 const r={kind:'above',level:10,confirm:true},other={...r}
 assert.equal(evaluateCN(r,bars.slice(0,2)),undefined)
 assert.match(evaluateCN(r,bars),/D1.*已确认/)
 assert.equal(evaluateCN(other,bars),undefined)
 assert.equal(evaluateCN(r,bars),undefined)
})
test('formula alerts only trigger on transition for all six market periods',()=>{
 for(const period of [15,30,60,'D','W','M']){
   const rule={period,kind:'formula',source:'信号:C>10;'}
   const snap=price=>({name:'600519.SH',scale:period,china:true,data:[{date:'2026-02-01',t:1769999999,c:price}]})
   assert.equal(evaluateCN(rule,alertBars(snap(9),period)),undefined)
   assert.match(evaluateCN(rule,alertBars(snap(11),period)),/11/)
   assert.equal(evaluateCN(rule,alertBars(snap(11),period)),undefined)
 }
})

const {cnBatch}=require('../src/workspace')
test('batch creates independent period rules and skips paused or active duplicates',()=>{
 const templates=[15,30,'D'].map(period=>({period,kind:'formula',source:'X:C>10;',active:true}))
 const result=cnBatch([],['A','B','B'],templates,new Map(),0)
 assert.equal(result.added.length,6)
 result.added[0].active=false
 result.added[0].previous=true
 assert.equal(result.added[1].active,true)
 const next=cnBatch(result.added,['A','B','C'],templates,new Map(),0)
 assert.equal(next.skipped,6)
 assert.deepEqual(next.added.map(r=>r.name),['C','C','C'])
 assert.equal(result.added[0].active,false)
})
test('each price alert gets a fresh baseline only from its own symbol',()=>{
 const ticks=new Map([['A',{time:99000,price:5}],['B',{time:95000,price:22}],['C',{time:1,price:12}]])
 const {added}=cnBatch([],['A','B','C','D'],[{kind:'above',level:10,period:null,previous:500}],ticks,100000)
 assert.deepEqual(added.map(r=>r.previous),[5,22,undefined,undefined])
 assert.deepEqual(added.map(r=>evaluateRule(r,11)),[true,false,false,false])
})
test('batch checks capacity after deduplication without partial writes',()=>{
 const names=Array.from({length:30},(_,i)=>String(i))
 const templates=[15,30,60,'D','W','M'].map(period=>({period,kind:'gold',source:'x'}))
 const {added}=cnBatch([],names,templates,new Map(),0)
 assert.equal(added.length,180)
 assert.equal(cnBatch(added,names,templates,new Map(),0).skipped,180)
 assert.throws(()=>cnBatch(added,['0'],[{kind:'death'}],new Map(),0),/未添加/)
 assert.throws(()=>cnBatch([],names.concat('X'),templates,new Map(),0),/未添加/)
 assert.equal(added.length,180)
})

test('two-session review joins by exchange symbol and separates missing listings',()=>{
 const {comparePools}=require('../src/workspace')
 const old=[{name:'000001.SZ',streak:1},{name:'600376.SH',streak:3}]
 const latest=[{name:'600376.SH',streak:4},{name:'000001.SH',streak:1}]
 const groups=comparePools(old,latest)
 assert.deepEqual(groups.both,[{name:'600376.SH',before:old[1],after:latest[0]}])
 assert.equal(groups.added[0].name,'000001.SH')
 assert.equal(groups.absent[0].name,'000001.SZ')
 assert.deepEqual(comparePools([],[]),{both:[],added:[],absent:[]})
})

test('mood counts actual streak advances and disjoint broken limits',()=>{
 const {moodPoint}=require('../src/workspace')
 const pool=(...streaks)=>({rows:streaks.map((streak,name)=>({name,streak})),total:streaks.length})
 const broken={rows:[{name:3}],total:1}
 const p=moodPoint('d',pool(1,2),pool(2,1,3),broken)
 assert.equal(p.promotion,50)
 assert.equal(p.failure,25)
 assert.equal(p.height,3)
 assert.equal(p.score,62.5)
 assert.equal(moodPoint('d',pool(1),pool(2),pool()).score,100)
 assert.equal(moodPoint('d',pool(1),pool(2),pool(1)).failure,null)
 assert.equal(moodPoint('d',null,pool(2),broken).score,null)
 assert.equal(moodPoint('d',pool(1),{...pool(2),total:2},broken).height,null)
 assert.equal(moodPoint('d',pool(1),pool(),broken).promotion,null)
 assert.equal(moodPoint('d',pool(1),pool(2),null).promotion,100)
 const duplicate={rows:[{name:1},{name:1}],total:2}
 assert.match(moodPoint('d',pool(1),duplicate,broken).reason,/重复/)
})

test('review import deduplicates, skips existing symbols, limits concurrency and retries failures',async()=>{
 const {importReview}=require('../src/workspace')
 const active=new Set(['A']),calls=[],progress=[]
 let running=0,peak=0
 const failed=await importReview(['A','B','B','C','D','E'],s=>active.has(s),async s=>{
   calls.push(s);peak=Math.max(peak,++running)
   await Promise.resolve()
   running--
   if(s==='C')throw Error('offline')
   active.add(s)
 },(name,ok,n)=>progress.push(n))
 assert.equal(peak,3)
 assert.deepEqual(calls,['B','C','D','E'])
 assert.deepEqual(progress,[1,2,3,4,5])
 assert.deepEqual(failed,['C'])
 assert.deepEqual(await importReview(failed,s=>active.has(s),s=>active.add(s),()=>{}),[])
})

test('stopping a review import finishes in-flight additions and retains unstarted symbols',async()=>{
 const {importReview}=require('../src/workspace')
 const saved=new Set()
 let stop=false
 const remaining=await importReview(['a','b','c','d','e','e'],s=>saved.has(s),async s=>saved.add(s),()=>{stop=true},()=>stop)
 assert.deepEqual(remaining,['d','e'])
 assert.equal(saved.size,3)
})

test('matrix separates stale history from new signals and suppresses repeat triggers',()=>{
 const {matrixSignals,matrixChanges}=require('../src/workspace'),seen=new Map()
 const bars=[1,2,3,4].map(n=>({date:'d'+n}))
 const configs=[{name:'A',config:{type:'TDX'}},{name:'B',config:{type:'MA',slow:20}}]
 const run=confirmed=>matrixSignals(bars,'D',configs,3,confirmed,()=>['','','金叉','死叉'])
 const r=run(false)
 assert.equal(r.short,'B')
 assert.equal(r.latest[0].signal,'死叉')
 assert.equal(run(true).latest[0].date,'d3')
 assert.deepEqual(matrixChanges(seen,'x',r.latest),[])
 assert.deepEqual(matrixChanges(seen,'x',[]),[])
 assert.deepEqual(matrixChanges(seen,'x',r.latest),[])
 assert.equal(matrixChanges(seen,'x',run(true).latest).length,1)
 assert.deepEqual(matrixChanges(seen,'y',r.latest),[])
 assert.throws(()=>matrixSignals([],'D',configs,1,false,()=>[]),/不足/)
})
test('Windows tray bridge requires explicit opt-in and masks sensitive details',async()=>{
 const calls=[],webview={postMessage:m=>calls.push(m),addEventListener:()=>{}}
 const service=require('../src/workspace').desktopAlerts({watchDeskNativeNotifications:true,chrome:{webview}},{enabled:false,details:false},()=>{},()=>{})
 service.notify('AAPL','123')
 assert.equal(calls.length,0)
 await service.toggle()
 service.notify('AAPL','123')
 assert.doesNotMatch(calls[0],/AAPL|123/)
 service.details(true);service.notify('AAPL','123')
 assert.equal(calls[1],'watchdesk-alert:AAPL\n123')
 await service.toggle();service.notify('AAPL','124')
 assert.equal(calls.length,2)
})

test('patterns exclude empty bars and require a break of previous highs',()=>{
 const {patterns}=require('../src/workspace')
 const data=Array.from({length:21},(_,i)=>({date:String(i),o:3,h:4,l:1,c:2,v:100}))
 data[20]={date:'20',o:2,h:6,l:1,c:5,v:10}
 assert.match(patterns(data)[0].text,/看涨吞没.*突破/)
 data[20].placeholder=true
 assert.equal(patterns(data).length,0)
})

test('watch thumbnail keeps actual extremes, session progress and order',()=>{
 const {thumbnail}=require('../src/dashboard')
 const source=Array.from({length:121},(_,i)=>[1+29*i/120,10+Math.sin(i)*2])
 source[25][1]=1;source[91][1]=19
 const result=thumbnail(source)
 assert.ok(result.length<=17)
 assert.deepEqual(result[0],source[0])
 assert.deepEqual(result.at(-1),source.at(-1))
 assert.ok(result.includes(source[25])&&result.includes(source[91]))
 assert.ok(result.every((p,i)=>!i||p[0]>result[i-1][0]))
})

const {clampWidgetRect,clampOpacity,clampBottomHeight,detectSnapZone,normalizeWidgets,defaultWidgetRect,widgetMeta,DEFAULT_OPACITY,DEFAULT_BOTTOM_H}=require('../src/widgets')
test('floating widget geometry clamps titlebar and controls inside shrinking viewports',()=>{
 const r=clampWidgetRect({x:2000,y:1200,w:900,h:900},{width:800,height:600},widgetMeta.watch)
 assert.ok(r.x>=6&&r.x+r.w<=794)
 assert.ok(r.y>=52&&r.y<=600-36-6)
 assert.ok(r.w<=788&&r.h<=600-52-6)
 const tiny=clampWidgetRect({x:-40,y:-10,w:50,h:40},{width:360,height:300},widgetMeta.cnBook)
 assert.equal(tiny.x,6)
 assert.equal(tiny.y,52)
 assert.ok(tiny.w>=220&&tiny.h>=210)
 const kb=defaultWidgetRect('keyboard',{width:1280,height:720})
 assert.ok(kb.x>=6&&kb.x+kb.w<=1274&&kb.y>=52)
 assert.equal(DEFAULT_OPACITY,50)
 assert.equal(clampOpacity(undefined),50)
 assert.equal(clampOpacity('bad'),50)
 assert.equal(clampOpacity(5),20)
 assert.equal(clampOpacity(180),100)
 assert.equal(clampOpacity(65.4),65)
 assert.equal(clampBottomHeight(undefined,900),DEFAULT_BOTTOM_H)
 assert.equal(clampBottomHeight(40,900),140)
 assert.ok(clampBottomHeight(999,900)<=440)
 // Edge-snap detection for right & bottom chart zones (+ Alt suppression)
 const b={chartLeft:46,chartRight:1130,chartTop:153,chartBottom:866,footerTop:866,sidebarRight:1440,hasSidebar:true,hasBottom:false}
 assert.equal(detectSnapZone({x:1120,y:400,altKey:false},b),'right')
 assert.equal(detectSnapZone({x:1260,y:400,altKey:false},b),'right')
 assert.equal(detectSnapZone({x:500,y:835,altKey:false},b),'bottom')
 assert.equal(detectSnapZone({x:500,y:450,altKey:false},b),'')
 assert.equal(detectSnapZone({x:1260,y:400,altKey:true},b),'')
 assert.equal(detectSnapZone({x:500,y:835,altKey:true},b),'')
 const bNoSide={...b,chartRight:1440,sidebarRight:1440,hasSidebar:false}
 assert.equal(detectSnapZone({x:1410,y:400,altKey:false},bNoSide),'right')
})
test('floating widget persistence isolates markets and tolerates legacy or corrupt payloads',()=>{
 assert.deepEqual(normalizeWidgets(null,['watch','eventBox','paper','ticket','alerts','keyboard']),{})
 assert.deepEqual(normalizeWidgets(['bad'],['watch']),{})
 const raw={
   watch:{floating:true,collapsed:true,closed:false,dockZone:'bottom',x:9999,y:10,w:320,h:400,z:15,opacity:75},
   cnBook:{floating:false,dockZone:'bottom',x:100,y:100,w:280,h:300,z:12},
   paper:{floating:false,dockZone:'right',x:40,y:500,w:580,h:260,z:18,opacity:5},
   ticket:{floating:true,x:700,y:160,w:300,h:500,z:19},
   alerts:{floating:false,dockZone:'bottom',x:600,y:500,w:320,h:340,z:21,opacity:120},
   keyboard:{floating:false,dockZone:'invalid',x:500,y:80,w:320,h:420,z:20},
   unknown:{floating:true,x:10,y:10,w:200,h:200}
 }
 const us=normalizeWidgets(raw,['watch','eventBox','paper','ticket','alerts','keyboard'],{width:1024,height:720})
 assert.equal(Object.hasOwn(us,'cnBook'),false)
 assert.equal(Object.hasOwn(us,'unknown'),false)
 assert.equal(us.watch.floating,true)
 assert.equal(us.watch.dockZone,'')
 assert.equal(us.watch.collapsed,true)
 assert.equal(us.watch.opacity,75)
 assert.equal(us.paper.opacity,20)
 assert.equal(us.paper.dockZone,'right')
 assert.equal(us.alerts.opacity,100)
 assert.equal(us.alerts.dockZone,'bottom')
 assert.equal(us.keyboard.dockZone,'')
 assert.equal(Object.hasOwn(us.ticket,'opacity'),false)
 assert.ok(us.watch.x+us.watch.w<=1018&&us.watch.y>=52)
 assert.equal(us.keyboard.z,20)
 const cn=normalizeWidgets(raw,['watch','cnBook','eventBox','paper','ticket','alerts','keyboard'],{width:1024,height:720})
 assert.equal(cn.cnBook.dockZone,'bottom')
 assert.equal(cn.cnBook.floating,false)
})

test('auction snapshot rejects continuous, stale, wrong-day and inconsistent trades',()=>{
 const {auctionSample}=require('../src/workspace')
 const date='2026-12-31',time=Date.parse(date+'T09:25:01+08:00')
 const tick={time,prev:10,open:11,price:11,amountWan:110,shares:100000}
 assert.equal(auctionSample(date,tick,time).amount,1100000)
 for(const change of [{time:time-2000},{time:time+299000},{open:12},{amountWan:1},{shares:0},{prev:null},{noTrades:true}]){
   assert.equal(auctionSample(date,{...tick,...change},time),null)
 }
 assert.equal(auctionSample(date,tick,time+121000),null)
 assert.equal(auctionSample('2026-12-30',tick,time),null)
 assert.equal(auctionSample(date,{...tick,time:time+299000},time+299000),null)
})
test('auction ranks use only locked trades and complete prior factors',()=>{
 const {auctionRank}=require('../src/workspace')
 const r={name:'A',industry:'IT',floatValue:1e9,dayAmount:1e8,fund:5e7,breaks:1,streak:2}
 const bid={open:11,prev:10,amount:5e6},w=[1,1,1,1,1,1,1]
 const pool=[r,{...r,name:'B',streak:3},{...r,name:'C',fund:null}]
 const list=auctionRank(pool,{A:bid,C:bid},w)
 assert.equal(list[0].name,'A')
 assert.equal(list[0].group.top,3)
 assert.equal(list[0].score,72)
 assert.equal(list[1].score,null)
 assert.equal(list[2].score,null)
 assert.equal(auctionRank(pool,{A:bid},[0,0,0,0,0,1,0])[0].score,50)
})

test('next observation session skips holidays and stops at the verified calendar boundary',()=>{
 const {nextObservationDay}=require('../src/workspace')
 assert.equal(nextObservationDay('2026-12-31'),'2027-01-04')
 assert.equal(nextObservationDay('2027-12-31'),null)
 assert.equal(nextObservationDay('bad date'),null)
})
test('review facts use the exact trading date and distinguish missing data from zero',()=>{
 const {observationFacts}=require('../src/workspace')
 const r={name:'600519.SH',title:'Example'},other={name:'000001.SZ',bid:{},score:99}
 const f={rows:[{date:'2026-12-31',net:0},{date:'2027-01-04',net:900}]}
 const a=observationFacts('2026-12-31',r,f,null,other)
 assert.equal(a.net,0);assert.equal(a.rating,null);assert.deepEqual(a.themes,[])
 assert.equal(observationFacts('2026-12-30',r,f).net,null)
})
test('local watch plan validation and AI projection keep notes and follow-up outcomes private',()=>{
 const {validObservationPlans,observationFacts,observationBrief}=require('../src/workspace')
 const item={...observationFacts('2026-12-31',{name:'600519.SH',title:'Example'}),note:'private',done:true}
 const plan={saved:1,date:'2026-12-31',next:'2027-01-04',partial:false,stale:false,score:null,promotion:null,failure:null,total:0,height:null,items:[item]}
 assert.ok(validObservationPlans(JSON.parse(JSON.stringify([plan]))))
 assert.equal(validObservationPlans([plan,plan]),false)
 assert.equal(validObservationPlans([{...plan,next:'2027-01-01'}]),false)
 assert.equal(validObservationPlans([{...plan,items:[item,item]}]),false)
 const brief=observationBrief({...plan,items:[{...item,outcome:42,positions:'sensitive'}]})
 assert.doesNotMatch(JSON.stringify(brief),/private|sensitive|outcome|done|note/)
})

test('plan fallback requires a matching final minute and preserves daily priority and source',()=>{
 const {planFlow,observationFacts,observationBrief}=require('../src/workspace')
 const date='2026-12-31',m={day:date,rows:[{x:240,time:'15:00',net:123}]}
 assert.equal(planFlow('2026-12-30',null,m,false),null)
 assert.equal(planFlow(date,null,{day:date,rows:[{x:239,time:'14:59',net:123}]},false),null)
 const daily={rows:[{date,net:0}]}
 assert.equal(planFlow(date,daily,m,false),daily)
 const row=observationFacts(date,{name:'600519.SH'},planFlow(date,null,m,false))
 assert.equal(row.net,123)
 assert.equal(observationBrief({items:[row]}).items[0].closing,true)
})

test('auction core only ranks complete samples and freezes membership when new scores arrive',()=>{
 const {quantRank}=require('../src/workspace')
 const row={industry:'test',streak:1,breaks:0,floatValue:1e9,fund:1e6,dayAmount:1e7}
 const day={pool:['600519.SH','000001.SZ','600036.SH'].map((name,i)=>({...row,title:'Example',name,streak:i+1})),samples:{}}
 const weights=[20,20,15,15,10,10,10]
 const bid={prev:10,open:10,amount:1e6}
 day.samples['600519.SH']=bid
 assert.equal(quantRank(day,weights,10,0,true).core.length,1)
 day.samples['000001.SZ']={...bid,open:11}
 const fresh=quantRank(day,weights,1,0,true)
 assert.equal(fresh.core[0].name,'000001.SZ')
 assert.equal(fresh.rest[0].name,'600519.SH')
 assert.equal(quantRank(day,weights,1,0,true,['600519.SH']).core[0].name,'600519.SH')
})
test('pool tracking rejects stale, reordered and wrong-day prices and tracks observed peak and drawdown',()=>{
 const {quantTick}=require('../src/workspace')
 const t=Date.parse('2026-12-31T09:32:00+08:00'),r={name:'600519.SH',date:'2026-12-31',added:t}
 function take(price,time,now=time){return quantTick(r,{price,name:r.name,time},now)}
 assert.equal(take(10,t,t+92000),false)
 assert.ok(take(10,t));assert.ok(take(12,t+1000));assert.ok(take(9,t+2000))
 assert.equal(take(13,t+1000),false);assert.equal(take(13,t+86400000),false)
 assert.deepEqual([r.first,r.peak,r.last,r.draw],[10,12,9,-25])
})
test('large batch windows include boundary minutes and exclude auction batches from directional totals',()=>{
 const {quantStats}=require('../src/workspace')
 const rows=[['09:25',0],['09:30',1],['09:31',1],['09:32',-1],['09:33',0],['09:34',1],['09:35',1]].map(([t,side])=>({time:t+':02',price:10,lots:200,side}))
 const r=quantStats(rows,'09:30','09:34',20)
 assert.deepEqual([r.buy,r.sell,r.net,r.neutral,r.count,r.longest],[600000,200000,400000,200000,5,2])
 assert.deepEqual(r.levels,[[10,1000000]])
 assert.equal(quantStats(rows,'09:25','15:00',21).count,0)
})
test('theme overlap merges symbols without assigning limit-up streaks from partial pools',()=>{
 const {quantThemes}=require('../src/workspace')
 const a={name:'600519.SH',change:1},b={name:'000001.SZ',change:5}
 const groups=[{title:'A',members:[a,a,b]},{title:'B',members:[a]}]
 const d=quantThemes(groups,{rows:[a],total:2})
 assert.equal(d.length,2);assert.deepEqual(d[0].topics,['A','B']);assert.equal(d[0].seal,undefined)
})
test('core archive validates imported bounds and round-trips ordered locks',()=>{
 const {quantValid}=require('../src/workspace')
 const d={date:'2026-12-31',entries:[],limit:10,minimum:30,locked:true,omit:true,weights:[20,20,15,15,10,10,10],order:['600519.SH']}
 assert.ok(quantValid(JSON.parse(JSON.stringify([d]))))
 assert.ok(!quantValid([{...d,limit:31}]))
 assert.ok(!quantValid([{...d,order:['bad']}]))
 assert.ok(!quantValid([d,d]))
})
