import {developer} from './developer.js'
import {identity} from './players.js'
export const source='https://reflect-hard-copy-vylo.coiledhazel17.chatgpt.site'
export const target='https://reflect-staging.abdelrahman72009.workers.dev'
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)))
const hash=async key=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))))
const reply=(body,status=200,headers={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}})
const fail=(error='Invalid or expired transfer. Generate a fresh code.',status=400)=>reply({error},status)
const allowed=/^reflect\.(visitor\.v1|layout\.v1|skin\.(onyx|rime|mulk|ozen)|musicVolume|fps|shake|music|effects|buzz|large|lefty|difficulty|arena|wallBest)$/
function settings(data){
 return Object.fromEntries(Object.entries(data??{}).filter(([k,v])=>allowed.test(k)&&typeof v==='string'))
}
async function input(req,origin,limit){
 if(req.method!=='POST'||req.headers.get('Origin')!==origin||!req.headers.get('Content-Type')?.startsWith('application/json'))return
 if(Number(req.headers.get('content-length'))>limit)return
 const raw=await req.text()
 if(raw.length<=limit)return JSON.parse(raw)
}
async function snapshot(db,account){
 if(!account)return null
 const card=await db.prepare('SELECT slot,name,kit,elo,rated,victories,alias FROM players WHERE account=?').bind(account).first()
 if(!card)return null
 const rows=await db.prepare('SELECT mode,id,played,place,rival,scored,conceded,best,perfects,pool,delta,walkover FROM results WHERE account=? ORDER BY rowid').bind(account).all()
 return {card,rows:rows.results}
}
const codePattern=/^[0-9a-f]{32}$/
// Keep the pending device save unreadable without the one-time code.
async function ticketKey(code){
 const raw=Uint8Array.from(code.match(/../g),pair=>parseInt(pair,16))
 return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])
}
async function seal(code,value){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const data=new TextEncoder().encode(JSON.stringify(value))
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},await ticketKey(code),data)
 let bytes=''
 for(const n of new Uint8Array(encrypted))bytes+=String.fromCharCode(n)
 return btoa(String.fromCharCode(...iv)+bytes)
}
async function unseal(code,value){
 const bytes=Uint8Array.from(atob(value),ch=>ch.charCodeAt(0))
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},await ticketKey(code),bytes.slice(12))
 return JSON.parse(new TextDecoder().decode(data))
}
export async function original(req,env){
 try{
  const url=new URL(req.url)
  if(url.origin!==source)return fail()
  const db=env.DB
  if(url.pathname==='/api/move/redeem'){
   const data=await input(req,null,256)
   if(!data||typeof data.code!=='string'||!codePattern.test(data.code))return fail()
   const row=await db.prepare('DELETE FROM move_tickets WHERE digest=? AND expires>? RETURNING payload').bind(await hash(data.code),Date.now()).first()
   if(!row)return fail()
   const {account,guest,dev,local}=await unseal(data.code,row.payload)
   return reply({profile:await snapshot(db,account),rank:await snapshot(db,guest),dev,local})
  }
  const data=await input(req,source,48000)
  if(!data||url.pathname!=='/api/move/start')return fail()
  const account=identity(req)
  const token=req.headers.get('X-Reflect-Guest')
  const guest=token&&/^[a-f0-9]{64}$/.test(token)?'guest-rank:'+await hash(token):null
  const check=await developer(env,req,{op:'read'})
  const dev=check.status===200?check.body:null
  if(!dev&&data.expectDev)return fail('Developer verification failed. Reopen the original device.')
  if(!dev&&env.ENABLE_PLAYER_MOVES!=='yes')return fail('Developer pilot only. Player transfers are not open yet.',403)
  const local=settings(data.local)
  if(!account&&!guest&&!dev&&!local['reflect.visitor.v1'])return fail('No profile found. Play a game on the original device first.')
  if(data.signed&&!account)return fail('Please sign in again on the original device.')
  const code=random().slice(0,32),now=Date.now()
  await db.batch([db.prepare('DELETE FROM move_tickets WHERE expires<=? OR (owner=1 AND ?=1)').bind(now,dev?1:0),
    db.prepare('INSERT INTO move_tickets(digest,expires,payload,owner) VALUES(?,?,?,?)').bind(await hash(code),now+600000,await seal(code,{account,guest,dev,local}),dev?1:0)])
  return reply({code,developer:!!dev})
 }catch{return fail('Transfer service unavailable. Your original profile is unchanged.',503)}
}

const cookie='__Host-reflect'
export async function session(req,db){
 const token=req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-reflect=([0-9a-f]{64})(?:;|$)/)?.[1]
 if(!token)return {}
 const result=await db.prepare('SELECT account FROM moved_profiles WHERE session_digest=?').bind(await hash(token)).first()
 return result?{account:result.account}:{}
}
export async function accept(req,env,send=fetch){
 try{
  if(new URL(req.url).origin!==target)return fail()
  const data=await input(req,target,256)
  if(!data||typeof data.code!=='string'||!codePattern.test(data.code))return fail()
  const db=env.DB
  if((await session(req,db)).account)return fail('This browser already has a linked player.',409)
  const remote=await send(source+'/api/move/redeem',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:data.code})})
  if(!remote.ok)return remote.status===400?fail():fail('Original service unavailable. Your old save is safe.',503)
  const {profile,rank,local,dev}=await remote.json()
  const jobs=[],keys={},headers={}
  const add=(sql,...args)=>jobs.push(db.prepare(sql).bind(...args))
  for(const item of [profile,rank]){
   if(!item)continue
   const {card:c,rows}=item
   const token=random(),digest=await hash(token)
   const signed=item===profile
   const account=signed?'moved:'+c.slot:'guest-rank:'+digest
   if(await db.prepare('SELECT slot FROM players WHERE slot=?').bind(c.slot).first())return fail('Already transferred. Use the browser that claimed this player.',409)
   add('INSERT INTO players(account,slot,name,kit,elo,rated,victories,alias) VALUES(?,?,?,?,?,?,?,?)',account,c.slot,c.name,c.kit,c.elo,c.rated,c.victories,c.alias)
   if(signed){
    add('INSERT INTO moved_profiles VALUES(?,?)',account,digest)
    headers['Set-Cookie']=cookie+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=31536000'
   }else keys['reflect.ranked.device.v1']=token
   for(let i=0;i<rows.length;i+=7){
    const values=rows.slice(i,i+7).map(r=>[account,r.mode,r.id,r.played,r.place,r.rival,r.scored,r.conceded,r.best,r.perfects,r.pool,r.delta,r.walkover])
    add('INSERT INTO results(account,mode,id,played,place,rival,scored,conceded,best,perfects,pool,delta,walkover) VALUES '+values.map(()=>'(?,?,?,?,?,?,?,?,?,?,?,?,?)').join(','),...values.flat())
   }
  }
  if(dev?.allSkins===true){
   const token=random()
   keys['reflect.owner.v1']=token
   if(await db.prepare('SELECT 1 FROM developer_access LIMIT 1').bind().first())return fail('Developer access already transferred.',409)
   add('INSERT INTO developer_access(grant_id,device,chrome,orbit,lab,badge,appearance) VALUES(?,?,?,?,?,?,?)',ownerGrant,await hash(token),dev.chrome,dev.orbit,dev.lab,dev.badge,JSON.stringify(dev.appearance))
  }
  if(jobs.length)await db.batch(jobs)
  return reply({local:{...settings(local),...keys},signed:!!profile},200,headers)
 }catch{return fail('Transfer incomplete. Keep the old account installed.',503)}
}
// A fixed identifier only. Staging never accepts activation codes.
export const ownerGrant='0'.repeat(64)
