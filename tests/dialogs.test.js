const test=require('node:test'),assert=require('node:assert/strict')
const html=require('node:fs').readFileSync(require.resolve('../src/index.html'),'utf8')
test('all dialogs have accessible names and unique target IDs',()=>{
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1])
 const targets=new Set(ids)
 assert.equal(targets.size,ids.length)
 const dialogs=[...html.matchAll(/<dialog\b[^>]*>/g)]
 assert.ok(dialogs.length>=46)
 assert.match(html,/<dialog id="indicatorDialog"[^>]*>[\s\S]*?<div hidden id="combos"/)
 for(const [tag] of dialogs){
   const labelled=tag.match(/aria-labelledby="([^"]+)"/)
   if(labelled)for(const id of labelled[1].split(' '))assert.ok(targets.has(id),tag)
   else assert.match(tag,/aria-label="[^"]+"/)
 }
 for(const [button] of html.matchAll(/<button[^>]*>\s*[✕×]\s*<\/button>/g))assert.match(button,/aria-label="[^"]+"/)
})
