// Optional service. Run behind an HTTPS proxy with a persistent, private database.
'use strict'
const http=require('node:http')
const {createHash,timingSafeEqual}=require('node:crypto')
const {DatabaseSync}=require('node:sqlite')
const digest=value=>createHash('sha256').update(value).digest()
function sqlite(file){
 const db=new DatabaseSync(file)
 db.exec('PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS users(id BLOB PRIMARY KEY); CREATE TABLE IF NOT EXISTS copies(owner BLOB REFERENCES users(id) ON DELETE CASCADE, slot TEXT, rev INTEGER, stamp INTEGER, data TEXT, PRIMARY KEY(owner,slot))')
 const query=sql=>db.prepare(sql)
 const find=query('SELECT 1 FROM users WHERE id=?'),add=query('INSERT OR IGNORE INTO users VALUES(?)')
 const drop=query('DELETE FROM users WHERE id=?')
 const read=query('SELECT rev, stamp, data FROM copies WHERE owner=? AND slot=?')
 const insert=query('INSERT OR IGNORE INTO copies VALUES(?,?,1,?,?)')
 const replace=query('UPDATE copies SET rev=rev+1, stamp=?, data=? WHERE owner=? AND slot=? AND rev=?')
 return {find,add,drop,read,insert,replace,close:()=>db.close(),ready:()=>db.prepare('SELECT 1').get()}
}

// A failed connection never falls back to an empty local database.
function postgres(connectionString){
 const {Pool}=require('pg')
 const pool=new Pool({connectionString,max:4,connectionTimeoutMillis:5000,idleTimeoutMillis:15000,statement_timeout:10000,query_timeout:15000})
 pool.on('error',()=>console.warn('Sync database connection interrupted'))
 let schema
 async function ready(){
   if(!schema)schema=pool.query(`
     CREATE TABLE IF NOT EXISTS wd_sync_users(id bytea PRIMARY KEY);
     CREATE TABLE IF NOT EXISTS wd_sync_copies(
       owner bytea REFERENCES wd_sync_users(id) ON DELETE CASCADE,
       slot text,rev integer NOT NULL,stamp double precision NOT NULL,data text NOT NULL,
       PRIMARY KEY(owner,slot)
     )`).then(()=>true).catch(e=>{schema=null;throw e})
   await schema
 }
 const statement=sql=>({
   async get(...args){await ready();return (await pool.query(sql,args)).rows[0]},
   async run(...args){await ready();return {changes:(await pool.query(sql,args)).rowCount}}
 })
 return {
   find:statement('SELECT 1 FROM wd_sync_users WHERE id=$1'),
   add:statement('INSERT INTO wd_sync_users VALUES($1) ON CONFLICT DO NOTHING'),
   drop:statement('DELETE FROM wd_sync_users WHERE id=$1'),
   read:statement('SELECT rev, stamp, data FROM wd_sync_copies WHERE owner=$1 AND slot=$2'),
   insert:statement('INSERT INTO wd_sync_copies VALUES($1,$2,1,$3,$4) ON CONFLICT DO NOTHING'),
   replace:statement('UPDATE wd_sync_copies SET rev=rev+1,stamp=$1,data=$2 WHERE owner=$3 AND slot=$4 AND rev=$5'),
   close:()=>pool.end(),ready:async()=>{await ready();await pool.query('SELECT 1 FROM wd_sync_users LIMIT 1')}
 }
}
function createSyncServer({file,databaseUrl,invite,origins,inviteHash}){

 if((!file&&!databaseUrl)||(!(invite?.length>=24)&&!/^[a-f0-9]{64}$/.test(inviteHash||''))||!origins?.length)throw Error('Set WATCHDESK_SYNC_DB, WATCHDESK_SYNC_INVITE (24+ chars) and WATCHDESK_SYNC_ORIGINS')
 const expected=inviteHash?Buffer.from(inviteHash,'hex'):digest(invite)
 if(expected.length!==32)throw Error('Invalid invite configuration')
 const allowed=new Set(origins.map(s=>{
   const u=new URL(s)
   if(u.origin!==s||!(u.protocol==='https:'||u.protocol==='http:'&&u.hostname==='127.0.0.1'))throw Error('Expected exact HTTPS or loopback origin')
   return s
 }))
 const db=databaseUrl?postgres(databaseUrl):sqlite(file)
 const {find,add,drop,read,insert,replace}=db
 const max=8*1024*1024
 let active=0
 const server=http.createServer({requestTimeout:30000,headersTimeout:10000},async(req,res)=>{
   const send=(code,value={})=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
   if(req.method==='GET'&&req.url==='/api/watchdesk-sync/health'&&(!req.headers.origin||allowed.has(req.headers.origin))){
     try{await db.ready();return send(200,{ok:true})}catch{return send(503)}
   }
   const origin=req.headers.origin
   if(req.url!=='/api/watchdesk-sync'||!allowed.has(origin))return send(403)
   res.setHeader('Access-Control-Allow-Origin',origin)
   res.setHeader('Vary','Origin')
   if(req.method==='OPTIONS'){
     res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type, X-WatchDesk-Action')
     res.setHeader('Access-Control-Allow-Methods','POST')
     return send(204)
   }
   if(req.method!=='POST'||req.headers['x-watchdesk-action']!=='sync-v1'||req.headers['content-type']!=='application/json')return send(403)
   if(!/^Bearer [0-9a-f]{64}$/.test(req.headers.authorization||''))return send(401)
   if(active>=8)return send(429)
   if(Number(req.headers['content-length'])>max)return send(413)
   active++
   try{
     const chunks=[]
     let size=0
     for await(const chunk of req){
       if((size+=chunk.length)>max)return send(413)
       chunks.push(chunk)
     }
     const {action,code,slot,rev,data}=JSON.parse(Buffer.concat(chunks).toString())
     const user=digest(req.headers.authorization)
     if(action==='register'){
       if(typeof code!=='string'||!timingSafeEqual(digest(code),expected))return send(401)
       return send((await add.run(user)).changes?201:409,{ok:true})
     }
     if(!await find.get(user))return send(401)
     if(action==='login')return send(200,{ok:true})
     if(action==='delete'){await drop.run(user);return send(200,{ok:true})}
     if(typeof slot!=='string'||!/^(cn|us)\/(watch|layout|paper[123])$/.test(slot))return send(400)
     if(action==='pull')return send(200,await read.get(user,slot)||{rev:0})
     if(action!=='push'||!Number.isSafeInteger(rev)||rev<0||typeof data!=='string'||data.length<40||data.length%4||/[^A-Za-z0-9+/=]/.test(data))return send(400)
     const stamp=Date.now()
     const result=await (rev?replace.run(stamp,data,user,slot,rev):insert.run(user,slot,stamp,data))
     return result.changes?send(200,{rev:rev+1,stamp}):send(409)
   }catch(e){return send(e instanceof SyntaxError||e instanceof TypeError?400:503)}
   finally{active--}
 })
 server.once('close',()=>db.close())
 return server
}
module.exports={createSyncServer}
if(require.main===module){
 const {WATCHDESK_SYNC_DB:file,WATCHDESK_SYNC_INVITE:invite,WATCHDESK_SYNC_ORIGINS:list,WATCHDESK_SYNC_PORT:port}=process.env
 createSyncServer({file,invite,origins:list?.split(',').map(s=>s.trim())}).listen(Number(port||8877),'127.0.0.1')
}
