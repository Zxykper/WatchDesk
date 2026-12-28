// Local Edge regression check. Isolated contexts and synthetic data, no account access.
// Every sidebar panel drags out by its header with a mouse or a finger, and its buttons still work.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
// Four pages at a time keeps browser startup from eating into the per-page timeout.
const inTurns=async(cases,run)=>{for(let i=0;i<cases.length;i+=4)await Promise.all(cases.slice(i,i+4).map(run))}
;(async()=>{
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
try{
server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
const base='http://127.0.0.1:'+server.address().port,problems=[]
const heads={watch:'#watchModule>h3',cnBook:'#cnBook>summary',eventBox:'#eventBox>h3',ticket:'#ticket>.ptTicketTop'}
await Promise.all([false,true].map(async touch=>{
 const context=await browser.newContext({viewport:{width:1440,height:900},hasTouch:touch}),page=await context.newPage(),tag=touch?'touch ':'mouse '
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>problems.push(tag+e.message))
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 await page.route('**/history?*',r=>r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:'Sample',venue:'SH',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:320},(_,i)=>{const c=100+12*Math.sin(i/9);return {date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:c-1,h:c+2,l:c-2,c,v:1e6}})}}))
 await page.addInitScript(()=>localStorage.setItem('watchdesk.featureGuide.1.paperDock','seen'))
 await require('./acknowledge.cjs')(page)
 await page.goto(base+'/?market=cn')
 await page.click('#tourSkip')
 await page.waitForFunction(()=>stock.remote)
 const cdp=await context.newCDPSession(page)
 const send=(type,x,y)=>touch
   ?cdp.send('Input.dispatchTouchEvent',{type:{down:'touchStart',move:'touchMove',up:'touchEnd'}[type],touchPoints:type==='up'?[]:[{x,y}]})
   :type==='move'?page.mouse.move(x,y):page.mouse[type]()
 // A free spot on the header, away from its buttons and the sidebar's own resize edge.
 const spot=id=>page.evaluate(q=>{
   const h=document.querySelector(q),r=h.getBoundingClientRect()
   for(let x=r.left+24;x<r.right;x+=4){const n=document.elementFromPoint(x,r.top+r.height/2);if(n&&h.contains(n)&&!n.closest('button'))return [x,r.top+r.height/2]}
 },heads[id])
 const drag=async(from,to)=>{
   if(!touch)await page.mouse.move(...from)
   await send('down',...from)
   for(let i=1;i<=10;i++){await send('move',from[0]+(to[0]-from[0])*i/10,from[1]+(to[1]-from[1])*i/10);await page.waitForTimeout(16)}
   await send('up',...to);await page.waitForTimeout(200)
 }
 const where=id=>page.evaluate(q=>{const n=document.querySelector(q),w=n.closest('.wdWidget'),r=w?.getBoundingClientRect();return {at:w?'float':n.closest('#wdBottomDock')?'bottom':n.closest('#watchSidebar')?'right':'lost',x:r&&r.left+r.width/2,y:r&&r.top+18,busy:document.body.classList.contains('wdDragging')||!document.querySelector('#wdSnapPreview').hidden}},heads[id])
 const prepare=async id=>{
   await page.evaluate(id=>{
     deskWidgets.reset()
     if((id==='ticket')!==document.body.classList.contains('ptActive'))document.querySelector('#paperOpen').click()
     if(id==='ticket')document.querySelector('#ptTrade').click()
     else for(const q of ['#cnBook','#eventBox'])document.querySelector(q).hidden=false
   },id)
   await page.waitForTimeout(200)
 }
 for(const id of Object.keys(heads)){
   const expect=(name,ok,info)=>{if(!ok)problems.push(tag+id+' '+name+' '+JSON.stringify(info))}
   await prepare(id)
   let from=await spot(id)
   if(!from){problems.push(tag+id+' header not reachable');continue}
   await drag(from,[600,300])
   let s=await where(id)
   expect('drags out under the pointer',s.at==='float'&&Math.abs(s.x-600)<3&&Math.abs(s.y-300)<3&&!s.busy,s)
   await prepare(id);from=await spot(id)
   await drag(from,[600,845]);s=await where(id)
   expect('drags to the bottom',s.at==='bottom'&&!s.busy,s)
   await prepare(id);from=await spot(id)
   await drag(from,[from[0]+60,from[1]<400?from[1]+200:from[1]-150]);s=await where(id)
   expect('dropped on the sidebar goes home',s.at==='right'&&!s.busy,s)
   if(id==='watch'){
     await prepare(id);from=await spot(id)
     await drag(from,[from[0]+100,from[1]]);s=await where(id)
     expect('dropped at its own header height goes home',s.at==='right'&&!s.busy,s)
   }
   await prepare(id)
   await page.click(heads[id]+' .wdFloatBtn[data-float='+id+']');s=await where(id)
   expect('button still detaches',s.at==='float',s)
 }
 // A plain press on the order book header still folds it.
 await prepare('cnBook')
 const open=()=>page.evaluate(()=>document.querySelector('#cnBook').open),before=await open(),at=await spot('cnBook')
 // The browser swallows a tap that lands right after a swipe.
 if(touch)await page.waitForTimeout(2000)
 if(touch)await page.touchscreen.tap(...at);else await page.mouse.click(...at)
 if(await open()===before||(await where('cnBook')).at!=='right')problems.push(tag+'order book header no longer folds')
 await context.close()
}))
// Every height of the sidebar takes a panel back, and the preview matches where it lands.
await inTurns([['us','full'],['cn','full'],['us','alone'],['cn','alone'],['us','left'],['us','edge']],async([market,mode])=>{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),tag='snap '+market+' '+mode+' '
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>problems.push(tag+e.message))
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 await page.route('**/history?*',r=>r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:'Sample',venue:'X',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:320},(_,i)=>{const c=100+12*Math.sin(i/9);return {date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:c-1,h:c+2,l:c-2,c,v:1e6}})}}))
 await require('./acknowledge.cjs')(page)
 await page.goto(base+'/?market='+market);await page.click('#tourSkip');await page.waitForFunction(()=>stock.remote)
 if(mode==='left'){
   await page.evaluate(()=>{const n=document.querySelector('#deskDock');n.value='left';n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}))})
   if(!await page.evaluate(()=>document.body.classList.contains('dockLeft')&&document.querySelector('#watchSidebar').getBoundingClientRect().left===0))problems.push(tag+'sidebar did not move left')
 }
 const box=q=>page.evaluate(q=>{const n=document.querySelector(q),r=n.getBoundingClientRect();return n.hidden||!r.width?null:[r.left,r.top,r.right,r.bottom]},q)
 for(const place of ['same spot','top','middle','bottom']){
   await page.evaluate(mode=>{
     deskWidgets.reset()
     if(mode==='alone'||mode==='edge')for(const id of ['cnBook','eventBox'])deskWidgets.close(id)
     if(mode==='edge'){document.documentElement.style.setProperty('--side','360px');deskWidgets.float('watch')}
   },mode)
   await page.waitForTimeout(200)
   const head=await page.locator(mode==='edge'?'.wdWidget .wdWidgetHead':'#watchModule>h3').boundingBox(),side=mode==='edge'?[1080,48,1440,900]:await box('#watchSidebar')
   const from=[head.x+30,head.y+head.height/2],x=mode==='edge'?1420:side[0]+150
   const to=place==='same spot'&&mode!=='edge'?from:[x,{'same spot':200,top:side[1]+8,middle:450,bottom:side[3]-8}[place]]
   await page.mouse.move(...from);await page.mouse.down();await page.mouse.move(700,400,{steps:5});await page.mouse.move(...to,{steps:5});await page.waitForTimeout(80)
   const preview=await box('#wdSnapPreview');await page.mouse.up();await page.waitForTimeout(250)
   const landed=await box('#watchSidebar'),home=await page.evaluate(()=>!document.querySelector('#watchModule').closest('.wdWidget'))
   if(!home||!preview||!landed||preview.some((v,i)=>Math.abs(v-landed[i])>4))problems.push(tag+place+' '+JSON.stringify({home,preview,landed}))
 }
 await page.close()
})
// A window pressed against the edge docks from any grip, even with the sidebar hidden or empty.
await inTurns(['us','cn'].flatMap(m=>['open','empty','off','left'].map(s=>[m,s])),async([market,mode])=>{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),tag='push '+market+' '+mode+' '
 page.setDefaultTimeout(8000)
 page.on('pageerror',e=>problems.push(tag+e.message))
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 await page.route('**/history?*',r=>r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:'Sample',venue:'X',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:320},(_,i)=>{const c=100+12*Math.sin(i/9);return {date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:c-1,h:c+2,l:c-2,c,v:1e6}})}}))
 await require('./acknowledge.cjs')(page)
 await page.goto(base+'/?market='+market);await page.click('#tourSkip');await page.waitForFunction(()=>stock.remote)
 if(mode==='left'){
   await page.evaluate(()=>{const n=document.querySelector('#deskDock');n.value='left';n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}))})
   if(!await page.evaluate(()=>document.body.classList.contains('dockLeft')&&document.querySelector('#watchSidebar').getBoundingClientRect().left===0))problems.push(tag+'sidebar did not move left')
 }
 for(const id of ['watch','eventBox'])for(const grab of [.2,.45])for(const push of [true,false]){
   await page.evaluate(([id,mode])=>{
     deskWidgets.reset()
     if(document.body.classList.contains('sideOff'))document.querySelector('#sideToggle').click()
     if(mode==='empty'||mode==='left')for(const k of ['watch','cnBook','eventBox'])if(k!==id)deskWidgets.close(k)
     if(mode==='off')document.querySelector('#sideToggle').click()
     deskWidgets.float(id)
   },[id,mode])
   await page.waitForTimeout(150)
   const h=await page.locator('.wdWidget .wdWidgetHead').boundingBox(),x=h.x+h.width*grab,y=h.y+h.height/2
   const dx=push?(mode==='left'?-h.x-40:1440-h.x-h.width+40):500-h.x
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(Math.max(2,x+dx),300,{steps:8});await page.waitForTimeout(60)
   const read=q=>page.evaluate(q=>{const n=document.querySelector(q),r=n.getBoundingClientRect();return n.hidden||!r.width?null:[r.left,r.top,r.right,r.bottom]},q)
   const preview=await read('#wdSnapPreview');await page.mouse.up();await page.waitForTimeout(200)
   const landed=await read('#watchSidebar'),floating=await page.locator('.wdWidget').count()
   if(push?floating||!preview||!landed||preview.some((v,i)=>Math.abs(v-landed[i])>4):!floating)problems.push(tag+[id,grab,push?'edge':'chart'].join(' ')+' '+JSON.stringify({floating,preview,landed}))
 }
 await page.close()
})
// Panels pulled off a bottom tab dock anywhere the preview covers, up to its inner edge.
await inTurns(['us','cn'].flatMap(m=>['open','empty','off'].map(s=>[m,s])),async([market,mode])=>{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),tag='tab '+market+' '+mode+' '
 page.setDefaultTimeout(8000)
 page.on('pageerror',e=>problems.push(tag+e.message))
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 await page.route('**/history?*',r=>r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:'Sample',venue:'X',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:320},(_,i)=>{const c=100+12*Math.sin(i/9);return {date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:c-1,h:c+2,l:c-2,c,v:1e6}})}}))
 await page.addInitScript(()=>localStorage.setItem('watchdesk.featureGuide.1.paperDock','seen'))
 await require('./acknowledge.cjs')(page)
 await page.goto(base+'/?market='+market);await page.click('#tourSkip');await page.waitForFunction(()=>stock.remote)
 if(mode==='left'){
   await page.evaluate(()=>{const n=document.querySelector('#deskDock');n.value='left';n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}))})
   if(!await page.evaluate(()=>document.body.classList.contains('dockLeft')&&document.querySelector('#watchSidebar').getBoundingClientRect().left===0))problems.push(tag+'sidebar did not move left')
 }
 const read=q=>page.evaluate(q=>{const n=document.querySelector(q),r=n.getBoundingClientRect();return n.hidden||!r.width?null:[r.left,r.top,r.right,r.bottom]},q)
 const floating=()=>page.locator('.wdWidget').count()
 const same=(a,b)=>a&&b&&a.every((v,i)=>Math.abs(v-b[i])<=4)
 const prepare=(id,zone)=>page.evaluate(([id,mode,zone])=>{
   deskWidgets.reset()
   if(document.body.classList.contains('ptActive'))document.querySelector('#paperOpen').click()
   if(document.body.classList.contains('sideOff'))document.querySelector('#sideToggle').click()
   if(mode==='empty')for(const k of ['watch','cnBook','eventBox'])if(k!==id)deskWidgets.close(k)
   if(zone==='bottom')deskWidgets.dockTo(id,'bottom');else deskWidgets.float(id)
   if(mode==='off'&&!document.body.classList.contains('sideOff'))document.querySelector('#sideToggle').click()
 },[id,mode,zone]).then(()=>page.waitForTimeout(150))
 for(const id of ['watch','eventBox','ticket','alerts','miniK'])for(const [x,y] of [[1136,400],[1136,56],[1300,890]]){
   await prepare(id,'bottom')
   const t=await page.locator('.wdBottomTab[data-tab='+id+']').boundingBox()
   await page.mouse.move(t.x+t.width/2,t.y+t.height/2);await page.mouse.down();await page.mouse.move(700,400,{steps:4})
   if(await read('#wdSnapPreview'))problems.push(tag+id+' preview over the chart')
   await page.mouse.move(x,y,{steps:4});await page.waitForTimeout(40)
   const preview=await read('#wdSnapPreview');await page.mouse.up();await page.waitForTimeout(200)
   const landed=await read('#watchSidebar')
   if(await floating()||!same(preview,landed))problems.push(tag+[id,x,y].join(' ')+' '+JSON.stringify({preview,landed}))
 }
 // A moving window keeps its preview, and the dock, until the pointer leaves the shown area.
 for(const [x,docks] of [[1136,true],[1000,false]]){
   await prepare('watch','float')
   const h=await page.locator('.wdWidgetHead').boundingBox()
   await page.mouse.move(h.x+60,h.y+h.height/2);await page.mouse.down();await page.mouse.move(1430,400,{steps:4});await page.mouse.move(x,400,{steps:4});await page.waitForTimeout(40)
   const preview=await read('#wdSnapPreview');await page.mouse.up();await page.waitForTimeout(200)
   if(!!preview!==docks||!await floating()!==docks)problems.push(tag+'window back to '+x+' '+JSON.stringify(preview))
 }
 await page.close()
})
for(const text of problems)console.log(text)
assert.equal(problems.length,0,problems.length+' problems')
console.log('sidebar drag audit passed')
}finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})
