// Lists the Chinese string literals of a script with their line numbers.
// Comments and regular expressions are skipped. Template literals are split at their insertions.
const han=/[\u3400-\u9fff]/
function literals(code){
 const out=[];let i=0,line=1,last=''
 const read=q=>{ // returns pieces of the literal
  let s='',start=line;i++
  while(i<code.length&&code[i]!==q){
   if(code[i]==='\\'){const c=code[i+1];s+=c==='n'?'\n':c==='u'?String.fromCharCode(parseInt(code.substr(i+2,4),16)):c;i+=c==='u'?6:2;continue}
   if(q==='`'&&code[i]==='$'&&code[i+1]==='{'){out.push([s,start]);s='';i+=2;walk('}');i++;continue}
   if(code[i]==='\n')line++
   s+=code[i++]
  }
  i++;out.push([s,start])
 }
 const walk=end=>{let depth=0
  while(i<code.length){const c=code[i]
   if(c==='\n'){line++;i++;continue}
   if(/\s/.test(c)){i++;continue}
   if(c==='/'&&code[i+1]==='/'){while(i<code.length&&code[i]!=='\n')i++;continue}
   if(c==='/'&&code[i+1]==='*'){const e=code.indexOf('*/',i+2);line+=code.slice(i,e).split('\n').length-1;i=e+2;continue}
   if(c==='"'||c==="'"||c==='`'){read(c);last='x';continue}
   if(c==='/'&&(!last||/[(,=:[!&|?{};+\-*%~^<>\n]/.test(last)||/(return|typeof|case)$/.test(code.slice(Math.max(0,i-12),i).trimEnd()))){
    i++;let cls=false;while(code[i]!=='/'||cls){if(code[i]==='\\')i++;else if(code[i]==='[')cls=true;else if(code[i]===']')cls=false;i++}
    i++;last='x';continue}
   if(end&&c==='{')depth++
   if(end&&c==='}'){if(!depth)return;depth--}
   last=c;i++}}
 walk('');return out.filter(([s])=>han.test(s))
}
module.exports=literals
