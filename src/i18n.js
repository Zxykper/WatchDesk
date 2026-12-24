// Display-layer localization. Chinese stays the source language: strings such as 金叉 are also
// compared and stored by the app, so only what reaches the screen, a dialog or an export is translated.
;(function(){
const storageKey='watchdesk.lang'
const attributes=['title','placeholder','aria-label','aria-valuetext','aria-description','label','alt']
const skipped='script,style,textarea,pre,code,[translate="no"],[contenteditable]'
const han=/[\u3400-\u9fff]/
const wide=/[\u3400-\u9fff（）：，。、；！？「」]/
const marks={'（':' (','）':')','：':': ','，':', ','。':'. ','、':', ','；':'; ','！':'! ','？':'? ','「':'"','」':'"'}
const tidy=s=>s.replace(/\s+/g,' ').trim()

function amount(text){
 const m=text.match(/^([+\-−]?)([\d,]+(?:\.\d+)?)\s*(万亿|亿|万)\s*(元|股|手)?$/)
 if(!m)return null
 let value=Number(m[2].replaceAll(',',''))*{万亿:1e12,亿:1e8,万:1e4}[m[3]],unit=''
 for(const [size,mark] of [[1e12,'T'],[1e9,'B'],[1e6,'M'],[1e3,'K']])if(value>=size){value/=size;unit=mark;break}
 return m[1]+String(+value.toFixed(2))+unit+({元:' CNY',股:' sh',手:' lots'}[m[4]]||'')
}
function punctuation(text){
 return text.replace(/[（）：，。、；！？「」]/g,c=>marks[c]).replace(/ {2,}/g,' ').replace(/ ([),.;])/g,'$1').replace(/\( /g,'(').trim()
}

// {0} translates the inserted text as well. {0!} keeps it as is, for names entered by the user.
function translator(dictionary){
 const exact=new Map(),patterns=[],cache=new Map()
 const trimDots=s=>s.replace(/^[·\s]+|[·\s]+$/g,'')
 for(const [source,target] of Object.entries(dictionary)){
   const key=trimDots(source),value=trimDots(target)
   if(!/\{\d+\}/.test(key)){if(!exact.has(key))exact.set(key,value);continue}
   const runs=[]
   const body=key.split(/((?:\{\d+\})+)/).map((part,i)=>{
     if(i%2){runs.push(part.match(/\d+/g));return '(.*?)'}
     return part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
   }).join('')
   const literals=key.split(/(?:\{\d+\})+/)
   patterns.push({
     re:new RegExp('^'+body+'$'),runs,value,
     probe:literals.reduce((a,b)=>b.length>a.length?b:a,'').trim(),
     size:literals.join('').length,
     // A one or two character literal is weak evidence, so names must not match it by accident.
     weak:literals.join('').replace(/[^\u3400-\u9fff]/g,'').length<3
   })
 }
 patterns.sort((a,b)=>b.size-a.size)
 function fill(p,match,depth){
   const values=new Map()
   for(let i=0;i<p.runs.length;i++){
     const ids=p.runs[i],raw=match[i+1]
     // Short templates such as 模拟{0} stay within one part of a segmented text.
     if(p.weak&&/\s·\s/.test(raw))return null
     if(ids.length===1&&p.value.includes('{'+ids[0]+'!}')){
       // A leading separator means another sentence part, not a name.
       if(/^\s*·/.test(raw))return null
       values.set(ids[0],raw);continue
     }
     const text=convert(raw,depth+1)
     if(p.weak&&han.test(text))return null
     ids.forEach((id,n)=>values.set(id,n?'':text))
   }
   return p.value.replace(/\{(\d+)!?\}/g,(_,id)=>values.get(id)??'')
 }
 function split(text,separator,joiner,whole,depth){
   const parts=text.split(separator)
   if(parts.length<2)return null
   const out=parts.map(part=>convert(part,depth+1))
   if(whole?out.some(part=>han.test(part)):out.every((part,i)=>part===parts[i]))return null
   return out.join(joiner)
 }
 function resolve(text,depth){
   if(exact.has(text))return exact.get(text)
   const number=amount(text)
   if(number!==null)return number
   for(const p of patterns){
     if(!text.includes(p.probe))continue
     const match=text.match(p.re),out=match&&fill(p,match,depth)
     if(out!=null)return out
   }
   if(depth>7)return text
   // Combined screening conditions: （月线 … 且 周线 …） 或 （日线 …）
   if(/^（[^（）]*）$/.test(text))return '('+convert(text.slice(1,-1),depth+1)+')'
   const joined=split(text,/ 且 /,' and ',true,depth)??split(text,/ 或 /,' or ',true,depth)
   if(joined!=null)return joined
   return split(text,/\s*·\s*/,' · ',false,depth)??split(text,/\s+\/\s+/,' / ',false,depth)??
     split(text,/(?<=。)/,' ',true,depth)??split(text,/\s*[：:]\s*/,': ',true,depth)??split(text,/，/,', ',true,depth)??
     split(text,/、/,', ',false,depth)??split(text,/ /,' ',true,depth)??text
 }
 function convert(raw,depth=0){
   if(!wide.test(raw))return raw
   const [,lead,body,tail]=raw.match(/^([·\s]*)([\s\S]*?)([·\s]*)$/)
   const text=tidy(body)
   if(!text)return raw
   const out=resolve(text,depth)
   if(han.test(out)&&body.includes('\n'))return lead+body.split('\n').map(line=>convert(line,depth+1)).join('\n')+tail
   if(out===text&&han.test(text))return raw
   return lead+(han.test(out)?out:punctuation(out))+tail
 }
 return raw=>{
   if(typeof raw!=='string'||!wide.test(raw))return raw
   // The data source shares its name with a listed stock (300059.SZ), which keeps its Chinese name.
   if(raw.trim()==='东方财富'||raw.includes('300059'))return raw
   let out=cache.get(raw)
   if(out===undefined){
     if(cache.size>5000)cache.clear()
     cache.set(raw,out=convert(raw))
   }
   return out
 }
}

if(typeof document==='undefined'){module.exports={translator,amount};return}

let lang='zh'
try{if(window.localStorage.getItem(storageKey)==='en')lang='en'}catch{}
const english=lang==='en'
let t=text=>text
const texts=new WeakMap(),attrs=new WeakMap()

function translateText(node){
 const text=node.data,seen=texts.get(node)
 if(seen?.out===text||!wide.test(text)||node.parentElement?.closest(skipped))return
 const parent=node.parentElement
 // Without a value attribute, the text of an option is also its value.
 if(parent?.tagName==='OPTION'&&!parent.hasAttribute('value'))parent.setAttribute('value',parent.value)
 const out=t(text)
 texts.set(node,{source:text,out})
 if(out!==text)node.data=out
}
function translateAttribute(el,name){
 const text=el.getAttribute(name)
 if(!text||!wide.test(text)||el.closest('[translate="no"]'))return
 let seen=attrs.get(el)
 if(seen?.[name]?.out===text)return
 if(!seen)attrs.set(el,seen={})
 const out=t(text)
 seen[name]={source:text,out}
 if(out!==text)el.setAttribute(name,out)
}
function translateTree(root){
 if(root.nodeType===3)return translateText(root)
 if(root.nodeType!==1&&root.nodeType!==9)return
 const doc=root.ownerDocument||root,walker=doc.createTreeWalker(root,5)
 for(let node=root;node;node=walker.nextNode()){
   if(node.nodeType===3)translateText(node)
   else if(node.nodeType===1)for(const name of attributes)if(node.hasAttribute(name))translateAttribute(node,name)
 }
}
function observe(win){
 if(!english)return
 const root=win.document
 root.documentElement.lang='en'
 for(const name of ['alert','confirm','prompt']){
   const native=win[name].bind(win)
   win[name]=(message,...rest)=>native(t(message),...rest)
 }
 translateTree(root)
 new win.MutationObserver(records=>{
   for(const r of records){
     if(r.type==='characterData')translateText(r.target)
     else if(r.type==='attributes')translateAttribute(r.target,r.attributeName)
     else for(const node of r.addedNodes)translateTree(node)
   }
 }).observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes})
}

window.i18n={
 lang,locale:english?'en-US':'zh-CN',
 t:text=>t(text),
 lines:text=>text.split('\n').map(line=>t(line)).join('\n'),
 observe,
 // The original Chinese text of an element, for code that reads labels back.
 source(el){
   const walker=document.createTreeWalker(el,4)
   let out=''
   while(walker.nextNode()){
     const node=walker.currentNode,seen=texts.get(node)
     out+=seen?.out===node.data?seen.source:node.data
   }
   return out
 },
 start(dictionary){t=translator(dictionary);observe(window)},
 // Marks an element that shows text written by the user, such as a group name or a note.
 own(el){el.setAttribute('translate','no');return el},
 set(next){
   try{window.localStorage.setItem(storageKey,next==='en'?'en':'zh')}catch{return false}
   window.chrome?.webview?.postMessage('watchdesk-lang:'+(next==='en'?'en':'zh'))
   location.reload()
   return true
 }
}
// The dictionary is only fetched for English. A parser-inserted script keeps the later modules in order.
if(english)document.write('<script src="i18n-en.js"><\/script>')
})()
