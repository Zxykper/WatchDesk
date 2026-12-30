const assert=require('node:assert/strict')
module.exports=async function check(page,mobile){
 async function sizes(selector){
   const size=page.viewportSize()
   const original=await page.evaluate(()=>document.body.dataset.theme)
   for(const theme of ['light','night','carbon']){
     await page.evaluate(t=>document.body.dataset.theme=t,theme)
     for(const width of mobile?[320,390,720]:[721,1100,1366]){
       await page.setViewportSize({width,height:650})
       assert.ok(await page.locator(selector).evaluate(d=>[d,...d.querySelectorAll('.drawPrefs,.inboxSummary')].every(b=>b.scrollWidth<=b.clientWidth+1)),selector+' '+theme+' '+width)
     }
   }
   await page.evaluate(t=>document.body.dataset.theme=t,original)
   await page.setViewportSize(size)
 }
 await page.evaluate(()=>document.querySelector('#objects').click())
 await sizes('#objectManager')
 await page.check('#shareLines')
 await page.selectOption('#chartSpace','20')
 assert.ok(await page.evaluate(()=>chartSpace===.2&&objectManager.scrollWidth<=objectManager.clientWidth+1))
 await page.click('#objectClose')
 await page.evaluate(()=>document.querySelector('[data-tool=flat]').click())
 const [x,y]=await page.evaluate(()=>{
   const r=cv.getBoundingClientRect()
   return [r.left+r.width*.36,r.top+r.height*.31]
 })
 if(mobile){
   const cdp=await page.context().newCDPSession(page)
   const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
   await touch('touchStart',[{x,y}])
   await touch('touchMove',[{x:x+34,y:y+18}])
   assert.ok(await page.evaluate(()=>!!precisionTouch&&!!deskTools.drawingTool))
   await touch('touchEnd',[])
 }else await page.mouse.click(x,y)
 assert.ok(await page.evaluate(()=>!deskTools.drawingTool&&!!localStorage.getItem('wd5.drawings')))
 await page.evaluate(()=>{
   document.querySelector('#undoLine').click()
   document.querySelector('#redoLine').click()
   document.querySelector('[data-mode=W]').click()
 })
 await page.waitForFunction(()=>mode==='W')
 const cross=await page.evaluate(()=>{
   const orig=CanvasRenderingContext2D.prototype.setLineDash
   let dashed=0
   CanvasRenderingContext2D.prototype.setLineDash=function(d){
     if(d.join() === '4,3')dashed++
     return orig.call(this,d)
   }
   try{
     draw()
     const on=dashed
     dashed=0
     document.querySelector('#shareLines').click()
     draw()
     return [on,dashed]
   }finally{CanvasRenderingContext2D.prototype.setLineDash=orig}
 })
 assert.ok(cross[0]>cross[1],JSON.stringify(cross))
 await page.evaluate(()=>deskTools.riskAlert(stock.name,'Fixture'))
 await page.click('#alertPopup .openMessage')
 await page.waitForSelector('#historyList .unreadMessage')
 assert.ok(await page.evaluate(()=>alarmDialog.scrollWidth<=alarmDialog.clientWidth+1))
 await sizes('#alarmDialog')
 await page.locator('.inboxSummary button').first().click()
 assert.equal(await page.locator('.unreadMessage').count(),0)
 await page.click('#closeAlarm')
 const download=page.waitForEvent('download')
 await page.evaluate(()=>document.querySelector('#saveRuntime').click())
 const json=JSON.parse(require('node:fs').readFileSync(await (await download).path(),'utf8'))
 assert.ok(json.samples.length&&!JSON.stringify(json).includes('Fixture'))
}
