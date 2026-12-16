globalThis.tdx=function(src,rows){
 if(src.length>4000)throw Error('公式限 4000 字符')
 let t=src.replace(/\{[^{}]*\}/g,'').toUpperCase().match(/:=|[A-Z_\u4e00-\u9fff][A-Z_0-9\u4e00-\u9fff]*|\d+(?:\.\d+)?|[^\s]/g)||[]
 if(t.length>300)throw Error('请精简公式')
 let i=0,vars=new Map(),out=[]
 for(let [key,field] of Object.entries({CLOSE:'c',OPEN:'o',HIGH:'h',LOW:'l',VOL:'v'})){
 let a=rows.map(r=>r[field]);vars.set(key,a);vars.set(key[0],a)
 }
 function take(s){if(t[i]!==s)throw Error('需要 '+s+'，实际为 '+(t[i]||'结尾'));i++}
 function atom(){
 let s=t[i++]
 if(!s)throw Error('缺少表达式')
 if(s==='('){let a=expr();take(')');return a}
 if(s==='-')return atom().map(x=>x==null?null:-x)
 if(/^\d/.test(s))return rows.map(()=>Number(s))
 if(t[i]!=='('){if(!vars.has(s))throw Error('未知变量 '+s);return vars.get(s)}
 if(!['MA','EMA','REF'].includes(s))throw Error('暂不支持函数 '+s)
 i++;let a=expr();take(',');let n=Number(t[i++]);if(!Number.isInteger(n)||n<1||n>1000)throw Error('周期须为 1–1000 的整数');take(')')
 if(s==='REF')return a.map((_,i)=>i<n?null:a[i-n])
 let j=a.findIndex(Number.isFinite);if(j<0)return a
 if(a.slice(j).includes(null))throw Error('均线输入存在断点')
 return a.slice(0,j).concat((s==='MA'?market.sma:market.ema)(a.slice(j),n))
 }
 function expr(p=1){
 let a=atom()
 while(true){
 let op=t[i],k=['*','/'].includes(op)?2:['+','-'].includes(op)?1:0
 if(k<p)return a
 i++;let b=expr(k+1)
 a=a.map((x,j)=>{let y=b[j];if(x==null||y==null)return null
 let v=op==='+'?x+y:op==='-'?x-y:op==='*'?x*y:x/y
 return Number.isFinite(v)?v:null})
 }
 }
 while(i<t.length){
 let name=t[i++];if(!/^[A-Z_\u4e00-\u9fff]/.test(name)||vars.has(name))throw Error('名称无效或重复 '+name)
 let show=t[i]!==':=';take(show?':':':=')
 let values=expr();if(i<t.length)take(';')
 vars.set(name,values);if(show)out.push({label:name,values})
 }
 if(!out.length||out.length>6)throw Error('请使用冒号输出 1–6 条曲线')
 return out
}

