const test=require('node:test')
const assert=require('node:assert/strict')
const cn=require('../src/china')
require('../src/market')
test('A share symbols keep leading zeros and only route to their own exchange',async()=>{
 for(const [input,id] of [['600519','600519.SH'],['sh600519','600519.SH'],['000001','000001.SZ'],['BJ.920001','920001.BJ'],['688981','688981.SH'],['300750','300750.SZ']])assert.equal(cn.code(input),id)
 for(const input of ['AAPL','SPY','600519.SZ','600519.US','600519&klt=1','00001',''])assert.equal(cn.code(input),'')
 for(const q of ['茅台','GZMT','600519.SH'])assert.equal(cn.search(q)[0].name,'600519.SH')
 assert.equal(cn.search('600000')[0].name,'600000.SH')
 for(const route of ['minutes','history','snapshot'])await assert.rejects(cn.api(route,'AAPL'))
})
test('Eastmoney normalizes volume and rejects a wrong symbol, bad bar or reversed dates',()=>{
 const raw={data:{code:'000001',name:'平安银行',klines:['2026-12-15,11,12,13,10,11','2026-12-16,12,12,12,10,12']}}
 const item=cn.daily('000001.SZ',raw)
 assert.deepEqual(item.data[0],{date:'2026-12-15',o:11,c:12,h:13,l:10,v:1100})
 assert.throws(()=>cn.daily('600519.SH',raw))
 raw.data.klines.reverse()
 assert.throws(()=>cn.daily(item.name,raw))
 raw.data.klines[0]='2026-12-14,1,2,1,1,1'
 assert.throws(()=>cn.daily(item.name,raw))
})
test('Chinese minutes bucket at session opens and exclude lunch without creating missing bars',()=>{
 const raw=['09:31','09:35','11:30','12:31','13:01','15:00'].map(t=>({day:'2026-12-16 '+t+':00',open:'1',close:'2',high:'2',low:'1',volume:'80'}))
 const snap=cn.minutes('600519.SH',raw)
 const bars=market.intraday(snap,60,false)
 assert.deepEqual(bars.map(r=>r.date.slice(11)),['09:30','10:30','13:00','14:00'])
 assert.equal(bars[0].v,160)
 assert.equal(market.intraday(snap,5,false).length,4)
 assert.throws(()=>cn.minutes('600519.SH',raw.reverse()))
})
test('snapshots only include requested instruments and use Beijing timestamps',()=>{
 const line='v_bj920001="62~纬达光电~920001~9.22~9.25'+'~'.repeat(26)+'20261216153202~";'
 assert.deepEqual(cn.quotes(['920001.BJ'],line),[{name:'920001.BJ',price:9.22,prev:9.25,time:Date.parse('2026-12-16T07:32:02Z')}])
 assert.deepEqual(cn.quotes(['000001.SZ'],line),[])
})
test('startup serves the market selector before loading any chart scripts',async t=>{
 const {server}=require('../server')
 server.listen(0,'127.0.0.1')
 await require('node:events').once(server,'listening')
 t.after(()=>server.close())
 const root='http://127.0.0.1:'+server.address().port
 for(const path of ['/','/index.html','/?market=x']){
   const html=await (await fetch(root+path)).text()
   assert.match(html,/选择看盘市场/)
   assert.doesNotMatch(html,/quotes\.js/)
 }
 for(const m of ['us','cn'])assert.match(await (await fetch(root+'/?market='+m)).text(),/switchMarket/)
 assert.equal((await fetch(root+'/api/cn/history?q=AAPL')).ok,false)
 assert.equal((await fetch(root+'/api/history?q=600519.SH')).ok,false)
})

test('Chinese search ranks exact matches, local nicknames, initials and partial names',()=>{
 const sample=[
   ['601398','工商银行','gsyh'],['000651','格力电器','gldq'],['301260','格力博','glb'],
   ['000002','万 科Ａ','wka'],['920002','万达轴承','wdzc'],['000004','国华退','ght'],
   ['830000','旧代码','jdm']
 ]
 const rows=cn.parseDirectory([...sample.map(([code,zwjc,pinyin])=>({category:'A股',code,zwjc,pinyin})),
   {category:'B股',code:'000001',zwjc:'不要显示'}])
 assert.equal(rows.length,5)
 for(const q of ['工商银行','工行','中国工商银行','银行','ＧＳＹＨ','gsyh','SH601398']){
   assert.equal(cn.search(q,rows)[0].name,'601398.SH')
 }
 assert.equal(cn.search('万科a',rows)[0].name,'000002.SZ')
 assert.equal(cn.search('万达',rows)[0].name,'920002.BJ')
 assert.deepEqual(cn.search('格力',rows).map(s=>s.name),['000651.SZ','301260.SZ'])
 assert.deepEqual(cn.search('未知',rows),[])
 assert.deepEqual(cn.search(' ',rows),[])
})

test('directory shares concurrent downloads and keeps cached names when offline',async t=>{
 const fs=require('node:fs/promises'),path=require('node:path')
 const folder=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'wd-cn-'))
 t.after(()=>fs.rm(folder,{force:true,recursive:true}))
 const file=path.join(folder,'index.json')
 const stockList=Array.from({length:1100},(_,i)=>({category:'A股',code:String(600000+i),zwjc:'示例'+i,pinyin:'sl'+i}))
 let calls=0
 const fresh=cn.createDirectory(file,async()=>{calls++;return JSON.stringify({stockList})})
 const [a,b]=await Promise.all([fresh(),fresh()])
 assert.equal(calls,1)
 assert.equal(a,b)
 assert.equal(a.length,1100)
 const offline=async()=>{calls++;throw Error('offline')}
 assert.equal((await cn.createDirectory(file,offline)()).length,1100)
 assert.equal(calls,1)
 await fs.writeFile(file,JSON.stringify({saved:0,rows:stockList}))
 const retry=cn.createDirectory(file,offline)
 assert.equal(cn.search('示例100',await retry())[0].name,'600100.SH')
 assert.equal((await retry()).length,1100)
 assert.equal(calls,2)
 assert.equal(cn.search('600006',await cn.createDirectory(file+'.missing',offline)())[0].name,'600006.SH')
})

test('native minute intervals map end stamps to Beijing session starts without changing prices',()=>{
 for(const scale of [1,5,15,30,60]){
   const raw=[570+scale,690,780+scale,900].map((m,i)=>({
     day:'2026-12-16 '+String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')+':00',
     open:3+i,high:4+i,low:3+i,close:4+i,volume:12+i
   }))
   const snap=cn.minutes('000002.SZ',raw,scale)
   const bars=market.intraday(snap,scale,false)
   assert.equal(bars.length,4)
   assert.equal(bars[0].date,'2026-12-16 09:30')
   assert.equal(bars[2].date,'2026-12-16 13:00')
   assert.deepEqual(bars.map(b=>b.v),[12,13,14,15])
   assert.equal(bars[3].t+scale*60,Date.parse('2026-12-16T15:00:00+08:00')/1000)
 }
})
test('native history and expanded requests stay separate by symbol, interval and depth',async t=>{
 const previous=global.fetch
 t.after(()=>{global.fetch=previous})
 const urls=[]
 global.fetch=async url=>{
   urls.push(new URL(url))
   return Response.json([{day:'2026-12-16 15:00:00',open:3,high:4,low:3,close:4,volume:100}])
 }
 const get=(scale,more)=>cn.api('minutes','000002.SZ',false,scale,more)
 for(const [scale,more] of [[15,false],[60,false],[15,true],[15,true]]){
   const result=await get(scale,more)
   assert.equal(result.scale,scale)
   assert.equal(result.expanded,more)
 }
 await assert.rejects(get(7,false))
 assert.deepEqual(urls.map(u=>[u.searchParams.get('scale'),u.searchParams.get('datalen')]),[['15','1023'],['60','1023'],['15','1970']])
})

test('cached minute labels follow timestamp changes without freezing price or volume',()=>{
 const row={day:'2026-12-16 09:45:00',open:3,high:4,low:3,close:4,volume:80}
 const snap=cn.minutes('600519.SH',[row],15)
 const first=market.intraday(snap,15,false)
 snap.data[0].c=3.5
 snap.data[0].v=90
 const second=market.intraday(snap,15,false)
 assert.equal(first[0].c,4)
 assert.equal(second[0].c,3.5)
 assert.equal(second[0].v,90)
 snap.data[0].t+=900
 assert.equal(market.intraday(snap,15,false)[0].date,'2026-12-16 09:45')
})
test('fresh directory replaces old search index and broad results stay bounded',()=>{
 const entries=Array.from({length:100},(_,i)=>[String(i),'银行'+i,'YH'])
 assert.equal(cn.search('银行',entries).length,50)
 assert.equal(cn.search('银行99',entries)[0].name,'99')
 assert.deepEqual(cn.search('银行99',entries.slice(0,90)),[])
})

test('indices use qualified IDs even when the digits overlap a listed stock',async()=>{
 const indices=await cn.api('search','指数')
 assert.equal(indices.length,6)
 for(const {name,title} of indices){
   assert.equal(cn.code(name),name)
   assert.equal(cn.search(title)[0].name,name)
   await assert.rejects(cn.api('adjusted',name))
 }
 assert.equal(cn.code('SH000001'),'000001.SH')
 assert.deepEqual(cn.search('000001').map(x=>x.name),['000001.SZ','000001.SH'])
 assert.throws(()=>cn.daily('000001.SH',{data:{code:'000001',market:0,name:'平安银行',klines:['2026-01-05,10,10,10,10,1','2026-01-06,10,10,10,10,1']}}))
})
test('quote limits use supplied prices and reject missing, inconsistent or index fields',()=>{
 function tick(id,upper,lower){
   const f=[]
   f[0]='v_'+id.slice(-2).toLowerCase()+id.slice(0,6)+'="'
   f[2]=id.slice(0,6);f[3]=12;f[4]=10;f[30]='20261216153202'
   f[47]=upper;f[48]=lower
   return cn.quotes([id],f.join('~'))[0]
 }
 assert.equal(tick('300750.SZ',12,8).upper,12)
 assert.equal(tick('300750.SZ',12,8).lower,8)
 for(const x of [tick('300750.SZ',11,9),tick('300750.SZ',-1,-1),tick('000001.SH',12,8)])assert.equal(x.upper,undefined)
})
test('adjusted and raw histories cache independently and preserve provider OHLC',async t=>{
 const prev=global.fetch
 t.after(()=>{global.fetch=prev})
 let calls=0
 global.fetch=async url=>{
   calls++
   const adj=new URL(url).searchParams.get('fqt')==='1'
   return Response.json({data:{code:'600519',market:1,name:'贵州茅台',klines:[adj?'2026-05-06,8,9,11,7,20':'2026-05-06,10,11,13,9,20','2026-05-07,9,9,10,8,15']}})
 }
 const raw=await cn.api('history','600519.SH')
 const fwd=await cn.api('adjusted','600519.SH')
 assert.deepEqual(fwd.data[0],{date:'2026-05-06',o:8,h:11,l:7,c:9,v:2000})
 assert.equal(raw.data[0].c,11)
 assert.equal((await cn.api('history','600519.SH')).data[0].o,10)
 assert.equal(calls,2)
})

test('mainland trend separates sessions and derives volume from cumulative lots',()=>{
 const raw={data:{sz000002:{qt:{sz000002:['51','万科A','000002','3','2.9']},data:{
   date:'20261216',data:['0930 3 10 3000','0931 3.1 15 4550','1130 3 20 6000','1200 3 20','1300 3 20 6000','1301 3 25','1500 3 30 9000','1530 3 45']
 }}}}
 const {points,prev,day}=cn.trend('000002.SZ',raw)
 assert.equal(day,'2026-12-16')
 assert.equal(prev,2.9)
 assert.deepEqual(points.map(p=>p.x),[0,1,120,121,240])
 assert.deepEqual(points.map(p=>p.volume),[10,5,5,5,5])
 assert.equal(points[1].avg,4550/1500)
 assert.equal(points[3].avg,null)
 assert.throws(()=>cn.trend('000001.SH',raw))
 raw.data.sz000002.data.data.push('1500 3 10')
 assert.throws(()=>cn.trend('000002.SZ',raw))
})
test('order book retains empty levels without inventing an index book',()=>{
 function snapshot(id){
   const f=[]
   f[0]='v_'+id.slice(-2).toLowerCase()+id.slice(0,6)+'="'
   f[2]=id.slice(0,6);f[3]=12;f[4]=10;f[30]='20261216153202'
   f[9]=11.99;f[10]=50;f[11]=11.98;f[12]=0;f[17]=11.95;f[18]=20
   f[19]=12.01;f[20]=17;f[27]=12.05;f[28]=30
   return cn.quotes([id],f.join('~'))[0]
 }
 const {asks,bids}=snapshot('000002.SZ').book
 assert.equal(bids.length,5)
 assert.equal(bids[1],null)
 assert.deepEqual(bids[0],{price:11.99,lots:50})
 assert.deepEqual(bids[4],{price:11.95,lots:20})
 assert.deepEqual(asks[0],{price:12.01,lots:17})
 assert.deepEqual(asks[4],{price:12.05,lots:30})
 assert.equal(snapshot('000001.SH').book,undefined)
})

test('index spark requests 20 unadjusted daily bars and caches separately',async t=>{
 const original=global.fetch,limits=[]
 t.after(()=>{global.fetch=original})
 global.fetch=async url=>{
   const params=new URL(url).searchParams
   limits.push([params.get('lmt'),params.get('fqt')])
   return Response.json({data:{code:'000688',market:1,name:'科创50',klines:['2026-05-06,8,9,11,7,20','2026-05-07,9,9,10,8,15']}})
 }
 for(const route of ['spark','spark','history'])assert.equal((await cn.api(route,'000688.SH')).data.length,2)
 assert.deepEqual(limits,[['20','0'],['1250','0']])
})

test('Tencent turnover fields preserve zero and omit missing or invalid values',()=>{
 const f=Array(40).fill('')
 f[0]='v_sz000002="51';f[2]='000002';f[3]='3';f[4]='2.96';f[30]='20261217110000'
 const read=()=>cn.quotes(['000002.SZ'],f.join('~'))[0]
 f[37]='44301';f[38]='1.53'
 assert.equal(read().amountWan,44301)
 assert.equal(read().turnoverPct,1.53)
 f[37]='0';f[38]='-'
 assert.equal(read().amountWan,0)
 assert.equal(read().turnoverPct,undefined)
 f[37]='';f[38]='-1'
 assert.equal(read().amountWan,undefined)
 assert.equal(read().turnoverPct,undefined)
})

test('local daily store survives restart and rejects stale or regressing snapshots',t=>{
 const fs=require('node:fs'),path=require('node:path')
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'wd-sql-'))
 const {open,merge}=require('../src/cnstore'),file=path.join(dir,'db')
 let db=open(file)
 t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true})})
 const a={name:'600000.SH',fetched:1,data:[{date:'2026-01-01',c:4},{date:'2026-01-02',c:5}]}
 const b={...a,fetched:2,data:[{date:'2026-01-02',c:6},{date:'2026-01-05',c:7}]}
 db.put(a);db.put(merge(a,b));db.put({...a,fetched:3})
 db.put({...b,fetched:4,stale:true})
 db.close();db=open(file)
 assert.deepEqual(db.get(a.name).data.map(x=>x.c),[4,6,7])
 assert.equal(db.list()[0].fetched,2)
 assert.throws(()=>merge(b,a),/早于/)
 assert.equal(db.get('000001.SH'),null)
})
test('bulk sync uses short updates and fallback history without live access',async t=>{
 const orig=global.fetch,limits=[]
 t.after(()=>{global.fetch=orig})
 const dates=[2,1,0].map(i=>new Date(Date.now()-i*86400000).toISOString().slice(0,10))
 global.fetch=async url=>{
   limits.push(new URL(url).searchParams.get('lmt'))
   const days=limits.length===1?dates.slice(0,2):dates.slice(1)
   return Response.json({data:{code:'601919',name:'测试',market:1,klines:days.map(d=>d+',9,10,11,8,10')}})
 }
 const name='601919.SH'
 await cn.api('sync',name,true)
 await cn.api('sync',name,true)
 assert.deepEqual(limits,['1250','20'])
 assert.equal((await cn.api('local',name))[0].data.length,3)
 global.fetch=async()=>{throw Error('offline')}
 assert.equal((await cn.api('history',name,true)).stale,true)
 await assert.rejects(cn.api('sync',name,true))
 await assert.rejects(cn.api('sync','000001.SH'))
 await assert.rejects(cn.api('local','AAPL'))
})

test('review normalizes limit prices, leading zero symbols and dates',()=>{
 const row={c:'000586',n:'汇源通信',p:11260,zdp:9.96,lbc:2,fbt:92500,hybk:'通信设备'}
 const raw={rc:0,data:{qdate:20261217,pool:[row,{...row,c:'invalid'}]}}
 const result=cn.parseReview('20261217',raw)
 assert.equal(result.length,1)
 assert.equal(result[0].price,11.26)
 assert.equal(result[0].first,'09:25:00')
 assert.equal(result[0].streak,2)
 assert.equal(result[0].name,'000586.SZ')
 assert.equal(cn.parseReview('20261216',raw).length,1)
 assert.throws(()=>cn.parseReview('20261218',raw),/日期/)
 assert.deepEqual(cn.parseReview('20261217',{rc:0,data:null}),[])
})
test('industry heat rejects invalid quotes and keeps fallback fields separate',()=>{
 const rows=cn.parseReview('sectors',{rc:0,data:{diff:{0:{f14:'电子',f3:-1.2,f6:500,f140:'002045'},1:{f14:'无行情',f3:'-',f6:500}}}})
 assert.equal(rows.length,1)
 assert.equal(rows[0].name,'002045.SZ')
 const backup=cn.sinaHeat('var data = {"a":"new_a,行业,10,0,0,-0.2,1,300,sh600519,1,1,1,贵州茅台"};')
 assert.equal(backup[0].name,'600519.SH')
 assert.equal(backup[0].members,10)
 assert.equal(backup[0].change,-0.2)
 assert.throws(()=>cn.sinaHeat('not JSON'))
})
test('review rejects invalid route keys before fetch',async()=>{
 await assert.rejects(cn.api('review','20261217&foo=1'),/无效/)
 await assert.rejects(cn.api('review','20260230'),/无效/)
})

test('broken limit pool accepts missing streaks and rejects an absent feed',()=>{
 const data={qdate:20261217,tc:1,pool:[{c:'002641',n:'公元股份',zbc:1}]}
 assert.equal(cn.parseReview('20261216',{rc:0,data},true)[0].name,'002641.SZ')
 assert.throws(()=>cn.parseReview('20261216',{rc:0,data:null},true),/炸板/)
})

test('profile financials preserve unavailable figures and match exchange identity',async()=>{
 const item={SECUCODE:'600519.SH',REPORTDATE:'2026-09-30 00:00:00',PARENT_NETPROFIT:0,XSMLL:null}
 const raw={result:{data:[item]}}
 const [r]=cn.parseProfile(item.SECUCODE,'reports',raw)
 assert.equal(r.date,'2026-09-30')
 assert.equal(r.profit,0)
 assert.equal(r.margin,null)
 assert.throws(()=>cn.parseProfile('600520.SH','reports',raw))
 await assert.rejects(cn.api('reports','000001.SH'),/仅支持/)
 await assert.rejects(cn.api('flow','AAPL'),/仅支持/)
})
test('flow values must match the symbol and have valid ordered numbers',()=>{
 const data={market:0,code:'000001',klines:['2026-12-16,-250','2026-12-17,0']}
 const parse=()=>cn.parseProfile('000001.SZ','flow',{data})
 assert.deepEqual(parse().map(r=>r.net),[-250,0])
 data.klines.reverse()
 assert.throws(parse)
 data.klines=['2026-12-16,-']
 assert.throws(parse)
 data.klines=['2026-12-16,123']
 data.market=1
 assert.throws(parse)
})

test('snapshot valuation fields preserve units and exclude nonnumeric placeholders',()=>{
 const fields=Array(50).fill('')
 Object.assign(fields,{2:'600519',3:'1512',4:'1514.02',30:'20261217161455',39:'23.01',44:'18901.23',45:'18901.23',46:'-'})
 const [t]=cn.quotes(['600519.SH'],'v_sh600519="'+fields.join('~')+'";')
 assert.equal(t.pe,23.01)
 assert.equal(t.capYi,18901.23)
 assert.equal(t.floatCapYi,18901.23)
 assert.equal(t.pb,undefined)
})

test('multi-day trend orders sessions and resets volume and VWAP each morning',()=>{
 const q=['','','000001']
 const rows=[{date:'20261217',prec:'11',data:['0930 12 3 3600','0931 13 5 6200']},
   {date:'20261216',prec:'10',data:['0930 11 4','1500 11 200']}]
 const raw={data:{sz000001:{qt:{sz000001:q},data:rows}}}
 const data=cn.fiveTrend('000001.SZ',raw)
 assert.deepEqual(data.dates,['2026-12-16','2026-12-17'])
 assert.equal(data.prev,10)
 assert.deepEqual(data.points.map(r=>r.volume),[4,196,3,2])
 assert.deepEqual(data.points.map(r=>r.x),[0,240,241,242])
 assert.equal(data.points[0].avg,null)
 assert.equal(data.points[2].avg,12)
 assert.equal(data.points[3].avg,12.4)
 assert.equal(data.points[2].prior,11)
 assert.throws(()=>cn.fiveTrend('600519.SH',raw))
 rows.push(rows[0])
 assert.throws(()=>cn.fiveTrend('000001.SZ',raw),/重复/)
})
test('quote strip reads ratio, prices, amplitude and inner and outer volumes without fabricating missing values',()=>{
 const f=Array(51).fill('')
 Object.assign(f,{2:'600519',3:'1512',4:'1514.02',5:'1508',7:'12543',8:'11366',30:'20261217161455',33:'1524.1',34:'1506.06',43:'1.19',49:'0.7'})
 const read=()=>cn.quotes(['600519.SH'],'v_sh600519="'+f.join('~')+'";')[0]
 const {open,high,low,outer,inner,amplitude,ratio}=read()
 assert.deepEqual([open,high,low,outer,inner,amplitude,ratio],[1508,1524.1,1506.06,12543,11366,1.19,.7])
 f[49]='-';f[8]=''
 assert.equal(read().ratio,undefined)
 assert.equal(read().inner,undefined)
})

test('industry comparison uses common dates and a shared interval',()=>{
 const series=values=>values.map((c,date)=>({date,c}))
 const r=market.strengthSeries(series([10,11,12,13]),series([20,21,22,23]).filter(r=>r.date!==1),series([100,100,100,100]),5)
 assert.deepEqual(r.map(p=>p.date),[0,2,3])
 assert.ok(Math.abs(r.at(-1).stock-30)<1e-8)
 assert.ok(Math.abs(r.at(-1).board-15)<1e-8)
 assert.equal(market.strengthSeries(series([10]),series([10]),series([10]),5).length,0)
})
test('radar ignores duplicate snapshots, resets after gaps and reports limit transitions',()=>{
 const samples=[]
 const run=(time,price)=>market.watchMove(samples,{time,price,upper:110,lower:90},1)
 assert.equal(run(1000,100).length,0)
 assert.equal(run(1000,110).length,0)
 assert.equal(run(6000,101).length,1)
 assert.equal(run(50000,109.9).length,0)
 assert.equal(run(55000,110)[0].type,'触及涨停')
 assert.equal(run(60000,110).length,0)
 assert.equal(run(65000,108)[0].positive,false)
})
test('radar parses recognized signals once and rejects invalid times and board ids',async()=>{
 const e={tm:93504,c:'600519',n:'贵州茅台',t:4}
 const data={allstock:[e,e,{...e,tm:156000},{...e,t:99999},{...e,t:16}]}
 const {rows}=cn.parsePulse('events','latest',{data})
 assert.equal(rows.length,2)
 assert.equal(rows[0].time,'09:35:04')
 assert.equal(rows[1].positive,false)
 assert.throws(()=>cn.parsePulse('industry','BK1234',{data:{market:90,code:'BK5678'}}))
 await assert.rejects(cn.api('industry','BK1234&foo=1'),/无效/)
})

test('daily repair keeps real cached bars and only adds confirmed missing sessions',async()=>{
 const bars=[1,2,3,4,5].map(i=>({date:'2026-01-0'+(i+4),c:i,v:100}))
 const a={name:'600000.SH',data:bars.slice(0,2)}
 const merged=require('../src/cnstore').merge(a,{name:a.name,data:[bars[0],bars[4]]})
 assert.equal(merged.restored,1)
 const r=await cn.repairDaily(merged,bars,async end=>{
   assert.equal(end,bars[3].date)
   return {name:a.name,data:[{...bars[1],c:99},bars[2]]}
 })
 assert.equal(r.missing,2)
 assert.equal(r.recovered,1)
 assert.deepEqual(r.data.map(b=>b.c),[1,2,3,5])
 const failed=await cn.repairDaily(merged,bars,async()=>{throw Error()})
 assert.equal(failed.retryFailed,true)
 assert.deepEqual(failed.data,merged.data)
})

test('Tencent backup accepts only matching raw daily bars and keeps primary history',()=>{
 const data=[['2026-03-02','5','6','7','4','100'],['2026-03-03','6','7','8','5','120']]
 const raw={data:{sh600519:{qt:{sh600519:['1','贵州茅台','600519']},day:data}}}
 const backup=cn.tencentDaily('600519.SH',raw)
 assert.equal(backup.data[0].v,10000)
 assert.throws(()=>cn.tencentDaily('600000.SH',raw))
 const primary={name:backup.name,data:[{date:data[0][0],turn:3,c:6}]}
 assert.equal(require('../src/cnstore').merge(primary,backup).data[0].turn,3)
 delete raw.data.sh600519.day
 assert.throws(()=>cn.tencentDaily('600519.SH',raw))
})
test('only fills verified traded dates after primary retry fails',async()=>{
 const data=[1,2,3,4].map(i=>({date:'2026-04-0'+i,c:i,v:i===3?0:100}))
 const name='600000.SH',item={name,data:[data[0],data[3]]}
 const result=await cn.repairDaily(item,data,async()=>{throw Error()},async()=>({name,data}))
 assert.equal(result.secondary,1)
 assert.deepEqual(result.data.map(b=>b.c),[1,2,4])
})
test('Sina fallback validates symbol and converts shares to lots',()=>{
 const row=Array(33).fill('0')
 Object.assign(row,{1:'10',2:'11',3:'12',10:'500',11:'11.99',30:'2026-01-05',31:'09:35:00'})
 const raw='var hq_str_sz000001="'+row.join(',')+'";'
 const [tick]=cn.sinaQuotes(['000001.SZ'],raw)
 assert.equal(tick.book.bids[0].lots,5)
 assert.equal(tick.time,Date.parse('2026-01-05T01:35:00Z'))
 assert.equal(cn.sinaQuotes(['000001.SH'],raw).length,0)
})
test('raw local batches match parsed rows in requested order, skipping absent items',()=>{
 const db=require('../src/cnstore').open(':memory:')
 try{
   const item={name:'600000.SH',title:'浦发银行',fetched:123,data:[{date:'2026-01-05',c:10}]}
   db.put(item)
   assert.deepEqual(JSON.parse(db.jsonBatch(['000001.SZ',item.name])),[item])
   assert.deepEqual(JSON.parse(db.jsonBatch([])),[])
 }finally{db.close()}
})

test('preferred daily source retries the other provider, then recovers on refresh',async t=>{
 const name='600000.SH',calls=[]
 const day=[['2026-03-02','5','6','7','4','100'],['2026-03-03','6','7','8','5','120']]
 let offline=true
 t.mock.method(global,'fetch',async url=>{
   const host=new URL(url).hostname
   calls.push(host)
   if(host==='web.ifzq.gtimg.cn'){
     if(offline)throw Error('offline')
     return Response.json({data:{sh600000:{qt:{sh600000:['1','stock','600000']},day}}})
   }
   return Response.json({data:{name:'stock',code:'600000',klines:day.map(r=>r.join(','))}})
 })
 const get=()=>cn.api('history',name,true,1,false,false,false,'tencent')
 const first=await get()
 assert.equal(first.provider,'东方财富')
 assert.equal(first.fallback,true)
 assert.deepEqual(calls,['web.ifzq.gtimg.cn','push2his.eastmoney.com'])
 offline=false
 assert.equal((await get()).provider,'腾讯')
 assert.equal((await cn.api('history',name)).provider,'东方财富')
})
test('Sina priority only retries symbols missing from the first snapshot',async t=>{
 t.mock.method(Date,'now',()=>Date.parse('2026-01-05T09:35:03+08:00'))
 const row=Array(33).fill('0'),urls=[]
 Object.assign(row,{1:'10',2:'11',3:'12',30:'2026-01-05',31:'09:35:00'})
 t.mock.method(global,'fetch',async url=>{
   urls.push(url)
   return new Response('var hq_str_sz000001="'+row.join(',')+'";')
 })
 const result=await cn.api('snapshot','000001.SZ,600000.SH',false,1,false,false,false,'sina')
 assert.equal(result[0].provider,'新浪')
 assert.equal(urls[1],'https://qt.gtimg.cn/q=sh600000')
})

test('volume alert only fires crossing threshold within one sampling window',()=>{
 const samples=[]
 const push=(time,ratio)=>market.watchMove(samples,{price:10,prev:10,time,ratio},1,2)
 assert.equal(push(1000,1).length,0)
 assert.match(push(2000,2)[0].type,/量比/)
 assert.equal(push(3000,3).length,0)
 push(4000,1)
 assert.equal(push(60000,4).length,0)
})

test('normal chart uses recent history tail while manual refresh asks for full depth',async t=>{
 const orig=global.fetch,limits=[],name='601818.SH'
 t.after(()=>{global.fetch=orig})
 const dates=Array.from({length:260},(_,i)=>new Date(Date.now()-(259-i)*86400000).toISOString().slice(0,10))
 global.fetch=async url=>{
   const limit=Number(new URL(url).searchParams.get('lmt'))
   limits.push(limit)
   return Response.json({data:{code:'601818',name:'测试',market:1,klines:dates.slice(-limit).map(d=>d+',9,10,11,8,10')}})
 }
 await cn.api('history',name,true)
 await cn.api('sync',name,true)
 const tail=await cn.api('history',name,false)
 assert.equal(tail.incremental,true)
 assert.equal(tail.data.length,260)
 await cn.api('history',name,true)
 assert.deepEqual(limits,[1250,20,20,1250])
})

test('daily estimates require an index session and independent volume, never mutate prices',async()=>{
 require('../src/market')
 const bar=(date,c)=>({date,o:c,c,h:c,l:c,v:100})
 const a=bar('2026-08-14',1341.99),b=bar('2026-08-17',1295),c=bar('2026-08-18',1300),d=bar('2026-08-19',1305)
 const weekend=bar('2026-08-15',1310)
 const item={name:'600519.SH',data:[a,d]}
 const failed=async()=>{throw Error()}
 const check=await cn.repairDaily(item,[a,b,c,d],failed,failed)
 assert.deepEqual(check.gapDates,[b.date,c.date])
 const project=globalThis.market.dailyDisplay
 assert.equal(project([a,b],[weekend.date],[weekend]),null)
 assert.equal(project(item.data,check.gapDates,[{...b,v:0}]),null)
 const view=project(item.data,check.gapDates,[b,c])
 assert.deepEqual(view.slots,[0,3])
 assert.deepEqual(view.source,[0,0,0,1])
 assert.equal(view.bars[1].o,a.c)
 assert.equal(view.bars[1].c,view.bars[2].o)
 assert.equal(view.bars[2].c,d.o)
 assert.equal(view.bars[1].v,0)
 assert.equal(item.data.length,2)
 assert.equal(project([a,b,c,d],check.gapDates,[b,c]),null)
})

test('peer members fail over, retain stale results and identify a complete outage',async t=>{
 const original=global.fetch,hosts=[]
 t.after(()=>{global.fetch=original})
 global.fetch=async url=>{
   hosts.push(new URL(url).hostname)
   if(hosts.length!==2)throw Error('fetch failed')
   return Response.json({rc:0,data:{total:1,diff:[{f12:'600519',f14:'贵州茅台',f3:1,f6:200}]}})
 }
 const first=await cn.api('members','BK98765',true)
 assert.equal(first.rows[0].name,'600519.SH')
 assert.deepEqual(hosts,['push2delay2.eastmoney.com','push2delay.eastmoney.com'])
 assert.equal((await cn.api('members','BK98765',true)).stale,true)
 await assert.rejects(cn.api('members','BK98766',true),/成分股接口暂不可用/)
})

test('closed dates cannot trigger daily repair even if a benchmark includes them',async()=>{
 const data=['2026-01-01','2026-01-02','2026-01-03','2026-01-04'].map(date=>({date,c:10,v:1}))
 let reads=0
 const result=await cn.repairDaily({name:'600000.SH',data:[{date:'2025-12-31'},{date:'2026-01-05'}]},data,()=>{reads++})
 assert.equal(reads,0)
 assert.equal(result.missing,0)
})

test('trade tape validates quote identity, filters indicative and post-market prints, and preserves aggregate counts',()=>{
 const q={rc:0,data:{f57:'600519',f86:Date.parse('2026-12-31T15:00:02+08:00')/1000,f60:1568}}
 const d={rc:0,data:{code:'600519',market:1,prePrice:1568,details:[
   '09:15:01,1568,100,0,4','09:25:02,1567.90,151,107,2','09:30:02,1567.06,153,111,1',
   '09:30:05,1567.90,65,37,2','12:01:02,1567,1,1,2','13:00:02,1567,1,0,4',
   '15:00:02,1568.00,720,295,1','15:05:02,1568,1,1,1']}}
 const parse=()=>cn.parseTape('600519.SH',d,q,q.data.f86*1000)
 assert.equal(parse().day,'2026-12-31')
 assert.deepEqual(parse().rows.map(r=>[r.lots,r.count,r.side]),[[151,107,0],[153,111,-1],[65,37,1],[720,295,0]])
 d.data.details.reverse()
 assert.throws(parse,/日期/)
 d.data.market=0
 assert.throws(parse,/校验/)
})
test('trade tape refuses index and malformed identifiers before sending any request',async()=>{
 for(const id of ['000001.SH','600519.SZ','600519.SH&x=1',''])await assert.rejects(cn.api('tape',id))
})

test('intraday funds preserve signed cumulative buckets and skip lunch, duplicates, other sessions and missing values',()=>{
 const raw={data:{market:1,code:'600519',klines:['2026-12-31 09:31,-5,2,3,4,-9','2026-12-31 09:31,1,2,3,4,5','2026-12-31 12:10,1,2,3,4,5','2026-12-31 13:01,0,0,0,0,0','2026-12-31 13:02,1,,3,4,5','2027-01-04 13:03,1,2,3,4,5']}}
 const d=cn.intradayFunds('600519.SH',raw)
 assert.equal(d.day,'2026-12-31')
 assert.deepEqual(d.rows.map(r=>r.x),[1,121])
 assert.deepEqual(d.rows[0],{x:1,time:'09:31',net:-5,small:2,medium:3,large:4,huge:-9})
 assert.throws(()=>cn.intradayFunds('000001.SZ',raw))
})
test('strength pool preserves vendor counts, prices and previous streak without duplicating symbols',()=>{
 const r={c:'003029',n:'example',p:31420,zdp:10,ylbc:2,zttj:{days:4,ct:3}}
 const raw={data:{qdate:20261231,tc:3,pool:[r,r,{...r,c:'000001',zdp:null}]}}
 const d=cn.strengthPool('20261230',raw)
 assert.equal(d.total,3);assert.equal(d.rows.length,1)
 assert.deepEqual([d.rows[0].price,d.rows[0].hits,d.rows[0].previous],[31.42,3,2])
 assert.throws(()=>cn.strengthPool('20270104',raw))
})
test('concept rows use only validated group codes for fixed upstream routes',async()=>{
 const [row]=cn.sinaHeat(JSON.stringify({a:'gn_hwqc,theme,97,0,0,3.06,0,240,sz003029,0,0,0,leader'}))
 assert.equal(row.group,'gn_hwqc');assert.equal(row.name,'003029.SZ')
 await assert.rejects(cn.api('concepts','gn_x&num=200'))
 await assert.rejects(cn.api('minuteFlow','600519.SZ'))
 await assert.rejects(cn.api('strong','20261230&sort=x'))
})

test('daily flow fallback preserves dates and never treats intraday aggregates as daily history',async t=>{
 const original=global.fetch,hosts=[]
 t.after(()=>{global.fetch=original})
 global.fetch=async url=>{
   const u=new URL(url);hosts.push(u.hostname)
   if(u.hostname==='push2his.eastmoney.com')throw Error('offline')
   assert.equal(u.pathname,'/api/qt/stock/fflow/daykline/get')
   return new Response(JSON.stringify({data:{code:'600036',market:1,klines:['2026-12-31,25,1,2,10,15']}}))
 }
 const d=await cn.api('flow','600036.SH',true)
 assert.deepEqual(hosts,['push2his.eastmoney.com','push2delay.eastmoney.com'])
 assert.equal(d.fallback,true)
 assert.equal(d.rows.length,1)
 assert.equal(d.rows[0].date,'2026-12-31')
 assert.equal(d.rows[0].net,25)
})
