// Local Edge regression check. Isolated contexts and synthetic data, no account access.
// Walks every step of every tutorial in English and checks the text and the card layout.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {server}=require('../server')
const shots=process.env.SHOTS
;(async()=>{
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
try{
server.listen(0,'127.0.0.1');await require('events').once(server,'listening')
const problems=[],seen=new Set()
await Promise.all(['cn','us'].flatMap(market=>[1366,400].map(async width=>{
 const cn=market==='cn',page=await browser.newPage({viewport:{width,height:768}})
 page.setDefaultTimeout(5000)
 const where=market+' '+width+' '
 page.on('pageerror',e=>problems.push(where+e.message))
 await page.route('**/api/**',r=>r.fulfill({json:[]}))
 await page.route('**/history?*',r=>r.fulfill({json:{name:new URL(r.request().url()).searchParams.get('q'),title:cn?'贵州茅台':'Sample',venue:'NASDAQ',remote:true,status:'样本',fetched:Date.now(),data:Array.from({length:320},(_,i)=>({date:new Date(Date.UTC(2025,1,i+1)).toISOString().slice(0,10),turn:4,o:100+i%8,h:102+i%8,l:99+i%8,c:101+i%8,v:1e6}))}}))
 await page.addInitScript(()=>window.localStorage.setItem('watchdesk.lang','en'))
 await require('./acknowledge.cjs')(page)
 await page.goto('http://127.0.0.1:'+server.address().port+'/?market='+market)
 await page.click('#tourSkip')
 await page.waitForFunction(()=>stock.remote)
 // Phones hide this button, so it is clicked by script.
 await page.evaluate(()=>document.getElementById('guideOpen').click())
 await page.uncheck('#learnAuto')
 const ids=await page.locator('[data-lesson]').evaluateAll(nodes=>nodes.map(n=>n.dataset.lesson))
 let steps=0
 // Reports Chinese text, text wider than its box, and a card that leaves the window.
 const check=async(id,selector)=>{
   steps++
   // The card is placed again once the browser has laid out the translated text.
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
   const {issues,text}=await page.evaluate(selector=>{
     const card=document.querySelector(selector),box=card.getBoundingClientRect(),issues=[]
     const text=card.innerText.replace(/贵州茅台|均线/g,'')
     if(/[\u3400-\u9fff]/.test(text))issues.push('Chinese: '+text.split('\n').filter(t=>/[\u3400-\u9fff]/.test(t)).join(' | '))
     if(box.left<-1||box.top<-1||box.right>innerWidth+1||box.bottom>innerHeight+1)issues.push('outside window '+[box.left,box.top,box.right,box.bottom].map(Math.round))
     for(const el of [card,...card.querySelectorAll('*')]){
       if(!el.clientWidth||!el.innerText)continue
       if(el.scrollWidth>el.clientWidth+1||getComputedStyle(el).overflowY!=='visible'&&el.scrollHeight>el.clientHeight+1)issues.push('clipped '+(el.id||el.tagName))
     }
     const buttons=[...card.querySelectorAll('button')].filter(b=>b.offsetWidth).map(b=>b.getBoundingClientRect())
     buttons.forEach((a,i)=>buttons.slice(i+1).forEach(b=>{if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)issues.push('buttons overlap')}))
     for(const b of card.querySelectorAll('button')){
       const next=b.nextElementSibling
       if(b.offsetWidth&&next?.tagName==='BUTTON'&&next.offsetWidth&&getComputedStyle(b).borderRightWidth==='0px'){
         const range=document.createRange(),right=n=>{range.selectNodeContents(n);return range.getBoundingClientRect()}
         const a=right(b),c=right(next)
         if(a.top<c.bottom&&c.top<a.bottom&&c.left-a.right<6)issues.push('labels touch: '+b.innerText+' | '+next.innerText)
       }
     }
     return {issues,text}
   },selector)
   for(const issue of issues)problems.push(where+id+' step '+steps+': '+issue)
   if(shots&&width===1366&&!seen.has(text)){
     seen.add(text)
     await page.locator(selector).screenshot({path:shots+'/'+market+'-'+id+'-'+String(steps).padStart(3,'0')+'.png'})
   }
 }
 for(const id of ids){
   if(!await page.isVisible('#learn'))await page.evaluate(()=>document.getElementById('guideOpen').click())
   const target=page.locator('[data-lesson="'+id+'"]')
   while(!await target.isVisible()&&await page.isEnabled('#learnNext'))await page.evaluate(()=>document.getElementById('learnNext').click())
   await target.click()
   if(id.startsWith('try')){
     for(const label of [['MA5 上穿 MA20','样本自选组','运行选股'],['均线:MA(C,5);','主图','试算公式'],['模拟买入','100 股','核对预计金额']][+id.at(-1)]){
       await check(id,'#learn')
       await page.evaluate(label=>[...document.querySelectorAll('#tryContent button')].find(b=>i18n.source(b)===label).click(),label)
     }
     await check(id,'#learn')
     await page.click('#tryBack');continue
   }
   const [dialog,card,next]=id==='kgFromTour'?['#keyGuide','#keyGuide','#kgNext']:['#tour','#tourCard','#tourNext']
   await page.waitForSelector(dialog+'[open]')
   while(await page.isVisible(dialog)){
     await check(id,card)
     await page.click(next)
   }
   await page.evaluate(()=>{for(const d of [...document.querySelectorAll('dialog[open]')].reverse())d.close()})
 }
 console.log(where+ids.length+' lessons, '+steps+' steps')
 await page.close()
})))
for(const text of problems)console.log(text)
assert.equal(problems.length,0,problems.length+' problems')
console.log('English tutorials passed')
}finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})
