// Run before the stylesheet to avoid painting a dark shell on light startup.
;(()=>{
const clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/
const modes=['system','light','dark','schedule']
function normalize(input){
 const p=input&&typeof input==='object'?input:{}
 const mode=modes.includes(p.mode)?p.mode:p.theme==='light'?'light':['night','carbon'].includes(p.theme)?'dark':'system'
 const darkTheme=['night','carbon'].includes(p.darkTheme)?p.darkTheme:p.theme==='carbon'?'carbon':'night'
 const valid=typeof p.lightAt==='string'&&typeof p.darkAt==='string'&&clock.test(p.lightAt)&&clock.test(p.darkAt)&&p.lightAt!==p.darkAt
 return {mode,darkTheme,lightAt:valid?p.lightAt:'07:00',darkAt:valid?p.darkAt:'19:00'}
}
function resolve(pref,dark,now=new Date()){
 const {mode,darkTheme,lightAt,darkAt}=normalize(pref)
 if(mode==='system')return dark?darkTheme:'light'
 if(mode!=='schedule')return mode==='light'?'light':darkTheme
 const t=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0')
 const light=lightAt<darkAt?t>=lightAt&&t<darkAt:t>=lightAt||t<darkAt
 return light?'light':darkTheme
}
function valid(p){
 return !!p&&['light','night','carbon'].includes(p.theme)&&['up','down'].every(k=>/^#[0-9a-f]{6}$/i.test(p[k]))&&
   (p.mode==null||modes.includes(p.mode)&&['night','carbon'].includes(p.darkTheme)&&typeof p.lightAt==='string'&&typeof p.darkAt==='string'&&clock.test(p.lightAt)&&clock.test(p.darkAt)&&p.lightAt!==p.darkAt)
}
if(typeof document==='undefined'){module.exports={normalize,resolve,valid};return}
const media=window.matchMedia?.('(prefers-color-scheme: dark)')
const market=new URLSearchParams(location.search).get('market')
const key=(market==='cn'?'cn:':market==='crypto'?'crypto:'+window.spotVenue+':':'')+'wd7.appearance'
// Theme is device-wide. Rise/fall colors stay in each market's existing record.
const themeKey='watchdesk.theme.v1'
function shared(pref){
 try{
   const common=JSON.parse(window.localStorage.getItem(themeKey))
   if(modes.includes(common?.mode))return {...pref,...normalize(common)}
 }catch{}
 return pref
}
function saveTheme(pref){window.localStorage.setItem(themeKey,JSON.stringify(normalize(pref)))}
let saved
try{
 const raw=window.localStorage.getItem(key)
 saved=JSON.parse(raw)
 if(!raw&&window.localStorage.getItem((market==='cn'?'cn:':market==='crypto'?'crypto:'+window.spotVenue+':':'')+'watchdesk.v2')!==null)saved={theme:'night'}
 if(!raw&&market&&!saved&&window.deskPrivacy?.accepted){
   const options=normalize()
   const cn=market==='cn'
   window.localStorage.setItem(key,JSON.stringify({...options,theme:resolve(options,media?.matches??true),
     up:cn?'#fa7185':'#36cfb3',down:cn?'#36cfb3':'#fa7185'}))
 }
 if(market&&saved&&!window.localStorage.getItem(themeKey))saveTheme(saved)
}catch{}
saved=shared(saved)
const current=p=>resolve(p,media?.matches??true)
function shell(theme){
 const light=theme==='light',root=document.documentElement
 const bg=root.classList.contains('privacyPending')
   ?(light?'#dbe3ed':theme==='carbon'?'#0b0f16':'#080f1b')
   :light?'#f3f6fa':theme==='carbon'?'#19191c':'#121b29'
 root.dataset.theme=theme
 root.style.colorScheme=light?'light':'dark'
 root.style.backgroundColor=bg
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',bg)
 window.chrome?.webview?.postMessage?.(light?'watchdesk-theme:light':'watchdesk-theme:dark')
}
let timer,listener
function watch(pref,notify){
 clearTimeout(timer)
 listener=()=>notify(current(pref))
 if(pref.mode==='schedule'&&!document.hidden){
   // Align to the local minute, including after timezone and DST changes.
   timer=setTimeout(listener,60000-Date.now()%60000+20)
 }
}
const resume=()=>listener?.()
if(media?.addEventListener)media.addEventListener('change',resume)
else media?.addListener(resume)
document.addEventListener('visibilitychange',resume)
window.addEventListener('pageshow',resume)
window.addEventListener('focus',resume)
window.addEventListener('pagehide',()=>clearTimeout(timer))
window.deskAppearance={normalize,resolve,valid,current,shell,watch,saved,key,themeKey,shared,saveTheme}
shell(current(saved))
if(!market){
 const pref=normalize(saved)
 watch(pref,function update(theme){shell(theme);watch(pref,update)})
}
})()
