// Synthetic, deterministic workload; no user data or network.
const root=require('node:path').resolve(process.argv[2]||__dirname+'/..')
require(root+'/src/market')
const {open}=require(root+'/src/cnstore'),kit=require(root+'/src/strategy')
const db=open(':memory:'),names=[],items=[]
for(let i=0;i<240;i++){
 const name=(600000+i)+'.SH'
 const data=Array.from({length:1000},(_,j)=>{
   const c=100+Math.round(300*Math.sin((i+j)/50))/100+j/1000
   return {date:new Date(Date.UTC(2020,0,1+j)).toISOString().slice(0,10),o:c,h:c+.1,l:c-.1,c,v:(i+1)*(j%70+1)}
 })
 const item={name,data,fetched:1}
 db.put(item);names.push(name);items.push(item)
}
function bench(label,fn){
 const times=[]
 for(let i=0;i<6;i++){
   const t=performance.now(),v=fn()
   if(i)times.push(performance.now()-t)
   if(i===5)console.log(label,Math.round(times.sort((a,b)=>a-b)[2]),'ms',v)
 }
}
bench('local JSON',()=>{
 let len=0
 for(let i=0;i<names.length;i+=24){
   const b=names.slice(i,i+24)
   len+=db.jsonBatch?db.jsonBatch(b).length:JSON.stringify(b.map(n=>db.get(n))).length
 }
 return len
})
bench('multi-period',()=>items.filter(x=>kit.evaluate(kit.templates[2],x.data)).length)
const cross={join:'AND',groups:[{join:'AND',rules:[]}]}
cross.groups[0].rules[0]={key:'macd',period:'D',within:5}
bench('MACD x 2400',()=>{
 let hits=0
 for(let i=0;i<10;i++)for(const item of items)if(kit.evaluate(cross,item.data))hits++
 return hits
})
db.close()