// Local Edge regression check. Isolated contexts and synthetic data, no account access.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
;(async()=>{
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
try{
server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
 const base='http://127.0.0.1:'+server.address().port
 for(const lang of ['zh','en'])for(const entry of ['/','/?market=cn','/?market=us']){
   const page=await browser.newPage({viewport:{width:entry==='/'?320:390,height:690},colorScheme:lang==='en'?'light':'dark',serviceWorkers:'block'})
   page.setDefaultTimeout(5500)
   const errors=[],calls=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.addInitScript(l=>window.localStorage.setItem('watchdesk.lang',l),lang)
   await page.route('**/api/**',r=>{calls.push(new URL(r.request().url()).pathname);return r.fulfill({json:[]})})
   await page.goto(base+entry)
   const check=async()=>{
     await page.waitForSelector('#privacyNotice[open]')
     assert.equal(await page.innerText('#privacyTitle'),lang==='en'?'Privacy Policy':'隐私政策')
     assert.equal(await page.locator('#privacyText h3').count(),10)
     const text=await page.innerText('#privacyText')
     assert.equal(/[\u3400-\u9fff]/.test(text),lang==='zh')
     assert.ok(text.includes('watchdesk.dev@gmail.com'))
     assert.ok(await page.evaluate(()=>{
       const d=document.querySelector('#privacyNotice'),a=document.querySelector('#privacyText'),b=document.querySelector('#privacyPrimary').getBoundingClientRect()
       return a.scrollHeight>a.clientHeight&&d.scrollWidth<=d.clientWidth+1&&b.bottom<=innerHeight&&b.top>0&&a.clientHeight>60
     }))
   }
   await check()
   if(process.env.WD_POLICY_SHOTS&&entry==='/?market=cn')await page.screenshot({path:process.env.WD_POLICY_SHOTS+'/'+lang+'.png'})
   await page.keyboard.press('Escape')
   await page.click('#privacySecondary')
   await page.keyboard.press('1')
   await check()
   assert.deepEqual(calls,[])
   assert.equal(await page.evaluate(()=>window.localStorage.getItem('watchdesk.privacy')),null)
   await page.setViewportSize({width:1366,height:768})
   await check()
   await Promise.all([page.waitForEvent('load'),page.click('#privacyPrimary')])
   assert.equal(await page.evaluate(()=>window.localStorage.getItem('watchdesk.privacy')),'1.0')
   if(entry==='/')await page.click('a[href*="market=us"]')
   await page.click('#tourSkip')
   if(entry==='/')await page.setViewportSize({width:390,height:844})
   await page.evaluate(()=>document.getElementById('preferencesOpen').click())
   await page.fill('#prefSearch',lang==='en'?'Privacy':'隐私')
   await page.click('#privacyOpen')
   await check()
   await page.click('#privacyPrimary')
   await page.click('#privacyOpen')
   page.once('dialog',d=>d.accept())
   await Promise.all([page.waitForEvent('load'),page.click('#privacySecondary')])
   await check()
   await page.evaluate(()=>window.localStorage.setItem('watchdesk.privacy','0.9'))
   await page.goto(base+'/?market=cn')
   await check()
   assert.deepEqual(errors,[])
   await page.close()
   console.log(lang,entry,'privacy OK')
 }
}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
