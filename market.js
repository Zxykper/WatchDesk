(function(root){
function sma(a,n){
 let sum=0
 return a.map((v,i)=>{sum+=v;if(i>=n)sum-=a[i-n];return i>=n-1?sum/n:null})
}
function ema(a,n){
 let p=a[0]
 return a.map(v=>p+=(v-p)*2/(n+1))
}
function rsi(a,n){
 let u=0,d=0
 return a.map((x,i)=>{
 if(!i)return null
 const v=x-a[i-1],k=i<=n?1:(n-1)/n
 u=u*k+Math.max(v,0);d=d*k+Math.max(-v,0)
 return i<n?null:u+d===0?50:100*u/(u+d)
 })
}
function bands(a,n){
 let m=sma(a,n)
 let s=m.map((v,i)=>v===null?null:2*Math.sqrt(a.slice(i-n+1,i+1).reduce((t,x)=>t+(x-v)**2,0)/n))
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
function aggregate(rows,mode){
 if(mode==='D')return rows
 let out=[],key
 for(let r of rows){
 let t=mode==='W'?Math.floor((Date.parse(r.date)/86400000+3)/7):r.date.slice(0,7)
 if(key!==t){out.push({...r});key=t}
 else{let b=out.at(-1);b.date=r.date;b.c=r.c;b.h=Math.max(b.h,r.h);b.l=Math.min(b.l,r.l);b.v+=r.v}
 }
 return out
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
root.market={adjust,sma,ema,rsi,bands,parseCSV,aggregate,demo}
})(globalThis)
