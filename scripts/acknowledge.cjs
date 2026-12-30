// Existing-user fixture for isolated browser tests. privacy-audit exercises the actual first visit.
const prepared=new WeakSet()
module.exports=async page=>{
 if(prepared.has(page))return
 prepared.add(page)
 await page.addInitScript(()=>{
   if(location.hostname!=='127.0.0.1'&&location.hostname!=='localhost')return
   if(!window.localStorage.getItem('watchdesk.entryMode.v1'))window.localStorage.setItem('watchdesk.entryMode.v1','guest')
   window.localStorage.setItem('watchdesk.privacy','terms:1.0|privacy:2.0|disclaimer:1.0')
 })
}
