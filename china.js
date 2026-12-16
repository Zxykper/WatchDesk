// Mainland equities only. Keep exchange as part of the cache and watchlist identity.
const venues={SH:'上交所',SZ:'深交所',BJ:'北交所'}
const directory=[
 ['600519.SH','贵州茅台','GZMT'],['000001.SZ','平安银行','PAYH'],['920001.BJ','纬达光电','WDGD'],
 ['600036.SH','招商银行','ZSYH'],['601318.SH','中国平安','ZGPA'],['688981.SH','中芯国际','ZXGJ'],
 ['300750.SZ','宁德时代','NDSD'],['002594.SZ','比亚迪','BYD'],['000858.SZ','五粮液','WLY'],['300059.SZ','东方财富','DFCF']
]
function code(input){
 const s=input.trim().toUpperCase().replace(/^(SH|SZ|BJ)\.?(\d{6})$/,'$2.$1')
 const m=/^(\d{6})(?:\.(SH|SZ|BJ))?$/.exec(s)
 if(!m)return ''
 const venue=/^(60|68)/.test(s)?'SH':/^(00|30)/.test(s)?'SZ':/^92/.test(s)?'BJ':''
 return venue&&(!m[2]||m[2]===venue)?m[1]+'.'+venue:''
}
function search(input){
 const key=input.trim().toUpperCase(),name=code(key)
 const entries=directory.filter(([id,title,abbr])=>name?id===name:id.startsWith(key)||title.includes(key)||abbr.startsWith(key))
 if(name&&!entries.length)return [{name,title:'按代码打开'}]
 return entries.map(([name,title])=>({name,title}))
}
const ticker=name=>name.slice(-2).toLowerCase()+name.slice(0,6)
async function request(url,encoding='utf8'){
 const res=await fetch(url,{signal:AbortSignal.timeout(10000),redirect:'error'})
 if(!res.ok)throw Error('行情源返回 '+res.status)
 return new TextDecoder(encoding).decode(await res.arrayBuffer())
}
function bar(o,h,l,c,v){
 const row={o:+o,h:+h,l:+l,c:+c,v:+v}
 if([o,h,l,c,v].some(x=>x==null||x===''||!Number.isFinite(+x))||row.l<=0||row.l>Math.min(row.o,row.c)||row.h<Math.max(row.o,row.c)||row.v<0)throw Error('行情字段异常')
 return row
}
function daily(name,raw){
 const item=raw.data
 if(item?.code!==name.slice(0,6)||!item.name||!Array.isArray(item.klines))throw Error('未查到该 A 股，请检查代码')
 let last=''
 const data=item.klines.map(line=>{
   const [date,o,c,h,l,v]=line.split(',')
   if(!/^\d{4}-\d\d-\d\d$/.test(date)||date<=last)throw Error('日线日期异常')
   if(!v)throw Error('缺少成交量')
   last=date
   return {date,...bar(o,h,l,c,Number(v)*100)}
 })
 if(data.length<2)throw Error('可用日线不足两根')
 return {name,title:item.name,venue:venues[name.slice(-2)],data,fetched:Date.now(),status:'已更新'}
}
function minutes(name,rows){
 const data=[],periods=[]
 let last=0
 for(const r of rows){
   const date=r.day.slice(0,10)
   const start=Date.parse(date+'T09:30:00+08:00')/1000
   // Sina stamps the end of each trading minute. Bucket by its start.
   const t=Date.parse(r.day.replace(' ','T')+'+08:00')/1000-60
   if(!Number.isFinite(t)||t<=last)throw Error('分钟线时间异常')
   const offset=t-start
   if(!(offset>=0&&offset<7200||offset>=12600&&offset<19800))continue
   if(last<start)for(const delta of [0,12600])periods.push({start:start+delta,end:start+delta+7200,session:'regular'})
   last=t
   data.push({t,...bar(r.open,r.high,r.low,r.close,r.volume)})
 }
 if(!data.length)throw Error('暂无分钟线')
 return {name,china:true,data,periods,fetched:Date.now()}
}
function quotes(names,body){
 const result=[]
 for(const line of body.split(';')){
   const fields=line.split('~'),name=names.find(s=>line.trim().startsWith('v_'+ticker(s)+'="'))
   if(!name||fields[2]!==name.slice(0,6)||!/^\d{14}$/.test(fields[30]))continue
   const time=Date.parse(fields[30].replace(/(....)(..)(..)(..)(..)(..)/,'$1-$2-$3T$4:$5:$6+08:00'))
   const price=+fields[3],prev=+fields[4]
   if(Number.isFinite(time)&&price>0&&prev>0)result.push({name,time,price,prev})
 }
 return result
}
const cache=new Map(),pending=new Map()
async function api(route,q,force){
 if(route==='search')return search(q)
 if(route==='snapshot'){
   const names=q.split(',')
   if(names.length>30||!names.every(n=>n&&code(n)===n))throw Error('无效自选代码')
   return quotes(names,await request('https://qt.gtimg.cn/q='+names.map(ticker).join(','),'gb18030'))
 }
 if(!q||code(q)!==q||!['history','minutes'].includes(route))throw Error('无效的 A 股请求')
 const key=route+q,old=cache.get(key),isDay=route==='history'
 if(!force&&old&&Date.now()-old.fetched<(isDay?300000:45000))return {...old,status:'缓存'}
 if(pending.has(key))return pending.get(key)
 const task=(async()=>{
   const secid=(q.endsWith('SH')?'1.':'0.')+q.slice(0,6)
   const url=isDay?'https://push2his.eastmoney.com/api/qt/stock/kline/get?secid='+secid+'&klt=101&end=20500101&lmt=1250&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57&fqt=0':
     'https://quotes.sina.cn/cn/api/json_v2.php/CN_MarketDataService.getKLineData?symbol='+ticker(q)+'&scale=1&ma=no&datalen=1023'
   try{
     const raw=JSON.parse(await request(url))
     const item=isDay?daily(q,raw):minutes(q,raw)
     if(cache.size>=120)cache.delete(cache.keys().next().value)
     cache.set(key,item)
     return item
   }catch(e){
     if(old)return {...old,status:'更新失败 · 旧缓存',stale:true}
     throw e
   }
 })()
 pending.set(key,task)
 try{return await task}finally{pending.delete(key)}
}
module.exports={api,code,search,daily,minutes,quotes}
