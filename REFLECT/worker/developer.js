const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('')
const valid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
const denied={status:403,body:{error:'Code invalid or already used.'}}
export async function developer(env,req,packet){
 const id=env.EXL_OWNER_HASH,token=req.headers.get('X-Reflect-Device')
 if(!valid(id)||!valid(token))return denied
 const device=await hash(token),db=env.DB
 if(packet?.op==='activate'){
  if(env.moved)return denied
  const code=packet.code
  if(typeof code!=='string'||!/^[a-f0-9]{32}$/.test(code)||await hash(code)!==id)return denied
  await db.prepare('INSERT OR IGNORE INTO developer_access(grant_id,device) VALUES(?,?)').bind(id,device).run()
 }else if(packet?.op==="appearance"){
  const a=packet.style
  if(!Array.isArray(a)||a.length!==3||!a.every(n=>Number.isInteger(n)&&n>=0&&n<=4))return denied
  await db.prepare("UPDATE developer_access SET appearance=? WHERE grant_id=? AND device=?").bind(JSON.stringify(a),id,device).run()
 }else if(packet?.op==='equip'){
  if(!['chrome','badge','orbit','lab'].includes(packet.item)||typeof packet.enabled!=='boolean')return denied
  await db.prepare('UPDATE developer_access SET '+packet.item+'=? WHERE grant_id=? AND device=?').bind(+packet.enabled,id,device).run()
 }else if(packet?.op!=='read')return denied
 const row=await db.prepare('SELECT chrome,orbit,badge,lab,appearance FROM developer_access WHERE grant_id=? AND device=?').bind(id,device).first()
 return row?{status:200,body:{allResonants:true,allSkins:true,preview:true,...row,appearance:JSON.parse(row.appearance)}}:denied
}
export async function marks(env,req){
 if(!req.headers.has('X-Reflect-Device'))return {}
 const {body,status}=await developer(env,req,{op:'read'})
 if(status!==200)return {}
 const {chrome,orbit,badge,lab,appearance}=body
 return {chrome,orbit,badge,lab,appearance}
}
