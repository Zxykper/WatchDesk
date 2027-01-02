// Market snapshots are memory-only. Do not mix overlapping sectors into exchange totals.
const {code}=require('./china')
const funds={SPY:'标普 500',QQQ:'纳斯达克 100',DIA:'道琼斯工业',IWM:'罗素 2000',
 XLK:'信息技术',XLC:'通信服务',XLY:'可选消费',XLP:'必选消费',XLE:'能源',XLF:'金融',
 XLV:'医疗保健',XLI:'工业',XLB:'原材料',XLRE:'房地产',XLU:'公用事业'}
const fields='f12,f14,f3,f6,f62,f66,f72,f78,f84,f104,f105,f106,f124,f128,f140'
const base='https://push2.eastmoney.com/api/qt/'
const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d)
const num=n=>Number.isFinite(n)?n:null
const text=t=>typeof t==='string'?t.trim().slice(0,160):''
const ny=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'})
function date(s,us=false){
 if(!Number.isInteger(s)||s<946684800||s>4102444800)return ''
 return us?ny.format(s*1000):new Date((s+28800)*1000).toISOString().slice(0,10)
}
async function json(url,limit=2097152){
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(8500),headers:{'User-Agent':'Mozilla/5.0 WatchDesk/1'}})
 if(!r.ok)throw Error('市场服务暂不可用')
 let bytes=0
 const chunks=[]
 for await(const chunk of r.body){
   if((bytes+=chunk.length)>limit)throw Error('响应过大')
   chunks.push(chunk)
 }
 return JSON.parse(Buffer.concat(chunks).toString())
}
function etfs(raw){
 const rows=[],days=new Map()
 const tradingDay=s=>{
   if(!days.has(s))days.set(s,date(s,true))
   return days.get(s)
 }
 const benchmark=raw?.SPY
 const calendar=benchmark?.symbol==='SPY'&&Array.isArray(benchmark.timestamp)&&benchmark.timestamp.length>=21&&benchmark.timestamp.length<=100?
   benchmark.timestamp.slice(-21).map(tradingDay):[]
 const aligned=calendar.length&&calendar.every((d,i)=>d&&(!i||d>calendar[i-1]))
 for(const [symbol,title] of Object.entries(funds)){
   const item=raw?.[symbol],times=item?.timestamp,prices=item?.close
   if(item?.symbol!==symbol||!Array.isArray(times)||!Array.isArray(prices)||times.length!==prices.length||times.length<2||times.length>100)continue
   const dates=times.map(tradingDay)
   if(dates.some((d,i)=>!d||i&&d<=dates[i-1]))continue
   const price=prices.at(-1)
   if(!Number.isFinite(price)||price<=0)continue
   const sync=aligned&&calendar.at(-1)===dates.at(-1)
   const indexed=sync?new Map(dates.map((d,i)=>[d,prices[i]])):null
   const series=sync?calendar.map(d=>num(indexed.get(d))):prices.slice(-21).map(num)
   const change=n=>series.at(-1-n)>0?(price/series.at(-1-n)-1)*100:null
   rows.push({symbol,title,price,day:dates.at(-1),change:change(1),week:change(5),month:change(20),
     start:sync?calendar[0]:dates.at(-21),series,sector:!['SPY','QQQ','DIA','IWM'].includes(symbol)})
 }
 const day=rows.map(x=>x.day).sort().at(-1),current=rows.filter(x=>x.day===day)
 const spy=current.find(x=>x.symbol==='SPY')
 for(const r of current)r.relative=r.month!=null&&spy?.month!=null&&r.start===spy.start?r.month-spy.month:null
 return {rows:current,total:15,day,source:'Yahoo Finance'}
}
function parseBoards(data,scope){
 const breadth=scope==='breadth',member=scope.startsWith('BK')
 const rows=[]
 for(const r of data){
   const symbol=member?code(String(r?.f12)):text(r?.f12),title=text(r?.f14),day=date(r?.f124)
   if(!symbol||!title||!day||num(r.f3)==null)continue
   if(breadth){
     if(!['000001','399001','899050'].includes(symbol)||![r.f104,r.f105,r.f106].every(n=>Number.isInteger(n)&&n>=0))continue
   }else if(!member&&!/^BK\d{4,6}$/.test(symbol))continue
   rows.push({symbol,title,day,change:r.f3,amount:num(r.f6),net:num(r.f62),huge:num(r.f66),
     large:num(r.f72),medium:num(r.f78),small:num(r.f84),rise:num(r.f104),fall:num(r.f105),flat:num(r.f106),
     leader:text(r.f128),leaderCode:code(String(r.f140))})
 }
 const day=rows.map(x=>x.day).sort().at(-1)
 return {rows:[...new Map(rows.filter(r=>r.day===day).map(r=>[r.symbol,r])).values()],day,source:'东方财富'}
}
async function boards(scope,get){
 const breadth=scope==='breadth'
 const page=async n=>{
   const path=breadth?'ulist.np/get?secids=1.000001,0.399001,0.899050':
     'clist/get?pn='+n+'&pz=100&po=1&np=1&invt=2&fid=f6&fs='+(scope==='sectors'?'m:90+t:2':'b:'+scope)
   const url=base+path+'&fields='+fields+'&fltt=2&ut=bd1d9ddb04089700cf9c27f6f7426281'
   let raw
   try{raw=await get(url)}catch{raw=await get(url.replace('push2.','push2delay.'))}
   if(raw?.rc!==0||!raw.data?.diff)throw Error('市场快照缺失')
   return {total:breadth?3:raw.data.total,rows:Object.values(raw.data.diff)}
 }
 const first=await page(1)
 if(!Number.isInteger(first.total)||first.total<=0)throw Error('市场快照异常')
 const items=first.rows,pages=Math.min(8,Math.ceil(first.total/100))
 for(let n=2;n<=pages;n+=3){
   const batch=await Promise.allSettled(Array.from({length:Math.min(3,pages-n+1)},(_,i)=>page(n+i)))
   for(const result of batch)if(result.status==='fulfilled')items.push(...result.value.rows)
 }
 return {...parseBoards(items,scope),total:first.total}
}
// Sina uses a separate industry taxonomy and does not supply Eastmoney order-size buckets.
const sinaKey=/^new_[a-z0-9]{2,12}$/
const decimal=v=>typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v)?num(Number(v)):num(v)
async function sina(scope,get){
 const sector=scope==='sectors'
 const url='https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/'+(sector?
   'MoneyFlow.ssl_bkzj_bk?page=1&num=100&sort=netamount&asc=0&fenlei=0':
   'Market_Center.getHQNodeData?page=1&num=80&sort=amount&asc=0&node='+scope+'&symbol=&_s_r_a=page')
 const data=await get(url),rows=[]
 if(!Array.isArray(data))throw Error('暂无行业快照')
 for(const r of data){
   const symbol=sector?text(r?.category):code(text(r?.symbol)),title=text(r?.name)
   if(!title||!symbol)continue
   if(sector){
     const change=decimal(r.avg_changeratio),net=decimal(r.netamount)
     if(!sinaKey.test(symbol)||change==null||net==null)continue
     rows.push({symbol,title,change:change*100,net,inflow:decimal(r.inamount),outflow:decimal(r.outamount),
       rate:decimal(r.ratioamount)==null?null:decimal(r.ratioamount)*100})
   }else if(decimal(r.changepercent)!=null)rows.push({symbol,title,price:decimal(r.trade),amount:decimal(r.amount),change:decimal(r.changepercent)})
 }
 return {rows,total:data.length,day:'交易日未提供',source:'新浪财经',sina:true}
}
async function billboard(d,get){
 const query=new URLSearchParams({reportName:'RPT_DAILYBILLBOARD_DETAILSNEW',columns:'ALL',pageNumber:'1',pageSize:'300',sortColumns:'TRADE_DATE',sortTypes:'-1',source:'WEB',client:'WEB'})
 if(d)query.set('filter',"(TRADE_DATE='"+d+"')")
 const raw=await get('https://datacenter-web.eastmoney.com/api/data/v1/get?'+query)
 if(d&&raw?.result===null&&raw?.code===9201)return {rows:[],day:d,total:0,source:'东方财富'}
 if(!Array.isArray(raw?.result?.data))throw Error('龙虎榜未返回记录')
 const records=raw.result.data,day=d||text(records[0]?.TRADE_DATE).slice(0,10)
 if(!validDate(day))throw Error('龙虎榜日期异常')
 const rows=[],seen=new Set()
 let excluded=0
 for(const r of records){
   const symbol=code(String(r?.SECURITY_CODE)),title=text(r?.SECURITY_NAME_ABBR),reason=text(r?.EXPLANATION)
   if(text(r?.TRADE_DATE).slice(0,10)!==day)continue
   if(!symbol){excluded++;continue}
   if(!title||num(r.BILLBOARD_NET_AMT)==null)continue
   const key=symbol+'|'+reason
   if(seen.has(key))continue
   seen.add(key)
   rows.push({symbol,title,reason,change:num(r.CHANGE_RATE),net:r.BILLBOARD_NET_AMT,buy:num(r.BILLBOARD_BUY_AMT),sell:num(r.BILLBOARD_SELL_AMT)})
 }
 if(records.length>excluded&&!rows.length)throw Error('龙虎榜数据不匹配')
 return {rows,day,excluded,total:(d?raw.result.count:records.filter(r=>text(r.TRADE_DATE).startsWith(day)).length)-excluded,source:'东方财富',truncated:!d&&records.length===300&&text(records.at(-1).TRADE_DATE).startsWith(day)}
}
function parseRadar(raw){
 const list=raw?.data?.rows
 if(!Array.isArray(list)||list.length>15000)throw Error('暂无行情')
 const rows=[],seen=new Set()
 for(const r of list){
   const id=r?.symbol
   if(typeof id!=='string'||!/^[A-Z][A-Z0-9-]{0,11}$/.test(id)||seen.has(id))continue
   const number=v=>typeof v==='string'&&/^[+-]?\d+(?:\.\d+)?$/.test(v)&&Number.isFinite(+v)?+v:null
   const price=number(String(r.lastsale).replace(/^\$/,'')),change=number(String(r.pctchange).replace(/%$/,''))
   const volume=number(String(r.volume))
   if(!(price>0)||change===null||change<=-100)continue
   seen.add(id)
   rows.push({id,price,change,volume:Number.isSafeInteger(volume)&&volume>=0?volume:null})
 }
 return {rows,total:list.length,source:'Nasdaq',truncated:list.length===15000}
}
function createOverview(get=json,clock=Date.now){
 const cache=new Map(),inflight=new Map()
 return async function snapshot(scope,force=false){
   if(!sinaKey.test(scope)&&!['us','usRadar','sectors','breadth','billboard'].includes(scope)&&!/^BK\d{4,6}$/.test(scope)&&
     !(scope.startsWith('billboard:')&&validDate(scope.slice(10))))throw Error('无效的市场范围')
   const old=cache.get(scope)
   if(inflight.has(scope))return inflight.get(scope)
   if(old&&(!force||scope==='usRadar')&&clock()-old.fetched<60000)return old
   if(inflight.size>=5)throw Error('市场查询繁忙，请稍后再试')
   const task=(async()=>{
     const result=scope==='usRadar'?parseRadar(await get('https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=15000&offset=0&download=true',6291456)):
       scope==='us'?etfs(await get('https://query1.finance.yahoo.com/v8/finance/spark?symbols='+Object.keys(funds).join(',')+'&range=3mo&interval=1d')):
       scope.startsWith('billboard')?await billboard(scope.slice(10),get):
       sinaKey.test(scope)?await sina(scope,get):await boards(scope,get).catch(error=>{
         if(scope==='sectors')return sina(scope,get)
         throw error
       })
     if(!result.rows.length&&(!scope.startsWith('billboard')||result.total!==0))throw Error('暂缺市场数据')
     const partial=result.truncated||result.rows.length<result.total
     if(scope==='usRadar'&&old&&result.rows.length<old.rows.length/2)throw Error('快照不完整')
     if(old&&scope!=='usRadar'&&result.source===old.source&&(result.day<old.day||result.day===old.day&&partial&&result.rows.length<old.rows.length))throw Error('快照不完整')
     const value={version:1,scope,...result,partial:!!partial,fetched:clock()}
     cache.delete(scope)
     if(cache.size>=32)cache.delete(cache.keys().next().value)
     cache.set(scope,value)
     return value
   })().catch(()=>{if(old&&clock()-old.fetched<86400000)return {...old,stale:true}
     throw Error('行情暂不可用，请稍后刷新')}).finally(()=>inflight.delete(scope))
   inflight.set(scope,task)
   return task
 }
}
module.exports={snapshot:createOverview(),createOverview,etfs,parseBoards,billboard}
