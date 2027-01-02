const {readQuote,singleFlight,batchQuotes,restoreMinutes,monitor,minuteLag,recheckMinutes}=require('./quote-engine')
const chartRead=singleFlight()
// Mainland equities only. Keep exchange as part of the cache and watchlist identity.
const venues={SH:'上交所',SZ:'深交所',BJ:'北交所'}
const indices=[
 ['000001.SH','上证指数','SZZS'],['399001.SZ','深证成指','SZCZ'],['399006.SZ','创业板指','CYBZ'],
 ['000300.SH','沪深300','HS300'],['000688.SH','科创50','KC50'],['899050.BJ','北证50','BZ50']
]
const indexNames=new Map(indices.map(([id,title])=>[id,title]))
const directory=[
 ['600519.SH','贵州茅台','GZMT'],['000001.SZ','平安银行','PAYH'],['920001.BJ','纬达光电','WDGD'],
 ['600036.SH','招商银行','ZSYH'],['601318.SH','中国平安','ZGPA'],['688981.SH','中芯国际','ZXGJ'],
 ['300750.SZ','宁德时代','NDSD'],['002594.SZ','比亚迪','BYD'],['000858.SZ','五粮液','WLY'],['300059.SZ','东方财富','DFCF']
]
function code(input){
 const s=input.trim().toUpperCase().replace(/^(SH|SZ|BJ)\.?(\d{6})$/,'$2.$1')
 const m=/^(\d{6})(?:\.(SH|SZ|BJ))?$/.exec(s)
 if(!m)return ''
 if(indexNames.has(s))return s
 if(!m[2]&&/^(399|899)/.test(s))return indices.find(([id])=>id.startsWith(s))?.[0]||''
 const venue=/^(60|68)/.test(s)?'SH':/^(00|30)/.test(s)?'SZ':/^92/.test(s)?'BJ':''
 return venue&&(!m[2]||m[2]===venue)?m[1]+'.'+venue:''
}
const {tickAnomaly,rejectQuote,tradingDay}=require('./market')
const fs=require('node:fs/promises')
const path=require('node:path')
const directoryUrl='https://www.cninfo.com.cn/new/data/szse_stock.json'
const normalize=s=>s.normalize('NFKC').toUpperCase().replace(/\s+/g,'')
function parseDirectory(rows){
 const names=new Map()
 for(const r of rows){
   if(r?.category!=='A股'||typeof r.code!=='string'||typeof r.zwjc!=='string')continue
   const id=code(r.code),title=r.zwjc.trim()
   if(!id||!title||title.includes('退'))continue
   names.set(id,[id,title,typeof r.pinyin==='string'?normalize(r.pinyin):''])
 }
 return [...names.values()]
}
function createDirectory(file,fetcher=request){
 let index,expires=0,loading,checked=false
 async function update(){
   if(!checked){
     checked=true
     try{
       const {saved,rows}=JSON.parse(await fs.readFile(file,'utf8'))
       const parsed=parseDirectory(rows)
       if(parsed.length>=1000){
         index=parsed
         expires=saved+86400000
         if(expires>Date.now())return
       }
     }catch{}
   }
   try{
     const {stockList}=JSON.parse(await fetcher(directoryUrl))
     const parsed=parseDirectory(stockList)
     if(parsed.length<1000)throw Error('股票目录不完整')
     index=parsed
     const saved=Date.now()
     expires=saved+86400000
     try{
       await fs.mkdir(path.dirname(file),{recursive:true})
       const rows=stockList.map(({code,zwjc,pinyin,category})=>({code,zwjc,pinyin,category}))
       const temp=file+'.'+process.pid+'.tmp'
       await fs.writeFile(temp,JSON.stringify({saved,rows}))
       await fs.rename(temp,file)
     }catch{} // Read-only installations can still search the in-memory index.
   }catch{
     expires=Date.now()+60000
   }
 }
 return async function get(wait=true){
   if(Date.now()>=expires&&!loading)loading=update().finally(()=>{loading=null})
   if(!index&&loading&&wait)await loading
   return index||directory
 }
}
const getDirectory=createDirectory(path.join(process.env.WATCHDESK_DATA||path.join(__dirname,'..','private'),'cn-stocks.json'))
const nicknames=new Map(Object.entries({
 格力:'格力电器',茅台:'贵州茅台',平安:'中国平安',宁德:'宁德时代',招行:'招商银行',
 工行:'工商银行',农行:'农业银行',中行:'中国银行',建行:'建设银行',交行:'交通银行',
 浦发:'浦发银行',邮储:'邮储银行',民生:'民生银行',兴业:'兴业银行',
 中石油:'中国石油',中石化:'中国石化',中海油:'中国海油',中免:'中国中免',东财:'东方财富',
 中国工商银行:'工商银行',中国建设银行:'建设银行',中国农业银行:'农业银行'
}))
// Refreshed directories get a new array, so old indexes are collectible.
const searchIndexes=new WeakMap()
function search(input,entries=directory){
 const key=normalize(input),name=code(key)
 if(!key)return []
 const indexHits=indices.filter(([id,title,abbr])=>{
   if(key==='指数'||key==='大盘')return true
   if(name)return id===name||id.startsWith(key+'.')
   return title.includes(key)||abbr.startsWith(key)||id.startsWith(key)
 }).map(([name,title])=>({name,title,index:true}))
 if(indexNames.has(name)||key==='指数'||key==='大盘')return indexHits
 if(name){
   const row=entries.find(([id])=>id===name)
   if(!row&&indexHits.length)return indexHits
   return [{name,title:row?.[1]||'按代码打开'},...indexHits]
 }
 let index=searchIndexes.get(entries)
 if(!index){
   index=entries.map(([id,title,abbr])=>({id,title,abbr,text:normalize(title)}))
     .sort((a,b)=>a.title.length-b.title.length||a.id.localeCompare(b.id))
   searchIndexes.set(entries,index)
 }
 const alias=nicknames.get(key),groups=[[],[],[],[],[]]
 for(const {id,title,abbr,text} of index){
   const rank=text===key?0:text===alias||abbr===key?1:text.startsWith(key)?2:
     id.startsWith(key)||abbr.startsWith(key)?3:text.includes(key)?4:-1
   if(rank>=0&&groups[rank].length<50)groups[rank].push({name:id,title})
 }
 return [...groups[0],...indexHits,...groups.slice(1).flat()].slice(0,50)
}
const ticker=name=>name.slice(-2).toLowerCase()+name.slice(0,6)
async function request(url,encoding='utf8',timeout=10000){
 const res=await fetch(url,{signal:AbortSignal.timeout(timeout),redirect:'error'})
 if(!res.ok)throw Object.assign(Error('行情源返回 '+res.status),{status:res.status})
 return new TextDecoder(encoding).decode(await res.arrayBuffer())
}
function bar(o,h,l,c,v){
 const row={o:+o,h:+h,l:+l,c:+c,v:+v}
 if([o,h,l,c,v].some(x=>x==null||x===''||!Number.isFinite(+x))||row.l<=0||row.l>Math.min(row.o,row.c)||row.h<Math.max(row.o,row.c)||row.v<0)throw Error('行情字段异常')
 return row
}
function daily(name,raw){
 const item=raw.data
 if(item?.code!==name.slice(0,6)||(item.market!=null&&item.market!==(name.endsWith('SH')?1:0))||!item.name||!Array.isArray(item.klines))throw Error('未查到该 A 股，请检查代码')
 let last=''
 const data=item.klines.map(line=>{
   const [date,o,c,h,l,v,amount,,,,turn]=line.split(',')
   if(!/^\d{4}-\d\d-\d\d$/.test(date)||date<=last)throw Error('日线日期异常')
   if(!v)throw Error('缺少成交量')
   last=date
   return {date,...bar(o,h,l,c,Number(v)*100),...(amount?.trim()&&Number.isFinite(+amount)&&+amount>=0?{amount:+amount}:{}),...(turn?.trim()&&Number.isFinite(+turn)&&+turn>=0?{turn:+turn}:{})}
 })
 if(data.length<2)throw Error('可用日线不足两根')
 return {name,index:indexNames.has(name),title:item.name,venue:venues[name.slice(-2)],data,fetched:Date.now(),status:'已更新'}
}
function minutes(name,rows,scale=1){
 if(!Array.isArray(rows))throw Error('分钟行情暂不可用')
 const data=[],periods=[]
 let last=0
 for(const r of rows){
   const date=r.day.slice(0,10)
   const start=Date.parse(date+'T09:30:00+08:00')/1000
   // Sina stamps the end of each trading minute. Bucket by its start.
   const t=Date.parse(r.day.replace(' ','T')+'+08:00')/1000-scale*60
   if(!Number.isFinite(t)||t<=last)throw Error('分钟线时间异常')
   const offset=t-start
   if(!(offset>=0&&offset<7200||offset>=12600&&offset<19800))continue
   if((offset>=12600?offset-12600:offset)%(scale*60)!==0)throw Error('分钟线时间异常')
   if(last<start)for(const delta of [0,12600])periods.push({start:start+delta,end:start+delta+7200,session:'regular'})
   last=t
   data.push({t,...bar(r.open,r.high,r.low,r.close,r.volume)})
 }
 if(!data.length)throw Error('暂无分钟线')
 return {name,china:true,scale,data,periods,fetched:Date.now()}
}
function eastMinutes(name,raw,scale){
 const source=raw?.data
 if(source?.code!==name.slice(0,6)||source.market!==(name.endsWith('.SH')?1:0)||!Array.isArray(source.klines))throw Error('分钟行情暂不可用')
 const rows=source.klines.map(line=>{
   const [stamp,open,close,high,low,lots]=line.split(',')
   if(!/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(stamp)||!lots?.trim())throw Error('分钟线时间异常')
   return {day:stamp+':00',open,close,high,low,volume:Number(lots)*100}
 })
 const item=minutes(name,rows,scale)
 if(item.data.length!==rows.length||item.data.some(b=>!item.periods.some(p=>
   b.t>=p.start&&b.t+scale*60<=p.end&&(b.t-p.start)%(scale*60)===0)))throw Error('分钟周期不匹配')
 return {...item,provider:'东方财富',fallback:true}
}
async function readMinutes(name,scale,more,url,secid,old){
 const first='cn-sina-minute',second='cn-east-minute'
 const eligible=!indexNames.has(name)&&!name.endsWith('.BJ')
 const read=async (east,check=false)=>{
   const id=east?second:first
   const target=east?'https://push2his.eastmoney.com/api/qt/stock/kline/get?secid='+secid+'&klt='+scale+
     '&fqt=0&end=20500101&lmt='+(more?1970:1023)+'&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56':
     url
   return chartRead(target,()=>monitor.measure(id,()=>readQuote(target,async res=>{
     if(!res.ok)throw Object.assign(Error('行情源返回 '+res.status),{status:res.status})
     const raw=await res.json()
     const result=east?eastMinutes(name,raw,scale):{...minutes(name,raw,scale),provider:'新浪'}
     if(old&&result.data.at(-1).t<old.data.at(-1).t)throw Error('分钟线更新落后')
     monitor.observe(id,minuteLag(result))
     return result
   },{retry:!east&&!check,timeout:check?2200:3000})))
 }
 // Refresh bypasses the data cache, not an active provider cooldown.
 let east=eligible&&monitor.preferBackup(first,second),item,failed=false
 try{item=await read(east)}
 catch(error){
   if(!eligible)throw error
   failed=true
   east=!east
   item=await read(east)
 }
 if(!failed&&eligible&&!monitor.cooling(east?first:second)&&minuteLag(item)>90){
   try{
     const other=await read(!east,true)
     if(other.data.at(-1).t>item.data.at(-1).t){item=other;east=!east}
   }catch{}
 }
 const current=restoreMinutes(old,item)
 const checked=await recheckMinutes(current,()=>read(east,true))
 return {...checked,expanded:more}
}
function trend(name,raw){
 const record=raw?.data?.[ticker(name)],series=record?.data,info=record?.qt?.[ticker(name)]
 const prev=Number(info?.[4]),day=series?.date
 if(!/^\d{8}$/.test(day)||!Array.isArray(series.data)||info?.[2]!==name.slice(0,6)||!Number.isFinite(prev)||prev<=0)throw Error('暂无可用分时数据')
 const points=[]
 let last=-1,total=0
 for(const line of series.data){
   const [stamp,p,v,a]=line.trim().split(/\s+/)
   if(!/^\d{4}$/.test(stamp)||+stamp.slice(2)>59)continue
   const minute=Number(stamp.slice(0,2))*60+Number(stamp.slice(2))
   if(minute<570||minute>900||(minute>690&&minute<780))continue
   const x=minute-570-(minute>=780?90:0)
   const price=Number(p),volume=Number(v),amount=Number(a)
   if(x===120&&last===120&&volume===total)continue
   if(x<=last||!Number.isFinite(price)||price<=0||!Number.isFinite(volume)||volume<total)throw Error('分时数据次序或数值异常')
   const avg=!indexNames.has(name)&&volume>0&&Number.isFinite(amount)&&amount>0?amount/(volume*100):null
   points.push({x,time:stamp.slice(0,2)+':'+stamp.slice(2),price,volume:volume-total,avg})
   total=volume;last=x
 }
 if(!points.length)throw Error('暂无可用分时数据')
 return {name,day:day.slice(0,4)+'-'+day.slice(4,6)+'-'+day.slice(6),prev,points,fetched:Date.now()}
}
function fiveTrend(name,raw){
 const key=ticker(name),record=raw?.data?.[key],days=record?.data
 if(!Array.isArray(days)||!days.length||days.length>5||record.qt?.[key]?.[2]!==name.slice(0,6))throw Error('暂无五日分时数据')
 const points=[],dates=[]
 let prev
 for(const day of [...days].sort((a,b)=>Number(a.date)-Number(b.date))){
   const quote=record.qt[key].slice()
   quote[4]=day.prec
   const part=trend(name,{data:{[key]:{data:day,qt:{[key]:quote}}}})
   if(dates.includes(part.day))throw Error('分时日期重复')
   prev??=part.prev
   for(const p of part.points)points.push({...p,x:p.x+241*dates.length,time:part.day.slice(5)+' '+p.time,day:part.day,prior:part.prev})
   dates.push(part.day)
 }
 return {name,day:dates.at(-1),dates,points,prev,fetched:Date.now()}
}
function depth(fields,start){
 return Array.from({length:5},(_,i)=>{
   const price=Number(fields[start+i*2]),lots=Number(fields[start+i*2+1])
   return Number.isFinite(price)&&price>0&&Number.isSafeInteger(lots)&&lots>0?{price,lots}:null
 })
}
function quotes(names,body){
 const result=[]
 for(const line of body.split(';')){
   const fields=line.split('~'),name=names.find(s=>line.trim().startsWith('v_'+ticker(s)+'="'))
   if(!name||fields[2]!==name.slice(0,6)||!/^\d{14}$/.test(fields[30]))continue
   const time=Date.parse(fields[30].replace(/(....)(..)(..)(..)(..)(..)/,'$1-$2-$3T$4:$5:$6+08:00'))
   const price=+fields[3],prev=+fields[4]
   if(!Number.isFinite(time)||!Number.isFinite(price)||!Number.isFinite(prev)||price<=0||prev<=0)continue
   const tick={name,time,price,prev}
   if(/^(XD|XR|DR)./i.test(fields[1]))tick.exCode=fields[1].slice(0,2).toUpperCase()
   if(+fields[6]>0&&Number.isSafeInteger(+fields[6]))tick.shares=+fields[6]*100
   if(fields[6]==='0'&&Number(fields[5])===0)tick.noTrades=true
   const upper=Number(fields[47]),lower=Number(fields[48])
   if(!indexNames.has(name)&&Number.isFinite(upper)&&lower>0&&upper>prev&&lower<prev&&price<=upper&&price>=lower){
     tick.upper=upper;tick.lower=lower
   }
   if(!indexNames.has(name)){
     // Tencent stock snapshots report turnover value in ten-thousand yuan.
     for(const [key,i] of [['amountWan',37],['turnoverPct',38],['ratio',49],['amplitude',43],['outer',7],['inner',8],['open',5],['high',33],['low',34]]){
       const raw=fields[i]?.trim()
       if(raw&&Number.isFinite(+raw)&&+raw>=0)tick[key]=+raw
     }
     for(const [key,i] of [['pe',39],['floatCapYi',44],['capYi',45],['pb',46]]){
       const raw=fields[i]?.trim()
       if(raw&&Number.isFinite(+raw)&&(!key.endsWith('Yi')||+raw>0))tick[key]=+raw
     }
     const bids=depth(fields,9),asks=depth(fields,19)
     if(bids.some(Boolean)||asks.some(Boolean))tick.book={bids,asks}
   }
   result.push(tick)
 }
 return result
}
function sinaQuotes(names,text){
 const found=[]
 for(const line of text.split(';')){
   const match=line.trim().match(/^var hq_str_((?:sh|sz|bj)\d{6})="([^"]+)"$/)
   if(!match)continue
   const name=names.find(n=>ticker(n)===match[1])
   const f=match[2].split(',')
   if(!name||!/^\d{4}-\d{2}-\d{2}$/.test(f[30])||!/^\d{2}:\d{2}:\d{2}$/.test(f[31]))continue
   const time=Date.parse(f[30]+'T'+f[31]+'+08:00'),price=+f[3],prev=+f[2]
   if(!Number.isFinite(time)||![price,prev].every(v=>Number.isFinite(v)&&v>0))continue
   const tick={name,time,price,prev,provider:'新浪'}
   if(/^(XD|XR|DR)./i.test(f[0]))tick.exCode=f[0].slice(0,2).toUpperCase()
   if(+f[8]>0&&Number.isSafeInteger(+f[8]))tick.shares=+f[8]
   if(+f[8]===0&&+f[1]===0)tick.noTrades=true
   if(!indexNames.has(name)){
     for(const [k,i] of [['open',1],['high',4],['low',5]])if(+f[i]>0)tick[k]=+f[i]
     if(+f[9]>0)tick.amountWan=+f[9]/10000
     const side=start=>Array.from({length:5},(_,i)=>{
       const price=+f[start+i*2+1],lots=+f[start+i*2]/100
       return price>0&&lots>0?{price,lots}:null
     })
     const bids=side(10),asks=side(20)
     if(bids.some(Boolean)||asks.some(Boolean))tick.book={bids,asks}
   }
   found.push(tick)
 }
 return found
}
function compareTicks(name,first,second){
 const ticks=[first,second].map(t=>t?.name===name&&Number.isFinite(t.time)&&Number.isFinite(t.price)&&t.price>0?{price:t.price,time:t.time,noTrades:!!t.noTrades}:null)
 const [a,b]=ticks
 const status=!a||!b?'来源不足':a.noTrades||b.noTrades?'暂无成交':a.time!==b.time?'时间不同':a.price===b.price?'同秒价格一致':'同秒价格有差异'
 return {ticks,status}
}
const sharedSnapshots=batchQuotes((names,sina)=>snapshots(names,sina))
// Compare delayed same-day ticks only during mainland sessions, never over lunch.
function delayedSnapshot(tick,now){
 if(!tick||tick.noTrades||now-tick.time<=90000)return false
 const local=new Date(now+8*3600000)
 const minute=local.getUTCHours()*60+local.getUTCMinutes()
 // A previous-session timestamp also warrants a second read, never a fabricated tick.
 return tradingDay(local.toISOString().slice(0,10),true).open&&
   ((minute>=570&&minute<691)||(minute>=780&&minute<901))
}
async function snapshots(names,sinaFirst=false,verify=false){
 const providers=[
   async list=>quotes(list,await request('https://qt.gtimg.cn/q='+list.map(ticker).join(','),'gb18030',3000)),
   async list=>{
     const res=await fetch('https://hq.sinajs.cn/list='+list.map(ticker).join(','),{headers:{Referer:'https://finance.sina.com.cn/'},redirect:'error',signal:AbortSignal.timeout(3000)})
     if(!res.ok)throw Object.assign(Error('行情源返回 '+res.status),{status:res.status})
     return sinaQuotes(list,new TextDecoder('gb18030').decode(await res.arrayBuffer()))
   }
 ].map((read,i)=>{
   const id=i?'cn-sina-tick':'cn-tencent-tick'
   const get=list=>monitor.measure(id,async()=>{
     const rows=(await read(list)).filter(t=>!rejectQuote(t)&&!tickAnomaly(t))
     if(!rows.length)throw Object.assign(Error('未返回快照'),{transient:true})
     const now=Date.now(),local=new Date(now+28800000),m=local.getUTCHours()*60+local.getUTCMinutes()
     const ages=rows.filter(t=>!t.noTrades&&t.time<=now&&Math.floor((t.time+28800000)/86400000)===Math.floor((now+28800000)/86400000))
       .map(t=>Math.floor((now-t.time)/1000)).sort((a,b)=>a-b)
     if(tradingDay(local.toISOString().slice(0,10),true).open&&((m>=570&&m<690)||(m>=780&&m<900)))monitor.observe(id,ages[Math.floor(ages.length/2)])
     return rows
   })
   return Object.assign(get,{id})
 })
 if(verify){
   const rows=await Promise.all(providers.map(get=>get(names).catch(()=>[])))
   return compareTicks(names[0],rows[0][0],rows[1][0])
 }
 if(sinaFirst)providers.reverse()
 if(monitor.preferBackup(providers[0].id,providers[1].id))providers.reverse()
 const result=new Map()
 for(const get of providers){
   const now=Date.now()
   const missing=names.filter(n=>!result.has(n)||delayedSnapshot(result.get(n),now))
   if(!missing.length)break
   try{
     const requested=new Set(missing)
     for(const tick of await get(missing)){
       const prev=result.get(tick.name)
       if(requested.has(tick.name)&&tick.time<=now+300000&&(!prev||tick.time>prev.time))result.set(tick.name,tick)
     }
   }catch{}
 }
 if(!result.size)throw Error('腾讯及新浪快照均不可用')
 return [...result.values()]
}
const cache=new Map(),pending=new Map()
function parseReview(q,raw,broken=false){
 const data=raw?.data
 if(raw?.rc!==0)throw Error('复盘数据源暂不可用')
 if(q==='sectors'){
   if(!data?.diff)throw Error('行业数据暂不可用')
   const rows=Object.values(data.diff).filter(r=>r.f14&&Number.isFinite(r.f3)&&Number.isFinite(r.f6)).map(r=>({
     board:r.f12,title:r.f14,change:r.f3,amount:r.f6,rising:r.f104,falling:r.f105,leader:r.f128,name:code(String(r.f140)),time:r.f124
   }))
   if(!rows.length)throw Error('没有有效行业数据')
   return rows
 }
 if(!data){if(broken)throw Error('炸板池无记录');return []}
 // Historical pools carry the latest market date in qdate, not the selected session.
 if(!/^[0-9]{8}$/.test(String(data.qdate))||String(data.qdate)<q||!Array.isArray(data.pool))throw Error('涨停池日期或格式不匹配')
 if(broken)return data.pool.map(r=>({name:code(String(r.c)),title:r.n,industry:r.hybk,breaks:r.zbc})).filter(r=>r.name&&r.title)
 return data.pool.map(r=>({
   name:code(String(r.c)),title:r.n,change:r.zdp,price:r.p/1000,industry:r.hybk,streak:r.lbc,
   floatValue:Number.isFinite(r.ltsz)&&r.ltsz>0?r.ltsz:null,dayAmount:Number.isFinite(r.amount)&&r.amount>0?r.amount:null,
   last:/^\d{5,6}$/.test(String(r.lbt))?String(r.lbt).padStart(6,'0').replace(/(..)(..)(..)/,'$1:$2:$3'):undefined,first:String(r.fbt).padStart(6,'0').replace(/(..)(..)(..)/,'$1:$2:$3'),breaks:r.zbc,fund:r.fund
 })).filter(r=>r.name&&r.title&&Number.isInteger(r.streak)&&r.streak>0&&Number.isFinite(r.price)&&Number.isFinite(r.change))
}
function sinaHeat(text){
 const entries=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1))
 const rows=Object.values(entries).map(line=>{
   const fields=line.split(',')
   return {...(fields[0].startsWith('gn_')?{group:fields[0]}:{}),title:fields[1],change:Number(fields[5]),amount:Number(fields[7]),name:code(fields[8]||''),leader:fields[12],members:Number(fields[2])}
 }).filter(r=>r.title&&Number.isFinite(r.change)&&Number.isFinite(r.amount))
 if(!rows.length)throw Error('行业数据暂不可用')
 return rows
}
const reviewCache=new Map()
async function review(q,force,broken=false){
 if(broken&&q==='sectors')throw Error('无效的复盘日期')
 if(q!=='sectors'&&!/^20[0-9]{6}$/.test(q))throw Error('无效的复盘日期')
 if(q!=='sectors'){
   const iso=q.slice(0,4)+'-'+q.slice(4,6)+'-'+q.slice(6)
   const date=new Date(iso)
   if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==iso)throw Error('无效的复盘日期')
 }
 const key=(broken?'broken:':'')+q,old=reviewCache.get(key)
 if(!force&&old&&Date.now()-old.fetched<60000)return old
 const url=q==='sectors'?
 'https://push2.eastmoney.com/api/qt/clist/get?pn=1&pz=100&fs=m:90+t:2&fields=f12,f14,f3,f6,f104,f105,f128,f124&fltt=2&fid=f6&po=1&ut=bd1d9ddb04089700cf9c27f6f7426281':
 'https://push2ex.eastmoney.com/'+(broken?'getTopicZBPool':'getTopicZTPool')+'?ut=7eea3edcaed734bea9cbfc24409ed989&dpt=wz.ztzt&Pageindex=0&pagesize=500&sort=fbt:asc&date='+q
 try{
   let result
   try{
     const readPool=async endpoint=>{
       const raw=JSON.parse(await request(endpoint))
       return {rows:parseReview(q,raw,broken),total:raw.data?.tc??raw.data?.total??0,fetched:Date.now()}
     }
     result=await readPool(url)
     if(q!=='sectors'&&(result.rows.length!==result.total||new Set(result.rows.map(r=>r.name)).size!==result.total)){
       const retry=await readPool(url.replace('fbt:asc','fbt:desc')).catch(()=>null)
       if(retry&&retry.total>0&&retry.rows.length===retry.total&&new Set(retry.rows.map(r=>r.name)).size===retry.total){
         result=retry
         result.rows.reverse()
       }
     }
   }catch(error){
     if(q!=='sectors')throw error
     const rows=sinaHeat(await request('https://vip.stock.finance.sina.com.cn/q/view/newSinaHy.php','gb18030'))
     result={rows,source:'sina',total:rows.length,fetched:Date.now()}
   }
   if(q!=='sectors'&&(result.rows.length!==result.total||new Set(result.rows.map(r=>r.name)).size!==result.total)){
     if(old&&Date.now()-old.fetched<300000)return {...old,stale:true}
     return result
   }
   if(reviewCache.size>=48)reviewCache.delete(reviewCache.keys().next().value)
   reviewCache.set(key,result)
   return result
 }catch(e){
   if(old)return {...old,stale:true}
   throw e
 }
}
function profileDate(date){
 if(!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(date))return false
 const ms=Date.parse(date)
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===date
}
function parseProfile(name,route,raw){
 if(route==='equity'){
   const list=raw?.result?.data
   if(!Array.isArray(list)||list.some(r=>r.SECUCODE!==name))throw Error('暂无匹配的股本数据')
   return list.map(r=>({date:r.END_DATE?.slice(0,10),notice:r.NOTICE_DATE?.slice(0,10),
     free:r.FREELIQCI_SHARES,total:r.TOTAL_SHARES,listed:r.LISTED_A_SHARES}))
     .filter(r=>profileDate(r.date)&&profileDate(r.notice)&&[r.free,r.total,r.listed].some(v=>Number.isFinite(v)&&v>0))
 }
 if(route==='balance'||route==='cash'){
   const ratio=(value,base)=>Number.isFinite(value)&&Number.isFinite(base)&&base>0?value/base:null
   const list=raw?.result?.data
   if(!Array.isArray(list)||list.some(r=>r.SECUCODE!==name))throw Error('暂无匹配的财报')
   return list.map(r=>({
     date:r.REPORT_DATE?.slice(0,10),notice:r.NOTICE_DATE?.slice(0,10),
     ...(route==='balance'?{assets:r.TOTAL_ASSETS,fixed:r.FIXED_ASSET,equity:r.TOTAL_PARENT_EQUITY??r.TOTAL_EQUITY,
       currentAssets:r.TOTAL_CURRENT_ASSETS,intangible:r.INTANGIBLE_ASSET,currentDebt:r.TOTAL_CURRENT_LIAB,
       minority:r.MINORITY_EQUITY,reserve:r.CAPITAL_RESERVE,retained:r.UNASSIGN_RPOFIT,
       debtRatio:ratio(r.TOTAL_LIABILITIES,r.TOTAL_ASSETS)==null?null:100*r.TOTAL_LIABILITIES/r.TOTAL_ASSETS,
       reservePerShare:ratio(r.CAPITAL_RESERVE,r.SHARE_CAPITAL),retainedPerShare:ratio(r.UNASSIGN_RPOFIT,r.SHARE_CAPITAL),
       receivable:r.ACCOUNTS_RECE,inventory:r.INVENTORY}:{operatingCash:r.NETCASH_OPERATE,cashChange:r.CCE_ADD})
   })).filter(r=>profileDate(r.date)&&profileDate(r.notice))
 }
 if(route==='income'){
   const list=raw?.result?.data
   if(!Array.isArray(list)||list.some(r=>r.SECUCODE!==name))throw Error('暂无匹配的利润表')
   return list.map(r=>({date:r.REPORT_DATE?.slice(0,10),notice:r.NOTICE_DATE?.slice(0,10),
     investment:r.INVEST_INCOME,totalProfit:r.TOTAL_PROFIT,
     netProfit:Number.isFinite(r.TOTAL_PROFIT)&&Number.isFinite(r.INCOME_TAX)?r.TOTAL_PROFIT-r.INCOME_TAX:null,
     cost:r.OPERATE_COST,operatingProfit:r.OPERATE_PROFIT,revenue:r.TOTAL_OPERATE_INCOME,profit:r.PARENT_NETPROFIT})).filter(r=>profileDate(r.date)&&profileDate(r.notice))
 }
 if(route==='reports'){
   const list=raw?.result?.data
   if(!Array.isArray(list)||!list.length||list.some(r=>r.SECUCODE!==name))throw Error('暂无匹配的财报')
   return list.map(r=>({
     date:r.REPORTDATE?.slice(0,10),notice:r.NOTICE_DATE?.slice(0,10),board:/^BK[0-9]{4,6}$/.test(r.BOARD_CODE)?r.BOARD_CODE:null,industry:r.PUBLISHNAME||r.BOARD_NAME,venue:r.TRADE_MARKET,
     revenue:r.TOTAL_OPERATE_INCOME,profit:r.PARENT_NETPROFIT,salesGrowth:r.YSTZ,profitGrowth:r.SJLTZ,
     eps:r.BASIC_EPS,bps:r.BPS,roe:r.WEIGHTAVG_ROE,margin:r.XSMLL,cash:r.MGJYXJJE
   })).filter(r=>profileDate(r.date))
 }
 const data=raw?.data
 if(data?.code!==name.slice(0,6)||Number(data.market)!==Number(name.endsWith('.SH'))||!Array.isArray(data.klines))throw Error('暂无匹配的资金流数据')
 const rows=data.klines.map(line=>{
   const [date,net,small,medium,large,huge]=line.split(',')
   const amount=v=>v?.trim()&&Number.isFinite(+v)?+v:null
   return {date,net:amount(net),small:amount(small),medium:amount(medium),large:amount(large),huge:amount(huge)}
 })
 if(!rows.length||rows.some((r,i)=>!profileDate(r.date)||!Number.isFinite(r.net)||(i&&rows[i-1].date>=r.date)))throw Error('资金流数据不完整')
 return rows
}
function completeReports(rows,income){
 let filled=0
 for(const row of rows){
   const match=income.find(v=>v.date===row.date&&row.notice&&v.notice===row.notice)
   if(!match)continue
   for(const key of ['revenue','profit']){
     if(row[key]==null&&Number.isFinite(match[key])){row[key]=match[key];filled++}
   }
 }
 return filled
}
async function profile(name,route,force){
 if(!name||code(name)!==name||indexNames.has(name))throw Error('仅支持 A 股个股')
 const key=route+name,old=cache.get(key)
 if(!force&&old&&Date.now()-old.fetched<(route==='reports'?3600000:60000))return old
 if(pending.has(key))return pending.get(key)
 const id=name.slice(0,6)
 const url=route==='equity'?
 'https://datacenter.eastmoney.com/securities/api/data/v1/get?reportName=RPT_F10_EH_EQUITY&columns=ALL&pageSize=50&sortColumns=END_DATE&sortTypes=-1&filter=(SECUCODE%3D%22'+name+'%22)':
 ['income','balance','cash'].includes(route)?
 'https://datacenter-web.eastmoney.com/api/data/v1/get?reportName=RPT_DMSK_FN_'+({income:'INCOME',balance:'BALANCE',cash:'CASHFLOW'})[route]+'&columns=ALL&pageSize=12&sortColumns=REPORT_DATE&sortTypes=-1&filter=(SECURITY_CODE%3D%22'+id+'%22)':
 route==='reports'?
 'https://datacenter-web.eastmoney.com/api/data/v1/get?reportName=RPT_LICO_FN_CPD&columns=ALL&pageSize=12&sortColumns=REPORTDATE&sortTypes=-1&filter=(SECURITY_CODE%3D%22'+id+'%22)':
 'https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get?secid='+(name.endsWith('.SH')?'1.':'0.')+id+'&klt=101&lmt=60&fields1=f1,f2,f3,f7&fields2=f51,f52,f53,f54,f55,f56'
 let fallback=false,merged=false
 async function loadRows(){
   if(route==='flow'){
     const readDaily=async endpoint=>{
       const rows=parseProfile(name,route,JSON.parse(await request(endpoint,'utf8',4500)))
       if(!rows.length||!Number.isFinite(rows.at(-1).net))throw Error('暂无有效记录')
       return rows
     }
     try{return await readDaily(url)}catch{
       const recent=await readDaily(url.replace('push2his.eastmoney.com','push2delay.eastmoney.com'))
       fallback=true
       if(old?.rows?.length){
         if(old.rows.at(-1).date>recent.at(-1).date)throw Error('资金日期或格式异常')
         const prior=old.rows.filter(r=>r.date<recent[0].date)
         merged=prior.length>0
         return [...prior,...recent].slice(-60)
       }
       return recent
     }
   }
   if(route==='balance'){
     const detail='https://datacenter-web.eastmoney.com/api/data/v1/get?reportName=RPT_F10_FINANCE_GBALANCE&columns=ALL&pageSize=12&sortColumns=REPORT_DATE&sortTypes=-1&filter=(SECUCODE%3D%22'+name+'%22)'
     try{
       const rows=parseProfile(name,route,JSON.parse(await request(detail,'utf8',3500)))
       if(rows.length)return rows
     }catch{} // The summary endpoint still supplies basic fields for some issuers.
   }
   const text=await request(url,'utf8',['income','balance','cash','reports'].includes(route)?5500:10000)
   return parseProfile(name,route,JSON.parse(text))
 }
 const task=loadRows().then(async rows=>{
   if(!rows.length)throw Error('暂无有效记录')
   const item={name,rows,fetched:Date.now(),...(fallback?{fallback:true,stale:merged}:{})}
   if(route==='reports'&&rows.some(r=>r.notice&&(r.revenue==null||r.profit==null))){
     try{
       const income=await profile(name,'income',force)
       if(!income.stale)item.filled=completeReports(rows,income.rows)
     }catch{} // Never substitute total net profit for attributable profit.
   }
   if(cache.size>=120)cache.delete(cache.keys().next().value)
   cache.set(key,item)
   return item
 }).catch(e=>{if(old)return {...old,stale:true};throw e}).finally(()=>pending.delete(key))
 pending.set(key,task)
 return task
}
const changeTypes={
 8201:'火箭发射',8202:'快速反弹',8193:'大笔买入',4:'封涨停板',32:'打开跌停板',64:'有大买盘',
 8207:'竞价上涨',8209:'高开5日线',8211:'向上缺口',8213:'60日新高',8215:'60日大幅上涨',
 8204:'加速下跌',8203:'高台跳水',8194:'大笔卖出',8:'封跌停板',16:'打开涨停板',128:'有大卖盘',
 8208:'竞价下跌',8210:'低开5日线',8212:'向下缺口',8214:'60日新低',8216:'60日大幅下跌'
}
function parsePulse(route,q,raw){
 const data=raw?.data
 if(route==='events'){
   if(!Array.isArray(data?.allstock))throw Error('异动数据暂不可用')
   const rows=[],seen=new Set()
   for(const r of data.allstock){
     const name=code(String(r.c)),tm=String(r.tm).padStart(6,'0')
     if(!name||indexNames.has(name)||!r.n||!Object.hasOwn(changeTypes,r.t)||!/^([01][0-9]|2[0-3])[0-5][0-9][0-5][0-9]$/.test(tm))continue
     const id=[name,tm,r.t,r.i].join('|')
     if(seen.has(id))continue
     seen.add(id)
     rows.push({name,title:r.n,time:tm.slice(0,2)+':'+tm.slice(2,4)+':'+tm.slice(4),type:changeTypes[r.t],
       positive:[8201,8202,8193,4,32,64,8207,8209,8211,8213,8215].includes(+r.t)})
   }
   return {rows}
 }
 if(route==='members'){
   const rows=parseReview('sectors',raw).map(({board,title,change,amount})=>({name:code(String(board)),title,change,amount})).filter(r=>r.name&&!indexNames.has(r.name))
   if(!rows.length)throw Error('暂无可用成分股')
   return {rows,total:data.total}
 }
 if(data?.code!==q||data.market!==90||!Array.isArray(data.klines))throw Error('行业指数不匹配')
 const rows=data.klines.map(line=>{
   const [date,,close]=line.split(',')
   return {date,c:Number(close)}
 })
 if(rows.length<2||rows.some((r,i)=>!profileDate(r.date)||!Number.isFinite(r.c)||r.c<=0||i&&r.date<=rows[i-1].date))throw Error('行业指数数据异常')
 return {rows,title:data.name}
}
async function pulse(route,q,force){
 const events=route==='events'
 if(events?q!=='latest':!/^BK[0-9]{4,6}$/.test(q))throw Error('无效的板块或雷达请求')
 const key=route+q,old=cache.get(key)
 if(old&&!force&&Date.now()-old.fetched<(events?12000:60000))return old
 if(pending.has(key))return pending.get(key)
 const url=events?
 'https://push2ex.eastmoney.com/getAllStockChanges?type='+Object.keys(changeTypes).join(',')+'&pageindex=0&pagesize=100&ut=7eea3edcaed734bea9cbfc24409ed989&dpt=wzchanges':
 route==='members'?'https://push2delay.eastmoney.com/api/qt/clist/get?pn=1&pz=100&fs=b:'+q+'&fields=f12,f14,f3,f6&fltt=2':
 'https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=90.'+q+'&klt=101&end=20500101&lmt=65&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57&fqt=0'
 async function loadPulse(){
   const endpoints=route==='members'?[url.replace('push2delay.', 'push2delay2.'),url]:[url]
   for(const endpoint of endpoints){
     try{
       const text=await request(endpoint,'utf8',route==='members'?5000:10000)
       return {...parsePulse(route,q,JSON.parse(text)),fetched:Date.now()}
     }catch(error){
       if(route!=='members')throw error
     }
   }
   throw Error('东方财富成分股接口暂不可用，请稍后刷新')
 }
 const task=loadPulse().then(item=>{
   if(cache.size>=120)cache.delete(cache.keys().next().value)
   cache.set(key,item)
   return item
 }).catch(e=>{if(old)return {...old,stale:true};throw e}).finally(()=>pending.delete(key))
 pending.set(key,task)
 return task
}
function tencentDaily(name,raw){
 const key=ticker(name),data=raw?.data?.[key],meta=data?.qt?.[key]
 if(!Array.isArray(data?.day)||meta?.[2]!==name.slice(0,6))throw Error('腾讯未返回匹配的不复权日线')
 const item=daily(name,{data:{code:meta[2],name:meta[1],klines:data.day.map(row=>row.slice(0,6).join(','))}})
 for(const b of item.data)b.vendor='腾讯'
 return {...item,provider:'腾讯',status:'备用源 · 腾讯日线'}
}
async function alternateDay(name,end='',limit=640){
 const url='https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param='+ticker(name)+',day,,'+end+','+limit+','
 const res=await fetch(url,{signal:AbortSignal.timeout(2700),redirect:'error'})
 if(!res.ok)throw Object.assign(Error('腾讯日线暂不可用'),{status:res.status})
 return tencentDaily(name,await res.json())
}
async function repairDaily(item,calendar,fetchRange,backup){
 const dates=new Set(item.data.map(b=>b.date))
 const missing=calendar.filter(b=>tradingDay(b.date,true).open&&b.date>item.data[0].date&&b.date<item.data.at(-1).date&&!dates.has(b.date))
 const result={...item,missing:missing.length,recovered:0,gapDates:[]}
 if(!missing.length)return result
 try{
   const end=missing.at(-1).date
   const retry=await fetchRange(end)
   if(retry.name!==item.name)throw Error('标的不一致')
   const wanted=new Set(missing.map(b=>b.date))
   const extra=retry.data.filter(b=>b.v>0&&wanted.delete(b.date))
   result.data=item.data.concat(extra).sort((a,b)=>a.date.localeCompare(b.date)).slice(-1250)
   result.recovered=extra.length
 }catch{result.retryFailed=true}
 if(backup&&result.recovered<missing.length){
   const found=new Set(result.data.map(b=>b.date))
   const needed=new Set(missing.filter(b=>!found.has(b.date)).map(b=>b.date))
   try{
     const secondary=await backup([...needed].at(-1))
     if(secondary.name!==item.name)throw Error()
     const extra=secondary.data.filter(b=>b.v>0&&needed.delete(b.date))
     result.data=result.data.concat(extra).sort((a,b)=>a.date.localeCompare(b.date)).slice(-1250)
     result.secondary=extra.length;result.recovered+=extra.length
   }catch{result.backupFailed=true}
 }
 const present=new Set(result.data.map(b=>b.date))
 result.gapDates=missing.map(b=>b.date).filter(date=>date>result.data[0].date&&!present.has(date))
 return result
}
// Eastmoney prints are aggregated intervals, not individual orders. The detail
// feed has no date, so require a matching dated quote from the same venue.
function parseTape(name,detail,quote,now=Date.now()){
 const data=detail?.data,q=quote?.data,id=name.slice(0,6),venue=name.endsWith('.SH')?1:0
 if(detail?.rc!==0||quote?.rc!==0||data?.code!==id||data.market!==venue||q?.f57!==id||
   !Number.isInteger(q.f86)||q.f86<946684800||q.f86*1000>now+60000||
   !(q.f60>0)||data.prePrice!==q.f60||!Array.isArray(data.details)||data.details.length>6000)throw Error('成交明细校验失败')
 const day=new Date(q.f86*1000+28800000).toISOString().slice(0,10)
 const midnight=Date.parse(day+'T00:00:00+08:00')
 if(!tradingDay(day,true).open)throw Error('成交日期异常')
 const rows=[]
 let previous=-1
 for(const line of data.details){
   if(typeof line!=='string')continue
   const [time,p,v,n,side]=line.split(',')
   if(!/^\d\d:[0-5]\d:[0-5]\d$/.test(time)||!/^\d+(?:\.\d+)?$/.test(p)||!/^\d+$/.test(v)||!/^\d+$/.test(n))continue
   const [hour,minute,second]=time.split(':').map(Number),m=hour*60+minute,s=m*60+second
   if(!(m===565||m>=570&&m<=690||m>=780&&m<=900)||!(+p>0&&+p<1e7)||!Number.isSafeInteger(+v)||+v<=0||!Number.isSafeInteger(+n)||+n<=0)continue
   if(s<previous||midnight+s*1000>q.f86*1000+90000)throw Error('成交日期异常')
   previous=s
   const auction=m===565||m>=897
   rows.push({time,price:+p,lots:+v,count:+n,side:auction?0:side==='2'?1:side==='1'?-1:0})
 }
 if(!rows.length)throw Error('暂无成交明细')
 return {name,day,prev:q.f60,rows,fetched:now,source:'东方财富'}
}
const tapeCache=new Map(),tapePending=new Map()
async function readTape(name){
 if(!name||code(name)!==name||indexNames.has(name))throw Error('无效自选代码')
 const old=tapeCache.get(name)
 if(old&&Date.now()-old.fetched<12000)return old
 if(tapePending.has(name))return tapePending.get(name)
 if(tapePending.size>=4)throw Error('行情服务繁忙')
 const base='https://push2delay.eastmoney.com/api/qt/stock/',sid=(name.endsWith('.SH')?'1.':'0.')+name.slice(0,6)
 async function read(path){
   const response=await fetch(base+path+'&secid='+sid+'&invt=2&fltt=2',{redirect:'error',signal:AbortSignal.timeout(8000)})
   if(!response.ok)throw Error('成交明细暂不可用')
   const chunks=[]
   let bytes=0
   for await(const chunk of response.body){
     if((bytes+=chunk.length)>524288)throw Error('响应过大')
     chunks.push(chunk)
   }
   return JSON.parse(Buffer.concat(chunks).toString())
 }
 const job=Promise.all([read('details/get?fields1=f1,f2,f3,f4,f5&fields2=f51,f52,f53,f54,f55&pos=-6000&iscca=1'),
   read('get?fields=f86,f57,f60')]).then(([d,q])=>{
   const value=parseTape(name,d,q)
   tapeCache.delete(name)
   if(tapeCache.size>=16)tapeCache.delete(tapeCache.keys().next().value)
   tapeCache.set(name,value)
   return value
 }).finally(()=>tapePending.delete(name))
 tapePending.set(name,job)
 return job
}
function intradayFunds(name,raw){
 const data=raw?.data,rows=[]
 if(data?.code!==name.slice(0,6)||data.market!==(name.endsWith('.SH')?1:0)||!Array.isArray(data.klines))throw Error('暂无分时资金')
 let day
 for(const line of data.klines){
   const [stamp,...values]=line.split(','),m=/^(20\d\d-\d\d-\d\d) (\d\d):([0-5]\d)$/.exec(stamp)
   if(!m||day&&day!==m[1]||values.length!==5||values.some(v=>!v.trim()||!Number.isFinite(+v)))continue
   const t=60*m[2]+Number(m[3]),x=t-570-(t>=780?90:0)
   if(t<570||t>900||t>690&&t<780||x<=(rows.at(-1)?.x??-1))continue
   day=m[1]
   const [net,small,medium,large,huge]=values.map(Number)
   rows.push({x,time:stamp.slice(11),net,small,medium,large,huge})
 }
 if(!rows.length)throw Error('暂无分时资金')
 return {name,day,rows}
}
function strengthPool(q,raw){
 const d=raw?.data
 if(!Array.isArray(d?.pool)||!/^\d{8}$/.test(String(d.qdate))||String(d.qdate)<q||!Number.isInteger(d.tc))throw Error('暂无强势股数据')
 const rows=[],seen=new Set()
 for(const r of d.pool){
   const name=code(String(r.c))
   if(!name||seen.has(name)||!r.n||!Number.isFinite(r.zdp)||!Number.isFinite(r.p)||!(r.p>0))continue
   seen.add(name)
   rows.push({name,title:r.n,price:r.p/1000,change:r.zdp,industry:r.hybk,amount:r.amount,turn:r.hs,floatValue:r.ltsz,
     hits:r.zttj?.ct,days:r.zttj?.days,previous:r.ylbc})
 }
 return {rows,total:d.tc}
}
const insightPending=new Map(),insightCache=new Map()
async function insight(route,q,force){
 const key=route+':'+q,old=insightCache.get(key)
 if(old&&Date.now()-old.fetched<(route==='minuteFlow'?15000:force?10000:60000))return old
 if(insightPending.has(key))return insightPending.get(key)
 if(insightPending.size>=8)throw Error('行情服务繁忙')
 async function read(){
   if(route==='minuteFlow'){
     if(!q||q!==code(q)||indexNames.has(q))throw Error('无效自选代码')
     const sid=(q.endsWith('.SH')?'1.':'0.')+q.slice(0,6)
     return intradayFunds(q,JSON.parse(await request('https://push2delay.eastmoney.com/api/qt/stock/fflow/kline/get?secid='+sid+'&klt=1&lmt=0&fields1=f1,f2,f3,f7&fields2=f51,f52,f53,f54,f55,f56','utf8',7000)))
   }
   if(route==='themeInfo'){
     if(!q||q!==code(q)||indexNames.has(q))throw Error('无效自选代码')
     const url='https://datacenter-web.eastmoney.com/api/data/v1/get?reportName=RPT_F10_CORETHEME_BOARDTYPE&columns=ALL&filter=(SECURITY_CODE%3D%22'+q.slice(0,6)+'%22)&source=WEB&client=WEB'
     const raw=JSON.parse(await request(url,'utf8',7000))
     const rows=raw.result.data.filter(r=>r.SECUCODE===q&&r.BOARD_NAME&&typeof r.SELECTED_BOARD_REASON==='string'&&r.SELECTED_BOARD_REASON.trim()&&String(r.IS_HIDE)!=='1')
     return {rows:rows.slice(0,80).map(r=>({title:r.BOARD_NAME,reason:r.SELECTED_BOARD_REASON.slice(0,1500)}))}
   }
   if(route==='concepts'){
     if(q==='list')return {rows:sinaHeat(await request('https://vip.stock.finance.sina.com.cn/q/view/newFLJK.php?param=class','gb18030',7000)).filter(r=>/^gn_[a-z0-9_]+$/i.test(r.group))}
     if(!/^gn_[a-z0-9_]{1,40}$/i.test(q))throw Error('无效的板块')
     const raw=JSON.parse(await request('https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData?page=1&num=40&sort=changepercent&asc=0&node='+q+'&symbol=&_s_r_a=page','gb18030',7000))
     const rows=raw.map(r=>({name:code(String(r.symbol)),title:r.name,price:Number(r.trade),change:r.changepercent,amount:r.amount,turn:r.turnoverratio})).filter(r=>r.name&&r.title&&r.price>0&&Number.isFinite(r.change))
     return {rows}
   }
   if(!/^20\d{6}$/.test(q))throw Error('无效的复盘日期')
   const iso=q.slice(0,4)+'-'+q.slice(4,6)+'-'+q.slice(6)
   if(!Number.isFinite(Date.parse(iso))||new Date(iso).toISOString().slice(0,10)!==iso)throw Error('无效的复盘日期')
   const path=route==='strong'?'getTopicQSPool':'getYesterdayZTPool'
   return strengthPool(q,JSON.parse(await request('https://push2ex.eastmoney.com/'+path+'?ut=7eea3edcaed734bea9cbfc24409ed989&dpt=wz.ztzt&Pageindex=0&pagesize=500&sort=zdp:desc&date='+q,'utf8',7000)))
 }
 const job=read().then(data=>{
   const value={...data,fetched:Date.now()}
   insightCache.delete(key)
   if(insightCache.size>=96)insightCache.delete(insightCache.keys().next().value)
   insightCache.set(key,value)
   return value
 }).catch(e=>{if(old&&Date.now()-old.fetched<300000)return {...old,stale:true};throw e}).finally(()=>insightPending.delete(key))
 insightPending.set(key,job)
 return job
}
async function api(route,q,force,scale=1,more=false,repair=false,rawBatch=false,prefer='',short=false,batch=false){
 if(['minuteFlow','concepts','strong','yesterday','themeInfo'].includes(route))return insight(route,q,force)
 if(route==='tape')return readTape(q)
 short=short&&route==='sync'
 if(['events','members','industry'].includes(route))return pulse(route,q,force)
 if(route==='darkflow')return require('./darkflow').api(q)
 if(['equity','income','balance','cash','reports','flow'].includes(route))return profile(q,route,force)
 if(route==='review'&&q==='capital'){
   const old=reviewCache.get(q)
   if(!force&&old&&Date.now()-old.fetched<60000)return old
   try{
     const raw=JSON.parse(await request('https://push2.eastmoney.com/api/qt/clist/get?pn=1&pz=100&po=1&np=1&fltt=2&invt=2&fid=f62&fs=m:90+t:2&fields=f12,f14,f62,f3,f124&ut=bd1d9ddb04089700cf9c27f6f7426281'))
     const rows=Object.values(raw.data?.diff||{}).filter(r=>r.f14&&Number.isFinite(r.f62)).map(r=>({title:r.f14,net:r.f62,time:r.f124})).sort((a,b)=>b.net-a.net)
     if(!rows.length)throw Error('暂无行业资金数据')
     const item={rows,fetched:Date.now()}
     reviewCache.set(q,item)
     return item
   }catch(error){if(old)return {...old,stale:true};throw error}
 }
 if(route==='review'||route==='broken')return review(q,force,route==='broken')
 if(route==='initials')return (await getDirectory()).map(([id,,abbr])=>[id,abbr])
 if(route==='universe'){
   const entries=await getDirectory()
   const saved=new Map(require('./cnstore').store().list().map(r=>[r.name,r]))
   if(entries===directory&&q==='local'){
     const db=require('./cnstore').store(),rows=[]
     for(const row of saved.values()){
       const item=db.get(row.name)
       if(item)rows.push({...row,title:item.title||row.name})
       if(rows.length%24===0)await new Promise(resolve=>setImmediate(resolve))
     }
     return rows
   }
   if(entries===directory)throw Error('完整股票目录暂不可用，请联网更新目录')
   return entries.filter(([name])=>!indexNames.has(name)).map(([name,title])=>({name,title,...saved.get(name)}))
 }
 if(route==='catalog')return require('./cnstore').store().list()
 if(route==='local'){
   const names=q.split(',')
   if(names.length>24||names.some(n=>!n||code(n)!==n))throw Error('无效本地查询')
   const db=require('./cnstore').store()
   return rawBatch?db.jsonBatch(names):names.map(n=>db.get(n)).filter(Boolean)
 }
 if(route==='search'){
   if(['指数','大盘'].includes(normalize(q)))return search(q)
   const entries=await getDirectory(!code(normalize(q)))
   const items=search(q,entries)
   if(!items.length&&entries===directory)throw Error('股票目录暂不可用，请输入六位代码')
   return items
 }
 if(route==='verify'&&q&&code(q)===q)return snapshots([q],false,true)
 if(route==='snapshot'){
   const names=q.split(',')
   if(names.length>30||!names.every(n=>n&&code(n)===n))throw Error('无效自选代码')
   return sharedSnapshots(names,prefer==='sina')
 }
 if(!q||code(q)!==q||!['history','adjusted','minutes','trend','five','spark','sync'].includes(route))throw Error('无效的 A 股请求')
 const isDay=route==='history'||route==='adjusted'||route==='spark'||route==='sync'
 if(route==='sync'&&indexNames.has(q))throw Error('仅支持个股')
 if(route==='adjusted'&&indexNames.has(q))throw Error('指数无需复权')
 if(!isDay&&![1,5,15,30,60].includes(scale))throw Error('无效的分钟周期')
 const inspect=repair&&['history','sync'].includes(route)&&!indexNames.has(q)
 const dual=['history','sync'].includes(route)&&(!indexNames.has(q)||q==='000001.SH')
 const tencentFirst=dual&&prefer==='tencent'
 const key=(short?'60/':'')+(tencentFirst?'tencent/':'')+route+q+(inspect?'/repair':'')+(isDay?'':'/'+scale+'/'+more),old=cache.get(key)
 if(!short&&!force&&old&&!old.stale&&Date.now()-old.fetched<(old.fallback?30000:isDay?300000:route==='trend'||route==='five'?9000:14000))return {...old,status:'缓存'}
 if(pending.has(key))return pending.get(key)
 const task=(async()=>{
   const started=Date.now()
   let db,stored
   if((route==='history'||route==='sync')&&!indexNames.has(q)){
     try{
       db=require('./cnstore').store()
       stored=db.get(q)
       // A first explicit sync can reuse the chart's in-memory tail without persisting chart reads.
       if(!short&&!stored&&route==='sync')stored=cache.get((tencentFirst?'tencent/':'')+'history'+q)
       if(!stored&&route==='history')stored=old
     }
     catch{if(route==='sync')throw Error('本地库不可用，请使用 Node.js 22.13 或更高版本并检查写入权限')}
   }
   const recent=!short&&stored&&((route==='sync'&&!inspect&&!stored.shortHistory)||route==='history'&&!force&&stored.data.length>=250)&&Date.now()-Date.parse(stored.data.at(-1).date)<14*86400000
   const secid=(q.endsWith('SH')?'1.':'0.')+q.slice(0,6)
   const url=route==='five'?'https://web.ifzq.gtimg.cn/appstock/app/day/query?code='+ticker(q):route==='trend'?'https://web.ifzq.gtimg.cn/appstock/app/minute/query?code='+ticker(q):isDay?'https://push2his.eastmoney.com/api/qt/stock/kline/get?secid='+secid+'&klt=101&end=20500101&lmt='+(short?60:route==='spark'||recent?20:1250)+'&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61&fqt='+(route==='adjusted'?1:0):
     'https://quotes.sina.cn/cn/api/json_v2.php/CN_MarketDataService.getKLineData?symbol='+ticker(q)+'&scale='+scale+'&ma=no&datalen='+(more?1970:1023)
   try{
     if(route==='minutes'){
       const result=await readMinutes(q,scale,more,url,secid,old)
       if(cache.size>=120)cache.delete(cache.keys().next().value)
       cache.set(key,result)
       return result
     }
     const primary=async(full=false)=>{
       const target=full?url.replace('&lmt=20&','&lmt=1250&'):url
       const channel=isDay?'cn-east-day':'cn-tencent-trend'
       const parsed=await chartRead(target,()=>monitor.measure(channel,()=>readQuote(target,async res=>{
         if(!res.ok)throw Object.assign(Error('行情源返回 '+res.status),{status:res.status})
         const raw=await res.json()
         return route==='five'?fiveTrend(q,raw):route==='trend'?trend(q,raw):daily(q,raw)
       },{retry:!dual,timeout:dual?3500:4000})))
       const item={...parsed}
       if(recent&&!full){
         const last=stored.data.at(-1).date
         const prior=new Map(stored.data.slice(-30).map(b=>[b.date,b]))
         const overlap=item.data.filter(b=>b.date<last&&prior.has(b.date))
         if((route==='history'&&overlap.length<2)||!item.data.some(b=>b.date===last)||overlap.some(b=>b.c!==prior.get(b.date).c))return primary(true)
         item.incremental=true
       }
       if(dual)item.provider='东方财富'
       return item
     }
     const backup=()=>chartRead((short?'tencent60/':'tencent/')+q,()=>monitor.measure('cn-tencent-day',()=>alternateDay(q,'',short?60:640))).then(item=>({...item}))
     const preferId=tencentFirst?'cn-tencent-day':'cn-east-day'
     const otherId=tencentFirst?'cn-east-day':'cn-tencent-day'
     const bypass=dual&&(!force||batch)&&monitor.preferBackup(preferId,otherId)
     const firstTencent=bypass?!tencentFirst:tencentFirst
     async function readDay(tencent){
       const next=await (tencent?backup:primary)()
       if(isDay){
         const last=next.data.at(-1).date
         if((stored&&last<stored.data.at(-1).date)||(old&&last<old.data.at(-1).date))throw Error('日线更新落后')
       }
       return next
     }
     let item
     try{item=await readDay(firstTencent)}
     catch(err){
       if(!dual)throw err
       try{item=await readDay(!firstTencent)}catch{throw err}
     }
     if(dual){
       item.fallback=item.provider!==(tencentFirst?'腾讯':'东方财富')
       if(item.fallback)item.status='备用源 · '+item.provider+'日线'
       else if(tencentFirst)item.status='腾讯日线'
     }
     if(short)item.data=item.data.slice(-60)
     // Re-read inside the synchronous commit so a concurrent full sync wins.
     if(route==='sync')stored=db.get(q)||(!short&&stored)
     if(stored)item=require('./cnstore').merge(stored,item)
     if(short)item.shortHistory=!stored||!!stored.shortHistory
     if(inspect&&Date.now()-started<8500){
       try{
         const reference=await Promise.race([api('history','000001.SH',false),new Promise((_,reject)=>setTimeout(reject,2300).unref())])
         item=await repairDaily(item,reference.data,async end=>{
           const target=url.replace('&lmt=20&','&lmt=1250&').replace('end=20500101','end='+end.replaceAll('-',''))
           const response=await fetch(target,{signal:AbortSignal.timeout(3000),redirect:'error'})
           if(!response.ok)throw Error()
           return daily(q,await response.json())
         },item.provider==='腾讯'?null:end=>alternateDay(q,end))
       }catch{item.missing=null}
     }
     if(db){
       // The scanner owns persistent records. Chart reads may reuse but never replace them.
       if(route==='sync')try{if(!db.put(item))throw Error()}catch{throw Error('本地库写入失败')}
       for(const prefix of ['','tencent/']){
         for(const type of ['history','sync']){
           cache.delete(prefix+type+q);cache.delete(prefix+type+q+'/repair')
         }
       }

     }
     if(short)return {name:q,last:item.data.at(-1).date,count:item.data.length,fetched:item.fetched}

     if(cache.size>=120)cache.delete(cache.keys().next().value)
     cache.set(key,item)
     return item
   }catch(e){
     if(route==='history'&&stored&&(!old||stored.fetched>old.fetched))return {...stored,status:'联网失败 · 本地日线',stale:true}
     if(route==='sync')throw e
     if(old){
       const stale={...old,status:'更新失败 · 旧缓存',stale:true}
       if(cache.get(key)===old)cache.set(key,stale)
       return stale
     }
     throw e
   }
 })()
 pending.set(key,task)
 try{return await task}finally{pending.delete(key)}
}
module.exports={intradayFunds,strengthPool,parseTape,completeReports,eastMinutes,delayedSnapshot,compareTicks,sinaQuotes,tencentDaily,repairDaily,parsePulse,fiveTrend,parseProfile,sinaHeat,parseReview,api,code,parseDirectory,createDirectory,getDirectory,search,daily,minutes,quotes,trend}
