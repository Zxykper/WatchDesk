const {chromium}=require('playwright-core')
const {server}=require('../server')
const assert=require('node:assert/strict')
async function run(){
 const browser=await chromium.launch({channel:'msedge'})
 try{
   server.listen(0,'127.0.0.1')
   await require('node:events').once(server,'listening')
   for(const width of [320,390,720,721]){
     const p=await browser.newPage({viewport:{width,height:760},serviceWorkers:'block'})
     await require('./acknowledge.cjs')(p)
     await p.addInitScript(()=>{localStorage.setItem('watchdesk.guide.1','seen');Object.defineProperty(navigator,'standalone',{value:true})})
     let checks=0
     await p.route('**/api/**',r=>{
       if(r.request().url().endsWith('/api/version'))return r.fulfill({json:{version:++checks===1?require('../package.json').version:'9.99.99'}})
       return r.fulfill({json:[]})
     })
     await p.goto('http://127.0.0.1:'+server.address().port+'/?market='+(width%2?'cn':'us'))
     await p.waitForSelector('body.pwaStandalone')
     await p.evaluate(()=>{
       document.dispatchEvent(new Event('visibilitychange'))
       const draft=document.createElement('div')
       draft.id='testDraft';draft.contentEditable='true';draft.textContent='draft'
       document.body.append(draft);draft.focus()
     })
     await p.context().setOffline(true)
     await p.context().setOffline(false)
     await p.waitForSelector('#pwaUpdateBanner:not([hidden])',{timeout:5000})
     assert.equal(await p.innerText('#testDraft'),'draft')
     const rect=await p.locator('#pwaUpdateBanner').boundingBox()
     assert.ok(rect.x>=0&&rect.x+rect.width<=width)
     assert.equal(checks,2)
     await p.evaluate(()=>{
       document.querySelector('dialog[open]')?.close()
       document.querySelector('#cloudOpen').click()
       Object.defineProperty(visualViewport,'height',{configurable:true,value:390})
       visualViewport.dispatchEvent(new Event('resize'))
     })
     await p.waitForSelector('#cloudPanel[open]')
     if(width<=720){
       await p.waitForSelector('#cloudPanel[data-keyboard]',{timeout:3000})
       const box=await p.locator('#cloudPanel').boundingBox()
       assert.ok(box.y>=0&&box.y+box.height<=390,JSON.stringify(box))
       await p.evaluate(()=>{delete visualViewport.height;visualViewport.dispatchEvent(new Event('resize'))})
       await p.waitForSelector('#cloudPanel:not([data-keyboard])')
     }
     await p.close()
     console.log(width,'reconnect and keyboard passed')
   }
 }finally{await browser.close();server.closeAllConnections();server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
