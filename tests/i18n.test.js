const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {translator,amount}=require('../src/i18n')
let dictionary
globalThis.i18n={start:value=>{dictionary=value}}
require('../src/i18n-en')
delete globalThis.i18n
const t=translator(dictionary)
const han=/[\u3400-\u9fff]/

test('combined conditions and multi-line notes are translated part by part',()=>{
 assert.doesNotMatch(t(require('../src/strategy').describe(require('../src/strategy').templates[0])),/[\u3400-\u9fff]/)
 assert.equal(t('日线截至 2025-12-17（纽约）\n已更新 · 获取于 2025-12-17 16:00 ET'),'Daily to 2025-12-17 (New York)\nUpdated · fetched 2025-12-17 16:00 ET')
})

test('short templates do not swallow the following segments',()=>{
 assert.equal(t('A 股复盘  ·  1 / 2'),'A-share review · 1 / 2')
 assert.equal(t('模拟交易日志  ·  1 / 3'),'Paper trade log · 1 / 3')
})

test('every translation keeps the placeholders of its source',()=>{
 for(const [source,target] of Object.entries(dictionary)){
   const holes=s=>[...new Set([...s.matchAll(/\{(\d+)!?\}/g)].map(m=>m[1]))].sort().join()
   assert.equal(holes(target),holes(source),source)
   assert(target.trim(),source)
 }
})
test('translations are English apart from formula names',()=>{
 const left=Object.values(dictionary).filter(s=>han.test(s.replace(/趋势\.快线|动态 · 选股|信号:|选股:|均线:/g,'')))
 assert.deepEqual(left,[])
})
test('static page text and labels are covered',()=>{
 for(const file of ['index.html','welcome.html']){
   const html=fs.readFileSync(path.join(__dirname,'../src',file),'utf8')
     .replace(/<(script|style|textarea|code|pre)\b[\s\S]*?<\/\1>/g,m=>m.match(/^<[^>]*>/)[0]).replace(/<[^>]*translate="no"[^>]*>[^<]*/g,'')
   const decode=s=>s.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&#10;','\n').replaceAll('&amp;','&')
   const found=[...html.matchAll(/>([^<]+)/g),...html.matchAll(/\b(?:title|placeholder|aria-label|label)="([^"]*)"/g)].map(m=>decode(m[1]))
   const missing=found.filter(s=>han.test(s)&&han.test(t(s).replace(/趋势\.快线|动态 · 选股|信号:|选股:|均线:/g,'')))
   assert.deepEqual(missing,[],file)
 }
})
test('templates translate inserted labels and join segments',()=>{
 assert.equal(t('命中 3 / 10 只 · 无法计算 2 只 · 点击代码切换图表'),'Matched 3 / 10 · 2 could not be calculated · click a symbol to change the chart')
 assert.equal(t('日线优先 东方财富 · 快照优先 腾讯'),'Daily first Eastmoney · snapshot first Tencent')
 assert.equal(t('5日'),'5D')
 assert.equal(t('  刷新 '),'  Refresh ')
})
test('stock names, user names, formulas and unknown text stay unchanged',()=>{
 for(const text of ['贵州茅台','平安银行 · 000001.SZ','东方财富','东方财富 · 300059.SZ','均线:MA(C,20);','今天很上涨，但是','AAPL 189.20'])assert.equal(t(text),text)
 assert.equal(t('删除「行情」？'),'Delete "行情"?')
 assert.equal(t('未知变量或符号 主力'),'Unknown variable or symbol 主力')
})
test('Chinese magnitudes are converted instead of relabelled',()=>{
 assert.deepEqual(['1.23亿','-3.5 万','2万亿','12.5亿元','300万股','+5000万'].map(amount),['123M','-35K','2T','1.25B CNY','3M sh','+50M'])
 assert.equal(amount('亿'),null)
 assert.equal(t('成交额 1.5 亿'),'Turnover 150M')
})
