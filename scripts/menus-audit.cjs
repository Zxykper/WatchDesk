const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
try{
server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
const base='http://127.0.0.1:'+server.address().port
await Promise.all(['cn','us'].flatMap(market=>[[390,844],[1366,768]].map(async([width,height])=>{
 const page=await browser.newPage({viewport:{width,height}}),errors=[],where=market+' '+width
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 await page.route('**/history?*',r=>r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:'Sample',venue:'NASDAQ',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:120},(_,i)=>({date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:100+i%8,h:102+i%8,l:99+i%8,c:101+i%8,v:1e6}))}}))
 if(market==='us')await page.route('**/minutes?*',r=>{
   const start=Date.UTC(2025,6,3,13,30)/1000
   return r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),periods:[{start,end:start+210*60,session:'regular'}],data:[0,1,2,4].map(i=>({t:start+i*60,o:100,h:104,l:100,c:100+i,v:20}))}})
 })
 await page.addInitScript(()=>{for(const prefix of ['','cn:'])window.localStorage.setItem(prefix+'watchdesk.featureGuide.1.indicatorDialog','seen')})
 if(market==='us')await page.addInitScript(()=>localStorage.setItem('watchdesk.lang','en'))
 if(market==='cn')await page.addInitScript(()=>{
   const interval=window.setInterval
   window.setInterval=(fn,ms,...args)=>{
     if(ms===30000&&String(fn).includes('loadAuction'))window.testAuctionTimer=fn
     return interval(fn,ms,...args)
   }
 })
 await require('./acknowledge.cjs')(page)
 await page.goto(base+'/?market='+market)
 await page.click('#tourSkip')
 if(width<=720)await page.addStyleTag({content:'body dialog[open]{--safe-t:47px!important;--safe-b:34px!important;--safe-l:0px!important;--safe-r:0px!important}'})
 await page.waitForFunction(()=>stock.remote)
 await page.evaluate(()=>document.getElementById('learnAuto').checked=false)
 for(const id of ['chart','settings','featuresBtn','preferencesOpen','alarmBtn','journalOpen','cnMarket','formula','labOpen']){
   if(id!=='chart')await page.evaluate(id=>document.getElementById(id).click(),id)
   await page.waitForTimeout(170)
   const sizes=width>720?[721,1100,1366]:[320,390,720]
   for(const w of sizes){
     await page.setViewportSize({width:w,height})
     for(const theme of ['night','light','carbon']){
       const result=await page.evaluate(async theme=>{
         setAppearance({mode:theme==='light'?'light':'dark',darkTheme:theme})
         await new Promise(requestAnimationFrame)
         const d=document.querySelector('dialog[open]')
         const buttons=[...document.querySelectorAll('#periods button')].filter(b=>b.getClientRects().length)
         const rects=buttons.map(b=>b.getBoundingClientRect())
         const gaps=rects.slice(1).map((r,i)=>r.left-rects[i].left)
         const bar=document.querySelector('#timeBar').getBoundingClientRect()
         const active=buttons.find(b=>b.classList.contains('on'))?.getBoundingClientRect()
         if(d?.id==='indicatorDialog'){
           const center=s=>{const r=d.querySelector(s).getBoundingClientRect();return r.y+r.height/2}
           if(innerWidth<=720&&Math.abs(center('h3')-center('#hubClose'))>3)throw Error('indicator close button wrapped at '+innerWidth)
         }
         const box=d?.getBoundingClientRect()
         return {dialog:d?.id,safe:!box||innerWidth>720||box.top>=46&&box.bottom<=innerHeight-33,overflow:d?d.scrollWidth-d.clientWidth:0,
           modes:buttons.map(b=>b.dataset.mode||b.id).join(','),delta:Math.max(...gaps)-Math.min(...gaps),
           visible:active?.left>=bar.left-1&&active?.right<=bar.right+1}
       },theme)
       const tag=[market,id,w,theme,JSON.stringify(result)].join(' ')
       if(id!=='chart')assert.ok(result.dialog&&result.safe&&result.overflow<=1,tag)
       else if(w<=720){
         assert.equal(result.modes,'cnTrend,1,5,15,30,60,D,W,M',tag)
         assert.ok(result.delta<=1&&result.visible,tag)
       }
     }
   }
   await page.setViewportSize({width,height})
   if(id==='alarmBtn'&&width===390){
     await page.locator('#alarmTabs button').first().focus()
     await page.keyboard.press('End')
     await page.waitForFunction(()=>{
       const tabs=document.querySelector('#alarmTabs'),last=tabs.lastElementChild
       return last===document.activeElement&&last.getBoundingClientRect().right<=tabs.getBoundingClientRect().right+1&&last.offsetTop===tabs.firstElementChild.offsetTop
     })
     await page.keyboard.press('Home')
   }
   if(id==='chart'&&market==='cn'){
     const day='2026-12-31'
     await page.route('**/trend?*',r=>r.fulfill({json:{day,prev:10,points:[{x:0,price:10,volume:10,time:'09:30'},{x:120,price:10.2,volume:100,time:'11:30'}]}}))
     await page.route('**/tape?*',r=>r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),day,prev:10,fetched:Date.now(),rows:[
       {time:'09:30:01',price:10,lots:10,count:3,side:0},
       {time:'09:31:01',price:10.1,lots:300,count:8,side:1},
       {time:'11:30:00',price:10.2,lots:400,count:5,side:-1}]}}))
     await page.click('#cnTrend')
     await page.route('**/minuteFlow?*',r=>r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),day,rows:[{x:115,net:10,huge:11,small:1,medium:3,large:-1,time:'11:25'},{x:120,net:30,huge:11,small:1,medium:3,large:19,time:'11:30'}]}}))
     await page.click('#flowToggle')
     await page.waitForFunction(()=>document.querySelector('#flowLabel').innerText.includes('5m +20'))
     await page.selectOption('#minuteKind',{index:1})
     await page.waitForFunction(()=>document.querySelector('#flowLabel').innerText.includes('11:30 +11'))
     assert.ok(await page.locator('#intradayFunds').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
     await page.click('#tapeOpen')
     await page.waitForSelector('#tapeList button.tapeCols')
     const lines=page.locator('#tapeList button.tapeCols')
     assert.equal(await lines.count(),2)
     await page.click('#tapePresets button:first-child')
     assert.equal(await lines.count(),3)
     await page.selectOption('#tapeSide',{index:1})
     assert.equal(await lines.count(),1)
     assert.ok(await page.locator('#tapeDesk').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
     await lines.first().click()
     assert.match(await page.locator('#tapeStatus').innerText(),/09:31:01/)
     await page.click('#trendFive')
     await page.waitForFunction(()=>document.querySelector('#trendMessage').textContent.length>0)
     assert.ok(await page.isHidden('#intradayFunds'))
     assert.ok(await page.isHidden('#tapeOpen'))
     assert.ok(await page.isHidden('#tapeStatus'))
     await page.click('#trendK')
   }
   if(id==='chart'&&market==='us'){
     await page.click('#cnTrend')
     await page.waitForFunction(()=>document.querySelector('#trendReadout').textContent.includes('104.00'))
     assert.equal(await page.locator('#periods button.on').count(),1)
     assert.ok(await page.isVisible('#trendCanvas'))
     await page.locator('#trendCanvas').hover({position:{x:10,y:20}})
     await page.waitForFunction(()=>document.querySelector('#trendReadout').textContent.includes('09:30'))
     await page.click('#trendK')
     assert.ok(await page.isHidden('#trendPanel'))
     assert.ok(await page.isVisible('#studio'))
   }
   if(id==='settings'){
     await page.focus('#hubBrowse')
     await page.keyboard.press('ArrowRight')
     assert.equal(await page.evaluate(()=>document.activeElement.id),'hubCombos')
     await page.keyboard.press('Home')
     assert.equal(await page.evaluate(()=>document.activeElement.id),'hubBrowse')
     await page.locator('#hubCats button').last().click()
     await page.waitForSelector('#hubCats button.on[aria-pressed=true]')
     await page.locator('#hubCats button').first().click()
   }
   if(width===390&&process.env.WD_SHOTS)await page.screenshot({path:process.env.TEMP+'/wd46'+market+id+'.png',clip:{x:0,y:0,width:390,height:330}})
   await page.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()))
 }
 const preview=market==='cn'?'600009.SH':'AMD'
 await page.evaluate(n=>openName(n),preview)
 await page.waitForFunction(n=>stock.name===n,preview)
 const saved=()=>page.evaluate(()=>[savedNames.includes(stock.name),stocks.includes(stock),JSON.parse(localStorage.getItem('watchdesk.v2')||'[]').includes(stock.name)])
 assert.deepEqual(await saved(),[false,false,false])
 await page.click('#quoteStar')
 assert.deepEqual(await saved(),[true,true,true])
 await page.waitForFunction(()=>{
   const star=document.getElementById('quoteStar')
   if(innerWidth<=720&&getComputedStyle(star).fontSize!=='16px')return false
   return star.getBoundingClientRect().right<=document.getElementById('name').getBoundingClientRect().left&&getComputedStyle(star).color==='rgb(255, 202, 40)'
 })
 await page.click('#quoteStar')
 assert.deepEqual(await saved(),[false,false,false])
 assert.equal(await page.evaluate(()=>stock.name),preview)
 if(market==='cn'){
   await page.route('**/review?*',r=>r.fulfill({json:{rows:[],total:0,fetched:Date.now()}}))
   assert.deepEqual(await page.evaluate(()=>{
     const now=Date.now
     try{
       Date.now=()=>Date.parse('2027-01-01T04:00:00Z')
       const click=id=>document.getElementById(id).click()
       click('reviewOpen')
       document.getElementById('rvDay').value='2026-12-29'
       click('rvRefresh');click('rvCompare');click('rvClose')
       return ['rvDay','rvPrior'].map(id=>document.getElementById(id).value)
     }finally{Date.now=now}
   }),['2026-12-31','2026-12-30'])
 }
 if(market==='us')await page.route('**/overview?q=usRadar',r=>r.fulfill({json:{source:'Nasdaq',fetched:Date.now(),total:2,rows:[{id:'XYZ',price:10,change:8,volume:500},{id:'ABC',price:5,change:-3,volume:300}]}}))
 if(market==='us')for(const id of ['reviewOpen','pulseOpen','quickPeer']){
   await page.evaluate(id=>document.getElementById(id).click(),id)
   const panel=id==='pulseOpen'?'#marketRadar':'#marketLens'
   await page.waitForSelector(panel+'[open]')
   if(id==='pulseOpen'){
     const views=page.locator('#marketRadar nav').first().locator('button')
     await page.waitForSelector('#marketRadar .marketResult')
     const marketRows=page.locator('#marketRadar .marketResult')
     assert.equal(await marketRows.count(),2)
     await views.nth(3).click()
     const form=page.locator('#marketRadar .radarRule')
     const numbers=form.locator('input[type=number]')
     await numbers.first().fill('2.5')
     await numbers.last().fill('400')
     await form.locator('button').click()
     assert.equal(await marketRows.count(),1)
     const before=await page.evaluate(()=>stock.name)
     await page.locator('#marketRadar .radarStar').first().click()
     await page.waitForFunction(()=>savedNames.includes('XYZ'))
     assert.equal(await page.evaluate(()=>stock.name),before)
     await views.first().click()
     await page.locator('#marketRadar nav').nth(1).locator('button').nth(2).click()
     assert.match(await marketRows.first().innerText(),/ABC/)
     await views.nth(2).click()
     assert.equal(await marketRows.count(),1)
     assert.match(await marketRows.first().innerText(),/XYZ/)
     assert.match(await page.locator('#marketRadar section').innerText(),/5%/)
     await views.nth(1).click()
     const filters=page.locator('#marketRadar>div:nth-of-type(2) button')
     assert.equal(await filters.count(),5)
     await filters.nth(1).click()
     await page.locator('#marketRadar .radarTools select').selectOption({index:2})
     assert.match(await page.locator('#marketRadar section').innerText(),/分钟采样|samples ready/)
     await page.locator('#marketRadar .radarTools select').selectOption({index:0})
     await filters.nth(2).click()
     assert.equal(await filters.nth(2).getAttribute('aria-pressed'),'true')
   }
   if(id==='quickPeer')await page.waitForFunction(()=>document.querySelector('#marketLens section').innerText.includes('60 '))
   assert.ok(await page.locator(panel).evaluate(d=>d.scrollWidth<=d.clientWidth+1&&d.getBoundingClientRect().bottom<=innerHeight+1))
   await page.keyboard.press('Escape')
   await page.waitForSelector(panel,{state:'hidden'})
 }
 if(market==='us'){
   const history=page.locator('#marketRadar .radarHistory'),rows=page.locator('#marketRadar .marketResult')
   async function reopen(){
     await page.reload()
     await page.waitForFunction(()=>stock.remote)
     if(await page.locator('#tourSkip').isVisible())await page.click('#tourSkip')
     await page.evaluate(()=>document.getElementById('pulseOpen').click())
     await page.waitForSelector('#marketRadar .marketResult')
     await page.locator('#marketRadar nav').first().locator('button').nth(2).click()
   }
   await page.evaluate(()=>{
     const key='us:watchdesk.radar.v1',data=JSON.parse(window.localStorage.getItem(key))
     data.events[0].price=8
     data.events.push({...data.events[0],id:'OLD',time:Date.now()-8*86400000})
     window.localStorage.setItem(key,JSON.stringify(data))
   })
   await reopen()
   assert.equal(await page.evaluate(()=>JSON.parse(window.localStorage.getItem('us:watchdesk.radar.v1')).events.length),1)
   assert.equal(await rows.count(),1)
   assert.match(await rows.locator('.radarFollow').innerText(),/\+25\.00%/)
   await history.locator('select').last().selectOption({index:2})
   if(width<720)await page.setViewportSize({width:320,height})
   assert.ok(await history.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
   await history.locator('select').first().selectOption({index:1})
   await history.locator('select').nth(1).selectOption('10')
   assert.equal(await rows.count(),0)
   await history.locator('select').nth(1).selectOption('5')
   assert.equal(await rows.count(),1)
   page.once('dialog',d=>d.dismiss())
   await history.locator('button').click()
   assert.equal(await rows.count(),1)
   page.once('dialog',d=>d.accept())
   await history.locator('button').click()
   await reopen()
   assert.equal(await rows.count(),0)
 }
 if(market==='cn'){
   assert.equal(await page.locator('#labOpen + #quantOpen').count(),1)
   await page.evaluate(()=>document.getElementById('featuresBtn').click())
   const quantTile='#featureItems [data-target="quantOpen"]'
   await page.waitForSelector(quantTile)
   if(page.viewportSize().width<=720)assert.ok(await page.locator(quantTile).evaluate(el=>el.closest('.featureTile').offsetTop===document.querySelector('#featureItems .featureTile').offsetTop))
   for(const [q,target] of [['kpjz','wcMatrix'],['hangqingjiankangzhongxin','healthOpen'],['zhyytb','cloudOpen'],['crgcjh','reviewOpen']]){
     await page.fill('#featureQuery',q)
     assert.equal(await page.locator('#featureItems [data-target="'+target+'"]').count(),1,q)
   }
   for(const q of ['lhzx','lianghuazhongxin','jjhxc','dadanfenxi','tcfxb']){
     await page.fill('#featureQuery',q)
     assert.equal(await page.locator(quantTile).count(),1,q)
   }
   await page.click(quantTile)
   await page.waitForSelector('#quantDesk.qEmpty #quantResults button')
   assert.equal(await page.locator('#quantDesk .quantMain button').count(),1)
   assert.equal(await page.locator('#quantTabs button').evaluateAll(nodes=>new Set(nodes.map(n=>n.offsetTop)).size),1)
   await page.click('#quantClose')
   const time=Date.parse('2026-12-31T09:26:00+08:00')
   let after=false,requests=[]
   const name='002912.SZ',row={name,title:'样本',industry:'电子',price:10,change:10,streak:2,first:'09:30:00',breaks:1,floatValue:1e9,dayAmount:1e8,fund:5e7}
   await page.route('**/review?*',r=>{
     requests.push(new URL(r.request().url()).searchParams.get('q'))
     return r.fulfill({json:{rows:[row],total:1,fetched:time}})
   })
   await page.route('**/snapshot?*',r=>r.fulfill({json:[{name,time:after?time+360000:time,open:11,prev:10,price:after?12:11,shares:100000,amountWan:110}]}))
   await page.evaluate(time=>{
     window.realClock=Date.now;Date.now=()=>time
     document.getElementById('reviewOpen').click()
     document.querySelector('#auctionTab').click()
   },time)
   await page.waitForFunction(()=>document.querySelector('#rvBody').innerText.includes('09:26:00'))
   assert.ok(requests.includes('20261230'))
   if(width===390)await page.setViewportSize({width:320,height})
   await page.locator('.auctionConfig summary').first().click()
   await page.locator('.auctionForm input').first().fill('35')
   await page.locator('.auctionForm button').first().click()
   assert.ok(await page.locator('#reviewDesk').evaluate(el=>[el,el.querySelector('#rvBody')].every(n=>n.scrollWidth<=n.clientWidth+1)))
   after=true
   await page.evaluate(time=>{Date.now=()=>time+360000;return window.testAuctionTimer()},time)
   await page.waitForFunction(()=>document.querySelector('#rvBody').innerText.includes('+9.09%'))
   assert.match(await page.locator('#rvBody').innerText(),/09:26:00/)
   await page.locator('.auctionConfig summary').nth(1).click()
   await page.waitForFunction(()=>document.querySelectorAll('.auctionConfig')[1].innerText.includes('+9.09%'))
   await page.locator('#tierTab').click()
   await page.waitForSelector('#rvBody .auctionCard')
   const member={name,title:'样本',price:12,change:5,hits:2,days:3,turn:2}
   for(const path of ['strong','yesterday','concepts'])await page.route('**/'+path+'?*',r=>r.fulfill({json:{fetched:Date.now(),total:1,rows:[r.request().url().includes('q=list')?{title:'概念',group:'gn_sample',members:1,amount:300,change:2,leader:'样本'}:member]}}))
   await page.route('**/themeInfo?*',r=>r.fulfill({json:{rows:[{title:'示例',reason:'Test catalyst'}]}}))
   await page.evaluate(()=>document.getElementById('quantOpen').click())
   const checkQuant=async()=>assert.ok(await page.locator('#quantDesk').evaluate(el=>[el,...el.querySelectorAll('#quantTabs,.quantMain,#quantTools,#quantResults')].every(e=>e.scrollWidth<=e.clientWidth+1)))
   await page.waitForSelector('#quantResults .qCard')
   await checkQuant()
   await page.locator('#quantTools button').last().click()
   assert.ok(await page.locator('#quantTools input[type=number]').first().isDisabled())
   await page.click('#quantClose')
   await page.evaluate(()=>document.getElementById('quantOpen').click())
   assert.ok(await page.locator('#quantTools input[type=number]').first().isDisabled())
   await page.locator('#quantCoreTab').press('ArrowRight')
   assert.equal(await page.evaluate(()=>document.activeElement.id),'quantFlowTab')
   await page.keyboard.press('Enter')
   assert.equal(await page.getAttribute('#quantFlowTab','aria-selected'),'true')
   await page.waitForSelector('.qTapePlot')
   if(width<=720){
     const nativeSize=await page.addStyleTag({content:'.qTimes input[type=time]{min-width:180px!important}'})
     for(const w of [320,390,402,720]){
       await page.setViewportSize({width:w,height})
       await checkQuant()
       assert.ok(await page.locator('.quantMain').evaluate(el=>{
         el.scrollLeft=100
         const [a,sep,b]=Array.from(el.querySelectorAll('.qTimes>*'),n=>n.getBoundingClientRect())
         return !el.scrollLeft&&a.right<=sep.left&&sep.right<=b.left&&b.right<=el.getBoundingClientRect().right
       }),'time range fits '+w)
     }
     await nativeSize.evaluate(n=>n.remove())
     await page.setViewportSize({width,height})
   }
   if(width>720){
     for(const w of [721,1040,1366]){
       await page.setViewportSize({width:w,height:746})
       await checkQuant()
       assert.ok(await page.locator('#quantTools').evaluate(el=>{
         const [group,symbol]=[...el.querySelectorAll('select')].map(n=>n.getBoundingClientRect())
         return Math.abs(el.getBoundingClientRect().left-group.left)<1&&Math.abs(symbol.left-group.right-8)<1
       }),'aligned quant controls at '+w)
     }
     await page.setViewportSize({width,height})
   }
   await checkQuant()
   await page.locator('#quantTools input[type=checkbox]').check()
   await page.locator('#quantTools input[type=checkbox]').uncheck()
   await page.locator('#quantTools button').first().click()
   await page.waitForSelector('.qScan button')
   await page.locator('.qTapePlot').scrollIntoViewIfNeeded()
   const plot=await page.locator('.qTapePlot').boundingBox()
   await page.mouse.move(plot.x+5,plot.y+30);await page.mouse.down()
   await page.mouse.move(plot.x+plot.width/2,plot.y+30);await page.mouse.up()
   assert.notEqual(await page.locator('#quantResults input[type=time]').last().inputValue(),'15:00')
   await page.locator('#quantTabs button').last().click()
   await page.locator('.qGroups input').first().check()
   await page.locator('#quantTools button').first().click()
   await page.waitForSelector('#quantResults .qGrid:last-child .qCard:visible')
   await checkQuant()
   await page.click('#quantClose')
   for(const id of ['strongTab','yesterdayTab','conceptTab']){
     await page.click('#'+id)
     if(id==='conceptTab')await page.click('#rvBody summary')
     await page.waitForSelector('#rvBody .rvPick')
     await page.locator('.stockResearch summary').first().click()
     await page.locator('.stockResearch details summary').first().click()
     await page.getByText('Test catalyst').first().waitFor()
     assert.ok(await page.locator('#reviewDesk').evaluate(el=>[el,el.querySelector('#rvBody')].every(n=>n.scrollWidth<=n.clientWidth+1)))
   }
   await page.click('#fundRankTab')
   await page.waitForSelector('#rvBody .auctionCard strong')
   let poolChecks=0
   await page.route('**/review?q=20261230*',r=>r.fulfill({json:{rows:[row],total:++poolChecks===1?2:1,fetched:time}}))
   await page.route('**/broken?*',r=>r.fulfill({json:{rows:[],total:0}}))
   await page.route('**/flow?*',r=>r.fulfill({json:{rows:[{date:'2026-12-31',net:1234500},{date:'2027-01-04',net:9999999}]}}))
   await page.route('**/minuteFlow?*',r=>r.fulfill({json:{day:'2026-12-31',rows:[{net:1234500}]}}))
   await page.click('#smartTab')
   const box=page.locator('.planGrid article').first()
   await box.waitFor()
   assert.equal(poolChecks,2)
   assert.match(await box.innerText(),/123\.45|1\.23M CNY/)
   assert.ok(!(await box.innerText()).includes('9999999'))
   await box.locator('input').first().check()
   await box.locator('textarea').fill('PRIVATE-PLAN-NOTE')
   await page.click('#tierTab')
   await page.click('#smartTab')
   assert.equal(await page.inputValue('.planGrid textarea'),'PRIVATE-PLAN-NOTE')
   await page.click('#saveSmartPlan')
   await page.waitForSelector('#planArchive')
   await page.click('#planAI')
   await page.waitForSelector('#aiReviewPreview')
   const brief=await page.innerText('#aiReviewPreview')
   assert.ok(brief.includes('1234500')&&brief.includes('2027-01-04')&&!brief.includes('PRIVATE-PLAN-NOTE')&&!brief.includes('9999999'))
   assert.ok(await page.isHidden('#aiReviewBook'))
   const sent=[]
   await page.route('https://api.deepseek.com/**',r=>{
     sent.push(r.request().postDataJSON().messages)
     return r.fulfill({json:{choices:[{message:{content:JSON.stringify({answer:'Plan check',trend:'trend',volume:'volume',signals:'signals',position:'',limits:'limits'})}}]}})
   })
   await page.selectOption('#aiProvider','DeepSeek')
   await page.fill('#aiKey','mock-secret')
   assert.equal(sent.length,0)
   await page.click('#aiGenerate')
   await page.waitForSelector('#aiReportDialog[open] #aiReviewReport')
   assert.equal(sent.length,1)
   assert.equal(sent[0][1].content,await page.textContent('#aiReviewPreview'))
   assert.ok(!JSON.stringify(sent).includes('PRIVATE-PLAN-NOTE'))
   await page.click('#aiReportClose')

   await page.click('#aiClose')
   await page.click('#smartTab')
   await page.waitForSelector('.planGrid textarea')
   assert.equal(await page.inputValue('.planGrid textarea'),'PRIVATE-PLAN-NOTE')
   assert.ok(await page.locator('#reviewDesk').evaluate(el=>[el,el.querySelector('#rvBody')].every(n=>n.scrollWidth<=n.clientWidth+1)))
   await page.evaluate(time=>{Date.now=()=>time+7*3600000},time)
   await page.route('**/flow?*',r=>r.fulfill({status:502,json:{error:'offline'}}))
   await page.route('**/minuteFlow?*',r=>r.fulfill({json:{day:'2026-12-31',rows:[{x:240,time:'15:00',net:7654300}]}}))
   await page.click('#rvRefresh')
   await page.waitForFunction(()=>document.querySelector('.planGrid')?.innerText.includes('15:00'))
   assert.match(await page.innerText('.planGrid'),/765\.43|7\.65M CNY/)
   await page.evaluate(()=>{Date.now=window.realClock;document.getElementById('rvClose').click()})
   await page.addInitScript(()=>window.localStorage.setItem('watchdesk.lang','en'))
   await page.reload()
   await page.waitForFunction(()=>stock.remote)
   if(await page.locator('#tourSkip').isVisible())await page.click('#tourSkip')
   await page.evaluate(()=>{
     document.getElementById('reviewOpen').click()
     document.getElementById('auctionTab').click()
   })
   await page.locator('#rvActions select').selectOption('2026-12-31')
   await page.waitForFunction(()=>document.querySelector('#rvBody').innerText.includes('+9.09%'))
   assert.match(await page.locator('#rvBody').innerText(),/09:26:00/)
   assert.ok(await page.locator('#reviewDesk').evaluate(el=>[el,el.querySelector('#rvBody')].every(n=>n.scrollWidth<=n.clientWidth+1)))
 }
 console.log(where,'menus passed')
 await page.close()
 assert.deepEqual(errors,[])
})))
}finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
