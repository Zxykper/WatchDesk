// TongdaXin selection plans contain references, not executable source.
;(()=>{
function parsePlan(filename,bytes){
 const kind=filename.split('.').at(-1).toLowerCase()
 const fail=()=>{throw Error('文件损坏或版本不支持')}
 if(!['cos','czs'].includes(kind)||bytes.length<8||bytes.length>65536)fail()
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const u=i=>v.getUint32(i,true)
 const decoder=new TextDecoder('gb18030',{fatal:true})
 function text(data){
   const str=decoder.decode(data).trim()
   if(!str||/[\x00-\x1f\x7f]/.test(str))fail()
   return str
 }
 const parts=[]
 if(kind==='cos'){
   const n=u(4)
   if(u(0)!==512||!n||n>32||bytes.length!==8+86*n)fail()
   for(let p=8;p<bytes.length;p+=86){
     const field=bytes.subarray(p,p+82),end=field.indexOf(0)
     if(end<1||field.subarray(end).some(Boolean)||u(p+82)!==4)fail()
     const name=text(field.subarray(0,end))
     parts.push({name,raw:name,args:[]})
   }
 }else{
   const n=u(0)
   if(!n||n>32)fail()
   let p=4
   for(let j=0;j<n;j++){
     if(p+27>=bytes.length||u(p)!==1||u(p+8)!==0x1ffff||u(p+12)||u(p+16)||v.getUint16(p+20,true)||u(p+22)!==0xffffffff)fail()
     const id=u(p+4),end=p+27+bytes[p+26]
     if(end>=bytes.length)fail()
     const raw=text(bytes.subarray(p+27,end))
     const match=raw.match(/^(?:\d{2}-\d{2}-\d{2}\s+)?(.+?)\s*\(([^()]*)\)$/)
     if(!match)fail()
     const args=match[2].trim()?match[2].split(/[,，]/).map(x=>x.trim()):[]
     if(args.some(x=>!/^[-+]?\d+(?:\.\d+)?$/.test(x)))fail()
     parts.push({id,raw,name:match[1].trim(),args})
     p=end
   }
   if(p!==bytes.length-1||bytes[p])fail()
 }
 return {filename,parts,join:'AND'}
}
function suggestion(part){
 const [n,m]=part.args.map(Number)
 const valid=x=>Number.isInteger(x)&&x>=1&&x<=10000
 if(part.name==='DTPL1'&&part.args.length===2&&valid(n)&&valid(m)&&n<m)
   return 'CROSS(MA(C,'+n+'),MA(C,'+m+'))'
 const match=part.name.match(/^C12([89])(?:\s+\d+)?$/)
 if(match&&valid(n)&&part.args.length===1){
   const field=match[1]==='8'?'C':'H'
   return 'COUNT('+field+'>=REF(C,1)*1.099,'+n+')>0'
 }
 return ''
}
function combine(plan,bars,condition){
 const arrays=plan.parts.map(p=>{
   if(!p.source?.trim())throw Error('请先补全条件 '+p.name)
   return condition(p.source,bars)
 })
 const all=plan.join==='AND'
 return bars.map((_,i)=>{
   const values=arrays.map(a=>a[i])
   if(values.some(x=>Number.isFinite(x)&&Boolean(x)!==all))return Number(!all)
   return values.every(Number.isFinite)?Number(all):null
 })
}
if(typeof module!=='undefined'){module.exports={parsePlan,suggestion,combine};return}
globalThis.selectionPlans={parsePlan,suggestion,combine}
})()
