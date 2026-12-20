'use strict'
const cache=new Map(),pending=new Map()
const today=()=>new Date(Date.now()+28800000).toISOString().slice(0,10)
const num=v=>typeof v==='number'&&Number.isFinite(v)?v:null
function parse(raw,date){
 if(raw?.errmsg==='暂无数据')return null
 if(raw?.errid!==0||String(raw[1])!==date.replaceAll('-','')||!Array.isArray(raw.data))throw Error('资金日期或格式异常')
 const seen=new Set(),rows=[]
 for(const r of raw.data){
   const code=r[4]
   if(!/^\d{6}$/.test(code)||seen.has(code)||typeof r[16]!=='string')continue
   seen.add(code)
   rows.push({code,title:r[16].slice(0,24),dark:num(r[6]),light:num(r[7]),industry:String(r[18]||'').slice(0,24)})
 }
 if(!rows.length||rows.length!==+raw[2])throw Error('资金快照不完整')
 return {date,rows}
}
async function json(url,encoding='utf8',retry=true){
 try{return await getJSON(url,encoding)}catch(e){
   if(!retry)throw e
   return getJSON(url,encoding)
 }
}
async function getJSON(url,encoding){
 const r=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'})
 if(!r.ok)throw Error('资金源未响应')
 return JSON.parse(new TextDecoder(encoding).decode(await r.arrayBuffer()))
}
function cached(key,load){
 const old=cache.get(key)
 if(old?.expires>Date.now())return old.data
 if(pending.has(key))return pending.get(key)
 if(pending.size>=10)throw Error('查询繁忙，请稍后重试')
 const p=load().then(data=>{
   cache.delete(key)
   if(cache.size>=24)cache.delete(cache.keys().next().value)
   cache.set(key,{data,expires:Date.now()+(data?600000:120000)})
   return data
 }).finally(()=>pending.delete(key))
 pending.set(key,p)
 return p
}
function day(date){
 return cached(date,async()=>parse(await json('https://quotederivates.eastmoney.com/datacenter/darktrade?version=100&date='+date.replaceAll('-','')+'&NumPerPage=10000&sortflag=6&desc=1&market=0&label=个股&StartPage=1','gbk'),date))
}
async function quotes(){
 const page=async n=> (await json('https://push2delay2.eastmoney.com/api/qt/clist/get?pn='+n+'&pz=100&po=1&np=1&fltt=2&invt=2&fid=f12&fs=m:0+t:6,m:0+t:80,m:1+t:2,m:1+t:23,m:0+t:81+s:2048&fields=f12,f20,f62,f124,f2,f3','utf8',false)).data
 const first=await page(1)
 if(!first?.diff?.length||!(first.total>0&&first.total<=10000))throw Error('行情暂不可用')
 const list=[...first.diff]
 let next=2
 async function worker(){
   while(next<=Math.ceil(first.total/100)){
     const n=next++
     try{list.push(...(await page(n)).diff)}catch{break}
   }
 }
 await Promise.all(Array.from({length:4},worker))
 return {rows:list.filter(r=>/^\d{6}$/.test(r.f12)&&num(r.f124)>0&&r.f124<1e11).map(r=>({
   code:r.f12,price:num(r.f2),change:num(r.f3),cap:num(r.f20),net:num(r.f62),
   date:new Date(r.f124*1000+28800000).toISOString().slice(0,10)
 }))}
}
async function api(q){
 if(q==='quotes')return cached('quotes',quotes)
 const latest=q==='latest',start=latest?today():q
 if(!/^\d{4}-\d\d-\d\d$/.test(start)||!Number.isFinite(Date.parse(start))||new Date(start).toISOString().slice(0,10)!==start||start>today())throw Error('请选择有效日期')
 for(let i=0;i<(latest?8:1);i++){
   const date=new Date(Date.parse(start)-i*86400000).toISOString().slice(0,10)
   if(latest&&[0,6].includes(new Date(date).getUTCDay()))continue
   const data=await day(date)
   if(data)return data
 }
 return {date:start,rows:[]}
}
module.exports={api,parse}
