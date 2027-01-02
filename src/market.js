(function(root){
function sma(a,n,state){
 const result=new Array(a.length)
 let sum=0
 for(let i=0;i<a.length;i++){
   if(state&&i===a.length-1)state.sum=sum
   sum+=a[i]
   if(i>=n)sum-=a[i-n]
   result[i]=i>=n-1?sum/n:null
 }
 return result
}
function ema(a,n){
 const result=new Array(a.length)
 let p=a[0]
 for(let i=0;i<a.length;i++)result[i]=p+=(a[i]-p)*2/(n+1)
 return result
}
function rsi(a,n,state){
 const result=new Array(a.length)
 let u=0,d=0
 if(a.length)result[0]=null
 for(let i=1;i<a.length;i++){
   if(state&&i===a.length-1){state.u=u;state.d=d}
   const v=a[i]-a[i-1],k=i<=n?1:(n-1)/n
   u=u*k+Math.max(v,0);d=d*k+Math.max(-v,0)
   result[i]=i<n?null:u+d===0?50:100*u/(u+d)
 }
 return result
}
function bands(a,n){
 let m=sma(a,n)
 const s=m.map((v,i)=>{
   if(v===null)return null
   let sum=0
   for(let j=i-n+1;j<=i;j++)sum+=(a[j]-v)**2
   return 2*Math.sqrt(sum/n)
 })
 return [m,m.map((x,i)=>x===null?null:x+s[i]),m.map((x,i)=>x===null?null:x-s[i])]
}
function parseCSV(src){
 let [header,...lines]=src.trim().split(/\r?\n/)
 if(header.toLowerCase().replace(/\s/g,'')!=='date,open,high,low,close,volume')throw Error('请按示例文件的列顺序导入')
 if(lines.length<2||lines.length>50000)throw Error('需要 2 至 50000 行数据')
 let last=''
 return lines.map((line,i)=>{
 let [date,...cols]=line.split(',').map(s=>s.trim()),[o,h,l,c,v]=cols.map(Number)
 if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date<=last||cols.length!==5||cols.some(s=>!s||!Number.isFinite(+s))||h<Math.max(o,c)||l>Math.min(o,c)||v<0)throw Error('第 '+(i+2)+' 行日期、顺序或行情数值错误')
 last=date;return {date,o,h,l,c,v}
 })
}
function rollup(mode){
 const bars=[]
 let key
 function push(r){
   if(mode==='D'){bars.push(r);return}
   const t=mode==='W'?Math.floor((Date.parse(r.date)/86400000+3)/7):r.date.slice(0,7)
   if(key!==t){
     const {turn,tdxIndex,tdxReport,tdxCash,tdxIncome,tdxBalance,tdxNet,tdxFlow,tdxOpen,tdxFree,tdxEquity,amount,...first}=r
     bars.push(first);key=t
   }
   else{const b=bars.at(-1);b.date=r.date;b.c=r.c;b.h=Math.max(b.h,r.h);b.l=Math.min(b.l,r.l);b.v+=r.v}
 }
 return {bars,push}
}
function aggregate(rows,mode){
 if(mode==='D')return rows
 const stream=rollup(mode)
 for(const r of rows)stream.push(r)
 return stream.bars
}
function demo(seed,start){
 let rand=()=>((seed=seed*16807%2147483647)/2147483647)
 let rows=[],c=start
 for(let d=Date.UTC(2022,0,3);d<=Date.UTC(2026,11,15);d+=86400000){
 let day=new Date(d);if([0,6].includes(day.getUTCDay()))continue
 let o=c*(.994+rand()*.012);c=o*(.979+rand()*.043)
 rows.push({date:day.toISOString().slice(0,10),o,c,h:Math.max(o,c)*(1+rand()*.012),l:Math.min(o,c)*(1-rand()*.012),v:Math.floor((.2+rand())*1e7)})
 }
 return rows
}
function adjust(rows){
 if(rows.some(t=>!Number.isFinite(t.adj)||t.adj<=0||t.c<=0))return null
 return rows.map(t=>{const f=t.adj/t.c;return {...t,o:t.o*f,h:t.h*f,l:t.l*f,c:t.adj}})
}
const beijing=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})
const et=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})
// Cache only the time labels. Prices and volume may change in place.
const minuteLabels=new WeakMap()
function intraday(snapshot,size,extended){
 if(snapshot.china&&snapshot.scale===size){
   let labels=minuteLabels.get(snapshot)
   if(!labels){labels=[];minuteLabels.set(snapshot,labels)}
   return snapshot.data.map((r,i)=>{
     if(labels[i]?.t!==r.t)labels[i]={t:r.t,date:beijing.format(r.t*1000)}
     return {...r,date:labels[i].date,session:'regular',latest:r.t}
   })
 }
 const result=[]
 for(const r of snapshot.data){
   const p=snapshot.periods.find(p=>r.t>=p.start&&r.t<p.end)
   if(!p||(!extended&&p.session!=='regular'))continue
   const t=p.start+Math.floor((r.t-p.start)/(size*60))*size*60
   const prev=result.at(-1)
   if(prev?.t===t){
     prev.h=Math.max(prev.h,r.h);prev.l=Math.min(prev.l,r.l)
     prev.c=r.c;prev.v+=r.v;prev.latest=r.t
   }else result.push({...r,t,date:(snapshot.china?beijing:et).format(t*1000),session:p.session,latest:r.t})
 }
 return result
}
function addTick(snapshot,tick){
 if(snapshot.name!==tick.name)return false
 const t=Math.floor(tick.time/60000)*60,c=tick.price
 const last=snapshot.data.at(-1)
 if(!last||t<last.t||!snapshot.periods.some(p=>t>=p.start&&t<p.end))return false
 if(t>last.t)snapshot.data.push({t,o:c,h:c,l:c,c,v:0})
 else{last.h=Math.max(last.h,c);last.l=Math.min(last.l,c);last.c=c}
 return true
}

// Visual guide only. Never bridge lunch or overnight, or synthesize bars.
function minuteLink(a,b,scale){
 if(!a||a.date.slice(0,10)!==b.date.slice(0,10)||a.date.slice(11,13)<'12'&&b.date.slice(11,13)>='12')return null
 const date=a.date.slice(0,10)
 if(exchangeClosures[1].has(date))return null
 const steps=(b.t-a.t)/(60*scale)
 return Number.isInteger(steps)&&steps>0?steps-1:null
}
// Project sparse sessions onto a regular time axis without changing study inputs.
// Only dates with independent evidence of trading may occupy display slots.
function dailyDisplay(rows,missing,evidence){
 const traded=new Set(evidence.filter(b=>b.v>0).map(b=>b.date))
 const dates=[...new Set(missing)].filter(date=>traded.has(date)&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)&&
   [1,2,3,4,5].includes(new Date(date).getUTCDay())).sort()
 if(!dates.length)return null
 const bars=[],slots=[],source=[]
 let k=0
 for(let i=0;i<rows.length;i++){
   const next=rows[i],prev=rows[i-1],first=k
   while(k<dates.length&&dates[k]<next.date)k++
   if(prev?.c>0&&next.o>0&&prev.v>0&&next.v>0){
     const price=j=>Math.round((prev.c+(next.o-prev.c)*j/(k-first))*100)/100
     for(let j=first;j<k;j++){
       const o=price(j-first),c=price(j-first+1)
       bars.push({date:dates[j],o,c,h:Math.max(o,c),l:Math.min(o,c),v:0,placeholder:true,estimated:true})
       source.push(i-1)
     }
   }
   if(dates[k]===next.date)k++
   slots.push(bars.length)
   bars.push(next)
   source.push(i)
 }
 return bars.length===rows.length?null:{bars,slots,source,gaps:[]}
}
function minuteDisplay(rows,scale){
 const bars=[],slots=[],source=[],gaps=[]
 let missing=0
 for(let start=0;start<rows.length;){
   let stop=start+1,absent=0
   while(stop<rows.length){
     const gap=minuteLink(rows[stop-1],rows[stop],scale)
     if(gap===null)break
     absent+=gap
     stop++
   }
   missing+=absent
   const sparse=absent>0&&absent*10>=stop-start+absent
   for(let i=start;i<stop;i++){
     if(i>start&&rows[i].t-rows[i-1].t>scale*60){
       const prev=rows[i-1]
       const first=prev.t+scale*60,last=rows[i].t-scale*60
       gaps.push({before:prev.t,after:rows[i].t,index:i,count:(last-first)/(scale*60)+1,
         first:beijing.format(first*1000),last:beijing.format(last*1000),filled:sparse})
     }
     if(sparse&&i>start){
       const prev=rows[i-1],c=prev.c
       for(let t=prev.t+scale*60;t<rows[i].t;t+=scale*60){
         bars.push({t,date:beijing.format(t*1000),o:c,h:c,l:c,c,v:0,session:'regular',placeholder:true})
         source.push(i-1)
       }
     }
     slots.push(bars.length)
     source.push(i)
     bars.push(rows[i])
   }
   start=stop
 }
 const total=rows.length+missing
 return {bars,slots,source,gaps,coverage:{total,missing,filled:bars.length-rows.length,rate:total?rows.length/total*100:null}}
}
// Pick the nearest real-bar window whose projected time stays under the cursor.
function zoomEnd(slots,end,oldCount,count,ratio){
 const anchor=(last,size)=>slots[last-size]*(1-ratio)+(slots[last-1]+1)*ratio
 const target=anchor(end,oldCount)
 let lo=count,hi=slots.length
 while(lo<hi){
   const mid=Math.floor((lo+hi)/2)
   if(anchor(mid,count)<target)lo=mid+1
   else hi=mid
 }
 return lo>count&&Math.abs(anchor(lo-1,count)-target)<Math.abs(anchor(lo,count)-target)?lo-1:lo
}
// Exchange-local dates. See docs/QUOTE-ACCEPTANCE.md for official schedules.
const exchangeClosures=[
 new Set('2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26 2026-12-25 2027-01-01 2027-01-18 2027-02-15 2027-03-26 2027-05-31 2027-06-18 2027-07-05 2027-09-06 2027-11-25 2027-12-24'.split(' ')),
 new Set('2026-01-01 2026-01-02 2026-02-16 2026-02-17 2026-02-18 2026-02-19 2026-02-20 2026-02-23 2026-04-06 2026-05-01 2026-05-04 2026-05-05 2026-06-19 2026-09-25 2026-10-01 2026-10-02 2026-10-05 2026-10-06 2026-10-07 2027-01-01 2027-02-05 2027-02-08 2027-02-09 2027-02-10 2027-02-11 2027-02-12 2027-04-05 2027-05-03 2027-05-04 2027-05-05 2027-06-09 2027-09-15 2027-10-01 2027-10-04 2027-10-05 2027-10-06 2027-10-07'.split(' '))
]
const shortDays=new Set(['2026-11-27','2026-12-24','2027-11-26'])
function tradingDay(date,china){
 const known=/^202[67]-/.test(date)
 const open=new Date(date).getUTCDay()%6>0&&!exchangeClosures[china?1:0].has(date)
 return {known,open,close:china?'15:00':shortDays.has(date)?'13:00':'16:00'}
}
function quoteHealth(now,china,age,offline,retrying,stale){
 const hm=now.slice(11,16)
 const day=tradingDay(now.slice(0,10),china)
 const regular=day.open&&hm>='09:30'&&hm<day.close&&(!china||hm<'11:30'||hm>='13:00')
 let issue=''
 if(offline)issue='网络离线'
 else if(retrying)issue='重连中'
 else if(stale)issue='旧数据'
 else if(age!==null&&age< -60)issue='检查时钟'
 else if(regular&&age===null)issue='等待报价'
 else if(regular&&age>90)issue='报价较早'
 return {regular,issue}
}
function strengthSeries(stock,industry,benchmark,span){
 const byDate=rows=>new Map(rows.map(r=>[r.date,r.c]))
 const board=byDate(industry),index=byDate(benchmark)
 const common=stock.filter(r=>r.c>0&&board.get(r.date)>0&&index.get(r.date)>0).slice(-span-1)
 if(common.length<2)return []
 const base=common[0]
 return common.map(r=>({date:r.date,stock:(r.c/base.c-1)*100,board:(board.get(r.date)/board.get(base.date)-1)*100,index:(index.get(r.date)/index.get(base.date)-1)*100}))
}
// Full-market radar uses snapshot change and absolute activity, never daily bar estimates.
function radarMatch(row,rule){
 return Number.isFinite(row.change)&&Math.abs(row.change)>=rule.pct&&
   (!rule.side||Math.sign(row.change)===rule.side)&&
   (!rule.min||Number.isFinite(row.volume)&&row.volume>=rule.min)
}
function radarTransition(states,row,rule,time){
 const old=states.get(row.id)
 if(old&&time<=old.time)return false
 const hit=radarMatch(row,rule),sign=Math.sign(row.change)
 const fire=!!old&&time-old.time<=125000&&hit&&(!old.hit||old.sign!==sign)&&time-old.sent>=300000
 states.set(row.id,{hit,sign,time,sent:fire?time:old?.sent??-Infinity})
 return fire
}
function watchMove(samples,tick,threshold,ratio=3){
 const last=samples.at(-1)
 if(last&&tick.time<=last.time)return []
 while(samples.length&&tick.time-samples[0].time>60000)samples.shift()
 const first=samples[0]
 samples.push(tick)
 if(!first||tick.time-last.time>20000){
   samples.splice(0,samples.length-1)
   return []
 }
 const events=[]
 if(Number.isFinite(last.ratio)&&last.ratio<ratio&&tick.ratio>=ratio)events.push({type:'量比放大 '+tick.ratio.toFixed(2)+' 倍',positive:tick.price>=tick.prev})
 for(const key of ['upper','lower']){
   if(tick.price===tick[key]&&last.price!==tick.price)events.push({type:key==='upper'?'触及涨停':'触及跌停',positive:key==='upper'})
 }
 const diff=(tick.price/first.price-1)*100
 if(Math.abs(diff)+1e-9>=threshold){
   events.push({type:(diff>0?'快速上涨':'快速下跌')+' '+Math.abs(diff).toFixed(2)+'%',positive:diff>0})
   samples.splice(0,samples.length-1)
 }
 return events
}
// Score only dates observable in both series. A missing session may be a suspension.
function coverageScore(data,calendar,china){
 if(!data?.length||!calendar?.length)return null
 const audit=historyAudit(data,calendar.slice(-120),china)
 if(!audit)return null
 const missing=audit.missing.length
 return {...audit,score:Math.floor(100*(audit.total-missing)/audit.total)}
}
function repairGain(old,item,missing){
 if(!old?.data?.length||!missing?.length||item?.name!==old.name||item.stale||item.localDaily||!item.data?.length)return 0
 const dates=new Set()
 let last=''
 for(const {date,o,h,l,c,v,estimated,synthetic,placeholder} of item.data){
   if(estimated||synthetic||placeholder)return 0
   if(!/^\d{4}-\d\d-\d\d$/.test(date)||date<=last||![o,h,l,c,v].every(Number.isFinite)||
     l<=0||l>Math.min(o,c)||h<Math.max(o,c)||v<0)return 0
   last=date
   dates.add(date)
 }
 if(old.data.some(b=>!dates.has(b.date)))return 0
 const wanted=new Set(missing)
 let gain=0
 for(const bar of item.data)if(wanted.has(bar.date)){
   if(bar.v<=0||bar.estimated||bar.synthetic)return 0
   gain++
 }
 return gain
}
// Compare the same completed session only, without using either price to fill the other.
function compareClose(a,b,before){
 if(!a?.name||a.name!==b?.name||a.stale||b.stale||!a.data?.length||!b.data?.length)return null
 const match=new Map(b.data.map(bar=>[bar.date,bar]))
 for(let j=a.data.length-1;j>=0;j--){
   const x=a.data[j],y=match.get(x.date)
   if(x.date>=before||!y||x.split||y.split||!(x.v>0&&y.v>0)||![x.c,y.c].every(n=>Number.isFinite(n)&&n>0))continue
   return {date:x.date,first:x.c,second:y.c,diff:Math.abs(x.c-y.c)/Math.min(x.c,y.c)*100}
 }
 return null
}
function tickAnomaly(next,previous){
 if((next.high>0&&next.price>next.high+1e-6)||(next.low>0&&next.price<next.low-1e-6)||
    (next.upper>0&&next.price>next.upper)||(next.lower>0&&next.price<next.lower))return '报价超出有效区间'
 if(previous?.price>0&&next.time>=previous.time&&next.time-previous.time<=30000&&
    Math.abs(next.price/previous.price-1)>.15)return '短时价格跳变'
 return ''
}
function rejectQuote(next,previous,now=Date.now()){
 if(!next?.name||!Number.isFinite(next.price)||next.price<=0)return '价格无效'
 if(!Number.isFinite(next.time)||next.time<=0)return '时间无效'
 if(next.time>now+300000)return '时间超前超过 5 分钟，请核对本机时钟'
 if(previous&&previous.time>next.time)return '晚到的旧报价'
 return ''
}
// Last 20 observed daily closes. The peak must precede the trough.
function trendScore(data){
 const bars=data.slice(-21)
 if(bars.length!==21||!bars.every(b=>Number.isFinite(b.c)&&b.c>0))return null
 const close=bars.at(-1).c,mean=n=>bars.slice(-n).reduce((s,b)=>s+b.c,0)/n
 const fast=mean(5),slow=mean(20)
 return [close>fast,close>slow,fast>slow,close>bars.at(-6).c,close>bars[0].c].filter(Boolean).length*20
}
function reviewEvidence(data){
 const bars=data.slice(-20)
 if(bars.length<20||bars.some(b=>!Number.isFinite(b.c)||b.c<=0))return []
 let peak=0,from=0,to=0,loss=0,up=0,down=0
 const volume=bars.every(b=>Number.isFinite(b.v)&&b.v>=0)
 for(let i=1;i<bars.length;i++){
   const b=bars[i],prev=bars[i-1]
   if(b.c>bars[peak].c)peak=i
   const drop=1-b.c/bars[peak].c
   if(drop>loss){loss=drop;from=peak;to=i}
   if(volume&&b.v>prev.v){
     if(b.c>prev.c)up++
     if(b.c<prev.c)down++
   }
 }
 const out=[{title:'近 20 根最大回撤',value:(-100*loss).toFixed(2)+'%',
   detail:loss?[from,to].map(i=>[bars[i].date,bars[i].c.toFixed(2)].join(' ')).join(' → '):'收盘价未回落'}]
 const score=trendScore(data)
 if(score!=null)out.push({title:'综合趋势评分',value:score+' / 100',detail:'收盘高于 MA5、MA20，MA5 高于 MA20，5 日、20 日涨幅为正，各 20 分'})
 if(loss){
   const first=bars.findIndex((bar,i)=>i>to&&bar.c>=bars[from].c)
   const gap=(bars.at(-1).c/bars[from].c-1)*100
   out.push({title:'首次收复回撤前峰',value:first<0?'尚未收复':bars[first].date,
     detail:first<0?'从谷底至末根仍低于前峰':'按谷底后的日线收盘价判断'})
   out.push({title:'末根相对回撤前峰',value:(gap>0?'+':'')+gap.toFixed(2)+'%',detail:'末根可能未收盘'})
 }
 if(volume&&loss){
   let falling=0,louder=0
   for(let i=from+1;i<=to;i++){
     if(bars[i].c>=bars[i-1].c)continue
     falling++
     if(bars[i].v>bars[i-1].v)louder++
   }
   out.push({title:'回撤期放量下跌',value:louder+' / '+falling,detail:'放量下跌次数占区间下跌次数'})
 }
 if(volume)out.push({title:'放量上涨 / 下跌',value:up+' / '+down,detail:'近 19 次日间比较，量增且价格变化'})
 return out
}
function dailyReview(data){
 const bars=data.slice(-60),last=bars.at(-1)
 if(!last||!(last.c>0))return []
 const pct=n=>(n>0?'+':'')+n.toFixed(2)+'%'
 const out=[]
 function add(title,value,detail){out.push({title,value,detail})}
 const recent=bars.slice(-20)
 if(recent.length===20&&recent.every(b=>Number.isFinite(b.c)&&b.c>0)){
   const ma=recent.reduce((s,b)=>s+b.c,0)/20
   add('相对 MA20',pct((last.c/ma-1)*100),'20 日均价 '+ma.toFixed(2))
 }
 if(bars.length>=21&&bars.at(-21).c>0)add('20 日涨跌',pct((last.c/bars.at(-21).c-1)*100),'20 日前收盘 '+bars.at(-21).c.toFixed(2))
 const prior=bars.slice(-6,-1)
 if(prior.length===5&&prior.every(b=>Number.isFinite(b.v)&&b.v>=0)&&Number.isFinite(last.v)&&last.v>=0){
   const avg=prior.reduce((s,b)=>s+b.v,0)/5
   if(avg>0)add('成交量对比',(last.v/avg).toFixed(2)+' 倍','相较此前 5 日均量')
 }
 if(bars.length===60&&bars.every(b=>Number.isFinite(b.h)&&b.h>=b.c)){
   const peak=Math.max(...bars.map(b=>b.h))
   add('距 60 日高点',pct((last.c/peak-1)*100),'区间最高 '+peak.toFixed(2))
 }
 return out
}
// Compare only the intersection of observed ranges. No synthetic calendar or prices.
function historyAudit(data,reference,china){
 if(!data.length||!reference.length)return null
 const start=[data[0].date,reference[0].date].sort()[1]
 const end=[data.at(-1).date,reference.at(-1).date].sort()[0]
 if(!start||!end||start>=end)return null
 const observed=new Set(data.map(b=>b.date))
 const dates=[...new Set(reference.filter(b=>b.date>=start&&b.date<=end&&b.c>0&&
   /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(b.date)&&(china==null?new Date(b.date).getUTCDay()%6!==0:tradingDay(b.date,china).open)).map(b=>b.date))]
 if(dates.length<2)return null
 return {start:dates[0],end:dates.at(-1),total:dates.length,missing:dates.filter(d=>!observed.has(d))}
}
function sessionGaps(snapshot,extended){
 const step=(snapshot.scale||1)*60,periods=snapshot.periods||[]
 const last=new Map(),gaps=[]
 for(const bar of snapshot.data){
   const session=periods.find(p=>p.start<=bar.t&&bar.t<p.end&&(extended||p.session==='regular'))
   if(!session)continue
   const prev=last.get(session)
   const steps=(bar.t-prev)/step
   if(Number.isInteger(steps)&&steps>1)gaps.push({first:prev+step,last:bar.t-step,count:steps-1})
   last.set(session,bar.t)
 }
 return gaps
}
function restoreMinutes(old,item,network=false){
 if(!old||old.provider!==item.provider||old.name!==item.name||old.scale!==item.scale||old.stale)return item
 const step=(item.scale||1)*60
 if(!Number.isSafeInteger(step)||step<=0||!Array.isArray(old.data)||!Array.isArray(old.periods)||
   old.data.some((b,i)=>!Number.isSafeInteger(b.t)||i&&old.data[i-1].t>=b.t))return item
 const previous=new Map(old.data.map(b=>[b.t,b]))
 const matches=b=>{
   const prior=previous.get(b.t)
   return prior&&['o','h','l','c','v'].every(field=>prior[field]===b[field])
 }
 const data=[]
 for(const bar of item.data){
   const left=data.at(-1)
   if(left&&bar.t-left.t>step&&(bar.t-left.t)%step===0&&bar.t<old.data.at(-1).t&&matches(left)&&matches(bar)){
     const session=item.periods.find(p=>p.start<=left.t&&bar.t<p.end)
     if(session&&(!network||session.session==='regular')&&old.periods.some(p=>p.start===session.start&&p.end===session.end&&p.session===session.session)){
       for(let t=left.t+step;t<bar.t;t+=step){
         const known=previous.get(t)
         if(known?.v>0&&!known.estimated&&!known.synthetic&&!known.placeholder&&
           [known.o,known.h,known.l,known.c,known.v].every(Number.isFinite)&&
           known.l>0&&known.l<=Math.min(known.o,known.c)&&known.h>=Math.max(known.o,known.c))data.push({...known,restored:true})
       }
     }
   }
   data.push(bar)
 }
 const restored=data.length-item.data.length
 return restored?{...item,data,restored}:item
}
root.market={radarMatch,radarTransition,tradingDay,restoreMinutes,coverageScore,repairGain,compareClose,tickAnomaly,historyAudit,sessionGaps,dailyDisplay,trendScore,reviewEvidence,dailyReview,rejectQuote,rollup,strengthSeries,watchMove,quoteHealth,zoomEnd,minuteDisplay,minuteLink,intraday,addTick,adjust,sma,ema,rsi,bands,parseCSV,aggregate,demo}
if(typeof module!=='undefined')module.exports=root.market
})(globalThis)
