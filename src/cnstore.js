const fs=require('node:fs'),path=require('node:path')
let DatabaseSync
try{({DatabaseSync}=require('node:sqlite'))}catch{throw Error('本地日线库需要 Node.js 22.13 或更新的 LTS 版本')}
const {deflateRawSync,inflateRawSync}=require('node:zlib')
function open(file){
 const db=new DatabaseSync(file)
 db.exec('PRAGMA busy_timeout=2500; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS daily(name TEXT PRIMARY KEY, fetched INTEGER, last TEXT, payload BLOB)')
 const save=db.prepare('INSERT INTO daily VALUES(?,?,?,?) ON CONFLICT(name) DO UPDATE SET fetched=excluded.fetched,last=excluded.last,payload=excluded.payload WHERE excluded.last>=daily.last AND excluded.fetched>=daily.fetched')
 const read=db.prepare('SELECT payload FROM daily WHERE name=?')
 const info=db.prepare('SELECT name,fetched,last,length(payload) AS bytes FROM daily')
 const remove=db.prepare('DELETE FROM daily WHERE name=? AND fetched=?')
 return {
   put(item){
     if(item.index||item.stale||!item.data.length)return
     return save.run(item.name,item.fetched,item.data.at(-1).date,deflateRawSync(JSON.stringify(item),{level:1})).changes===1
   },
   jsonBatch(names){
     const parts=[]
     for(const name of names){
       const row=read.get(name)
       if(row)parts.push(inflateRawSync(row.payload).toString())
     }
     return '['+parts.join(',')+']'
   },
   get(name){
     const row=read.get(name)
     return row?JSON.parse(inflateRawSync(row.payload)):null
   },
   list:()=>info.all(),
   remove:(name,fetched)=>remove.run(name,fetched).changes===1,
   close:()=>db.close()
 }
}
function merge(old,next){
 if(!old||old.name!==next.name)return next
 if(next.data.at(-1).date<old.data.at(-1).date)throw Error('返回日线早于本地记录')
 const dates=new Map(old.data.map(b=>[b.date,b]))
 for(const bar of next.data){
   const prior=dates.get(bar.date)
   // Preserve primary historical records when temporarily using a shorter backup.
   if(bar.vendor==='腾讯'&&prior&&!prior.vendor&&bar.date<next.data.at(-1).date)continue
   if(bar.vendor==='腾讯'&&prior&&Number.isFinite(prior.turn)&&bar.v===prior.v&&bar.c===prior.c)
     dates.set(bar.date,{...bar,turn:prior.turn})
   else dates.set(bar.date,bar)
 }
 const data=[...dates.values()].sort((a,b)=>a.date.localeCompare(b.date)).slice(-1250)
 const nextDates=new Set(next.data.map(b=>b.date))
 const restored=data.filter(b=>b.date>=next.data[0].date&&!nextDates.has(b.date)).length
 return {...next,data,restored}
}
let instance
function store(){
 if(!instance){
   const dir=process.env.WATCHDESK_DATA||path.join(__dirname,'..','private')
   fs.mkdirSync(dir,{recursive:true})
   instance=open(process.env.NODE_TEST_CONTEXT?':memory:':path.join(dir,'cn-daily.sqlite'))
 }
 return instance
}
module.exports={open,store,merge}
