const test=require('node:test'),assert=require('node:assert/strict')
require('../src/tdx')
const {readCases,readTable,diagnose,samplePoints}=require('../src/editor')
const bars=[1,2,3].map((c,i)=>({date:'2026-01-0'+(i+1),c,o:c,h:c,l:c,v:100}))
const source='PX:C;AVG:MA(C,2);'
const parse=o=>readCases(Buffer.from(JSON.stringify([{name:'price',source,...o}])))[0]
const check=item=>diagnose(source,bars,item,'AAPL','D').comparison
test('date and output labels match independently of row and column order',()=>{
 const expected=readTable(Buffer.from('日期\tAVG\tPX\n20260103\t2.5\t3.00001\n2026/01/01\t0\t0'))
 const r=check(parse({expected}))
 assert.deepEqual([r.matched,r.different,r.missing],[2,1,1])
 assert.deepEqual(r.details.map(p=>p.actual),[null,1])
})
test('symbol and period mismatches never pass and null warmups are not exported',()=>{
 const expected=samplePoints(tdx(source,bars),bars)
 assert.equal(expected.length,5)
 assert.equal(check(parse({expected})).matched,5)
 for(const meta of [{symbol:'MSFT'},{period:'W'}])assert.equal(check(parse({expected,...meta})).missing,5)
})
test('invalid or ambiguous tables and packs fail before import',()=>{
 for(const text of ['日期,X,X\n20260101,1,2','date,X\n20260101,1\n20260101,2','date,X\n20260101,--','date,X\n20260101,1%'])assert.throws(()=>readTable(Buffer.from(text)))
 for(const data of [{expected:[]},{tolerance:-1},{source:''},{expected:[{date:'20260101',label:'X',value:null}]}])assert.throws(()=>parse(data))
})
test('versioned fixture library can load as a single pack',()=>{
 const cases=readCases(require('node:fs').readFileSync('tests/fixtures/tdx-cases.json'))
 assert.equal(cases.length,18)
})
