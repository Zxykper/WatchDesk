const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
   server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
   const base='http://127.0.0.1:'+server.address().port
   for(const lang of ['zh','en']){
     const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
     const errors=[],cloud=[]
     page.on('pageerror',e=>errors.push(e.message))
     page.setDefaultTimeout(5000)
     await page.addInitScript(l=>{
       window.localStorage.setItem('watchdesk.privacy','terms:1.0|privacy:2.2|disclaimer:1.0')
       window.localStorage.setItem('watchdesk.lang',l)
     },lang)
     await page.route('**/api/**',r=>{
       if(r.request().url().includes('watchdesk-sync'))cloud.push(1)
       return r.fulfill({json:[]})
     })
     await page.goto(base+'/?market=us')
     const shot=async(name,clip)=>{if(process.env.WD_ACCOUNT_SHOTS)await page.screenshot({path:process.env.WD_ACCOUNT_SHOTS+'/'+name+'-'+lang+'.png',clip})}
     await page.waitForSelector('#cloudContinue')
     assert.equal(await page.locator('#cloudGuest').count(),0)
     assert.ok(await page.isVisible('#cloudEmailContinue'))
     assert.ok(await page.isVisible('#cloudGoogle'))
     assert.equal(await page.isVisible('#cloudBackup'),false)
     assert.notEqual(await page.evaluate(()=>document.activeElement?.id),'cloudEmail')
     await shot('entry')
     await page.fill('#cloudEmail','test@example.test')
     await page.click('#cloudContinue')
     await page.click('#tourSkip')
     // The dialog close event saves this flag after the click returns.
     await page.waitForFunction(()=>window.localStorage.getItem('watchdesk.guide.1')==='seen')
     await page.reload()
     await page.waitForSelector('#cloudOpen')
     assert.equal(await page.isVisible('#cloudPanel'),false)
     await page.click('#cloudOpen')
     assert.ok(await page.isVisible('#cloudEmailContinue'))
     assert.equal(await page.isVisible('#cloudBackup'),false)
     assert.equal(await page.inputValue('#cloudEmail'),'')
     assert.notEqual(await page.evaluate(()=>document.activeElement?.id),'cloudEmail')
     await page.click('#cloudClose')
     await page.click('#preferencesOpen')
     const tab=page.locator('#prefNav button').nth(2)
     await page.locator('#prefMobMenu .prefMobRow').getByText(await tab.textContent(),{exact:true}).first().click()
     await page.click('#prefBackup')
     await page.waitForSelector('#backupSave')
     await page.click('#deskClose')
     await page.click('#prefClose')
     for(const width of [320,360,390,430,720]){
       await page.setViewportSize({width,height:844})
       const valid=await page.evaluate(lang=>{
         const el=id=>document.getElementById(id)
         for(const id of ['ticker','tickPrice','extended','qualityBtn'])el(id).hidden=false
         el('tickPrice').textContent='155.44'
         el('tickMove').textContent=lang==='zh'?'+0.02 (+0.01%) · 较 12-28 日收':'+0.02 (+0.01%) · vs Dec 28 close'
         el('tickTime').textContent=lang==='zh'?'常规 · 12-28 09:52:00 ET':'Regular session · 12-28 09:52:00 ET'
         return ['tickPrice','tickMove','tickTime','qualityBtn','extended'].every(id=>{
           const n=el(id),r=n.getBoundingClientRect()
           return r.width>0&&r.left>=0&&r.right<=innerWidth&&n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1
         })
       },lang)
       if(width===390)await shot('quote',{x:0,y:0,width,height:185})
       assert.ok(valid,lang+' '+width)
     }
     await page.goto(base+'/?market=cn')
     assert.equal(await page.isVisible('#cloudPanel'),false)
     assert.deepEqual(cloud,[])
     assert.deepEqual(errors,[])
     console.log(lang,'guest, backup and mobile quotes passed')
     await page.close()
   }
 }finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
