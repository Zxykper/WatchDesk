const test=require('node:test')
const assert=require('node:assert/strict')
const cn=require('./china')
require('./market')
test('A share symbols keep leading zeros and only route to their own exchange',async()=>{
 for(const [input,id] of [['600519','600519.SH'],['sh600519','600519.SH'],['000001','000001.SZ'],['BJ.920001','920001.BJ'],['688981','688981.SH'],['300750','300750.SZ']])assert.equal(cn.code(input),id)
 for(const input of ['AAPL','SPY','000001.SH','600519.SZ','600519.US','600519&klt=1','00001',''])assert.equal(cn.code(input),'')
 for(const q of ['茅台','GZMT','600519.SH'])assert.equal(cn.search(q)[0].name,'600519.SH')
 assert.equal(cn.search('600000')[0].name,'600000.SH')
 for(const route of ['minutes','history','snapshot'])await assert.rejects(cn.api(route,'AAPL'))
})
test('Eastmoney normalizes volume and rejects a wrong symbol, bad bar or reversed dates',()=>{
 const raw={data:{code:'000001',name:'平安银行',klines:['2026-12-15,11,12,13,10,11','2026-12-16,12,12,12,10,12']}}
 const item=cn.daily('000001.SZ',raw)
 assert.deepEqual(item.data[0],{date:'2026-12-15',o:11,c:12,h:13,l:10,v:1100})
 assert.throws(()=>cn.daily('600519.SH',raw))
 raw.data.klines.reverse()
 assert.throws(()=>cn.daily(item.name,raw))
 raw.data.klines[0]='2026-12-14,1,2,1,1,1'
 assert.throws(()=>cn.daily(item.name,raw))
})
test('Chinese minutes bucket at session opens and exclude lunch without creating missing bars',()=>{
 const raw=['09:31','09:35','11:30','12:31','13:01','15:00'].map(t=>({day:'2026-12-16 '+t+':00',open:'1',close:'2',high:'2',low:'1',volume:'80'}))
 const snap=cn.minutes('600519.SH',raw)
 const bars=market.intraday(snap,60,false)
 assert.deepEqual(bars.map(r=>r.date.slice(11)),['09:30','10:30','13:00','14:00'])
 assert.equal(bars[0].v,160)
 assert.equal(market.intraday(snap,5,false).length,4)
 assert.throws(()=>cn.minutes('600519.SH',raw.reverse()))
})
test('snapshots only include requested instruments and use Beijing timestamps',()=>{
 const line='v_bj920001="62~纬达光电~920001~9.22~9.25'+'~'.repeat(26)+'20261216153202~";'
 assert.deepEqual(cn.quotes(['920001.BJ'],line),[{name:'920001.BJ',price:9.22,prev:9.25,time:Date.parse('2026-12-16T07:32:02Z')}])
 assert.deepEqual(cn.quotes(['000001.SZ'],line),[])
})
test('startup serves the market selector before loading any chart scripts',async t=>{
 const {server}=require('./server')
 server.listen(0,'127.0.0.1')
 await require('node:events').once(server,'listening')
 t.after(()=>server.close())
 const root='http://127.0.0.1:'+server.address().port
 for(const path of ['/','/index.html','/?market=x']){
   const html=await (await fetch(root+path)).text()
   assert.match(html,/选择看盘市场/)
   assert.doesNotMatch(html,/quotes\.js/)
 }
 for(const m of ['us','cn'])assert.match(await (await fetch(root+'/?market='+m)).text(),/switchMarket/)
 assert.equal((await fetch(root+'/api/cn/history?q=AAPL')).ok,false)
 assert.equal((await fetch(root+'/api/history?q=600519.SH')).ok,false)
})
