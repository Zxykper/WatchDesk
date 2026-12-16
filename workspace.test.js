const test=require('node:test')
const assert=require('node:assert/strict')
require('./market');require('./tdx')
const {evaluateRule,series,locate}=require('./workspace')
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

const {orderedStocks,reorder,tileRange,alternate}=require('./workspace')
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

const {segmentDistance,difference}=require('./workspace')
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
 const context=vm.createContext({market,tdx,console,clearInterval,selection:0,wanted:0,minuteMode:()=>false,devicePixelRatio:1,
   ResizeObserver:class{observe(){}},document:{body:{classList:classes},documentElement:{style:{setProperty:noop}},
   querySelector(s){if(!els.has(s))els.set(s,el());return els.get(s)},createElement:el,querySelectorAll:()=>[],addEventListener:noop}})
 const run=s=>vm.runInContext(s,context)
 run(fs.readFileSync('app.js','utf8'))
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
