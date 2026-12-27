// Local Edge regression check. Isolated contexts and synthetic data, no account access.
// Unfolded phones held sideways: the sidebar and the bottom panel take turns, and larger windows keep both.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
const near=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<=12)
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
try{
server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
const base='http://127.0.0.1:'+server.address().port,problems=[]
const cases=['zh','en'].flatMap(lang=>[[951,537,lang],[951,620,lang]])
// Bound browser startup contention without relaxing the per-page timeout.
cases.push([1194,674,'zh'],[1366,600,'zh'])
for(let i=0;i<cases.length;i+=2)await Promise.all(cases.slice(i,i+2).map(async([width,height,lang])=>{
 const page=await browser.newPage({viewport:{width,height}}),tag=width+'x'+height+' '+lang+' '
 const turns=width<=1000
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>problems.push(tag+e.message))
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 await page.route('**/history?*',r=>r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:'Sample',venue:'NASDAQ',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:320},(_,i)=>{const c=100+12*Math.sin(i/9);return {date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:c-1,h:c+2,l:c-2,c,v:1e6}})}}))
 await page.addInitScript(lang=>{localStorage.setItem('watchdesk.featureGuide.1.paperDock','seen');localStorage.setItem('watchdesk.lang',lang)},lang)
 await require('./acknowledge.cjs')(page)
 await page.goto(base+'/?market=us')
 await page.click('#tourSkip')
 await page.waitForFunction(()=>stock.remote)
 await page.evaluate(()=>{formulas.main="A:MA(C,5);B:MA(C,20);DRAWTEXT(CROSS(A,B),L,'金叉');DRAWTEXT(CROSS(B,A),H,'死叉');";refresh()})
 const look=async(name,want)=>{
   await page.waitForTimeout(250)
   const s=await page.evaluate(()=>{
     const box=q=>document.querySelector(q).getBoundingClientRect(),studio=box('#studio')
     const shown=[...document.querySelectorAll('#pens button,#pens input')].filter(n=>n.getClientRects().length&&!n.closest('.penFlyout'))
     const section=document.querySelector('main>section')
     return {side:box('#watchSidebar').width>40,bottom:!!document.querySelector('#wdBottomDock:not([hidden],.isFolded),body.ptActive main>section>#paperDock:not(.ptFold)'),
       arrow:box('#sideToggle').width>0,chart:Math.round(studio.height),wide:Math.round(studio.width),toolbar:Math.round(box('#chartToolbar').height),saved:!!JSON.parse(localStorage.getItem('wd85')||'{}').sideOff,
       cut:shown.filter(n=>n.getBoundingClientRect().bottom>studio.bottom+1).map(n=>n.id||n.dataset.tool),extra:section.scrollHeight-section.clientHeight,
       wideToolbar:document.querySelector('#chartToolbar').scrollWidth-document.querySelector('#chartToolbar').clientWidth}
   })
   if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+tag.trim().replaceAll(' ','-')+'-'+name+'.png'})
   if(process.env.SHOTS)console.log(tag+name,JSON.stringify(s))
   const bad=[]
   for(const k in want)if(s[k]!==want[k])bad.push(k+'='+s[k])
   if(!s.arrow)bad.push('no sidebar arrow')
   if(turns&&s.cut.length)bad.push('cut tools '+s.cut)
   if(turns&&s.chart<(lang==='en'?180:200))bad.push('chart '+s.chart)
   if(s.extra>1||turns&&s.wideToolbar>1)bad.push('overflow '+s.extra+' '+s.wideToolbar)
   if(bad.length)problems.push(tag+name+': '+bad.join(', '))
 }
 await look('start',{side:true,bottom:false,saved:false})
 await page.evaluate(()=>deskWidgets.dockTo('eventBox','bottom'))
 await look('signals',{side:!turns,bottom:true,saved:false})
 if(turns){
   await page.click('#sideToggle');await look('sidebar',{side:true,bottom:false,saved:false})
   await page.click('.wdBottomTab');await look('tab',{side:false,bottom:true,saved:false})
   await page.click('#paperOpen');await look('paper',{side:true,bottom:false,saved:false})
   await page.click('.wdBottomTab[data-tab=paper]');await look('positions',{side:false,bottom:true,saved:false})
   await page.click('#sideToggle');await look('ticket',{side:true,bottom:false,saved:false})
   // A larger window gets both back.
   await page.setViewportSize({width:1366,height:900});await look('larger',{side:true,bottom:true,saved:false})
   await page.setViewportSize({width,height});await look('back',{side:false,bottom:true,saved:false})
   await page.click('#paperOpen')
   await page.evaluate(()=>deskWidgets.close('eventBox'));await look('closed',{side:true,bottom:false,saved:false})
   // Positions on their own, without other bottom panels.
   await page.click('#paperOpen');await page.click('#ptFold');await look('positions only',{side:false,bottom:true,saved:false})
   await page.click('#sideToggle');await look('ticket only',{side:true,bottom:false,saved:false})
   // Hiding the sidebar by hand is still remembered.
   await page.click('#sideToggle');await look('hidden by hand',{side:false,bottom:false,saved:true})
 }
 if(turns){
   // The snap preview reaches the screen edges and matches where the panel lands.
   await page.click('#sideToggle')
   const drop=async(name,x,y,zone,host)=>{
     await page.evaluate(()=>deskWidgets.float('eventBox'));await page.waitForTimeout(200)
     const head=await page.locator('.wdWidgetHead').first().boundingBox()
     await page.mouse.move(head.x+head.width*.35,head.y+head.height/2);await page.mouse.down();await page.mouse.move(x,y,{steps:8});await page.waitForTimeout(150)
     const read=q=>page.evaluate(q=>{const n=document.querySelector(q),r=n.getBoundingClientRect();return {zone:n.hidden?'':n.dataset.zone,box:[r.left,r.top,r.right,r.bottom]}},q)
     const preview=await read('#wdSnapPreview');await page.mouse.up();await page.waitForTimeout(250)
     const landed=await read(host)
     // The sidebar only leaves after the drop, so the bottom preview stops at its edge.
     if(zone==='bottom'&&!await page.evaluate(()=>document.body.classList.contains('widgetsSidebarEmpty')))landed.box[2]=preview.box[2]
     if(preview.zone!==zone||!near(preview.box,landed.box)||zone==='bottom'&&preview.box[2]>width-200)problems.push(tag+name+' '+JSON.stringify([preview,landed]))
   }
   await drop('snap bottom edge',400,height-4,'bottom','#wdBottomDock')
   await page.evaluate(()=>deskWidgets.dockTo('eventBox','right'));await page.waitForFunction(()=>!document.body.classList.contains('sideOff'));await page.waitForTimeout(150)
   await drop('snap bottom upper part',400,height-150,'bottom','#wdBottomDock')
   await page.evaluate(()=>deskWidgets.dockTo('eventBox','right'));await page.waitForFunction(()=>!document.body.classList.contains('sideOff'));await page.waitForTimeout(150)
   await drop('snap right top',width-40,70,'right','#watchSidebar')
   await page.evaluate(()=>{deskWidgets.float('eventBox');if(!document.body.classList.contains('ptActive'))document.querySelector('#paperOpen').click();const d=document.querySelector('#paperDock');if(d.classList.contains('ptFold'))document.querySelector('#ptFold').click()})
   await drop('snap right from a distance',width-140,220,'right','#watchSidebar')
   await page.evaluate(()=>{const d=document.querySelector('#paperDock');if(d.classList.contains('ptFold'))document.querySelector('#ptFold').click()})
   await drop('snap right over positions',width-6,height-100,'right','#watchSidebar')
   // Panel buttons work with positions open, and the sidebar never keeps an empty order tab.
   const expect=async(name,test)=>{await page.waitForTimeout(250);if(!await page.evaluate(test))problems.push(tag+name)}
   const press=act=>page.locator('.wdWidget[data-widget=ticket] [data-wact='+act+'],#wdBottomCtrls [data-wact='+act+']').last().click()
   await page.evaluate(()=>{deskWidgets.reset();deskWidgets.float('ticket')})
   await expect('order form floats inside the window',()=>document.querySelector('.wdWidget').getBoundingClientRect().bottom<=innerHeight)
   await page.evaluate(()=>{deskWidgets.reset();deskWidgets.float('eventBox')})
   await expect('floating window leaves the arrow free',()=>{const r=document.querySelector('#sideToggle').getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('#sideToggle')})
   await page.evaluate(()=>{deskWidgets.reset();deskWidgets.float('ticket')});await page.waitForTimeout(200)
   await press('dockBottom')
   await expect('order form at the bottom',()=>document.querySelector('#wdBottomDock #ticket')?.getClientRects().length)
   await page.click('#sideToggle')
   await expect('sidebar shows the watchlist',()=>document.querySelector('#watchModule').getClientRects().length&&!document.querySelector('#ptTabs').getClientRects().length)
   await page.click('.wdBottomTab[data-tab=ticket]');await press('dockRight')
   await expect('order form back on the right',()=>document.querySelector('#watchSidebar #ticket').getClientRects().length)
   // Nothing on the right means no arrow. Opening paper trading brings the order form back.
   await page.evaluate(()=>{deskWidgets.reset();if(document.body.classList.contains('ptActive'))document.querySelector('#paperOpen').click();for(const id of ['watch','eventBox'])deskWidgets.dockTo(id,'bottom')})
   await expect('arrow without a sidebar',()=>!document.querySelector('#sideToggle').getClientRects().length)
   await page.click('#paperOpen')
   await expect('order form after opening paper trading',()=>document.querySelector('#ticket').getClientRects().length&&document.querySelector('#sideToggle').getClientRects().length)
   // Only the order form is left on the right: no dead watchlist tab, and the arrow brings it back.
   await expect('no watchlist tab without a watchlist',()=>!document.querySelector('#ptTabs').getClientRects().length)
   await page.evaluate(()=>document.querySelector('#ptWatch').click())
   await expect('order form stays',()=>document.querySelector('#ticket').getClientRects().length&&document.querySelector('#sideToggle').getClientRects().length)
   await page.click('#sideToggle');await expect('order form folds away',()=>!document.querySelector('#ticket').getClientRects().length&&document.querySelector('#sideToggle').getClientRects().length)
   await page.click('#sideToggle');await expect('order form comes back',()=>document.querySelector('#ticket').getClientRects().length)
   // Closed positions return to their own panel, which must make room as well.
   await page.evaluate(()=>{deskWidgets.reset();if(!document.body.classList.contains('ptActive'))document.querySelector('#paperOpen').click();deskWidgets.dockTo('eventBox','bottom');deskWidgets.dockTo('paper','bottom');deskWidgets.close('paper')})
   await page.waitForTimeout(200)
   if(!await page.evaluate(()=>document.querySelector('#watchSidebar').getClientRects().length))await page.click('#sideToggle')
   await expect('arrow opens the sidebar with two bottom panels',()=>document.querySelector('#watchSidebar').getClientRects().length)
   // Moving a panel while paper trading is off keeps it in the page.
   for(const [id,from,to] of [['ticket','bottom','float'],['ticket','float','bottom'],['paper','float','right'],['paper','float','bottom']]){
     const move=zone=>page.evaluate(([id,zone])=>zone==='float'?deskWidgets.float(id):deskWidgets.dockTo(id,zone),[id,zone])
     await page.evaluate(()=>deskWidgets.reset());await move(from)
     await page.evaluate(()=>{if(document.body.classList.contains('ptActive'))document.querySelector('#paperOpen').click()});await page.waitForTimeout(100)
     await move(to);await expect(id+' '+from+' to '+to,()=>document.querySelector('#ptTrigger')&&document.querySelector('#ptTable'))
   }
   // Turning the phone upright uses the phone pages, turning it back restores the panels.
   await page.evaluate(()=>{for(const id of ['watch','eventBox','ticket'])deskWidgets.dockTo(id,'bottom')})
   await page.setViewportSize({width:669,height:825})
   await page.click('#mobileNav [data-mobtab=watch]')
   await expect('upright watchlist',()=>document.querySelector('#watchModule').getClientRects().length)
   await page.click('#mobileNav [data-mobtab=paper]')
   await expect('upright order form',()=>document.querySelector('#ticket').getClientRects().length)
   await page.setViewportSize({width,height})
   await expect('panels return',()=>document.querySelectorAll('#wdBottomDock :is(#watchModule,#eventBox,#ticket)').length===3)
 }
 await page.close()
}))
for(const text of problems)console.log(text)
assert.equal(problems.length,0,problems.length+' problems')
console.log('duo audit passed')
}finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})
