const {minutes,stream}=require('./src/intraday')
const http = require('node:http')
const fs = require('node:fs/promises')
const path = require('node:path')
const {execFile} = require('node:child_process')
const base = 'https://query1.finance.yahoo.com'
const ticker = /^[A-Z][A-Z0-9]{0,8}(?:-[A-Z]{1,2})?$/
const venues = new Set(['NMS','NGM','NCM','NYQ','ASE','PCX','BTS','BZX'])
const valid = (type, exchange) => ['EQUITY','ETF'].includes(type) && venues.has(exchange)
const calendar = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/New_York'})
const day = seconds => calendar.format(seconds * 1000)
const {readQuote,singleFlight,monitor}=require('./src/quote-engine')
const pendingHistory=singleFlight()
// Keep validation in the measured gateway attempt. Do not parse a five-year series twice.
const validatedDays=new WeakMap()
const cache = path.join(process.env.WATCHDESK_DATA||path.join(__dirname,'private'),'history-v2')

async function request(url,avoid) {
  const headers={'User-Agent':'Mozilla/5.0 WatchDesk/0.9'}
  const decode=res=>{
    if(res.status===404)throw Object.assign(Error('未找到该美股代码'),{status:404})
    if(res.status===429)throw Object.assign(Error('行情源限流，请稍后重试'),{status:429})
    if(!res.ok)throw Object.assign(Error('行情源返回 '+res.status),{status:res.status})
    return res.json()
  }
  if(!url.startsWith('/v8/finance/chart/')){
    const financial=url.startsWith('/ws/fundamentals-')
    const host=financial&&avoid==='us-yahoo1'?'https://query2.finance.yahoo.com':base
    return decode(await fetch(host+url,{headers,redirect:'error',signal:AbortSignal.timeout(financial?7000:12000)}))
  }
  // Independent Yahoo gateways, same currency, venue and adjustment checks.
  const suffix=url.includes('interval=1m&')?'-minute':''
  const primary='us-yahoo1'+suffix,mirror='us-yahoo2'+suffix
  const order=(avoid?avoid===primary:monitor.preferBackup(primary,mirror))?[mirror,primary]:[primary,mirror]
  const get=async id=>{
    const host=id===primary?base:'https://query2.finance.yahoo.com'
    const raw=await monitor.measure(id,async()=>{
      const payload=await readQuote(host+url,decode,{headers,retry:false,timeout:3500})
      if(payload?.chart?.result?.[0]?.meta?.symbol!==url.split('?')[0].split('/').at(-1))throw Object.assign(Error('行情源连接失败，请检查网络后重试'),{transient:true})
      const raw={...payload,gateway:id}
      if(!suffix){
        try{validatedDays.set(raw,normalize(raw,payload.chart.result[0].meta.symbol))}
        catch(error){throw Object.assign(error,{transient:true})}
      }
      return raw
    })
    return raw
  }
  try{return await get(order[0])}
  catch(error){
    if(avoid||error.status<500||url.includes('range=1mo')||url.includes('includePrePost=false'))throw error
    return get(order[1])
  }
}

// Two gateways of the same vendor. Do not advertise these as independent feeds.
const verifyRead=singleFlight()
async function checkUS(name,fetcher=request){
 const path='/v8/finance/chart/'+name+'?range=1mo&interval=1d&events=div%2Csplits'
 return Promise.all(['us-yahoo2','us-yahoo1'].map(async avoid=>{
   try{
     const item=normalize(await fetcher(path,avoid),name)
     return {name,gateway:item.gateway,data:item.data.slice(-10)}
   }catch{return null}
 }))
}
const statementRead=singleFlight()
async function statements(symbol,fetcher=request){
 const keys={revenue:'annualOperatingRevenue',profit:'annualNetIncome',eps:'annualDilutedEPS',cash:'annualOperatingCashFlow',gross:'annualGrossProfit'}
 const end=Math.floor(Date.now()/1000),start=end-6*366*86400
 const pathFor=fields=>'/ws/fundamentals-timeseries/v1/finance/timeseries/'+symbol+'?symbol='+symbol+'&type='+fields.join(',')+'&period1='+start+'&period2='+end
 const raw=await fetcher(pathFor(Object.values(keys)))
 const map=new Map()
 function collect(raw,fill=false){
   for(const series of raw?.timeseries?.result||[]){
     if(series.meta?.symbol?.[0]!==symbol)continue
     for(const [key,field] of Object.entries(keys))for(const point of series[field]||[]){
       const date=point.asOfDate,v=point.reportedValue?.raw,unit=point.currencyCode
       if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(v)||!unit||point.periodType!=='12M')continue
       if(fill&&(!map.has(date)||map.get(date)[key]!=null))continue
       const row=map.get(date)||{date,unit}
       if(row.unit===unit){row[key]=v;map.set(date,row)}
     }
   }
 }
 collect(raw)
 const rows=[...map.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5)
 const missing=Object.keys(keys).filter(k=>rows.some(r=>r[k]==null))
 if(missing.length){
   try{collect(await fetcher(pathFor(missing.map(k=>keys[k])),'us-yahoo1'),true)}catch{} // Partial annual data remains useful.
 }
 if(!rows.length)throw Error('暂无该标的年度财报')
 return rows
}

async function search(q) {
  const result = await request('/v1/finance/search?quotesCount=25&newsCount=0&q='+encodeURIComponent(q))
  return result.quotes.filter(x=>ticker.test(x.symbol)&&valid(x.quoteType,x.exchange))
    .slice(0,10).map(x=>({name:x.symbol,title:x.longname||x.shortname,venue:x.exchDisp}))
}

function normalize(raw,name) {
  const checked=validatedDays.get(raw)
  if(checked?.name===name)return checked
  const r = raw.chart.result?.[0], m = r?.meta
  if (!m || m.symbol!==name || m.currency!=='USD' || !valid(m.instrumentType,m.exchangeName))
    throw Error('仅支持美国主要交易所的美元股票和 ETF')
  const quotes=r.indicators.quote[0], adj=r.indicators.adjclose?.[0]?.adjclose
  const data=[]
  const dividends=new Map(Object.values(r.events?.dividends||{}).filter(e=>Number.isFinite(e?.date)&&Number.isFinite(e.amount)&&e.amount>0).map(e=>[day(e.date),e.amount]))
  const splits=new Set(Object.values(r.events?.splits||{}).filter(e=>Number.isFinite(e?.date)).map(e=>day(e.date)))
  let skipped=0
  for (const [i,time] of r.timestamp.entries()) {
    const [o,h,l,c,v]=['open','high','low','close','volume'].map(k=>quotes[k][i])
    if (![time,o,h,l,c,v].every(Number.isFinite)||time<=0||time>Date.now()/1000+86400||l<=0||l>Math.min(o,c)||h<Math.max(o,c)||v<0) {
      skipped++
      continue
    }
    const date=day(time)
    if(data.length && date<=data.at(-1).date) throw Error('行情日期重复或乱序')
    data.push({date,o,h,l,c,v,adj:Number.isFinite(adj?.[i])&&adj[i]>0?adj[i]:null,...(splits.has(date)?{split:true}:{}),...(dividends.has(date)?{dividend:dividends.get(date)}:{})})
  }
  if(data.length<2) throw Error('可用日线不足两根')
  return {name,title:m.longName||m.shortName||name,venue:m.fullExchangeName,
    fetched:Date.now(),skipped,data,gateway:raw.gateway}
}

function mergeRecent(saved,item){
  if(!saved||saved.name!==item.name||!item.data.length)return null
  const first=item.data[0].date,last=saved.data.at(-1).date
  if(item.skipped||!item.data.some(b=>b.date===last))return null
  const prior=saved.data.filter(b=>b.date>=first&&b.date<last)
  if(prior.length<2||prior.some((b,i)=>{
    const n=item.data[i]
    return !n||n.date!==b.date||n.c!==b.c||!Number.isFinite(b.adj)||!Number.isFinite(n.adj)||Math.abs(n.adj-b.adj)>.00001*b.c
  })||item.data.some(b=>b.split||b.dividend))return null
  const min=String(+item.data.at(-1).date.slice(0,4)-5)+item.data.at(-1).date.slice(4)
  return {...item,incremental:true,recovered:0,gapDates:[],data:saved.data.filter(b=>b.date>=min&&b.date<first).concat(item.data)}
}
// Compare only observed dates within the five-year window. Never infer trading
// days from weekdays, or splice bars across different adjustment histories.
function missingDays(item,saved,raw){
  const dates=new Set(item.data.map(b=>b.date))
  const last=item.data.at(-1).date
  const start=String(Number(last.slice(0,4))-5)+last.slice(4)
  const missing=new Set()
  for(const bar of saved?.data||[])if(bar.date>start&&bar.date<=last&&!dates.has(bar.date))missing.add(bar.date)
  for(const date of saved?.gapDates||[])if(date>start&&!dates.has(date))missing.add(date)
  if(item.skipped)for(const time of raw.chart.result[0].timestamp){
    if(Number.isFinite(time)&&time>0&&time<=Date.now()/1000+86400&&day(time)>start&&!dates.has(day(time)))missing.add(day(time))
  }
  for(const date of missing)if(!require('./src/market').tradingDay(date,false).open)missing.delete(date)
  return missing
}
async function history(name,force,fetcher=request,dir=cache) {
  // Include the disk read and atomic write in the same flight.
  if(!ticker.test(name))throw Error('无效代码')
  const file=path.join(dir,'us-'+name+'.json')
  const load=()=>loadHistory(name,force,fetcher,dir)
  const item=await pendingHistory(file,load)
  // A manual refresh may have joined a cache-only read.
  return force&&item.status==='缓存'?pendingHistory(file,load):item
}
async function loadHistory(name,force,fetcher,dir) {
  const file=path.join(dir,'us-'+name+'.json')
  let saved
  try {
    const item=JSON.parse(await fs.readFile(file,'utf8'))
    if(item.name===name && item.data?.length>=2 && item.fetched){delete item.raw;saved=item}
  } catch {}
  if(saved&&!force&&Date.now()-saved.fetched<900000) return {...saved,status:'缓存'}

  let raw,item
  try {
    const pathFor=range=>'/v8/finance/chart/'+name+'?range='+range+'&interval=1d&events=div%2Csplits'
    if(!force&&!saved?.gapDates?.length&&saved?.data.length>=250&&Date.now()-saved.fetched<14*86400000){
      try{item=mergeRecent(saved,normalize(await fetcher(pathFor('1mo')),name))}
      catch(error){if(error.status===404||error.status===429)throw error}
    }
    if(!item){
      raw=await fetcher(pathFor('5y'))
      item=normalize(raw,name)
      const missing=missingDays(item,saved,raw)
      // A cached benchmark supplies observed trading dates, never prices.
      // Include only internal gaps since listing, without a new SPY subscription.
      if(name!=='SPY'){
        try{
          const ref=JSON.parse(await fs.readFile(path.join(dir,'us-SPY.json'),'utf8'))
          const days=new Set(item.data.map(b=>b.date))
          if(ref.name==='SPY'&&Array.isArray(ref.data))for(const b of ref.data.slice(-60)){
            if(b.v>0&&b.c>0&&/^\d{4}-\d\d-\d\d$/.test(b.date)&&b.date>item.data[0].date&&
               b.date<item.data.at(-1).date&&!days.has(b.date))missing.add(b.date)
          }
        }catch{} // Benchmark not loaded on this device.
      }
      item.recovered=0
      if(missing.size){
        // One independent read. Replace only with a strict superset of real bars.
        try{
          const retry=await fetcher(pathFor('5y')+'&includePrePost=false',raw.gateway)
          const next=normalize(retry,name)
          const dates=new Set(next.data.map(b=>b.date))
          const recovered=next.data.filter(b=>b.v>0&&missing.has(b.date)).length
          if(recovered&&!next.data.some(b=>missing.has(b.date)&&!(b.v>0))&&item.data.every(b=>dates.has(b.date))){
            item={...next,recovered}
            raw=retry
          }
        }catch{} // Keep validated rows and report unresolved dates.
      }
      const present=new Set(item.data.map(b=>b.date))
      item.gapDates=[...new Set([...missing,...missingDays(item,saved,raw)])].filter(date=>!present.has(date)).sort()
      // Don't overwrite a more complete cache with a truncated copy ending on
      // the same date. Never graft old adjusted prices onto a revised series.
      if(item.gapDates.length&&saved&&saved.data.at(-1).date===item.data.at(-1).date){
        const known=new Set(saved.data.map(b=>b.date))
        if(item.gapDates.some(date=>known.has(date))&&item.data.every(b=>known.has(b.date)))
          return {...saved,stale:true,status:'更新失败 · 旧缓存'}
      }
    }
    if(saved&&item.data.at(-1).date<saved.data.at(-1).date)throw Error("返回日线早于缓存")
  } catch(e) {
    if(saved) return {...saved,stale:true,status:'更新失败 · 旧缓存'}
    throw e
  }
  try {
    await fs.mkdir(dir,{recursive:true})
    await fs.writeFile(file+'.tmp',JSON.stringify(item))
    await fs.rename(file+'.tmp',file)
  } catch { return {...item,status:'未能缓存'} }
  return {...item,status:'已更新'}
}

const faviconSvg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#0f1826"/><rect x=".75" y=".75" width="30.5" height="30.5" rx="6.25" fill="none" stroke="#58dacf" stroke-opacity=".35" stroke-width="1.5"/><path d="M5.5 22.5L12 11.5L17 18L26.5 6.5M14.5 25L26.5 13" fill="none" stroke="#58dacf" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const assets={'/desk-ui.css':'text/css','/coins.html':'text/html','/coins.js':'text/javascript','/coins.css':'text/css','/privacy.js':'text/javascript','/privacy.css':'text/css','/appearance.js':'text/javascript','/downloads.js':'text/javascript','/manifest.webmanifest':'application/manifest+json','/sw.js':'text/javascript','/apple-touch-icon.png':'image/png','/icon-192.png':'image/png','/icon-512.png':'image/png','/i18n.js':'text/javascript','/i18n-en.js':'text/javascript','/widgets.js':'text/javascript','/flowboard.js':'text/javascript','/pinyin-pro.js':'text/javascript','/insights.js':'text/javascript','/paper.js':'text/javascript','/sizing.js':'text/javascript','/journal.js':'text/javascript','/funds.js':'text/javascript','/strategy.js':'text/javascript','/plans.js':'text/javascript','/cnview.js':'text/javascript','/welcome.html':'text/html','/indicators.js':'text/javascript','/editor.js':'text/javascript','/dashboard.js':'text/javascript','/research.js':'text/javascript','/cloud.js':'text/javascript','/workspace.js':'text/javascript','/index.html':'text/html','/style.css':'text/css','/market.js':'text/javascript',
  '/signals.js':'text/javascript','/app.js':'text/javascript','/tdx.js':'text/javascript','/quotes.js':'text/javascript'}
// Custom OpenAI endpoints only. Pin the checked public address to the TLS connection.
const blockedAI=new (require('node:net').BlockList)()
for(const [ip,bits] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],
 ['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],
 ['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',3]])
 blockedAI.addSubnet(ip,bits)

async function relayAI(req,res,send){
 const abort=new AbortController()
 const timer=setTimeout(()=>abort.abort(),60000)
 res.once('close',()=>abort.abort())
 try{
   let size=0,chunks=[]
   for await(const part of req){
     if((size+=part.length)>262144)return send(413,{})
     chunks.push(part)
   }
   let input,target
   try{
     input=JSON.parse(Buffer.concat(chunks).toString())
     target=new URL(input.endpoint)
   }catch{return send(400,{})}
   const list=input.action==='models',auth=req.headers.authorization
   if(!['models','chat'].includes(input.action)||target.protocol!=='https:'||target.port||
      target.username||target.password||target.search||target.hash||!target.pathname.endsWith('/chat/completions')||
      !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(target.hostname)||!/^Bearer [!-~]{1,4096}$/.test(auth||''))return send(400,{})
   if(list)target.pathname=target.pathname.replace(/chat\/completions$/,'models')
   const {model,messages}=input.body||{}
   if(!list&&(typeof model!=='string'||!model.trim()||!Array.isArray(messages)||!messages.length||
      !messages.every(m=>m&&['system','user'].includes(m.role)&&typeof m.content==='string')))return send(400,{})
   const {address}=await require('node:dns').promises.lookup(target.hostname,{family:4})
   if(blockedAI.check(address))return send(403,{})
   const result=await new Promise((resolve,reject)=>{
     const out=require('node:https').request(target,{
       method:list?'GET':'POST',agent:false,family:4,lookup:(_,opts,cb)=>cb(null,address,4),
       headers:{Authorization:auth,'Content-Type':'application/json'},signal:abort.signal
     },up=>{
       const data=[]
       let bytes=0
       up.on('error',reject)
       up.on('data',chunk=>{
         if((bytes+=chunk.length)>1048576)up.destroy(new Error('limit'))
         else data.push(chunk)
       })
       up.on('end',()=>resolve({status:up.statusCode,text:Buffer.concat(data).toString()}))
     })
     out.on('error',reject)
     out.end(list?undefined:JSON.stringify({model,messages,stream:false}))
   })
   const {status,text}=result
   if(status>=300&&status<400)return send(502,{reason:'redirect'})
   if(status>=400){
     const reason=/insufficient_quota|insufficient.balance|余额不足/i.test(text)?'quota':
       /model_not_found|model.+(?:not found|does not exist)|模型不存在/i.test(text)?'model':''
     return send(status,{reason})
   }
   let json
   try{json=JSON.parse(text)}catch{return send(502,{reason:'format'})}
   const value=list?json?.data?.map?.(m=>m?.id).filter(id=>typeof id==='string'&&id.length<=100):json?.choices?.[0]?.message?.content
   if((list?!Array.isArray(value):typeof value!=='string')||JSON.stringify(value).includes(auth.slice(7)))return send(502,{reason:'format'})
   send(200,list?{models:value}:{choices:[{message:{content:value}}]})
 }catch{
   if(!res.destroyed)send(abort.signal.aborted?504:502,{reason:'network'})
 }finally{clearTimeout(timer)}
}

const publicMode=process.env.WATCHDESK_PUBLIC==='1'||!!process.env.PORT
const pkgVersion=(()=>{try{return require('./package.json').version||'1.7.22'}catch{return '1.7.22'}})()
let sync
function syncRoute(req,res,send){
 const {WATCHDESK_SYNC_DATABASE_URL:databaseUrl,WATCHDESK_SYNC_ORIGINS:list,WATCHDESK_ACCOUNT_SECRET:accountSecret}=process.env
 if(!databaseUrl||!list||!accountSecret)return send(503,{error:'sync_off'})
 try{
   sync??=require('./sync-server').createSyncServer({databaseUrl,accountSecret,origins:list.split(',').map(s=>s.trim())})
   sync.emit('request',req,res)
 }catch{return send(503,{error:'sync_off'})}
}
const server=http.createServer(async(req,res)=>{
  const send=(code,obj)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj))}
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('Content-Security-Policy',"object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
  // Public OAuth disclosures are read-only and accessible from Google's consent screen.
  if(publicMode&&['GET','HEAD'].includes(req.method)&&['/about','/privacy','/terms'].includes(req.url)){
    const nav='<nav><a href="/">WatchDesk</a> · <a href="/privacy">隐私政策 / Privacy</a> · <a href="/terms">用户协议 / Terms</a></nav>'
    let body='<h1>观澜 WatchDesk</h1><p>本地看盘、行情预警与模拟交易。Google 登录仅用于可选账号身份验证，登录后自动加密同步两市自选、布局及模拟账户。</p><p>Local charts, alerts and paper trading. Google sign-in is optional and used for authentication. Signing in automatically syncs encrypted watchlists, layouts and paper accounts for both markets.</p>'
    if(req.url!=='/about'){
      const doc=req.url==='/privacy'?'PRIVACY':'TERMS'
      try{
        const copies=await Promise.all(['.md','.en.md'].map(ext=>fs.readFile(path.join(__dirname,'docs',doc+ext),'utf8')))
        body='<p><a href="#en">English ↓</a></p>'+copies.map((copy,i)=>'<section id="'+(i?'en':'zh')+'">'+copy.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replace(/^## (.+)$/gm,'<h2>$1</h2>').replace(/^# (.+)$/gm,'<h1>$1</h1>')+'</section>').join('<hr>')
      }catch{return send(503,{})}
    }
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
    return res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WatchDesk · '+req.url.slice(1)+'</title><style>body{font:16px/1.7 system-ui;margin:auto;padding:20px;max-width:720px;overflow-wrap:anywhere;color:#19293b}section{white-space:pre-line}a{color:#006c65}h1,h2{line-height:1.3;margin-bottom:0}</style>'+nav+body)
  }
  // Only the account endpoint supports cross-origin desktop clients, using its own exact allowlist.
  if(publicMode&&(req.url==='/api/watchdesk-sync'||req.url==='/api/watchdesk-sync/health'||req.url==='/api/watchdesk-sync/google'||['/api/watchdesk-sync/google?en','/api/watchdesk-sync/google?inline','/api/watchdesk-sync/google?inline&en'].includes(req.url))){
    const host=req.headers.host
    if(!host||!process.env.WATCHDESK_SYNC_ORIGINS?.split(',').some(s=>s.trim()==='https://'+host))return send(403,{})
    return syncRoute(req,res,send)
  }
  const localOrigin='http://127.0.0.1:'+server.address().port
  // Browsers send "null" for sandboxed or local pages, which is not a valid URL.
  const sameOrigin=req.headers.origin===localOrigin||(publicMode&&URL.canParse(req.headers.origin)&&new URL(req.headers.origin).host===req.headers.host)
  if(req.headers.origin&&!sameOrigin)return send(403,{})
  if((!publicMode&&req.headers.host!=='127.0.0.1:'+server.address().port) || !['GET','DELETE','POST'].includes(req.method)||req.headers['sec-fetch-site']==='cross-site') return send(403,{})
  try {
    const url=new URL(req.url,'http://127.0.0.1')
    if(req.method==='POST'){
      if(url.pathname==='/api/cn/download'){
        if(!sameOrigin||req.headers['x-watchdesk-action']!=='download-daily')return send(403,{})
        const name=url.searchParams.get('q')
        const cn=require('./src/china')
        if(!name||name.length!==9||cn.code(name)!==name)return send(400,{})
        return send(200,await cn.api('sync',name,false,1,false,false,false,url.searchParams.get('prefer'),true))
      }
      if(req.url!=='/api/ai'||!sameOrigin||
         req.headers['x-watchdesk-action']!=='ai'||req.headers['content-type']!=='application/json')return send(403,{})
      return relayAI(req,res,send)
    }
    if(req.method==='DELETE'){
      if(url.pathname!=='/api/cn/selection'||!sameOrigin||req.headers['x-watchdesk-action']!=='remove-selection')return send(403,{})
      const name=url.searchParams.get('q'),stamp=url.searchParams.get('fetched')
      if(!/^\d{6}\.(SH|SZ|BJ)$/.test(name)||!/^\d{1,15}$/.test(stamp))return send(400,{})
      if(!require('./src/cnstore').store().remove(name,Number(stamp)))return send(409,{error:'数据已变化，请刷新列表'})
      return send(200,{removed:true})
    }
    if(url.pathname==='/favicon.svg'||url.pathname==='/favicon.ico'){
      res.writeHead(200,{'Content-Type':'image/svg+xml; charset=utf-8'})
      return res.end(faviconSvg)
    }
    const entry=['/','/index.html'].includes(url.pathname)
    const route=entry?(['us','cn','crypto'].includes(url.searchParams.get('market'))?'/index.html':'/welcome.html'):url.pathname
    // The directory loads on demand after the privacy notice.
    if(Object.hasOwn(assets,route)){
      let file=await fs.readFile(path.join(__dirname,'src',route))
      if(route==='/index.html'&&url.searchParams.get('market')==='crypto'){
        const spot=await fs.readFile(path.join(__dirname,'src','coins.html'),'utf8')
        file=Buffer.from(file.toString().replace('<!-- spot tools -->',()=>spot))
      }
      const mime=assets[route]
      const headers={'Content-Type':mime.startsWith('image/')?mime:mime+'; charset=utf-8'}
      if(route==='/sw.js')headers['Service-Worker-Allowed']='/'
      res.writeHead(200,headers)
      return res.end(file)
    }
    const q=(url.searchParams.get('q')||'').trim()
    if(route==='/api/capitalization'){
      try{return send(200,await require('./src/crypto-feed').capitalization(url.searchParams.get('venue'),q))}
      catch(e){return send(e instanceof RangeError?400:502,{error:'Market cap unavailable'})}
    }
    if(route==='/api/depth'){
      try{return send(200,await require('./src/crypto-feed').depth(url.searchParams.get('venue'),q))}
      catch(e){return send(e instanceof RangeError?400:502,{error:'Depth unavailable'})}
    }
    if(route==='/api/crypto/board'||route==='/api/crypto/bars'){
      const feed=require('./src/crypto-feed'),venue=url.searchParams.get('venue')
      try{
        const data=route.endsWith('/board')?await feed.board(venue):await feed.history(venue,q,Number(url.searchParams.get('minutes')))
        return send(200,data)
      }catch(e){return send(e instanceof RangeError?400:502,{error:'Spot feed unavailable'})}
    }
    if(route==='/api/version')return send(200,{version:pkgVersion})
    if(route==='/api/verify'&&ticker.test(q))return send(200,await verifyRead(q,()=>checkUS(q)))
    if(route==='/api/quote-events'){
      res.setHeader('Cache-Control','no-store')
      return send(200,monitor.history())
    }
    if(route==='/api/quote-health')return send(200,monitor.report(true))
    if(route==='/api/overview'){
      if(!/^(us|usRadar|sectors|breadth|new_[a-z0-9]{2,12}|BK[0-9]{4,6}|billboard(:[0-9]{4}-[0-9]{2}-[0-9]{2})?)$/.test(q))return send(400,{error:'无效的市场查询'})
      return send(200,await require('./src/overview').snapshot(q,url.searchParams.has('refresh')))
    }
    if(route.startsWith('/api/opend/')){
      const client=require('./src/opend'),port=Number(process.env.WATCHDESK_OPEND_PORT||11111)
      if(!Number.isInteger(port)||port<1024||port>65535)return send(400,{error:'OpenD 端口配置无效'})
      if(route==='/api/opend/probe')return send(200,{...await client.probe(port),port})
      if(route==='/api/opend/live'){
        const names=[...new Set(q.split(','))]
        if(names.length<=30&&names.every(s=>ticker.test(s)))return client.stream(res,port,names)
      }
      if(ticker.test(q)&&['/api/opend/history','/api/opend/minutes'].includes(route))
        return send(200,await client.history(port,q,route.endsWith('/minutes'),url.searchParams.has('refresh')))
      return send(400,{error:'无效的富途行情请求'})
    }
    if(route==='/api/cn/local'&&q&&q.length<=320){
      const data=await require('./src/china').api('local',q,false,1,false,false,true)
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'})
      return res.end(data)
    }
    if(route.startsWith('/api/cn/')&&q&&q.length<=320)return send(200,await require('./src/china').api(route.slice(8),q,url.searchParams.has('refresh'),Number(url.searchParams.get('scale')??1),url.searchParams.has('more'),url.searchParams.has('repair'),false,url.searchParams.get('prefer'),false,url.searchParams.has('batch')))
    if(route==='/api/minutes'&&ticker.test(q))return send(200,await minutes(q,request,url.searchParams.has('refresh')))
    if(route==='/api/live'){
      const names=[...new Set(q.split(','))]
      if(names.length<=30&&names.every(s=>ticker.test(s)))return stream(res,names)
      return send(400,{error:'无效的订阅代码'})
    }
    if(route==='/api/search'&&q&&q.length<=70) return send(200,await search(q))
    if(route==='/api/statements'&&ticker.test(q))return send(200,await statementRead(q,()=>statements(q)))
    if(route==='/api/history'&&ticker.test(q)) return send(200,await history(q,url.searchParams.has('refresh')))
    send(404,{error:'请检查代码或请求路径'})
  } catch(e) {
    send(502,{error:/^[\u4e00-\u9fff]/.test(e.message)?e.message:'行情源连接失败，请检查网络后重试'})
  }
})
server.once('close',()=>sync?.close())
if(require.main===module){
  server.on('error',err=>{
    if(err.code==='EADDRINUSE'&&!publicMode) server.listen(0,'127.0.0.1')
    else throw err
  })
  server.on('listening',()=>{
    const url='http://127.0.0.1:'+server.address().port
    console.log('WatchDesk v'+pkgVersion+'  '+url+'   Ctrl+C to stop')
    if(process.argv.includes('--open')) execFile('explorer.exe',[url])
  })
  server.listen(Number(process.env.PORT||process.env.WATCHDESK_PORT||8765),publicMode?'0.0.0.0':'127.0.0.1')
}
module.exports={checkUS,mergeRecent,statements,normalize,history,server}
