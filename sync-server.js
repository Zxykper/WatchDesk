// Optional service. Run behind an HTTPS proxy with a persistent, private database.
'use strict'
const http=require('node:http')
const {DatabaseSync}=require('node:sqlite')
function sqlite(file){
 const db=new DatabaseSync(file)
 db.exec('PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS users(id BLOB PRIMARY KEY); CREATE TABLE IF NOT EXISTS copies(owner BLOB REFERENCES users(id) ON DELETE CASCADE, slot TEXT, rev INTEGER, stamp INTEGER, data TEXT, PRIMARY KEY(owner,slot))')
 db.exec('CREATE TABLE IF NOT EXISTS wd_email_accounts(email TEXT PRIMARY KEY,owner BLOB UNIQUE REFERENCES users(id) ON DELETE CASCADE,password TEXT NOT NULL)')
 db.exec('CREATE TABLE IF NOT EXISTS wd_google_accounts(email TEXT PRIMARY KEY REFERENCES wd_email_accounts(email) ON DELETE CASCADE,subject TEXT UNIQUE NOT NULL)')
 db.exec('CREATE TABLE IF NOT EXISTS wd_devices(digest TEXT PRIMARY KEY,email TEXT NOT NULL REFERENCES wd_email_accounts(email) ON DELETE CASCADE,expires INTEGER NOT NULL)')
 const query=sql=>db.prepare(sql)
 const add=query('INSERT OR IGNORE INTO users VALUES(?)')
 const drop=query('DELETE FROM users WHERE id=?')
 const read=query('SELECT rev, stamp, data FROM copies WHERE owner=? AND slot=?')
 const insert=query('INSERT OR IGNORE INTO copies VALUES(?,?,1,?,?)')
 const replace=query('UPDATE copies SET rev=rev+1, stamp=?, data=? WHERE owner=? AND slot=? AND rev=?')
 return {
   revisions:user=>query('SELECT slot,rev FROM copies WHERE owner=? ORDER BY slot').all(user),
   all:user=>query('SELECT slot,rev,stamp,data FROM copies WHERE owner=? ORDER BY slot').all(user),
   batch(user,rows,stamp){
     // Keep this synchronous: no other request may enter this SQLite transaction.
     db.exec('BEGIN IMMEDIATE')
     try{
       for(const {slot,rev,data} of rows){
         const result=rev?replace.run(stamp,data,user,slot,rev):insert.run(user,slot,stamp,data)
         if(!result.changes){db.exec('ROLLBACK');return false}
       }
       db.exec('COMMIT');return true
     }catch(e){db.exec('ROLLBACK');throw e}
   },
   saveDevice:query("INSERT INTO wd_devices VALUES(?,?,?)"),
   device:query("SELECT email,expires FROM wd_devices WHERE digest=? AND expires>?"),
   forget:query("DELETE FROM wd_devices WHERE digest=?"),
   forgetAll:query("DELETE FROM wd_devices WHERE email=?"),
   expire:query("DELETE FROM wd_devices WHERE expires<=?"),
   account:query("SELECT owner,password FROM wd_email_accounts WHERE email=?"),
   google:query("SELECT subject FROM wd_google_accounts WHERE email=?"),
   subject:query("SELECT 1 FROM wd_google_accounts WHERE subject=?"),
   link:query("INSERT OR IGNORE INTO wd_google_accounts(subject,email) SELECT ?,email FROM wd_email_accounts WHERE email=? AND password=?"),
   unlink:query("DELETE FROM wd_google_accounts WHERE email IN (SELECT email FROM wd_email_accounts WHERE email=? AND password=?)"),
   enroll:query("INSERT OR IGNORE INTO wd_email_accounts VALUES(?,?,?)"),
   reset:query("UPDATE wd_email_accounts SET password=? WHERE email=? AND password=?"),
   add,drop,read,insert,replace,close:()=>db.close(),ready:()=>db.prepare('SELECT 1').get()}
}

// A failed connection never falls back to an empty local database.
function postgres(connectionString){
 const {Pool}=require('pg')
 const pool=new Pool({connectionString,max:4,connectionTimeoutMillis:5000,idleTimeoutMillis:15000,statement_timeout:10000,query_timeout:15000})
 pool.on('error',()=>console.warn('Sync database connection interrupted'))
 let schema
 async function ready(){
   if(!schema)schema=pool.query(`
     -- The multi-statement query runs in one implicit transaction. Serialize cold starts.
     SELECT pg_advisory_xact_lock(1464091475, 1);
     CREATE TABLE IF NOT EXISTS wd_sync_users(id bytea PRIMARY KEY);
     CREATE TABLE IF NOT EXISTS wd_email_accounts(email text PRIMARY KEY,owner bytea UNIQUE REFERENCES wd_sync_users(id) ON DELETE CASCADE,password text NOT NULL);
     CREATE TABLE IF NOT EXISTS wd_google_accounts(email text PRIMARY KEY REFERENCES wd_email_accounts(email) ON DELETE CASCADE,subject text UNIQUE NOT NULL);
     CREATE TABLE IF NOT EXISTS wd_devices(digest text PRIMARY KEY,email text NOT NULL REFERENCES wd_email_accounts(email) ON DELETE CASCADE,expires bigint NOT NULL);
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
   async revisions(user){
     await ready()
     return (await pool.query('SELECT slot,rev FROM wd_sync_copies WHERE owner=$1 ORDER BY slot',[user])).rows
   },
   async all(user){
     await ready()
     return (await pool.query('SELECT slot,rev,stamp,data FROM wd_sync_copies WHERE owner=$1 ORDER BY slot',[user])).rows
   },
   async batch(user,rows,stamp){
     await ready()
     const client=await pool.connect()
     let broken=false
     try{
       await client.query('BEGIN')
       for(const {slot,rev,data} of rows){
         const result=rev
           ?await client.query('UPDATE wd_sync_copies SET rev=rev+1,stamp=$1,data=$2 WHERE owner=$3 AND slot=$4 AND rev=$5',[stamp,data,user,slot,rev])
           :await client.query('INSERT INTO wd_sync_copies VALUES($1,$2,1,$3,$4) ON CONFLICT DO NOTHING',[user,slot,stamp,data])
         if(!result.rowCount){await client.query('ROLLBACK');return false}
       }
       await client.query('COMMIT');return true
     }catch(e){
       try{await client.query('ROLLBACK')}catch{broken=true}
       throw e
     }finally{client.release(broken)}
   },
   saveDevice:statement("INSERT INTO wd_devices VALUES($1,$2,$3)"),
   device:statement("SELECT email,expires FROM wd_devices WHERE digest=$1 AND expires>$2"),
   forget:statement("DELETE FROM wd_devices WHERE digest=$1"),
   forgetAll:statement("DELETE FROM wd_devices WHERE email=$1"),
   expire:statement("DELETE FROM wd_devices WHERE expires<=$1"),
   account:statement("SELECT owner,password FROM wd_email_accounts WHERE email=$1"),
   google:statement("SELECT subject FROM wd_google_accounts WHERE email=$1"),
   subject:statement("SELECT 1 FROM wd_google_accounts WHERE subject=$1"),
   link:statement("INSERT INTO wd_google_accounts(subject,email) SELECT $1,email FROM wd_email_accounts WHERE email=$2 AND password=$3 ON CONFLICT DO NOTHING"),
   unlink:statement("DELETE FROM wd_google_accounts WHERE email IN (SELECT email FROM wd_email_accounts WHERE email=$1 AND password=$2)"),
   enroll:statement("INSERT INTO wd_email_accounts VALUES($1,$2,$3) ON CONFLICT DO NOTHING"),
   reset:statement("UPDATE wd_email_accounts SET password=$1 WHERE email=$2 AND password=$3"),
   add:statement('INSERT INTO wd_sync_users VALUES($1) ON CONFLICT DO NOTHING'),
   drop:statement('DELETE FROM wd_sync_users WHERE id=$1'),
   read:statement('SELECT rev, stamp, data FROM wd_sync_copies WHERE owner=$1 AND slot=$2'),
   insert:statement('INSERT INTO wd_sync_copies VALUES($1,$2,1,$3,$4) ON CONFLICT DO NOTHING'),
   replace:statement('UPDATE wd_sync_copies SET rev=rev+1,stamp=$1,data=$2 WHERE owner=$3 AND slot=$4 AND rev=$5'),
   close:()=>pool.end(),ready:async()=>{await ready();await pool.query('SELECT 1 FROM wd_sync_users LIMIT 1')}
 }
}
function createSyncServer({file,databaseUrl,origins,accountSecret=process.env.WATCHDESK_ACCOUNT_SECRET,mailer=require('./email-auth').mailTransport(process.env),googleOptions,now}){
 if((!file&&!databaseUrl)||!origins?.length)throw Error('Missing sync configuration')
 const allowed=new Set(origins.map(s=>{
   const u=new URL(s)
   if(u.origin!==s||!(u.protocol==='https:'||u.protocol==='http:'&&u.hostname==='127.0.0.1'))throw Error('Expected exact HTTPS or loopback origin')
   return s
 }))
 const db=databaseUrl?postgres(databaseUrl):sqlite(file)
 const google=require('./google-identity').googleIdentity({clientId:process.env.WATCHDESK_GOOGLE_CLIENT_ID,now,...googleOptions})
 const auth=require("./email-auth").accounts(db,{accountSecret,mailer,now})
 const {drop,read,insert,replace}=db
 const max=8*1024*1024
 let active=0
 const server=http.createServer({requestTimeout:30000,headersTimeout:10000},async(req,res)=>{
   const send=(code,value={})=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
   if(req.method==='GET'&&['/api/watchdesk-sync/google','/api/watchdesk-sync/google?en','/api/watchdesk-sync/google?inline','/api/watchdesk-sync/google?inline&en'].includes(req.url))return google.page(req,res)
   if(req.method==='GET'&&req.url==='/api/watchdesk-sync/health'&&(!req.headers.origin||allowed.has(req.headers.origin))){
     try{await db.ready();return send(200,{ok:true,mailConfigured:!!mailer,googleConfigured:google.enabled})}catch{return send(503)}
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
   const token=/^Bearer ([0-9a-f]{64})$/.exec(req.headers.authorization||'')?.[1]
   const limit=token?max:8192
   if(active>=8)return send(429)
   if(Number(req.headers['content-length'])>limit)return send(413)
   active++
   try{
     const chunks=[]
     let size=0
     for await(const chunk of req){
       if((size+=chunk.length)>limit)return send(413)
       chunks.push(chunk)
     }
     const body=JSON.parse(Buffer.concat(chunks).toString())
     const desktop=origin==='http://127.0.0.1:18765'
     const web=origin==='https://'+req.headers.host
     const cookie='__Host-wd-device'
     const saved=desktop?body.device:web?req.headers.cookie?.split(/;\s*/).find(c=>c.startsWith(cookie+'='))?.slice(cookie.length+1):null
     const device={origin,saved,remember:body.remember===true&&(desktop||web),set(value){
       if(web)res.setHeader('Set-Cookie',cookie+'='+value+'; Path=/; Max-Age='+(value?2592000:0)+'; HttpOnly; Secure; SameSite=Strict')
       return desktop?value:undefined
     }}
     if(body.action==='resume')return await auth.resume(device,send)
     if(body.action==='forget'){
       await auth.forget(saved)
       device.set('')
       return send(200,{ok:true})
     }
     if(['googleVerify','googleLogin','googleLink','googleUnlink'].includes(body.action))return await auth.googleAction(body,token,send,google,device)
     if(!token)return await auth.authenticate(body,send,device)
     const {action,slot,rev,data}=body
     if(action==='delete'&&auth.restored(token))return send(403,{error:'fresh_login'})
     const user=await auth.authorize(token,action)
     if(!user)return send(401)
     if(action==='logout')return send(200,{ok:true})
     if(action==='delete'){await drop.run(user);return send(200,{ok:true})}
     // Pre-1.7.3 clients reject unknown slots, even when they do not request them.
     const spot=body.spot===true
     const visible=row=>spot||!row.slot.startsWith('crypto:')
     const allowedSlot=s=>/^(cn|us)\/(watch|layout|paper[123])$/.test(s)||
       spot&&/^crypto:(binance|coinbase|kraken)\/(watch|layout|paper[123]-USD)$/.test(s)
     if(action==='pullAll'){
       const known=body.known
       if(known&&typeof known==='object'&&!Array.isArray(known)){
         const revisions=(await db.revisions(user)).filter(visible)
         if(revisions.length===Object.keys(known).length&&revisions.every(r=>known[r.slot]===r.rev))
           return send(200,{unchanged:true})
         if(body.delta===true){
           const all=(await db.all(user)).filter(visible)
           return send(200,{slots:all.map(r=>r.slot),rows:all.filter(r=>known[r.slot]!==r.rev)})
         }
       }
       return send(200,{rows:(await db.all(user)).filter(visible)})
     }
     if(action==='pushAll'){
       const rows=body.rows
       if(!Array.isArray(rows)||!rows.length||rows.length>(spot?25:10)||rows.some(r=>
         typeof r?.slot!=='string'||!allowedSlot(r.slot)||
         !Number.isSafeInteger(r.rev)||r.rev<0||r.rev>=2147483647||typeof r.data!=='string'||
         r.data.length<40||r.data.length%4||/[^A-Za-z0-9+/=]/.test(r.data)
       )||new Set(rows.map(r=>r.slot)).size!==rows.length)return send(400)
       // Order locks consistently across clients. A single stale slot aborts the batch.
       rows.sort((a,b)=>a.slot.localeCompare(b.slot))
       const stamp=Date.now()
       return await db.batch(user,rows,stamp)?send(200,{count:rows.length,stamp}):send(409)
     }
     if(typeof slot!=='string'||!allowedSlot(slot))return send(400)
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
 const {WATCHDESK_SYNC_DB:file,WATCHDESK_SYNC_ORIGINS:list,WATCHDESK_SYNC_PORT:port}=process.env
 createSyncServer({file,origins:list?.split(',').map(s=>s.trim())}).listen(Number(port||8877),'127.0.0.1')
}
