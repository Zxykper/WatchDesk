(() => {
function freshAlertQuote(t,now=Date.now()){
 return !!t&&!t.noTrades&&Number.isFinite(t.price)&&t.price>0&&Number.isFinite(t.time)&&t.time<=now&&now-t.time<=90000
}
async function importReview(names,exists,add,progress,stop=()=>false){
 const unique=[...new Set(names)],queue=unique.slice()
 let done=0
 async function worker(){
   while(queue.length&&!stop()){
     const name=queue.shift()
     if(!exists(name)){
       try{await add(name)}catch{}
     }
     progress(name,exists(name),++done)
   }
 }
 await Promise.all([worker(),worker(),worker()])
 return unique.filter(name=>!exists(name))
}
// Missing, truncated or duplicated pools cannot supply a reliable denominator.
// Only a timestamped post-match, pre-continuous snapshot can supply auction volume.
function auctionSample(day,tick,now){
 if(!tick||!Number.isFinite(tick.time)||tick.time>now+5000||now-tick.time>120000||tick.noTrades)return null
 const start=Date.parse(day+'T09:25:00+08:00')
 if(!Number.isFinite(start)||tick.time<start||tick.time>=start+300000||now<start||now>=start+300000)return null
 if(![tick.prev,tick.open,tick.price,tick.shares,tick.amountWan].every(n=>Number.isFinite(n)&&n>0)||
    tick.open!==tick.price||!Number.isSafeInteger(tick.shares))return null
 const amount=tick.amountWan*10000
 if(Math.abs(tick.open*tick.shares-amount)>Math.max(10000,amount*.02))return null
 return {time:tick.time,open:tick.open,prev:tick.prev,shares:tick.shares,amount,source:tick.provider||'腾讯'}
}
function auctionRank(pool,samples,weights){
 const sectors=new Map(),cap=n=>Math.min(100,Math.max(0,n))
 const valid=weights.length===7&&weights.every(w=>Number.isFinite(w)&&w>=0&&w<=100)
 const sum=valid?weights.reduce((a,b)=>a+b,0):0
 for(const r of pool){
   if(!r.industry||r.industry==='-')continue
   const group=sectors.get(r.industry)||{size:0,top:0}
   group.size++;group.top=Math.max(group.top,r.streak)
   sectors.set(r.industry,group)
 }
 return pool.map(r=>{
   const group=sectors.get(r.industry),bid=samples[r.name]
   const gap=bid?.prev>0&&bid.open>0?(bid.open/bid.prev-1)*100:null
   const turn=bid?.amount>0&&r.floatValue>0?100*bid.amount/r.floatValue:null
   const factors=[
     gap==null?null:cap(50+gap*5),
     turn==null?null:cap(turn*100),
     group?cap(group.size*20):null,
     Number.isInteger(r.breaks)&&r.breaks>=0?cap(100-20*r.breaks):null,
     group?cap(100*r.streak/group.top):null,
     r.dayAmount>0&&Number.isFinite(r.fund)&&r.fund>=0?cap(100*r.fund/r.dayAmount):null,
     r.floatValue>0?cap(100-25*Math.log10(r.floatValue/1e9)):null
   ]
   const score=sum&&bid&&factors.every(Number.isFinite)?Math.round(factors.reduce((a,b,i)=>a+b*weights[i],0)/sum):null
   return {...r,bid,group,gap,turn,factors,score}
 }).sort((a,b)=>(b.score??-1)-(a.score??-1)||b.streak-a.streak||a.name.localeCompare(b.name))
}
function quantRank(day,weights,limit,minimum,omit,lockedOrder){
 const rows=auctionRank(day.pool,day.samples,weights).filter(r=>r.score!=null&&r.score>=minimum&&(!omit||!/(?:^|\*)ST/i.test(r.title)))
 const byName=new Map(rows.map(r=>[r.name,r]))
 const selected=lockedOrder?lockedOrder.map(name=>byName.get(name)):rows
 return {core:selected.slice(0,limit).filter(Boolean),rest:selected.slice(limit).filter(Boolean)}

}
function quantTick(entry,tick,now){
 if(!freshAlertQuote(tick,now)||tick.name!==entry.name||tick.time<entry.added-90000||tick.time<=(entry.time||0))return false
 const stamp=new Date(tick.time+28800000).toISOString()
 if(stamp.slice(0,10)!==entry.date||stamp.slice(11,16)<'09:25'||stamp.slice(11,16)>'15:00')return false
 if(!entry.first){entry.first=tick.price;entry.start=tick.time}
 entry.time=tick.time;entry.last=tick.price
 entry.peak=Math.max(entry.peak||0,tick.price)
 entry.draw=Math.min(entry.draw||0,100*(tick.price/entry.peak-1))
 return true
}
function quantStats(rows,start,end,min){
 const minutes=new Map(),levels=new Map()
 let buy=0,sell=0,neutral=0,count=0,run=0,side=0,longest=0
 for(const r of rows){
   const t=r.time.slice(0,5)
   if(t<start||t>end)continue
   const amount=r.lots*r.price*100
   if(!Number.isFinite(amount)||amount<=0||amount<min*10000){run=0;continue}
   count++
   if(r.side===1)buy+=amount
   else if(r.side===-1)sell+=amount
   else neutral+=amount
   run=r.side?r.side===side?run+1:1:0;side=r.side;longest=Math.max(run,longest)
   const bucket=minutes.get(t)||{time:t,buy:0,sell:0}
   if(side===1)bucket.buy+=amount
   if(side===-1)bucket.sell+=amount
   minutes.set(t,bucket)
   levels.set(r.price,(levels.get(r.price)||0)+amount)
 }
 return {buy,sell,neutral,count,net:buy-sell,longest,minutes:[...minutes.values()],levels:[...levels].sort((a,b)=>b[1]-a[1]).slice(0,5)}
}
function quantThemes(rows,limitUps){
 const valid=limitUps&&limitUps.total===limitUps.rows?.length&&new Set(limitUps.rows.map(r=>r.name)).size===limitUps.total
 const seals=new Map(valid?limitUps.rows.map(r=>[r.name,r]):[])
 const groups=new Map()
 for(const r of rows)for(const item of r.members){
   const old=groups.get(item.name)||{...item,topics:[],seal:seals.get(item.name)}
   if(!old.topics.includes(r.title))old.topics.push(r.title)
   groups.set(item.name,old)
 }
 return [...groups.values()].sort((a,b)=>b.topics.length-a.topics.length||(b.seal?.streak||0)-(a.seal?.streak||0)||b.change-a.change)
}
function validThemeLog(log){
 return Array.isArray(log)&&log.length<=10&&log.every(s=>Number.isFinite(s?.time)&&Array.isArray(s.top)&&s.top.length<=10&&
   s.top.every(v=>typeof v?.title==='string'&&v.title.length<=60&&Number.isFinite(v.change)))
}
function validAuctionArchive(days){
 return Array.isArray(days)&&days.length<=10&&days.every(d=>
   /^20\d\d-\d\d-\d\d$/.test(d?.date)&&/^20\d\d-\d\d-\d\d$/.test(d.base)&&
   Array.isArray(d.pool)&&d.pool.length<=500&&d.pool.every(r=>/^\d{6}\.(SH|SZ|BJ)$/.test(r?.name)&&typeof r.title==='string'&&Number.isInteger(r.streak))&&
   d.samples&&typeof d.samples==='object'&&Object.values(d.samples).every(b=>b&&auctionSample(d.date,{...b,price:b.open,amountWan:b.amount/10000},b.time)))
}
function quantValid(a){
 return Array.isArray(a)&&a.length<=10&&new Set(a.map(v=>v?.date)).size===a.length&&a.every(d=>
   /^20\d\d-\d\d-\d\d$/.test(d?.date)&&typeof d.locked==='boolean'&&typeof d.omit==='boolean'&&
   (!d.locked||Array.isArray(d.order)&&d.order.length<=500&&new Set(d.order).size===d.order.length&&d.order.every(n=>/^\d{6}\.(SH|SZ|BJ)$/.test(n)))&&
   Number.isInteger(d.limit)&&d.limit>=1&&d.limit<=30&&Number.isInteger(d.minimum)&&d.minimum>=0&&d.minimum<=100&&
   Array.isArray(d.weights)&&d.weights.length===7&&d.weights.every(n=>Number.isInteger(n)&&n>=0&&n<=100)&&d.weights.some(Boolean)&&
   Array.isArray(d.entries)&&d.entries.length<=500&&new Set(d.entries.map(r=>r?.name)).size===d.entries.length&&d.entries.every(r=>
     r?.date===d.date&&/^\d{6}\.(SH|SZ|BJ)$/.test(r.name)&&Number.isFinite(r.added)&&Number.isFinite(r.score)&&
     [r.first,r.start,r.time,r.last,r.peak,r.draw].every(n=>n==null||Number.isFinite(n))))
}
function nextObservationDay(date){
 const d=new Date(date)
 if(!Number.isFinite(+d))return null
 for(let i=0;i<20;i++){
   d.setUTCDate(d.getUTCDate()+1)
   const next=d.toISOString().slice(0,10),session=globalThis.market.tradingDay(next,true)
   if(!session.known)return null
   if(session.open)return next
 }
 return null
}
function validObservationPlans(list){
 const num=n=>n===null||Number.isFinite(n)
 return Array.isArray(list)&&list.length<=20&&new Set(list.map(p=>p?.date)).size===list.length&&list.every(p=>
   /^20\d\d-\d\d-\d\d$/.test(p?.date)&&p.next===nextObservationDay(p.date)&&p.next&&Number.isFinite(p.saved)&&
   typeof p.partial==='boolean'&&typeof p.stale==='boolean'&&[p.score,p.promotion,p.failure,p.total,p.height].every(num)&&
   Array.isArray(p.items)&&p.items.length>0&&p.items.length<=10&&new Set(p.items.map(r=>r?.name)).size===p.items.length&&
   p.items.every(r=>/^\d{6}\.(SH|SZ|BJ)$/.test(r?.name)&&typeof r.title==='string'&&r.title.length<=80&&
     typeof r.note==='string'&&r.note.length<=240&&typeof r.done==='boolean'&&(r.closing===undefined||typeof r.closing==='boolean')&&typeof r.stale==='boolean'&&
     [r.net,r.gap,r.rating,r.streak,r.breaks].every(num)&&Array.isArray(r.themes)&&r.themes.length<=3&&
     r.themes.every(t=>typeof t==='string'&&t.length<=60)))
}
function planFlow(date,daily,minutes,partial){
 if(!partial&&daily?.rows?.some(r=>r.date===date&&Number.isFinite(r.net)))return daily
 const last=minutes?.rows?.at(-1)
 if(minutes?.day!==date||!Number.isFinite(last?.net)||!partial&&(last.time!=='15:00'||last.x!==240))return null
 return {rows:[{date,net:last.net}],stale:!!minutes.stale,closing:!partial}
}
function observationFacts(date,r,flow,theme,auction){
 const daily=flow?.rows?.find(v=>v.date===date)
 const net=Number.isFinite(daily?.net)?daily.net:null
 const bid=auction?.name===r.name&&auction.bid?auction:null
 return {name:r.name,title:(r.title||r.name).slice(0,80),streak:r.streak??null,breaks:r.breaks??null,
   gap:bid?.gap??null,rating:bid?.score??null,net,closing:!!flow?.closing,stale:!!(flow?.stale||theme?.stale),
   themes:[...new Set((theme?.rows||[]).map(v=>v.title).filter(t=>typeof t==='string'&&t.length<=60))].slice(0,3)}
}
function observationBrief(plan){
 const {date,next,score,promotion,failure,total,height,partial,stale}=plan
 return {date,next,score,promotion,failure,total,height,partial,stale,
   items:plan.items.map(({name,title,streak,breaks,gap,rating,net,themes,closing,stale})=>
     ({name,title,streak,breaks,gap,rating,net,themes,closing,stale}))}
}
function moodPoint(date,previous,current,broken){
 function complete(pool){
   return pool&&pool.rows.length===pool.total&&new Set(pool.rows.map(r=>r.name)).size===pool.total
 }
 const valid=complete(current)&&current.total>0
 const today=new Map((valid?current.rows:[]).map(r=>[r.name,r]))
 const base=complete(previous)&&previous.total>0&&valid?previous.rows:null
 const advanced=base?.filter(r=>today.get(r.name)?.streak===r.streak+1).map(r=>today.get(r.name))??null
 const failed=valid&&complete(broken)&&!broken.rows.some(r=>today.has(r.name))?broken.rows:null
 const reason=!valid?'本期涨停池缺失、截断或重复':!base?'前期涨停池缺失、截断或重复':!failed?'炸板池缺失、重复或与涨停池冲突':''
 const promotion=base?100*advanced.length/base.length:null
 const failure=failed?100*failed.length/(today.size+failed.length):null
 return {date,advanced,failed,reason,base:base?.length,total:valid?today.size:null,
   seconds:valid?current.rows.filter(r=>r.streak===2).length:null,
   breadth:valid?new Set(current.rows.map(r=>r.industry).filter(x=>x&&x!=='-')).size:null,
   height:valid?Math.max(...current.rows.map(r=>r.streak)):null,
   promotion,failure,score:promotion===null||failure===null?null:(promotion+100-failure)/2,
   stale:!!(previous?.stale||current?.stale||broken?.stale)}
}
function comparePools(earlier,later){
 const prior=new Map(earlier.map(r=>[r.name,r])),current=new Map(later.map(r=>[r.name,r]))
 const groups={both:[],added:[],absent:[]}
 for(const name of new Set([...current.keys(),...prior.keys()])){
   const before=prior.get(name),after=current.get(name)
   const key=before&&after?'both':after?'added':'absent'
   groups[key].push({name,before,after})
 }
 for(const list of Object.values(groups))list.sort((a,b)=>(b.after||b.before).streak-(a.after||a.before).streak)
 return groups
}
function evaluateRule(rule,price,bars){
 if(rule.kind==='above'||rule.kind==='below'){
   if(!Number.isFinite(price))return false
   const before=rule.previous
   rule.previous=price
   return Number.isFinite(before)&&(rule.kind==='above'?before<rule.level&&price>=rule.level:before>rule.level&&price<=rule.level)
 }
 if(!bars?.length)return false
 const result=tdx(rule.source,bars,{analytical:true})
 if(result.length!==1||result[0].kind!=='line')throw Error('请只输出一条条件，例如 信号:C>100;')
 const value=result[0].values.at(-1)
 if(value==null)throw Error('当前条件无有效值，请检查周期')
 const before=rule.previous
 rule.previous=!!value
 return before===false&&!!value
}
// A-share alerts use their own snapshots, never the chart's selected period.
const cnPeriods=[15,30,60,'D','W','M']
const cnRuleMax=180,cnSymbolMax=30
function cnBatch(existing,targets,templates,ticks,now){
 const key=r=>JSON.stringify([r.name,r.period,r.kind,r.level,r.source,!!r.confirm,r.direction,r.config])
 const seen=new Set(existing.map(key)),added=[]
 let skipped=0
 for(const name of new Set(targets)){
   for(const template of templates){
     const next={...template,name}
     delete next.previous
     const id=key(next)
     if(seen.has(id)){skipped++;continue}
     seen.add(id)
     if(!next.period){
       const tick=ticks.get(name)
       if(freshAlertQuote(tick,now))next.previous=tick.price
     }
     added.push(next)
   }
 }
 const total=existing.length+added.length
 const symbols=new Set([...existing,...added].map(r=>r.name))
 if(symbols.size>cnSymbolMax||total>cnRuleMax)throw Error('本次未添加。含暂停规则最多保存 '+cnSymbolMax+' 个品种、'+cnRuleMax+' 条预警，请减少选择或删除旧规则。')
 return {added,skipped}
}
function reconcileAlerts(existing,links,groups,loaded,ticks,now){
 const targets=new Map()
 for(const link of links){
   const group=groups.find(g=>g.name===link.group)
   targets.set(link.id,new Set(group?.names||[]))
 }
 const kept=existing.filter(r=>!r.follow||targets.get(r.follow)?.has(r.name))
 const warnings=new Map()
 for(const link of links){
   const names=[...targets.get(link.id)].filter(n=>loaded.has(n))
   try{
     const {added}=cnBatch(kept,names,link.templates,ticks,now)
     kept.push(...added)
     const active=kept.filter(r=>r.follow===link.id&&loaded.has(r.name)).length
     if(active<targets.get(link.id).size*link.templates.length)warnings.set(link.id,'部分成员未加载或已有同条件预警')
   }catch(e){warnings.set(link.id,e.message)}
 }
 return {rules:kept,warnings}
}
function cnTasks(rules,names){
 const groups=new Map()
 for(const r of rules){
   if(!r.active||!names.has(r.name)||!cnPeriods.includes(r.period))continue
   const scale=typeof r.period==='number'?r.period:0
   const key=r.name+'/'+scale
   if(!groups.has(key))groups.set(key,{key,name:r.name,scale,rules:[]})
   groups.get(key).rules.push(r)
 }
 return [...groups.values()]
}
function alertSnapshotData(tick,bars=[],now=Date.now()){
 const quote=freshAlertQuote(tick,now)?{
   time:tick.time,price:tick.price,prev:tick.prev,provider:tick.provider,volume:tick.volume,
   high:tick.high,low:tick.low,open:tick.open
 }:null
 return {quote,bars:bars.filter(x=>x.bar).map(({period,bar,provider})=>{
   const {date,o,h,l,c,v}=bar
   return {period,date,o,h,l,c,v,provider}
 })}
}
function recordMonitorDay(book,day,event){
 const d=book[day]??={total:0,symbols:{},kinds:{},events:[]}
 if(event){
   if(!d.total)d.first=event.entry?.slice(11,19)
   d.last=event.entry?.slice(11,19)
   d.total++
   for(const [map,k] of [[d.symbols,event.name],[d.kinds,event.kind]])map[k]=(Object.hasOwn(map,k)?map[k]:0)+1
   d.events.unshift(event)
   if(d.events.length>60)d.events.length=60
 }
 for(const old of Object.keys(book).sort().reverse().slice(30))delete book[old]
 return d
}
function finalizeReports(book,stamp,china,spot=false){
 const today=stamp.slice(0,10),time=stamp.slice(11,16)
 let changed=false
 for(const [day,d] of Object.entries(book)){
   if(d.closed||day>today||day===today&&(spot||time<(china?'15:00':d.close||'16:00')))continue
   d.closed=stamp
   changed=true
 }
 return changed
}
function syncLine(r,drawings){
 const c=r.smart
 if(!c?.link)return false
 const shape=drawings[c.link.key]?.find(x=>x.alertId===c.link.id)
 if(!shape){
   if(r.missing&&!r.active)return false
   r.missing=true;r.active=false
   return true
 }
 const next={tool:shape.tool,a:shape.a,b:shape.b}
 if(!r.missing&&JSON.stringify(next)===JSON.stringify(c.line))return false
 delete r.missing
 c.line=structuredClone(next)
 return true
}
function smartBar(data,c){
 const bars=c.confirm?data.slice(0,-1):data
 const windowSize=c.highWindow==='all'?bars.length-1:c.highWindow??20
 if(c.tests.includes('high')&&c.highWindow!=='all'&&![20,60,120,250].includes(windowSize))throw Error('请选择指标和周期')
 const n=Math.max(...c.tests.map(k=>({ma:20,macd:35,rsi:15,volume:6,high:Math.max(2,windowSize+1)})[k]))
 if(bars.length<n)throw Error('历史不足，等待更多 K 线')
 const last=bars.at(-1),close=bars.map(b=>b.c)
 if(!close.every(x=>Number.isFinite(x)&&x>0))throw Error('等待行情')
 const sign=c.down?-1:1
 let ratio,peak
 if(c.tests.includes('volume')){
   const volumes=bars.slice(-6).map(b=>b.v)
   const mean=volumes.slice(0,5).reduce((a,b)=>a+b,0)/5
   if(!volumes.every(v=>Number.isFinite(v)&&v>=0)||!mean)throw Error('等待成交量')
   ratio=last.v/mean
 }
 const hit=c.tests.every(k=>{
   if(k==='volume')return ratio>=c.factor
   if(k==='high'){
     const highs=bars.slice(-windowSize-1,-1).map(b=>b.h)
     if(!highs.every(x=>Number.isFinite(x)&&x>0))throw Error('等待行情')
     peak=highs.reduce((max,h)=>Math.max(max,h),0)
     return last.c>peak
   }
   if(k==='ma')return sign*(market.sma(close,5).at(-1)-market.sma(close,20).at(-1))>0
   if(k==='rsi')return sign*(market.rsi(close,14).at(-1)-50)>0
   if(k==='macd'){
     const slow=market.ema(close,26),dif=market.ema(close,12).map((v,i)=>v-slow[i])
     return sign*(dif.at(-1)-market.ema(dif,9).at(-1))>0
   }
 })
 return {hit,date:last.date,peak,text:last.date+' @ '+last.c+(peak!=null?' > '+peak:'')+(ratio!=null?' ×'+ratio.toFixed(2):'')}
}
function barKey({date,period}){
 const bucket=period==='W'?Math.floor((Date.parse(date.slice(0,10))/86400000+3)/7):period==='M'?date.slice(0,7):date
 return period+':'+bucket
}
function alertAllowed(rule,key,now){
 return rule.active!==false&&!(rule.cooldown&&now<rule.nextAlert)&&(!key||rule.lastTrigger!==key)
}
function smartTransition(state,results){
 const hit=results.length>0&&results.every(x=>x.hit)
 const stamp=results.map(barKey).join('/')
 const breakout=results.some(x=>x.peak!=null)&&state.stamp!=null&&state.stamp!==stamp
 const notify=(state.hit===false||breakout)&&hit&&state.last!==stamp
 state.stamp=stamp
 state.hit=hit
 if(notify)state.last=stamp
 return notify
}
function linePrice(line,data){
 const {a,b,tool}=line
 if(tool==='flat')return a.price
 const i=data.findIndex(x=>x.date===a.date),j=data.findIndex(x=>x.date===b.date)
 if(i<0||j<0||i===j)throw Error('画线锚点不可用')
 return a.price+(b.price-a.price)*(data.length-1-i)/(j-i)
}
function smartTick(c,s,t){
 if(!freshAlertQuote(t)||t.time<=s.time)return
 const gap=t.time-(s.time||0)
 s.time=t.time
 if(c.type==='rapid'){
   const samples=s.samples=(gap>20000?[]:s.samples||[]).filter(x=>t.time-x.time<=60000)
   samples.push({time:t.time,price:t.price})
   const change=(t.price/samples[0].price-1)*100
   const dir=Math.abs(change)+1e-9>=c.threshold?Math.sign(change):0
   const prev=s.dir
   s.dir=dir
   if(dir&&dir!==prev)return t.price+' · '+(dir>0?'+':'')+change.toFixed(2)+'%'
 }else{
   if(!(s.level>0)||s.invalid||s.trend&&Date.now()-s.checked>90000){delete s.distance;return}
   const d=(t.price-s.level)/s.level*100,prev=s.distance
   s.distance=d
   if(gap<=90000&&Math.abs(prev)>c.threshold&&(Math.abs(d)<=c.threshold||prev*d<0))
     return t.price+' ↔ '+s.level.toFixed(3)
 }
}
function alertBars(snapshot,period){
 if(snapshot.stale||snapshot.status?.includes('失败'))throw Error('行情未更新')
 if(typeof period==='number'){
   if(!snapshot.china||snapshot.scale!==period)throw Error('分钟周期不匹配')
   return market.intraday(snapshot,period,false)
 }
 return market.aggregate(snapshot.data,period)
}
function evaluateCN(r,data){
 if(!data.length)throw Error('等待行情')
 if(r.kind==='engine')return globalThis.signals.alertHit(r,data)
 const bars=r.confirm?data.slice(0,-1):data
 if(!bars.length)throw Error('等待收盘确认')
 if((r.kind==='gold'||r.kind==='death')&&bars.length<=r.slow)throw Error('历史不足，等待更多 K 线')
 const last=bars.at(-1)
 if(evaluateRule(r,last.c,bars))return last.date+' · '+last.c+(r.confirm?' · 已确认':' · 最新')
}
function snapshotFor(item,period){
 return globalThis.chinaMarket?item.cnBars?.[period]:item.minutes
}
function series(item,period,extended,adjust){
 if(typeof period==='number'){
   const snap=snapshotFor(item,period)
   return snap?market.intraday(snap,period,extended):[]
 }
 const values=!adjust||item.index?item.data:globalThis.chinaMarket?item.forward:market.adjust(item.data)
 return values?market.aggregate(values,period):[]
}
function locate(data,date){
 let a=0,b=data.length
 while(a<b){
   const mid=(a+b)>>1
   if(data[mid].date<date)a=mid+1
   else b=mid
 }
 return data[a]?.date===date?a:-1
}
function alternate(i,main,remote){
 return (remote?['W','M',5,'D',15]:['D','W','M']).filter(p=>p!==main)[i]||'W'
}
function alertReturns(bars,day){
 const index=bars.findIndex(b=>b.date===day)
 return [1,3,5,10].map(n=>index>=0&&bars[index].c>0&&bars[index+n]?.c>0?bars[index+n].c/bars[index].c-1:null)
}
function spanStats(data){
 let peak=0,drawdown=0,high=-Infinity,low=Infinity,amount=0,rise=0,fall=0
 for(const b of data){
   high=Math.max(high,b.h);low=Math.min(low,b.l);peak=Math.max(peak,b.c)
   drawdown=Math.max(drawdown,1-b.c/peak)
   amount+=Number.isFinite(b.amount)?b.amount:NaN
   if(b.c>b.o)rise++;else if(b.c<b.o)fall++
 }
 return {high,low,drawdown,amount,rise,fall,change:data.at(-1).c/data[0].c-1,range:(high-low)/data[0].c}
}
function centerRow(item,tick,now){
 const bars=item.data,last=bars.at(-1),prev=bars.at(-2)
 const fresh=Number.isFinite(tick?.price)&&tick.price>0&&tick.time<=now&&now-tick.time<=90000
 const price=fresh?tick.price:last.c,base=fresh?tick.prev:prev?.c
 const move=fresh&&item.spot?tick.change:base>0?(price/base-1)*100:null
 let total=0
 if(bars.length>=6)for(let i=bars.length-6;i<bars.length-1;i++)total+=bars[i].v
 const avg=total/5
 return {item,name:item.name,title:item.title||item.name,price,move,source:fresh?'快照':item.stale?'缓存':'日线',
   industry:item.industry||last.tdxReport?.industry||'未加载',amplitude:prev?.c>0?(last.h-last.l)*100/prev.c:null,cap:tick?.capYi,amount:last.amount,turn:last.turn,volume:last.v,ratio:avg>0&&Number.isFinite(last.v)?last.v/avg:null,
   five:bars.at(-6)?.c>0?(last.c/bars.at(-6).c-1)*100:null,date:last.date}
}
function centerCompare(a,b,sort){
 for(const [key,dir] of sort){
   const x=a[key],y=b[key]
   if(typeof x==='string'&&typeof y==='string'){
     const diff=x.localeCompare(y,'zh-CN')
     if(diff)return diff*dir
   }else if(Number.isFinite(x)&&Number.isFinite(y)){
     if(x!==y)return (x-y)*dir
   }else if(Number.isFinite(x)!==Number.isFinite(y))return Number.isFinite(x)?-1:1
 }
 return 0
}
function orderedStocks(stocks,order,filter){
 const rank=new Map(order.map((n,i)=>[n,i]))
 const weight=s=>s.remote?(rank.get(s.name)??Infinity):-1
 return stocks.filter(s=>!filter||(s.remote&&rank.has(s.name))).sort((a,b)=>weight(a)-weight(b))
}
function reorder(items,from,to){
 const copy=items.slice(),a=copy.indexOf(from),b=copy.indexOf(to)
 if(a>=0&&b>=0){copy.splice(a,1);copy.splice(b,0,from)}
 return copy
}
function anchoredBars(bars,count,date){
 if(!date)return []
 const cutoff=date.length===10?date+' 23:59:59':date
 let lo=0,hi=bars.length
 while(lo<hi){
   const mid=(hi+lo)>>>1,stamp=bars[mid].date
   if((stamp.length===10?stamp+' 23:59:59':stamp)<=cutoff)lo=mid+1
   else hi=mid
 }
 return bars.slice(Math.max(0,lo-count),lo)
}
function tileRange(bars,count,offset){
 const size=Math.min(count,bars.length)
 const end=Math.max(size,bars.length-offset)
 return bars.slice(end-size,end)
}

function segmentDistance(x,y,x1,y1,x2,y2){
 const dx=x2-x1,dy=y2-y1
 const t=Math.max(0,Math.min(1,((x-x1)*dx+(y-y1)*dy)/(dx*dx+dy*dy||1)))
 return Math.hypot(x-x1-t*dx,y-y1-t*dy)
}
function difference(a,b){
 const diff=b-a
 return {diff,pct:a===0?null:diff/a*100}
}

// Only a user's explicit toggle can ask the browser for permission.
function patterns(data){
 const hits=[]
 for(let i=Math.max(1,data.length-60);i<data.length;i++){
   const a=data[i-1],b=data[i],span=b.h-b.l,body=Math.abs(b.c-b.o)
   if(a.placeholder||b.placeholder||!span||!b.v)continue
   const names=[]
   if(body<=span*.1)names.push('十字星')
   if(body>span*.1&&Math.min(b.c,b.o)-b.l>=2*body&&b.h-Math.max(b.c,b.o)<=body*.5)names.push('长下影锤形')
   if(b.c>b.o&&a.c<a.o&&b.o<=a.c&&b.c>=a.o)names.push('看涨吞没')
   if(b.c<b.o&&a.c>a.o&&b.o>=a.c&&b.c<=a.o)names.push('看跌吞没')
   if(i>=20){
     const prev=data.slice(i-20,i)
     if(!prev.some(x=>x.placeholder)){
       if(b.c>Math.max(...prev.map(x=>x.h)))names.push('突破20根高点')
       if(b.c<Math.min(...prev.map(x=>x.l)))names.push('跌破20根低点')
     }
   }
   if(names.length)hits.unshift({date:b.date,price:b.h,text:names.join(' / ')})
 }
 return hits
}
function matrixSignals(bars,period,configs,windowSize,confirmed,evaluate){
 const hits=[],latest=[],short=[]
 const cutoff=bars.length-1-Number(confirmed)
 if(cutoff<0)throw Error('样本不足')
 for(const {name,config} of configs){
   const last=bars.length-1-Number(!!(confirmed||config.confirm))
   const min=({MACD:config.long+config.smooth,KDJ:config.n+1,MA:config.slow+1,EMA:config.slow+1})[config.type]||2
   if(last+1<min){short.push(name);continue}
   const values=evaluate(config,bars,period)
   for(let i=last;i>=0&&i>last-windowSize;i--){
     if(!values[i])continue
     const hit={name,signal:values[i],date:bars[i].date}
     hits.push(hit)
     if(i===last)latest.push(hit)
     break
   }
 }
 return {hits,latest,short:short.join('、'),stamp:bars[cutoff].date}
}
function resonance(periods,min,direction=''){
 const groups=new Map()
 for(const [period,hits] of periods){
   for(const h of hits){
     const side=h.signal.slice(-2)
     if(!['金叉','死叉'].includes(side)||direction&&direction!==side)continue
     const key=h.name+' '+side
     if(!groups.has(key))groups.set(key,{name:h.name,side,periods:new Set()})
     groups.get(key).periods.add(period)
   }
 }
 return [...groups.values()].filter(g=>g.periods.size>=min).sort((a,b)=>b.periods.size-a.periods.size)
}
function matrixChanges(seen,key,latest){
 const previous=seen.get(key)
 const ids=previous||new Set()
 const added=[]
 for(const hit of latest){
   const id=JSON.stringify(hit)
   if(previous&&!ids.has(id))added.push(hit)
   ids.add(id)
 }
 seen.set(key,new Set([...ids].slice(-64)))
 return added
}
function desktopAlerts(host,settings,save,render){
 let busy=false,failed=false,dismissed=false
 const native=host.watchDeskNativeNotifications&&host.chrome?.webview
 if(native)native.addEventListener('message',e=>{if(e.data==='watchdesk-alert-failed'){failed=true;sync()}})
 function permission(){
   try{
     if(native)return 'granted'
     if(!host.isSecureContext||typeof host.Notification!=='function'||typeof host.Notification.requestPermission!=='function')return 'unsupported'
     return host.Notification.permission
   }catch{return 'unsupported'}
 }
 function sync(){
   const p=permission()
   const active=settings.enabled&&p==='granted'
   const hint=busy?'等待浏览器授权…':p==='unsupported'?'当前浏览器不支持桌面通知，请使用本机浏览器打开。':
     p==='denied'?'通知被阻止。可在浏览器的网站权限中允许通知。':
     failed?'系统通知不可用，已保留页面提醒。':dismissed?'未获得通知权限，仍使用页面提醒。':
     active?(native?'已启用 Windows 托盘通知，点击通知返回观澜。':'页面运行时同步发送系统通知。'):'仅在页面内提醒。开启后可使用「测试提醒」验证。'
   render({active,busy,disabled:busy||(!settings.enabled&&['unsupported','denied'].includes(p)),hint,...settings})
 }
 async function toggle(){
   if(busy)return
   failed=false
   dismissed=false
   if(settings.enabled){settings.enabled=false;save(settings);sync();return}
   if(permission()==='default'){
     busy=true;sync()
     try{await host.Notification.requestPermission()}catch{failed=true}
     finally{busy=false;dismissed=permission()==='default'}
   }
   if(permission()==='granted'){settings.enabled=true;save(settings)}
   sync()
 }
 function notify(title,body){
   const t=host.i18n?.t||(text=>text)
   title=t(title);body=t(body)
   if(!settings.enabled||permission()!=='granted'){sync();return}
   try{
     if(native){
       const caption=settings.details?title.replace(/[\r\n]/g,' ').slice(0,60):t('观澜 · WatchDesk')
       const message=settings.details?body.slice(0,220):t('收到一条提醒，点击返回看盘页查看。')
       native.postMessage('watchdesk-alert:'+caption+'\n'+message)
       failed=false;sync();return
     }
     const note=new host.Notification(settings.details?title:t('观澜 · WatchDesk'),{
       body:settings.details?body:t('收到一条提醒，点击返回看盘页查看。')
     })
     failed=false
     note.onclick=()=>{host.focus();note.close();host.deskTools?.openInbox?.()}
     note.onerror=()=>{failed=true;sync()}
   }catch{failed=true}
   sync()
 }
 function details(value){settings.details=value;save(settings);sync()}
 return {sync,toggle,notify,details}
}

function rayEnd(a,b,w,h){
 const dx=b.x-a.x,dy=b.y-a.y
 if(!dx&&!dy)return b
 const t=Math.max(1,Math.min(dx?(dx>0?w-a.x:-a.x)/dx:Infinity,dy?(dy>0?h-a.y:-a.y)/dy:Infinity))
 return {x:a.x+t*dx,y:a.y+t*dy}
}
function channelGap(a,b,p){
 return a.index===b.index?0:p.price-a.price-(b.price-a.price)*(p.index-a.index)/(b.index-a.index)
}
function snapPrice(price,bar,project){
 const near=Math.abs(bar.h-price)<=Math.abs(bar.l-price)?bar.h:bar.l
 return Math.abs(project(near)-project(price))<=10?near:price
}
function drawingHistory(){
 const past=[],future=[]
 function push(stack,list){stack.push(structuredClone(list));if(stack.length>50)stack.shift()}
 return {
   record(list){push(past,list);future.length=0},
   can(redo){return !!(redo?future:past).length},
   step(list,redo){
     const src=redo?future:past
     if(!src.length)return list
     push(redo?past:future,list)
     return src.pop()
   }
 }
}
if(typeof document==='undefined'){
 module.exports={quantRank,quantTick,quantStats,quantThemes,quantValid,planFlow,nextObservationDay,validObservationPlans,observationFacts,observationBrief,alertAllowed,barKey,alertSnapshotData,recordMonitorDay,finalizeReports,syncLine,smartTransition,smartBar,smartTick,linePrice,freshAlertQuote,anchoredBars,reconcileAlerts,alertReturns,spanStats,centerRow,centerCompare,patterns,resonance,matrixSignals,matrixChanges,importReview,auctionRank,auctionSample,moodPoint,comparePools,cnBatch,cnTasks,alertBars,evaluateCN,rayEnd,channelGap,snapPrice,drawingHistory,desktopAlerts,segmentDistance,difference,evaluateRule,series,locate,orderedStocks,reorder,tileRange,alternate}
 return
}
const read=(key,fallback)=>{
 try{return JSON.parse(localStorage.getItem('wd5.'+key))??fallback}catch{return fallback}
}
function store(name,value){
 try{localStorage.setItem('wd5.'+name,JSON.stringify(value))}
 catch{$('#drawHelp').textContent='无法保存到浏览器，本次修改仅在当前页面有效'}
}
const prefs=read('layout',{}), sketches=read('drawings',{})
const layout=$('#layout'),boards=$('#boards'),ink=$('#ink')
let ready=false,frame,tool='',first,scope='',tiles=[],companions=prefs.companions||[]
layout.value=[1,2,3,4].includes(prefs.size)?prefs.size:1
if(prefs.ink)ink.value=prefs.ink
if(prefs.count>=15&&prefs.count<=400)count=prefs.count
if(Array.isArray(prefs.indicators))defs.forEach((d,i)=>{
 const opt=prefs.indicators[i]
 if(opt&&opt[0]>=2&&opt[0]<=250){d[1]=opt[0];d[2]=!!opt[1]}
})
const tag=p=>({spotLine:'分时',D:'日线',W:'周线',M:'月线'})[p]||p+' 分钟'
function currentLayout(){
 return {size:+layout.value,periods:independent,companions,ink:ink.value,count,indicators:defs.map(d=>d.slice(1,3)),
   anchor:stock.remote&&!wanted&&end<rows.length?rows[end-1]?.date:null,name:stock.remote?stock.name:null,mode:wanted||mode,extended:withExtended,basis:basis.value}
}
function saveLayout(){
 if(!ready||replay)return
 const data=currentLayout(),raw=JSON.stringify(data)
 if(lastLayout!==raw){store('layout',data);lastLayout=raw}
}
let lastPrimary
let lastLayout=''
function key(){
 return (replay?'replay/':'')+[stock.remote?(globalThis.cryptoMarket?'crypto':globalThis.chinaMarket?'cn':'us'):stock.local?'csv':'demo',stock.name,mode,minuteMode()?withExtended:basis.value].join('/')
}
let chosen=null,moving=null
let second=null,magnetic=read('magnet',false),pendingText=null
const histories=new Map()
function historyFor(){
 if(!histories.has(key())){
   if(histories.size>=24)histories.delete(histories.keys().next().value)
   histories.set(key(),drawingHistory())
 }
 return histories.get(key())
}
function assignLineIds(){
 for(const s of sketches[key()]||[]){
   if(['flat','trend','ray'].includes(s.tool)&&!s.alertId)
     s.alertId=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
 }
}
function refreshLinks(){
 let changed=false
 for(const r of rules){
   if(!syncLine(r,sketches))continue
   if(!r.missing)r.title=lineTitle(r.smart)
   resetCN(r);changed=true
 }
 if(changed){saveRules();syncMonitoring();if(panel.open)renderAlarms()}
}
function saveDrawings(){
 sharedView=null
 assignLineIds()
 store('drawings',sketches)
 refreshLinks()
}
function remember(){assignLineIds();historyFor().record(sketches[key()]||[])}
function commitDrawing(){saveDrawings();draw()}
function gap(a,b,p){
 const at=q=>({...q,index:locate(rows,q.date)})
 return channelGap(at(a),at(b),at(p))
}
function shifted(s){return frame.y(s.a.price+s.offset)-frame.y(s.a.price)}
function textRect(a,text){
 ctx.save();ctx.font='600 14px "Microsoft YaHei",sans-serif'
 const w=Math.min(width,ctx.measureText(text).width+14);ctx.restore()
 return {x:bound(a.x+5,0,width-w),y:bound(a.y-25,0,Math.max(0,frame.A-24)),w}
}
const fibLevels=t=>t==='extension'?[0,1,1.272,1.618,2,2.618]:[0,.236,.382,.5,.618,.786,1]
const shapeTitles={extension:'斐波那契扩展',ray:'射线',channel:'平行通道',text:'文字标注',trend:'趋势线',flat:'水平线',box:'矩形',fib:'斐波那契',measure:'测量'}
function selectShape(shape){
 chosen=shape
 $('#selectionBar').hidden=!shape
 if(shape){
   $('#shapeName').translate=!shape.text
   $('#shapeName').textContent=shape.text||shape.role||shapeTitles[shape.tool]
   $('#pinShape').textContent=shape.locked?'解锁':'锁定'
   $('#eraseShape').disabled=$('#editShape').disabled=!!shape.locked
 }
}
function coordinates(p){
 const index=locate(rows,p.date)
 return {x:frame.x(index-frame.start),y:frame.y(p.price),index}
}
function pickShape(x,y){
 for(const item of [...(sketches[key()]||[])].reverse()){
   if(item.hidden)continue
   const a=coordinates(item.a),b=coordinates(item.b)
   if(replay&&(a.index<0||b.index<0))continue
   if(item.tool==='flat'){
     if(Math.abs(y-a.y)<7)return {item,part:'whole'}
     continue
   }
   if(a.index<0||b.index<0)continue
   if(item.tool==='text'){
     if(a.x<0||a.x>width||a.y<0||a.y>frame.A)continue
     const r=textRect(a,item.text)
     if(x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+24)return {item,part:'whole'}
     continue
   }
   if(item.tool==='channel'){
     const off=shifted(item)
     if(Math.hypot(x-b.x,y-b.y-off)<8)return {item,part:'offset'}
     if(segmentDistance(x,y,a.x,a.y+off,b.x,b.y+off)<6)return {item,part:'whole'}
   }
   if(Math.hypot(x-a.x,y-a.y)<8)return {item,part:'a'}
   if(Math.hypot(x-b.x,y-b.y)<8)return {item,part:'b'}
   const dist=(ax,ay,bx,by)=>segmentDistance(x,y,ax,ay,bx,by)
   if(item.tool==='ray'){
     const end=rayEnd(a,b,width,frame.A)
     if(dist(a.x,a.y,end.x,end.y)<6)return {item,part:'whole'}
     continue
   }
   const hit=item.tool==='box'?
     Math.min(dist(a.x,a.y,b.x,a.y),dist(b.x,a.y,b.x,b.y),dist(a.x,b.y,b.x,b.y),dist(a.x,a.y,a.x,b.y))<6:
     ['fib','extension'].includes(item.tool)?fibLevels(item.tool).some(r=>Math.abs(y-b.y-(a.y-b.y)*(item.tool==='extension'?1-r:r))<6&&x>=Math.min(a.x,b.x)&&x<=Math.max(a.x,b.x)):
     dist(a.x,a.y,b.x,b.y)<6
   if(hit)return {item,part:'whole'}
 }
}
function startMove(e){
 const hit=e.offsetY<=frame.A&&e.offsetX<=width&&pickShape(e.offsetX,e.offsetY)
 selectShape(hit?.item||null)
 if(!hit){draw();return false}
 if(hit.item.locked){draw();return true}
 moving={before:structuredClone(sketches[key()]),...hit,startX:e.offsetX,startY:e.offsetY,initial:structuredClone(hit.item)}
 cv.setPointerCapture(e.pointerId)
 draw();return true
}
function moveShape(e){
 if(!moving)return false
 const {item,part,initial,startX,startY}=moving
 const dx=frame.rawAt(e.offsetX)-frame.rawAt(startX),dy=frame.inverse(e.offsetY)-frame.inverse(startY)
 if(part==='offset'){
   const price=initial.b.price+initial.offset+dy
   const bar=rows[locate(rows,item.b.date)]
   const edge=magnetic&&bar?snapPrice(price,bar,frame.y):price
   if(Math.abs(frame.y(edge)-frame.y(item.b.price))>=2)item.offset=edge-item.b.price
   draw();return true
 }
 const ai=locate(rows,initial.a.date),bi=locate(rows,initial.b.date)
 const offset=part==='whole'?bound(dx,-Math.min(ai,bi),rows.length-1-Math.max(ai,bi)):dx
 for(const side of ['a','b']){
   if(part!=='whole'&&part!==side)continue
   const i=side==='a'?ai:bi
   const date=item.tool==='flat'?initial[side].date:rows[bound(i+offset,0,rows.length-1)].date
   if(item.tool==='channel'&&part!=='whole'&&date===initial[side==='a'?'b':'a'].date)continue
   const price=initial[side].price+dy
   const target=item.tool==='flat'?anchor({x:e.offsetX,y:e.offsetY}):null
   const bar=rows[target?locate(rows,target.date):bound(i+offset,0,rows.length-1)]
   const snap=magnetic&&bar&&(part!=='whole'||item.tool==='flat'||item.tool==='text')
   item[side]={date,price:snap?snapPrice(price,bar,frame.y):price}
 }
 hover=e.pointerType==='touch'&&phoneChart.matches?{x:e.offsetX,y:e.offsetY}:null
 draw();return true
}
function cancelMove(){
 if(!moving)return
 Object.assign(moving.item,moving.initial)
 moving=null;hover=null;scheduleDraw()
}
function finishShape(){
 if(!moving)return
 if(JSON.stringify(moving.initial)!==JSON.stringify(moving.item))historyFor().record(moving.before)
 moving=null;commitDrawing()
}
$('#pinShape').onclick=()=>{
 if(!chosen)return
 remember();chosen.locked=!chosen.locked;selectShape(chosen);commitDrawing()
}
$('#deselect').onclick=()=>{selectShape(null);draw()}
$('#eraseShape').onclick=()=>{
 if(!chosen)return
 const list=sketches[key()]||[],idx=list.indexOf(chosen)
 if(chosen.locked)return
 if(idx>=0){remember();list.splice(idx,1)}
 selectShape(null);saveDrawings();draw()
}
document.addEventListener('keydown',e=>{
 if(!chosen||document.querySelector('dialog[open]')||e.target.matches('input,textarea,select'))return
 if(e.key==='Delete')$('#eraseShape').click()
 if(e.key==='Escape'){
   if(moving){Object.assign(moving.item,moving.initial);moving=null}
   selectShape(null);draw()
 }
})
$('#editShape').onclick=()=>{
 if(!chosen)return
 pauseReplay()
 const flat=chosen.tool==='flat'||chosen.tool==='text'
 $('#textField').hidden=chosen.tool!=='text'
 $('#annotation').value=chosen.text||''
 $('#offsetField').hidden=chosen.tool!=='channel'
 $('#channelOffset').value=chosen.offset??''
 $('#levelType').hidden=chosen.tool!=='flat'
 $('#endPrice').hidden=flat
 $('#shapeRole').value=chosen.role||''
 $('#shapeWeight').value=chosen.weight||1.6
 $('#shapeColor').value=chosen.color
 $('#priceA').value=Number(chosen.a.price.toFixed(6))
 $('#priceB').value=Number(chosen.b.price.toFixed(6))
 $('#shapeError').textContent=''
 $('#shapeEditor').showModal()
 if(chosen.tool==='text')$('#annotation').focus()
}
cv.addEventListener('dblclick',e=>{
 if(chosen){e.stopImmediatePropagation();$('#editShape').click()}
})
$('#cancelShape').onclick=()=>$('#shapeEditor').close()
$('#applyShape').onclick=()=>{
 const a=$('#priceA').valueAsNumber,b=$('#priceB').valueAsNumber
 if(!chosen||!Number.isFinite(a)||!Number.isFinite(b)){$('#shapeError').textContent='请输入有效价格';return}
 if(chosen.locked)return
 const text=$('#annotation').value.trim(),offset=$('#channelOffset').valueAsNumber
 if(chosen.tool==='text'&&!text){$('#shapeError').textContent='请输入标注文字';return}
 if(chosen.tool==='channel'&&(!Number.isFinite(offset)||!offset)){$('#shapeError').textContent='请输入非零价差';return}
 remember()
 if(pendingText){(sketches[key()]??=[]).push(chosen);pendingText=null}
 if(chosen.tool==='text')chosen.text=text
 if(chosen.tool==='channel')chosen.offset=offset
 chosen.a.price=a;chosen.b.price=['flat','text'].includes(chosen.tool)?a:b
 chosen.color=$('#shapeColor').value;chosen.weight=Number($('#shapeWeight').value)
 chosen.role=chosen.tool==='flat'?$('#shapeRole').value:''
 saveDrawings();$('#shapeEditor').close();selectShape(chosen);draw()
}
$('#shapeEditor').onclose=()=>{if(pendingText){pendingText=null;selectShape(null);draw()}}
function highlight(){
 if(!chosen)return
 ctx.save()
 const a=coordinates(chosen.a),b=coordinates(chosen.b)
 if(chosen.tool==='flat')a.x=12
 ctx.fillStyle='#122337';ctx.strokeStyle=chosen.color;ctx.lineWidth=2
 const handles=['flat','text'].includes(chosen.tool)?[a]:[a,b]
 if(chosen.tool==='channel')handles.push({x:b.x,y:b.y+shifted(chosen)})
 for(const p of handles){
   if(p.y<0||p.y>frame.A||p.x<0||p.x>width)continue
   ctx.beginPath();ctx.arc(p.x,p.y,5,0,Math.PI*2);ctx.fill();ctx.stroke()
 }
 ctx.restore()
}

function closePenMenus(){
 document.querySelectorAll('.penGroup.open').forEach(g=>{
   g.classList.remove('open')
   g.querySelector('.penTrigger')?.setAttribute('aria-expanded','false')
 })
}
function syncPenGroups(){
 document.querySelectorAll('.penGroup').forEach(g=>{
   const active=g.querySelector('[data-tool].on')
   const trigger=g.querySelector('.penTrigger')
   if(!trigger)return
   trigger.classList.toggle('on',!!active)
   if(active){
     const icon=active.querySelector('svg'),old=trigger.querySelector('svg')
     if(icon&&old)old.replaceWith(icon.cloneNode(true))
   }
 })
}
function selectTool(next){
 selectShape(null)
 closePenMenus()
 tool=next;first=null;second=null
 $('#cursorTool').classList.toggle('on',!next)
 document.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('on',b.dataset.tool===tool))
 syncPenGroups()
 $('#drawHelp').textContent=tool?(tool==='channel'?'依次点击起点、终点和通道边界':tool==='text'?'点击主图添加文字':tool==='flat'?'点击主图选择价格':'在主图依次点击起点和终点')+' · Esc 取消':''
}
document.querySelectorAll('.penTrigger').forEach(trigger=>trigger.onclick=e=>{
 e.stopPropagation()
 const group=trigger.closest('.penGroup')
 const willOpen=!group.classList.contains('open')
 closePenMenus()
 if(willOpen){group.classList.add('open');trigger.setAttribute('aria-expanded','true')}
})
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.penGroup'))closePenMenus()})
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{
 selectTool(tool===b.dataset.tool?'':b.dataset.tool);draw()
})
ink.onchange=saveLayout
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||document.querySelector('dialog[open]'))return
 if(document.querySelector('.penGroup.open')){closePenMenus();return}
 if(tool){selectTool('');draw()}
})
function undoDrawing(redo){
 if(moving)return
 if(first){selectTool('');draw();return}
 if(!historyFor().can(redo))return
 selectTool('')
 sketches[key()]=historyFor().step(sketches[key()]||[],redo)
 commitDrawing()
}
$('#undoLine').onclick=()=>undoDrawing(false)
$('#redoLine').onclick=()=>undoDrawing(true)
document.addEventListener('keydown',e=>{
 if(!(e.ctrlKey||e.metaKey)||e.target.matches('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open]'))return
 const k=e.key.toLowerCase()
 if(k==='z'||k==='y'){e.preventDefault();undoDrawing(k==='y'||e.shiftKey)}
})
const magnet=$('#magnet')
function displayMagnet(){
 magnet.classList.toggle('on',magnetic)
 magnet.setAttribute('aria-pressed',String(magnetic))
}
displayMagnet()
magnet.onclick=()=>{magnetic=!magnetic;store('magnet',magnetic);displayMagnet();draw()}
const manager=$('#objectManager')
const shareLines=$('#shareLines'),spaceChoice=$('#chartSpace')
shareLines.checked=read('shareLines',false)===true
spaceChoice.value=String(read('chartSpace',0))
if(!spaceChoice.value)spaceChoice.value='0'
chartSpace=Number(spaceChoice.value)/100
spaceChoice.onchange=()=>{
 chartSpace=Number(spaceChoice.value)/100
 store('chartSpace',Number(spaceChoice.value));draw()
}
let sharedView=null
shareLines.onchange=()=>{store('shareLines',shareLines.checked);sharedView=null;draw()}
function sharedDrawings(){
 if(!shareLines.checked||replay||!stock.remote||!globalThis.dashboard)return []
 if(sharedView?.rows===rows&&sharedView.scope===scope&&sharedView.length===rows.length&&sharedView.last===rows.at(-1)?.date)return sharedView.list
 const list=[],dates=new Map()
 const project=p=>{
   if(!dates.has(p.date)){
     const i=dashboard.matchTime(rows,mode,p.date)
     dates.set(p.date,i<0?null:rows[i].date)
   }
   const date=dates.get(p.date)
   return date?{...p,date}:null
 }
 for(const period of minuteMode()?[1,5,15,30,60]:['D','W','M']){
   if(period===mode)continue
   const source=scope.split('/')
   source[2]=period
   for(const line of sketches[source.join('/')]||[]){
     if(line.hidden)continue
     const a=project(line.a),b=project(line.b)
     if(!a||!b||a.date===b.date&&line.a.date!==line.b.date)continue
     list.push({...line,a,b})
   }
 }
 sharedView={rows,scope,length:rows.length,last:rows.at(-1)?.date,list}
 return list
}
function objects(){
 const list=$('#objectList'),items=sketches[key()]||[]
 const hits=patterns(rows),box=$('#patternList')
 const bullRe=/看涨|早晨|锤子|阳包阴|红三兵|突破|启明|刺透|多头|底/
 const bearRe=/看跌|黄昏|上吊|射击|阴包阳|三只乌鸦|乌云|跌破|空头|顶/
 box.replaceChildren(...hits.map(h=>{
   const b=document.createElement('button'),exists=items.some(v=>v.tool==='text'&&v.a.date===h.date&&v.text===h.text)
   b.className='patternRow'
   const left=document.createElement('span'),dateEl=document.createElement('small'),nameEl=document.createElement('b')
   left.className='patternMeta'
   dateEl.textContent=h.date
   nameEl.textContent=h.text
   const dir=bullRe.test(h.text)?['看涨','patBull']:bearRe.test(h.text)?['看跌','patBear']:['中性','patNeutral']
   const tagEl=document.createElement('i')
   tagEl.className='patTag '+dir[1]
   tagEl.textContent=dir[0]
   left.append(dateEl,nameEl,tagEl)
   const act=document.createElement('span')
   act.className='patAct'+(exists?' done':'')
   act.textContent=exists?'已标注':'＋ 标注'
   b.append(left,act)
   b.disabled=exists||!!replay
   b.onclick=()=>{
     remember()
     const point={date:h.date,price:h.price}
     ;(sketches[key()]??=[]).push({tool:'text',text:h.text,a:point,b:{...point},color:ink.value})
     commitDrawing();objects()
   }
   return b
 }))
 if(!hits.length)box.textContent='暂无符合条件的形态'
 list.replaceChildren()
 $('#objectScope').textContent=stock.name+' · '+tag(mode)+' · '+items.length+' 个对象'+(replay?' · 回放':'')
 if(!items.length)list.textContent='当前图表还没有画线'
 for(const s of items.slice().reverse()){
   const row=document.createElement('div'),label=document.createElement('span'),info=document.createElement('small')
   label.textContent=s.text||s.role||shapeTitles[s.tool]
   label.style.borderColor=s.color
   info.textContent=s.a.date+' · '+fmt(s.a.price)
   label.append(info);row.append(label)
   function action(name,fn,disabled=false){
     const b=document.createElement('button')
     b.textContent=name;b.disabled=disabled;b.onclick=fn;row.append(b)
   }
   function mutate(fn){remember();fn();selectShape(null);commitDrawing();objects()}
   action(s.hidden?'显示':'隐藏',()=>mutate(()=>s.hidden=!s.hidden))
   action(s.locked?'解锁':'锁定',()=>mutate(()=>s.locked=!s.locked))
   action('编辑',()=>{manager.close();selectShape(s);$('#editShape').click()},s.locked||s.hidden)
   if(['flat','trend','ray'].includes(s.tool)&&!replay&&stock.remote)action('画线预警',()=>{
     manager.close();$('#alarmBtn').click()
     kind.value='smart';smartType.value='line';alarmForm()
     $('#smartDrawing').selectedIndex=lineChoices.indexOf(s)
   },minuteMode()?withExtended:basis.value!=='close')
   action('复制',()=>mutate(()=>{
     const copy=structuredClone(s)
     delete copy.alertId
     const gap=Math.max(.01,Math.abs(copy.a.price)*.01)
     copy.a.price+=gap
     if(copy.b&&copy.a!==copy.b)copy.b.price+=gap
     copy.locked=false;copy.hidden=false;items.push(copy)
   }))
   action('删除',()=>mutate(()=>items.splice(items.indexOf(s),1)),s.locked)
   list.append(row)
 }
}
$('#objects').onclick=()=>{
 pauseReplay();selectTool('');draw();objects();manager.showModal()
}
$('#objectClose').onclick=()=>manager.close()
function anchor(pt){
 if(!pt||!frame||pt.x<0||pt.y<0||pt.x>width*(1-chartSpace)||pt.y>frame.A)return null
 const i=Math.min(end-1,frame.start+frame.rawAt(pt.x))
 const price=frame.inverse(pt.y)
 return {date:rows[i].date,price:magnetic&&tool?snapPrice(price,rows[i],frame.y):price}
}
function point(e){
 if(replay)pauseReplay()
 if(!tool)return startMove(e)
 const p=anchor({x:e.offsetX,y:e.offsetY})
 if(!p)return true
 if(tool==='text'){
   pendingText={tool,a:p,b:{...p},color:ink.value,text:''}
   selectTool('');selectShape(pendingText);$('#editShape').click();return true
 }
 if(tool==='channel'&&first&&!second){
   if(p.date===first.date){$('#drawHelp').textContent='请选择另一根 K 线作为终点';return true}
   second=p;$('#drawHelp').textContent='点击确定平行边界 · Esc 取消';draw();return true
 }
 if(!first&&tool!=='flat'){
   first=p;$('#drawHelp').textContent=tool==='channel'?'点击确定通道方向':'点击终点完成 · Esc 取消'
 }else{
   const list=sketches[key()]??=[]
   if(tool==='ray'&&first.date===p.date&&first.price===p.price){
     $('#drawHelp').textContent='请选择与起点不同的方向点';return true
   }
   const offset=second?gap(first,second,p):undefined
   if(second&&Math.abs(frame.y(first.price+offset)-frame.y(first.price))<2){
     $('#drawHelp').textContent='请在基线外点击确定通道宽度';return true
   }
   remember()
   list.push({tool,a:first||p,b:second||p,color:ink.value,offset})
   saveDrawings();selectTool('');selectShape(list.at(-1))
 }
 draw()
 return true
}
function paintShape({tool,a,b,color,role,weight,offset,text,hidden},preview=false){
 if(hidden)return
 const ia=locate(rows,a.date),ib=locate(rows,b.date)
 if((replay||tool!=='flat')&&(ia<0||ib<0))return
 const x1=frame.x(ia-frame.start),x2=frame.x(ib-frame.start),y1=frame.y(a.price),y2=frame.y(b.price)
 ctx.save()
 ctx.beginPath();ctx.rect(0,0,width,frame.A);ctx.clip()
 ctx.strokeStyle=contrast(color);ctx.fillStyle=contrast(color);ctx.lineWidth=weight||1.6
 if(preview)ctx.setLineDash([4,3])
 function stroke(x,y,u,v){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()}
 if(tool==='ray'){
   const end=rayEnd({x:x1,y:y1},{x:x2,y:y2},width,frame.A)
   stroke(x1,y1,end.x,end.y)
 }
 if(tool==='text'){
   if(x1<0||x1>width||y1<0||y1>frame.A){ctx.restore();return}
   const r=textRect({x:x1,y:y1},text)
   ctx.fillStyle='#121a29ee';ctx.fillRect(r.x,r.y,r.w,24)
   ctx.font='600 14px "Microsoft YaHei",sans-serif';ctx.fillStyle=color
   ctx.fillText(text,r.x+7,r.y+17,Math.max(1,r.w-14))
   ctx.beginPath();ctx.arc(x1,y1,3,0,Math.PI*2);ctx.fill()
 }
 if(tool==='channel'&&Number.isFinite(offset)){
   const dy=frame.y(a.price+offset)-y1
   ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineTo(x2,y2+dy);ctx.lineTo(x1,y1+dy);ctx.closePath()
   ctx.globalAlpha=.1;ctx.fill();ctx.globalAlpha=1
   stroke(x1,y1+dy,x2,y2+dy)
   ctx.save();ctx.setLineDash([4,4]);ctx.lineWidth=1;stroke(x1,y1+dy/2,x2,y2+dy/2);ctx.restore()
 }
 if(tool==='channel'||tool==='trend'||tool==='measure')stroke(x1,y1,x2,y2)
 if(tool==='measure'){
   const {diff,pct}=difference(a.price,b.price)
   const text=(diff>0?'+':'')+fmt(diff)+'  '+(pct===null?'—':fmt(pct)+'%')+'  ·  '+i18n.t(Math.abs(ib-ia)+' 根')
   const segment=rows.slice(Math.min(ia,ib),Math.max(ia,ib)+1),m=spanStats(segment)
   const stats=[text,'收盘涨跌 '+fmt(m.change*100)+'% · 振幅 '+fmt(m.range*100)+'%','收盘回撤 '+fmt(m.drawdown*100)+'% · 阳 '+m.rise+' 阴 '+m.fall,'最高 '+fmt(m.high)+' · 最低 '+fmt(m.low)]
   if(Number.isFinite(m.amount))stats.push('成交额 '+m.amount.toLocaleString(i18n.locale))
   for(let i=0;i<stats.length;i++)stats[i]=i18n.t(stats[i])
   const w=Math.max(...stats.map(t=>ctx.measureText(t).width))+14,px=bound(x2-w/2,0,Math.max(0,width-w)),py=bound(y2-18*stats.length-12,0,Math.max(0,frame.A-18*stats.length-8))
   ctx.fillStyle='#172c41';ctx.fillRect(px,py,w,18*stats.length+6);ctx.fillStyle='#eff7ff';stats.forEach((t,i)=>ctx.fillText(t,px+7,py+15+i*18))
 }
 if(tool==='flat'){
   stroke(0,y1,width,y1)
   const text=(role?i18n.t(role)+'  ':'')+fmt(a.price),w=ctx.measureText(text).width+12,top=bound(y1-20,0,frame.A-20)
   ctx.fillStyle='#16283c';ctx.fillRect(21,top,w,20);ctx.fillStyle=color;ctx.fillText(text,27,top+14)
 }
 if(tool==='box'){
   ctx.globalAlpha=.13;ctx.fillRect(x1,y1,x2-x1,y2-y1)
   ctx.globalAlpha=1;ctx.strokeRect(x1,y1,x2-x1,y2-y1)
 }
 if(tool==='fib'||tool==='extension'){
   ctx.lineWidth=weight||1
   for(const ratio of fibLevels(tool)){
     const r=tool==='extension'?1-ratio:ratio
     const y=y2+(y1-y2)*r
     stroke(x1,y,x2,y)
     const text=(ratio*100).toFixed(1)+'% '+fmt(b.price+(a.price-b.price)*r)
     ctx.fillText(text,Math.max(2,Math.min(width-105,Math.min(x1,x2)+3)),y-3)
   }
 }
 if(preview){ctx.beginPath();ctx.arc(x1,y1,3,0,Math.PI*2);ctx.fill()}
 ctx.restore()
}
// Detached views share the owner's data. Never initialize another trading or alert engine.
const detached=new Map()
window.addEventListener('wd-theme',()=>{
 for(const view of detached.values()){
   try{if(!view.win.closed&&view.win.location.href==='about:blank')view.theme?.()}catch{}
 }
})
const windowMenu=$('#windowMenu')
const desktopWindows=window.watchDeskWindows&&window.chrome?.webview
const deskCommand=command=>desktopWindows?.postMessage('deskpop:'+command)
if(desktopWindows){
 const mini=document.createElement('button'),detail=document.createElement('small')
 mini.dataset.pop='mini'
 mini.textContent=i18n.t('迷你行情')+' ↗'
 detail.textContent=i18n.t('默认置顶，跟随主图切换')
 mini.append(detail)
 const collect=document.createElement('button')
 collect.textContent=i18n.t('收回到主窗口所在屏幕')
 collect.onclick=()=>{windowMenu.close();deskCommand('collect')}
 windowMenu.querySelector('.popGrid').append(mini,collect)
 desktopWindows.addEventListener('message',({data})=>{
   if(typeof data!=='string'||!data.startsWith('deskpop:'))return
   if(data==='deskpop:display'||data==='deskpop:wake'){
     for(const v of detached.values())if(!v.win.closed)deskCommand(v.type+':state')
     return
   }
   const [,type,pinned,count]=data.split(':'),v=detached.get(type)
   if(!v?.pin||v.win.closed)return
   v.pin.textContent=i18n.t(pinned==='1'?'取消置顶':'置顶')
   v.pin.setAttribute('aria-pressed',String(pinned==='1'))
   v.next.hidden=Number(count)<2
 })
}
$('#windowsOpen').onclick=()=>{
 const m=$('#moreTools');if(m)m.open=false
 $('#windowHint').textContent='每类可打开一个窗口，拖到副屏即可使用。刷新或关闭主窗口会关闭联动窗口。'
 windowMenu.showModal()
}
$('#windowClose').onclick=()=>windowMenu.close()
const windowNames={mini:'迷你行情',chart:'K 线投屏',watch:'自选行情',market:'市场概览',paper:'模拟盘监视'}
function sendChart(){
 const view=detached.get('chart')
 if(!view?.canvas||view.paused||view.win.closed)return
 if(stock===demoStock&&online||globalThis.cnView?.active){
   view.canvas.hidden=true
   view.note.textContent=stock===demoStock?'等待行情':'请在主窗口切换到 K 线'
   return
 }
 view.canvas.hidden=false
 const c=view.canvas
 if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height}
 const g=c.getContext('2d')
 g.clearRect(0,0,c.width,c.height);g.drawImage(cv,0,0)
 view.note.textContent=(stock.title||stock.name)+' · '+stock.name+' · '+tag(mode)+(replay?' · 回放':'')+(stock.stale?' · 缓存':'')
 if(view.chartTheme!==themeName){view.chartTheme=themeName;c.style.background=getComputedStyle($('#plot')).backgroundColor}
}
function fillWindow(v){
 const {win:w,type}=v,d=w.document
 const make=(tag,text='')=>{const n=d.createElement(tag);n.textContent=text;return n}
 const title=windowNames[type]+' · '+(globalThis.cryptoMarket?'虚拟货币':chinaMarket?'A 股':'美股')
 d.title=title+' · WatchDesk'
 i18n.observe(w)
 const css=make('style',`
 *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 "Segoe UI","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
 header{display:flex;align-items:center;gap:14px;padding:14px 18px;border-bottom:1px solid var(--edge);position:sticky;top:0;background:var(--bg);z-index:1}
 strong{white-space:nowrap}small{opacity:.8}button,input{font:inherit;color:inherit;background:transparent;border:1px solid var(--edge);padding:5px 10px;border-radius:6px;margin-left:auto;min-width:0}
 button{cursor:pointer;white-space:nowrap}button:hover,tr[data-id]:hover,tr.active{background:color-mix(in srgb,var(--accent) 13%,transparent)}
 table{width:100%;border-spacing:0;white-space:nowrap}td,th{text-align:right;padding:10px 14px;border-bottom:1px solid var(--edge)}td:first-child,th:first-child{text-align:left}
 tr[data-id]{cursor:pointer}td button{margin:0;padding:0;border:0;text-align:left}td small{display:block}main{padding:12px 16px;overflow:auto}
 canvas:not([hidden]){display:block;width:100%;height:calc(100vh - 75px);object-fit:contain}p{padding:0 16px}input{width:155px}
 `)
 if(desktopWindows)css.textContent+=`
 header{gap:6px;flex-wrap:wrap;padding:8px 10px}header button,header input{margin:0;font-size:12px;padding:4px 7px}
 header small{flex:1;min-width:44px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 header button[aria-pressed=true]{color:var(--accent);border-color:var(--accent)}
 body.mini header{flex-wrap:nowrap}body.mini header strong{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
 body.mini main{padding:7px 11px;display:grid;gap:2px}
 body.mini .quote{display:flex;align-items:baseline;gap:10px;white-space:nowrap}
 body.mini .quote b{font-size:clamp(22px,7vw,36px)}
 body.mini small{font-size:12px;line-height:1.4}
 body.mini .name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 `
 d.head.append(css)
 const head=make('header'),note=v.note=make('small'),main=make('main')
 head.append(make('strong',title),note)
 d.body.replaceChildren(head,main)
 function theme(){
   const style=getComputedStyle(document.body)
   d.documentElement.style.colorScheme=themeName==='light'?'light':'dark'
   for(const [k,value] of Object.entries({bg:style.backgroundColor,fg:style.color,edge:style.getPropertyValue('--edge-ui'),accent:style.getPropertyValue('--accent-ui')}))
     d.body.style.setProperty('--'+k,value)
 }
 theme();v.theme=theme
 if(desktopWindows){
   const pin=v.pin=make('button',i18n.t('置顶')),next=v.next=make('button',i18n.t('下一屏'))
   next.hidden=true
   pin.onclick=()=>deskCommand(type+':pin')
   next.onclick=()=>deskCommand(type+':next')
   head.append(pin,next)
   deskCommand(type+':state')
 }
 if(type==='mini'){
   d.body.className='mini'
   note.remove()
   const name=make('div'),quote=make('div'),price=make('b'),move=make('span'),source=make('small')
   name.className='name';quote.className='quote'
   quote.append(price,move);main.append(name,quote,source)
   const arrows=[-1,1].map(step=>{
     const b=make('button',step<0?'‹':'›')
     b.title=i18n.t(step<0?'上一只':'下一只');b.setAttribute('aria-label',b.title)
     b.onclick=()=>{
       if(replay)return
       const list=stocks.filter(s=>s.remote),index=list.findIndex(s=>s.name===stock.name)
       if(list.length)choose(list[(Math.max(0,index)+step+list.length)%list.length])
       v.update()
     }
     return b
   })
   head.append(...arrows)
   v.update=()=>{
     for(const b of arrows)b.disabled=!!replay||stocks.length<2
     if(replay||!stock.remote||!stock.data?.length){
       name.textContent=i18n.t(replay?'回放':'等待行情')
       price.textContent='—';move.textContent=source.textContent=''
       return
     }
     const tick=ticks.get(stock.name),row=centerRow(stock,tick,Date.now())
     name.textContent=row.title+' · '+row.name
     name.title=name.textContent
     price.textContent=fmt(row.price)
     const close=stock.data.at(-1).c
     const relative=row.source==='快照'&&row.move==null&&close>0
     const change=relative?(row.price/close-1)*100:row.move
     move.textContent=change==null?'—':(change>0?'+':'')+fmt(change)+'%'
     quote.style.color=change?contrast(change>0?up:down):''
     source.textContent=globalThis.cryptoMarket?i18n.t(row.source)+' · '+(row.source==='快照'?new Date(tick.time).toISOString().slice(0,19).replace('T',' '):row.date)+' UTC':i18n.t(row.source)+' · '+(row.source==='快照'?etStamp(tick.time):row.date)+' · '+i18n.t(chinaMarket?'北京时间':'美东时间')+(relative?' · '+i18n.t('较最近日收'):'')
   }
   v.update()
   return
 }
 if(type==='chart'){
   const lock=make('button','暂停联动')
   lock.onclick=()=>{v.paused=!v.paused;lock.textContent=v.paused?'恢复联动':'暂停联动';sendChart()}
   head.append(lock);v.canvas=make('canvas');main.replaceWith(v.canvas);sendChart()
   return
 }
 let signature=''
 function table(labels,entries){
   const key=JSON.stringify([labels,entries,stock.name,up,down])
   if(key===signature)return
   signature=key
   const t=make('table'),tr=t.insertRow()
   for(const text of labels)tr.append(make('th',text))
   for(const {name,cells,move} of entries){
     const line=t.insertRow()
     if(name){
       line.dataset.id=name
       if(name===stock.name)line.className='active'
       line.onclick=()=>{
         if(replay)return
         const item=stocks.find(s=>s.name===name&&s.remote)
         if(item)choose(item)
         else if(w.confirm('将 '+name+' 加入自选并在主图查看？'))openName(name)
       }
     }
     cells.forEach((text,i)=>{
       const cell=line.insertCell()
       if(!i&&name){
         cell.append(make('button',text),make('small',name))
       }else cell.textContent=text
       if(i===2&&Number.isFinite(move)&&move)cell.style.color=contrast(move>0?up:down)
     })
   }
   main.replaceChildren(entries.length?t:make('p','暂无记录'))
 }
 if(type==='paper'){
   v.update=()=>{
     if(!globalThis.paperDesk?.layout().enabled){
       signature='';note.textContent='只读';main.textContent='请在主窗口开启模拟盘';return
     }
     note.textContent='只读 · '+$('#ptSummary').innerText.replace(/\s+/g,' ')
     const data=Array.from($('#ptTable').rows,r=>Array.from(r.cells,c=>c.innerText.trim()||c.textContent))
     const labels=data.shift()||[],n=['操作',i18n.t('操作')].includes(labels.at(-1))?labels.length-1:labels.length
     table(labels.slice(0,n),data.map(cells=>({cells:cells.slice(0,n)})))
   }
 }else{
   function show(list){
     table(['品种','价格','涨跌幅','数据'],list.map(({name,title,price,move,source})=>({name,move,cells:[title,fmt(price),move==null?'—':(move>0?'+':'')+fmt(move)+'%',source]})))
   }
   if(type==='watch'){
     const search=make('input');search.placeholder='代码 / 名称';head.append(search)
     // Preserve rows, keyboard focus and scroll across primary changes and price ticks.
     const table=make('table'),header=table.insertRow(),empty=make('p','暂无记录')
     for(const label of ['品种','价格','涨跌幅','数据'])header.append(make('th',label))
     const rows=new Map()
     table.onclick=e=>{
       const name=e.target.closest('tr')?.dataset.id
       if(replay||!name)return
       const item=stocks.find(s=>s.remote&&s.name===name)
       if(item)choose(item)
     }
     main.replaceChildren(table,empty)
     let lastCount=-1
     v.update=()=>{
       const term=search.value.trim().toUpperCase(),now=Date.now(),keep=new Set()
       let previous=header
       for(const item of stocks){
         if(!item.remote||term&&!(item.name+' '+item.title).toUpperCase().includes(term))continue
         const name=item.name,tick=ticks.get(name),bar=item.data.at(-1)
         keep.add(name)
         let row=rows.get(name)
         if(!row){
           const line=make('tr'),button=make('button')
           line.dataset.id=name
           line.insertCell().append(button,make('small',name))
           row={line,button,price:line.insertCell(),change:line.insertCell(),source:line.insertCell()}
           rows.set(name,row)
         }
         if(previous.nextElementSibling!==row.line)previous.after(row.line)
         previous=row.line
         row.line.classList.toggle('active',name===stock.name)
         const fresh=tick?.time<=now&&now-tick.time<=90000
         const key=[item.title,item.stale,bar.c,item.data.at(-2)?.c,tick?.price,tick?.prev,tick?.change,fresh,up,down,themeName].join('|')
         if(row.key===key)continue
         const value=centerRow(item,tick,now)
         row.key=key
         row.button.textContent=value.title
         row.price.textContent=fmt(value.price)
         row.change.textContent=value.move==null?'—':(value.move>0?'+':'')+fmt(value.move)+'%'
         row.change.style.color=value.move?contrast(value.move>0?up:down):''
         row.source.textContent=i18n.t(value.source)
       }
       for(const [name,row] of rows)if(!keep.has(name)){row.line.remove();rows.delete(name)}
       if(lastCount!==keep.size){
         lastCount=keep.size
         table.hidden=!lastCount;empty.hidden=!!lastCount
         note.textContent=lastCount+' 只 · 点击联动主图'
       }
     }
     search.oninput=v.update
   }else{
     const refresh=make('button','刷新');head.append(refresh)
     v.update=async()=>{
       if(refresh.disabled)return
       refresh.disabled=true;note.textContent='更新中…'
       try{
         if(chinaMarket){
           const list=await api('search?q='+encodeURIComponent('指数'))
           const quotes=await api('snapshot?q='+list.map(s=>s.name).join(','))
           show(quotes.map(q=>({name:q.name,title:list.find(s=>s.name===q.name)?.title||q.name,price:q.price,move:q.prev?(q.price/q.prev-1)*100:null,source:etStamp(q.time).slice(5,16)})))
           note.textContent='主要指数 · 北京时间快照'
         }else{
           const data=await api('overview?q=us')
           show(data.rows.map(r=>({name:r.symbol,title:r.title,price:r.price,move:r.change,source:r.day})))
           note.textContent='宽基与行业 ETF · 日线'
         }
       }catch{note.textContent='更新失败 · 请重试'}
       finally{refresh.disabled=false}
     }
     refresh.onclick=v.update
   }
 }
 v.update()
}
const popSession=Math.random().toString(36).slice(2)
for(const btn of windowMenu.querySelectorAll('[data-pop]'))btn.onclick=()=>{
 const type=btn.dataset.pop,old=detached.get(type)
 if(old&&!old.win.closed){if(desktopWindows)deskCommand(type+':focus');else old.win.focus();windowMenu.close();return}
 const pos=desktopWindows?{}:read('pop.'+type,{})
 const size=type==='chart'||type==='paper'?1050:620
 const features='popup=yes,width='+(pos.width||size)+',height='+(pos.height||700)+(Number.isFinite(pos.x)?',left='+pos.x+',top='+pos.y:'')
 const win=window.open('about:blank','watchdesk_'+type+'_'+(desktopWindows?(chinaMarket?'cn_':'us_'):'')+popSession,features)
 if(!win){$('#windowHint').textContent='弹窗被拦截，请允许本地站点打开窗口后重试。';return}
 const view={win,type}
 detached.set(type,view)
 windowMenu.close()
 let last='',next=0
 function sync(){
   if(win.closed){clearInterval(timer);if(detached.get(type)===view)detached.delete(type);return}
   try{
     if(win.location.href!=='about:blank'||!win.document.body)return
     if(!view.theme){fillWindow(view);next=Date.now()+(type==='market'?60000:type==='mini'?500:2000)}
     const now=Date.now()
     if(now>=next&&(!desktopWindows||!win.document.hidden)){
       next=now+(type==='market'?60000:type==='mini'?500:2000)
       view.theme();view.update?.()
     }
     if(desktopWindows)return
     const bounds={x:win.screenX,y:win.screenY,width:win.innerWidth,height:win.innerHeight}
     const value=JSON.stringify(bounds)
     if(bounds.width>200&&bounds.height>150&&last!==value){last=value;store('pop.'+type,bounds)}
   }catch{clearInterval(timer);if(detached.get(type)===view)detached.delete(type);try{win.close()}catch{}notice('独立窗口初始化失败，请重新打开')}
 }
 const timer=view.timer=setInterval(sync,type==='mini'?500:600)
 sync()
}
window.addEventListener('pagehide',()=>{
 for(const v of detached.values()){clearInterval(v.timer);if(!v.win.closed)v.win.close()}
 detached.clear()
})
function overlay(view){
 frame=view
 if(chosen&&replay&&[chosen.a,chosen.b].some(p=>locate(rows,p.date)<0))selectShape(null)
 if(scope!==key()){cancelMove();sharedView=null;scope=key();selectTool('')}
 const list=sketches[scope]||[]
 $('#undoLine').disabled=!historyFor().can(false)&&!first
 $('#redoLine').disabled=!historyFor().can(true)||!!first
 if(view.A){
 for(const drawing of sharedDrawings())paintShape(drawing,true)
 for(const drawing of list)paintShape(drawing)
 const cursor=tool&&anchor(hover)
 if(first)paintShape({tool,a:first,b:second||cursor||first,color:ink.value,offset:second&&cursor?gap(first,second,cursor):undefined},true)
 if(cursor&&magnetic){
   const p=coordinates(cursor)
   ctx.save();ctx.strokeStyle=ink.value;ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,5,0,2*Math.PI);ctx.stroke();ctx.restore()
 }
 highlight()
 }
 redrawTiles()
 const mirror=detached.get('chart')
 if(mirror&&!mirror.paused&&!mirror.scheduled){
   mirror.scheduled=true
   setTimeout(()=>{mirror.scheduled=false;sendChart()},32)
 }
 saveLayout()
}
const inFlight=new Set()
// Spot views share exchange candles and never feed UTC bars into US session aggregation.
const chartSnapshot=(item,period)=>globalThis.cryptoMarket&&typeof period==='number'?globalThis.spotDesk?.peek(item.name,period):snapshotFor(item,period)
const flightKey=(item,period)=>globalThis.chinaMarket||globalThis.cryptoMarket?item.name+'/'+period:item.name
async function fetchBars(item,force=false,period=1){
 const key=flightKey(item,period)
 if(!item.remote||inFlight.has(key))return
 inFlight.add(key)
 try{
   const snapshot=await api(minuteURL(item,period,force))
   if(snapshot?.name!==item.name||!Array.isArray(snapshot.data)||!snapshot.data.length||
      (globalThis.chinaMarket?snapshot.scale!==period:!Array.isArray(snapshot.periods)))throw Error('暂无分钟线数据')
   if(globalThis.chinaMarket){
     const bars=item.cnBars??={}
     if(!bars[period]||bars[period].fetched<=snapshot.fetched)bars[period]=snapshot
     if(item.cnFailure)delete item.cnFailure[period]
     return
   }
   if(!item.minutes||snapshot.fetched>=item.minutes.fetched){
     item.minutes=snapshot
     const last=ticks.get(item.name)
     if(!globalThis.chinaMarket&&last&&last.time>=snapshot.fetched-1000)market.addTick(snapshot,last)
   }
   item.issue=''
 }catch{if(globalThis.chinaMarket)(item.cnFailure??={})[period]=Date.now();else item.issue='分钟数据不可用'}
 finally{inFlight.delete(key);invalidate(item);checkAlerts(item);if(item===stock||tiles.some(t=>t.item===item))scheduleDraw()}
}
function invalidate(item){
 for(const t of tiles)if(t.item===item)t.cache=null
}
const periods=[1,5,15,30,60,'D','W','M']
const independent=Array.from({length:3},(_,i)=>periods.includes(prefs.periods?.[i])?prefs.periods[i]:null)
let requestedPeriod=null
const tilePeriod=t=>independent[t.i]||mode
const tileMinutes=t=>typeof tilePeriod(t)==='number'
const geometry=read('geometry',{})
function bound(n,a,b){return Math.max(a,Math.min(b,n))}
function resizeBoards(){
 document.body.classList.toggle('dockLeft',geometry.left===true)
 const maxSide=bound(window.innerWidth-620,260,540)
 document.documentElement.style.setProperty('--side',bound(geometry.side||310,260,maxSide)+'px')
 const minX=bound(28000/Math.max(1,boards.clientWidth),20,50)
 const minY=bound(18000/Math.max(1,boards.clientHeight),20,50)
 boards.style.setProperty('--splitX',bound(geometry.x||50,minX,100-minX)+'%')
 boards.style.setProperty('--splitY',bound(geometry.y||50,minY,100-minY)+'%')
}
for(const [id,axis,initial] of [['#splitX','x',50],['#splitY','y',50],['#sideGrip','side',310]]){
 const el=$(id)
 const apply=n=>{
   geometry[axis]=axis==='side'?bound(n,260,540):bound(n,20,80)
   resizeBoards()
 }
 el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId)}
 el.onpointermove=e=>{
   if(!el.hasPointerCapture(e.pointerId))return
   const box=boards.getBoundingClientRect()
   apply(axis==='side'?(geometry.left?e.clientX:window.innerWidth-e.clientX):axis==='x'?(e.clientX-box.left)*100/box.width:(e.clientY-box.top)*100/box.height)
 }
 el.onlostpointercapture=()=>store('geometry',geometry)
 el.ondblclick=()=>{apply(initial);store('geometry',geometry)}
 el.onkeydown=e=>{
   if(!['ArrowRight','ArrowLeft','ArrowDown','ArrowUp'].includes(e.key))return
   e.preventDefault()
   apply((geometry[axis]||initial)+(['ArrowRight','ArrowDown'].includes(e.key)?1:-1)*(axis==='side'?(geometry.left?12:-12):3))
   store('geometry',geometry)
 }
}
window.addEventListener('resize',resizeBoards)
new ResizeObserver(resizeBoards).observe(boards)
resizeBoards()
$('#cursorTool').onclick=()=>{selectTool('');draw()}
$('#closeMulti').onclick=()=>{layout.value='1';build()}
$('#resetSplit').onclick=()=>{for(const t of tiles){t.offset=0;t.zoom=null}draw();Object.assign(geometry,{x:50,y:50,side:310});resizeBoards();store('geometry',geometry)}
function removeTile(i){
 const size=+layout.value
 const move=list=>{const value=list.splice(i,1)[0];list.splice(size-2,0,value)}
 move(companions);move(independent)
 layout.value=size-1
 build()
}
function focusCharts(on){
 document.body.classList.toggle('focusMode',on)
 const fullBtn=$('#fullView'),label=fullBtn.querySelector('span')
 if(label)label.textContent=on?'退出全屏':'全屏'
 else fullBtn.textContent=on?'退出全屏':'全屏'
 fullBtn.setAttribute('aria-pressed',String(on))
 $('#quickFull').textContent=on?'退出全屏':'全屏看盘'
 resizeBoards()
}
$('#fullView').onclick=async()=>{
 if(document.body.classList.contains('focusMode')){
   focusCharts(false)
   if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{})
 }else{
   focusCharts(true)
   if(document.fullscreenEnabled)try{await document.documentElement.requestFullscreen()}catch{}
 }
}
document.addEventListener('fullscreenchange',()=>focusCharts(!!document.fullscreenElement))
const quick=$('#quick')
function dismiss(){quick.hidden=true}
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape')return
 if(!quick.hidden){dismiss();return}
 if(document.querySelector('dialog[open]'))return // Native Escape respects the modal stack and cancel handlers.
 if(!document.fullscreenElement)focusCharts(false)
})
document.addEventListener('pointerdown',e=>{if(!quick.contains(e.target))dismiss()})
window.addEventListener('blur',dismiss)
document.addEventListener('scroll',dismiss,true)
cv.oncontextmenu=e=>{
 e.preventDefault()
 const p=anchor({x:e.offsetX,y:e.offsetY})
 selectTool('')
 $('#quickTitle').textContent=stock.name+(p?' · '+fmt(p.price):'')
 for(const [id,side] of [['ptQBuy','buy'],['ptQSell','sell']]){
   const b=$('#'+id)
   b.disabled=!p||!stock.remote||stock.index||!!replay||(!Number.isInteger(mode)&&basis.value!=='close')
   const symbol=stock.name,period=mode,adjustment=basis.value
   b.onclick=()=>{
     if(!p||replay||stock.name!==symbol||mode!==period||basis.value!==adjustment)return
     globalThis.paperDesk.ticket(symbol,side,p.price)
   }
 }
 $('#quickReplay').hidden=!!replay
 $('#quickReplay').disabled=!p
 $('#quickReplay').onclick=()=>startReplay(p.date)
 $('#quickLine').disabled=!p
 $('#quickAlert').disabled=!p||!stock.remote||p.price<=0
 $('#quickUndo').disabled=!historyFor().can(false)
 $('#quickSingle').hidden=layout.value==='1'
 $('#quickLine').onclick=()=>{
   const list=sketches[key()]??=[]
   remember()
   list.push({a:p,b:p,tool:'flat',color:ink.value})
   saveDrawings();selectShape(list.at(-1));draw()
 }
 $('#quickAlert').onclick=()=>{
   const current=ticks.get(stock.name)?.price??rows.at(-1).c
   kind.value=p.price>=current?'above':'below'
   if(globalThis.chinaMarket)snapshotChoice.value='tick'
   $('#alarmBtn').click()
   $('#level').value=fmt(p.price)
 }
 quick.hidden=false
 quick.style.left=Math.max(0,Math.min(innerWidth-quick.offsetWidth-6,e.clientX))+'px'
 quick.style.top=Math.max(0,Math.min(innerHeight-quick.offsetHeight-6,e.clientY))+'px'
}
for(const [id,target] of Object.entries({quickStudy:'settings',quickReset:'reset',quickUndo:'undoLine',quickSingle:'closeMulti',quickFull:'fullView'})){
 $('#'+id).onclick=()=>$('#'+target).click()
}
quick.onclick=dismiss
// Adapt to the actual chart area when the paper trading dock is resized.
if(typeof ResizeObserver!=='undefined'){
 const studio=$('#studio'),rail=$('#pens')
 const fitRail=()=>{
   const height=Math.min(studio.clientHeight||Infinity,rail.clientHeight||Infinity)
   rail.style.setProperty('--pen-height',Math.min(32,Math.max(18,Math.floor((height-64)/13)))+'px')
   rail.classList.toggle('shortRail',height<350)
 }
 const railObserver=new ResizeObserver(fitRail)
 railObserver.observe(studio)
 railObserver.observe(rail)
 fitRail()
}
$('#chartEvents').onclick=async e=>{
 showEvents=!showEvents
 const b=e.currentTarget,on=b.getAttribute('aria-pressed')!=='true'
 b.setAttribute('aria-pressed',String(on));b.classList.toggle('on',on)
 const m=$('#moreTools');if(m)m.open=false;draw()
 if(on)loadChartNotices(stock)
}
$('#chartZoom').onclick=e=>{
 zoomCursor=!zoomCursor
 const b=e.currentTarget,on=b.getAttribute('aria-pressed')!=='true'
 b.setAttribute('aria-pressed',String(on));b.classList.toggle('on',on)
 const m=$('#moreTools');if(m)m.open=false;draw()
}
$('#chartPng').onclick=()=>{
 const name=stock.name
 cv.toBlob(blob=>{
   if(!blob)return
   const link=document.createElement('a')
   link.href=URL.createObjectURL(blob);link.download=name+'-chart.png';link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),5000)
 })
}
const lists=read('lists',{groups:[],selected:'',order:[]})
const groupSelect=$('#groupSelect'),editGroup=$('#editGroup')
function currentGroup(){return lists.groups.find(g=>g.name===lists.selected)}
const dynamicName='动态 · 选股'
let dynamic=globalThis.chinaMarket?read('dynamicScan',null):null,dynamicRows=[],dynamicId=0
async function populateDynamic(){
 const id=++dynamicId
 dynamicRows=[]
 if(!dynamic?.length)return
 try{
   const rows=await api('local?q='+dynamic.join(','))
   if(id!==dynamicId)return
   dynamicRows=rows.map(x=>({...x,remote:true,fromScan:true}))
   if(lists.selected===dynamicName)renderList()
 }catch{if(id===dynamicId)notice('动态分组读取失败，请检查日线库')}
}
function showGroups(){
 groupSelect.replaceChildren(new Option('全部自选',''),...lists.groups.map(g=>i18n.own(new Option(g.name,g.name))))
 if(dynamic)groupSelect.add(new Option(dynamicName+' ('+dynamic.length+')',dynamicName))
 groupSelect.value=lists.selected
}
function listItems(){
 if(dynamic&&lists.selected===dynamicName){$('#emptyGroup').hidden=dynamicRows.length>0;return dynamicRows}
 const group=currentGroup()
 const order=group?group.names:lists.order
 const sorted=orderedStocks(online&&stocks.includes(demoStock)?stocks.filter(s=>s!==demoStock):stocks,order,!!group)
 $('#emptyGroup').hidden=!group||sorted.length>0
 return sorted
}

// One virtual list for both markets. Keep selections by symbol across sorting and paging.
;(()=>{
 const panel=$('#watchCenter'),group=$('#wcGroup'),dest=$('#wcDest'),search=$('#wcSearch')
 const scroll=$('#wcScroll'),body=$('#wcItems'),head=$('#wcHead'),all=$('#wcAll'),selected=new Set()
 const columns={title:'名称',name:'代码',price:'最新价',move:'涨跌幅',five:'5 日涨跌',volume:'成交量',ratio:'量能倍数',amount:'成交额',turn:'换手率',amplitude:'日振幅',cap:'总市值/亿',industry:'所属行业',date:'日线截至'}
 let rows=[],sort=[],active='',top=0,left=0,timer,frame,opened=false
 const el=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e}
 const current=()=>lists.groups.find(g=>g.name===group.value)
 const status=text=>$('#wcStatus').textContent=text
 const views=$('#wcViews'),metric=$('#wcMetric'),order=$('#wcSort')
 const savedView=read('watchView','list')
 let view=['list','cards','heat'].includes(savedView)?savedView:'list',across=1,height=42
 const grid=()=>view!=='list'
 function geometry(){
   const n=grid()?Math.max(1,Math.floor(scroll.clientWidth/(view==='cards'?255:175))):1
   const anchor=Math.floor(scroll.scrollTop/height)*across
   const changed=n!==across
   across=n
   height=view==='list'?42:view==='cards'?136:102
   body.style.height=Math.ceil(rows.length/across)*height+'px'
   if(changed)scroll.scrollTop=Math.floor(anchor/across)*height
 }
 const meta=read('wcMeta',{}),presets=read('wcLayouts',{})
 let widths=read('wcWidths',{})
 const highlights=read('wcColors',{})
 for(const [k,title] of [['move','绝对涨跌幅 %'],['turn','换手率 %'],['amount','成交额（亿）']]){
   const label=el('label',title+' ≥ '),limit=el('input',''),color=el('input','')
   limit.type='number';limit.min=0;limit.step='any';limit.value=highlights[k]?.limit??''
   color.type='color';color.value=highlights[k]?.color||'#ffb332'
   color.setAttribute('aria-label',title+'颜色')
   limit.onchange=color.onchange=()=>{
     if(!limit.checkValidity())return
     highlights[k]={limit:limit.value,color:color.value}
     store('wcColors',highlights);paint()
   }
   label.append(limit,color);$('#wcThresholds').append(label)
 }
 const layoutList=$('#wcLayouts'),controls=$('#wcFields')
 function layoutOptions(){
   layoutList.replaceChildren(new Option('已存布局',''),...Object.keys(presets).map(k=>new Option(k,k)))
 }
 layoutOptions()
 function layoutColumns(){
   const base={title:144,name:106,price:118,move:92,five:92,volume:100,ratio:86,amount:104,turn:86,amplitude:86,cap:98,industry:104,date:106}
   const keys=Object.keys(columns)
   const hasCustom=Object.keys(widths).length>0
   const avail=Math.max(1060,(scroll.clientWidth||Math.max(1080,innerWidth-42))-20)
   const baseSum=38+keys.reduce((s,k)=>s+(base[k]||92),0)
   const ratio=!hasCustom&&avail<baseSum?Math.max(0.76,(avail-38)/(baseSum-38)):1
   const template=['38px']
   for(const k of keys){
     const fallback=Math.round((base[k]||92)*ratio)
     const minimum=columns[k].length>=4?88:76
     const size=widths[k]===0&&!['title','name'].includes(k)?0:Math.max(minimum,Math.min(400,+widths[k]||fallback))
     if(size)template.push(size+'px')
     head.querySelector('[data-key="'+k+'"]').hidden=!size
   }
   scroll.style.setProperty('--wcCols',template.join(' '))
   scroll.style.setProperty('--wcWidth',template.reduce((n,x)=>n+parseInt(x),0)+'px')
   scroll.style.setProperty('--wcTitle',template[1])
   controls.replaceChildren()
   for(const k of Object.keys(columns)){
     const label=el('label',columns[k]),box=el('input','')
     box.type='checkbox';box.checked=widths[k]!==0;box.disabled=['title','name'].includes(k)
     box.onchange=()=>{widths[k]=box.checked?100:0;store('wcWidths',widths);layoutColumns();paint()}
     label.prepend(box);controls.append(label)
   }
 }
 function breakdown(){
   const distribution=new Map()
   for(const {industry} of rows)distribution.set(industry,(distribution.get(industry)||0)+1)
   $('#wcBreakdown').textContent=Array.from(distribution).sort((a,b)=>b[1]-a[1]).map(([name,n])=>name+' '+n+' 只').join(' · ')||'暂无记录'
 }
 $('#wcIndustries').hidden=!globalThis.chinaMarket
 $('#wcReports').onclick=async e=>{
   const btn=e.currentTarget
   const todo=rows.filter(r=>(!selected.size||selected.has(r.name))&&!r.item.index&&r.industry==='未加载').slice(0,30)
   btn.disabled=true
   let failed=0
   try{
     for(const {item} of todo){
       if(!$('#wcOptions').open)break
       try{
         const report=await referenceData('reports?q='+item.name)
         item.industry=report.rows?.[0]?.industry
         if(!item.industry)failed++
       }catch{failed++}
     }
     refresh();breakdown()
     if(failed)$('#wcBreakdown').textContent+=' · '+failed+' 只暂无行业'
   }finally{btn.disabled=false}
 }
 $('#wcConfig').onclick=()=>{breakdown();layoutColumns();$('#wcOptions').showModal()}
 $('#wcDone').onclick=()=>$('#wcOptions').close()
 $('#wcSaveLayout').onclick=()=>{
   const name=$('#wcLayoutName').value.trim()
   if(!name||name.startsWith('__'))return
   if(Object.hasOwn(presets,name)&&!confirm('覆盖该布局？'))return
   presets[name]={widths:{...widths},sort:structuredClone(sort)}
   store('wcLayouts',presets);layoutOptions();layoutList.value=name
 }
 layoutList.onchange=()=>{
   const p=presets[layoutList.value];if(!p)return
   widths={...p.widths};sort=structuredClone(p.sort);store('wcWidths',widths);layoutColumns();refresh(true)
 }
 $('#wcDefault').onclick=()=>{widths={};store('wcWidths',widths);layoutColumns();paint()}
 const markFilter=$('#wcFilter'),markPanel=$('#wcBatchPanel'),star=$('#wcBatchStar'),color=$('#wcBatchColor')
 const undo=$('#wcUndoMark')
 let previous=null,batchNames=[],initials=null
 for(const option of $('#wcColor').options){
   color.add(new Option(option.text,option.value))
   if(option.value)markFilter.add(new Option(option.text,option.value))
 }
 search.placeholder=globalThis.chinaMarket?'搜索代码 / 名称 / 拼音 / 备注':'搜索代码 / 名称 / 备注'
 function matchesMark(m={}){
   switch(markFilter.value){
     case '':return true
     case 'star':return m.star
     case 'note':return !!m.note
     case 'none':return !m.star&&!m.color&&!m.note
     default:return m.color===markFilter.value
   }
 }
 function saveMarks(names,patch){
   previous=names.map(name=>[name,meta[name]])
   for(const name of names)meta[name]={...meta[name],...patch}
   undo.hidden=false
   store('wcMeta',meta)
   selected.clear();refresh()
 }
 undo.onclick=()=>{
   for(const [name,value] of previous){
     if(value)meta[name]=value
     else delete meta[name]
   }
   previous=null;undo.hidden=true
   store('wcMeta',meta);selected.clear();refresh()
 }
 $('#wcBatch').onclick=()=>{
   batchNames=[...selected]
   if(!batchNames.length)return
   $('#wcBatchScope').textContent='已选 '+batchNames.length+' 只 · '+batchNames.slice(0,3).join('、')+(batchNames.length>3?' 等':'')
   star.value='';color.value='keep';$('#wcBatchSave').disabled=true
   markPanel.showModal()
 }
 star.onchange=color.onchange=()=>$('#wcBatchSave').disabled=!star.value&&color.value==='keep'
 $('#wcBatchClose').onclick=()=>markPanel.close()
 $('#wcBatchSave').onclick=()=>{
   const patch={}
   if(star.value)patch.star=star.value==='yes'
   if(color.value!=='keep')patch.color=color.value
   saveMarks(batchNames,patch);markPanel.close()
 }
 $('#wcMark').onclick=()=>{
   if(!active)return
   $('#wcNote').value=meta[active]?.note||''
   $('#wcStar').checked=!!meta[active]?.star
   $('#wcColor').value=meta[active]?.color||''
   $('#wcMarkTitle').textContent=active
   $('#wcMarkPanel').showModal()
 }
 $('#wcSaveNote').onclick=()=>{
   saveMarks([$('#wcMarkTitle').textContent],{star:$('#wcStar').checked,note:$('#wcNote').value.trim(),color:$('#wcColor').value})
   $('#wcMarkPanel').close()
 }
 $('#wcExport').onclick=()=>{
   const names=rows.filter(r=>!selected.size||selected.has(r.name)).map(r=>r.name)
   const a=document.createElement('a')
   a.download='WatchDesk-'+(globalThis.cryptoMarket?'Crypto-'+spotVenue:cn?'CN':'US')+'-watchlist.txt'
   a.href=URL.createObjectURL(new Blob([names.join('\n')],{type:'text/plain'}))
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 $('#wcImport').onchange=async e=>{
   const file=e.target.files[0];e.target.value=''
   if(!file)return
   if(file.size>100000)return status('文件过大，限 100 KB')
   const names=[...new Set((await file.text()).toUpperCase().split(/[\s,，;]+/).filter(Boolean))]
   const missing=names.filter(n=>symbol.test(n)&&!stocks.some(s=>s.name===n))
   if(!missing.length||missing.length>1000)return status('没有可添加代码或超过 1000 只')
   if(!confirm('新增 '+missing.length+' 只，跳过重复或无效代码 '+(names.length-missing.length)+' 只。仅追加到全部自选？'))return
   e.target.disabled=true
   try{
     await loadBatch(missing,n=>status('导入 '+n+' / '+missing.length))
     const added=missing.filter(n=>stocks.some(s=>s.name===n)).length
     status('已添加 '+added+' 只，未加载 '+(missing.length-added)+' 只')
     if(panel.open)refresh()
   }finally{e.target.disabled=false}
 }
 function syncMode(){
   panel.dataset.view=view
   for(const b of views.children)b.setAttribute('aria-pressed',String(b.dataset.view===view))
   $('#wcAlt').hidden=!grid()
   $('#wcLegend').textContent=view==='heat'?'等面积 · 涨跌幅绝对值越大，底色越深，10% 封顶':'折线按近 20 根日线区间涨跌着色'
 }
 for(const b of views.children)b.onclick=()=>{
   const i=rows.findIndex(r=>r.name===active)
   const y=Math.floor(i/across)*height
   const anchor=y>=scroll.scrollTop&&y<scroll.scrollTop+scroll.clientHeight-head.offsetHeight?i:Math.floor(scroll.scrollTop/height)*across
   view=b.dataset.view
   store('watchView',view)
   syncMode();geometry()
   scroll.scrollTo(0,Math.floor(anchor/across)*height)
   paint();scroll.focus({preventScroll:true})
 }
 for(const [key,label] of Object.entries(columns)){
   for(const dir of [-1,1])order.add(new Option(label+(dir===1?' ↑':' ↓'),key+':'+dir))
 }
 order.onchange=()=>{
   const [key,direction]=order.value.split(':')
   sort=key?[[key,Number(direction)]]:[]
   refresh(true)
 }
 metric.onchange=()=>paint()
 syncMode()
 function tile(line,row,i){
   line.style.left=(i%across)*100/across+'%'
   line.style.width=100/across+'%'
   const move=row[metric.value]
   const tone=move?contrast(move>0?up:down):'var(--subtle-ui)'
   const title=el('strong',row.title),price=el('span',format('price',row.price)+(view==='cards'?' · '+row.source:''))
   const delta=el('b',format(metric.value,move))
   title.title=row.title
   if(cn)actionBadge(title,row.item)
   delta.style.color=tone
   line.append(title,el('small',row.name+(view==='heat'?' · '+row.source:'')),price,delta)
   line.title=row.name+' · '+row.date+' · '+columns[metric.value]+' '+delta.textContent
   if(view==='heat'){
     const intensity=move?Math.round(8+Math.min(10,Math.abs(move))*3):4
     line.style.setProperty('--tile-accent',tone)
     delta.style.color='inherit'
     line.style.backgroundColor='color-mix(in srgb, '+tone+' '+intensity+'%, var(--panel-ui))'
   }else{
     const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
     svg.setAttribute('viewBox','0 0 240 56')
     svg.setAttribute('aria-hidden','true')
     daySpark(svg,row)
     line.append(svg)
   }
 }
 function buttons(){
   const count=selected.size
   $('#wcSelected').textContent='已选 '+count+' 只'
   all.disabled=!rows.length
   all.checked=!!rows.length&&rows.every(r=>selected.has(r.name))
   all.indeterminate=!all.checked&&rows.some(r=>selected.has(r.name))
   $('#wcBatch').disabled=$('#wcClear').disabled=$('#wcRemove').disabled=$('#wcAlert').disabled=!count
   $('#wcAdd').disabled=!count||!dest.value
   $('#wcMove').disabled=$('#wcAdd').disabled||!current()
   $('#wcRemove').textContent=current()?'移出当前分组':'从全部自选删除'
 }
 function format(k,v){
   if(typeof v==='string')return v
   if(!Number.isFinite(v))return '—'
   if(k==='volume'||k==='amount')return v>=1e8?(v/1e8).toFixed(2)+' 亿':v>=1e4?(v/1e4).toFixed(2)+' 万':v.toLocaleString()
   if(k==='move'||k==='five')return (v>0?'+':'')+v.toFixed(2)+'%'
   return v.toFixed(2)+(k==='turn'||k==='amplitude'?'%':k==='ratio'?'×':'')
 }
 function daySpark(svg,row){
   svg.replaceChildren()
   if(row.item.remote)observeDayTrend(svg,row.name,bars=>{
     if(bars.length<2){svg.replaceChildren();return}
     spark(svg,bars)
   })
 }
 function spark(svg,bars){
   const prices=bars.map(b=>b.c),last=bars.at(-1)
   const low=Math.min(...prices),high=Math.max(...prices)
   const line=document.createElementNS('http://www.w3.org/2000/svg','polyline')
   line.setAttribute('points',prices.map((p,i)=>[bars[i].fraction*236+2,high===low?28:52-48*(p-low)/(high-low)].join(',')).join(' '))
   line.setAttribute('fill','none');line.setAttribute('stroke-width','2')
   line.setAttribute('stroke',last.c===prices[0]?'currentColor':contrast(last.c>prices[0]?up:down))
   svg.replaceChildren(line)
 }
 function preview(){
   const row=rows.find(x=>x.name===active)
   const box=$('#wcPreview'),svg=box.querySelector('svg')
   box.hidden=!row
   if(!row){if(svg.dayTrend)observeDayTrend.release?.(svg);return}
   const last=row.item.data.at(-1)
   daySpark(svg,row)
   $('#wcInfo').replaceChildren(el('strong',row.title),el('span',row.name+' · '+row.source+' '+format('price',row.price)+'  '+format('move',row.move)))
   if(meta[row.name]?.note)$('#wcInfo').append(i18n.own(el('small',meta[row.name].note)))
   $('#wcFacts').textContent='日线 · '+row.date+'　开 '+fmt(last.o)+'　高 '+fmt(last.h)+'　低 '+fmt(last.l)+'　收 '+fmt(last.c)
 }
 function retire(line){
   const svg=line.querySelector('svg')
   if(svg?.dayTrend)observeDayTrend.release?.(svg)
   line.remove()
 }
 function clearWindow(){
   while(body.firstElementChild)retire(body.firstElementChild)
 }
 let firstPainted=-1,lastPainted=-1
 function paint(scrolling=false){
   if(!panel.open)return
   if(!scrolling)geometry()
   const pad=grid()?1:4
   const start=Math.max(0,Math.floor(scroll.scrollTop/height)-pad)*across
   const end=Math.min(rows.length,start+(Math.ceil(scroll.clientHeight/height)+2*pad+1)*across)
   if(scrolling&&start===firstPainted&&end===lastPainted)return
   // Retain overlapping rows and their trend observers on small scrolls.
   const keep=scrolling&&firstPainted>=0&&start<lastPainted&&end>firstPainted&&!(start<firstPainted&&end>lastPainted)
   const fragment=document.createDocumentFragment()
   for(let i=start;i<end;i++){
     if(keep&&i>=firstPainted&&i<lastPainted)continue
     const row=rows[i],line=el('div',''),box=el('input','')
     line.className=grid()?'wcTile':'wcLine';line.dataset.symbol=row.name;line.style.top=Math.floor(i/across)*height+'px'
     line.classList.toggle('wcActive',row.name===active)
     box.type='checkbox';box.checked=selected.has(row.name);box.setAttribute('aria-label','选择 '+row.name)
     box.onchange=()=>{if(box.checked)selected.add(row.name);else selected.delete(row.name);buttons()}
     line.append(box)
     if(meta[row.name]?.color)line.style.borderLeft='4px solid '+meta[row.name].color
     if(grid())tile(line,row,i)
     else for(const k of Object.keys(columns)){
       const cell=el('span',format(k,row[k]))
       cell.hidden=widths[k]===0
       cell.title=cell.textContent
       if(cn&&k==='title')actionBadge(cell,row.item)
       if(k==='price'){cell.append(el('small',row.source));cell.title=row.source+' '+cell.title}
       if((k==='move'||k==='five')&&row[k])cell.style.color=contrast(row[k]>0?up:down)
       const rule=highlights[k]
       if(rule?.limit&&Number.isFinite(row[k])&&Math.abs(row[k])>=rule.limit*(k==='amount'?1e8:1)){
         cell.style.color=contrast(rule.color);cell.style.fontWeight='bold'
       }
       line.append(cell)
     }
     line.onclick=e=>{
       if(e.target===box)return
       active=row.name
       body.querySelector('.wcActive')?.classList.remove('wcActive')
       line.classList.add('wcActive');preview();scroll.focus({preventScroll:true})
     }
     line.ondblclick=e=>{if(e.target!==box)openChart()}
     fragment.append(line)
   }
   if(keep){
     for(let i=firstPainted;i<start;i++)retire(body.firstElementChild)
     for(let i=lastPainted;i>end;i--)retire(body.lastElementChild)
     if(start<firstPainted)body.prepend(fragment)
     else body.append(fragment)
   }else{
     for(const svg of body.querySelectorAll('svg'))if(svg.dayTrend)observeDayTrend.release?.(svg)
     body.replaceChildren(fragment)
   }
   firstPainted=start;lastPainted=end
 }
 function openChart(){
   const item=stocks.find(s=>s.remote&&s.name===active)
   if(item){top=scroll.scrollTop;left=scroll.scrollLeft;panel.close();choose(item)}
 }
 const spellings=new WeakMap()
 let loadingPinyin=false
 function loadPinyin(){
   if(loadingPinyin||globalThis.pinyinPro)return
   loadingPinyin=true
   const script=document.createElement('script')
   script.src='/pinyin-pro.js'
   script.onload=()=>{if(panel.open&&search.value)refresh()}
   script.onerror=()=>{loadingPinyin=false;search.title='全拼加载失败，请重新打开自选股中心'}
   document.head.append(script)
 }
 function matchesSearch(s,term){
   if(!term||(s.name+' '+(initials?.get(s.name)||'')+' '+(s.title||'')+' '+(meta[s.name]?.note||'')).toUpperCase().includes(term))return true
   if(!cn||!s.title||!globalThis.pinyinPro||!/[A-Z]/.test(term))return false
   let entry=spellings.get(s)
   if(entry?.title!==s.title){
     const parts=pinyinPro.pinyin(s.title,{toneType:'none',type:'array'})
     entry={title:s.title,full:parts.join('').toUpperCase().replaceAll('Ü','V'),short:parts.map(p=>p[0]).join('').toUpperCase()}
     spellings.set(s,entry)
   }
   const key=term.replace(/\s/g,'').replaceAll('Ü','V')
   return entry.full.includes(key)||entry.short.includes(key)
 }
 function refresh(reset=false){
   panel.classList.toggle('wcShort',stocks.length<=5)
   const g=current(),term=search.value.trim().toUpperCase(),now=Date.now()
   rows=orderedStocks(stocks,g?g.names:lists.order,!!g).filter(s=>s.remote&&s.data?.length&&matchesMark(meta[s.name])&&
     matchesSearch(s,term)).map(s=>{
       const r=centerRow(s,ticks.get(s.name),now)
       if(meta[s.name]?.star)r.title='★ '+r.title
       return r
     })
   if(!sort.length)rows.sort((a,b)=>Number(!!meta[b.name]?.star)-Number(!!meta[a.name]?.star))
   if(sort.length)rows.sort((a,b)=>centerCompare(a,b,sort))
   if(!rows.some(r=>r.name===active))active=rows[0]?.name||''
   $('#wcCount').textContent=rows.length+' 只 · '+(globalThis.cryptoMarket?'虚拟货币':cn?'A 股':'美股')
   geometry()
   order.value=sort.length>1?'multi':sort.length?sort[0].join(':'):''
   if(reset)scroll.scrollTop=0
   for(const b of head.querySelectorAll('button')){
     const k=b.dataset.key,i=sort.findIndex(x=>x[0]===k)
     const suffix=i<0?'':(sort[i][1]>0?'↑':'↓')+(sort.length>1?i+1:'')
     b.querySelector('small').textContent=suffix
     b.title=columns[k]+suffix
   }
   preview();buttons();paint()
 }
 for(const [key,title] of Object.entries(columns)){
   const b=el('button',title)
   b.dataset.key=key
   b.onclick=e=>{
     const index=sort.findIndex(x=>x[0]===key),old=sort[index]?.[1]
     const next=old?-old:['title','name'].includes(key)?1:-1
     if(!e.shiftKey)sort=[[key,next]]
     else if(index<0)sort.push([key,next])
     else sort[index][1]=next
     refresh(true)
   }
   const grip=el('i','')
   grip.onpointerdown=e=>{
     e.preventDefault();e.stopPropagation()
     const x=e.clientX,start=b.offsetWidth
     grip.setPointerCapture(e.pointerId)
     grip.onpointermove=ev=>{widths[key]=Math.max(80,Math.min(400,start+ev.clientX-x));layoutColumns()}
     grip.onlostpointercapture=()=>{grip.onpointermove=null;store('wcWidths',widths)}
   }
   grip.onclick=e=>e.stopPropagation()
   b.append(el('small',''),grip);head.append(b)
 }
 function targets(){
   dest.replaceChildren(new Option('目标分组',''),...lists.groups.filter(g=>g!==current()).map(g=>i18n.own(new Option(g.name,g.name))))
 }
 function clear(){selected.clear();status('');refresh(true)}
 group.onchange=()=>{targets();clear()}
 markFilter.onchange=clear
 search.oninput=clear
 dest.onchange=buttons
 $('#wcClear').onclick=()=>{selected.clear();buttons();paint()}
 all.onchange=()=>{selected.clear();if(all.checked)for(const r of rows)selected.add(r.name);buttons();paint()}
 $('#wcReset').onclick=()=>{sort=[];refresh(true)}
 $('#wcChart').onclick=openChart
 scroll.onscroll=()=>{if(!panel.open)return;top=scroll.scrollTop;left=scroll.scrollLeft;if(frame==null)frame=requestAnimationFrame(()=>{frame=null;paint(true)})}
 scroll.onkeydown=e=>{
   if(e.target!==scroll||!rows.length)return
   if(e.key==='Enter'){e.preventDefault();e.stopPropagation();openChart();return}
   const step={ArrowUp:-across,ArrowDown:across,ArrowLeft:-1,ArrowRight:1}[e.key]
   if(!step||!grid()&&['ArrowLeft','ArrowRight'].includes(e.key))return
   e.preventDefault()
   const i=Math.min(rows.length-1,Math.max(0,rows.findIndex(r=>r.name===active)+step))
   active=rows[i].name
   const y=Math.floor(i/across)*height
   if(y<scroll.scrollTop)scroll.scrollTop=y
   if(y+height>scroll.scrollTop+scroll.clientHeight-head.offsetHeight)scroll.scrollTop=y+height-scroll.clientHeight+head.offsetHeight
   preview();paint()
 }
 $('#wcCreate').onclick=()=>{
   $('#manageGroups').click()
   editGroup.value=''
   fillGroup()
   for(const input of $('#members').querySelectorAll('input'))input.checked=selected.has(input.value)
   $('#groupName').focus()
 }
 $('#groupDialog').addEventListener('close',()=>{
   if(!panel.open)return
   const previous=group.value
   group.replaceChildren(new Option('全部自选',''),...lists.groups.map(g=>i18n.own(new Option(g.name,g.name))))
   group.value=lists.groups.some(g=>g.name===previous)?previous:''
   targets();refresh()
 })
 $('#wcAlert').onclick=()=>{
   const items=rows.filter(r=>selected.has(r.name)).map(r=>r.item)
   panel.close()
   if(!cn){deskTools.usScanAlerts(items);return}
   $('#alarmBtn').click()
   scopeSelect.value='manual'
   for(const input of picker.querySelectorAll('input'))input.checked=selected.has(input.value)
   targetSummary()
 }
 function batch(action){
   const from=current(),to=lists.groups.find(g=>g.name===dest.value),n=selected.size
   if(!n||action!=='remove'&&!to)return
   const deleting=action==='remove'&&!from
   const text=deleting?'从全部自选和所有分组删除 '+n+' 只股票？不会删除交易日志或预警。':
     action==='remove'?'从「'+from.name+'」移出 '+n+' 只股票？全部自选仍保留。':
     '将 '+n+' 只股票'+(action==='move'?'从「'+from.name+'」移动':'加入')+'到「'+to.name+'」？'
   if(!confirm(text))return
   const next=structuredClone(lists)
   for(const g of next.groups){
     if(deleting||action!=='add'&&g.name===from?.name)g.names=g.names.filter(name=>!selected.has(name))
     if(action!=='remove'&&g.name===to.name)g.names=[...new Set([...g.names,...selected])]
   }
   if(deleting)next.order=next.order.filter(name=>!selected.has(name))
   try{
     localStorage.setItem('wd5.lists',JSON.stringify(next))
     if(deleting){
       const names=savedNames.filter(name=>!selected.has(name))
       try{localStorage.setItem('watchdesk.v2',JSON.stringify(names))}
       catch(e){localStorage.setItem('wd5.lists',JSON.stringify(lists));throw e}
       savedNames=names
       for(let i=stocks.length-1;i>=0;i--)if(stocks[i].remote&&selected.has(stocks[i].name))stocks.splice(i,1)
       if(globalThis.cryptoMarket)globalThis.spotDesk?.remember(names)
       else if(!stocks.length)stocks.push(demoStock)
     }
   }catch{status('本地保存失败，请检查存储空间');return}
   Object.assign(lists,next)
   if(deleting&&!stocks.includes(stock)&&stocks.length)choose(stocks[0])
   else {renderList();if(deleting)subscribe()}
   clear();status('已处理 '+n+' 只')
 }
 for(const action of ['Add','Move','Remove'])$('#wc'+action).onclick=()=>batch(action.toLowerCase())
 $('#wcOpen').onclick=()=>{
   if(replay||panel.open)return
   const name=opened?group.value:lists.selected
   group.replaceChildren(new Option('全部自选',''),...lists.groups.map(g=>i18n.own(new Option(g.name,g.name))))
   group.value=lists.groups.some(g=>g.name===name)?name:''
   opened=true;targets();selected.clear();status('')
   if(cn)loadPinyin()
   if(cn&&!initials)api('initials?q=all').then(list=>{
     initials=new Map(list)
     if(panel.open&&search.value)refresh()
   }).catch(()=>{search.title='首字母目录不可用，使用本地名称匹配'})
   panel.showModal();layoutColumns();refresh();scroll.scrollTo(left,top);paint();scroll.focus({preventScroll:true})
   timer=setInterval(()=>{if(panel.open&&!document.hidden)refresh()},5000)
 }
 const maximize=$('#wcMax')
 maximize.onclick=()=>{
   const full=panel.dataset.max!=='true'
   panel.dataset.max=String(full)
   maximize.setAttribute('aria-pressed',String(full))
   maximize.title=full?'还原':'最大化'
   maximize.setAttribute('aria-label',maximize.title+'自选股中心')
 }
 $('#wcMatrix').onclick=()=>globalThis.deskWidgets?.matrix(panel.open?rows.filter(r=>!selected.size||selected.has(r.name)).map(r=>r.item):listItems())
 $('#wcClose').onclick=()=>panel.close()
 panel.addEventListener('close',()=>{
   clearInterval(timer);cancelAnimationFrame(frame);frame=null
   firstPainted=lastPainted=-1
   clearWindow();rows=[]
   const svg=$('#wcPreview svg')
   if(svg?.dayTrend)observeDayTrend.release?.(svg)
 })
 new ResizeObserver(()=>requestAnimationFrame(()=>{if(panel.open&&!Object.keys(widths).length)layoutColumns();paint()})).observe(scroll)
})()
function makeDraggable(button,item){
 if(item.remote&&!item.fromScan)button.draggable=true
}
// The list travels with its widget. Bind once, including after sort and restore.
const watchListNode=$('#list')
let draggingName=''
function finishWatchDrag(){
 watchListNode.querySelector('.row.dragging')?.classList.remove('dragging')
 draggingName=''
 watchListNode.querySelectorAll('.drop').forEach(x=>x.classList.remove('drop'))
}
watchListNode.addEventListener('click',e=>{
 const item=e.target.closest('.row')?.item
 if(item)item.fromScan?load(item.name):choose(item)
})
for(const type of ['dragstart','dragend','dragover','dragleave','drop']){
 watchListNode.addEventListener(type,e=>{
   if(type==='dragend')return finishWatchDrag()
   const button=e.target.closest('.row[draggable=true]')
   if(!button?.item)return
   if(type==='dragstart'){
     draggingName=button.item.name
     e.dataTransfer.setData('text/plain',button.item.name)
     e.dataTransfer.effectAllowed='move'
     button.classList.add('dragging')
     return
   }
   if(type==='dragleave')return button.classList.remove('drop')
   if(!draggingName||draggingName===button.item.name)return
   e.preventDefault()
   if(type==='dragover')return button.classList.add('drop')
   const group=currentGroup(),items=listItems().filter(x=>x.remote).map(s=>s.name)
   if(watchListNode.querySelector('.row.dragging')?.item.name!==draggingName)return finishWatchDrag()
   const moved=reorder(items,draggingName,button.item.name)
   const selected=new Set(items)
   if(group)group.names=moved.concat(group.names.filter(n=>!selected.has(n)))
   else lists.order=moved.concat(lists.order.filter(n=>!selected.has(n)))
   finishWatchDrag()
   store('lists',lists);renderList()
 })
}
groupSelect.onchange=()=>{
 lists.selected=groupSelect.value;if(dynamic&&lists.selected===dynamicName)populateDynamic();store('lists',lists);renderList()
}
function fillGroup(){
 const group=lists.groups.find(g=>g.name===editGroup.value)
 $('#groupName').value=group?.name||''
 $('#deleteGroup').disabled=!group
 $('#groupError').textContent=''
 const names=[...new Set([...stocks.filter(s=>s.remote).map(s=>s.name),...(group?.names||[])])]
 $('#members').replaceChildren(...names.map(name=>{
   const label=document.createElement('label'),box=document.createElement('input')
   const item=stocks.find(s=>s.name===name)
   const text=item?.title&&item.title!==name?item.title+' · '+name:name
   box.type='checkbox';box.value=name
   box.checked=group?group.names.includes(name):name===stock.name
   label.append(box,document.createTextNode(text));return label
 }))
}
editGroup.onchange=fillGroup
$('#manageGroups').onclick=()=>{
 editGroup.replaceChildren(new Option('＋ 新建分组',''),...lists.groups.map(g=>i18n.own(new Option(g.name,g.name))))
 editGroup.value=lists.selected
 fillGroup();$('#groupDialog').showModal()
}
function commitGroups(name){
 lists.selected=name
 store('lists',lists);syncFollowers();showGroups();renderList();$('#groupDialog').close()
}
$('#groupApply').onclick=()=>{
 const name=$('#groupName').value.trim(),source=editGroup.value
 if(!name||name==='全部自选'||name===dynamicName||(name!==source&&lists.groups.some(g=>g.name===name))){
   $('#groupError').textContent='请填写不重复的分组名称';return
 }
 const selected=[...document.querySelectorAll('#members input:checked')].map(el=>el.value)
 const group=lists.groups.find(g=>g.name===source)
 if(group){
   group.names=[...group.names.filter(n=>selected.includes(n)),...selected.filter(n=>!group.names.includes(n))]
   if(cn&&source!==name){
     for(const link of follows)if(link.group===source)link.group=name
     store('followGroups',follows)
   }
   group.name=name
 }else lists.groups.push({name,names:selected})
 commitGroups(name)
}
$('#deleteGroup').onclick=()=>{
 if(follows.some(l=>l.group===editGroup.value)){
   if(!confirm('删除分组会一并取消关联预警，继续吗？'))return
   for(let i=follows.length-1;i>=0;i--)if(follows[i].group===editGroup.value)follows.splice(i,1)
   store('followGroups',follows)
 }
 lists.groups=lists.groups.filter(g=>g.name!==editGroup.value)
 commitGroups('')
}
$('#groupCancel').onclick=()=>$('#groupDialog').close()
if($('#groupClose'))$('#groupClose').onclick=()=>$('#groupDialog').close()
if($('#themeClose'))$('#themeClose').onclick=()=>$('#appearance').close()
showGroups()

let anchorTime=read('anchorTime',false),linked=read('linked',true),sourceTile=null,zoomed=null
function showLink(){
 $('#linkTime').setAttribute('aria-pressed',String(linked))
 $('#linkTime').classList.toggle('on',linked)
 $('#linkTime').textContent=linked?'联动开':'联动关'
}
showLink()
$('#linkTime').onclick=()=>{linked=!linked;store('linked',linked);showLink();draw()}
function zoomBoard(el){
 if(layout.value==='1'||replay)el=null
 zoomed=el===zoomed?null:el
 boards.classList.toggle('zoomed',!!zoomed)
 for(const pane of [$('#plot'),...tiles.map(t=>t.el)])pane.classList.toggle('expanded',pane===zoomed)
 $('#restoreGrid').hidden=!zoomed
 hover=null;sourceTile=null
 requestAnimationFrame(()=>{resizeBoards();draw()})
}
$('#restoreGrid').onclick=()=>zoomBoard(null)
function redrawTiles(){
 if(!frame||replay||!tiles.length||document.hidden)return
 // Read layout once before changing any canvas or quote labels.
 const sizes=tiles.map(t=>[t.canvas.clientWidth,t.canvas.clientHeight])
 tiles.forEach((t,i)=>renderTile(t,...sizes[i]))
}
boards.addEventListener('pointerdown',e=>{
 const active=e.target.closest('.tile,#plot')
 if(active)for(const el of [$('#plot'),...tiles.map(t=>t.el)])el.classList.toggle('isActive',el===active)
})
function build(){
 zoomBoard(null)
 $('#plot').classList.add('isActive')
 $('#closeMulti').hidden=layout.value==='1'
 if(!ready)return
 for(const t of tiles)t.el.remove()
 tiles=[]
 boards.dataset.size=layout.value
 for(let i=0;i<Number(layout.value)-1;i++){
   const el=document.createElement('div')
   el.className='tile'
   el.innerHTML='<div class="tileHead"><select aria-label="对比图 '+(i+2)+'"></select><select class="tilePeriod" aria-label="对比周期 '+(i+2)+'"></select><span></span><button>设为主图</button><button class="tileX" aria-label="关闭对比图 '+(i+2)+'" title="关闭此图">×</button></div><canvas></canvas>'
   boards.append(el)
   const t={el,i,select:el.querySelector('select'),canvas:el.querySelector('canvas'),info:el.querySelector('span'),swap:el.querySelector('button')}
   tiles.push(t)
   t.select.onchange=()=>{
     const other=t.select.value==='@'?-1:companions.indexOf(t.select.value)
     if(other>=0&&other!==i)companions[other]=companions[i]
     if(t.select.value==='@'&&!independent[i])independent[i]=alternate(i,mode,stock.remote)
     companions[i]=t.select.value;syncTiles();draw()
   }
   t.swap.onclick=()=>{
     if(!t.item)return
     zoomBoard(null)
     const next=independent[i],previous=mode
     if(t.item!==stock){companions[i]=stock.name;choose(t.item)}
     if(next){
       independent[i]=previous;t.period.value=previous
       if(typeof next==='number')requestMinutes(next);else setPeriod(next)
     }
   }
   t.swap.title='设为主图'
   t.period=el.querySelector('.tilePeriod')
   t.period.replaceChildren(new Option('跟随主图',''),...periods.map(p=>new Option(tag(p),p)))
   t.period.value=independent[i]??''
   t.period.onchange=()=>{
     independent[i]=periods.find(p=>String(p)===t.period.value)??null
     t.offset=0;t.zoom=null;t.cache=null;t.cursor=null
     syncTiles();draw()
   }
   el.querySelector('.tileX').onclick=()=>removeTile(i)
   t.offset=0
   t.canvas.onpointerdown=e=>{
     if(anchorTime||!independent[i]||e.button!==0)return
     t.canvas.setPointerCapture(e.pointerId)
     t.drag={x:e.clientX,offset:t.offset}
   }
   t.canvas.onlostpointercapture=()=>t.drag=null
   t.canvas.ondblclick=e=>{if(e.shiftKey){t.offset=0;t.zoom=null;draw()}else zoomBoard(t.el)}
   t.canvas.title='双击放大或还原 · Shift + 双击重置缩放'
   t.canvas.onpointermove=e=>{
     const ratio=bound(e.offsetX/Math.max(1,t.canvas.clientWidth-56),0,.99999)
     if(independent[i]){
       if(t.drag&&t.total)t.offset=bound(t.drag.offset+Math.round((e.clientX-t.drag.x)/t.step),0,Math.max(0,t.total-t.length))
     }
     sourceTile=t;t.cursor=ratio;t.cursorY=e.offsetY
     const local=t.visible?.[Math.floor(ratio*t.visible.length)]
     const index=linked&&local&&frame?dashboard.matchTime(frame.data,mode,local.date):-1
     hover=index>=0?{x:frame.slotX(index),y:-1}:null
     scheduleDraw()
   }
   t.canvas.onpointerleave=()=>{sourceTile=null;t.cursor=null;hover=null;draw()}
   t.canvas.onwheel=e=>{
     e.preventDefault()
     if(independent[i]){
       t.zoom=bound(Math.round((t.zoom||count)*(e.deltaY>0?1.16:.86)),15,400);draw()
     }else cv.onwheel({preventDefault(){},offsetX:e.offsetX*width/Math.max(1,t.canvas.clientWidth-56),deltaY:e.deltaY})
   }

 }
 resizeBoards();syncTiles();draw()
}
function syncTiles(){
 if(!tiles.length&&!companions.includes(stock.name)){lastPrimary=stock.name;return}
 const available=stocks.filter(s=>s.remote&&s!==stock)
 const index=companions.indexOf(stock.name)
 if(index!==-1&&lastPrimary&&available.some(s=>s.name===lastPrimary))companions[index]=lastPrimary
 lastPrimary=stock.name
 if(!tiles.length)return
 // Keep the options alive while switching the primary in large lists.
 const symbols=stocks.filter(s=>s.remote).map(s=>s.name)
 const signature=symbols.join('|')
 const availableByName=new Map(available.map(s=>[s.name,s]))
 const used=new Set([stock.name])
 for(const t of tiles){
   let item=availableByName.get(companions[t.i])
   if(companions[t.i]!=='@'&&(!item||used.has(item.name)))item=available.find(s=>!used.has(s.name)&&!companions.slice(t.i+1,tiles.length).includes(s.name))||available.find(s=>!used.has(s.name))
   if(item){used.add(item.name);companions[t.i]=item.name}
   else {
     item=stock
     if(companions[t.i]!=='@'&&!independent[t.i])independent[t.i]=alternate(t.i,requestedPeriod||mode,stock.remote)
     companions[t.i]='@'
   }
   if(!item.remote&&tileMinutes(t))independent[t.i]='W'
   t.period.value=independent[t.i]??''
   t.period.options[0].textContent='跟随 · '+tag(mode)
   for(const opt of t.period.options)opt.disabled=!item.remote&&Number(opt.value)>0
   if(t.item!==item){t.item=item;t.cache=null;t.offset=0}
   if(signature!==t.signature){
     t.signature=signature
     t.options=new Map(symbols.map(name=>[name,new Option(name,name)]))
     t.select.replaceChildren(new Option(stock.name+' · 主图','@'),...t.options.values())
   }
   if(t.primary!==stock.name||t.primaryOption!==t.options.get(stock.name)){
     if(t.primaryOption)t.primaryOption.disabled=t.primaryOption.hidden=false
     t.primary=stock.name
     t.primaryOption=t.options.get(stock.name)
     if(t.primaryOption)t.primaryOption.disabled=t.primaryOption.hidden=true
     t.select.options[0].textContent=stock.name+' · 主图'
   }
   t.select.value=companions[t.i]
   t.select.title=companions[t.i]==='@'?'跟随主图股票 '+stock.name:item.title||item.name
   t.swap.disabled=!item||(item===stock&&!independent[t.i])
   const period=tilePeriod(t),snap=chartSnapshot(item,period)
   if(globalThis.cryptoMarket&&tileMinutes(t)){
     const key=flightKey(item,period)
     if(!document.hidden&&item.remote&&navigator.onLine&&!inFlight.has(key)&&(!snap||Date.now()-snap.fetched>(savingPower()?120000:45000))&&
       (t.retryKey!==key||Date.now()>t.retryAfter)){
       inFlight.add(key)
       globalThis.spotDesk.candles(item.name,period).catch(()=>{
         t.retryKey=key;t.retryAfter=Date.now()+30000
       }).finally(()=>{
         inFlight.delete(key)
         if(!document.hidden&&tiles.some(v=>v.item===item&&tilePeriod(v)===period)){invalidate(item);scheduleDraw()}
       })
     }
     continue
   }
   if(tileMinutes(t)&&!(item===stock&&minuteMode()&&(!globalThis.chinaMarket||period===mode))&&(!snap||Date.now()-snap.fetched>60000)&&!item.issue&&Date.now()-(item.cnFailure?.[period]||0)>30000)fetchBars(item,false,period)
 }
}
function renderTile(t,W,H){
 const c=t.canvas,g=c.getContext('2d'),d=devicePixelRatio
 if(!W||!H)return
 const item=t.item
 function clearTile(){
   resetChartSurface(c,g,W,H,d)
   t.info.style.color=''
   if(t.cache)t.cache.layer=null
 }
 if(!item){clearTile();t.info.textContent='搜索添加更多股票';return}
 const period=tilePeriod(t),solo=!!independent[t.i]
 if(globalThis.chinaMarket&&item.remote&&!item.index&&!tileMinutes(t)&&basis.value==='adj'&&!item.forward){
   clearTile();t.visible=[]
   if(t.failedForward===item.data){t.info.textContent='前复权不可用';return}
   t.info.textContent='加载前复权…'
   if(t.loadingForward!==item.data){
     const raw=t.loadingForward=item.data
     loadForward(item).catch(()=>{t.failedForward=raw}).finally(()=>{t.loadingForward=null;draw()})
   }
   return
 }
 const id=[period,withExtended,basis.value,item.fetched,chartSnapshot(item,period)?.fetched].join('/')
 if(!t.cache||t.cache.id!==id){
   const samples=globalThis.cryptoMarket&&tileMinutes(t)?chartSnapshot(item,period)?.data||[]:series(item,period,withExtended,item.remote&&basis.value==='adj'&&!tileMinutes(t))
   const bars=globalThis.chinaMarket&&tileMinutes(t)?market.minuteDisplay(samples,period).bars:samples
   const byDate=new Map(),indices=new Map()
   bars.forEach((r,i)=>{byDate.set(r.date,r);indices.set(r,i)})
   t.cache={id,bars,byDate,indices}
 }
 const cacheable=(hover||sourceTile)&&!drag&&!t.drag&&typeof OffscreenCanvas==='function'&&W*H*d*d<=2000000
 const key=cacheable&&[W,H,d,themeName,up,down,frame.start,end,solo,t.offset,t.zoom||count,anchorTime,frame.data.length,frame.data[0]?.date,frame.data.at(-1)?.date].join('/')
 const layer=t.cache.layer
 const reuse=cacheable&&layer?.key===key&&layer.rows===rows
 const data=reuse?layer.data:!solo?frame.data.map(r=>t.cache.byDate.get(r.date)):anchorTime?
   anchoredBars(t.cache.bars,t.zoom||count,frame.data.at(-1)?.date):tileRange(t.cache.bars,t.zoom||count,t.offset)
 t.visible=data
 const valid=reuse?layer.valid:data.filter(Boolean)
 if(!valid.length){clearTile();t.info.textContent=item.issue||(inFlight.has(flightKey(item,period))?'加载中…':item.cnFailure?.[period]?'分钟数据不可用':'此区间暂无数据');return}
 let hi=reuse?layer.hi:-Infinity,lo=reuse?layer.lo:Infinity
 if(!reuse)for(const r of valid){hi=Math.max(hi,r.h);lo=Math.min(lo,r.l)}
 const w=W-56,step=w/data.length,x=i=>(i+.5)*step,y=v=>14+(hi-v)/(hi-lo||1)*(H-54)
 t.total=t.cache.bars.length;t.length=data.length;t.step=step
 const stamp=sourceTile?sourceTile.visible?.[Math.floor(sourceTile.cursor*sourceTile.visible.length)]?.date:hover?frame.data[frame.cursor]?.date:null
 const cursor=sourceTile===t?Math.floor(t.cursor*data.length):linked?globalThis.dashboard?.matchTime(data,period,stamp)??-1:-1
 const point=cursor>=0?data[cursor]:valid.at(-1)
 const prev=point&&!point.placeholder?t.cache.bars[t.cache.indices.get(point)-1]?.c:null
 const delta=prev?(point.c/prev-1)*100:null
 const label=(point?fmt(point.c):'—')+(point?.placeholder?' · 自动补位':'')+(delta!=null?' '+(delta>0?'+':'')+fmt(delta)+'%':'')+(tileMinutes(t)&&(chartSnapshot(item,period)?.stale||item.issue)?' · 旧数据':'')
 const cursorY=sourceTile===t?t.cursorY:null
 if(reuse&&layer.cursor===cursor&&layer.cursorY===cursorY&&layer.label===label)return
 resetChartSurface(c,g,W,H,d)
 if(t.info.textContent!==label)t.info.textContent=label
 t.info.title=item.name+' · '+tag(period)+' · 相对前一根收盘价 · '+t.info.textContent
 t.info.style.color=delta==null?'':contrast(delta>=0?up:down)
 g.font='11px Consolas, monospace'
 let surface=g
 function line(a,b,u,v,color){
   surface.strokeStyle=themeColor(color);surface.beginPath()
   surface.moveTo(a,b);surface.lineTo(u,v);surface.stroke()
 }
 if(!reuse){
   t.cache.layer=null
   if(cacheable){
     const canvas=layer?.canvas.width===c.width&&layer.canvas.height===c.height?layer.canvas:new OffscreenCanvas(c.width,c.height)
     surface=canvas.getContext('2d')||g
     if(surface!==g){
       surface.setTransform(d,0,0,d,0,0);surface.clearRect(0,0,W,H)
       surface.font=g.font
       t.cache.layer={key,rows,canvas,data,valid,hi,lo}
     }
   }
   for(let i=0;i<5;i++){
     const v=lo+(hi-lo)*i/4
     line(0,y(v),w,y(v),'#202c3e');surface.fillStyle=themeColor('#91a1b7');surface.fillText(fmt(v),w+4,y(v)+4)
   }
   if(globalThis.chinaMarket&&tileMinutes(t))drawSessionAxis(surface,data,step,w,H-24)
   data.forEach((r,i)=>{
     if(!r)return
     const col=r.c>=r.o?up:down,b=Math.max(1,step*.65)
     if(r.placeholder){
       surface.fillStyle=themeName==='light'?'#8498af':'#788da7'
       surface.fillRect(x(i)-b/2,Math.round(y(r.c)),b,1)
       return
     }
     if(r.session&&r.session!=='regular'){surface.fillStyle=r.session==='pre'?'#617de61c':'#ac77ee20';surface.fillRect(i*step,0,step+.2,H-28)}
     line(x(i),y(r.h),x(i),y(r.l),col)
     surface.fillStyle=col;surface.fillRect(x(i)-b/2,Math.min(y(r.o),y(r.c)),b,Math.max(1,Math.abs(y(r.o)-y(r.c))))
   })
 }
 surface=g
 if(t.cache.layer){
   Object.assign(t.cache.layer,{cursor,cursorY,label})
   g.save();g.setTransform(1,0,0,1,0,0);g.drawImage(t.cache.layer.canvas,0,0);g.restore()
 }
 if(cursor>=0){g.setLineDash([3,3]);line(x(cursor),0,x(cursor),H-24,'#9cb4d0');if(point){const py=sourceTile===t?t.cursorY:y(point.c);line(0,py,w,py,'#9cb4d0')}}
 g.fillStyle=themeColor('#91a1b7');g.fillText(cursor>=0?(point?.date||'—'):valid[0].date+'  —  '+valid.at(-1).date,8,H-9)
}
layout.onchange=build
$('#closeMulti').hidden=layout.value==='1'


const rules=read('rules',[]),historyLog=read('alarms',[])
const kind=$('#kind'),panel=$('#alarmDialog')
const priceRule=r=>r.kind==='above'||r.kind==='below'
const cn=!!globalThis.chinaMarket
const follows=cn?read('followGroups',[]):[]
let followWarnings=new Map()
function syncFollowers(){
 if(!cn||(!follows.length&&!rules.some(r=>r.follow)))return
 const loaded=new Set(stocks.filter(s=>s.remote).map(s=>s.name))
 const next=reconcileAlerts(rules,follows,lists.groups,loaded,ticks,Date.now())
 followWarnings=next.warnings
 if(next.rules.length===rules.length&&next.rules.every((r,i)=>rules[i]===r))return
 rules.splice(0,rules.length,...next.rules)
 saveRules()
 if(panel.open)renderAlarms()
}
function showFollows(){
 const box=$('#followList')
 box.hidden=!follows.length||$('#ruleList').hidden
 if(box.hidden)return
 box.replaceChildren(...follows.map(link=>{
   const row=document.createElement('div'),label=document.createElement('span'),stop=document.createElement('button')
   label.textContent='跟随「'+link.group+'」 · '+rules.filter(r=>r.follow===link.id).length+' 条 · '+description(link.templates[0]).trim()+' '+(followWarnings.get(link.id)||'')
   stop.textContent='取消跟随'
   stop.onclick=()=>{
     if(!confirm('取消跟随并删除该组关联预警？手动创建的预警将保留。'))return
     follows.splice(follows.indexOf(link),1);store('followGroups',follows);syncFollowers();renderAlarms()
   }
   row.append(label,stop);return row
 }))
}
const periodBox=$('#cnAlarmPeriods'),snapshotChoice=$('#cnPriceMode')
const checks=cnPeriods.map(period=>{
 const label=document.createElement('label'),box=document.createElement('input')
 box.type='checkbox';box.value=period
 label.append(box,tag(period));periodBox.append(label)
 return box
})
if(cn){
 kind.value='gold'
 $('#level').placeholder='目标价 CNY'
}
const scopeSelect=$('#alarmScope'),picker=$('#alarmPicker'),searchAlarm=$('#alarmSearch')
let candidates=[],scopeGroup=[],origin=null,usBatch=null
function resetTargets(){
 origin=stock
 candidates=stocks.filter(s=>s.remote)
 scopeGroup=listItems().filter(s=>s.remote)
 scopeSelect.options[0].text=[stock.title,stock.name].filter(Boolean).join(' · ')
 i18n.own(scopeSelect.options[1]).text=i18n.t('当前分组')+' · '+(currentGroup()?.name||i18n.t('全部自选'))+'（'+scopeGroup.length+'）'
 scopeSelect.options[2].text='全部自选（'+candidates.length+'）'
 scopeSelect.value='one';$('#followGroup').checked=false;$('#followChoice').hidden=true
 searchAlarm.value=''
 picker.replaceChildren(...candidates.map(s=>{
   const label=document.createElement('label'),input=document.createElement('input')
   input.type='checkbox';input.value=s.name;input.checked=s===stock
   const text=document.createElement('span')
   text.textContent=[s.title,s.name].filter(Boolean).join(' · ')
   label.append(input,text)
   return label
 }))
}
function targetNames(){
 switch(scopeSelect.value){
   case 'manual':return [...picker.querySelectorAll(':checked')].map(box=>box.value)
   case 'group':return scopeGroup.map(s=>s.name)
   case 'all':return candidates.map(s=>s.name)
   default:return origin?.remote?[origin.name]:[]
 }
}
const smartType=$('#smartType'),smartPeriods=$('#smartPeriods')
for(const p of cnPeriods){
 const label=document.createElement('label'),box=document.createElement('input')
 box.type='checkbox';box.value=p;box.checked=p===15
 label.append(box,tag(p));smartPeriods.append(label)
}
let lineChoices=[]
function smartForm(){
 const type=smartType.value,line=type==='line'
 $('#alarmError').textContent=''
 $('#smartDirection').hidden=type!=='combo'
 $('#smartTests').hidden=type==='high'
 $('#highOptions').hidden=type!=='high'&&!(type==='combo'&&$('#smartTests [value=high]').checked)
 $('#smartTests').classList.toggle('volumeOnly',type==='volume')
 $('#smartCombo').hidden=!['combo','volume','high'].includes(type)
 $('#smartRapid').hidden=type!=='rapid'
 $('#smartLine').hidden=!line
 $('#alarmTargets').hidden=line
 if(line){
   scopeSelect.value='one'
   lineChoices=(minuteMode()?withExtended:basis.value!=='close')?[]:
     (sketches[key()]||[]).filter(x=>['flat','trend','ray'].includes(x.tool))
   $('#smartDrawing').replaceChildren(...lineChoices.map((x,i)=>new Option(
     (x.tool==='flat'?i18n.t('水平线'):i18n.t('趋势线'))+' '+x.a.date+' @ '+x.a.price+
     (x.tool==='flat'?'':' → '+x.b.date+' @ '+x.b.price),i)))
 }
 $('#ruleHint').textContent=line?'请在当前不复权、常规时段图上画线。联动编辑后重建基准，取消联动则固定锚点。趋势线按 K 线延伸。':
 type==='rapid'?'按最近 60 秒内最早与最新报价计算，首笔仅建立基准。':
 '每个选中周期均需满足全部条件。首次只建立基准，未收盘信号可能变化。'
 targetSummary()
}
smartType.onchange=smartForm
$('#smartTests [value=high]').onchange=smartForm
function lineTitle(c){
 const {a,b,tool}=c.line
 return tag(c.period)+' · '+(c.link?'联动画线':'固定画线')+' · '+a.date+' @ '+a.price+
   (tool==='flat'?'':' → '+b.date+' @ '+b.price)+' ±'+c.threshold+'%'
}
function addSmart(){
 const type=smartType.value,names=targetNames()
 if(!names.length||replay)throw Error('请选择至少一只联网自选股')
 const c={type}
 let title
 if(['combo','volume','high'].includes(type)){
   c.type='combo'
   c.tests=type==='high'?['high']:type==='volume'?['volume']:Array.from($('#smartTests').querySelectorAll(':checked'),x=>x.value)
   c.periods=cnPeriods.filter((p,i)=>smartPeriods.querySelectorAll('input')[i].checked)
   if(!c.tests.length||!c.periods.length)throw Error('请选择指标和周期')
   c.down=c.tests.some(k=>['ma','macd','rsi'].includes(k))&&$('#smartDirection').value==='down'
   c.confirm=$('#smartConfirm').checked
   const range=$('#highWindow').value
   if(c.tests.includes('high')&&range!=='20')c.highWindow=range==='all'?range:Number(range)
   if(c.tests.includes('volume')){
     c.factor=$('#smartFactor').valueAsNumber
     if(!(c.factor>1))throw Error('放量倍数必须大于 1')
   }
   title=c.periods.map(p=>tag(p)).join('+')+' · '+c.tests.map(k=>k==='volume'?'突然放量 ×'+c.factor:k==='high'?'突破新高'+' · '+i18n.source($('#highWindow').selectedOptions[0]):k.toUpperCase()+(c.down?'↓':'↑')).join(' + ')+(c.confirm?' · 收盘确认':' · 最新')
 }else{
   const line=type==='line'
   c.threshold=$(line?'#smartTolerance':'#smartMove').valueAsNumber
   if(!(c.threshold>=0&&c.threshold<=100)||!line&&!c.threshold)throw Error('请检查百分比')
   title='急涨急跌 · 60s ±'+c.threshold+'%'
   if(line){
     const shape=lineChoices[$('#smartDrawing').value]
     if(!shape||origin!==stock)throw Error('请先选择当前图表的画线')
     c.period=mode
     c.line=structuredClone({tool:shape.tool,a:shape.a,b:shape.b})
     linePrice(c.line,rows)
     if($('#followDrawing').checked){
       assignLineIds()
       localStorage.setItem('wd5.drawings',JSON.stringify(sketches))
       c.link={key:key(),id:shape.alertId}
     }
     title=lineTitle(c)
   }
 }
 const added=names.filter(name=>!rules.some(r=>r.name===name&&r.kind==='smart'&&JSON.stringify(r.smart)===JSON.stringify(c)))
   .map(name=>({...alertSettings(),name,kind:'smart',smart:c,title,active:true}))
 if(!added.length)throw Error('所选预警均已存在')
 const next=[...added,...rules]
 if(next.length>(cn?cnRuleMax:30)||new Set(next.map(x=>x.name)).size>30)throw Error('超出预警上限，请减少选择')
 localStorage.setItem('wd5.rules',JSON.stringify(next))
 rules.unshift(...added);saveRules(true);renderAlarms();syncMonitoring()
 if(cn)queueSnapshot()
 else subscribe()
 $('#alarmError').textContent='智能盯盘 +'+added.length
}
function targetSummary(){
 if(kind.value==='smart'){
   const n=targetNames().length
   $('#alarmManual').hidden=scopeSelect.value!=='manual'
   $('#followChoice').hidden=true;$('#followGroup').checked=false
   $('#alarmCount').textContent=n+' / 30'
   $('#addAlarm').disabled=!n||n>30
   return
 }
 if(!cn||!origin)return
 const names=targetNames(),price=priceRule({kind:kind.value})
 const live=price&&snapshotChoice.value==='tick'
 const n=live?1:checks.filter(box=>box.checked).length
 $('#alarmManual').hidden=scopeSelect.value!=='manual'
 $('#followChoice').hidden=scopeSelect.value!=='group'||!currentGroup()
 if($('#followChoice').hidden)$('#followGroup').checked=false
 $('#alarmContext').textContent=scopeSelect.value==='one'?[origin.title,origin.name,'北京时间'].filter(Boolean).join(' · '):'仅包含打开时已加载的自选 · 不随分组变动'
 if($('#followGroup').checked)$('#alarmContext').textContent='跟随「'+currentGroup().name+'」 · 每 5 秒同步已加载成员'
 $('#alarmCount').textContent=names.length+' 个品种 × '+n+(live?' 个快照条件':' 个周期')+' · 最多新增 '+names.length*n+' 条'+(price&&names.length>1?' · 共用同一目标价':'')
 if(names.length>cnSymbolMax)$('#alarmCount').textContent+=' · 最多 30 个品种，请改为手动多选'
 $('#addAlarm').disabled=!names.length||!n||names.length>cnSymbolMax
}
searchAlarm.oninput=()=>{
 const q=searchAlarm.value.toUpperCase().replace(/\s/g,'')
 for(const label of picker.children)label.hidden=!i18n.source(label).toUpperCase().replace(/\s/g,'').includes(q)
}
function markTargets(checked){
 for(const label of picker.children)if(!label.hidden)label.querySelector('input').checked=checked
 targetSummary()
}
$('#alarmAll').onclick=()=>markTargets(true)
$('#alarmNone').onclick=()=>markTargets(false)
$('#followGroup').onchange=scopeSelect.onchange=picker.onchange=periodBox.onchange=targetSummary
const runtime=new WeakMap()
const pendingCN=new Set()
let generationCN=0
function resetCN(r){
 delete r.previous;delete r.error
 runtime.set(r,{})
}
function stateCN(r){
 if(!runtime.has(r))runtime.set(r,{})
 return runtime.get(r)
}
function activeCN(r){
 return !r.missing&&r.active&&rules.includes(r)&&stocks.some(s=>s.remote&&s.name===r.name)&&!replay
}
function livePrices(){
 return [...new Set(rules.filter(r=>!r.period&&(priceRule(r)||r.smart&&r.smart.type!=='combo')&&activeCN(r)).map(r=>r.name))]
}
function cnTick(tick){
 if(cn)smartQuote(tick)
 if(!cn||replay||!freshAlertQuote(tick))return
 for(const r of rules){
   if(!r.active||r.period||!priceRule(r)||tick.name!==r.name)continue
   const s=stateCN(r)
   if(s.time&&s.time>=tick.time)continue
   s.time=tick.time
   if(evaluateRule(r,tick.price))fire(r,'快照 '+fmt(tick.price),[],tick)
 }
}
async function monitorCN(force=false){
 if(!cn||replay||!online||pendingCN.size)return
 const trading=cnTradingWindow()
 const now=Date.now(),names=new Set(stocks.filter(i=>i.remote).map(i=>i.name))
 const tasks=cnTasks(rules,names).filter(t=>!pendingCN.has(t.key)&&t.rules.some(r=>{
   const s=stateCN(r)
   if(!s.attempt)return true
   if(force)return true
   if(!trading&&!s.trading){
     // Post-close snapshots can arrive after the standard quote loop stops.
     const local=new Date(now+8*3600000)
     return r.kind==='formula'&&/\b(DARKFLOW|LIGHTFLOW)\b/i.test(r.source)&&
       local.getUTCDay()>=1&&local.getUTCDay()<=5&&local.getUTCHours()>=15&&local.getUTCHours()<21&&now-s.attempt>=600000
   }
   return now-s.attempt>=(t.scale?15000:60000)
 }))
 if(!tasks.length)return
 const epoch=generationCN
 for(const t of tasks)pendingCN.add(t.key)
 async function worker(){
   while(tasks.length){
     const t=tasks.shift()
     const current=t.rules.map(r=>[r,stateCN(r)])
     const valid=(r,s)=>epoch===generationCN&&activeCN(r)&&s===stateCN(r)
     try{
       if(!current.some(([r,s])=>valid(r,s)))continue
       for(const [,s] of current){s.attempt=Date.now();s.trading=trading}
       const snap=await matrixRequest({name:t.name},t.scale,false)
       if(snap.name!==t.name)throw Error('行情代码不匹配')
       for(const [r,s] of current){
         if(!valid(r,s))continue
         try{
           const bars=alertBars(snap,r.period)
           if(r.kind==='formula'&&(tdx.referenceTables(r.source).size||/\bINBLOCK\b/i.test(r.source))){
             await prepareReferences({...snap,remote:true},bars,r.source)
             if(!valid(r,s))continue
           }
           if(r.kind==='formula'&&/\b(DARKFLOW|LIGHTFLOW)\b/i.test(r.source)){
             if(r.period!=='D')throw Error('明暗资金仅支持日线')
             await globalThis.prepareFlow(t.name,bars,r.source)
             if(!valid(r,s))continue
             if(!bars.at(r.confirm?-2:-1)?.tdxFlow)throw Error('等待对应交易日的盘后资金快照')
           }
           const hit=evaluateCN(r,bars)
           s.checked=Date.now();r.error=''
           if(hit)fire(r,hit,[{period:r.period,bar:bars.at((r.config?.confirm||r.confirm)?-2:-1),provider:snap.provider}])
         }catch(e){r.error=e.message}
       }
     }catch(e){
       for(const [r,s] of current)if(valid(r,s))r.error=e.message
     }finally{pendingCN.delete(t.key)}
   }
 }
 await Promise.all([worker(),worker(),worker()])
 if(panel.open&&epoch===generationCN)renderAlarms()
}
function description(r){
 if(r.kind==='smart')return r.name+' · '+r.title
 if(priceRule(r))return r.name+(cn?' · '+(r.period?tag(r.period):'快照'):'')+(r.kind==='above'?' 上穿 ':' 下穿 ')+r.level+(r.confirm?' · 收盘确认':'')
 return r.name+' · '+tag(r.period)+(r.extended?' 含盘前后':'')+' · '+r.title
}
function alarmForm(){
 const type=kind.value,price=priceRule({kind:type})
 $('#level').hidden=!price
 const linked=type==='linked'
 $('#linkedOptions').hidden=!linked
 $('#alarmSide').hidden=!linked&&type!=='engine'
 $('#alertPeriods').hidden=type==='smart'||price||type==='formula'||type==='engine'||linked
 $('#condition').hidden=type!=='formula'
 $('#smartOptions').hidden=type!=='smart'
 if(type==='smart'){
   if(!cn&&origin!==stock)resetTargets()
   $('#cnAlarmOptions').hidden=true
   $('#alarmCount').hidden=false
   smartForm();return
 }
 if(!cn&&!usBatch){
   $('#alarmTargets').hidden=$('#alarmCount').hidden=true
   $('#addAlarm').disabled=!stock.remote
 }
 if(cn){
   $('#alarmTargets').hidden=false
   targetSummary()
   const tick=price&&snapshotChoice.value==='tick'
   $('#cnAlarmOptions').hidden=false
   $('#cnPriceChoice').hidden=!price
   periodBox.hidden=tick
   $('#cnConfirmRow').hidden=tick||linked||type==='engine'
   $('#ruleHint').textContent=tick?'以相邻腾讯快照判断穿越，首笔仅建立基准。':(type==='engine'?signals.title(signals.snapshot())+(signals.snapshot().confirm?' · 收盘确认。':' · 含末根。'):'')+'每个周期独立提醒。使用不复权行情，首次只建立基准。分钟线约每 15 秒、日周月线约每分钟检查，末根可能变化。'
   return
 }
 $('#ruleHint').textContent=linked?'独立监测 A 与 B 的穿越。使用当前周期、时段与复权方式，首次数据仅作基准。':type==='engine'?signals.title(signals.snapshot())+' · 保存创建时的周期和规则，后续修改不影响此预警。':price?'以连续收到的推送价判断穿越，包含盘前和盘后。第一笔报价作为基准。':
 '按当前周期和时段计算，条件从假变真时提醒。使用未额外复权的行情，未收盘信号可能变化。'
}
kind.onchange=snapshotChoice.onchange=alarmForm
const alertWatchers=new Set()
function notifyAlertWatchers(){for(const fn of alertWatchers)try{fn()}catch{}}
function saveRules(saved=false){
 if(!saved)store('rules',rules)
 const active=rules.filter(r=>r.active).length+(globalThis.positionRisk?.active().length||0)+(globalThis.planAlerts?.active().length||0)
 $('#alarmLabel').textContent='预警'+(active?' · '+active:'')
 $('#alarmBtn').classList.toggle('monitoring',active>0)
 $('#alarmBtn').title=active?'已启用 '+active+' 条预警':'预警中心 · 暂无已启用规则'
 notifyAlertWatchers()
}
const desktop=desktopAlerts(window,read('notifications',{enabled:false,details:false}),v=>store('notifications',v),s=>{
 for(const prefix of ['desktop','pref']){
   const btn=$('#'+prefix+'Toggle')
   btn.disabled=s.disabled
   btn.textContent=s.busy?'授权中…':s.active?'关闭通知':s.enabled?'停用通知':'开启通知'
   btn.setAttribute('aria-pressed',String(s.active))
   $('#'+prefix+'Hint').textContent=s.hint
   $('#'+prefix+'Details').checked=s.details
   $('#'+prefix+'Options').hidden=!s.active
 }
 if(!s.active&&!s.busy){$('#mxNotify').checked=false;$('#pulseNotify').checked=false;$('#pulsePermission').textContent=''}
})
for(const prefix of ['desktop','pref']){
 $('#'+prefix+'Toggle').onclick=desktop.toggle
 $('#'+prefix+'Details').onchange=e=>desktop.details(e.target.checked)
}
$('#preferencesOpen').addEventListener('click',()=>desktop.sync())
window.addEventListener('focus',()=>{if(panel.open||$('#preferences').open)desktop.sync()})
let popupTimer
function showAlarm(text){
 const popup=$('#alertPopup')
 $('#alertPopup span').textContent=text
 popup.hidden=false
 clearTimeout(popupTimer);popupTimer=setTimeout(()=>popup.hidden=true,15000)
 if(panel.open)$('#alarmError').textContent=text
}
$('#alertPopup button').onclick=()=>$('#alertPopup').hidden=true
$('#alertPopup .openMessage').onclick=()=>{
 openInbox()
 if(panel.open)$('#alertPopup').hidden=true
}
const followups=read('alertReturns',{})
const monitorBook=read('monitorDays',{})
let unread=Math.max(0,Math.min(historyLog.length,Number(read('inboxUnread',0))||0))
function showUnread(){
 $('#inboxCount').textContent=unread?' · '+unread:''
 $('#alarmBtn').classList.toggle('hasUnread',unread>0)
}
showUnread()
function addMessage(entry){
 historyLog.unshift(entry)
 historyLog.length=Math.min(30,historyLog.length)
 unread=Math.min(historyLog.length,unread+1)
 store('alarms',historyLog);store('inboxUnread',unread);showUnread()
}
function openInbox(){
 if(document.querySelector('dialog[open]:not(#alarmDialog)')||!rows?.length)return
 if(!panel.open)$('#alarmBtn').click()
 if(panel.open)alarmView('historyList')
}
if(window.watchDeskNativeNotifications)window.chrome?.webview?.addEventListener('message',e=>{
 if(e.data==='watchdesk-open-inbox')openInbox()
})
function inboxSummary(){
 const box=reportNode('div','')
 box.className='inboxSummary'
 const day=etStamp(Date.now()).slice(0,10)
 const active=rules.filter(r=>r.active)
 const totalActive=active.length+(globalThis.positionRisk?.active().length||0)+(globalThis.planAlerts?.active().length||0)
 const last=Object.keys(monitorBook).filter(d=>d<day&&monitorBook[d].closed).sort().at(-1)
 const prev=last&&monitorBook[last]
 const line=reportNode('strong',i18n.t(globalThis.cryptoMarket?'今日简报':'盘前简报')+' · '+day+' · '+(globalThis.cryptoMarket?'Crypto-'+spotVenue:cn?'CN':'US'))
 const hints=reportNode('span',[
   i18n.t('启用规则')+' '+totalActive,
   i18n.t('冷却中')+' '+active.filter(r=>r.nextAlert>Date.now()).length,
   i18n.t('今日触发')+' '+(monitorBook[day]?.total||0)
 ].join(' · '))
 box.append(line,hints)
 if(prev)box.append(reportNode('span',last+' · '+i18n.t(globalThis.cryptoMarket?'上次触发次数':'上次收盘触发')+' '+prev.total+' · '+Object.keys(prev.symbols).slice(0,5).join(' ')))
 const mark=reportNode('button',i18n.t('全部已读'))
 mark.disabled=!unread
 mark.onclick=()=>{
   unread=0;store('inboxUnread',0);showUnread()
   for(const el of $('#historyList').querySelectorAll('.unreadMessage'))el.classList.remove('unreadMessage')
   mark.disabled=true
 }
 const reports=reportNode('button',i18n.t('盯盘报告'))
 reports.onclick=()=>alarmView('monitorReports')
 box.append(mark,reports)
 return box
}
function updateReports(){
 const stamp=etStamp(Date.now()),day=stamp.slice(0,10)
 let dirty=false
 if(!replay&&rules.some(r=>r.active)&&!monitorBook[day]&&stocks.some(item=>item.remote&&
    (item.data?.at(-1)?.date===day||freshAlertQuote(ticks.get(item.name))))){
   recordMonitorDay(monitorBook,day)
   dirty=true
 }
 const d=monitorBook[day]
 if(!cn&&d&&!d.closed){
   for(const item of stocks){
     const session=item.minutes?.periods?.find(p=>p.session==='regular'&&etStamp(p.end*1000).slice(0,10)===day)
     if(!session)continue
     const close=etStamp(session.end*1000).slice(11,16)
     if(close>= '13:00'&&close<='16:00'&&close!==d.close){d.close=close;dirty=true}
     break
   }
 }
 if(finalizeReports(monitorBook,stamp,cn,!!globalThis.cryptoMarket)||dirty){
   store('monitorDays',monitorBook)
   if(panel.open)paintReports()
 }
}
function reportNode(tag,text){
 const el=document.createElement(tag)
 el.textContent=text
 return el
}
function snapshotView(snapshot){
 const el=document.createElement('details'),q=snapshot.quote
 el.append(reportNode('summary','行情快照'))
 const value=x=>Number.isFinite(x)?x:'—'
 if(q){
   el.append(reportNode('p',[etStamp(q.time),q.provider,'@ '+q.price,q.prev>0?((q.price/q.prev-1)*100).toFixed(2)+'%':'—'].filter(Boolean).join(' · ')))
   el.append(reportNode('p','昨收 '+value(q.prev)+' · O / H / L / V '+[q.open,q.high,q.low,q.volume].map(value).join(' / ')))
 }
 for(const b of snapshot.bars){
   el.append(reportNode('p',[tag(b.period),b.date,b.provider,'OHLCV '+[b.o,b.h,b.l,b.c,b.v].map(value).join(' / ')].filter(Boolean).join(' · ')))
 }
 if(!q&&!snapshot.bars.length)el.append(reportNode('p','触发时无有效行情'))
 return el
}
function chartLinks(row,event){
 const snap=event.snapshot
 if(!snap)return
 const targets=snap.bars?.length?snap.bars:snap.quote?[{period:1,date:etStamp(snap.quote.time)},{period:'D',date:etStamp(snap.quote.time).slice(0,10)}]:[]
 if(!targets.length)return
 const links=document.createElement('span'),hint=reportNode('small','')
 hint.setAttribute('role','status')
 links.className='alertReplay'
 for(const {period,date} of targets){
   if(![1,5,15,30,60,'D','W','M'].includes(period)||typeof date!=='string')continue
   const btn=reportNode('button',i18n.t('回看 K 线')+' · '+i18n.t(tag(period)))
   btn.type='button'
   btn.onclick=async()=>{
     const item=stocks.find(s=>s.name===event.name&&s.remote)
     if(!item||replay){hint.textContent=replay?'请先退出历史回放':'请先将该股票加入自选';return}
     const minute=typeof period==='number'
     const locate=series=>minute?series.findIndex(b=>b.date.slice(0,16)===date.slice(0,16)):dashboard.matchTime(series,period,date)
     if(!minute&&locate(market.aggregate(item.data,period))<0){hint.textContent='已加载行情不含触发时间';return}
     btn.disabled=true
     try{
       if(minute){
         let missing=false
         const result=await requestMinutes(period,false,false,item,series=>{
           missing=locate(series)<0
           return !missing&&panel.open&&btn.isConnected&&!btn.closest('[hidden]')
         })
         if(result===undefined||!panel.open){hint.textContent=missing?'已加载行情不含触发时间':'未能载入触发周期';return}
       }else{setPeriod(period);choose(item)}
       if(stock!==item||mode!==period||replay)return
       const index=locate(rows)
       if(index<0){hint.textContent='已加载行情不含触发时间';return}
       panel.close()
       if(matchMedia('(max-width:720px)').matches)document.querySelector('[data-mobtab="chart"]')?.click()
       dashboard.locateSignal({index,stamp:rows[index].date,pane:'main'})
     }finally{btn.disabled=false}
   }
   links.append(btn)
 }
 links.append(hint);row.append(links)
}
function paintReports(){
 const box=$('#monitorReports')
 if(box.hidden)return
 const dates=Object.keys(monitorBook).filter(day=>monitorBook[day].closed).sort().reverse()
 const picker=$('#reportDay'),prev=picker.value
 picker.replaceChildren(...dates.map(day=>new Option(day,day)))
 if(dates.includes(prev))picker.value=prev
 picker.hidden=!dates.length
 const d=monitorBook[picker.value],body=$('#reportBody')
 body.replaceChildren()
 if(!d){body.textContent=globalThis.cryptoMarket?'按 UTC 自然日汇总，次日可查看。':'暂无收盘报告，收盘后自动汇总本机记录。';return}
 const summary=map=>Object.entries(map).sort((a,b)=>b[1]-a[1]).map(([k,n])=>k+' × '+n).join(' · ')
 body.append(reportNode('strong',(globalThis.cryptoMarket?'UTC':cn?'北京时间':'ET')+' · '+d.closed+' · '+d.total+' 次触发'),
   reportNode('p',summary(d.kinds)),reportNode('p',summary(d.symbols)))
 const range=d.first&&d.last?d.first+' – '+d.last:''
 body.append(reportNode('p',[i18n.t('触发标的')+' '+Object.keys(d.symbols).length,range].filter(Boolean).join(' · ')))
 if(!d.total)body.append(reportNode('small','本机未记录到触发事件'))
 if(d.total>d.events.length)body.append(reportNode('small','仅展示最近 60 条明细'))
 for(const e of d.events){
   const row=document.createElement('article')
   row.append(reportNode('span',e.entry),snapshotView(e.snapshot))
   chartLinks(row,e)
   body.append(row)
 }
}
$('#reportDay').onchange=paintReports
setInterval(updateReports,30000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateReports()})
function trackAlert(entry,name,kind,snapshot=alertSnapshotData(ticks.get(name))){
 recordMonitorDay(monitorBook,entry.slice(0,10),{entry,name,kind,snapshot})
 store('monitorDays',monitorBook);updateReports();paintReports()
 followups[entry]={name,kind,snapshot,day:entry.slice(0,10)}
 for(const key of Object.keys(followups))if(!historyLog.includes(key))delete followups[key]
 store('alertReturns',followups)
}
let chime
function alertSettings(){
 const sound=$('#ruleChime').checked
 if(sound&&window.AudioContext){chime??=new AudioContext();chime.resume().catch(()=>{})}
 return {sound,cooldown:+$('#ruleCooldown').value}
}
function fire(r,text,bars=[],quote=ticks.get(r.name)){
 const key=bars.length?bars.map(({period,bar})=>barKey({period,date:bar?.date||''})).join('/'):quote?.time?'tick:'+quote.time:null
 if(!alertAllowed(r,key,Date.now()))return
 if(key)r.lastTrigger=key
 if(r.cooldown)r.nextAlert=Date.now()+60000*r.cooldown
 else r.active=false
 if(r.sound&&window.AudioContext)try{
   chime??=new AudioContext()
   const osc=chime.createOscillator(),gain=chime.createGain()
   gain.gain.value=.08;gain.gain.exponentialRampToValueAtTime(.001,chime.currentTime+.35)
   osc.frequency.value=780;osc.connect(gain).connect(chime.destination);osc.start();osc.stop(chime.currentTime+.36)
 }catch{}
 const entry=etStamp(Date.now())+(globalThis.cryptoMarket?' UTC · ':cn?' 北京时间 · ':' ET · ')+description(r)+' · '+text
 if(cn&&r.kind==='smart')globalThis.cnView?.smartEvent(r,text)
 addMessage(entry)
 const c=r.smart
 const category=c?.type==='rapid'?'急涨急跌':c?.type==='line'?'画线预警':
   c?.tests?.length===1&&c.tests[0]==='high'?'突破新高':c?.tests?.length===1&&c.tests[0]==='volume'?'突然放量':
   Array.from(kind.options).filter(o=>o.value===r.kind).map(i18n.source)[0]||r.kind
 trackAlert(entry,r.name,category,alertSnapshotData(quote,bars))
 saveRules();showAlarm(entry)
 desktop.notify('观澜 · '+r.name,description(r)+' · '+text)
 if(panel.open)renderAlarms()
}
function checkAlerts(item,tick){
 if(item?.localDaily&&!tick)return
 if(cn||replay)return
 if(!item?.remote)return
 smartQuote(tick)
 for(const r of rules){
   if(r.kind==='smart')continue
   if(!r.active||r.name!==item.name)continue
   try{
     if(priceRule(r)){
       if(freshAlertQuote(tick)&&evaluateRule(r,tick.price))fire(r,'推送价 '+fmt(tick.price),[],tick)
       continue
     }
     if(typeof r.period==='number'){
       if(!item.minutes||item.minutes.stale||item.issue)continue
     }else if(tick||item.issueDaily||item.status?.includes('失败'))continue
     const data=series(item,r.period,r.extended,r.adjust)
     if(!data.length)continue
     const last=data.at(-1)
     if(r.kind==='engine'){
       const hit=signals.alertHit(r,data)
       if(hit)fire(r,hit,[{period:r.period,bar:data.at(r.config?.confirm?-2:-1)}])
     }else if(evaluateRule(r,null,data))fire(r,'K 线 '+last.date+' · '+fmt(last.c),[{period:r.period,bar:last}])
     r.error=''
   }catch(e){r.error=e.message}
 }
}
function ruleState(r,item){
 if(r.missing)return '画线已删除，预警暂停'
 if(!r.active)return '已暂停'
 if(!item)return '需加入自选'
 if(r.error)return r.error
 if(r.cooldown&&r.nextAlert>Date.now())return '冷却至 '+etStamp(r.nextAlert).slice(11)
 if(r.kind==='smart'){
   const s=stateCN(r)
   if(r.smart.type==='combo')return !s.checked?'等待行情':cn&&!cnTradingWindow()?'休市时段':'监测中 · '+etStamp(s.checked).slice(11)
   if(!cn&&!subscribed.split(',').includes(r.name))return '未订阅'
   return s.time&&Date.now()-s.time<=90000&&(!r.smart.line||s.level>0)?'监测中':'等待新报价'
 }
 if(cn){
   const s=stateCN(r)
   if(!r.period)return s.time&&Date.now()-s.time<=90000?'监测中':'等待新快照'
   return s.checked?(cnTradingWindow()?'监测中':'休市时段')+' · '+etStamp(s.checked).slice(11):'等待行情'
 }
 if(priceRule(r)){
   if(!subscribed.split(',').includes(r.name))return '未订阅'
   if(state!=='推送已连接')return state
   const last=ticks.get(r.name)
   if(!freshAlertQuote(last))return '等待新报价'
 }else if(typeof r.period==='number'){
   if(!item.minutes||item.minutes.stale||item.issue)return '等待分钟数据'
 }else if(item.issueDaily||item.status?.includes('失败'))return '等待日线更新'
 return '监测中'
}

const matrix=$('#matrix'),mxTypes=$('#mxTypes'),mxBody=$('#mxGrid tbody')
let mxEpoch=0,mxPage=0,mxTimer,mxBusy=false
const mxSeen=new Map(),mxPending=new Map(),mxCache=new Map()
const mxPrefs=read('matrix',{})
for(const type of ['MA','EMA','MACD','KDJ','当前设置']){
 const label=document.createElement('label'),input=document.createElement('input')
 input.type='checkbox';input.value=type
 input.checked=(mxPrefs.types||['MA','MACD','KDJ']).includes(type)
 label.append(input,type+(type==='MA'||type==='EMA'?' 5/20':''));mxTypes.append(label)
}
$('#mxScope').value=mxPrefs.scope||'group'
$('#mxWindow').value=mxPrefs.window||'3'
$('#mxConfirmed').checked=!!mxPrefs.confirmed
function stopMatrix(){
 clearTimeout(mxTimer);mxEpoch++;mxBusy=false;mxSeen.clear();mxCache.clear()
 $('#mxRefresh').disabled=false
}
function resetMatrix(){
 mxOffset=0
 stopMatrix()
 if(panel.open&&!matrix.hidden)runMatrix()
}
function mxItems(){
 return ($('#mxScope').value==='all'?stocks:listItems()).filter(s=>s.remote||s.local)
}
function matrixRequest(item,scale,force){
 const key=item.name+'/'+scale
 if(mxPending.has(key))return mxPending.get(key)
 const request=api(scale?minuteURL(item,scale,force):'history?q='+encodeURIComponent(item.name)+'&refresh=1')
   .then(s=>{
     if(s.name!==item.name||cn&&scale&&s.scale!==scale)throw Error('行情不匹配')
     return s
   }).finally(()=>mxPending.delete(key))
 mxPending.set(key,request)
 return request
}
function mxJump(item,p){
 if(replay)return
 panel.close()
 if(typeof p==='number')requestMinutes(p,false,false,item)
 else{setPeriod(p);choose(item)}
}
async function runMatrix(force=false){
 if(mxBusy||!panel.open||matrix.hidden||replay)return
 const epoch=++mxEpoch,valid=()=>epoch===mxEpoch&&panel.open&&!matrix.hidden&&!replay
 const types=[...mxTypes.querySelectorAll(':checked')].map(b=>b.value)
 const confirmed=$('#mxConfirmed').checked,windowSize=Number($('#mxWindow').value)
 store('matrix',{types,confirmed,scope:$('#mxScope').value,window:String(windowSize)})
 const items=mxItems(),pages=Math.max(1,Math.ceil(items.length/10))
 mxPage=Math.min(pages-1,Math.max(0,mxPage))
 const visible=items.slice(mxPage*10,mxPage*10+10)
 $('#mxPrev').disabled=!mxPage;$('#mxNext').disabled=mxPage===pages-1
 $('#mxPage').textContent=(mxPage+1)+' / '+pages
 const status=$('#mxStatus')
 mxNav.hidden=true;mxBody.replaceChildren();$('#mxResCount').textContent=''
 if(!visible.length||!types.length){status.textContent=!visible.length?'请先添加自选股':'至少选择一种指标';return}
 mxBusy=true;$('#mxRefresh').disabled=true
 const tasks=[],fresh=[],configs=types.map(type=>({name:type,config:type==='当前设置'?signals.snapshot():{...signals.defaults(),type}}))
 let done=0,hits=0,unavailable=0
 const cell=(row,text)=>{
   const b=document.createElement('button')
   b.textContent=text;b.disabled=true
   row.insertCell().append(b)
   return b
 }
 for(const item of visible){
   const row=mxBody.insertRow(),title=row.insertCell()
   row.signalPeriods=new Map()
   row.insertCell().textContent='…'
   title.textContent=item.title||item.name
   if(item.title){const code=document.createElement('small');code.textContent=item.name;title.append(code)}
   const groups=new Map()
   for(const p of cnPeriods){
     const scale=typeof p==='number'?(cn?p:1):0
     if(!groups.has(scale))groups.set(scale,[])
     groups.get(scale).push([p,cell(row,'…')])
   }
   for(const [scale,cells] of groups)tasks.push(async()=>{
     let snap,issue=''
     try{
       if(scale&&!item.remote)throw Error('无分钟线')
       snap=scale?snapshotFor(item,scale):item
       const cacheKey=item.name+'/'+scale,prior=mxCache.get(cacheKey)
       if(prior&&(!snap||prior.fetched>snap.fetched))snap=prior
       if(item.remote&&(force||!snap?.fetched||snap.stale||Date.now()-snap.fetched>=55000)){
         if(!online)throw Error('离线')
         snap=await matrixRequest(item,scale,force)
       }
       if(snap?.stale||snap?.status?.includes('失败')||item.remote&&(!snap?.fetched||Date.now()-snap.fetched>120000))throw Error('数据过期')
       if(!snap?.data?.length)throw Error('暂无行情')
       if(valid()&&item.remote)mxCache.set(cacheKey,snap)
     }catch(e){issue=e.message}
     if(!valid())return
     for(const [p,b] of cells){
       try{
         if(issue)throw Error(issue)
         const bars=typeof p==='number'?market.intraday(snap,p,false):market.aggregate(snap.data,p)
         const result=matrixSignals(bars,p,configs,windowSize,confirmed,signals.evaluate)
         row.signalPeriods.set(p,result.hits)
         const key=item.name+'/'+p
         const added=matrixChanges(mxSeen,key,result.latest)
         const stamp=result.stamp
         b.textContent='';b.disabled=false;b.onclick=()=>mxJump(item,p)
         b.title=item.name+' · '+tag(p)+' · 截至 '+stamp+(typeof p==='number'?(globalThis.cryptoMarket?' UTC':cn?' 北京时间':' 美东时间'):'')+' · 点击看图'
         if(!result.hits.length)b.textContent=result.short?'样本不足':'—'
         else{
           hits++;row.dataset.hit='1'
           for(const h of result.hits){
             const line=document.createElement('span')
             line.className=h.signal.endsWith('金叉')?'mxUp':'mxDown'
             line.textContent=h.name+' '+(line.className==='mxUp'?'↑':'↓')+' '+(typeof p==='number'?h.date.slice(11):h.date.slice(5))
             line.title=h.name+' · '+h.signal+' · '+h.date
             b.append(line)
           }
         }
         if(result.short){b.title+=' · 样本不足：'+result.short;unavailable++;if(result.hits.length)b.append(' *')}
         if(added.length){
           b.classList.add('mxNew')
           fresh.push({row,item,p,added})
         }
       }catch(e){
         unavailable++;b.textContent=e.message.length>10?'行情异常':e.message;b.title=e.message
       }
     }
     done++
     status.textContent='更新 '+done+' / '+tasks.length+' · '+hits+' 格命中'
   })
 }
 let cursor=0
 async function worker(){while(valid()&&cursor<tasks.length)await tasks[cursor++]()}
 fitMatrix()
 await Promise.all([worker(),worker(),worker()])
 if(!valid())return
 status.textContent='检查于 '+new Date().toLocaleTimeString()+' · '+visible.length+' 只 · '+hits+' 格命中 · 新增 '+fresh.length+' · 缺数据或样本不足 '+unavailable
 filterMatrix()
 if(fresh.length&&$('#mxNotify').checked){
   const notices=[]
   for(const {row,item,p,added} of fresh){
     const hits=$('#mxOnly').checked?added.filter(h=>row.matchesNow.some(m=>m.name===h.name&&h.signal.endsWith(m.side)&&m.periods.has(p))):added
     if(hits.length)notices.push(item.name+' '+tag(p)+' '+hits.map(h=>h.name+h.signal).join('、'))
   }
   if(notices.length){
     addMessage(etStamp(Date.now())+(globalThis.cryptoMarket?' UTC · ':cn?' 北京时间 · ':' ET · ')+i18n.t('信号矩阵')+' · '+notices.slice(0,4).join('；'))
     if(panel.open)renderAlarms()
     desktop.notify('观澜 · '+notices.length+' 个新信号',notices.slice(0,4).join('；')+(notices.length>4?' 等':''))
   }
 }
 mxBusy=false;$('#mxRefresh').disabled=false
 clearTimeout(mxTimer);mxTimer=setTimeout(()=>runMatrix(),60000)
}
// Split the monitored batch for display only. Never change subscriptions on row navigation.
let mxOffset=0
const mxGrid=$('#mxGrid'),mxNav=$('#mxNav')
function fitMatrix(){
 if(!panel.open||matrix.hidden||!mxGrid.offsetWidth)return
 const rows=[...mxBody.rows].filter(row=>!row.hidden)
 for(const row of rows)row.style.display=''
 mxNav.hidden=true
 // The desktop grid can overflow inside a fixed-height, non-scrolling dialog.
 const overflow=()=>panel.scrollHeight-panel.clientHeight+mxGrid.scrollHeight-mxGrid.clientHeight
 if(!rows.length||matchMedia('(max-width:720px)').matches||overflow()<=1){mxOffset=0;return}
 mxNav.hidden=false
 const limit=mxBody.offsetHeight-overflow()-2
 const heights=rows.map(row=>row.offsetHeight)
 const starts=[0]
 let height=0
 heights.forEach((h,i)=>{
   if(height&&height+h>limit){starts.push(i);height=0}
   height+=h
 })
 const index=starts.findLastIndex(i=>i<=mxOffset)
 const start=starts[index],end=starts[index+1]??rows.length
 mxOffset=start
 rows.forEach((row,i)=>row.style.display=i>=start&&i<end?'':'none')
 mxNav.hidden=starts.length===1
 $('#mxRange').textContent=(start+1)+'–'+end+' / '+rows.length+' 只'
 $('#mxBack').disabled=!index
 $('#mxMore').disabled=end===rows.length
 $('#mxBack').onclick=()=>{mxOffset=starts[index-1];fitMatrix()}
 $('#mxMore').onclick=()=>{mxOffset=end;fitMatrix()}
}
window.addEventListener('resize',fitMatrix)
function filterMatrix(){
 let count=0
 for(const row of mxBody.rows){
   const matches=resonance(row.signalPeriods,Number($('#mxMin').value),$('#mxDirection').value)
   row.matchesNow=matches
   if(matches.length)count++
   const cell=row.cells[1]
   cell.replaceChildren()
   for(const m of matches){
     const line=document.createElement('span')
     line.className=m.side==='金叉'?'mxUp':'mxDown'
     line.textContent=m.name+' '+m.side+' ×'+m.periods.size
     line.title=cnPeriods.filter(p=>m.periods.has(p)).map(p=>tag(p)).join('、')
     const caption=document.createElement('small')
     for(const period of cnPeriods.filter(p=>m.periods.has(p))){
       const chip=document.createElement('b')
       chip.textContent=typeof period==='number'?period+'分':tag(period)
       caption.append(chip)
     }
     line.append(caption)
     cell.append(line)
   }
   if(!matches.length)cell.textContent='—'
   row.hidden=$('#mxHits').checked&&!row.dataset.hit||$('#mxOnly').checked&&!matches.length
 }
 $('#mxResCount').textContent='本页共振 '+count+' 只'
 fitMatrix()
}
$('#mxMin').onchange=$('#mxDirection').onchange=$('#mxOnly').onchange=$('#mxHits').onchange=filterMatrix
$('#mxNotify').onchange=async()=>{
 if($('#mxNotify').checked&&$('#desktopToggle').getAttribute('aria-pressed')!=='true'){
   if(!$('#desktopToggle').disabled)await desktop.toggle()
   if($('#desktopToggle').getAttribute('aria-pressed')!=='true'){
     $('#mxNotify').checked=false
     $('#mxStatus').textContent=$('#desktopHint').textContent
   }
 }
}
$('#mxRefresh').onclick=()=>runMatrix(true)
$('#mxNext').onclick=()=>{mxPage++;resetMatrix()}
$('#mxPrev').onclick=()=>{mxPage--;resetMatrix()}
$('#mxScope').onchange=()=>{mxPage=0;resetMatrix()}
mxTypes.onchange=$('#mxConfirmed').onchange=$('#mxWindow').onchange=resetMatrix
panel.addEventListener('close',()=>{stopMatrix();$('#mxNotify').checked=false})
const alertFind=$('#alertFind'),alertStatus=$('#alertStatus')
function filterAlerts(){
 showFollows()
 const history=!$('#historyList').hidden
 const empty=history?!historyLog.length:$('#ruleList').hidden||$('#ruleList').dataset.empty==='true'
 $('#alertFilters').hidden=empty
 $('#alertNoMatch').hidden=true
 if(empty)return
 const rows=history?$('#historyList').querySelectorAll('article'):$('#ruleList').children
 let priorDay
 const term=alertFind.value.trim().toLowerCase()
 let count=0
 for(const row of rows){
   const text=history?row.querySelector('time').title+' '+row.textContent:row.querySelector('span')?.textContent||row.textContent
   const matches=!term||text.toLowerCase().includes(term)
   const state=row.dataset.state||'enabled'
   row.hidden=!matches||(!history&&!!alertStatus.value&&state!==alertStatus.value)
   if(!row.hidden){
     count++
     if(history){
       const day=row.querySelector('time').dataset.date||''
       if(day&&day!==priorDay)row.dataset.day=day
       else delete row.dataset.day
       priorDay=day
     }
   }
 }
 $('#alertMatches').textContent=count+' / '+rows.length
 $('#alertNoMatch').hidden=!rows.length||!!count
}
alertFind.oninput=alertStatus.onchange=filterAlerts
function alarmView(id){
 for(const button of document.querySelectorAll('#alarmTabs button')){
   const selected=button.dataset.alarm===id
   button.setAttribute('aria-pressed',String(selected))
   $('#'+button.dataset.alarm).hidden=!selected
 }
 panel.scrollTop=0
 panel.classList.toggle('wideMatrix',id==='matrix')
 if(id==='monitorReports'){updateReports();paintReports()}
 if(id==='historyList'||id==='ruleList')renderAlarms()
 alertFind.value='';alertStatus.value=''
 alertStatus.hidden=id!=='ruleList'
 alertFind.placeholder=id==='historyList'?'搜索触发时间或内容':'搜索股票或条件'
 filterAlerts()
 resetMatrix()
}
for(const button of document.querySelectorAll('#alarmTabs button'))button.onclick=()=>alarmView(button.dataset.alarm)
const expanded=new Set()
function renderAlarms(){
 for(const text of expanded)if(!historyLog.includes(text))expanded.delete(text)
 const riskNames=globalThis.positionRisk?.active()||[]
 const planned=globalThis.planAlerts?.active()||[]
 $('#alarmTotal').textContent=rules.length+riskNames.length+planned.length

 $('#ruleList').replaceChildren(...rules.map(r=>{
   const row=document.createElement('div'),txt=document.createElement('span'),toggle=document.createElement('button'),del=document.createElement('button')
   row.className='rule'
   row.dataset.state=r.active?'enabled':'paused'
   const item=stocks.find(s=>s.remote&&s.name===r.name)
   const name=document.createElement('strong'),state=document.createElement('small'),condition=document.createElement('p')
   name.textContent=(cn&&item?item.title+'  ':'')+r.name
   state.textContent=ruleState(r,item)
   state.className=!r.active?'paused':state.textContent.startsWith('监测中')?'live':'waiting'
   condition.textContent=description(r).slice(r.name.length).replace(/^ · /,'').trim()
   txt.append(name,state,condition)
   txt.title=r.source||''
   toggle.textContent=r.active?'暂停':'启用';del.textContent='删除'
   toggle.disabled=!!r.missing
   toggle.onclick=()=>{
     r.active=!r.active;resetCN(r)
     if(r.active&&item)checkAlerts(item,ticks.get(item.name))
     saveRules();renderAlarms();syncMonitoring()
   }
   del.onclick=()=>{if(confirm('删除预警「'+description(r)+'」？')){rules.splice(rules.indexOf(r),1);saveRules();renderAlarms()}}
   if(r.follow){
     const link=follows.find(l=>l.id===r.follow)
     condition.textContent+=' · 跟随 '+(link?.group||'')
     del.hidden=true
   }
   row.append(txt,toggle,del);return row
 }))
 if(riskNames.length){
   const risk=document.createElement('button')
   risk.textContent='持仓风险 · '+riskNames.join('、')+' · 管理'
   risk.onclick=()=>{panel.close();$('#positionsOpen').click();$('#riskPanel').open=true}
   $('#ruleList').prepend(risk)
 }
 for(const name of planned){
   const button=document.createElement('button')
   button.textContent='计划价提醒 · '+name+' · 管理'
   button.onclick=()=>{panel.close();planAlerts.open(name)}
   $('#ruleList').prepend(button)
 }
 if(!rules.length&&!riskNames.length&&!planned.length&&!follows.length){
   const create=document.createElement('button')
   create.textContent='＋ 新建预警'
   create.onclick=()=>alarmView('alarmCreate')
   $('#ruleList').append('还没有预警规则',create)
 }
 const stats=new Map()
 $('#historyList').replaceChildren(...historyLog.slice(0,30).map((text,index)=>{
   const el=document.createElement('article'),stamp=document.createElement('time'),body=document.createElement('strong')
   if(index<unread)el.classList.add('unreadMessage')
   const parts=text.split(' · ')
   if(parts.length>1){
     const when=parts.shift()
     if(/^\d{4}-\d\d-\d\d /.test(when)){
       stamp.dataset.date=when.slice(0,10)
       stamp.title=when
       stamp.textContent=when.slice(11)
     }else stamp.textContent=when
   }
   body.textContent=parts.join(' · ')
   el.append(stamp,body)
   const event=followups[text]
   if(event?.snapshot){
     const details=snapshotView(event.snapshot)
     details.open=expanded.has(text)
     details.ontoggle=()=>details.open?expanded.add(text):expanded.delete(text)
     el.append(details)
     chartLinks(el,event)
   }
   if(event){
     const item=stocks.find(s=>s.name===event.name&&s.remote)
     const values=alertReturns(item?.data||[],event.day)
     const note=document.createElement('small')
     note.textContent='触发日收盘起 · '+values.map((v,i)=>[1,3,5,10][i]+'日 '+(v==null?'—':(v*100).toFixed(2)+'%')).join(' / ')
     note.title='按已加载日线计算，最新日可能尚未收盘，缺少行情显示 —'
     el.append(note)
     if(values[2]!=null){
       const group=stats.get(event.kind)||[]
       group.push(values[2]);stats.set(event.kind,group)
     }
   }
   return el
 }))
 if(stats.size){
   const rank=document.createElement('small')
   rank.textContent='近 30 条 · 5 日平均涨幅排名　'+Array.from(stats,([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length,v.length]).sort((a,b)=>b[1]-a[1]).map(([k,v,n])=>k+' '+(v*100).toFixed(2)+'%（'+n+'条）').join(' · ')
   $('#historyList').prepend(rank)
 }
 if(!historyLog.length)$('#historyList').textContent='暂无触发记录 · 触发后会在这里保留最近 30 条提醒'
 $('#historyList').prepend(inboxSummary())
 $('#ruleList').dataset.empty=String(!rules.length&&!riskNames.length&&!planned.length)
 filterAlerts()
}
$('#alarmBtn').onclick=()=>{
 alarmView('alarmCreate')
 if(!cn)origin=null
 if(cn){
   resetTargets()
   $('#alarmTargets').hidden=$('#alarmCount').hidden=false
   const preferred=cnPeriods.includes(mode)?mode:15
   checks.forEach((box,i)=>box.checked=cnPeriods[i]===preferred)
 }
 $('#alarmContext').textContent=cn?[stock.title,stock.name,'北京时间'].filter(Boolean).join(' · '):stock.name+' · '+tag(mode)+(withExtended&&minuteMode()?' · 含盘前盘后':'')
 $('#level').value=fmt(ticks.get(stock.name)?.price??rows.at(-1).c)
 $('#alarmError').textContent=stock.remote?'':globalThis.cryptoMarket?'请先选择币种':cn?'请先选择联网 A 股或指数':'请先选择联网美股或 ETF'
 $('#addAlarm').disabled=!stock.remote
 desktop.sync();alarmForm();renderAlarms();panel.showModal()
}
$('#tryAlarm').onclick=()=>{
 $('#alarmTest').textContent='页面提醒正常 · 未创建预警'
 desktop.notify('观澜 · 测试提醒',stock.name+' · 桌面通知测试，未创建预警')
}
panel.addEventListener('close',()=>{
 $('#alarmTest').textContent=''
 if(usBatch){
   kind.value=usBatch.kind;$('#condition').value=usBatch.source
   usBatch=null;kind.disabled=false;$('#alarmTargets').hidden=true
   $('#alarmScope').parentElement.hidden=false
 }
})
$('#closeAlarm').onclick=()=>panel.close()
$('#addAlarm').onclick=async()=>{
 try{
   const type=kind.value
   if(type==='smart')return addSmart()
   if(usBatch){
     const names=targetNames(),source=$('#condition').value.trim()
     if(!names.length)throw Error('请选择至少一只联网自选股')
     const added=[]
     for(const name of names){
       if(rules.some(x=>x.name===name&&x.period==='D'&&x.source===source))continue
       const item=stocks.find(s=>s.remote&&s.name===name)
       if(!item)throw Error(name+' 已不在自选中')
       const rule={...alertSettings(),name,kind:'formula',source,title:'日线条件 · '+source.slice(0,40),period:'D',active:true,extended:false}
       evaluateRule(rule,null,item.data)
       added.push(rule)
     }
     if(!added.length)throw Error('所选预警均已存在')
     if(added.length+rules.length>30)throw Error('最多保存 30 条预警，请减少选择')
     localStorage.setItem('wd5.rules',JSON.stringify([...added,...rules]))
     rules.unshift(...added);saveRules(true);renderAlarms();syncMonitoring()
     $('#alarmError').textContent='已添加 '+added.length+' 条日线预警 · 跳过重复 '+(names.length-added.length)+' 条'
     return
   }
   const r={...alertSettings(),kind:type,name:stock.name,active:true}
   if(priceRule(r)){
     r.level=Number($('#level').value)
     if(!Number.isFinite(r.level)||r.level<=0)throw Error('目标价必须为正数')
     const tick=ticks.get(r.name)
     if(freshAlertQuote(tick))r.previous=tick.price
   }else{
     r.period=mode;r.extended=minuteMode()&&withExtended
     if(type==='engine'||type==='linked'){
       r.kind='engine'
       r.direction=$('#alarmDirection').value
       r.config=type==='engine'?signals.snapshot():{...signals.defaults(),type:'LINK',link:indicatorHub.alarmLink.read(),confirm:$('#linkConfirmed').checked}
       r.adjust=stock.remote&&basis.value==='adj'
       r.title=signals.title(r.config)+' · '+(r.direction?(r.direction==='金叉'?'仅上穿':'仅下穿'):'双向')+(r.config.confirm?' · 收盘确认':' · 盘中')
       if(!cn)signals.alertHit(r,series(stock,mode,r.extended,r.adjust))
     }else if(type==='formula'){
       r.source=$('#condition').value.trim()
       r.title='自定义 · '+r.source.slice(0,40)
     }else{
       const a=Number($('#fastN').value),b=Number($('#slowN').value)
       if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||a>=b||b>1000)throw Error('请设置 1 ≤ 快线周期 < 慢线周期 ≤ 1000 的整数')
       if(cn)r.slow=b
       const pair=type==='gold'?[a,b]:[b,a]
       r.title=(type==='gold'?'金叉 ':'死叉 ')+a+'/'+b
       r.source='信号:CROSS(MA(C,'+pair[0]+'),MA(C,'+pair[1]+'));'
     }
     if(!cn&&r.kind!=='engine')evaluateRule(r,null,series(stock,mode,r.extended,false))
   }
   if(cn){
     const targets=targetNames()
     if(replay||!targets.length)throw Error('请退出回放并选择联网股票')
     const live=priceRule(r)&&snapshotChoice.value==='tick'
     const periods=live?[null]:cnPeriods.filter((p,i)=>checks[i].checked)
     if(!periods.length)throw Error('请至少选择一个监测周期')
     if(type==='formula'){
       if(/\b(DARKFLOW|LIGHTFLOW)\b/i.test(r.source)){
         if(periods.some(p=>p!=='D'))throw Error('明暗资金请仅选择日线')
         const item=stock
         await globalThis.prepareFlow(item.name,item.data,r.source)
         if(stock!==item||!panel.open)return
       }
       if(tdx.referenceTables(r.source).size||/\bINBLOCK\b/i.test(r.source)){
         if(periods.some(p=>p!=='D'))throw Error('财报与资金条件仅支持日线')
         const item=stock
         await prepareReferences(item,item.data,r.source)
         if(item!==stock||!panel.open)return
       }
       const out=tdx(r.source,stock.data,{analytical:true})
       if(out.length!==1||out[0].kind!=='line')throw Error('请只输出一条数值条件，例如 信号:C>100;')
     }
     const templates=periods.map(period=>{
       const next={...r,period,extended:false,adjust:false}
       if(!live)delete next.previous
       if(!live&&r.kind!=='engine'){
         next.confirm=$('#cnConfirm').checked
         if(next.confirm&&!priceRule(r))next.title+=' · 收盘确认'
       }
       return next
     })
     const follow=scopeSelect.value==='group'&&currentGroup()&&$('#followGroup').checked
     const link=follow?{id:crypto.randomUUID(),group:currentGroup().name,templates}:null
     if(link)for(const t of templates){t.follow=link.id;t.name=''}
     const {added,skipped}=cnBatch(rules,targets,templates,ticks,Date.now())
     if(!added.length)throw Error('这些预警已存在，已跳过 '+skipped+' 条。暂停的规则请在「我的预警」中启用。')
     try{
       if(link)localStorage.setItem('wd5.followGroups',JSON.stringify([...follows,link]))
       localStorage.setItem('wd5.rules',JSON.stringify([...added,...rules]))
       if(link)follows.push(link)
     }
     catch{if(link)store('followGroups',follows);throw Error('本地存储空间不足，本次未添加')}
     rules.unshift(...added)
     saveRules(true);renderAlarms()
     $('#alarmError').textContent='已添加 '+added.length+' 条 · '+(live?'最新快照':periods.map(tag).join('、'))+(skipped?' · 跳过重复 '+skipped+' 条':'')
     if(live)queueSnapshot()
     else monitorCN()
     return
   }
   if(!subscribed.split(',').includes(stock.name)&&priceRule(r))throw Error('该股票尚未订阅推送')
   if(rules.length>=30)throw Error('最多保存 30 条预警')
   rules.unshift(r);saveRules();renderAlarms()
   $('#alarmError').textContent='已添加 · '+description(r)
 }catch(e){$('#alarmError').textContent=e.message}
}
function needsMinutes(item){
 return rules.some(r=>r.name===item.name&&r.active&&typeof r.period==='number')||tiles.some(t=>t.item===item&&tileMinutes(t))
}
function smartQuote(t){
 if(!freshAlertQuote(t)||replay)return
 for(const r of rules){
   if(r.kind!=='smart'||r.name!==t.name||r.smart.type==='combo'||!activeCN(r))continue
   const s=stateCN(r)
   if(r.smart.line?.tool==='flat')s.level=r.smart.line.a.price
   const hit=smartTick(r.smart,s,t)
   if(hit)fire(r,etStamp(t.time)+' · '+hit,[],t)
 }
}
let smartBusy=false
async function monitorSmart(){
 if(smartBusy||replay||!online)return
 const jobs=rules.filter(r=>r.kind==='smart'&&activeCN(r)&&(r.smart.type==='combo'||r.smart.type==='line'&&r.smart.line.tool!=='flat'))
   .map(r=>[r,stateCN(r)]).filter(([r,s])=>!s.attempt||(!cn||cnTradingWindow()||s.trading)&&Date.now()-s.attempt>=
     (r.smart.periods?.every(p=>typeof p==='string')?60000:15000))
 if(!jobs.length)return
 smartBusy=true
 const requests=new Map()
 async function worker(){
   while(jobs.length){
     const [r,s]=jobs.shift(),c=r.smart
     const valid=()=>activeCN(r)&&s===stateCN(r)
     if(!valid())continue
     s.attempt=Date.now();s.trading=!cn||cnTradingWindow()
     try{
       const results=[]
       for(const p of c.periods||[c.period]){
         if(!valid())break
         const scale=typeof p==='number'?(cn?p:1):0,key=r.name+'/'+scale
         if(!requests.has(key))requests.set(key,matrixRequest({name:r.name},scale,true))
         const snap=await requests.get(key)
         if(snap.stale||snap.status?.includes('失败'))throw Error('行情未更新')
         const bars=scale&&!cn?market.intraday(snap,p,false):alertBars(snap,p)
         if(c.type==='line'){
           s.level=linePrice(c.line,bars);s.trend=true
         }else results.push({...smartBar(bars,c),period:p,bar:bars.at(c.confirm?-2:-1),provider:snap.provider})
       }
       if(!valid())continue
       s.checked=Date.now();s.invalid=false;r.error=''
       if(c.type==='combo'&&smartTransition(s,results)){
         fire(r,results.map((x,i)=>tag(c.periods[i])+' '+x.text).join(' · '),results)
       }
     }catch(e){
       if(valid()){s.invalid=true;delete s.distance;r.error=e.message}
     }
   }
 }
 try{await Promise.all([worker(),worker()])}finally{smartBusy=false}
}
function syncMonitoring(){
 monitorSmart()
 if(replay)return
 if(cn){monitorCN();return}
 for(const item of stocks){
   if(item.remote&&needsMinutes(item)&&!(stock===item&&minuteMode())&&(!item.minutes||Date.now()-item.minutes.fetched>50000))fetchBars(item,true)
 }
}
let repaint
function ticked(tick){
 if(replay)return
 const item=tickCells.get(tick.name)?.item||stocks.find(s=>s.remote&&s.name===tick.name)
 if(!item)return
 if(item.minutes&&!(item===stock&&minuteMode()))market.addTick(item.minutes,tick)
 invalidate(item)
 checkAlerts(item,tick)
 if(!document.hidden&&tiles.some(t=>t.item===item&&tileMinutes(t))&&!repaint)repaint=setTimeout(()=>{repaint=null;if(!drag&&!document.hidden)draw()},900)
}
let dailyReloading=false
async function reloadDaily(){
 if(replay||dailyReloading)return
 dailyReloading=true
 try{
   const needed=new Set(rules.filter(r=>r.active&&!priceRule(r)&&typeof r.period==='string').map(r=>r.name))
   for(const item of stocks.slice()){
     if(replay)break
     if(!item.remote||!needed.has(item.name))continue
     try{
       const prior=item.data
       const update=await api('history?q='+encodeURIComponent(item.name)+'&refresh=1')
       if(replay||!stocks.includes(item)||prior!==item.data||update.name!==item.name||update.fetched<item.fetched)continue
       if(update.status.includes('失败')){item.issueDaily=true;continue}
       Object.assign(item,update,{issueDaily:false,stale:!!update.stale,fallback:!!update.fallback})
       checkAlerts(item)
       if(item===stock&&!minuteMode())chartSync(true)
       else{
         globalThis.dashboard?.refreshDailyCell(item)
         invalidate(item)
         if(tiles.some(t=>t.item===item))scheduleDraw()
       }
     }catch{item.issueDaily=true}
   }
 }finally{dailyReloading=false}
}
for(const r of rules)resetCN(r)
refreshLinks()
setInterval(monitorSmart,5000)
setTimeout(updateReports,0)
saveRules()
if(cn){
 setInterval(()=>{syncFollowers();monitorCN()},5000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)monitorCN(true)})
 window.addEventListener('online',()=>monitorCN(true))
}else setInterval(syncMonitoring,60000)
setInterval(()=>{
 if(document.hidden||!panel.open||$('#historyList').contains(document.activeElement))return
 if(!$('#ruleList').hidden||!$('#historyList').hidden)renderAlarms()
},10000)
if(!cn)setInterval(reloadDaily,300000)
function riskAlert(name,text,category='持仓风险'){
 const entry=etStamp(Date.now())+(globalThis.cryptoMarket?' UTC · ':cn?' 北京时间 · ':' ET · ')+name+' · '+category+' · '+text
 addMessage(entry)
 trackAlert(entry,name,category)
 showAlarm(entry)
 desktop.notify('观澜 · '+name,category+' · '+text)
 if(panel.open)renderAlarms()
}
globalThis.deskTools={
 migrateSpotGroups(canonical){
   if(!globalThis.cryptoMarket)return
   const migrate=names=>[...new Set(names.map(canonical))]
   if(Array.isArray(lists.order))lists.order=migrate(lists.order)
   for(const group of lists.groups)if(Array.isArray(group.names))group.names=migrate(group.names)
   store('lists',lists)
 },
  fetchBars,
  get drawingTool(){return tool&&key()+tool},
  get movingLine(){return !!moving},
  visibleMonitor(){
    if(!desktopWindows)return false
    for(const v of detached.values()){
      try{
        if(!v.win.closed&&!v.win.document.hidden&&v.type!=='market'&&!v.paused)return true
      }catch{}
    }
    return false
  },
  openInbox,enableDesktop:desktop.toggle,notify:desktop.notify,riskAlert,refreshRisk:()=>saveRules(true),zoomBoard,redrawTiles,resizeBoards,moveShape,cancelMove,finishShape,cnTick,livePrices,
  alertSnapshot(){
    return {
      rules:rules.map((r,i)=>{
        const item=stocks.find(s=>s.remote&&s.name===r.name)
        const stateText=ruleState(r,item)
        return {index:i,name:r.name,title:cn&&item?item.title:'',active:!!r.active,state:stateText,condition:description(r).slice(r.name.length).replace(/^ · /,'').trim(),follow:!!r.follow}
      }),
      history:historyLog.slice(0,20)
    }
  },
  toggleAlertRule(index){
    const r=rules[index];if(!r||r.missing)return
    const item=stocks.find(s=>s.remote&&s.name===r.name)
    r.active=!r.active;resetCN(r)
    if(r.active&&item)checkAlerts(item,ticks.get(item.name))
    saveRules();renderAlarms();syncMonitoring()
  },
  selectAlertSymbol(name){
    const item=stocks.find(s=>s.remote&&s.name===name)
    if(item)choose(item)
  },
  onAlertChange(fn){alertWatchers.add(fn);return ()=>alertWatchers.delete(fn)},
  resume(){generationCN++;for(const rule of rules)resetCN(rule);syncMonitoring()},listItems,makeDraggable,overlay,point,syncTiles,ticked,checkAlerts,saveLayout,
  preferred:prefs.name,
  usScanAlerts(items,rule){
    $('#alarmBtn').click()
    usBatch={kind:kind.value,source:$('#condition').value};resetTargets()
    kind.value='formula';kind.disabled=true
    $('#condition').value=rule||'信号:CROSS(MA(C,5),MA(C,20));'
    scopeSelect.value='manual';scopeSelect.parentElement.hidden=true
    $('#alarmManual').hidden=$('#alarmTargets').hidden=false
    const names=new Set(items.map(h=>h.name))
    for(const b of picker.querySelectorAll('input'))b.checked=names.has(b.value)
    alarmForm()
    $('#alarmContext').textContent='批量预警 · 美股日线 · 仅限已加载的联网自选'
    $('#ruleHint').textContent='首次建立基准，随后条件从假变真时提醒。保存前可修改条件和勾选范围。'
    $('#addAlarm').disabled=false
  },
  updateDynamic(names){
    if(!cn||lists.groups.some(g=>g.name===dynamicName)){notice('请先重命名同名自选分组');return}
    dynamic=names;store('dynamicScan',names);showGroups();if(lists.selected===dynamicName)populateDynamic();renderList()
  },
  addToGroup(name,names){
    const group=lists.groups.find(g=>g.name===name)
    const merged=[...new Set([...(group?.names||[]),...names])]
    const groups=group?lists.groups.map(g=>g===group?{name,names:merged}:g):[...lists.groups,{name,names:merged}]
    localStorage.setItem('wd5.lists',JSON.stringify({...lists,groups}))
    lists.groups=groups;showGroups();renderList()
  },
  restore(){
    if(ready)return
    ready=true;if(dynamic&&lists.selected===dynamicName)populateDynamic();withExtended=!useFutu&&!!prefs.extended
    if(prefs.basis==='adj'&&stock.remote&&market.adjust(stock.data))basis.value='adj'
    requestedPeriod=prefs.mode
    build()
    requestedPeriod=null
    const restored=globalThis.cryptoMarket?null:stock.remote&&navigator.onLine&&[1,5,15,30,60].includes(prefs.mode)
      ?requestMinutes(prefs.mode):setPeriod(['D','W','M'].includes(prefs.mode)?prefs.mode:'D')
    Promise.resolve(restored).then(()=>{
      if(!prefs.anchor||stock.name!==prefs.name||mode!==prefs.mode||replay)return
      const pos=rows.findIndex(r=>r.date>=prefs.anchor)
      if(pos>=0){end=Math.max(Math.min(rows.length,count),pos+1);draw()}
    })
    syncMonitoring()
    for(const item of stocks)checkAlerts(item)
  }
}
let applyingCloudLayout=false
function mountDeskBackup(){
 const area=$('#backupItems'),status=$('#backupStatus'),file=$('#backupFile')
 const marketId=globalThis.cryptoMarket?'crypto:'+spotVenue:chinaMarket?'cn':'us'
 const strings=a=>Array.isArray(a)&&a.every(v=>typeof v==='string')
 const validGeometry=g=>g&&typeof g==='object'&&!Array.isArray(g)&&['side','x','y'].every(k=>g[k]==null||Number.isFinite(g[k]))
 const config=[
   ['自选股','watchdesk.v2',strings],
   ['图表外观','wd7.appearance',v=>appearanceEngine.valid(v)],
   ['自选分组','wd5.lists',v=>strings(v.order)&&Array.isArray(v.groups)&&v.groups.every(g=>typeof g.name==='string'&&strings(g.names))],
   ['命名布局','wd5.workspaces.v1',v=>Array.isArray(v)&&v.every(x=>typeof x.name==='string'&&x.sidebar&&x.paper&&appearanceEngine.valid(x.appearance)&&validGeometry(x.geometry))],
   ['停靠与分屏','wd5.geometry',validGeometry],
   ['工作台布局','wd5.layout',v=>v&&[1,2,3,4].includes(v.size)&&Array.isArray(v.companions)&&Array.isArray(v.periods)&&Array.isArray(v.indicators)],
   ['模拟盘','wd5.paperView',v=>typeof v?.enabled==='boolean'],
   ['悬浮组件','watchdesk.widgets.v1',v=>v&&typeof v==='object'&&!Array.isArray(v)],
   ['侧栏模块','watchdesk.modules',v=>Array.isArray(v)&&v.every(x=>typeof x.id==='string')],
   ['快捷栏','watchdesk.shortcuts.v1',v=>strings(v.ids)],
   ['公式库','wd7.library',v=>Array.isArray(v)&&v.every(x=>typeof x.name==='string'&&typeof x.source==='string'&&['main','sub','sub2','sub3'].includes(x.pane))],
   ['策略库','wd.strategy.19',v=>Array.isArray(v)&&v.every(x=>{globalThis.strategyKit.validate(x);return true})]
 ]
 const transfer=$('#transferMode'),daily=$('#dailyCopy'),copies=$('#copyList')
 const paperFields=target=>(target.startsWith('crypto:')?['USD']:['']).flatMap(unit=>
   ['模拟账户 1','模拟账户 2','模拟账户 3'].map((name,i)=>{
     const key='watchdesk.paper.v1'+(i?'.'+(i+1):'')+(unit?'.'+unit:'')
     return [i18n.t(name)+(unit?' · '+unit:''),key,v=>globalThis.validatePaperTransfer(v,target==='cn',target,key)]
   }))
 const privateItems=[
   ['交易日志','watchdesk.journal.v1',v=>Array.isArray(v)&&!!globalThis.journalAccount(v,chinaMarket,!!globalThis.cryptoMarket)],
   ...paperFields(marketId),
   ...(marketId==='cn'?[['次日观察计划','wd5.cnObservation.v1',validObservationPlans],['竞价核心池','wd5.quantCore.v1',quantValid],['竞价样本','wd5.auctionDays.v1',validAuctionArchive],['题材轮动','wd5.quantThemes.v1',validThemeLog]]:[])
 ]
 const fields=config.concat(privateItems).map(([name,key,validate],i)=>{
   const label=document.createElement('label'),check=document.createElement('input'),caption=document.createElement('span')
   check.type='checkbox';label.append(check,caption);area.append(label)
   return {key,name,check,caption,validate,label,sensitive:i>=config.length}
 })
 const read=()=>Object.fromEntries(fields.map(f=>[f.key,localStorage.getItem(f.key)]))
 let incoming=null,before
 const fmtSize=bytes=>!bytes?'无记录':bytes<1024?'< 1 KB':(bytes/1024).toFixed(1)+' KB'
 function preview(data){
   incoming=data
   before=read()
   let total=0
   transfer.disabled=!!data
   $('#transferNote').hidden=!transfer.checked
   $('#backupSave').textContent=transfer.checked?'导出迁移文件':'导出所选'
   for(const {key,name,check,caption,label,sensitive} of fields){
     label.hidden=sensitive&&!transfer.checked
     if(label.hidden){check.disabled=true;check.checked=false;continue}
     const raw=(data?.items||before)[key]
     const bytes=raw?new Blob([raw]).size:0
     total+=bytes
     caption.textContent=name+' · '+fmtSize(bytes)
     const same=data&&bytes&&before[key]===raw
     if(data&&bytes)caption.textContent+=' · '+i18n.t(same?'相同':before[key]==null?'新增项目':'将覆盖')
     check.disabled=!bytes;check.checked=!!bytes&&!sensitive&&!same
   }
   $('#backupSave').hidden=!!data
   $('#backupApply').hidden=$('#backupCancel').hidden=!data
   const totalLabel=!total?'0 KB':total<1024?'< 1 KB':(total/1024).toFixed(1)+' KB'
   status.textContent=(data?'待恢复 · '+new Date(data.created).toLocaleString():'本机已保存')+' · '+(globalThis.cryptoMarket?'虚拟货币':chinaMarket?'A 股':'美股')+' · '+totalLabel
 }
 // Keep history outside the localStorage quota. Serialize rotation across tabs.
 const autoKey='watchdesk.dailyCopy',copyError=()=>{status.textContent='快照不可用，请手动导出'}
 async function historyRows(update,target=marketId){
   const db=await new Promise((resolve,reject)=>{
     const req=indexedDB.open('WatchDesk.preferences.history',1)
     req.onupgradeneeded=()=>req.result.createObjectStore('copies')
     req.onsuccess=()=>resolve(req.result)
     req.onerror=()=>reject(req.error)
   })
   try{
     return await new Promise((resolve,reject)=>{
       const tx=db.transaction('copies',update?'readwrite':'readonly'),store=tx.objectStore('copies')
       const req=store.get(target)
       let rows
       req.onsuccess=()=>{
         rows=req.result||[]
         if(update){rows=update(rows);store.put(rows,target)}
       }
       tx.oncomplete=()=>resolve(rows)
       tx.onabort=()=>reject(tx.error)
     })
   }finally{db.close()}
 }
 async function snapshot(auto,target=marketId,cloudBackup=null){
   const items={}
   const selected=cloudBackup?[...fields.filter(f=>!f.sensitive),...paperFields(target).map(([,key])=>({key,sensitive:true}))]:fields
   for(const f of selected){
     if(f.sensitive&&(!cloudBackup||!f.key.startsWith('watchdesk.paper.v1')))continue
     const raw=cloudBackup?cloudBackup[f.key]:window.localStorage.getItem((target.startsWith('crypto:')?target+':':target==='cn'?'cn:':'')+f.key)
     if(raw!=null){
       if(f.sensitive)globalThis.validatePaperTransfer(JSON.parse(raw),target==='cn',target,f.key)
       else if(!f.validate(JSON.parse(raw)))throw Error()
       items[f.key]=raw
     }
   }
   if(!Object.keys(items).length)return
   const payload={format:cloudBackup?'WatchDesk.transfer.1':'WatchDesk.preferences.1',market:target,created:Date.now(),items}
   const entry={payload,checksum:await checksum(payload)}
   await historyRows(rows=>{
     if(auto&&rows.some(({payload:p})=>p.format==='WatchDesk.preferences.1'&&new Date(p.created).toDateString()===new Date().toDateString()))return rows
     // Network retries must not evict older snapshots with identical copies.
     if(cloudBackup&&rows[0]?.payload.format===payload.format&&JSON.stringify(rows[0].payload.items)===JSON.stringify(items))return rows
     return [entry,...rows].slice(0,5)
   },target)
 }
 async function showCopies(){
   const rows=await historyRows()
   copies.replaceChildren(...rows.map(({payload:p})=>new Option(new Date(p.created).toLocaleString(),String(p.created))))
   copies.disabled=$('#copyPreview').disabled=$('#copyClear').disabled=!rows.length
 }
 $('#copyHistory').ontoggle=e=>{if(e.target.open)showCopies().catch(copyError)}
 $('#copyPreview').onclick=async()=>{
   try{
     const id=copies.value
     await inspect((await historyRows()).find(r=>String(r.payload.created)===id))
     $('#deskPanel').scrollTop=0
   }catch{copyError()}
 }
 $('#copyClear').onclick=async()=>{
   if(!confirm('删除当前市场的全部本机快照？'))return
   try{await historyRows(()=>[]);await showCopies()}catch{copyError()}
 }
 let timer
 async function scheduleCopy(){
   clearTimeout(timer)
   if(!daily.checked)return
   try{await snapshot(true);if($('#copyHistory').open)await showCopies()}catch{copyError()}
   if(daily.checked)timer=setTimeout(scheduleCopy,Math.max(60000,new Date().setHours(24,0,5,0)-Date.now()))
 }
 daily.checked=localStorage.getItem(autoKey)==='1'
 daily.onchange=()=>{
   try{localStorage.setItem(autoKey,daily.checked?'1':'0');scheduleCopy()}catch{daily.checked=!daily.checked;copyError()}
 }
 window.addEventListener('storage',e=>{
   if(e.key===(chinaMarket?'cn:':'')+autoKey){daily.checked=e.newValue==='1';scheduleCopy()}
 })
 if(daily.checked)window.addEventListener('load',scheduleCopy,{once:true})
 mountCloudSync({fields,marketId,snapshot,
   capture(scope){
     if(scope==='watch')return {'watchdesk.v2':JSON.stringify(savedNames),'wd5.lists':JSON.stringify(lists)}
     if(scope==='layout'&&ready&&!replay)return {'wd5.layout':JSON.stringify(currentLayout()),'wd5.paperView':JSON.stringify(paperDesk.layout())}
     return {}
   },
   applyLive(keys){
     const value=k=>JSON.parse(localStorage.getItem(k))
     if(keys.has('wd5.lists')){
       Object.assign(lists,{selected:''},value('wd5.lists'))
       showGroups()
     }
     if(keys.has('watchdesk.v2'))receiveWatch(value('watchdesk.v2'))
     else if(keys.has('wd5.lists'))renderList()
     if([...keys].some(k=>k.startsWith('watchdesk.paper.v1')))paperDesk.receiveCloud()
     const mobile=matchMedia('(max-width:720px)').matches
     if(keys.has('wd7.appearance'))setAppearance(appearanceEngine.shared(value('wd7.appearance')||appearanceSnapshot()))
     if(keys.has('wd5.layout')){
       const next=value('wd5.layout')
       Object.assign(prefs,next)
       // Do not move the user's cursor, selected symbol or active time window.
       if(!mobile){
         layout.value=next.size
         companions=next.companions.slice(0,3)
         independent.splice(0,3,...Array.from({length:3},(_,i)=>periods.includes(next.periods[i])?next.periods[i]:null))
       }
       defs.forEach((d,i)=>{
         const opt=next.indicators[i]
         if(opt&&opt[0]>=2&&opt[0]<=250){d[1]=opt[0];d[2]=!!opt[1]}
       })
       lastLayout=JSON.stringify(currentLayout())
       if(ready){build();refresh(true)}
     }
     if(!mobile&&keys.has('wd5.geometry')){
       const next=value('wd5.geometry')
       for(const k of ['side','x','y','left'])if(k in next)geometry[k]=next[k]
       resizeBoards()
     }
     if(!mobile&&keys.has('wd5.paperView')){
       const side=dashboard.captureSidebar()
       paperDesk.applyLayout(value('wd5.paperView'))
       dashboard.applySidebar(side)
     }
     if(keys.has('watchdesk.modules')||keys.has('watchdesk.shortcuts.v1')){
       const current=globalThis.deskPersonal?.snapshot()
       if(current)globalThis.deskPersonal.apply({...current,...value('watchdesk.shortcuts.v1'),modules:value('watchdesk.modules')||current.modules})
     }
     if(keys.has('watchdesk.widgets.v1')&&!mobile)globalThis.deskWidgets?.apply(value('watchdesk.widgets.v1'))
     scheduleDraw()
   },
   restoring(){applyingCloudLayout=true}
 })
 transfer.onchange=()=>preview(null)
 $('#deskBackup').ontoggle=e=>{
   if(e.target.open){preview(null);$('#deskPanel').scrollTop=0}
   else incoming=null
 }
 $('#deskPanel').addEventListener('close',()=>{$('#deskBackup').open=false})
 $('#backupCancel').onclick=()=>preview(null)
 const selected=()=>fields.filter(f=>f.check.checked&&!f.check.disabled)
 async function checksum(payload){
   const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload)))
   return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
 }
 $('#backupSave').onclick=async()=>{
   try{
     const items=Object.fromEntries(selected().map(f=>[f.key,localStorage.getItem(f.key)]).filter(([,raw])=>raw))
     if(!Object.keys(items).length)throw Error()
     for(const {key,validate} of selected())if(items[key]&&!validate(JSON.parse(items[key])))throw Error()
     const payload={format:transfer.checked?'WatchDesk.transfer.1':'WatchDesk.preferences.1',market:marketId,created:Date.now(),items}
     const url=URL.createObjectURL(new Blob([JSON.stringify({payload,checksum:await checksum(payload)})],{type:'application/json'}))
     const a=document.createElement('a')
     a.href=url;a.download='WatchDesk-'+marketId.replace(':','-')+'-'+payload.created+'.json';a.click()
     setTimeout(()=>URL.revokeObjectURL(url),30000)
     status.textContent='已生成备份 · '+Object.keys(items).length+' 项，请妥善保管文件'
   }catch{status.textContent='无法生成备份，请检查所选数据与浏览器权限'}
 }
 $('#backupLoad').onclick=()=>file.click()
 async function inspect(data){
   try{
     const p=data.payload,isTransfer=p.format==='WatchDesk.transfer.1'
     if((!isTransfer&&p.format!=='WatchDesk.preferences.1')||!Number.isFinite(p.created)||await checksum(p)!==data.checksum)throw Error()
     if(p.market!==marketId){preview(null);status.textContent='市场不匹配，请切换到对应市场后恢复';return}
     if(!Object.keys(p.items).length)throw Error()
     for(const [key,raw] of Object.entries(p.items)){
       const field=fields.find(x=>x.key===key)
       if(!field||field.sensitive&&!isTransfer||typeof raw!=='string'||!field.validate(JSON.parse(raw)))throw Error()
     }
     transfer.checked=isTransfer
     preview(p)
   }catch{preview(null);status.textContent='备份格式或校验失败，未修改本机数据'}
 }
 file.onchange=async()=>{
   const f=file.files[0];file.value=''
   if(!f)return
   try{
     if(f.size>32*1024*1024)throw Error()
     await inspect(JSON.parse(await f.text()))
   }catch{preview(null);status.textContent='备份格式或校验失败，未修改本机数据'}
 }
 $('#backupApply').onclick=async()=>{
   const chosen=selected()
   if(!incoming||!chosen.length){status.textContent='请选择要恢复的项目';return}
   if(!confirm('将覆盖 '+chosen.map(f=>f.name).join('、')+' 并刷新页面。未保存的草稿会丢失，请确认文件来源可信并已备份当前数据。'))return
   const pending=incoming
   if(chosen.some(f=>!f.sensitive&&before[f.key]!=null)){
     try{await snapshot(false)}catch{if(!confirm('快照失败，仍要继续恢复吗？'))return}
   }
   if(!incoming||pending!==incoming)return
   if(chosen.some(f=>localStorage.getItem(f.key)!==before[f.key])){status.textContent='本机数据已变化，请重新选择文件';return}
   const written=[]
   try{
     for(const {key} of chosen){
       localStorage.setItem(key,incoming.items[key]);written.push(key)
     }
     if(written.includes('wd5.layout')||written.includes('wd5.paperView'))applyingCloudLayout=true
     if(written.includes('wd7.appearance'))appearanceEngine.saveTheme(JSON.parse(incoming.items['wd7.appearance']))
   }catch{
     try{
       for(const key of written.reverse())before[key]==null?localStorage.removeItem(key):localStorage.setItem(key,before[key])
       status.textContent='写入失败，已回滚。请检查本机存储空间'
     }catch{status.textContent='恢复未完成，回滚失败，请检查本机存储并重新导入'}
     return
   }
   location.reload()
 }
}
mountDeskBackup()
// Named workspaces store presentation only. The live layout remains the startup state.
{
 const panel=$('#deskPanel'),input=$('#deskName'),msg=$('#deskMsg'),list=$('#deskList')
 const key='workspaces.v1'
 const saved=read(key,[])
 let entries=Array.isArray(saved)?saved:[],undoDesk=null,editing=null
 const label=size=>['','单图','双图','三图','四图'][size]
 function snapshot(){
   return structuredClone({
     size:+layout.value,periods:independent,companions,linked,anchorTime,geometry,count,mode,extended:withExtended,
     personal:globalThis.deskPersonal?.snapshot(),widgets:globalThis.deskWidgets?.snapshot(),appearance:appearanceSnapshot(),sidebar:dashboard.captureSidebar(),paper:paperDesk.layout(),
     studies:layoutStudies.snapshot()
   })
 }
 function describe(s){
   return [label(s.size),tag(s.mode),s.sidebar.sideOff?'隐藏自选':'显示侧栏',s.paper.enabled?'模拟盘':'',({night:'深海蓝',carbon:'石墨黑',light:'浅色'})[s.appearance.theme]].filter(Boolean).join(' · ')
 }
 function commit(next){
   try{localStorage.setItem('wd5.'+key,JSON.stringify(next))}
   catch{msg.textContent='存储空间不足，未保存。请删除不用的布局后重试';return false}
   entries=next;return true
 }
 function rename(i){
   editing=i
   input.value=i==null?'':entries[i].name
   $('#deskCancelName').hidden=i==null
   $('#deskSave').textContent=i==null?'保存当前布局':'确认改名'
   if(i!=null){input.focus();input.select()}
 }
 function apply(s,quick=false){
   if(replay||wanted){msg.textContent='请结束回放或等待周期加载完成';return}
   if(!ready){msg.textContent='行情初始化中，请稍后再试';return}
   if(!quick&&(!layoutStudies.checked(s.studies)||!periods.includes(s.mode)||!label(s.size))){msg.textContent='布局内容不完整，无法切换';return}
   if(!stock.remote&&Number.isInteger(s.mode)){msg.textContent='分钟线布局需要联网标的';return}
   const previous=snapshot()
   try{
     if(!quick){
       layoutStudies.apply(s.studies)
       setAppearance(s.appearance);storeAppearance(appearanceSnapshot())
       window.dispatchEvent(new Event('wd-theme'))
       withExtended=!useFutu&&s.extended
       count=s.count
     }
     layout.value=s.size
     companions=[...s.companions]
     independent.splice(0,3,...s.periods)
     Object.assign(geometry,{left:false,side:310,x:50,y:50},s.geometry)
     anchorTime=!!s.anchorTime;store('anchorTime',anchorTime)
     linked=s.linked;showLink()
     store('linked',linked);store('geometry',geometry)
     paperDesk.applyLayout(s.paper)
     dashboard.applySidebar(s.sidebar)
     if(s.widgets||quick)globalThis.deskWidgets?.apply(s.widgets,quick)
     // Widget anchors move sidebar nodes. Apply the saved order once they settle.
     if(!quick&&s.personal)globalThis.deskPersonal?.apply(s.personal)
     requestedPeriod=s.mode
     build();requestedPeriod=null
     if(s.mode!==mode)setPeriod(String(s.mode))
     else refresh()
     saveLayout()
     store('paperView',paperDesk.layout())
     undoDesk=previous
     panel.close()
   }catch(e){msg.textContent=e.message}
 }
 function storeAppearance(v){appearanceEngine.saveTheme(v);localStorage.setItem('wd7.appearance',JSON.stringify(v))}
 function action(text,fn){
   const b=document.createElement('button')
   b.textContent=text;b.onclick=fn
   return b
 }
 function render(){
   const s=snapshot()
   $('#deskDock').value=geometry.left?'left':'right'
   for(const [id,axis,defaultValue] of dimensions){
     const slider=$(id)
     slider.value=geometry[axis]||defaultValue
     slider.nextElementSibling.value=slider.value+(axis==='side'?'px':'%')
   }
   $('#deskSize').value=s.size
   $('#deskAnchor').checked=anchorTime
   $('#deskAnchor').disabled=s.size===1
   $('#deskLink').checked=s.linked
   $('#deskLink').disabled=s.size===1
   const xSlider=$('#deskX'),ySlider=$('#deskY')
   xSlider.disabled=s.size===1
   xSlider.parentElement.title=s.size===1?'单图模式无需左右分屏':''
   ySlider.disabled=s.size<3
   ySlider.parentElement.title=s.size<3?'三图或四图模式可用上下分屏':''
   $('#deskSide').checked=!s.sidebar.sideOff
   $('#deskPaper').checked=s.paper.enabled
   globalThis.deskWidgets?.renderDesk?.()
   $('#deskOverview').textContent=(globalThis.cryptoMarket?'虚拟货币':cn?'A 股':'美股')+'  /  '+describe(s)
   $('#deskUndo').disabled=!undoDesk
   list.replaceChildren()
   if(!entries.length)list.textContent='还没有保存的布局。调整图表后，输入名称即可保存。'
   entries.forEach((item,i)=>{
     const row=document.createElement('div'),info=document.createElement('button')
     const title=document.createElement('b'),meta=document.createElement('small')
     i18n.own(title).textContent=item.name;meta.textContent=describe(item)
     info.append(title,meta);info.onclick=()=>apply(item)
     info.title=layoutStudies.summary(item.studies)
     row.append(info,action('应用',()=>apply(item)),action('更新',()=>{
       if(!confirm('用当前工作台覆盖「'+item.name+'」？'))return
       if(commit(entries.map((v,j)=>i===j?{...snapshot(),name:item.name}:v))){rename(null);render();msg.textContent='已更新 '+item.name}
     }),action('改名',()=>rename(i)),action('删除',()=>{
       if(confirm('删除布局「'+item.name+'」？当前画面将保留。')&&commit(entries.filter((_,j)=>j!==i))){rename(null);render();msg.textContent='布局已删除'}
     }))
     list.append(row)
   })
   $('#deskPresets').replaceChildren(...[['专注看图',1,true,false],['双图对照',2,false,false],['四图联动',4,true,false],['模拟交易',1,false,true]].map(([title,size,sideOff,enabled])=>action(title,()=>{
     const p=snapshot()
     p.size=size;p.linked=true;p.geometry={};p.periods=[null,null,null];p.companions=[]
     p.sidebar.sideOff=sideOff;p.paper={enabled,order:enabled,fold:false}
     apply(p,true)
   })))
 }
 function open(){
   if(replay||document.querySelector('dialog[open]:not(#preferences)'))return
   msg.textContent='';rename(null);render();panel.showModal()
 }
 const dimensions=[['#deskWidth','side',310],['#deskX','x',50],['#deskY','y',50]]
 $('#deskGeometry').oninput=()=>{
   geometry.left=$('#deskDock').value==='left'
   for(const [id,axis] of dimensions){
     const slider=$(id)
     geometry[axis]=+slider.value
     slider.nextElementSibling.value=slider.value+(axis==='side'?'px':'%')
   }
   resizeBoards()
 }
 $('#deskGeometry').onchange=()=>store('geometry',geometry)
 $('#deskCancelName').onclick=()=>rename(null)
 $('#deskControls').onchange=e=>{
   if(!ready||wanted||replay){render();msg.textContent='请等待行情加载完成后调整布局';return}
   if(editing==null)msg.textContent='已调整当前工作台，保存为命名布局后可随时调用。'
   if(e.target.id==='deskSize'){layout.value=e.target.value;build()}
   if(e.target.id==='deskAnchor'){
     anchorTime=e.target.checked;store('anchorTime',anchorTime)
     for(const tile of tiles){tile.offset=0;tile.drag=null}
     draw()
   }
   if(e.target.id==='deskLink')$('#linkTime').click()
   if(e.target.id==='deskPaper')$('#paperOpen').click()
   if(e.target.id==='deskSide')$('#sideToggle').click()
   render()
 }
 $('#deskOpen').onclick=open
 $('#deskClose').onclick=()=>panel.close()
 $('#deskUndo').onclick=()=>{if(undoDesk)apply(undoDesk)}
 $('#deskSave').onclick=()=>{
   const name=input.value.trim()
   if(!name||entries.some((v,i)=>i!==editing&&v.name===name)){msg.textContent='请输入未使用的布局名称';input.focus();return}
   if(!ready||replay||wanted){msg.textContent='请在行情加载完成且退出回放后保存';return}
   const next=editing==null?[{...snapshot(),name},...entries]:entries.map((v,i)=>i===editing?{...v,name}:v)
   if(commit(next)){rename(null);render();msg.textContent='已保存 '+name}
 }
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('#deskSave').click()}
 document.addEventListener('keydown',e=>{
   if(!e.isComposing&&!e.target.closest('input,textarea,select,[contenteditable]')&&e.altKey&&e.code==='KeyL'&&!e.repeat&&!e.ctrlKey&&!e.metaKey){e.preventDefault();open()}
 })
 window.addEventListener('pagehide',()=>{if(!applyingCloudLayout&&ready&&!replay){saveLayout();store('paperView',paperDesk.layout())}})
 window.addEventListener('DOMContentLoaded',()=>{
   const p=read('paperView',null)
   if(!p||typeof p.enabled!=='boolean')return
   const side=dashboard.captureSidebar()
   paperDesk.applyLayout(p)
   dashboard.applySidebar(side)
 })
}
// A-share review desk shares the existing watch groups and monitoring engine.
if(cn){
 const desk=$('#reviewDesk'),body=$('#rvBody'),hint=$('#rvHint'),filter=$('#rvFilter'),query=$('#rvQuery'),day=$('#rvDay')
 const tabs=[...$('#rvTabs').children].filter(b=>!b.id).concat($('#auctionTab'),$('#tierTab'),$('#strongTab'),$('#conceptTab'),$('#yesterdayTab'),$('#fundRankTab'),$('#smartTab')),actions=$('#rvActions'),stats=$('#rvStats')
 const notes=read('reviewNotes',{}),selected=new Set()
 let tab=0,revision=0,payload=null
 const compare=$('#rvCompare'),prior=$('#rvPrior')
 let comparing=false,comparison=null
 let autoDay=true
 function session(date,previous=false){
   const d=new Date(date)
   if(previous)d.setUTCDate(d.getUTCDate()-1)
   while(!market.tradingDay(d.toISOString().slice(0,10),true).open)d.setUTCDate(d.getUTCDate()-1)
   return d.toISOString().slice(0,10)
 }
 function setPrior(){
   if(day.value)prior.max=prior.value=session(day.value,true)
 }
 function comparisonView(){
   const titles={both:'两日均上榜',added:'本期新增',absent:'本期未上榜'}
   stat('基准 → 本期涨停',(comparison.both.length+comparison.absent.length)+' → '+(comparison.both.length+comparison.added.length))
   for(const key of Object.keys(titles))stat(titles[key],comparison[key].length)
   const stamp=r=>r?r.streak+' 板 · '+fmt(r.price)+' 元':'—'
   for(const [key,items] of Object.entries(comparison)){
     if(filter.value&&filter.value!==key)continue
     const shown=items.filter(({name,before,after})=>match(name,before?.title,after?.title,before?.industry,after?.industry))
     if(!shown.length)continue
     body.append(node('h4',titles[key]+' · '+shown.length+' 只'))
     const grid=node('div','','rvCompareGrid')
     grid.append(node('small','股票 / 行业'),node('small',prior.value+' 基准'),node('small',day.value+' 本期'),node('small','操作'))
     for(const {name,before,after} of shown){
       const r=after||before
       const title=node('div',r.title+' · '+name)
       title.prepend(pickBox(r))
       title.append(node('small',r.industry))
       grid.append(title,node('span',stamp(before)),node('span',stamp(after),after?'rvUp':''),stockActions(r))
     }
     body.append(grid)
   }
 }
 const node=(tag,text='',cls='')=>{
   const el=document.createElement(tag)
   el.className=cls;el.textContent=text;return el
 }
 function button(text,fn,cls=''){
   const b=node('button',text,cls);b.onclick=fn;return b
 }
 const match=(...values)=>[...values,...values.map(i18n.t)].join(' ').toUpperCase().includes(query.value.trim().toUpperCase())
 const pct=n=>(n>0?'+':'')+n.toFixed(2)+'%'
 const amount=n=>Number.isFinite(n)?(n/1e8).toFixed(2)+' 亿':'—'
 const local=name=>stocks.find(s=>s.remote&&s.name===name)
 const watched=()=>stocks.filter(s=>s.remote)
 function open(name){
   desk.close()
   const item=local(name)
   if(item)choose(item)
   else openName(name)
 }
 function stat(label,value,tone){
   const el=node('div',label,tone==='up'?'rvStatUp':tone==='down'?'rvStatDown':'rvStatNeutral'),v=node('strong',value)
   if(tone==='up'){const c=contrast(up);v.style.color=c;el.style.setProperty('--stat-tone',c)}
   else if(tone==='down'){const c=contrast(down);v.style.color=c;el.style.setProperty('--stat-tone',c)}
   else if(tone==='neutral')v.style.color='var(--text-ui,inherit)'
   el.append(v);stats.append(el)
 }
 function options(list){
   filter.replaceChildren(...list.map(([value,text])=>new Option(text,value)))
 }
 function alerts(names,rule){
   desk.close()
   $('#alarmBtn').click()
   if(!names.length)return
   scopeSelect.value='manual'
   for(const box of picker.querySelectorAll('input'))box.checked=names.includes(box.value)
   kind.value=rule?'formula':'gold';$('#fastN').value=5;$('#slowN').value=20
   if(rule)$('#condition').value=rule
   for(const [i,box] of checks.entries())box.checked=cnPeriods[i]==='D'
   alarmForm()
 }
 let scanAlerts=null
 deskTools.scanPicks=(items,rule,alarm)=>{
   if(alarm&&items.every(r=>local(r.name)))return alerts(items.map(r=>r.name),rule)
   picks.clear()
   for(const r of items)picks.set(r.name,r.title||r.name)
   $('#pickReview').click()
   scanAlerts=rule
 }
 const picks=new Map(),pickDialog=$('#pickDialog'),destination=$('#pickGroup'),newName=$('#pickName')
 const startPick=$('#pickStart'),alarmPick=$('#pickAlarm'),pickStatus=$('#pickStatus')
 let busy=false,stopping=false,finished=false,batch=[],pending=[],targetGroup=''
 function pickBox(r){
   const box=node('input','','rvPick')
   box.type='checkbox';box.value=r.name;box.dataset.title=r.title
   box.setAttribute('aria-label','勾选 '+r.title+' '+r.name)
   box.checked=picks.has(r.name)
   box.onchange=()=>{
     if(box.checked)picks.set(r.name,r.title)
     else picks.delete(r.name)
     syncPicks()
   }
   return box
 }
 function syncPicks(){
   const boxes=body.querySelectorAll('.rvPick')
   $('#pickBar').hidden=![0,4,5,6,7,8,9].includes(tab)||(!boxes.length&&!picks.size)
   for(const b of boxes)b.checked=picks.has(b.value)
   $('#pickAll').disabled=![...boxes].some(b=>!b.checked)
   $('#pickNone').disabled=$('#pickReview').disabled=!picks.size
   $('#pickTotal').textContent='已选 '+picks.size+' 只'
 }
 $('#pickAll').onclick=()=>{
   for(const b of body.querySelectorAll('.rvPick'))picks.set(b.value,b.dataset.title)
   syncPicks()
 }
 $('#pickNone').onclick=()=>{picks.clear();syncPicks()}
 function previewPicks(){
   const existing=batch.filter(local).length
   $('#pickSummary').textContent='已选 '+batch.length+' 只 · 已在自选 '+existing+' 只 · 待添加 '+(batch.length-existing)+' 只'
   startPick.disabled=!batch.length
   $('#pickItems').replaceChildren(...batch.map(name=>{
     const row=node('div')
     const remove=button('移除',()=>{
       picks.delete(name);batch=batch.filter(n=>n!==name);syncPicks();previewPicks()
     })
     remove.title='从本次选择中移除'
     row.append(node('span',picks.get(name)+' · '+name),node('small',local(name)?'已在自选':'待添加'),remove)
     return row
   }))
 }
 $('#pickReview').onclick=()=>{
   scanAlerts=null
   batch=[...picks.keys()];finished=false
   destination.replaceChildren(new Option('仅加入全部自选',''),new Option('＋ 新建分组','new'),...lists.groups.map((g,i)=>i18n.own(new Option(g.name,String(i)))))
   newName.hidden=true;newName.value=''
   destination.disabled=newName.disabled=false
   pickStatus.textContent='已有股票会直接复用。添加后可继续设置预警。'
   startPick.hidden=false;alarmPick.hidden=true
   startPick.textContent='确认加入'
   previewPicks();pickDialog.showModal()
 }
 destination.onchange=()=>{newName.hidden=destination.value!=='new';if(!newName.hidden)newName.focus()}
 pickDialog.oncancel=e=>{if(busy)e.preventDefault()}
 const pickClose=$('#pickClose')
 pickClose.onclick=()=>{
   if(!busy)return pickDialog.close()
   stopping=true;pickClose.disabled=true
   pickStatus.textContent='正在停止，等待已发出的请求结束…'
 }
 pickDialog.onclose=()=>{
   if(!finished)return
   for(const name of batch)if(local(name))picks.delete(name)
   if(!desk.open)return
   const top=body.scrollTop
   paint();body.scrollTop=top
 }
 alarmPick.onclick=()=>{
   const ok=batch.filter(local)
   pickDialog.close();alerts(ok,scanAlerts)
 }
 startPick.onclick=async()=>{
   if(busy)return
   if(!finished){
     if(destination.value==='new'){
       targetGroup=newName.value.trim()
       if(!targetGroup||targetGroup==='全部自选'||lists.groups.some(g=>g.name===targetGroup)){
         pickStatus.textContent='请填写不重复的分组名称';newName.focus();return
       }
     }else targetGroup=destination.value?lists.groups[Number(destination.value)].name:''
     pending=batch.slice()
   }
   busy=true;stopping=false
   pickClose.textContent='停止添加'
   pickStatus.textContent='正在处理 0 / '+pending.length
   startPick.disabled=destination.disabled=newName.disabled=true
   alarmPick.hidden=true
   const labels=new Map()
   $('#pickItems').replaceChildren(...batch.map(name=>{
     const row=node('div'),state=node('small',local(name)?'已在自选':'等待加载')
     labels.set(name,state);row.append(node('span',picks.get(name)+' · '+name),state)
     return row
   }))
   const total=pending.length
   try{
     pending=await importReview(pending,local,name=>load(name,false,true),(name,ok,done)=>{
       labels.get(name).textContent=ok?'已在自选':'加载失败'
       if(!stopping)pickStatus.textContent='正在处理 '+done+' / '+total
     },()=>stopping)
     const success=batch.filter(local)
     if(targetGroup&&success.length){
       let group=lists.groups.find(g=>g.name===targetGroup)
       if(!group){group={name:targetGroup,names:[]};lists.groups.push(group)}
       group.names=[...new Set([...group.names,...success])]
       store('lists',lists);showGroups();renderList()
     }
     finished=true
     for(const name of pending)if(i18n.source(labels.get(name))==='等待加载')labels.get(name).textContent='未添加'
     const summary=success.length+' 只已在'+(targetGroup?'「'+targetGroup+'」':'全部自选')+' · 未完成 '+pending.length+' 只'
     $('#pickSummary').textContent=summary
     pickStatus.textContent=pending.length?'未完成项保留勾选，可单独重试。':'已完成，当前主图保持不变。'
     startPick.hidden=!pending.length;startPick.textContent=stopping?'继续添加':'重试失败项'
     alarmPick.hidden=!success.length
     if(success.length>cnSymbolMax)pickStatus.textContent+=' 预警一次最多 30 只，请在表单中缩小范围。'
   }finally{
     busy=false;pickClose.textContent='关闭';startPick.disabled=pickClose.disabled=false
   }
 }
 function stockActions(r){
   const controls=node('div','','rvStockActions')
   controls.append(button('详情',()=>globalThis.cnView.profile(r.name,r.title)),button(local(r.name)?'看图':'加自选看图',()=>open(r.name)))
   return controls
 }
 function ladder(rows){
   const max=Math.max(0,...rows.map(x=>x.streak)),first=rows.filter(x=>x.streak===1).length
   stat('涨停池',rows.length);stat('首板',first);stat('连板',rows.length-first);stat('最高连板',max?max+' 板':'—')
   const list=rows.filter(x=>match(x.title,x.name,x.industry)&&(!filter.value||(filter.value==='first'?x.streak===1:x.streak>1)))
   for(const n of [...new Set(list.map(x=>x.streak))].sort((a,b)=>b-a)){
     const group=list.filter(x=>x.streak===n)
     body.append(node('h4',(n===1?'首板':n+' 连板')+' · '+group.length+' 只'))
     const grid=node('div','','rvGrid')
     if(group.length<4)grid.classList.add('rvCompact')
     for(const r of group){
       const card=node('div','','rvCard')
       const head=node('div','','rvLine')
       const label=node('label',r.title)
       label.prepend(pickBox(r))
       head.append(label,node('b',pct(r.change),'rvUp'))
       card.append(head,node('small',r.name+' · '+r.industry+' · '+fmt(r.price)),node('span','首封 '+r.first+' · 炸板 '+r.breaks+' 次'),node('span','封单 '+amount(r.fund)))
       card.append(stockActions(r))
       grid.append(card)
     }
     body.append(grid)
   }
 }
 function heat(rows){
   const baseKey=r=>String(r.title||'').replace(/[ⅡⅢ]+$/,'')+'|'+Number(r.change).toFixed(2)+'|'+(r.leader||'')
   const seen=new Map()
   for(const r of rows){
     const k=baseKey(r),prev=seen.get(k)
     if(!prev||(/[ⅡⅢ]+$/.test(prev.title)&&!/[ⅡⅢ]+$/.test(r.title)))seen.set(k,r)
   }
   const unique=[...seen.values()]
   const sorted=unique.filter(x=>match(x.title,x.leader,x.name))
   sorted.sort((a,b)=>filter.value==='cash'?b.amount-a.amount:filter.value==='loss'?a.change-b.change:b.change-a.change)
   const upCount=unique.filter(r=>r.change>0).length,downCount=unique.filter(r=>r.change<0).length
   stat('板块样本',unique.length,'neutral')
   stat('上涨',upCount,'up')
   stat('下跌',downCount,'down')
   stat('平盘',unique.filter(r=>!r.change).length,'neutral')
   if(unique.length){
     const upPct=Math.round(100*upCount/unique.length),downPct=Math.round(100*downCount/unique.length)
     const meter=node('div','','rvBreadthMeter')
     const top=node('div','','rvBreadthLabels')
     const uLab=node('span','涨 '+upPct+'%'),dLab=node('span','跌 '+downPct+'%')
     uLab.style.color=contrast(up);dLab.style.color=contrast(down)
     top.append(uLab,dLab)
     const track=node('i','','breadthTrack')
     track.style.background=contrast(down)
     const fill=node('span')
     fill.style.width=upPct+'%';fill.style.background=contrast(up)
     track.append(fill);meter.append(top,track);stats.append(meter)
   }
   if(!sorted.length)return
   const grid=node('div','','rvHeat')
   for(const r of sorted){
     const summary='成交额 '+amount(r.amount)+(r.members?' · 成分股 '+r.members:' · 涨 '+r.rising+' / 跌 '+r.falling)
     const card=button('',()=>{
       actions.replaceChildren(node('span',r.title+' · '+summary))
       if(r.name)actions.append(button(r.board?'板块联动':'领涨股行业对比',()=>globalThis.cnView.peers(r.name,r.leader,r.board,r.title)))
       if(r.name)actions.append(button((local(r.name)?'查看':'加自选并查看')+' · '+r.leader,()=>open(r.name)))
       for(const tile of grid.children)tile.setAttribute('aria-pressed',String(tile===card))
     })
     card.setAttribute('aria-pressed','false')
     card.style.backgroundColor=r.change?(r.change>0?'rgba(211,51,77,':'rgba(0,139,114,')+Math.min(.95,.62+Math.abs(r.change)*.12)+')':'#4b5668'
     card.append(node('b',r.title),node('strong',pct(r.change)),node('span',r.leader||'—'))
     card.title=summary
     grid.append(card)
   }
   body.append(grid)
 }
 function watch(){
   const items=watched().filter(s=>match(s.name,s.title,notes[s.name]?.text)&&
     (!filter.value||(filter.value==='star'?notes[s.name]?.star:lists.groups[Number(filter.value)]?.names.includes(s.name))))
   items.sort((a,b)=>Number(!!notes[b.name]?.star)-Number(!!notes[a.name]?.star))
   const names=()=>watched().filter(s=>selected.has(s.name)).map(s=>s.name)
   const count=node('b'),group=node('select')
   group.setAttribute('aria-label','目标分组')
   group.append(new Option('选择目标分组',''),...lists.groups.map((g,i)=>i18n.own(new Option(g.name,String(i)))))
   const assign=button('加入分组',()=>{
     const g=lists.groups[Number(group.value)]
     if(!g||!group.value)return
     g.names=[...new Set([...g.names,...names()])]
     store('lists',lists);renderList();hint.textContent='已加入「'+g.name+'」';paint()
   })
   const alarm=button('创建批量预警',()=>alerts(names()),'on')
   function sync(){
     count.textContent='已选 '+names().length
     manage.textContent=names().length?'新建分组':'管理分组'
     assign.disabled=!names().length||!group.value;alarm.disabled=!names().length
   }
   group.onchange=sync
   const manage=button('管理分组',()=>{
     const chosen=names()
     desk.close();$('#manageGroups').click()
     if(chosen.length){
       editGroup.value='';fillGroup()
       for(const box of $('#members').querySelectorAll('input'))box.checked=chosen.includes(box.value)
       $('#groupName').focus()
     }
   })
   actions.append(count,button('全选结果',()=>{items.forEach(s=>selected.add(s.name));paint()}),button('清空选择',()=>{selected.clear();paint()}),group,assign,manage,alarm)
   sync()
   for(const item of items){
     const name=item.name,info=notes[name]??={},row=node('div','','rvWatch')
     const box=node('input');box.type='checkbox';box.checked=selected.has(name);box.setAttribute('aria-label','选择'+item.title)
     box.onchange=()=>{if(box.checked)selected.add(name);else selected.delete(name);sync()}
     const star=button(info.star?'★':'☆',()=>{info.star=!info.star;store('reviewNotes',notes);paint()},'rvStar')
     star.title=info.star?'取消重点关注':'重点关注'
     const note=node('input');note.value=info.text||'';note.placeholder='记录关注理由';note.maxLength=100
     note.setAttribute('aria-label',item.title+' 备注')
     note.oninput=()=>{info.text=note.value;store('reviewNotes',notes)}
     const groups=lists.groups.filter(g=>g.names.includes(name)).map(g=>g.name)
     const titleBtn=button(item.title+' · '+name,()=>open(name),'rvSymBtn')
     const profileCell=item.index?node('span','','rvSpacer'):button('详情',()=>globalThis.cnView.profile(name,item.title),'rvDetailBtn')
     row.append(box,star,titleBtn,profileCell,groups.length?i18n.own(node('small',groups.join(' / '),'rvGroupTag')):node('small','未分组','rvGroupTag'),note)
     body.append(row)
   }
 }
 function monitor(){
   const states=rules.map(r=>{
     const item=local(r.name),status=ruleState(r,item)
     const tick=ticks.get(r.name)
     const distance=r.active&&!r.period&&priceRule(r)&&tick&&Math.abs(Date.now()-tick.time)<=90000?Math.abs(tick.price/r.level-1):null
     return {r,status,item,distance,near:distance!==null&&distance<=.01,attention:r.active&&(!item||r.error||status.startsWith('等待'))}
   })
   stat('已启用',rules.filter(r=>r.active).length);stat('接近目标价',states.filter(s=>s.near).length);stat('待检查',states.filter(s=>s.attention).length);stat('已暂停',rules.filter(r=>!r.active).length)
   actions.append(button('新建 / 管理预警',()=>alerts([]),'on'))
   if(filter.value==='log'){
     for(const line of historyLog.filter(x=>match(x)))body.append(node('div',line,'rvLine'))
     return
   }
   const result=states.filter(s=>match(s.item?.title,description(s.r),s.status)&&(!filter.value||({active:s.r.active,paused:!s.r.active,near:s.near,attention:s.attention})[filter.value]))
   function toggle(list,active){
     for(const {r} of list)if(!r.missing&&r.active!==active){r.active=active;resetCN(r)}
     saveRules();syncMonitoring();if(active)queueSnapshot();paint()
   }
   for(const active of [false,true]){
     const subset=result.filter(s=>s.r.active!==active)
     if(subset.length)actions.append(button((active?'启用':'暂停')+'筛选结果 · '+subset.length,()=>toggle(subset,active)))
   }
   for(const s of result.sort((a,b)=>Number(b.near)-Number(a.near))){
     const line=node('div','','rvLine')
     line.append(node('span',(s.item?.title||'')+' '+description(s.r)),node('small',(s.distance!==null?'距目标 '+(s.distance*100).toFixed(2)+'% · ':'')+s.status),button(s.r.active?'暂停':'启用',()=>toggle([s],!s.r.active)))
     body.append(line)
   }
 }
 let metric='score',focusDate=''
 const metrics={score:'情绪分',promotion:'晋级率',failure:'炸板率',height:'最高连板'}
 const showMetric=(v,key)=>v===null?'—':key==='height'?v+' 板':v.toFixed(1)+(key==='score'?' 分':'%')
 function moodChart(points){
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
   svg.setAttribute('viewBox','0 0 860 172')
   svg.setAttribute('role','img')
   svg.setAttribute('aria-label',metrics[metric]+'趋势，详细数值见下表')
   const max=metric==='height'?Math.max(2,...points.map(p=>p.height||0)):100
   const x=i=>54+766*i/Math.max(1,points.length-1),y=v=>132-104*v/max
   function add(tag,attrs,label){
     const el=document.createElementNS(svg.namespaceURI,tag)
     for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value)
     if(label!=null)el.textContent=label
     svg.append(el)
   }
   const color=metric==='failure'?'#ed9162':'var(--accent-ui)'
   for(const v of [0,Math.ceil(max/2),max]){
     add('line',{x1:38,x2:840,y1:y(v),y2:y(v),stroke:'var(--edge-ui)'})
     add('text',{x:17,y:y(v)+4},v)
   }
   points.forEach((p,i)=>{
     const v=p[metric],prev=points[i-1]?.[metric]
     if(p.date===focusDate)add('rect',{x:x(i)-26,y:5,width:52,height:158,rx:6,fill:'var(--wash-ui)'})
     add('text',{x:x(i),y:154},p.date.slice(5))
     if(v===null){add('text',{x:x(i),y:84},'—');return}
     if(prev!=null)add('line',{x1:x(i-1),x2:x(i),y1:y(prev),y2:y(v),stroke:color,'stroke-width':2.5})
     add('circle',{cx:x(i),cy:y(v),r:4,fill:color})
     add('text',{x:x(i),y:y(v)-10},metric==='height'?v:v.toFixed(1))
   })
   const wrap=node('div','','rvPlot')
   wrap.append(svg);body.append(wrap)
 }
 function moodView(points){
   const p=points.find(r=>r.date===focusDate)||points.at(-1)
   focusDate=p.date
   for(const [key,title] of Object.entries(metrics)){
     stat(title,showMetric(p[key],key))
     const b=button(title,()=>{metric=key;paint()})
     b.setAttribute('aria-pressed',String(metric===key));actions.append(b)
   }
   stat('二板家数',p.seconds??'—');stat('涨停行业数',p.breadth||'—')
   const prev=points[points.indexOf(p)-1]
   if(Number.isFinite(p.score)){
     const bar=node('div','','auctionMood'),meter=node('meter')
     meter.min=0;meter.max=100;meter.value=p.score
     meter.setAttribute('aria-label',i18n.t('情绪分'))
     const delta=Number.isFinite(prev?.score)?p.score-prev.score:null
     bar.append(node('b','情绪分 '+p.score.toFixed(1)),meter,node('span','较前日 '+(delta==null?'—':(delta>0?'+':'')+delta.toFixed(1))))
     body.append(bar)
   }
   actions.prepend(node('b',p.date+' · 趋势'))
   moodChart(points)
   body.append(node('small','情绪分 =（晋级率 + 封板率）÷ 2，按百分制展示 · 点击日期行查看明细'))
   const table=node('div','','rvMoodTable')
   const header=node('div','','rvMoodRow')
   for(const label of ['交易日','涨停','晋级 / 前日涨停','晋级率','炸板 / 触板','炸板率','最高连板','情绪分'])header.append(node('span',label))
   table.append(header)
   for(const row of [...points].reverse()){
     const b=button('',()=>{
       const scroll=body.scrollTop
       focusDate=row.date;paint();body.scrollTop=scroll
       body.querySelector('.rvMoodRow[aria-pressed=true]').focus({preventScroll:true})
     },'rvMoodRow')
     b.title=row.reason||row.date
     b.setAttribute('aria-pressed',String(row===p))
     const advance=row.advanced?row.advanced.length+' / '+row.base:'—'
     const broken=row.failed?row.failed.length+' / '+(row.total+row.failed.length):'—'
     for(const val of [row.date.slice(5)+(row.stale?' 缓存':''),row.total??'—',advance,showMetric(row.promotion,'promotion'),broken,showMetric(row.failure,'failure'),showMetric(row.height,'height'),showMetric(row.score,'score')])b.append(node('span',val))
     table.append(b)
   }
   body.append(table)
   if(p.reason)body.append(node('p',p.date+' · '+p.reason))
   const detail=node('div','','rvMoodDetail')
   for(const [title,list] of [['晋级股',p.advanced],['炸板股',p.failed]]){
     const box=node('div')
     box.append(node('h4',p.date+' · '+title+' · '+(list?list.length+' 只':'数据不足')))
     for(const r of list||[]){
       const b=button(r.title+(r.streak?' '+r.streak+'板':''),()=>open(r.name))
       b.title=r.name+' · '+(r.industry||'')+(local(r.name)?' · 查看图表':' · 加入自选并查看')
       const chip=node('span','','rvChip')
       chip.append(pickBox(r),b);box.append(chip)
     }
     detail.append(box)
   }
   body.append(node('small','点击股票将加入自选并查看图表。'),detail)
   body.append(node('p','晋级率 = 前一交易日涨停股中连板数增加一板的比例。炸板率 = 炸板股数 ÷（涨停股数 + 炸板股数）。情绪分 = 晋级率与封板率的等权平均 × 100，封板率为 1 减炸板率。仅描述样本，缺失或冲突的指标显示为 —。'))
 }
 async function loadMood(id,force){
   if(!day.value||!day.validity.valid){hint.textContent='请选择有效截止日期';return}
   const size=Number(filter.value)
   const suffix=force?'&refresh=1':''
   hint.textContent='正在核对上证指数交易日…'
   try{
     const index=await api('history?q=000001.SH'+suffix)
     if(id!==revision)return
     const dates=index.data.map(r=>r.date).filter(d=>d<=day.value).slice(-size-1)
     if(dates.length<2)throw Error('可用交易日不足，请选择较近的日期')
     const pools={},failed={},jobs=[]
     for(const d of [...dates].reverse()){
       jobs.push([pools,'review',d])
       if(d!==dates[0])jobs.push([failed,'broken',d])
     }
     const total=jobs.length
     let done=0
     async function worker(){
       while(jobs.length&&id===revision){
         const [dest,route,d]=jobs.shift()
         const endpoint=route+'?q='+d.replaceAll('-','')+suffix
         dest[d]=await api(endpoint).catch(()=>null)
         if(!dest[d]&&id===revision)dest[d]=await api(endpoint).catch(()=>null)
         if(id!==revision)return
         hint.textContent='正在获取涨停池和炸板池 · '+(++done)+' / '+total
       }
     }
     await Promise.all([worker(),worker(),worker()])
     if(id!==revision)return
     payload=dates.slice(1).map((d,i)=>moodPoint(d,pools[dates[i]],pools[d],failed[d]))
     const incomplete=payload.filter(r=>r.score===null).length
     hint.textContent='东方财富 · 按上证指数交易日，截至 '+dates.at(-1)+(index.stale?'（指数旧缓存）':'')+' · 盘中数据会变化'+(incomplete?' · '+incomplete+' 日数据不足，请尝试刷新':'')
     focusDate=dates.at(-1)
     paint()
   }catch(e){if(id===revision)hint.textContent='无法载入市场情绪 · '+e.message}
 }
 const defaults=[20,20,15,15,10,10,10]
 const factorNames=['竞价涨幅','竞价额占前日流通市值','行业涨停家数','封板稳定性','行业连板地位','封单占成交额','流通规模']
 const savedWeights=read('auctionWeights',null)
 let weights=Array.isArray(savedWeights)&&savedWeights.length===7&&savedWeights.every(n=>Number.isInteger(n)&&n>=0&&n<=100)&&savedWeights.some(Boolean)?savedWeights:defaults
 let minScore=0,minCash=0,hideST=true,collecting=false
 const archive=read('auctionDays.v1',[])
 const sessions=new Map()
 if(Array.isArray(archive))for(const dayData of archive.slice(0,10)){
   if(!/^20\d\d-\d\d-\d\d$/.test(dayData?.date)||!Array.isArray(dayData.pool)||dayData.pool.length>500||
     !dayData.pool.every(r=>/^\d{6}\.(SH|SZ|BJ)$/.test(r?.name)&&typeof r.title==='string'&&Number.isInteger(r.streak))||
     !dayData.samples||typeof dayData.samples!=='object')continue
   const samples={}
   for(const r of dayData.pool){
     const b=dayData.samples[r.name]
     if(b&&auctionSample(dayData.date,{...b,price:b.open,amountWan:b.amount/10000},b.time))samples[r.name]=b
   }
   const after={}
   for(const name of Object.keys(samples)){
     const quote=dayData.after?.[name]
     if(quote&&Number.isFinite(quote.time)&&Number.isFinite(quote.price)&&quote.price>0&&quote.time>samples[name].time&&
       etStamp(quote.time).slice(0,10)===dayData.date&&etStamp(quote.time).slice(11,16)>='09:30')after[name]=quote
   }
   if(Object.keys(samples).length)sessions.set(dayData.date,{...dayData,samples,after})
 }
 function saveDay(d){
   sessions.set(d.date,d)
   const days=[...sessions.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10)
   for(const date of sessions.keys())if(!days.some(x=>x.date===date))sessions.delete(date)
   try{localStorage.setItem('wd5.auctionDays.v1',JSON.stringify(days));return true}catch{return false}
 }
 function tier(r){
   if(!r.group)return '—'
   if(r.streak===1)return '首板'
   if(r.group.size===1)return '独立连板'
   if(r.streak===r.group.top)return '行业最高板'
   return r.streak===r.group.top-1?'次高梯队':'跟随梯队'
 }
 function auctionControls(){
   const box=node('details','','auctionConfig')
   box.append(node('summary','评分权重与筛选'))
   const form=node('form','','auctionForm')
   const inputs=[...factorNames,'最低评分','最低竞价额（万元）'].map((text,i)=>{
     const label=node('label',text),input=node('input')
     input.type='number';input.required=true;input.min='0';input.max=i===8?'99999999':'100'
     input.value=String([...weights,minScore,minCash][i])
     label.append(input);form.append(label);return input
   })
   const st=node('input'),label=node('label','排除 ST')
   st.type='checkbox';st.checked=hideST;label.prepend(st)
   const reset=button('恢复默认',()=>{weights=defaults;minScore=minCash=0;hideST=true;store('auctionWeights',weights);paint()})
   reset.type='button'
   form.append(label,node('button','应用条件'),reset)
   form.onsubmit=e=>{
     e.preventDefault()
     const values=inputs.map(el=>el.valueAsNumber)
     if(!values.slice(0,7).some(Boolean)){inputs[0].focus();hint.textContent='权重不能全部为零';return}
     weights=values.slice(0,7);minScore=values[7];minCash=values[8];hideST=st.checked
     store('auctionWeights',weights);paint()
   }
   box.append(form,node('p','前一交易日涨停股为样本。七项均按百分制封顶，权重归一化。涨幅每个百分点加 5 分，基准 50 分；竞价额占流通市值 1% 得满分；行业每只涨停股 20 分；每次炸板扣 20 分；板数除以行业最高板；封单额除以成交额；流通市值从 10 亿起每增十倍扣 25 分。缺项不排名。'))
   return box
 }
 function auctionView(d){
   const ranked=auctionRank(d.pool,d.samples,weights)
   const fits=r=>match(r.name,r.title,r.industry||'')&&(!hideST||!/^\*?ST/i.test(r.title))&&
     (!minCash||r.bid?.amount>=minCash*10000)&&(!minScore||r.score>=minScore)&&
     (!filter.value||filter.value==='rated'&&r.score!=null||filter.value==='multi'&&r.streak>1||filter.value==='up'&&r.gap>0)
   const visible=ranked.filter(fits)
   stat('前日涨停',d.pool.length);stat('已采集',Object.keys(d.samples).length)
   stat('可评分',ranked.filter(r=>r.score!=null).length);stat('筛选结果',visible.length)
   const tracked=visible.filter(r=>r.bid&&d.after?.[r.name]?.price>0)
   if(tracked.length)stat('较竞价上涨',tracked.filter(r=>d.after[r.name].price>r.bid.open).length+' / '+tracked.length)
   if(sessions.size){
     const archive=node('select')
     archive.setAttribute('aria-label',i18n.t('竞价快照回看'))
     archive.append(new Option(i18n.t('竞价快照回看'),''))
     for(const date of [...sessions.keys()].sort().reverse())archive.append(new Option(date,date))
     archive.value=sessions.has(d.date)?d.date:''
     archive.onchange=()=>{if(archive.value){autoDay=false;day.value=archive.value;update()}}
     actions.append(archive)
   }
   body.append(auctionControls())
   if(sessions.size){
     const panel=node('details','','auctionConfig')
     panel.append(node('summary','样本回看'))
     panel.ontoggle=()=>{
       if(!panel.open||panel.childElementCount>1)return
       panel.append(node('p','按当前筛选和权重回看本机记录，比较竞价与各股最后保存的盘中快照。时间可能不同，不计成本。'))
       for(const past of [...sessions.values()].sort((a,b)=>b.date.localeCompare(a.date))){
         const changes=auctionRank(past.pool,past.samples,weights).filter(r=>r.score!=null&&fits(r)&&past.after?.[r.name]?.price>0)
           .map(r=>100*(past.after[r.name].price/r.bid.open-1))
         panel.append(node('div',past.date+' · 观察样本 '+changes.length+' · 平均变化 '+(changes.length?pct(changes.reduce((a,b)=>a+b,0)/changes.length):'—')))
       }
     }
     body.append(panel)
   }
   if(!visible.length){body.append(node('p','没有符合条件的记录'));return}
   const grid=node('div','','auctionGrid')
   for(const r of visible){
     const card=node('article','','auctionCard'),head=node('div','','rvLine'),label=node('label',r.title)
     label.prepend(pickBox(r));head.append(label,node('strong',r.score==null?'—':r.score+' / 100'))
     const after=d.after?.[r.name],b=r.bid
     card.append(head,node('small',r.name+' · '+(r.industry||'—')+' · '+tier(r)),
       node('div','竞价涨幅 '+(b?pct(r.gap):'—')+' · '+(b?(b.amount/10000).toFixed(1)+' 万元':'—')),
       node('small',b?b.source+' · '+etStamp(b.time).slice(11)+' · '+b.open+' · '+b.shares+' 股':'未取得有效竞价快照'))
     if(after?.price>0&&Number.isFinite(after.time))card.append(node('small',etStamp(after.time).slice(11)+' · '+after.price+' · '+(b?'较竞价 '+pct(100*(after.price/b.open-1)):'开盘价 '+(after.open||'—'))))
     const detail=node('details');detail.append(node('summary','七因子明细'))
     r.factors.forEach((v,i)=>detail.append(node('div',factorNames[i]+' · '+(v==null?'—':v.toFixed(1)))))
     card.append(detail,stockActions(r));grid.append(card)
   }
   body.append(grid)
 }
 // Quantitative research uses the validated auction archive and the existing watchlist actions.
 const qdesk=$('#quantDesk'),qt=$('#quantTools'),qn=$('#quantNotice'),qr=$('#quantResults'),qnav=$('#quantTabs')
 let planFromCore=false
 let pageQ=0,qRevision=0,qDate='',qSymbol='',qGroup='current',qMin=20,qStart='09:30',qEnd='15:00',qTape=null
 const qOptions=(pairs,value,name,change)=>{
   const box=node('select')
   box.setAttribute('aria-label',name)
   for(const [key,title] of pairs)box.append(new Option(title,key))
   box.value=value;box.onchange=()=>change(box.value);return box
 }
 function qMoney(n){return Number.isFinite(n)?(n/10000).toFixed(2)+' 万元':'—'}
 function qCard(title,caption,details){
   const card=node('article','','qCard')
   card.append(node('strong',title),node('small',caption))
   if(details)card.append(node('div',details))
   return card
 }
 function qOverview(values){
   const grid=node('div','','qKpis')
   for(const [title,value] of values){
     const entry=node('div');entry.append(node('small',title),node('strong',value));grid.append(entry)
   }
   qr.append(grid)
 }
 function qReview(i,rows=[]){
   if(i===11&&drafts.has(qDate)&&!confirm(i18n.t('重新采集将放弃当前未保存的修改，继续吗？')))return
   if(i===11){drafts.delete(qDate);planFromCore=true}
   qdesk.close()
   if(!desk.open){latestSession();desk.showModal()}
   if(rows.length){picks.clear();for(const r of rows.slice(0,10))picks.set(r.name,r.title)}
   if(qDate&&i!==8){autoDay=false;day.value=qDate}
   select(i)
 }
 function qCoreActions(rows){
   const options=node('div','','qButtons')
   const owned=rows.map(r=>local(r.name)).filter(Boolean)
   const add=()=>deskTools.scanPicks(rows,null,false)
   options.append(button('加入自选',add),button('次日观察计划',()=>{if(rows.length<=10||confirm(i18n.t('观察计划最多 10 只，使用前 10 名？')))qReview(11,rows)}),
     button('设置预警',()=>deskTools.scanPicks(rows,null,true)),
     button('看盘矩阵',()=>{
       if(!owned.length){qn.textContent='请先将核心池加入自选';return}
       if(owned.length!==rows.length&&!confirm(i18n.t('仅打开已加入自选的标的？')))return
       qdesk.close();if(desk.open)desk.close();globalThis.deskWidgets.matrix(owned)
     }))
   qr.append(options)
 }
 function qNum(title,min,max,initial,update,disabled=false){
   const label=node('label',title),input=node('input')
   input.type='number';input.min=min;input.max=max;input.value=initial;input.disabled=disabled;input.required=true
   input.onchange=()=>{if(input.validity.valid)update(input.valueAsNumber);else input.value=initial}
   label.append(input);return label
 }
 const initialCore=read('quantCore.v1',[])
 const coreHistory=new Map((quantValid(initialCore)?initialCore:[]).map(d=>[d.date,d]))
 function storeCore(d){
   coreHistory.set(d.date,d)
   const list=[...coreHistory.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10)
   try{
     if(!quantValid(initialCore)||!quantValid(list))throw Error()
     localStorage.setItem('wd5.quantCore.v1',JSON.stringify(list))
   }catch{qn.textContent='保存失败，当前修改仅本页有效'}
 }
 async function coreView(id){
   const dates=[...sessions.keys()].sort().reverse()
   if(!dates.includes(qDate))qDate=dates[0]||''
   if(dates.length)qt.append(qOptions(dates.map(k=>[k,k]),qDate,'竞价日期',v=>{qDate=v;qLoad()}))
   qdesk.classList.toggle('qEmpty',!sessions.has(qDate))
   const record=sessions.get(qDate)
   if(!record){
     qn.textContent='暂无竞价记录。交易日 09:25 至 09:30 打开竞价中心采集，盘中不补录。'
     qr.append(button('竞价中心',()=>qReview(5)));return
   }
   const d=coreHistory.get(qDate)||{date:qDate,limit:10,minimum:0,omit:true,locked:false,entries:[],weights:weights.slice()}
   if(!d.locked)d.weights=weights.slice()
   function configure(k,v){
     if(k==='locked')d.order=v?[...core,...rest].map(r=>r.name):null
     d[k]=v;storeCore(d);qLoad()
   }
   qt.append(qNum('容量',1,30,d.limit,v=>configure('limit',v),d.locked),qNum('最低评分',0,100,d.minimum,v=>configure('minimum',v),d.locked))
   const st=node('input'),label=node('label','排除 ST');st.type='checkbox';st.checked=d.omit;st.disabled=d.locked
   st.onchange=()=>configure('omit',st.checked);label.prepend(st)
   const rank=quantRank(record,d.weights,d.limit,d.minimum,d.omit,d.locked?d.order:null)
   const {core,rest}=rank
   const live=qDate===etStamp(Date.now()).slice(0,10)&&etStamp(Date.now()).slice(11,16)<='15:00'
   qt.append(label,button(d.locked?'解锁参数':'锁定排名',()=>configure('locked',!d.locked),d.locked?'on':''))
   qn.textContent='沿用竞价七因子 · 仅完整样本评分 · 入池表现按前台采样，历史不补价'
   if(!core.length){qr.append(node('p','没有符合条件的记录'));return}
   qOverview([['有效竞价',Object.keys(record.samples).length],['核心池',core.length],['候选池',rest.length],['最高评分',core[0].score]])
   qCoreActions(core)
   const grid=node('div','','qGrid'),entries=new Map(d.entries.map(e=>[e.name,e]))
   qr.append(grid)
   function render(rows,offset,parent){
     const frag=document.createDocumentFragment()
     rows.forEach((r,i)=>{
       const entry=entries.get(r.name),card=qCard('#'+(offset+i+1)+'  '+r.title+' · '+r.score+' 分',r.name+' · '+(r.industry||'—')+' · '+tier(r),
         '竞价 '+r.bid.open.toFixed(2)+' · '+pct(r.gap)+' · '+qMoney(r.bid.amount))
       if(entry){
         card.append(node('small','首次入池 '+etStamp(entry.added)+' · '+entry.score+' 分'))
         if(entry.first)card.append(node('div','采样起价 '+entry.first.toFixed(2)+' → '+entry.last.toFixed(2)+' · '+pct(100*(entry.last/entry.first-1))),
           node('small','最大涨幅 '+pct(100*(entry.peak/entry.first-1))+' · 最大回撤 '+pct(entry.draw)+' · '+etStamp(entry.time).slice(11)))
       }
       const actions=node('div','','qButtons')
       actions.append(button('详情',()=>globalThis.cnView.profile(r.name,r.title)),button('大单分析',()=>{qSymbol=r.name;qLoad(1)}))
       card.append(actions);frag.append(card)
     })
     parent.replaceChildren(frag)
   }
   if(live)for(const r of core)if(!entries.has(r.name)){
     const e={name:r.name,date:qDate,added:Date.now(),score:r.score}
     entries.set(r.name,e);d.entries.push(e)
   }
   storeCore(d);render(core,0,grid)
   if(rest.length){
     const section=node('details'),cards=node('div','','qGrid')
     section.append(node('summary','候选池 · '+rest.length),cards)
     section.ontoggle=()=>{if(section.open&&!cards.childElementCount)render(rest,core.length,cards)}
     qr.append(section)
   }
   if(!live)return
   let polling=false
   async function sample(){
     const stamp=etStamp(Date.now()),hm=stamp.slice(11,16)
     if(document.hidden||polling||stamp.slice(0,10)!==d.date||hm<'09:25'||hm>'15:00'||hm>'11:30'&&hm<'13:00'||document.querySelector('dialog[open] dialog[open]'))return
     polling=true
     const quotes=await api('snapshot?q='+core.map(r=>r.name).join(',')).catch(()=>[])
     polling=false
     if(id!==qRevision||!qdesk.open||document.hidden||!Array.isArray(quotes))return
     let changed=false
     for(const t of quotes)if(entries.has(t.name)&&quantTick(entries.get(t.name),t,Date.now()))changed=true
     if(changed){storeCore(d);if(!grid.contains(document.activeElement))render(core,0,grid)}
   }
   const timer=setInterval(sample,30000)
   qCleanup=()=>clearInterval(timer)
   await sample()
 }
 function qSource(){
   const source=qGroup==='current'?listItems():qGroup==='all'?watched():lists.groups[Number(qGroup)]?.names.map(local)||[]
   return source.filter(r=>r?.remote&&!r.index)
 }
 function qInterval(){
   const chart=node('canvas','','qTapePlot')
   chart.setAttribute('aria-label','大额买卖分布，拖动选择统计区间')
   const results=node('div'),gesture=new Map()
   const clock=i=>{const t=Math.round(i)+(i>125?654:565);return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')}
   const step=t=>{const [h,m]=t.split(':').map(Number);return h*60+m-(h>=13?654:565)}
   const from=node('input'),to=node('input')
   function range(a,b){
     qStart=from.value=a;qEnd=to.value=b
     updateStats()
   }
   for(const [input,label,value] of [[from,'开始时间',qStart],[to,'结束时间',qEnd]]){
     input.type='time';input.value=value;input.min='09:25';input.max='15:00';input.required=true;input.setAttribute('aria-label',label)
     input.onchange=()=>{
       if(!input.validity.valid||from.value>to.value||input.value>'11:30'&&input.value<'13:00'){input.value=input===from?qStart:qEnd;return}
       range(from.value,to.value)
     }
   }
   const controls=node('div','','qButtons qRange')
   const times=node('div','','qTimes')
   times.append(from,node('small','—'),to);controls.append(times)
   for(const [text,a,b] of [['全天','09:25','15:00'],['开盘五分钟','09:30','09:34'],['早盘','09:30','11:30'],['午后','13:00','14:29'],['尾盘','14:30','15:00']])
     controls.append(button(i18n.lang==='en'?({'早盘':'AM','午后':'PM','全天':'Day','开盘五分钟':'First 5m','尾盘':'Last 30m'})[text]:text,()=>range(a,b)))
   qr.append(controls,chart,results)
   let bars,peak
   function redraw(){
     bars=quantStats(qTape.rows,'09:25','15:00',qMin).minutes
     peak=Math.max(1,...bars.flatMap(m=>[m.buy,m.sell]));updateStats()
   }
   function draw(){
     const w=chart.clientWidth,h=chart.clientHeight,ratio=Math.min(2,devicePixelRatio||1)
     if(!w||!h)return
     chart.width=w*ratio;chart.height=h*ratio
     const ctx=chart.getContext('2d'),unit=w/247,mid=(h-23)/2
     ctx.scale(ratio,ratio)
     ctx.fillStyle=getComputedStyle(qdesk).getPropertyValue('--wash-ui')
     ctx.fillRect(step(qStart)*unit,0,Math.max(1,step(qEnd)-step(qStart)+1)*unit,mid*2)
     const inc=contrast(up),dec=contrast(down)
     for(const m of bars){
       const x=step(m.time)*unit
       ctx.fillStyle=inc;ctx.fillRect(x,mid,Math.max(1,unit-.4),-m.buy/peak*mid)
       ctx.fillStyle=dec;ctx.fillRect(x,mid,Math.max(1,unit-.4),m.sell/peak*mid)
     }
     ctx.fillStyle=getComputedStyle(qdesk).color;ctx.font='11px sans-serif'
     ctx.fillText('09:25',2,h-5);ctx.textAlign='center';ctx.fillText('11:30 / 13:00',w*.51,h-5);ctx.textAlign='right';ctx.fillText('15:00',w-2,h-5)
   }
   function updateStats(){
     const s=quantStats(qTape.rows,qStart,qEnd,qMin)
     draw()
     const total=s.buy+s.sell
     results.replaceChildren(node('small',qStart+' – '+qEnd+' · '+s.count+' '+i18n.t('匹配批次')+' · '+i18n.t('连续同向大额批次')+' × '+s.longest))
     const stats=node('div','','qKpis')
     for(const [label,v] of [['买盘',qMoney(s.buy)],['卖盘',qMoney(s.sell)],['买卖差额',qMoney(s.net)],['买盘占比',total?(100*s.buy/total).toFixed(1)+'%':'—']]){
       const box=node('div');box.append(node('small',label),node('strong',v));stats.append(box)
     }
     results.append(stats,node('small','中性或竞价 '+qMoney(s.neutral)+' · 买盘占比仅含有方向的批次'))
     if(s.levels.length)results.append(node('h4','成交密集价位'))
     for(const [price,v] of s.levels){
       const row=node('div','','qLevel'),bar=node('meter')
       bar.max=s.levels[0][1];bar.value=v
       row.append(node('span',price.toFixed(2)),bar,node('span',qMoney(v)));results.append(row)
     }
   }
   let anchor
   const index=e=>Math.min(246,Math.max(0,Math.floor((e.clientX-chart.getBoundingClientRect().left)/chart.clientWidth*247)))
   chart.onpointerdown=e=>{
     if(gesture.size>=2)return
     chart.setPointerCapture(e.pointerId)
     if(!gesture.size)anchor=index(e)
     gesture.set(e.pointerId,index(e));chart.onpointermove(e)
   }
   chart.onpointermove=e=>{
     if(!gesture.has(e.pointerId))return
     gesture.set(e.pointerId,index(e))
     const pair=gesture.size===2?[...gesture.values()]:[anchor,index(e)]
     range(clock(Math.min(...pair)),clock(Math.max(...pair)))
   }
   chart.onlostpointercapture=chart.onpointercancel=()=>gesture.clear()
   chart.onpointerup=()=>gesture.clear()
   const obs=new ResizeObserver(draw);obs.observe(chart);qCleanup=()=>obs.disconnect()
   redraw();return redraw
 }
 async function flowQuant(id){
   const items=qSource()
   if(!qSymbol)qSymbol=(qGroup==='current'&&!stock.index&&stock.remote?stock.name:items[0]?.name)||''
   const symbols=new Map(items.map(r=>[r.name,r.title]))
   if(qSymbol&&!symbols.has(qSymbol))symbols.set(qSymbol,local(qSymbol)?.title||'')
   qt.append(qOptions([['current',i18n.lang==='en'?'Current':'当前分组'],['all',i18n.lang==='en'?'All':'全部自选'],...lists.groups.map((g,i)=>[String(i),g.name])],qGroup,'自选分组',v=>{qGroup=v;qSymbol=qSource()[0]?.name||'';qLoad()}),
     qOptions([...symbols].map(([name,title])=>[name,title+' '+name]),qSymbol,'股票',v=>{qSymbol=v;qLoad()}),
     qNum('最低估算额（万元）',0,1000000,qMin,v=>{qMin=v;qLoad()}))
   if(!qSymbol){qn.textContent='暂无自选股';return}
   const scan=button('扫描分组',async()=>{
     scan.disabled=true
     const tape=qTape,batch=items.slice(0,30),rank=[],start=qStart,end=qEnd,date=tape.day
     qr.querySelector('.qScan')?.remove()
     const result=node('div','','qGrid qScan')
     qr.prepend(result)
     let completed=0
     for(let i=0;i<batch.length;i+=2){
       if(id!==qRevision||document.hidden||!qdesk.open)break
       await Promise.all(batch.slice(i,i+2).map(async item=>{
         const data=item.name===qSymbol?tape:await api('tape?q='+item.name).catch(()=>null)
         if(data?.day===date&&data.name===item.name&&data.rows?.length){
           const s=quantStats(data.rows,start,end,qMin)
           rank.push({name:item.name,title:item.title,net:s.net,count:s.count})
         }
         completed++
       }))
       if(id!==qRevision||!qdesk.open)return
       scan.textContent=completed+' / '+batch.length
     }
     if(id!==qRevision)return
     result.append(node('small',date+' · '+start+' – '+end+' · '+rank.length+' / '+items.length+' · '+i18n.t('按分组顺序最多扫描 30 只')))
     for(const r of rank.sort((a,b)=>b.net-a.net))result.append(button(r.title+' · '+qMoney(r.net)+' · '+r.count,()=>{qSymbol=r.name;qLoad()}))
     scan.textContent='刷新';scan.disabled=false
   })
   scan.disabled=true;qt.append(scan)
   const d=await api('tape?q='+qSymbol)
   if(id!==qRevision)return
   if(!d?.rows?.length||d.name!==qSymbol)throw Error()
   qTape=d;scan.disabled=!items.length
   function stamp(){
     qn.textContent=qTape.day+' '+qTape.rows.at(-1).time+' · '+i18n.t('东方财富延迟批次估算 · 上买下卖，拖动或双指选择区间')
   }
   stamp()
   const redraw=qInterval(),disconnect=qCleanup
   const monitor=node('input'),label=node('label','连续大单提醒')
   monitor.type='checkbox';monitor.disabled=!qMin;label.prepend(monitor);qt.append(label)
   let timer=null,waiting=false,baseline=false
   async function poll(){
     if(document.hidden||waiting||!monitor.checked||!qdesk.open)return
     waiting=true
     const data=await api('tape?q='+qSymbol).catch(()=>null)
     waiting=false
     if(id!==qRevision||document.hidden||!qdesk.open||!monitor.checked)return
     if(!data?.rows?.length||data.name!==qSymbol){qn.textContent='明细刷新失败，显示旧快照';baseline=true;return}
     const latest=data.rows.at(-1),prev=qTape.rows.at(-1)
     if(data.day<qTape.day||data.day===qTape.day&&latest.time<prev.time)return
     const notify=!baseline&&data.day===qTape.day&&latest.time>prev.time&&latest.side&&data.rows.length>=3&&
       data.rows.slice(-3).every(r=>r.side===latest.side&&r.price*r.lots*100>=qMin*10000)
     baseline=false
     qTape=data;stamp();redraw()
     if(notify)qn.textContent+=' · '+i18n.t('连续同向大额批次')+' × 3 · '+i18n.t(latest.side===1?'买盘':'卖盘')
   }
   function visibility(){baseline=true}
   monitor.onchange=()=>{
     clearInterval(timer);baseline=true;stamp()
     if(monitor.checked){timer=setInterval(poll,30000);poll()}
   }
   document.addEventListener('visibilitychange',visibility)
   qCleanup=()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visibility);disconnect()}

 }
 let checkedQ=new Set(),qCleanup=null
 function themeLog(data,groups){
   const key='quantThemes.v1',history=read(key,[])
   if(!validThemeLog(history))return
   const date=etStamp(data.fetched).slice(0,10)
   if(!data.stale&&Number.isFinite(data.fetched)&&groups.length&&market.tradingDay(date,true).open){
     const top=groups.slice(0,10).map(({title,change})=>({title,change}))
     const list=[{time:data.fetched,top},...history.filter(s=>etStamp(s.time).slice(0,10)!==date)].slice(0,10)
     if(validThemeLog(list)){
       history.splice(0,history.length,...list)
       try{localStorage.setItem('wd5.'+key,JSON.stringify(history))}catch{qn.textContent+=' · '+i18n.t('保存失败，当前修改仅本页有效')}
     }
   }
   if(!history.length)return
   const section=node('details'),list=node('div','','qGrid')
   section.append(node('summary','题材轮动 · 最近 10 个观察日'),node('small','按本机查看时的涨幅前十记录，未采集日不补录'),list)
   for(const s of history){
     const card=qCard(etStamp(s.time),'')
     for(const t of s.top){
       const item=node('div',t.title+' · '+pct(t.change))
       if(t.change)item.style.color=contrast(t.change>0?up:down)
       card.append(item)
     }
     list.append(card)
   }
   qr.append(section)
 }
 async function themeView(id){
   const now=etStamp(Date.now()),date=session(now.slice(0,10),now.slice(11,16)<'09:25')
   const [data,pool]=await Promise.all([api('concepts?q=list'),api('review?q='+date.replaceAll('-','')).catch(()=>null)])
   if(id!==qRevision)return
   if(!data?.rows?.length)throw Error()
   const groups=data.rows.slice().sort((a,b)=>b.change-a.change)
   const complete=pool?.total>0&&pool.rows.length===pool.total&&new Set(pool.rows.map(r=>r.name)).size===pool.total
   const rows=complete?auctionRank(pool.rows,{},weights):[]
   const top=Math.max(0,...rows.map(r=>r.streak))
   const leaders=rows.filter(r=>r.streak===top)
   qn.textContent=(data.stale||pool?.stale?'旧缓存 · ':'')+'新浪最新概念与东方财富涨停池分列，关联不代表涨停原因'
   qOverview([['上涨',groups.filter(r=>r.change>0).length],['下跌',groups.filter(r=>r.change<0).length],['最高连板',top||'—'],['涨停池',rows.length||'—']])
   const head=node('details'),summary=node('summary',date+' · '+i18n.t('行业梯队')+' · '+(leaders.map(r=>r.title).join(' / ')||'—'))
   head.append(summary)
   const grid=node('div','','qGrid')
   for(const r of rows.sort((a,b)=>b.streak-a.streak)){
     const card=qCard(r.title+' · '+r.streak+' 板',r.industry+' · '+(r.streak===top?'全市场最高板':tier(r)),'首封 '+r.first+' · 炸板次数 '+r.breaks)
     card.append(button('详情',()=>globalThis.cnView.profile(r.name,r.title)));grid.append(card)
   }
   head.append(grid)
   const list=node('div','','qGroups'),details=node('div'),search=node('input'),compare=button('对比题材',async()=>{
     const names=groups.filter(g=>checkedQ.has(g.group))
     if(!names.length)return
     compare.disabled=true;list.inert=true;search.disabled=true
     const sets=await Promise.all(names.map(async r=>{
       const source=await api('concepts?q='+r.group).catch(()=>null)
       return {...r,members:source?.rows||[],old:source?.stale}
     }))
     if(id!==qRevision)return
     compare.disabled=false;list.inert=false;search.disabled=false
     const combined=quantThemes(sets,complete?pool:null)
     details.replaceChildren(node('h4',names.map(r=>r.title).join(' / ')),node('small','各取涨幅前 40 只 · 同股合并，按重叠数排序'))
     for(const g of sets){
       const n=g.members.length,upN=g.members.filter(r=>r.change>0).length,downN=g.members.filter(r=>r.change<0).length
       details.append(node('div',g.title+' · '+(g.old?'旧缓存 · ':'')+(n?'↑ '+upN+'  ↓ '+downN+'  — '+(n-upN-downN):'暂无成分股')))
     }
     const result=node('div','','qGrid')
     for(const r of combined){
       const card=qCard(r.title+' · '+pct(r.change),r.name+' · '+r.topics.join(' / '),r.seal?date+' · '+r.seal.streak+' 板':'')
       if(r.topics.length>1)card.classList.add('qOverlap')
       card.append(button('详情',()=>globalThis.cnView.profile(r.name,r.title)),button('大单分析',()=>{qSymbol=r.name;qLoad(1)}))
       result.append(card)
     }
     details.append(result);details.hidden=false;list.hidden=true;back.hidden=false;search.hidden=true
     qr.scrollTop=0
   },'on')
   const back=button('返回排行',()=>{details.hidden=true;list.hidden=false;search.hidden=false;back.hidden=true})
   back.hidden=true;search.type='search';search.placeholder='搜索板块或领涨股'
   checkedQ=new Set(groups.filter(g=>checkedQ.has(g.group)).map(g=>g.group))
   function drawGroups(){
     const term=search.value.trim().toUpperCase()
     list.replaceChildren()
     for(const [i,r] of groups.entries()){
       if(term&&!(r.title+' '+r.leader).toUpperCase().includes(term))continue
       const check=node('input'),label=node('label'),price=node('strong',pct(r.change))
       check.type='checkbox';check.checked=checkedQ.has(r.group);check.disabled=!check.checked&&checkedQ.size>=3
       check.onchange=()=>{
         if(check.checked)checkedQ.add(r.group);else checkedQ.delete(r.group)
         for(const c of list.querySelectorAll('input'))c.disabled=!c.checked&&checkedQ.size>=3
         compare.disabled=!checkedQ.size
       }
       price.style.color=r.change?contrast(r.change>0?up:down):'var(--muted)'
       label.append(check,node('span',i+1+' · '+r.title),price,node('small','领涨 '+(r.leader||'—')+' · '+amount(r.amount)))
       list.append(label)
     }
     compare.disabled=!checkedQ.size
   }
   search.oninput=drawGroups;qt.append(search,compare,back)
   themeLog(data,groups)
   qr.append(head,node('small','勾选 1 至 3 个概念查看重叠个股'),list,details);drawGroups()
 }
 async function qLoad(i=pageQ){
   qCleanup?.();qCleanup=null
   qdesk.classList.toggle('qFlow',i===1)
   pageQ=i;const id=++qRevision
   qdesk.classList.remove('qEmpty')
   for(const [j,b] of [...qnav.children].entries()){
     b.setAttribute('aria-selected',String(i===j));b.tabIndex=i===j?0:-1
   }
   qdesk.querySelector('.quantMain').setAttribute('aria-labelledby',qnav.children[i].id)
   qt.replaceChildren();qr.replaceChildren();qr.scrollTop=0;qn.textContent='加载中…'
   try{await [coreView,flowQuant,themeView][i](id)}
   catch{if(id===qRevision)qn.textContent='数据暂不可用，请稍后刷新'}
 }
 const tabsQ=[...qnav.children]
 tabsQ.forEach((b,i)=>b.onclick=()=>{if(i!==pageQ)qLoad(i)})
 qnav.onkeydown=e=>{
   const i=tabsQ.indexOf(e.target),n=tabsQ.length
   const next={ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1}[e.key]
   if(i<0||!Number.isInteger(next))return
   e.preventDefault();tabsQ[next].focus()
 }
 $('#quantRefresh').onclick=()=>qLoad()
 $('#quantClose').onclick=()=>qdesk.close()
 qdesk.onclose=()=>{qRevision++;qCleanup?.();qCleanup=null;qTape=null}
 $('#tapeQuant').hidden=false
 $('#tapeQuant').onclick=()=>{
   if(!stock.remote||stock.index||replay)return
   $('#tapeDesk').close();qSymbol=stock.name;qGroup='current';pageQ=1;$('#quantOpen').click()
 }
 $('#quantOpen').hidden=false
 $('#quantOpen').onclick=()=>{
   if(replay||qdesk.open)return
   qdesk.showModal();qdesk.focus();qLoad()
 }
 const planKey='cnObservation.v1',drafts=new Map()
 function planArchive(){
   const plans=read(planKey,[])
   return validObservationPlans(plans)?plans:null
 }
 function planHeader(){
   const list=planArchive()
   if(!list){hint.textContent='本机计划格式异常，暂停写入';return}
   if(!list.length)return
   const saved=node('select')
   saved.id='planArchive';saved.setAttribute('aria-label','本机观察计划')
   saved.append(new Option('本机观察计划',''))
   for(const p of list)saved.append(new Option(p.date+' → '+p.next,p.date))
   saved.onchange=()=>{
     const p=list.find(v=>v.date===saved.value)
     if(!p)return
     autoDay=false;day.value=p.date;update()
   }
   actions.append(saved)
 }
 async function loadSmart(id,force){
   const fromPool=planFromCore;planFromCore=false
   const date=day.value,next=nextObservationDay(date)
   planHeader()
   if(!day.validity.valid||!next||session(date)!==date){hint.textContent='请选择交易日，次日需在已核对日历内';return}
   const draft=drafts.get(date)
   if(draft&&(!force||!confirm(i18n.t('重新采集将放弃当前未保存的修改，继续吗？')))){payload=draft;paint();return}
   drafts.delete(date)
   const saved=planArchive()?.find(p=>p.date===date)
   if(saved&&!force&&!fromPool){
     payload={...saved,archived:true,items:saved.items.map(r=>({...r,chosen:true}))}
     paint();return
   }
   const stamp=etStamp(Date.now()),today=stamp.slice(0,10),prev=session(date,true)
   const live=date===today,partial=live&&stamp.slice(11,16)<'15:00'
   const suffix=force?'&refresh=1':''
   async function pool(route,date){
     const url=route+'?q='+date.replaceAll('-','')
     const data=await api(url+suffix).catch(()=>null)
     const valid=data&&Array.isArray(data.rows)&&data.rows.length===data.total&&new Set(data.rows.map(r=>r.name)).size===data.total&&(data.total>0||route==='broken')
     if(valid||id!==revision||!desk.open)return data
     const retry=await api(url+'&refresh=1').catch(()=>null)
     return Array.isArray(retry?.rows)?retry:null
   }
   hint.textContent='正在核对涨停、炸板和竞价样本…'
   const [current,prior,broken]=await Promise.all([pool('review',date),pool('review',prev),pool('broken',date)])
   if(id!==revision||!desk.open)return
   const mood=moodPoint(date,prior,current,broken),record=sessions.get(date)
   const ranked=record&&record.base===prev?auctionRank(record.pool,record.samples,weights).filter(r=>r.bid):[]
   const leaders=(mood.total?current.rows:[]).slice().sort((a,b)=>b.streak-a.streak||String(a.first).localeCompare(String(b.first)))
   const byName=new Map(leaders.map(r=>[r.name,r])),bids=new Map(ranked.map(r=>[r.name,r]))
   const candidates=new Map()
   for(const r of [...(fromPool?[]:saved?.items||[]),...[...picks].map(([name,title])=>({name,title})),...ranked.slice(0,2),...leaders,...watched()]){
     if(r.index||candidates.has(r.name)||!/^\d{6}\.(SH|SZ|BJ)$/.test(r.name))continue
     candidates.set(r.name,byName.get(r.name)||{name:r.name,title:r.title})
   }
   const count=fromPool?picks.size:Math.min(10,Math.max(4,(saved?.items.length||0)+picks.size))
   const d={date,next,partial,stale:mood.stale||!!record?.stale,score:mood.score,promotion:mood.promotion,failure:mood.failure,
     total:mood.total,height:mood.height,items:[],live,bids,candidates,reason:mood.reason}
   const batch=[...candidates.values()].slice(0,count)
   for(let i=0;i<batch.length;i+=2){
     if(id!==revision||!desk.open)return
     hint.textContent='正在核对资金与题材 '+Math.min(i+2,batch.length)+' / '+batch.length
     const items=await Promise.all(batch.slice(i,i+2).map(r=>planItem(d,r)))
     for(const item of items){
       const old=saved?.items.find(v=>v.name===item.name)
       d.items.push({...item,note:old?.note||'',done:old?.done||false,chosen:!!old||picks.has(item.name)})
     }
   }
   if(id!==revision||!desk.open)return
   payload=d;paint()
 }
 async function planItem(d,r){
   const [raw,theme]=await Promise.all([api((d.partial?'minuteFlow':'flow')+'?q='+r.name).catch(()=>null),
     d.live?api('themeInfo?q='+r.name).catch(()=>null):null])
   let flow=planFlow(d.date,raw,raw,d.partial)
   if(!flow&&!d.partial&&desk.open&&tab===11&&day.value===d.date){
     const minutes=await api('minuteFlow?q='+r.name).catch(()=>null)
     flow=planFlow(d.date,raw,minutes,false)
   }
   if(raw?.fallback)d.fallback=true
   return {...observationFacts(d.date,r,flow,theme,d.bids.get(r.name)),note:'',done:false,chosen:true}
 }
 function smartView(d){
   const status=node('small','','planStatus')
   status.setAttribute('role','status')
   function changed(){drafts.set(d.date,d);status.textContent='有未保存的修改'}
   if(drafts.has(d.date))changed()
   hint.textContent=(d.fallback?'备用资金源 · 历史可能不完整 · ':'')+d.date+' → '+d.next+' · '+(d.archived?'本机快照 · '+etStamp(d.saved)+' · ':'')+(d.partial?'盘中样本 · ':'')+
     (d.stale?'旧缓存 · ':'')+(d.reason||'东方财富 · 北京时间')+' · '+(d.archived?'刷新可重新采集':'仅保存勾选项，最近 20 份留在本机')
   const n=v=>Number.isFinite(v)?v.toFixed(1):'—'
   stat('情绪分',n(d.score));stat('涨停池',d.total??'—');stat('晋级率',d.promotion==null?'—':n(d.promotion)+'%');stat('炸板率',d.failure==null?'—':n(d.failure)+'%')
   planHeader()
   const selectedItems=()=>d.items.filter(r=>r.chosen)
   const save=button('保存计划',()=>{
     const list=planArchive()
     if(!list){status.textContent='本机计划格式异常，暂停写入';return}
     const items=selectedItems().map(({chosen,...r})=>r)
     if(!items.length){status.textContent='请先勾选观察标的';return}
     const old=list.find(p=>p.date===d.date)
     if(old&&!confirm(i18n.t('替换当天的本机计划？未勾选项将从计划移除。')))return
     const snapshot={...observationBrief({...d,items}),items,saved:Date.now()}
     const updated=[snapshot,...list.filter(p=>p.date!==d.date)].slice(0,20)
     try{
       if(!validObservationPlans(updated))throw Error()
       localStorage.setItem('wd5.'+planKey,JSON.stringify(updated))
       drafts.delete(d.date)
       actions.querySelector('#planArchive')?.remove();planHeader()
       status.textContent='计划已保存到本机'
     }catch{status.textContent='未保存，请检查本机存储空间'}
   },'on')
   save.id='saveSmartPlan'
   const ai=button('AI 复盘预览',()=>{
     const items=selectedItems()
     if(!items.length){status.textContent='请先勾选观察标的';return}
     globalThis.openPlanResearch(observationBrief({...d,items}))
   })
   ai.id='planAI'
   actions.append(save,ai)
   if(!d.archived){
     const pick=node('select')
     pick.setAttribute('aria-label','补充观察标的')
     pick.append(new Option('补充观察标的',''))
     for(const r of d.candidates.values())if(!d.items.some(v=>v.name===r.name))pick.append(new Option(r.name+' '+r.title,r.name))
     pick.disabled=d.items.length>=10||pick.options.length<2
     pick.onchange=async()=>{
       if(!pick.value)return
       pick.disabled=true
       const row=await planItem(d,d.candidates.get(pick.value))
       if(payload!==d||!desk.open)return
       d.items.push(row);changed();paint()
     }
     actions.append(pick)
   }
   const funded=d.items.filter(r=>r.net!=null),rated=d.items.filter(r=>r.rating!=null)
   const summary=node('div','','planSummary')
   summary.append(node('strong','次日观察计划'),node('span',d.next),
     node('small','最高连板 '+(d.height??'—')+' · 竞价评分 '+rated.length+' / '+d.items.length),
     node('small','资金有效 '+funded.length+' / '+d.items.length+' · 净流入 '+funded.filter(r=>r.net>0).length+' · 净流出 '+funded.filter(r=>r.net<0).length))
   body.append(summary,status,node('small',d.archived?'核对次日表现后可标记已复核。私人笔记不发给 AI。':'候选优先采用已勾选、竞价与连板样本，可补充自选。最多 10 只。私人笔记不发给 AI。'))
   if(!d.items.length)body.append(node('p','暂无候选，请先在股票池勾选或添加自选'))
   const grid=node('div','','auctionGrid planGrid')
   body.append(grid)
   for(const r of d.items){
     const card=node('article','','auctionCard'),title=node('label',r.title+' · '+r.name),check=node('input')
     check.type='checkbox';check.checked=r.chosen;check.onchange=()=>{r.chosen=check.checked;changed()}
     title.prepend(check)
     const flow=node('strong','主力净额 '+(r.net==null?'—':(r.net/10000).toFixed(2)+' 万元'))
     if(r.net)flow.style.color=contrast(r.net>0?up:down)
     const note=i18n.own(node('textarea',''))
     note.rows=2;note.maxLength=240;note.value=r.note;note.placeholder=i18n.t('记录观察条件和失效条件')
     note.setAttribute('aria-label',note.placeholder)
     note.oninput=()=>{r.note=note.value;changed()}
     const done=node('input'),label=node('label','已复核')
     done.type='checkbox';done.checked=r.done;done.onchange=()=>{r.done=done.checked;changed()}
     label.prepend(done)
     card.append(title,flow,...(r.closing?[node('small','15:00 分时快照 · 日资金缺失')]:[]),node('div','竞价涨幅 '+(r.gap==null?'—':pct(r.gap))+' · 竞价评分 '+(r.rating??'—')),
       node('div',i18n.t('连板')+' '+(r.streak??'—')+' · '+i18n.t('炸板次数')+' '+(r.breaks??'—')),
       node('small',(r.stale?'旧缓存 · ':'')+'题材快照 '+(r.themes.join(' / ')||'—')),
       node('div',r.breaks>0?'核对回封稳定性与次日承接':r.net<0?'核对资金流出是否持续':r.net==null||r.gap==null?'核对缺失的竞价或资金数据':'核对竞价与资金方向是否一致'),note,label)
     if(etStamp(Date.now()).slice(0,10)>=d.next){
       const outcome=button('核对次日表现',async()=>{
         outcome.disabled=true
         const data=await api('history?q='+r.name).catch(()=>null)
         const bars=data?.data||[],a=bars.find(b=>b.date===d.date),b=bars.find(b=>b.date===d.next)
         const now=etStamp(Date.now())
         outcome.textContent=a?.c>0&&b?.c>0?(data.stale?'旧缓存 · ':'')+(now.slice(0,10)===d.next&&now.slice(11,16)<'15:00'?'盘中样本 · ':'')+d.next+' · '+i18n.t('不复权日线')+' '+pct(100*(b.c/a.c-1)):'暂无同期日线'
         outcome.disabled=false
       })
       card.append(outcome)
     }
     grid.append(card)
   }
 }
 function flowRanking(d){
   const more=d.next<d.all.length
   if(more&&!d.loading)actions.append(button('再加载 12 只',()=>loadRanking(++revision,d)))
   const latest=d.rows.map(r=>r.day).sort().at(-1)
   const rows=d.rows.filter(r=>r.day===latest&&match(r.name,r.title))
   rows.sort((a,b)=>filter.value==='loss'?a.net-b.net:filter.value==='move'?Math.abs(b.delta||0)-Math.abs(a.delta||0):b.net-a.net)
   stat('已检查',d.next+' / '+d.all.length)
   stat('同日有效',rows.length)
   stat('主力净流入',rows.filter(r=>r.net>0).length,'up')
   stat('主力净流出',rows.filter(r=>r.net<0).length,'down')
   const grid=node('div','','auctionGrid')
   for(const r of rows){
     const card=node('article','','auctionCard'),value=node('strong',signedFlow(r.net))
     value.style.color=r.net?contrast(r.net>0?up:down):'var(--muted)'
     card.append(node('div',r.title+' · '+r.name),node('small',r.time+' · '+(r.stale?'旧缓存 · ':'')+'主力净额'),value,node('div','近五分钟变化 '+signedFlow(r.delta)),stockActions(r))
     grid.append(card)
   }
   body.append(grid)
   if(!rows.length)body.append(node('p','没有符合条件的记录'))
   function signedFlow(n){return Number.isFinite(n)?(n>0?'+':'')+(n/10000).toFixed(2)+' 万元':'—'}
 }
 async function loadRanking(id,d={all:watched().filter(r=>!r.index),next:0,rows:[]}){
   actions.replaceChildren()
   hint.textContent='正在获取东方财富数据…'
   d.loading=true
   const end=Math.min(d.all.length,d.next+12)
   while(d.next<end){
     if(id!==revision||!desk.open)return
     if(document.hidden)break
     const batch=d.all.slice(d.next,d.next+Math.min(2,end-d.next))
     const values=await Promise.all(batch.map(async r=>{
       try{
         const data=await api('minuteFlow?q='+encodeURIComponent(r.name))
         const last=data.rows.at(-1),old=data.rows.find(p=>p.x===last.x-5)
         if(last&&data.name===r.name)return {title:r.title,name:r.name,time:last.time,day:data.day,net:last.net,delta:old?last.net-old.net:null,stale:data.stale}
       }catch{}
     }))
     if(id!==revision||!desk.open)return
     d.rows.push(...values.filter(Boolean));d.next+=batch.length
     hint.textContent='正在获取东方财富数据… '+d.next+' / '+d.all.length
   }
   d.loading=false;payload=d
   hint.textContent=(d.rows.map(r=>r.day).sort().at(-1)||'—')+' · 东方财富 · 仅比较已加载的最新同日自选，分时数据有延迟'
   paint()
 }
 function stockResearch(r){
   const panel=node('details','','stockResearch'),content=node('div')
   const end=tab===8?null:day.value
   panel.append(node('summary','阶段表现与题材依据'),content)
   panel.ontoggle=async()=>{
     if(!panel.open||content.childElementCount)return
     const prices=node('small','加载中…'),themes=node('div','加载中…')
     content.append(prices,themes)
     const [bars,d]=await Promise.all([api('history?q='+r.name).catch(()=>null),api('themeInfo?q='+r.name).catch(()=>null)])
     if(!panel.isConnected)return
     const list=bars?.data?.filter(b=>!end||b.date<=end)||[],last=list.at(-1)
     prices.textContent=last&&(!end||last.date===end)?(bars.stale?'旧缓存 · ':'')+last.date+' · '+i18n.t('不复权日线')+' · '+[5,10,20].map(n=>n+'D '+(list.length>n?pct(100*(last.c/list.at(-1-n).c-1)):'—')).join(' · '):'暂无同期日线'
     themes.replaceChildren(node('small',(d?.stale?'旧缓存 · ':'')+'东方财富 · 当前入选依据，非历史涨停原因'))
     if(!d?.rows?.length)themes.append(node('small','暂无题材依据'))
     for(const item of d?.rows||[]){
       const detail=node('details')
       detail.append(node('summary',item.title),node('small',item.reason))
       themes.append(detail)
     }
   }
   return panel
 }
 function researchCard(r){
   const card=node('article','','auctionCard'),title=node('label',r.title+' · '+pct(r.change))
   title.prepend(pickBox(r))
   title.style.color=r.change?contrast(r.change>0?up:down):'var(--text-ui)'
   card.append(title,node('small',r.name+' · '+r.price.toFixed(2)+' · '+(r.industry||'')))
   card.append(node('div','成交额 '+amount(r.amount)+' · 换手率 '+(Number.isFinite(r.turn)?pct(r.turn).replace('+',''):'—')))
   if(r.floatValue)card.append(node('div','流通市值 '+amount(r.floatValue)))
   if(r.hits>0&&r.days>0)card.append(node('div','涨停统计 '+r.days+' 天 / '+r.hits+' 次'))
   if(r.previous>0)card.append(node('div','昨日连板 '+r.previous))
   if(r.seal)card.append(node('div','首封 '+r.seal.first+' · 最后封板 '+(r.seal.last||'—')+' · 炸板 '+r.seal.breaks+' 次'))
   card.append(stockResearch(r),stockActions(r))
   return card
 }
 function researchView(data){
   const themes=tab===8
   const rows=data.rows.filter(r=>match(r.title,r.name||'',r.industry||'',r.leader||'')&&
     (filter.value!=='repeat'||r.hits>=2)&&(filter.value!=='reseal'||r.seal?.breaks>0))
   const key={cash:'amount',turn:'turn',size:'floatValue',repeat:'hits'}[filter.value]||'change'
   rows.sort((a,b)=>(filter.value==='loss'?-1:1)*((b[key]??-Infinity)-(a[key]??-Infinity)))
   stat(themes?'概念样本':'匹配数量',rows.length)
   stat('上涨',rows.filter(r=>r.change>0).length,'up')
   stat('下跌',rows.filter(r=>r.change<0).length,'down')
   if(!themes)stat('多次涨停',rows.filter(r=>r.hits>=2).length)
   if(!rows.length){body.append(node('p','没有符合条件的记录'));return}
   const grid=node('div','','auctionGrid')
   body.append(grid)
   let offset=0
   const more=button('显示更多',append)
   function append(){
     for(const r of rows.slice(offset,offset+30)){
       if(!themes){grid.append(researchCard(r));continue}
       const card=node('details','','auctionCard'),summary=node('summary',r.title+' · '+pct(r.change))
       const list=node('div','','conceptList')
       card.append(summary,node('small','领涨 '+(r.leader||'—')+' · '+r.members+' 只 · 成交额 '+amount(r.amount)),list)
       card.ontoggle=async()=>{
         if(!card.open||list.childElementCount)return
         list.append(node('small','加载中…'))
         try{
           const d=await api('concepts?q='+encodeURIComponent(r.group))
           if(payload!==data||!card.isConnected)return
           list.replaceChildren(node('small',(d.stale?'旧缓存 · ':'')+'成分股涨幅榜 · 最多 40 只'))
           for(const item of d.rows)list.append(researchCard(item))
           if(!d.rows.length)list.append(node('p','暂无成分股'))
           syncPicks()
         }catch{list.replaceChildren(button('刷新',()=>{list.replaceChildren();card.open=false;setTimeout(()=>card.open=true,30)}))}
       }
       grid.append(card)
     }
     offset+=30
     if(offset<rows.length)body.append(more);else more.remove()
     syncPicks()
   }
   append()
 }
 async function loadResearch(id,force){
   const themes=tab===8,date=day.value
   if(!themes&&(!date||!day.validity.valid||session(date)!==date)){hint.textContent='请选择有效交易日';return}
   const q=themes?'list':date.replaceAll('-',''),suffix='?q='+q+(force?'&refresh=1':'')
   hint.textContent='加载中…'
   try{
     const [d,pool]=await Promise.all([api((themes?'concepts':tab===7?'strong':'yesterday')+suffix),
       themes?null:api('review'+suffix).catch(()=>null)])
     if(id!==revision)return
     const seals=new Map(pool?.rows?.map(r=>[r.name,r]))
     if(!themes)for(const r of d.rows)r.seal=seals.get(r.name)
     hint.textContent=(d.stale||pool?.stale?'旧缓存 · ':'')+(themes?'新浪概念 · 最新快照，非历史涨停原因':
       '东方财富 · '+date+' · '+d.rows.length+' / '+d.total+(!pool||pool.rows.length!==pool.total?' · 封板数据不完整':''))+' · '+etStamp(d.fetched)+' 北京时间获取'
     payload=d;paint()
   }catch{if(id===revision)hint.textContent='数据暂不可用，请稍后刷新'}
 }
 function sectorView(rows){
   const ranked=auctionRank(rows,{},weights),groups=new Map()
   for(const r of ranked){
     if(!r.group)continue
     if(!groups.has(r.industry))groups.set(r.industry,[])
     groups.get(r.industry).push(r)
   }
   stat('涨停行业数',groups.size);stat('最高连板',ranked[0]?.streak||'—')
   for(const [name,list] of [...groups].sort((a,b)=>b[1].length-a[1].length||b[1][0].streak-a[1][0].streak)){
     const shown=list.filter(r=>match(name,r.title,r.name)&&(!filter.value||filter.value==='top'&&r.streak===r.group.top||filter.value==='multi'&&r.streak>1||filter.value==='solid'&&r.streak>1&&r.breaks===0))
     if(!shown.length)continue
     const group=node('details','','auctionConfig')
     group.open=body.childElementCount<3||!!query.value
     group.append(node('summary',name+' · '+list.length+' 只 · '+list[0].streak+' 板'))
     const grid=node('div','','auctionGrid')
     for(const r of shown){
       const card=node('article','','auctionCard'),label=node('label',r.title+' · '+r.streak+' 板')
       label.prepend(pickBox(r))
       card.append(label,node('small',r.name+' · '+tier(r)),node('div','首封 '+r.first+' · 炸板 '+(r.breaks??'—')+' 次'),stockActions(r))
       grid.append(card)
     }
     group.append(grid);body.append(group)
   }
   if(!body.childElementCount)body.append(node('p','没有符合条件的记录'))
 }
 async function loadAuction(id,force,background=false){
   const date=day.value
   if(!date||!day.validity.valid){hint.textContent='请选择有效日期';return}
   if(session(date)!==date){hint.textContent='休市日没有涨停池，请选择交易日。';return}
   const base=tab===5?session(date,true):date
   const now=etStamp(Date.now()),today=now.slice(0,10),hm=now.slice(11,16)
   const automatic=tab===5&&date===today&&hm>='09:25'&&hm<'09:30'
   hint.textContent='正在获取东方财富数据…'
   try{
     let d=background?payload:tab===5?sessions.get(date):null
     if(!d||d.base!==base){
       const data=await api('review?q='+base.replaceAll('-','')+(force?'&refresh=1':''))
       if(id!==revision)return
       if(!data.rows.length||data.total!==data.rows.length||new Set(data.rows.map(r=>r.name)).size!==data.total){
         hint.textContent=base+' · 涨停池缺失或不完整，暂停排名';return
       }
       d={date,base,pool:data.rows,samples:{},after:{},stale:!!data.stale}
     }
     if(tab===6){payload=d;hint.textContent=base+' · '+(d.stale?'旧缓存 · ':'')+'东方财富 · 按行业内涨停家数和最高连板排序';paint();return}
     payload=d
     if(!d.after||typeof d.after!=='object')d.after={}
     const note=()=>base+' → '+date+' · '+(d.stale?'旧缓存 · ':'')+'北京时间 09:25 至 09:30 前台采集，锁定首笔有效快照。盘中成交不回填竞价。'
     hint.textContent=note()
     if(!background)paint()
     if(hm<'09:25'&&date===today||date!==today&&date!==session(today))return
     const names=d.pool.filter(r=>automatic?!d.samples[r.name]:!background||d.samples[r.name]&&!d.after[r.name]).map(r=>r.name)
     let failed=0,seen=0
     for(let i=0;i<names.length;i+=30){
       if(id!==revision||document.hidden||!desk.open)return
       const batch=names.slice(i,i+30)
       const rows=await api('snapshot?q='+batch.join(',')).catch(()=>[])
       if(id!==revision||document.hidden||!desk.open)return
       const ts=Date.now()
       for(const tick of Array.isArray(rows)?rows:[]){
         if(!batch.includes(tick.name)||!Number.isFinite(tick.time)||tick.time>ts+5000||etStamp(tick.time).slice(0,10)!==date)continue
         const b=auctionSample(date,tick,ts)
         if(b&&!d.samples[tick.name]){d.samples[tick.name]=b;seen++}
         else if(!automatic&&etStamp(tick.time).slice(11,16)>='09:30'&&tick.price>0&&tick.open>0&&tick.time>(d.after[tick.name]?.time||0)){
           d.after[tick.name]={time:tick.time,price:tick.price,open:tick.open};seen++
         }
       }
       if(!rows?.length)failed++
       if(automatic&&seen)saveDay(d)
     }
     const saved=!Object.keys(d.samples).length||saveDay(d)
     hint.textContent=note()+(!saved?' · 本机保存失败':'')+(failed?' · 部分行情请求失败':'')+(automatic&&!seen&&names.length?' · 等待有效竞价数据':'')
     if(!body.contains(document.activeElement)&&!body.querySelector('details[open]'))paint()
   }catch(e){if(id===revision)hint.textContent='加载失败，可点击刷新重试 · '+e.message}
 }
 setInterval(async()=>{
   if(!desk.open||tab!==5||document.hidden||collecting||!payload||payload.date!==day.value)return
   const stamp=etStamp(Date.now()),hm=stamp.slice(11,16)
   if(stamp.slice(0,10)!==day.value||hm<'09:25'||hm>='09:35')return
   const locked=Object.keys(payload.samples)
   if(hm<'09:30'?locked.length===payload.pool.length:!locked.some(name=>!payload.after[name]))return
   collecting=true
   const id=++revision
   try{await loadAuction(id,false,true)}finally{if(id===revision)collecting=false}
 },30000)
 function paint(){
   body.replaceChildren();stats.replaceChildren();actions.replaceChildren()
   if(tab===11){syncPicks();if(payload)smartView(payload);return}
   if(tab===10){if(payload)flowRanking(payload);syncPicks();return}
   if(tab>=7){if(payload)researchView(payload);syncPicks();return}
   if(tab>=5){if(payload){if(tab===5)auctionView(payload);else sectorView(payload.pool)}syncPicks();return}
   if(tab===4){if(payload)moodView(payload);syncPicks();return}
   syncPicks()
   if(tab<2&&!payload)return
   if(tab===0){if(comparison)comparisonView();else ladder(payload.rows);syncPicks()}
   if(tab===1)heat(payload.rows)
   if(tab===2)watch()
   if(tab===3)monitor()
   if(!body.childElementCount)body.append(node('p',tab===0&&!payload.rows.length?'该日期没有涨停池记录，可尝试最近交易日。':'没有符合条件的记录'))
 }
 async function update(force=false){
   const id=++revision
   collecting=false
   payload=null;comparison=null;paint()
   if(tab===11)return loadSmart(id,force)
   if(tab===10)return loadRanking(id)
   if(tab>=7)return loadResearch(id,force)
   if(tab===4)return loadMood(id,force)
   if(tab>=5){
     collecting=true
     try{return await loadAuction(id,force)}finally{if(id===revision)collecting=false}
   }
   if(tab>=2){
     hint.textContent=tab===2?'星标优先显示，备注保存在本机。跨筛选保留勾选，批量预警默认填入日线 MA 5/20 金叉，确认后创建。':'接近目标价仅检查 90 秒内的快照穿越预警。待检查包括等待数据、缺少自选或计算异常。'
     return
   }
   if(!tab&&(!day.value||!day.validity.valid)){hint.textContent='请选择有效日期';return}
   if(comparing&&(!prior.value||!prior.validity.valid||prior.value>=day.value)){hint.textContent='基准日应早于本期日期';return}
   hint.textContent='正在获取东方财富数据…'
   try{
     const fetchPool=q=>api('review?q='+q.replaceAll('-','')+(force?'&refresh=1':''))
     if(!tab&&[day.value,...(comparing?[prior.value]:[])].some(q=>session(q)!==q)){
       hint.textContent='休市日没有涨停池，请选择交易日。';return
     }
     let data,earlier,notice=''
     const requested=day.value
     try{
       ;[data,earlier]=await Promise.all([fetchPool(tab?'sectors':requested),comparing?fetchPool(prior.value):null])
     }catch(e){
       if(tab||comparing||!autoDay||!e.message.includes('涨停池日期'))throw e
       const fallback=session(requested,true)
       data=await fetchPool(fallback)
       if(id!==revision)return
       day.value=fallback
       notice='当期数据不可用，显示上一交易日 · '+fallback+' · '
     }
     if(id!==revision)return
     if(earlier){
       const empty=!earlier.rows.length?prior.value:!data.rows.length?day.value:null
       if(empty){hint.textContent=empty+' 没有可用涨停池，请另选交易日。';return}
       const partial=[data,earlier].some(d=>d.total!==d.rows.length)
       comparison=comparePools(earlier.rows,data.rows)
       payload=data
       hint.textContent=(data.stale||earlier.stale?'更新失败，使用旧缓存 · ':'')+(partial?'样本不完整 · ':'')+
         '东方财富 · 基准日 '+prior.value+' → 本期 '+day.value+' · 仅比较两日涨停池，未上榜不代表下跌。盘中结果可能变化。'
       paint();return
     }
     if(!tab&&!data.rows.length){
       hint.textContent=notice+day.value+' 没有可用涨停池，请另选交易日。';return
     }
     payload=data
     const time=tab&&data.rows[0]?.time?etStamp(data.rows[0].time*1000):etStamp(data.fetched)
     hint.textContent=notice+(data.stale?'更新失败，显示旧缓存 · ':'')+(data.source==='sina'?'备用源新浪行业 · '+time+' 北京时间获取 · 点击查看领涨股':'东方财富 · '+(tab?'最新行业成交额前 100 · '+time+' 北京时间 · 点击板块查看领涨股':'涨停池 '+data.rows.length+' / '+data.total+' 只 · '+time+' 北京时间获取 · 盘中数据会变化'))
     paint()
   }catch(e){if(id===revision)hint.textContent='加载失败，可点击刷新重试 · '+e.message}
 }
 function select(i){
   tabs[i].scrollIntoView({block:'nearest',inline:'nearest'})
   tab=i;query.value='';$('#rvDayLabel').hidden=i===10||i===8||i>0&&i<4
   if(autoDay&&[0,4,5,6,7,9,11].includes(i)){
     latestSession()
     if(i===5)day.value=session(day.max)
   }
   $('#rvDayLabel').firstChild.textContent=i===4?'截至':'本期'
   filter.hidden=i===11;query.hidden=i===4||i===11
   comparing=false;$('#rvPriorLabel').hidden=true;compare.hidden=i!==0;compare.setAttribute('aria-pressed','false')
   query.placeholder=i===10?'搜索股票、代码或行业':i>=7?(i===8?'搜索板块或领涨股':'搜索股票、代码或行业'):['搜索股票、代码或行业','搜索板块或领涨股','搜索股票、代码或备注','搜索股票、条件或状态','','搜索股票、代码或行业','搜索股票、代码或行业'][i]
   tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
   options([
     [['','全部梯队'],['multi','仅连板'],['first','仅首板']],
     [['rise','涨幅优先'],['loss','跌幅优先'],['cash','成交额优先']],
     [['','全部自选'],['star','重点关注'],...lists.groups.map((g,j)=>[String(j),g.name])],
     [['','全部规则'],['active','已启用'],['near','接近目标价'],['attention','待检查'],['paused','已暂停'],['log','触发历史']],
     [['5','近 5 个交易日'],['10','近 10 个交易日']],
     [['','全部梯队'],['rated','可评分'],['multi','仅连板'],['up','竞价高开']],
     [['','全部梯队'],['top','行业最高板'],['multi','仅连板'],['solid','连板且未炸板']],
     ...[7,8,9].map(n=>[['rise','涨幅优先'],['loss','跌幅优先'],['cash','成交额优先'],...(n===8?[]:[['turn','换手率优先'],['size','流通市值优先'],['repeat','多次涨停'],['reseal','炸板回封']])]),
     [['rise','净流入优先'],['loss','净流出优先'],['move','五分钟异动']],[]
   ][i])
   body.scrollTop=0;update()
 }
 tabs.forEach((b,i)=>b.onclick=()=>select(i))
 query.oninput=filter.onchange=()=>{body.scrollTop=0;if(tab===4)update();else paint()}
 compare.onclick=()=>{
   if(comparing){select(0);return}
   comparing=true;$('#rvPriorLabel').hidden=false;setPrior()
   compare.setAttribute('aria-pressed','true')
   options([['','全部变化'],['both','两日均上榜'],['added','本期新增'],['absent','本期未上榜']])
   body.scrollTop=0;update()
 }
 prior.onchange=()=>update()
 day.onchange=()=>{autoDay=false;if(comparing)setPrior();update()}
 function latestSession(){
   const now=etStamp(Date.now())
   day.max=now.slice(0,10)
   day.value=session(day.max,now.slice(11,16)<'09:25')
 }
 $('#rvRefresh').onclick=()=>{
   if(autoDay&&[0,7,9].includes(tab)&&!comparing)latestSession()
   update(true)
 }
 $('#rvClose').onclick=()=>desk.close()
 desk.onclose=()=>{revision++}
 $('#reviewOpen').hidden=false
 $('#reviewOpen').onclick=()=>{
   if(replay)return
   autoDay=true;latestSession()
   selected.clear();picks.clear();desk.showModal();select(0)
 }
 setInterval(()=>{
   if(!desk.open||tab!==3||document.hidden)return
   if(body.contains(document.activeElement)||actions.contains(document.activeElement))return
   const top=body.scrollTop;paint();body.scrollTop=top
 },10000)
}
if(!online)deskTools.restore()

// Require both ends of a backdrop click outside the same dialog.
{
 let outside=null
 function backdrop(e){
   const d=e.target
   if(!(d instanceof HTMLDialogElement)||!d.open)return null
   const r=d.getBoundingClientRect()
   return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom?d:null
 }
 document.addEventListener('pointerdown',e=>{outside=e.button===0?backdrop(e):null},true)
 document.addEventListener('click',e=>{
   const d=outside
   outside=null
   if(!d||backdrop(e)!==d)return
   if(d.requestClose)d.requestClose()
   else if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close()
 },true)
 for(const d of document.querySelectorAll('#editor,#signalConfig,#markDialog,#shapeEditor,#layerEdit')){
   let changed=false
   d.addEventListener('input',()=>{changed=true})
   d.addEventListener('click',e=>{if(e.target.closest('[data-cross],#defaultMarks'))changed=true})
   d.addEventListener('close',()=>{changed=false})
   d.addEventListener('cancel',e=>{
     if(changed&&!confirm('放弃未保存的修改并关闭？'))e.preventDefault()
   })
 }
}

})()
