const test=require('node:test')
const assert=require('node:assert/strict')
require('../src/market')
const {evaluate}=require('../src/strategy')

test('MACD scan matches full EMA arrays, including short history and exclusions',()=>{
 const rows=Array.from({length:180},(_,i)=>({date:String(i),c:30+Math.sin(i/4)+Math.sin(i/13)}))
 const close=rows.map(r=>r.c),slow=market.ema(close,26)
 const dif=market.ema(close,12).map((v,i)=>v-slow[i]),dea=market.ema(dif,9)
 for(const key of ['macd','water','under'])for(const within of [1,7,20])for(const exclude of [true,false]){
   const rule={key,within,exclude,period:'D'}
   const plan={join:'AND',groups:[{join:'AND',rules:[rule]}]}
   for(let end=1;end<=rows.length;end++){
     let hit=false
     for(let i=Math.max(1,end-within);i<end;i++){
       if(dif[i-1]<=dea[i-1]&&dif[i]>dea[i]&&(key==='macd'||(key==='water'?dea[i]>0:dif[i]<0)))hit=true
     }
     const run=()=>evaluate(plan,rows.slice(0,end))
     if(!hit&&end<=within)assert.throws(run,/历史不足/)
     else assert.equal(run(),hit!==exclude?rows[end-1].date:'')
   }
 }
})
