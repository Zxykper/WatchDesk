const $=s=>document.querySelector(s),cv=$('canvas'),ctx=cv.getContext('2d')
let up='#36cfb3',down='#fa7185',colors=['#f5bc60','#85aaff','#c59aff','#f19cce']
const paneKeys=['main','sub','sub2','sub3']
let replay=null
const themeDefaults=globalThis.chinaMarket?{theme:'night',up:'#fa7185',down:'#36cfb3'}:{theme:'night',up:'#36cfb3',down:'#fa7185'}
let themeName='night'
function priceInk(color){
 const [r,g,b]=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
 return .2126*r+.7152*g+.0722*b>.2?'#081320':'#ffffff'
}
function themeColor(color){
 if(themeName==='carbon')return ({'#202c3e':'#26272c','#39475c':'#36383e','#334054':'#32343a','#899bb3':'#a7adb9'})[color]||color
 if(themeName!=='light')return color
 if(color==='#202c3e')return '#e4e9f0'
 if(color==='#39475c')return '#bfc9d6'
 if(color==='#334054')return '#c4cfdd'
 if(color==='#455268')return '#9aaabc'
 if(color==='#899bb3'||color==='#91a1b7')return '#546980'
 return color
}
function contrast(color){return previewInk(color,themeName)}
function previewInk(color,theme){
 if(theme!=='light'||!/^#[0-9a-f]{6}$/i.test(color))return color
 const rgb=color.slice(1).match(/../g).map(s=>parseInt(s,16))
 const factor=Math.min(1,92/Math.max(1,rgb[0]*.3+rgb[1]*.6+rgb[2]*.1))
 return '#'+rgb.map(v=>Math.round(v*factor).toString(16).padStart(2,'0')).join('')
}
const appearanceEngine=globalThis.deskAppearance
let appearancePref
function appearanceSnapshot(){
 return {...appearancePref,theme:themeName,up,down}
}
function setAppearance(pref={}){
 const options=appearanceEngine?.normalize(pref)||{mode:'dark',darkTheme:'night'}
 const theme=appearanceEngine?.current(options)||pref.theme||'night'
 const prior=themeName
 themeName=theme
 up=/^#[a-f0-9]{6}$/i.test(pref.up)?pref.up:themeDefaults.up
 down=/^#[a-f0-9]{6}$/i.test(pref.down)?pref.down:themeDefaults.down
 const changed=appearancePref&&prior!==themeName
 appearancePref=options
 if(document.body?.dataset){
   if(changed)document.body.classList.add('themeSwitching')
   document.body.dataset.theme=themeName
   appearanceEngine?.shell(themeName)
   if(changed){
     void document.body.offsetHeight
     requestAnimationFrame(()=>document.body.classList.remove('themeSwitching'))
   }
 }
 appearanceEngine?.watch(options,autoAppearance)
}
function autoAppearance(theme){
 if(theme===themeName)appearanceEngine.watch(appearancePref,autoAppearance)
 else{
   setAppearance(appearanceSnapshot())
   repaintAppearance()
 }
 if($('#appearance').open)previewAppearance()
}
function repaintAppearance(){
 chartLayer=null
 globalThis.deskWidgets?.renderMiniK?.()
 globalThis.paperDesk?.refreshAppearance?.()
 if(appearanceEngine)window.dispatchEvent(new Event('wd-theme'))
 draw()
}
function saveAppearance(pref){
 setAppearance(pref)
 try{appearanceEngine?.saveTheme(pref);localStorage.setItem('wd7.appearance',JSON.stringify(appearanceSnapshot()))}catch{}
 repaintAppearance()
}
setAppearance(appearanceEngine?.saved||{})
if(appearanceEngine)window.addEventListener('storage',event=>{
 if(event.key===appearanceEngine.themeKey){
   setAppearance(appearanceEngine.shared(appearanceSnapshot()))
   repaintAppearance()
   return
 }
 if(event.key!==appearanceEngine.key)return
 let pref
 try{pref=JSON.parse(event.newValue)}catch{return}
 if(pref&&!appearanceEngine.valid(pref))return
 setAppearance(appearanceEngine.shared(pref)||{})
 repaintAppearance()
})
const themeLabels={night:'深海蓝',carbon:'石墨黑',light:'浅色'}
function appearanceDraft(){
 return {mode:$('#appearanceMode').value,darkTheme:$('#theme').value,lightAt:$('#lightAt').value,darkAt:$('#darkAt').value,up:$('#rise').value,down:$('#fall').value}
}
function previewAppearance(showDark=false){
 const draft=appearanceDraft(),timed=draft.mode==='schedule'
 $('#themeTimes').hidden=!timed
 $('#nightPalette').hidden=draft.mode==='light'
 const invalid=timed&&(!draft.lightAt||!draft.darkAt||draft.lightAt===draft.darkAt)
 $('#applyTheme').disabled=invalid
 $('#themeError').hidden=!invalid
 $('#themeError').textContent=invalid?'请设置两个不同的切换时间':''
 const theme=showDark?draft.darkTheme:appearanceEngine.current(draft),rise=previewInk($('#rise').value,theme),fall=previewInk($('#fall').value,theme)
 const canvas=$('#themePreview'),g=canvas.getContext('2d')
 g.setTransform(2,0,0,2,0,0)
 g.fillStyle={night:'#0c111b',carbon:'#0e0e10',light:'#fff'}[theme]
 g.fillRect(0,0,400,166)
 g.fillStyle={night:'#202c3e',carbon:'#26272c',light:'#e4e9f0'}[theme]
 for(let y=30;y<=120;y+=30)g.fillRect(0,y,400,1)
 for(let x=40;x<400;x+=80)g.fillRect(x,30,1,136)
 g.font='13px "Microsoft YaHei",sans-serif'
 g.fillStyle=theme==='light'?'#435166':'#bdcadd'
 g.fillText(i18n.t('效果预览 · '+themeLabels[theme]),12,20)
 g.fillStyle=rise;g.fillText(i18n.t('↑ 上涨'),274,20)
 g.fillStyle=fall;g.fillText(i18n.t('↓ 下跌'),339,20)
 const close=[99,86,78,88,94,81,72,66,73,85,78,69,52,46,58,68,64,54,60,49,39,51,62,56,44]
 g.beginPath()
 close.forEach((y,i)=>{
   const x=20+i*15,o=close[i-1]??107
   g.fillStyle=y<o?rise:fall
   const wick=3+i*7%6
   g.fillRect(x,Math.min(o,y)-wick,1,Math.abs(o-y)+2*wick)
   g.fillRect(x-4,Math.min(o,y),9,Math.abs(o-y))
   const volume=6+Math.abs(o-y)+i*13%14
   g.globalAlpha=.72;g.fillRect(x-4,157-volume,9,volume);g.globalAlpha=1
   if(i>=4)g.lineTo(x,close.slice(i-4,i+1).reduce((s,v)=>s+v,0)/5)
 })
 g.strokeStyle=previewInk(colors[0],theme);g.lineWidth=1.5;g.stroke()
 canvas.setAttribute('aria-label',i18n.t(themeLabels[theme]+'主题示例，上涨 '+rise+'，下跌 '+fall))
}
for(const id of ['appearanceMode','theme','lightAt','darkAt','rise','fall'])$('#'+id).oninput=()=>previewAppearance(id==='theme')
function fillAppearance(v){
 const pref=appearanceEngine.normalize(v)
 $('#appearanceMode').value=pref.mode
 $('#theme').value=pref.darkTheme
 $('#lightAt').value=pref.lightAt
 $('#darkAt').value=pref.darkAt
 $('#rise').value=v.up;$('#fall').value=v.down;previewAppearance()
}
$('#appearanceBtn').onclick=()=>{fillAppearance(appearanceSnapshot());$('#appearance').showModal()}
$('#reverseColors').onclick=()=>{const a=$('#rise').value;$('#rise').value=$('#fall').value;$('#fall').value=a;previewAppearance()}
$('#resetTheme').onclick=()=>fillAppearance({...themeDefaults,mode:'system'})
$('#cancelTheme').onclick=()=>$('#appearance').close()
$('#applyTheme').onclick=()=>{
 const draft=appearanceDraft()
 if(appearanceEngine&&draft.mode==='schedule'&&(!draft.lightAt||!draft.darkAt||draft.lightAt===draft.darkAt)){previewAppearance();return}
 $('#appearance').close()
 saveAppearance(draft)
}


const defs=[
 ['MA',20,true,a=>[market.sma(a.close,a.n)]],
 ['EMA',50,true,a=>[market.ema(a.close,a.n)]],
 ['BOLL',20,false,a=>market.bands(a.close,a.n)],
 ['RSI',14,true,a=>[market.rsi(a.close,a.n)]]
]
const studyWidths=[1.5,1.5,1.5,1.5]
try{
 const saved=JSON.parse(localStorage.getItem('wd6.studies'))
 colors.forEach((_,i)=>{
   if(/^#[0-9a-f]{6}$/i.test(saved?.[i]?.color))colors[i]=saved[i].color
   if([1,1.5,2,3,4].includes(saved?.[i]?.width))studyWidths[i]=saved[i].width
 })
}catch{}
function studyOptions(){
 $('#options').innerHTML=defs.map(([name,n,on],i)=>
  '<div class="study"><label><input type="checkbox" '+(on?'checked':'')+'>'+name+'</label>'+
  '<input type="number" aria-label="'+name+' 周期" required min="2" max="250" value="'+n+'">'+
  '<input type="color" aria-label="'+name+' 颜色" title="线条颜色" value="'+colors[i]+'">'+
  '<select aria-label="'+name+' 线宽">'+[1,1.5,2,3,4].map(w=>'<option value="'+w+'" '+(studyWidths[i]===w?'selected':'')+'>'+w+' px</option>').join('')+'</select></div>').join('')
 $('dialog').showModal()
}
function applyStudies(e){
 e.preventDefault()
 document.querySelectorAll('#options .study').forEach((el,i)=>{
   defs[i][2]=el.querySelector('input[type=checkbox]').checked
   defs[i][1]=Number(el.querySelector('input[type=number]').value)
   colors[i]=el.querySelector('input[type=color]').value
   studyWidths[i]=Number(el.querySelector('select').value)
 })
 try{localStorage.setItem('wd6.studies',JSON.stringify(colors.map((color,i)=>({color,width:studyWidths[i]}))))}catch{}
 if(defs[3][2])globalThis.dashboard?.reopen('rsi')
 $('dialog').close();refresh()
}

const demoStock={name:'DEMO',data:market.demo(41,60)}
const stocks=typeof location!=='undefined'&&location.protocol.startsWith('http')?[]:[demoStock]
const examples={
  cross:['main',`快线:MA(C,5),COLORYELLOW,LINETHICK2;
慢线:MA(C,20),COLORCYAN;
DRAWTEXT(CROSS(快线,慢线),L*0.98,'金叉'),COLORGREEN;
DRAWTEXT(CROSS(慢线,快线),H*1.02,'死叉'),COLORRED;`],
  macd:['sub',`DIF:EMA(C,12)-EMA(C,26),COLORYELLOW;
DEA:EMA(DIF,9),COLORCYAN;
MACD:2*(DIF-DEA),COLORSTICK;`],
  weeklyTrend:['sub',`{回踩 60 周线＋月趋势 · 日线选股，至少 60 周历史}
周MA60:="MA.MA60#WEEK";
XX:=L-0.09<周MA60 AND C>周MA60 AND REF(C,1)>周MA60;
TT:=BARSLAST(XX>0);
月DIF:="MACD.DIF#MONTH";
月DEA:="MACD.DEA#MONTH";
月MACD:="MACD.MACD#MONTH";
RTY:=BARSLAST(MONTH<>REF(MONTH,1))+1;
月趋势:=COUNT(月MACD>REF(月MACD,1) AND 月DIF>月DEA,RTY);
选股:TT>=1 AND TT<=7 AND 月趋势;`],
  kdj:['sub',`低值:=LLV(L,9);
区间:=HHV(H,9)-低值;
RSV:=IF(区间=0,50,(C-低值)/区间*100);
K:SMA(RSV,3,1),COLORYELLOW;
D:SMA(K,3,1),COLORCYAN;
J:3*K-2*D,COLORMAGENTA;`]
}
// The original main slot stays addressable by the editor and older templates.
function validLayers(f){
 const valid=x=>x&&typeof x.name==='string'&&x.name.length<=30&&
   (!x.color||/^#[0-9a-f]{6}$/i.test(x.color))&&Number.isInteger(x.opacity)&&x.opacity>=10&&x.opacity<=100
 return (!f.primary||valid(f.primary))&&(!f.layers||Array.isArray(f.layers)&&f.layers.length<=8&&
   f.layers.every(x=>valid(x)&&typeof x.code==='string'&&x.code.length<=12000))
}
function mainLayers(f){
 const list=(f.layers||[]).map((item,index)=>({...item,index}))
 if(f.main)list.unshift({name:'主图公式',opacity:100,...f.primary,index:-1,code:f.main})
 return list
}
function writeLayers(f){
 if(!validLayers(f))throw Error('请检查名称、颜色、不透明度和公式数量（最多 8 个叠加层）')
 localStorage.setItem('watchdesk.formulas.v3',JSON.stringify(f))
 const changed=formulas.main!==f.main
 formulas=f
 if(changed&&$('#editor').open){
   delete drafts.main
   if(editing==='main')showPane('main')
 }
 refresh()
}
function updateLayer(index,item){
 const f=structuredClone(formulas)
 if(index===-1){
   const pending=editing==='main'?draft.value:drafts.main
   if($('#editor').open&&pending!=null&&pending!==formulas.main&&(item?.code||'')!==formulas.main&&!confirm('将替换编辑器中尚未应用的主图草稿，继续吗？'))throw Error('已保留编辑器草稿')
   f.main=item?.code||''
   if(item){const {code,...settings}=item;f.primary=settings}
   else delete f.primary
 }else{
   f.layers??=[]
   if(item)f.layers[index]=item
   else f.layers.splice(index,1)
 }
 writeLayers(f)
}
function showLayers(){
 const panel=$('#layers'),list=$('#layerList')
 list.replaceChildren()
 const items=mainLayers(formulas)
 if(!items.length)list.textContent='尚未加载主图公式。可直接新增，也可以在公式编辑器导入后叠加。'
 for(const item of items){
   const row=document.createElement('div'),name=document.createElement('strong')
   name.textContent=item.name
   name.title=item.code
   name.style.color=item.color?contrast(item.color):''
   row.append(name)
   const hint=document.createElement('small')
   hint.textContent=(item.index<0?'主图':'叠加')+' · '+item.opacity+'%'
   row.append(hint)
   function button(text,run){
     const b=document.createElement('button')
     b.textContent=text
     b.onclick=()=>{try{run()}catch(e){$('#layerStatus').textContent=e.message}}
     row.append(b)
   }
   const {index,...settings}=item
   button(item.hidden?'显示':'隐藏',()=>{updateLayer(index,{...settings,hidden:!item.hidden});showLayers()})
   button('编辑',()=>editLayer(index,settings))
   button('删除',()=>{if(confirm('删除「'+item.name+'」？')){updateLayer(index,null);showLayers()}})
   list.append(row)
 }
 $('#layerAdd').disabled=(formulas.layers?.length||0)>=8
 $('#layerStatus').textContent=items.filter(x=>!x.hidden).length+' 个可见 · 另可叠加 '+(8-(formulas.layers?.length||0))+' 个'
 if(!panel.open)panel.showModal()
}
function editLayer(index,item={},fromEditor=false){
 const d=$('#layerEdit'),error=$('#layerError')
 error.textContent=''
 $('#layerName').value=item.name||'叠加公式 '+(index+1)
 $('#layerCode').value=item.code||''
 if(item.code)try{const report={};tdx(item.code,rows,report);error.textContent=report.warnings.join(' · ')}catch(e){error.textContent=e.message}
 $('#layerColor').value=item.color||'#ffda55'
 $('#layerTint').checked=!!item.color
 $('#layerOpacity').value=item.opacity||100
 $('#layerColor').oninput=()=>$('#layerTint').checked=true
 $('#layerSave').onclick=()=>{
   try{
     const name=$('#layerName').value.trim(),code=$('#layerCode').value.trim()
     if(!name||mainLayers(formulas).some(x=>x.index!==index&&x.name===name))throw Error('请填写不重复的名称')
     const report={}
     tdx(code,rows,report)
     updateLayer(index,{name,code,opacity:Number($('#layerOpacity').value),hidden:!!item.hidden,color:$('#layerTint').checked?$('#layerColor').value:''})
     d.close()
     if(fromEditor)$('#editor').close()
     showLayers()
     if(report.warnings.length)$('#layerStatus').textContent=report.warnings.join(' · ')
   }catch(e){error.textContent=e.message}
 }
 d.showModal()
}
$('#manageLayers').onclick=showLayers
$('#layerAdd').onclick=()=>editLayer(formulas.layers?.length||0)
$('#layerCancel').onclick=()=>$('#layerEdit').close()
$('#layerClose').onclick=()=>$('#layers').close()
$('#layerTemplates').onclick=()=>{
 if($('#editor').open&&draft.value!==(formulas[editing]||'')&&!confirm('进入指标组合会关闭编辑器，放弃未应用的草稿？'))return
 $('#layers').close();$('#editor').close();$('#quickCombos').click()
}
$('#layerAppend').onclick=()=>editLayer(formulas.layers?.length||0,{code:draft.value,name:entryName.value.trim().slice(0,30)},true)
let formulas={main:'',sub:'',sub2:'',sub3:''}
try{
 let saved=JSON.parse(localStorage.getItem('watchdesk.formulas.v3'))
 if(globalThis.cryptoMarket&&!saved){
   const legacy=JSON.parse(window.localStorage.getItem('watchdesk.crypto.v1'))?.[spotVenue]
   if(typeof legacy?.formula==='string'&&legacy.formula.length<=4000){
     saved={[legacy.pane==='sub'?'sub':'main']:legacy.formula}
     localStorage.setItem('watchdesk.formulas.v3',JSON.stringify(saved))
   }
 }
 if(saved&&validLayers(saved)){formulas.layers=saved.layers||[];formulas.primary=saved.primary}
 for(const k of paneKeys)if(typeof saved?.[k]==='string')formulas[k]=saved[k]
}catch{}
const paneName=k=>k==='main'?'主图':'副图 '+paneKeys.indexOf(k)
const panelColors=['#5ce1ef','#ff89b0','#bdd779','#e99b68','#ac93fc','#fff']
const activePane=()=>paneKeys.includes($('#pane').value)?$('#pane').value:'main'
// A zero-based histogram and its annotations must share a non-price scale.
function paneDrawings(output,bars=rows){return tdx.paneDrawings(output,bars)}
function needsVolumePane(output){
 return output.length>0&&paneDrawings(output)===output
}
function openStudySlot(){
 const free=paneKeys.slice(1).filter(k=>!formulas[k]&&!lines.some(l=>l.panel===k))
 return free.find(k=>!globalThis.dashboard?.paneUnavailable?.(k))||free[0]
}
function saveFormula(source){
 if(source)globalThis.dashboard?.reopen(activePane())
 if(activePane()==='main'&&formulas.primary){
   if(source)formulas.primary.hidden=false
   else delete formulas.primary
 }
 formulas[activePane()]=source
 let failed=false
 try{localStorage.setItem('watchdesk.formulas.v3',JSON.stringify(formulas))}catch{failed=true}
 $('#editor').close()
 refresh()
 if(failed)$('#formulaStatus').textContent='浏览器无法保存，本次更改仅在此页生效'
}
const formulaNotices=[]
function recalculate(){
 formulaNotices.length=0
 const hub=globalThis.indicatorHub
 const warnings=[],studyCache=hub?.beginPass?.(rows,mode)??new Map()
 const close=studyCache.columns?.C??rows.map(r=>r.c)
 lines=defs.flatMap(([name,n,on,calc],i)=>{
   if(!on)return []
   // The basic Bollinger study uses its own variance convention.
   const outputs=hub?.calculated&&name!=='BOLL'
     ?hub.calculated(name,[n],rows,mode,studyCache).map(l=>l.values)
     :calc({close,n,rows})
   return outputs.map((values,j)=>({values,label:name+n+(['','↑','↓'][j]||''),sub:name==='RSI',color:colors[i],thickness:studyWidths[i]}))
 })
 if(globalThis.indicatorHub?.series)lines.push(...indicatorHub.series(rows,mode,studyCache))
 const overlays=mainLayers(formulas)
 const studies=overlays.map(item=>({...item,pane:'main'}))
 for(const pane of paneKeys.slice(1))if(formulas[pane])studies.push({pane,name:paneName(pane),code:formulas[pane]})
 for(const {pane,name,code,hidden,index,color,opacity} of studies){
   if(hidden)continue
   try{
     const base=rows
     if(mode==='D'&&typeof prepareReferences==='function'){
       prepareReferences(stock,base,code)?.then(()=>{if(base===rows){recalculate();draw()}}).catch(()=>{})
     }
     const cacheKey='tdx:'+(code.includes('"')?libraryRevision+':':'')+code
     // Index, financial and turnover inputs can arrive after the OHLCV snapshot.
     const external=/"|INDEX[COHLVA]|BETA|STKNAME|SETCODE|\bCODE\b|GPJYVALUE|FROMOPEN|DYNAINFO|NAMELIKE|NAMEINCLUDE|CODELIKE|DARKFLOW|LIGHTFLOW|WD_\w+NET|FINANCE|HYBLOCK|INBLOCK|BLOCKSETNUM|HORCALC|INSUM|INSORT|CAPITAL|AMO|\bTURN|WINNER|COST/i.test(code)
     let compiled=studyCache.get(cacheKey)??(studyCache.unchanged&&!external?studyCache.previous?.get(cacheKey):null)
     if(!compiled){
       const report={}
       compiled={output:tdx(code,rows,report),report}
     }
     studyCache.set(cacheKey,compiled)
     const {output,report}=compiled
     if(report.warnings?.length)formulaNotices.push({name,pane,notes:report.warnings})
     if(output.every(item=>item.kind!=='signal'&&item.kind!=='stick'&&!item.values.some(Number.isFinite)))
       warnings.push(name+'暂时没有有效值，请检查周期')
     const separate=new Set(pane==='main'?paneDrawings(output):[])
     const target=separate.size?openStudySlot():pane
     if(!target)warnings.push(name+' 需要独立副图，请腾出一个副图')
     output.forEach((item,i)=>{
       if(!target&&separate.has(item))return
       lines.push({...item,custom:true,panel:separate.has(item)?target:pane,color:color||item.color||panelColors[i%6],
       layer:index>=0?name:undefined,opacity:(opacity??100)/100})
     })
   }catch(e){warnings.push(name+' · '+e.message)}
 }
 // A saved overlay may contain both price drawings and zero-centred MACD outputs.
 const groups=new Map()
 for(const line of lines){
   if(line.panel!=='main'||!['line','hist'].includes(line.kind)||!/^(DIF{1,2}|DEA|MACD)(?:\(.*\))?$/i.test(line.label))continue
   const key=line.hub?'hub':line.layer==null?'primary':'layer:'+line.layer
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(line)
 }
 const oscillator=[...groups.values()].flatMap(group=>group.some(l=>/^MACD\b/i.test(l.label))&&group.some(l=>/^DIF/i.test(l.label))&&group.some(l=>/^DEA/i.test(l.label))?group:[])
 if(oscillator.length){
   const slot=openStudySlot()
   if(slot)for(const l of oscillator)l.panel=slot
   else{
     lines=lines.filter(l=>!oscillator.includes(l))
     warnings.push('MACD 已暂停显示，请腾出一个副图，避免压缩主图价格轴')
   }
 }
 $('#manageLayers').textContent='叠加管理'+(overlays.length?' '+overlays.filter(x=>!x.hidden).length:'')
 if(globalThis.signals?.active()){
   lines=lines.filter(l=>!crossLabel(l))
   try{lines.push(...signals.markers(signals.snapshot(),rows,mode,studyCache))}
   catch(err){warnings.push('信号 · '+err.message)}
 }
 indexLegendLines(lines)
 $('#formulaStatus').textContent=warnings.join(' / ')
 $('#formula').classList.toggle('on',!!overlays.length||paneKeys.some(k=>!!formulas[k]))
 globalThis.dashboard?.events()
}
const markKey='watchdesk.crossStyle.v1'
const markOptions={
 金叉:['▲','↑','●','◆','★','金叉',''],
 死叉:['▼','↓','●','◆','★','死叉','']
}
const markNames=['三角','箭头','圆点','菱形','星形','文字','隐藏']
const defaultMarks={金叉:'▲',死叉:'▼',iconPixels:15}
let marks={...defaultMarks},pendingMarks
try{
 const saved=JSON.parse(localStorage.getItem(markKey))
 if([15,19,23,28].includes(saved?.iconPixels))marks.iconPixels=saved.iconPixels
 if(saved?.styles&&typeof saved.styles==='object')marks.styles=saved.styles
 for(const key of Object.keys(markOptions)){
   if(markOptions[key].includes(saved?.[key]))marks[key]=saved[key]
 }
}catch{}
function crossLabel(l){
 return l.direction||(l.kind==='signal'&&Object.hasOwn(markOptions,l.text)?l.text:null)
}
const oldLookKey=l=>JSON.stringify([l.layer||l.source||'',l.text])
const lookKey=l=>l.trigger?JSON.stringify([l.layer||l.source||'',l.text,l.trigger]):oldLookKey(l)
function savedLook(l,styles){return styles?.[lookKey(l)]??styles?.[oldLookKey(l)]}
const shapes=['▲','▼','↑','↓','●','◆','★','⚑','⚡','✚','◎','■']
function signalLook(l){
 const key=crossLabel(l),style=savedLook(l,marks.styles)
 const base=key&&marks[key]!==key?marks[key]:l.text
 const text=style?.text??base
 const icon=shapes.includes(text)||(l.trigger&&text===l.text)
 return {text,color:style?.color||l.color,size:style?.size||(icon?marks.iconPixels:undefined)}
}
function renderLooks(){
 const box=$('#signalLooks')
 box.replaceChildren()
 const unique=new Map(lines.filter(l=>l.kind==='signal').map(l=>[lookKey(l),l]))
 if(!unique.size)box.textContent='当前图表没有文字信号，可先应用公式或启用信号设置。'
 for(const [id,l] of unique){
   const saved=savedLook(l,pendingMarks.styles)
   const row=document.createElement('div'),name=document.createElement('b'),shape=document.createElement('select')
   name.textContent=[l.layer||l.source,l.text].filter(Boolean).join(' · ')
   shape.add(new Option('跟随默认','auto'))
   for(const s of shapes)shape.add(new Option(s,s))
   shape.add(new Option('自定义文字','label'))
   shape.add(new Option('隐藏',''))
   const label=document.createElement('input'),color=document.createElement('input'),size=document.createElement('select')
   label.maxLength=10
   label.value=saved?.text||l.text
   color.type='color'
   color.value=saved?.color||(/^#[0-9a-f]{6}$/i.test(l.color)?l.color:'#ffc55c')
   size.add(new Option('跟随默认',''))
   for(const n of [11,13,15,18,19,22,23,26,28,32])size.add(new Option(n+' px',n))
   size.value=saved?.size||''
   shape.value=saved?.text==null?'auto':saved.text===''||shapes.includes(saved.text)?saved.text:'label'
   label.hidden=shape.value!=='label'
   const reset=document.createElement('button')
   reset.textContent='重置'
   reset.onclick=()=>{pendingMarks.styles[id]={};renderLooks();box.dispatchEvent(new Event('input',{bubbles:true}))}
   for(const [control,title] of [[shape,'符号'],[label,'文字'],[color,'颜色'],[size,'字号']]){
     control.setAttribute('aria-label',name.textContent+title)
     control.oninput=()=>{
       label.hidden=shape.value!=='label'
       const style=pendingMarks.styles[id]??={...saved}
       style.text=shape.value==='auto'?undefined:shape.value==='label'?label.value.trim()||l.text:shape.value
       if(control===color)style.color=color.value
       style.size=Number(size.value)||undefined
     }
   }
   const sizeLabel=document.createElement('label')
   sizeLabel.className='lookSize'
   sizeLabel.append('大小',size)
   function previewOne(){
     const symbol=shape.value==='auto'?(pendingMarks[crossLabel(l)]??l.text):shape.value==='label'?label.value:shape.value
     name.textContent=[l.layer||l.source,symbol!==l.text?l.text:null,symbol||'已隐藏'].filter(Boolean).join(' · ')
     name.style.color=contrast(color.value)
     name.style.fontSize=(Number(size.value)||(shapes.includes(symbol)||l.icon?pendingMarks.iconPixels:13))+'px'
   }
   row.addEventListener('input',previewOne)
   row.updatePreview=previewOne
   previewOne()
   row.append(name,shape,label,color,sizeLabel,reset)
   if(l.trigger){
     const caption=document.createElement('input')
     caption.className='signalCaption'
     caption.placeholder=l.meaning
     caption.value=saved?.caption||''
     caption.maxLength=40
     caption.title=l.trigger
     caption.setAttribute('aria-label',l.text+' 信号说明')
     caption.oninput=()=>{
       const style=pendingMarks.styles[id]??={...saved}
       style.caption=caption.value.trim()
     }
     row.append('信号说明',caption)
   }
   box.append(row)
 }
}
$('#iconPixels').onchange=e=>{pendingMarks.iconPixels=Number(e.target.value);previewMarks()}
function previewMarks(){
 $('#iconPixels').value=pendingMarks.iconPixels
 for(const row of document.querySelectorAll('#signalLooks>div'))row.updatePreview()
 for(const key of Object.keys(markOptions)){
   const selected=pendingMarks[key]
   const sample=$(key==='金叉'?'#sampleUp':'#sampleDown')
   sample.textContent=selected
   sample.setAttribute('font-size',selected===key?'13':String(pendingMarks.iconPixels))
   for(const b of document.querySelectorAll('[data-cross="'+key+'"]')){
     b.setAttribute('aria-pressed',String(selected===b.value))
   }
 }
}
$('#markButton').onclick=()=>{
 pendingMarks={...marks,styles:structuredClone(marks.styles||{})}
 renderLooks()
 for(const key of Object.keys(markOptions)){
   const group=$(key==='金叉'?'#goldChoices':'#deathChoices')
   group.replaceChildren(...markOptions[key].map((value,i)=>{
     const b=document.createElement('button')
     b.value=value
     b.dataset.cross=key
     b.title=key+' · '+markNames[i]
     b.setAttribute('aria-label',key+markNames[i])
     b.textContent=i<5?value:markNames[i]
     b.onclick=()=>{pendingMarks[key]=value;previewMarks()}
     return b
   }))
 }
 previewMarks()
 $('#markDialog').showModal()
}
$('#defaultMarks').onclick=()=>{pendingMarks={...defaultMarks,styles:{}};renderLooks();previewMarks()}
$('#cancelMarks').onclick=()=>$('#markDialog').close()
const closeMarks=$('#closeMarks')
if(closeMarks)closeMarks.onclick=()=>$('#markDialog').close()
$('#applyMarks').onclick=()=>{
 marks={...pendingMarks}
 try{localStorage.setItem(markKey,JSON.stringify(marks))}
 catch{$('#formulaStatus').textContent='信号样式仅在本次页面生效'}
 $('#markDialog').close()
 globalThis.dashboard?.events()
 draw()
}
// Price-relative labels can be many screen heights away on minute charts.
function mainLabelY(bar,py,project){
 return Math.max(project(bar.h)-30,Math.min(project(bar.l)+30,py))
}
function drawSignal(ctx,l,j,px,py,project,top,bottom,look,placed){
 const key=crossLabel(l)
 const {text,color,size}=look
 if(!text)return
 ctx.save()
 const symbol=shapes.includes(text)
 ctx.font=symbol?'bold 15px "Segoe UI Symbol",sans-serif':'12px "Microsoft YaHei",sans-serif'
 if(size)ctx.font=ctx.font.replace(/\d+px/,size+'px')
 const w=ctx.measureText(text).width
 const left=Math.max(2,Math.min(width-w-2,px-w/2))
 if(l.above)py-=4+(size||15)/2
 else if(key){
   const bullish=key==='金叉'
   const anchor=l.panel?.startsWith('sub')?py:project(bullish?rows[j].l:rows[j].h)
   py=Math.max(top+10,Math.min(bottom-10,anchor+(bullish?1:-1)*Math.max(15,6+(size||15)/2)))
 }else if(l.panel==='main'){
   py=Math.max(top+10,Math.min(bottom-10,mainLabelY(rows[j],py,project)))
 }
 // Share occupied horizontal bins across all signal series in this pane.
 const height=size||15
 const margin=height/2+2
 py=Math.max(top+margin,Math.min(bottom-margin,py))
 const first=Math.floor(left/32),last=Math.floor((left+w+3)/32)
 for(let k=first;k<=last;k++){
   if(placed.get(k)?.some(p=>p.left<left+w+3&&p.right>left&&Math.abs(p.y-py)<(p.height+height)/2+2)){
     ctx.restore();return
   }
 }
 const rect={left,right:left+w+3,y:py,height}
 for(let k=first;k<=last;k++){
   if(!placed.has(k))placed.set(k,[])
   placed.get(k).push(rect)
 }
 ctx.textBaseline='middle'
 if(!symbol&&!l.noFrame){
   ctx.fillStyle='#0c111be8'
   ctx.fillRect(left-2,py-height/2-1,w+4,height+2)
 }else if(symbol&&!l.noFrame){
   ctx.strokeStyle='#0c111b'
   ctx.lineWidth=2.5
   ctx.strokeText(text,left,py)
 }
 ctx.fillStyle=color
 ctx.fillText(text,left,py)
 ctx.restore()
}

function extent(group,start,end){
 let low=Infinity,high=-Infinity
 function include(v){
   if(v<low)low=v
   if(v>high)high=v
 }
 for(const l of group){
   if(l.kind==='fixed'||l.kind==='hidden'||(l.panel==='main'&&l.kind==='signal')||(l.kind==='signal'&&!signalLook(l).text))continue
   if(l.kind==='hist'||l.kind==='bar'||l.kind==='volume'||l.lineStick)include(0)
   for(let j=start;j<end;j++){
     if(!Number.isFinite(l.values[j]))continue
     include(l.values[j])
     if(Number.isFinite(l.base?.[j]))include(l.base[j])
   }
 }
 return {low,high}
}
// Shared by the chart and the editor preview; x is relative to the visible window.
function paintGraphic(ctx,l,start,end,x,y,w,top,bottom,pitch){
 if(l.kind==='volume'||l.kind==='crossdot'||l.lineStick){
   ctx.save()
   ctx.beginPath();ctx.rect(0,top,w,bottom-top);ctx.clip()
   for(let j=start;j<end;j++){
     const v=l.values[j]
     if(!Number.isFinite(v))continue
     const px=x(j-start),py=y(v),size=Math.max(1,pitch*.65)
     ctx.strokeStyle=ctx.fillStyle=contrast(l.rising?(l.rising[j]?up:down):l.color||'#85aaff')
     if(l.kind==='crossdot'){
       ctx.beginPath();ctx.moveTo(px-2,py-2);ctx.lineTo(px+2,py+2);ctx.moveTo(px+2,py-2);ctx.lineTo(px-2,py+2);ctx.stroke()
     }else if(l.lineStick)ctx.fillRect(px,py,1,y(0)-py)
     else if(l.rising[j])ctx.strokeRect(px-size/2,py,size,y(0)-py)
     else ctx.fillRect(px-size/2,py,size,y(0)-py)
   }
   ctx.restore()
   return !l.lineStick
 }
 if(!['fixed','band','number','candle','part','slope'].includes(l.kind))return false
 ctx.save()
 ctx.beginPath();ctx.rect(0,top,w,bottom-top);ctx.clip()
 ctx.font='12px "Microsoft YaHei",sans-serif'
 ctx.fillStyle=l.color||'#ffc763'
 const ink=v=>/^#[a-f0-9]{6}$/i.test(v)?v:'#'+(v&0xffffff).toString(16).padStart(6,'0')
 if(l.rect){
   const [a,b,c,d,color]=l.rect
   const rect=[w*a/1000,top+(bottom-top)*b/1000,w*(c-a)/1000,(bottom-top)*(d-b)/1000]
   if(color){ctx.fillStyle=ink(color);ctx.fillRect(...rect)}
   else{ctx.strokeStyle=l.color||'#888';ctx.strokeRect(...rect)}
 }else if(l.background){
   const [a,b,horizontal]=l.background
   const grad=ctx.createLinearGradient(0,top,horizontal?w:0,horizontal?top:bottom)
   grad.addColorStop(0,ink(a));grad.addColorStop(1,ink(b))
   ctx.globalAlpha=.25;ctx.fillStyle=grad;ctx.fillRect(0,top,w,bottom-top)
 }else if(l.kind==='part'||l.kind==='slope'){
   ctx.lineWidth=l.thickness||1.5
   if(l.dash)ctx.setLineDash(l.dash)
   for(let j=l.kind==='part'?start+1:0;j<end;j++){
     const v=l.values[j]
     if(!Number.isFinite(v))continue
     const px=x(j-start),py=y(v)
     ctx.beginPath()
     if(l.kind==='part'){
       const col=l.inks[l.direction?j:j-1]
       if(col==null||!Number.isFinite(l.values[j-1]))continue
       ctx.strokeStyle=ink(col)
       ctx.moveTo(x(j-start-1),y(l.values[j-1]));ctx.lineTo(px,py)
     }else{
       const n=l.lengths[j],s=l.slopes[j],d=l.directions[j]
       if(!Number.isFinite(n)||!Number.isFinite(s)||n<0||j+n<start)continue
       ctx.strokeStyle=l.color||'#ffc763'
       const dx=s===10000?0:n*pitch,dy=s===10000?-n:y(v+n*s)-py
       ctx.moveTo(px-(d===0?0:dx),py-(d===0?0:dy))
       ctx.lineTo(px+(d===1?0:dx),py+(d===1?0:dy))
     }
     ctx.stroke()
   }
 }else if(l.kind==='fixed'){
   ctx.textAlign=l.align?'right':'left'
   ctx.textBaseline='top'
   if(l.text!=null){
     const inset=top?20:52
     ctx.fillText(String(l.text),w*l.x,top+inset+l.y*Math.max(0,bottom-top-inset-14))
   }
 }else for(let j=start;j<end;j++){
   const value=l.values[j],base=l.base?.[j],px=x(j-start)
   if(!Number.isFinite(value))continue
   if(l.kind==='number'){
     if(!Number.isFinite(l.numbers[j]))continue
     const text=fmt(l.numbers[j])
     ctx.fillText(text,Math.max(0,Math.min(px,w-ctx.measureText(text).width)),y(value)-3)
   }else if(Number.isFinite(base)){
     if(l.kind==='band'){
       const color=value>=base?l.colors[j]:l.reverse[j]
       ctx.fillStyle=typeof color==='number'?'#'+(color&0xffffff).toString(16).padStart(6,'0'):color
       ctx.globalAlpha=(l.opacity??1)*.32
       ctx.fillRect(px-pitch/2,y(value),pitch+.35,y(base)-y(value))
     }else{
       const o=l.open[j],c=l.close[j],body=Math.max(1,pitch*.65)
       if(!Number.isFinite(o)||!Number.isFinite(c))continue
       ctx.fillStyle=contrast(c>=o?up:down)
       ctx.fillRect(px-.5,y(value),1,y(base)-y(value))
       ctx.fillRect(px-body/2,y(o),body,y(c)-y(o)||1)
     }
   }
 }
 ctx.restore()
 return true
}
function plotSeries(ctx,series,start,end,x,scale,A,limit,bottom){
 const rise=contrast(up),fall=contrast(down)
 const labels=new Map()
 for(const l of series){
   if(l.kind==='hidden')continue
   ctx.globalAlpha=l.opacity??1
   const project=scale(l),strokeColor=contrast(l.color)
   if(paintGraphic(ctx,l,start,end,x,project,width,limit,bottom||A,step))continue
   if(l.kind==='signal'){
     const look=signalLook(l),placed=labels,sub=l.panel?.startsWith('sub')
     if(look.text)for(let j=end-1;j>=start;j--){
       if(Number.isFinite(l.values[j]))drawSignal(ctx,l,j,x(j-start),project(l.values[j]),project,sub?limit+15:0,sub?bottom:A,look,placed)
     }
     continue
   }
   ctx.beginPath()
   ctx.strokeStyle=strokeColor
   if(l.dash)ctx.setLineDash(l.dash)
   ctx.lineWidth=l.thickness||1.5
   for(let j=start;j<end;j++){
     const value=l.values[j]
     if(!Number.isFinite(value))continue
     const px=x(j-start),py=project(value)
     if(l.kind==='dots'||l.kind==='line'&&l.values[j-1]==null&&l.values[j+1]==null){ctx.fillStyle=strokeColor;const r=l.kind==='dots'?l.thickness+1:4;ctx.fillRect(px-r/2,py-r/2,r,r)}else if(['stick','bar','hist'].includes(l.kind)){
       const v=l.base?l.base[j]:0
       if(!Number.isFinite(v))continue
       const from=project(v),w=Math.min(step,Math.max(1,step*(l.size??7)/10))
       ctx.fillStyle=l.kind==='hist'?(value>=0?rise:fall):strokeColor
       if(l.hollow)ctx.strokeRect(px-w/2,py,w,from-py)
       else ctx.fillRect(px-w/2,py,w,from-py||1)
     }else if(j===start||l.values[j-1]==null)ctx.moveTo(px,py)
     else ctx.lineTo(px,py)
   }
   ctx.stroke()
   if(l.dash)ctx.setLineDash([])
   ctx.lineWidth=1
 }
 ctx.globalAlpha=1
}

let withExtended=false
const defaultCount=()=>typeof matchMedia==='function'&&matchMedia('(max-width:540px)').matches?62:105
let stock=demoStock,mode='D',rows,lines,end,count=defaultCount(),hover,drag,step,width
const fmt=x=>x==null?'—':globalThis.cryptoMarket&&x!==0&&Math.abs(x)<1?String(+x.toPrecision(6)):x.toFixed(2)
let appliedStudyHeight
function refresh(deferDraw=false,selectionOnly=false){
 rows=replay?replay.all.slice(0,replay.position):stock.spotBars?stock.spotBars:Number.isInteger(mode)?market.intraday(stock.minutes,mode,withExtended):market.aggregate(typeof displayData==='function'?displayData(stock):stock.data,mode);end=rows.length;hover=null
 recalculate()
 if(document.body){
   const height=(340+90*paneKeys.slice(1).filter(k=>formulas[k]).length)+'px'
   if(height!==appliedStudyHeight){
     document.documentElement.style.setProperty('--studyHeight',height)
     appliedStudyHeight=height
   }
 }
 if(!stock.remote||typeof details!=='function'){
   $('#name').textContent=stock.name
   $('#source').textContent=stock.local?'本地文件 · 离线':'模拟数据 · 非实时'
   $('#note').textContent='DEMO 为模拟数据。导入的 CSV 只在当前页面保留。'
 }
 if(typeof details==='function')details()
 const waiting=stock===demoStock&&!!globalThis.location?.protocol.startsWith('http')
 $('#dailyBoot').hidden=!waiting
 if(waiting){
   $('#name').textContent='等待行情'
   $('#source').textContent=navigator.onLine?'等待数据':'网络离线'
   $('#company').textContent=$('#name').title=$('#company').title=$('#note').textContent=''
 }
 // Pinned charts do not follow main-chart selection. List changes invalidate them in renderList.
 if(selectionOnly===true)globalThis.deskWidgets?.checkMiniBasis?.()
 if(selectionOnly&&globalThis.dashboard?.selectRow?.(stock))globalThis.deskTools?.syncTiles()
 else renderList()
 if(deferDraw!==true){
   if(selectionOnly===true)scheduleDraw()
   else draw()
 }
}
const tickCells=new Map()
function renderList(){
 globalThis.deskWidgets?.renderMiniK?.(true)
 globalThis.deskTools?.syncTiles()
 tickCells.clear()
 globalThis.dashboard?.watch()
}
// Keep each reading in its own pane. Reuse the markup between bars.
const hiddenLines=new Set(),legendKeys=new WeakMap()
function indexLegendLines(series){
 const counts=new Map()
 for(const line of series){
   if(line.sub||(line.panel&&line.panel!=='main')||['hidden','fixed','signal','stick','number','band','candle'].includes(line.kind))continue
   const family=JSON.stringify([line.hub?'hub':line.custom?'formula':'basic',line.layer,line.label,line.kind])
   const n=counts.get(family)||0
   counts.set(family,n+1)
   legendKeys.set(line,family+n)
 }
}
const lineVisible=line=>!hiddenLines.has(legendKeys.get(line))
const readingCache=new WeakMap()
function setReadings(el,html){
 if(readingCache.get(el)===html)return
 const focus=el===mainValues&&document.activeElement&&el.contains(document.activeElement)?document.activeElement.dataset.line:null
 el.innerHTML=html
 if(focus!=null)el.querySelector('button[data-line="'+focus+'"]')?.focus({preventScroll:true})
 readingCache.set(el,html)
}
function readingText(text){
 return String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
}
// Reserve the widest formatted reading once per series, including negative values.
const readingWidths=new WeakMap()
function readingWidth(values){
 if(readingWidths.has(values))return readingWidths.get(values)
 let min=0,max=0
 for(const value of values){
   if(!Number.isFinite(value))continue
   if(value<min)min=value
   if(value>max)max=value
 }
 const size=Math.max(5,fmt(min).length,fmt(max).length)
 readingWidths.set(values,size)
 return size
}
const hasReading=l=>!l.noText&&!['signal','stick','number','fixed','band','candle'].includes(l.kind)
function indicatorReadings(group,index,stable=false){
 return group.filter(hasReading).map(l=>{
   const color=contrast(l.color)
   const size=stable?' style="width:'+readingWidth(l.values)+'ch"':''
   const body='<i style="background:'+color+'"></i><span translate="no">'+readingText(l.label)+'</span><strong'+size+'>'+fmt(l.values[index])+'</strong>'
   if(!stable||!legendKeys.has(l))return '<span class="reading">'+body+'</span>'
   const visible=lineVisible(l),action=visible?'隐藏':'显示'
   return '<button type="button" class="reading" data-line="'+lines.indexOf(l)+'" aria-pressed="'+visible+'" title="点击'+action+'指标线">'+body+'</button>'
 }).join('')
}
const indicatorStrip=$('#indicatorStrip'),mainValues=$('#legend')
let legendView
function updateLegend(index){
 if(!legendView||legendView.series!==lines||legendView.theme!==themeName){
   const group=lines.filter(l=>!l.sub&&(!l.panel||l.panel==='main')&&hasReading(l))
   setReadings(mainValues,indicatorReadings(group,index,true))
   const values=mainValues.querySelectorAll?.('strong')
   legendView=values?.length===group.length?{series:lines,theme:themeName,group,values}:null
   return
 }
 const {group,values}=legendView
 for(let i=0;i<group.length;i++){
   const text=fmt(group[i].values[index])
   if(values[i].textContent!==text)values[i].textContent=text
 }
 // Cached markup no longer describes the current numbers.
 readingCache.delete(mainValues)
}
mainValues.onclick=event=>{
 const button=event.target.closest('button[data-line]')
 if(!button)return
 const key=legendKeys.get(lines[Number(button.dataset.line)])
 if(!key)return
 if(hiddenLines.has(key))hiddenLines.delete(key)
 else hiddenLines.add(key)
 legendView=null
 chartLayer=null
 draw()
}
let quoteView
const volumeFormat=new Intl.NumberFormat('en-US')
function showReadings(r,index){
 if(r.placeholder){
   quoteView=null
   setReadings($('#ohlc'),r.estimated?'<time>'+readingText(r.date)+'</time> 虚线推算 · 起点 '+fmt(r.o)+' → 终点 '+fmt(r.c)+' · 非真实成交':'<time>'+readingText(r.date)+' 北京时间</time> 自动补位 · 沿用前收 '+fmt(r.c)+' · 无原始记录')
   updateLegend(-1)
   return
 }
 const stamp=r.date+(globalThis.cryptoMarket?' UTC':r.session?(globalThis.chinaMarket?' 北京时间':' ET · '+sessions[r.session]):'')
 const volume=globalThis.cryptoMarket?fmt(r.v):r.session&&!r.v?'—':volumeFormat.format(Math.round(r.v))
 const values=[fmt(r.o),fmt(r.h),fmt(r.l),fmt(r.c),volume]
 const box=$('#ohlc')
 if(!quoteView||quoteView.time.parentNode!==box){
   setReadings(box,'<time>'+readingText(stamp)+'</time>'+['开','高','低','收','量'].map((key,i)=>
     '<span>'+key+'<strong>'+values[i]+'</strong></span>').join(''))
   const cells=box.querySelectorAll?.('strong')
   if(cells?.length===5)quoteView={time:box.firstElementChild,cells,stamp}
 }else{
   if(quoteView.stamp!==stamp){quoteView.time.textContent=stamp;quoteView.stamp=stamp}
   for(let i=0;i<5;i++){
     const cell=quoteView.cells[i]
     if(cell.textContent!==values[i])cell.textContent=values[i]
   }
   readingCache.delete(box)
 }
 updateLegend(index)
}
// Place day boundaries between bars, with dates taking priority over time ticks.
const barGuide=$('#barGuide')
const guidePreference={bj:true,other:false}
for(const key of Object.keys(guidePreference)){
 try{
   const saved=localStorage.getItem('watchdesk.barGuide.'+key)
   if(saved!==null)guidePreference[key]=saved==='on'
 }catch{}
}
function guideMarket(){return stock.name.endsWith('.BJ')?'bj':'other'}
barGuide.onclick=()=>{
 const key=guideMarket()
 guidePreference[key]=!guidePreference[key]
 try{localStorage.setItem('watchdesk.barGuide.'+key,guidePreference[key]?'on':'off')}catch{}
 draw()
}
function drawSessionAxis(g,data,pitch,w,bottom,baseline){
 g.save()
 const days=[]
 let prior=''
 data.forEach((bar,i)=>{
   if(!bar)return
   const day=bar.date.slice(0,10)
   if(day!==prior)days.push({day,left:i*pitch})
   prior=day
 })
 g.strokeStyle=themeName==='light'?'#9aabbe':'#495869'
 g.setLineDash([3,5])
 g.beginPath()
 let last=-Infinity
 for(const {left} of days){
   if(left<1||left-last<12)continue
   g.moveTo(left,0);g.lineTo(left,bottom);last=left
 }
 g.stroke()
 if(baseline){
   g.font='bold 12px Consolas,monospace'
   g.fillStyle=themeName==='light'?'#385578':'#c0d4ed'
   const labels=[]
   for(const {day,left} of days){
     if(left+48>w||left-(labels.at(-1)??-100)<60)continue
     g.fillText(day.slice(5),left+4,baseline)
     labels.push(left)
   }
   if(days.length>4){g.restore();return}
   g.font='12px Consolas,monospace'
   g.fillStyle=themeColor('#899bb3')
   for(let i=0;i<data.length;i+=Math.max(1,Math.ceil(108/pitch))){
     const left=(i+.5)*pitch-18
     if(left<0||left+38>w||labels.some(p=>Math.abs(p-left)<55))continue
     g.fillText(data[i].date.slice(11,16),left,baseline)
   }
 }
 g.restore()
}
let showEvents=false,zoomCursor=false,chartSpace=0,precisionTouch=null
let paintFrame=null,chartLayer=null
function scheduleDraw(){
 if(paintFrame===null)paintFrame=requestAnimationFrame(()=>{paintFrame=null;draw()})
}
let projected,focusedGap=null
const clearGap=$('#clearGap')
clearGap.onclick=()=>{focusedGap=null;clearGap.hidden=true;draw()}
function focusMinuteGap(gap){
 const span=Math.min(rows.length,Math.max(15,Math.min(count,55)))
 count=span
 end=Math.max(span,Math.min(rows.length,gap.index+Math.ceil(span/2)))
 focusedGap={stock,mode,before:gap.before,after:gap.after}
 hover=null
 globalThis.deskTools?.zoomBoard(null)
 draw()
}
function highlightMinuteGap(view,offset,size,height){
 if(!focusedGap)return
 const gap=view&&stock===focusedGap.stock&&mode===focusedGap.mode&&!replay&&
   view.gaps.find(g=>g.before===focusedGap.before&&g.after===focusedGap.after)
 if(!gap){focusedGap=null;clearGap.hidden=true;return}
 const left=view.slots[gap.index-1]+1-offset,right=view.slots[gap.index]-offset
 clearGap.hidden=false
 clearGap.textContent=gap.first.slice(5)+' 缺 '+gap.count+' 根 ×'
 if(left<0||right>size||!height)return
 const center=(left+right)*step/2,band=Math.max(5,(right-left)*step)
 ctx.save()
 ctx.fillStyle=themeName==='light'?'#bd710022':'#ffbf4729'
 ctx.fillRect(center-band/2,0,band,height)
 ctx.strokeStyle=themeName==='light'?'#995500':'#ffc363'
 ctx.setLineDash([4,3])
 ctx.strokeRect(center-band/2,0,band,height)
 ctx.restore()
}
function minuteProjection(){
 if(projected?.rows!==rows||projected.mode!==mode)projected={rows,mode,...market.minuteDisplay(rows,mode)}
 return projected
}
// Reuse the backing store between frames while clearing clipping, transforms and paths.
function resetChartSurface(canvas,context,w,h,d){
 const width=Math.floor(w*d),height=Math.floor(h*d)
 if(canvas.width===width&&canvas.height===height&&context.reset)context.reset()
 else{
   canvas.width=width
   if(canvas.height!==height)canvas.height=height
 }
 context.scale(d,d)
}
function volumeUnit(peak){
 const units=globalThis.chinaMarket?[[1e8,'亿股'],[1e4,'万股']]:[[1e9,'B'],[1e6,'M'],[1e3,'K']]
 return units.find(([scale])=>peak>=scale)||[1,'股']
}
function volumeAxis(peak,top,base){
 const height=base-top-26
 if(!(peak>0)||height<26)return null
 const unit=peak/height
 const desired=unit*Math.max(28,height/6)
 const power=10**Math.floor(Math.log10(desired))
 const interval=Math.max(1,[1,2,2.5,3,4,5,10].find(n=>n*power>=desired)*power)
 const [divisor]=volumeUnit(peak)
 const ticks=[]
 for(let v=interval;v<=peak;v+=interval){
   const y=base-2-v/unit
   if(y>=top+36)ticks.push({y,text:String(+(v/divisor).toFixed(3))})
 }
 return {ticks,unit}
}
function draw(){
 if(paintFrame!==null){cancelAnimationFrame(paintFrame);paintFrame=null}
 const W=cv.clientWidth,H=cv.clientHeight,d=devicePixelRatio
 if(!W||!H){globalThis.deskTools?.redrawTiles?.();return}
 const compactAxis=W<=540
 resetChartSurface(cv,ctx,W,H,d);ctx.font=compactAxis?'10.5px Consolas,monospace':'12px Consolas,monospace'
 const start=end-Math.min(count,rows.length),osc=lines.find(x=>x.sub)
 const minutes=globalThis.chinaMarket&&Number.isInteger(mode)
 const view=minutes?minuteProjection():globalThis.dailyView?.()
 if(!minutes)projected=view?{...view,rows,mode}:null
 const offset=view?view.slots[start]:start
 const data=view?view.bars.slice(offset,view.slots[end-1]+1):rows.slice(start,end)
 const n=data.length
 let rawHi=-Infinity,rawLo=Infinity
 for(const bar of data){if(bar.h>rawHi)rawHi=bar.h;if(bar.l<rawLo)rawLo=bar.l}
 const priceChars=Math.max(fmt(rawHi).length,fmt(rawLo).length,fmt(data.at(-1).c).length)
 const axis=compactAxis?Math.max(38,Math.min(54,Math.ceil(priceChars*6.3+8))):Math.max(58,fmt(data.at(-1).h).length*7+12)
 const axisPad=compactAxis?4:7
 const rise=contrast(up),fall=contrast(down)
 const funds=globalThis.capitalView?.layout(W,H)??{lane:0,extra:0}
 width=Math.max(1,W-axis-funds.lane);step=width*(1-chartSpace)/n
 const x=i=>(i+.5)*step
 const rawX=i=>x(view?(view.slots[start+i]??(i<0?-1:view.bars.length))-offset:i)
 const slotAt=px=>Math.max(0,Math.min(n-1,Math.floor(px/step)))
 const rawAt=px=>view?view.source[offset+slotAt(px)]-start:slotAt(px)
 const cursor=hover?slotAt(hover.x):n-1,idx=hover?rawAt(hover.x):end-start-1,r=data[cursor]
 showReadings(r,start+idx)
 const rangeText=data[0].date+' — '+data.at(-1).date+(n>end-start?(minutes?' · 灰线补位 ':' · 虚线推算 ')+(n-end+start)+' 根':'')
 if($('#range').textContent!==rangeText)$('#range').textContent=rangeText
 const panels=paneKeys.slice(1).filter(p=>lines.some(l=>l.panel===p))
 const bottom=H-29
 const panes=globalThis.dashboard?.arrange(bottom-funds.extra,osc,panels,start+idx)??{A:bottom,slots:panels.map(panel=>({panel,top:0,base:bottom}))}
 const hideStrip=panes.A<120||!mainValues.childElementCount
 if(indicatorStrip.hidden!==hideStrip)indicatorStrip.hidden=hideStrip
 let A=panes.A
 const slots=panes.slots
 if(!hideStrip){
   indicatorStrip.style.maxHeight=Math.floor(panes.A*.4)+'px'
   A-=indicatorStrip.offsetHeight+10
   indicatorStrip.style.top=(A+5)+'px'
 }
 let {high:hi,low:lo}=extent(lines.filter(l=>!l.sub&&!panels.includes(l.panel)&&lineVisible(l)),start,end)
 let maxV=0
 for(const bar of data){
   hi=Math.max(hi,bar.h);lo=Math.min(lo,bar.l);if(Number.isFinite(bar.v)&&!bar.placeholder)maxV=Math.max(maxV,bar.v)
 }
 const span=hi-lo||1
 const hasSig=lines.some(l=>l.panel==='main'&&l.kind==='signal'&&signalLook(l).text)
 const readingsEl=$('#readings'),readingsH=readingsEl&&!readingsEl.hidden&&readingsEl.offsetHeight?readingsEl.offsetHeight+10:0
 const topPad=Math.min(A*.36,Math.max(hasSig?46:34,readingsH)),botPad=Math.min(A*.16,hasSig?34:14),plotSpan=Math.max(1,A-topPad-botPad)
 const y=v=>topPad+(hi-v)/span*plotSpan
 let target=ctx
 function line(a,b,c,e,color='#202c3e'){target.strokeStyle=themeColor(color);target.beginPath();target.moveTo(a,b);target.lineTo(c,e);target.stroke()}
 function label(t,a,b,color='#899bb3'){t=i18n.t(t);target.fillStyle=themeColor(color);if(a>width)target.fillText(t,a,b,Math.max(1,W-funds.lane-a-4));else target.fillText(t,a,b)}
 slots.forEach(({panel,top})=>{
   const legend=$('#legend-'+panel)
   legend.hidden=false
   legend.style.top=(top+1)+'px'
   const group=panel==='rsi'?[osc]:lines.filter(l=>l.panel===panel)
   const title=panel==='vol'?'VOL · '+volumeUnit(maxV)[1]:panel==='rsi'?'强弱':paneName(panel)
   const readings=r.placeholder?'—':panel==='vol'?(r.session&&!r.v?'—':globalThis.cryptoMarket?fmt(r.v)+' '+stock.base:volumeFormat.format(Math.round(r.v))+' 股'):indicatorReadings(group,start+idx)
   setReadings(legend,'<span class="paneTitle">'+title+'</span>'+readings)
 })
 const ticksY=A<150?3:5
 const closeY=y(data.at(-1).c)
 // Keep a single backing bitmap only while inspecting a stationary viewport.
 const canCache=hover&&!drag&&!replay&&typeof OffscreenCanvas==='function'&&cv.width*cv.height<=8000000
 const showGuide=!!globalThis.chinaMarket&&Number.isInteger(mode)
 const guide=showGuide&&guidePreference[guideMarket()]
 if(barGuide.hidden===showGuide)barGuide.hidden=!showGuide
 if(barGuide.ariaPressed!==String(guide))barGuide.ariaPressed=String(guide)
 const vol=slots.find(s=>s.panel==='vol'&&!s.fold)
 const scaleV=vol&&volumeAxis(maxV,vol.top,vol.base)
 const signature=canCache&&JSON.stringify([guide,chartSpace,n,start,end,W,H,d,width,funds.extra,A,slots,themeName,rise,fall,marks])
 const reuse=canCache&&chartLayer?.lines===lines&&chartLayer.rows===rows&&chartLayer.signature===signature
 if(!reuse){
   const prior=chartLayer?.canvas
   chartLayer=null
   if(canCache){
     const canvas=prior?.width===cv.width&&prior.height===cv.height?prior:new OffscreenCanvas(cv.width,cv.height)
     const g=canvas.getContext('2d')
     if(g){
       g.setTransform(d,0,0,d,0,0)
       g.clearRect(0,0,W,H)
       g.font=target.font
       target=g
     }
   }
   if(r.session)data.forEach((bar,i)=>{if(bar.session==='regular')return;target.fillStyle=bar.session==='pre'?'#617de61c':'#ac77ee20';target.fillRect(i*step,0,step+.3,bottom)})
   if(A)for(let i=0;i<=ticksY;i++){const v=hi-span*i/ticksY;line(0,y(v),width,y(v))}
   if(globalThis.chinaMarket&&r.session)drawSessionAxis(target,data,step,width,bottom,H-9)
   else{
     const tickDiv=compactAxis?92:118,tickStep=Math.max(1,Math.ceil(n/Math.max(1,Math.floor(width/tickDiv))))
     for(let i=0;i<n;i+=tickStep){
       const lx=Math.min(Math.max(4,width-(compactAxis?66:78)),Math.max(4,x(i)-(compactAxis?28:34)))
       line(x(i),0,x(i),bottom);label(r.session?data[i].date.slice(5):data[i].date,lx,H-9)
     }
   }
   line(0,bottom,W,bottom,'#334054')
   if(A&&guide){
     target.save()
     target.strokeStyle=themeName==='light'?'#637b95':'#93a9c5'
     target.globalAlpha=.68
     for(let i=1;i<n;i++){
       const prev=data[i-1],next=data[i],missing=market.minuteLink(prev,next,mode)
       if(missing===null||(!missing&&prev.c===next.o))continue
       target.setLineDash(missing||prev.placeholder?[2,2]:[])
       target.beginPath()
       target.moveTo(x(i-1),y(prev.c))
       target.lineTo(x(i),y(next.o))
       target.stroke()
     }
     target.restore()
   }
   if(A&&mode==='spotLine'){
     data.forEach((bar,i)=>{if(i&&bar.t-data[i-1].t===300000)line(x(i-1),y(data[i-1].c),x(i),y(bar.c),themeName==='light'?'#08776f':'#55dfcb')})
   }else if(A)data.forEach((t,i)=>{
     const col=t.c>=t.o?rise:fall,w=Math.max(1,globalThis.chinaMarket&&r.session?Math.min(24,step*.67):step*.67)
     if(t.estimated){
       const top=Math.min(y(t.o),y(t.c)),height=Math.max(2,Math.abs(y(t.o)-y(t.c)))
       target.save()
       target.strokeStyle=target.fillStyle=themeName==='light'?'#805506':'#ffca68'
       target.globalAlpha=.16
       target.fillRect(x(i)-w/2,top,w,height)
       target.globalAlpha=.85
       target.setLineDash([3,2])
       target.strokeRect(x(i)-w/2,top,w,height)
       target.restore()
       return
     }
     if(t.placeholder){
       target.fillStyle=themeName==='light'?'#8498af':'#788da7'
       target.fillRect(x(i)-w/2,Math.round(y(t.c)),w,1)
       return
     }
     if(guide&&t.o===t.c){
       line(x(i),y(t.l),x(i),y(t.h),col)
       target.fillStyle=themeName==='light'?'#52667e':'#c1cddd'
       target.fillRect(x(i)-w/2,Math.round(y(t.c))-1,w,2)
       return
     }
     line(x(i),y(t.l),x(i),y(t.h),col);target.fillStyle=col;target.fillRect(x(i)-w/2,Math.min(y(t.o),y(t.c)),w,Math.max(1,Math.abs(y(t.o)-y(t.c))))

   })
   if(!globalThis.dashboard)for(const key of paneKeys.slice(1))$('#legend-'+key).hidden=!panels.includes(key)
   const scales=new Map()
   slots.forEach(({panel,top,base,fold})=>{
     line(0,top,W,top,'#39475c')
     const group=panel==='rsi'?[osc]:lines.filter(l=>l.panel===panel)
     if(fold)return
     const panelHeight=base-top
     if(panel==='vol'){
       if(scaleV)for(const tick of scaleV.ticks)line(0,tick.y,width,tick.y)
       data.forEach((t,i)=>{
         const w=Math.max(1,globalThis.chinaMarket&&r.session?Math.min(24,step*.67):step*.67)
         if(t.placeholder||!maxV||!Number.isFinite(t.v))return
         target.fillStyle=(t.c>=t.o?rise:fall)+'99'
         target.fillRect(x(i)-w/2,base-2,w,-t.v/maxV*(panelHeight-26))
       })
       return
     }
     if(panel==='rsi'){
       const map=v=>base-4-v/100*(panelHeight-30)
       for(const v of [30,70]){line(0,map(v),width,map(v));label(v,width+axisPad,map(v)+4)}
       plotSeries(target,group,start,end,rawX,()=>map,A,top,base)
       return
     }
     let {low,high}=extent(group,start,end)
     if(low===Infinity){low=-1;high=1}
     if(low===high){low--;high++}
     const map=v=>base-10-(v-low)/(high-low)*(panelHeight-36)
     scales.set(panel,{map,top,base})
     const refs=[low,high]
     if(panelHeight>=95){const mid=low<0&&high>0?0:(high+low)/2;if(Math.min(map(low)-map(mid),map(mid)-map(high))>=16)refs.push(mid)}
     for(const v of refs){
       line(0,map(v),width,map(v),v===0?'#455268':'#202c3e')
       label(fmt(v),width+axisPad,map(v)+4)
     }
   })
   const order=l=>l.background?-3:l.kind==='band'?-2:l.kind==='candle'?-1:['signal','number','fixed'].includes(l.kind)?2:['hist','stick','bar'].includes(l.kind)?0:1
   const ordered=[...lines].sort((a,b)=>order(a)-order(b))
   if(A)plotSeries(target,ordered.filter(l=>lineVisible(l)&&!l.sub&&(!l.panel||l.panel==='main')),start,end,rawX,()=>y,A,0,A)
   for(const [panel,{map,top,base}] of scales){
     plotSeries(target,ordered.filter(l=>l.panel===panel),start,end,rawX,()=>map,A,top,base)
   }

   if(canCache&&target.canvas!==cv)chartLayer={canvas:target.canvas,lines,rows,signature}
 }
 target=ctx
 if(chartLayer){
   ctx.save()
   ctx.setTransform(1,0,0,1,0,0)
   ctx.drawImage(chartLayer.canvas,0,0)
   ctx.restore()
 }
 if(A>90&&mode==='D'&&data.length&&showEvents){
   const top=data.reduce((a,b)=>a.h>b.h?a:b),floor=data.reduce((a,b)=>a.l<b.l?a:b)
   ctx.save();ctx.textAlign='center'
   for(const [bar,text,py] of [[top,'高 '+fmt(top.h),y(top.h)-10],[floor,'低 '+fmt(floor.l),y(floor.l)+14]]){
     label(text,Math.max(46,Math.min(width-46,x(data.indexOf(bar)))),Math.max(15,Math.min(A-24,py)))
   }
   const tick=globalThis.chinaMarket&&!replay?ticks.get(stock.name):null
   let lastX=-60
   data.forEach((bar,i)=>{
     const tags=[]
     if(bar.split)tags.push('拆股')
     if(bar.dividend)tags.push('除息')
     if(stock.notices?.has(bar.date))tags.push('财报')
     if(tick?.upper&&etStamp(tick.time).slice(0,10)===bar.date&&basis.value==='close'){
       if(bar.h>=tick.upper)tags.push('触涨停')
       if(bar.l<=tick.lower)tags.push('触跌停')
     }
     if(tags.length&&x(i)>lastX+48){label(tags.join('·'),Math.min(width-26,Math.max(26,x(i))),A-9,'#e9ae45');lastX=x(i)}
   })
   ctx.restore()
 }
 globalThis.paperDesk?.overlay?.({start,end,x:rawX,y,width,A})
 globalThis.paintPlan?.(ctx,{A,width,y,latest:end===rows.length})
 highlightMinuteGap(view,offset,n,A)
 globalThis.capitalView?.paint(ctx,{W,A,y,start,end,i:start+idx,x:rawX,step,width,bottom,...funds})
 if(scaleV){
   const tracking=hover&&hover.y>=vol.top+24&&hover.y<vol.base
   const tagY=tracking?Math.max(vol.top+36,Math.min(vol.base-10,hover.y)):null
   ctx.save()
   ctx.textAlign='right'
   const right=width+axis-(compactAxis?4:7)
   for(const tick of scaleV.ticks){
     ctx.fillStyle=themeColor('#899bb3')
     if(!tracking||Math.abs(tick.y-tagY)>17)ctx.fillText(tick.text,right,tick.y+4)
   }
   if(tracking){
     const value=Math.max(0,(vol.base-2-hover.y)*scaleV.unit)
     ctx.fillStyle='#314962'
     const text=i18n.t(volumeFormat.format(Math.round(value))+' 股')
     const tagWidth=Math.max(axis,ctx.measureText(text).width+14)
     ctx.fillRect(width+axis-tagWidth,tagY-9,tagWidth,18)
     ctx.fillStyle='#fff'
     ctx.fillText(text,right,tagY+4)
   }
   ctx.restore()
 }
 // Keep the axis labels, drawing previews and cursor live on every frame.
 if(A)for(let i=0;i<=ticksY;i++){let v=hi-span*i/ticksY;if(Math.abs(y(v)-closeY)>(compactAxis?15:17)&&(!hover||hover.y>A||Math.abs(y(v)-hover.y)>24))label(fmt(v),width+axisPad,y(v)+4)}
 globalThis.deskTools?.overlay({x:rawX,rawAt,slotX:x,data,cursor,y,A,idx,start,inverse:p=>hi-(p-topPad)*span/plotSpan})
 globalThis.dashboard?.highlight(start,end,rawX,A,slots)
 globalThis.journalOverlay?.(ctx,{start,end,x:rawX,y,width,A,idx,empty:r.placeholder})
 if(A){
 let t=data.at(-1),tag=t.c>=t.o?rise:fall,tagH=compactAxis?17:20,tagTextOff=compactAxis?3.5:4;ctx.setLineDash([4,4]);line(0,y(t.c),width,y(t.c),tag);ctx.fillStyle=tag;ctx.fillRect(width,y(t.c)-tagH/2,axis,tagH);label(fmt(t.c),width+axisPad,y(t.c)+tagTextOff,priceInk(tag))
 if(hover&&hover.y>=0&&hover.y<=A){const price=hi-(hover.y-topPad)*span/plotSpan,pct=r.c?(price/r.c-1)*100:0;const yy=Math.max(15,Math.min(A-16,hover.y));ctx.fillStyle='#314962';ctx.fillRect(width,yy-15,axis,31);label(fmt(price),width+axisPad,yy-3,'#fff');label((pct>=0?'+':'')+pct.toFixed(2)+'%',width+axisPad,yy+11,'#fff')}
 }
 ctx.setLineDash([4,4])
 if(hover&&hover.x<width*(1-chartSpace)&&A>120&&hover.y<A&&(zoomCursor||precisionTouch||phoneChart.matches&&globalThis.deskTools?.movingLine)){
   const z=x(cursor),left=z>width/2?16:width-132,top=26
   const scale=cv.width/W
   ctx.save()
   ctx.beginPath();ctx.arc(left+54,top+54,54,0,2*Math.PI);ctx.clip()
   ctx.drawImage(cv,(z-27)*scale,(hover.y-27)*scale,54*scale,54*scale,left,top,108,108)
   ctx.strokeStyle='#91a7c1';ctx.lineWidth=2;ctx.stroke()
   ctx.fillStyle='#91a7c1';ctx.fillRect(left+53,top+48,1,12);ctx.fillRect(left+48,top+53,12,1)
   ctx.restore()
 }
 if(hover&&chartSpace&&hover.x>=width*(1-chartSpace)){
   line(0,hover.y,width,hover.y,'#8493aa')
   return
 }
 if(hover){line(x(cursor),0,x(cursor),bottom,'#8493aa');line(0,hover.y,width,hover.y,'#8493aa');ctx.fillStyle='#394960';const labelW=r.session?128:80,left=Math.max(0,Math.min(W-labelW,x(cursor)-labelW/2));ctx.fillRect(left,bottom,labelW,25);label(r.date,left+5,H-9,'white')}
}
const touchPts=new Map()
const phoneChart=globalThis.matchMedia?.('(max-width:720px)')??{matches:false}
let holdTimer,heldCursor=false
function releaseChartTouch(){
 clearTimeout(holdTimer)
 if(!touchPts.size&&!heldCursor)return
 precisionTouch=null
 touchPts.clear()
 pinch=tapStart=drag=hover=null
 heldCursor=false
 lastTap.time=0
 globalThis.deskTools?.cancelMove?.()
 scheduleDraw()
}
function phoneGesture(){
 return phoneChart.matches&&document.body.dataset.mobTab==='chart'&&!replay&&
   !document.body.classList.contains('mobDrawOpen')&&!document.querySelector('dialog[open]')
}
function nextWatch(delta){
 const choices=Array.from(document.querySelectorAll('#list .row:not([hidden])')).map(r=>r.item).filter(s=>s?.remote)
 const i=choices.indexOf(stock)
 if(i<0||choices.length<2)return false
 return choices[(i+delta+choices.length)%choices.length]
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseChartTouch()})
globalThis.addEventListener?.('pagehide',releaseChartTouch)
phoneChart.addEventListener?.('change',releaseChartTouch)
cv.addEventListener?.('contextmenu',e=>{if(phoneChart.matches&&(touchPts.size||heldCursor))e.preventDefault()})
let pinch=null,tapStart=null,lastTap={time:0,x:0,y:0}
cv.onpointerdown=e=>{
 if(e.button!==0)return
 if(e.pointerType==='touch'){
   clearTimeout(holdTimer)
   touchPts.set(e.pointerId,{x:e.clientX,y:e.clientY})
   if(touchPts.size>2)return
   if(touchPts.size===2){
     precisionTouch=null
     globalThis.deskTools?.cancelMove?.()
     heldCursor=false
     const [p1,p2]=[...touchPts.values()]
     const dist=Math.hypot(p2.x-p1.x,p2.y-p1.y)||1
     const mid=(p1.x+p2.x)/2-cv.getBoundingClientRect().left
     pinch={dist,count:Math.min(count,rows.length),end,ratio:Math.max(0,Math.min(1,mid/Math.max(1,width*(1-chartSpace))))}
     drag=null;hover=null;tapStart=null;lastTap.time=0
     return
   }
 }
 if(heldCursor){hover=null;heldCursor=false;scheduleDraw()}
 if(e.pointerType==='touch'&&phoneChart.matches&&globalThis.deskTools?.drawingTool){
   precisionTouch={id:e.pointerId,scope:deskTools.drawingTool}
   cv.setPointerCapture(e.pointerId)
   hover={x:e.offsetX,y:e.offsetY};tapStart=drag=null;scheduleDraw();return
 }
 if(globalThis.deskTools?.point(e)){tapStart=null;return}
 cv.setPointerCapture(e.pointerId)
 drag={x:e.clientX,end}
 tapStart=e.pointerType==='touch'?{x:e.clientX,y:e.clientY,t:Date.now()}:null
 if(tapStart&&phoneGesture()){
   const start=tapStart
   start.mobile=true
   start.stock=stock
   start.mode=mode
   start.swipe=end===rows.length&&stock.remote&&e.offsetX<width&&e.clientX>18&&innerWidth-e.clientX>18
   const x=e.offsetX,y=e.offsetY
   holdTimer=setTimeout(()=>{
     if(tapStart!==start||touchPts.size!==1||stock!==start.stock||mode!==start.mode||!phoneGesture())return
     start.held=heldCursor=true
     drag=null;lastTap.time=0
     hover={x,y};scheduleDraw()
   },380)
 }
}
cv.onpointermove=e=>{
 if(e.pointerType==='touch'&&touchPts.has(e.pointerId)){
   touchPts.set(e.pointerId,{x:e.clientX,y:e.clientY})
   if(touchPts.size>2)return
   if(pinch&&touchPts.size===2){
     const [p1,p2]=[...touchPts.values()]
     const dist=Math.hypot(p2.x-p1.x,p2.y-p1.y)||1
     const next=Math.min(rows.length,400,Math.max(15,Math.round(pinch.count*(pinch.dist/dist))))
     if(next!==count){
       const old=pinch.count
       count=next
       if(projected?.rows===rows&&projected.mode===mode)end=market.zoomEnd(projected.slots,pinch.end,old,count,pinch.ratio)
       else end=Math.min(rows.length,Math.max(count,pinch.end+Math.round((count-old)*(1-pinch.ratio))))
       globalThis.extendMinutes?.()
       scheduleDraw()
     }
     return
   }
 }
 if(e.pointerType==='touch'&&tapStart?.mobile&&!tapStart.held){
   const dx=Math.abs(e.clientX-tapStart.x),dy=Math.abs(e.clientY-tapStart.y)
   if(dx<9&&dy<9&&!tapStart.moved)return
   clearTimeout(holdTimer)
   tapStart.moved=true
   const ms=Date.now()-tapStart.t
   if(tapStart.swipe&&ms<280&&dx>=dy*1.8&&(ms<75||dx>=ms*.36))return
   tapStart.swipe=false
 }
 if(globalThis.deskTools?.moveShape(e))return
 hover={x:e.offsetX,y:e.offsetY}
 if(drag)end=Math.max(Math.min(count,rows.length),Math.min(rows.length,drag.end-Math.round((e.clientX-drag.x)/(width*(1-chartSpace)/Math.min(count,rows.length)))))
 if(drag)globalThis.extendMinutes?.()
 scheduleDraw()
}
function endPointer(e){
 if(e.pointerType==='touch'&&!touchPts.has(e.pointerId))return
 clearTimeout(holdTimer)
 if(precisionTouch?.id===e.pointerId){
   const pending=precisionTouch
   precisionTouch=hover=null
   if(e.type==='pointerup'&&pending.scope===globalThis.deskTools?.drawingTool)deskTools.point(e)
   scheduleDraw()
 }
 let nextStock
 if(tapStart?.mobile&&!tapStart.held&&tapStart.swipe&&e.type==='pointerup'&&touchPts.size===1&&
    stock===tapStart.stock&&mode===tapStart.mode&&phoneGesture()){
   const dx=e.clientX-tapStart.x,dy=e.clientY-tapStart.y,ms=Date.now()-tapStart.t
   if(ms<280&&Math.abs(dx)>=Math.max(70,Math.min(115,width*.25),ms*.42,Math.abs(dy)*2)){
     nextStock=nextWatch(dx<0?1:-1)
     lastTap.time=0
   }
   if(!nextStock&&drag&&Math.abs(dx)>=14){
     end=Math.max(Math.min(count,rows.length),Math.min(rows.length,drag.end-Math.round(dx/(width*(1-chartSpace)/Math.min(count,rows.length)))))
     globalThis.extendMinutes?.();scheduleDraw()
   }
 }
 if(e.type==='pointercancel'){globalThis.deskTools?.cancelMove?.();heldCursor=false;hover=null;lastTap.time=0;scheduleDraw()}
 const isTapUp=e?.type==='pointerup'&&e.pointerType==='touch'&&tapStart&&!pinch&&!replay&&touchPts.size===1
 if(isTapUp){
   const now=Date.now()
   if(now-tapStart.t<280&&Math.hypot(e.clientX-tapStart.x,e.clientY-tapStart.y)<14){
     if(now-lastTap.time<320&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<36){
       lastTap.time=0
       if(end<rows.length||count!==defaultCount())$('#reset').click()
     }else lastTap={time:now,x:e.clientX,y:e.clientY}
   }
 }
 tapStart=null
 if(e&&touchPts.has(e.pointerId))touchPts.delete(e.pointerId)
 if(touchPts.size<2)pinch=null
 drag=null
 globalThis.deskTools?.finishShape()
 if(nextStock)choose(nextStock)
}
cv.onpointerup=endPointer
cv.onpointercancel=endPointer
cv.onlostpointercapture=endPointer
cv.onpointerleave=()=>{if(!touchPts.size&&!heldCursor){hover=null;draw()}}
cv.onwheel=e=>{
 e.preventDefault()
 const old=Math.min(count,rows.length),ratio=Math.min(e.offsetX/(width*(1-chartSpace)),1)
 count=Math.min(rows.length,400,Math.max(15,Math.round(old*(e.deltaY>0?1.16:.86))))
 if(projected?.rows===rows&&projected.mode===mode){
   end=market.zoomEnd(projected.slots,end,old,count,ratio)
 }else{
   end=Math.min(rows.length,Math.max(count,end+Math.round((count-old)*(1-ratio))))
 }
 globalThis.extendMinutes?.()
 draw()
}
// Keep the selected period in view without scrolling the chart or resetting a manual swipe.
{
 const bar=$('#timeBar'),group=$('#periods')
 let frame
 function revealPeriod(){
   if(frame||!matchMedia('(max-width:720px)').matches)return
   frame=requestAnimationFrame(()=>{
     frame=0
     const selected=group.querySelector('button.on:not([hidden])')
     if(!selected||!bar.clientWidth||!selected.getClientRects().length)return
     const r=selected.getBoundingClientRect(),bounds=bar.getBoundingClientRect()
     if(r.left<bounds.left-1)bar.scrollLeft+=r.left-bounds.left
     else if(r.right>bounds.right+1)bar.scrollLeft+=r.right-bounds.right
   })
 }
 new ResizeObserver(revealPeriod).observe(bar)
 if(globalThis.MutationObserver)new MutationObserver(revealPeriod).observe(group,{subtree:true,attributes:true,attributeFilter:['class','hidden']})
}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
 if(b.dataset.mode===mode&&!replay&&!document.body.classList.contains('trendMode')&&(end<rows.length||count!==defaultCount()))$('#reset').click()
 else setPeriod(b.dataset.mode)
})
$('#reset').onclick=()=>{focusedGap=null;clearGap.hidden=true;count=defaultCount();refresh()}
$('#settings').onclick=studyOptions
$('#cancel').onclick=()=>$('dialog').close()
$('form').onsubmit=applyStudies
$('#upload').onclick=()=>$('#file').click()
$('#file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 try{if(f.size>10000000)throw Error('文件超过 10 MB');let data=market.parseCSV(await f.text());const imported={name:f.name.replace(/\.csv$/i,'').slice(0,12),local:true,data};stocks.unshift(imported);choose(imported)}catch(err){alert(err.message)}finally{e.target.value=''}
}
refresh();new ResizeObserver(draw).observe(cv)

const draft=$('#sourceBox textarea'),initial=draft.value
let drafts={},editing='main'
function showPane(key){
 editing=key
 $('#pane').value=key
 draft.value=drafts[key]??(formulas[key]||(key==='main'?initial:examples.macd[1]))
 $('#error').textContent=''
 $('#clear').textContent='移除'+paneName(key)+'公式'
 $('#txt').value=''
 globalThis.formulaUI?.sync()
}
$('#formula').onclick=()=>{
 drafts={};showLibrary();entryName.value='';$('#libraryTip').textContent=''
 showPane(editing)
 pauseReplay()
 $('#editor').showModal()
 globalThis.formulaUI?.open()
}
$('#pane').onchange=()=>{drafts[editing]=draft.value;showPane(activePane())}
const extraExamples={
 "sarPrice":["main","PSAR:SAR(4,2,20);"],
 "sarFlip":["sub","TURNING:SARTURN(4,2,20);"],
 "liveMove":["sub","MOVE:DYNAINFO(14)*100;\nRANGEPC:DYNAINFO(13)*100;"],
 "watchRank":["sub","RANKX:HORCALC('自选股',103,1,2);\nTOTALX:BLOCKSETNUM('自选股');"],
 "equityFloat":["sub","EQUITYPC:FINANCE(36);\nFLOATYI:FINANCE(40)/100000000;"],
 "pivotLine":["main","PLOYLINE(H>=HHV(H,10),H),COLORYELLOW,LINETHICK2;"],
 "boardTest":["sub","MAINBOARD:INBLOCK('主板');\nGROWTH:INBLOCK('创业板');\nSTAR:INBLOCK('科创板');\nBEIJING:INBLOCK('北交所');"],
 "balanceTest":["sub","DEBT:FINANCE(9);\nLIQUID:FINANCE(11)/FINANCE(15);"],
 "periodBreak": [
  "main",
  "上周高:REF(HIGH#WEEK,1);\nMO:OPEN#MONTH;"
 ],
 "cashQuality": [
  "sub",
  "现金营收比:FINANCE(25)/FINANCE(20)*100;"
 ],
 "costWindow": [
  "sub",
  "近期:LWINNER(5,C)*100;\n远期:PWINNER(5,C)*100;"
 ],
 "orderFlow": [
  "sub",
  "MAIN:WD_MAINNET/10000;\nXL:WD_XLNET/10000;\nLARGE:WD_LNET/10000;"
 ],
 "moneyIndex": [
  "sub",
  "TYP:=(H+L+C)/3;\nMF:=TYP*V;\nPOS:=SUM(IF(TYP>REF(TYP,1),MF,0),14);\nNEG:=SUM(IF(TYP<REF(TYP,1),MF,0),14);\nMFI:100*POS/(POS+NEG);"
 ]
}
$('#moreSamples').onchange=e=>{
 const sample=extraExamples[e.target.value]
 e.target.value=''
 if(sample)useExample(sample)
}
for(const key of Object.keys(examples))$('#'+key).onclick=()=>useExample(examples[key])
function useExample(sample){
  drafts[editing]=draft.value
  const [target,src]=sample
  const pane=target==='sub'&&editing!=='main'?editing:target
  drafts[pane]=src
  showPane(pane)
}
$('#closeEditor').onclick=()=>$('#editor').close()
$('#clear').onclick=()=>{if(!globalThis.formulaUI||confirm('移除'+paneName(activePane())+'当前公式？指标库中的副本会保留。'))saveFormula('')}
$('#apply').onclick=()=>{
 try{
   const result=tdx(draft.value,rows)
   if(result.every(l=>!['signal','stick'].includes(l.kind)&&!l.values.some(Number.isFinite)))throw Error('没有有效值，请检查周期和数据长度')
   if(activePane()==='main'&&needsVolumePane(result)&&formulas.main!==draft.value){
     const slot=openStudySlot()
     if(!slot)throw Error('该柱状指标需要独立副图，请先腾出一个副图')
     $('#pane').value=slot
     editing=slot
   }
   saveFormula(draft.value)
 }catch(e){$('#error').textContent=e.message}
}

let library=[],libraryRevision=0
globalThis.lookupStudy=name=>library.find(item=>item.name.toUpperCase()===name)?.source
try{
 const items=JSON.parse(localStorage.getItem('wd7.library'))
 if(Array.isArray(items))library=items.filter(v=>typeof v?.name==='string'&&typeof v.source==='string'&&paneKeys.includes(v.pane))
}catch{}
const chooser=$('#catalog'),entryName=$('#entryName')
function showLibrary(index=-1){
 chooser.replaceChildren(new Option('我的指标库','-1'),...library.map((v,i)=>i18n.own(new Option(v.name,i))))
 chooser.value=String(index)
 $('#forgetEntry').disabled=index<0
 $('#loadEntry').disabled=index<0
 globalThis.formulaUI?.shelf()
}
function persistLibrary(items,index,message){
 try{localStorage.setItem('wd7.library',JSON.stringify(items))}
 catch{$('#error').textContent='浏览器存储不可用，未修改指标库';return}
 library=items;libraryRevision++;recalculate();draw();showLibrary(index);$('#libraryTip').textContent=message
}
chooser.onchange=()=>{
 const entry=library[+chooser.value]
 $('#forgetEntry').disabled=$('#loadEntry').disabled=!entry
 entryName.value=entry?.name||''
 $('#libraryTip').textContent=entry?'点击载入以编辑，或另取名称保存副本。':''
}
$('#loadEntry').onclick=()=>{
 const item=library[+chooser.value]
 if(!item)return
 drafts[editing]=draft.value
 const dest=item.pane==='main'?'main':editing==='main'?item.pane:editing
 drafts[dest]=item.source
 showPane(dest)
 $('#libraryTip').textContent='已载入草稿 · '+item.name
}
$('#saveEntry').onclick=()=>{
 $('#error').textContent=''
 const name=entryName.value.trim()
 if(!name){$('#error').textContent='请填写指标名称';return}
 try{tdx(draft.value,rows)}catch(e){$('#error').textContent=e.message;return}
 const copy=library.slice(),existing=library.findIndex(v=>v.name===name)
 if(existing>=0&&existing!==+chooser.value){$('#error').textContent='该名称已存在。请选择对应条目更新，或使用新名称。';return}
 if(existing>=0&&!confirm('更新指标库中的“'+name+'”？'))return
 const index=existing<0?copy.length:existing
 copy[index]={name,source:draft.value,pane:activePane()}
 persistLibrary(copy,index,'已保存 · '+name)
}
$('#forgetEntry').onclick=()=>{
 const index=+chooser.value
 if(!library[index]||!confirm('从指标库移除“'+library[index].name+'”？已应用的公式仍保留。'))return
 persistLibrary(library.filter((_,i)=>i!==index),-1,'已从库中删除')
 entryName.value=''
}
$('#exportFormula').onclick=()=>{
 const file=new Blob([draft.value],{type:'text/plain;charset=utf-8'})
 const a=document.createElement('a')
 a.href=URL.createObjectURL(file);a.download=(entryName.value.trim()||'WatchDesk')+'.txt'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}

function pauseReplay(){
 if(replay)clearInterval(replay.timer)
 if(replay)replay.timer=null
 $('#play').textContent='播放'
}
function seekReplay(value){
 if(!replay)return
 replay.position=Math.min(replay.all.length,Math.max(1,Math.round(value)))
 if(replay.practice)replay.practice.fills=replay.practice.fills.filter(t=>t.bar<=replay.position)
 $('#seek').value=replay.position
 $('#dateJump').value=replay.all[replay.position-1].date.slice(0,10)
 $('#playDate').textContent=replay.all[replay.position-1].date+'  ·  '+replay.position+' / '+replay.all.length
 $('#prevBar').disabled=replay.position<=1
 $('#nextBar').disabled=replay.position===replay.all.length
 if($('#nextBar').disabled)pauseReplay()
 refresh()
}
function runReplay(){
 if(!replay)return
 if(replay.timer){pauseReplay();return}
 if(replay.position===replay.all.length)seekReplay(1)
 $('#play').textContent='暂停'
 replay.timer=setInterval(()=>seekReplay(replay.position+1),Number($('#speed').value))
}
function startReplay(date){
 if(replay||!rows.length)return
 if(wanted){$('#formulaStatus').textContent='请等分钟数据加载完成后再开始回放';return}
 selection++
 globalThis.deskTools?.zoomBoard?.(null)
 replay={all:rows.map(r=>({...r})),position:0,timer:null,priorCount:count}
 document.body.classList.add('replaying')
 if(document.body.dataset)document.querySelector('section').scrollTop=0
 $('#playback').hidden=false
 $('#alertPopup').hidden=true
 $('#seek').max=rows.length
 $('#dateJump').min=rows[0].date.slice(0,10)
 $('#dateJump').max=rows.at(-1).date.slice(0,10)
 document.querySelectorAll('[data-mode]').forEach(b=>b.disabled=true)
 seekReplay(date?rows.findIndex(r=>r.date===date)+1:Math.max(1,end-Math.min(40,Math.ceil(end/4))))
}
$('#replay').onclick=()=>startReplay()
$('#dateJump').onchange=e=>{
 if(!replay||!e.target.value)return
 pauseReplay()
 const i=replay.all.findIndex(r=>r.date.slice(0,10)>=e.target.value)
 seekReplay(i<0?replay.all.length:i+1)
}
$('#seek').oninput=e=>{pauseReplay();seekReplay(+e.target.value)}
$('#prevBar').onclick=()=>{pauseReplay();seekReplay(replay.position-1)}
$('#nextBar').onclick=()=>{pauseReplay();seekReplay(replay.position+1)}
$('#play').onclick=runReplay
$('#speed').onchange=()=>{if(replay?.timer){pauseReplay();runReplay()}}
$('#stopReplay').onclick=()=>{
 pauseReplay()
 count=replay.priorCount
 replay=null
 document.body.classList.remove('replaying')
 $('#playback').hidden=true
 document.querySelectorAll('[data-mode]').forEach(b=>b.disabled=false)
 globalThis.deskTools?.resume()
 refresh()
 if(minuteMode())catchUp()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&replay)pauseReplay()})
