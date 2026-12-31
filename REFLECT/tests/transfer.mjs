import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {localDB} from '../scripts/local-db.mjs'
import {original,accept,source,target} from '../worker/move.js'
import staging from '../worker/staging.js'
const hash=s=>createHash('sha256').update(s).digest('hex')
const post=(url,headers,body)=>new Request(url,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
const device='a'.repeat(64),guest='b'.repeat(64)
function setup(t){
 const old={DB:localDB(),EXL_OWNER_HASH:'c'.repeat(64)},next={DB:localDB()}
 t.after(()=>{old.DB.close();next.DB.close()})
 const run=(q,...params)=>old.DB.prepare(q).bind(...params).execute()
 run('INSERT INTO developer_access(grant_id,device,lab,appearance) VALUES(?,?,1,?)',old.EXL_OWNER_HASH,hash(device),'[1,2,3]')
 for(const [id,slot] of [['old-id','slot'],['guest-rank:'+hash(guest),'slot2']]){
  run("INSERT INTO players(account,slot,name,kit,elo,rated,victories) VALUES(?,?,'Player',8,1300,4,3)",id,slot)
  for(let i=0;i<36;i++)run("INSERT INTO results(account,mode,id,played,place,rival,scored,conceded,best,perfects) VALUES(?,'practice',?,123,'ridge','CPU',5,2,4,1)",id,String(i))
 }
 const issue=(extra={},payload={})=>original(post(source+'/api/move/start',{origin:source,'oai-authenticated-user-id':'old-id','x-reflect-device':device,'x-reflect-guest':guest,...extra},{local:{'reflect.skin.onyx':'3','reflect.owner.v1':'inject','reflect.ranked.device.v1':'inject','other':'no'},...payload}),old)
 const send=(url,init)=>{assert.equal(url,source+'/api/move/redeem');return original(new Request(url,init),old)}
 const claim=(code,origin=target)=>accept(post(target+'/api/move/claim',{origin},{code}),next,send)
 const inspect=(route,headers)=>staging.fetch(post(target+'/api/'+route,{origin:target,...headers},{op:'read'}),next)
 return {issue,claim,inspect,old,next,run}
}
test('verified device migration preserves both histories, ranking and developer appearance with new credentials',async t=>{
 const {issue,claim,inspect,old,next}=setup(t)
 const issued=await issue()
 assert.equal(issued.status,200)
 const {code}=await issued.json()
 assert.equal((await claim(code,'https://wrong.test')).status,400)
 const res=await claim(code)
 assert.equal(res.status,200)
 const {local}=await res.json()
 assert.equal(local.other,undefined);assert.equal(local['reflect.skin.onyx'],'3')
 assert.notEqual(local['reflect.owner.v1'],device)
 assert.notEqual(local['reflect.ranked.device.v1'],guest)
 const cookie=res.headers.get('set-cookie')
 assert.match(cookie,/Secure; HttpOnly; SameSite=Strict/)
 const p=await (await inspect('player',{cookie})).json()
 assert.equal(p.signed,true);assert.equal(p.book.practice.games,36)
 assert.equal(p.book.elo,1300);assert.equal(p.signOutPath,undefined)
 assert.equal((await (await inspect('player',{'oai-authenticated-user-id':'moved:slot'})).json()).signed,false)
 const g=await (await inspect('player',{'x-reflect-guest':local['reflect.ranked.device.v1']})).json()
 assert.equal(g.rating.elo,1300)
 assert.equal((await inspect('developer',{'x-reflect-device':device})).status,403)
 const d=await (await inspect('developer',{'x-reflect-device':local['reflect.owner.v1']})).json()
 assert.equal(d.allSkins,true);assert.deepEqual(d.appearance,[1,2,3])
 assert.equal((await claim(code)).status,400)
 assert.equal((await claim((await (await issue()).json()).code)).status,409)
 for(const env of [old,next])assert.equal((await env.DB.prepare('SELECT count(*) n FROM results').bind().first()).n,72)
})
test('expired, spoofed and non-owner pilot requests fail',async t=>{
 const {issue,run,claim}=setup(t)
 assert.equal((await issue({'x-reflect-device':guest},{dev:{allSkins:true}})).status,403)
 assert.equal((await issue({origin:'https://wrong.test'})).status,400)
 const {code}=await (await issue()).json()
 run('UPDATE move_tickets SET expires=0')
 assert.equal((await claim(code)).status,400)
})
test('a failed database write rolls back the entire copy',async t=>{
 const {issue,claim,next}=setup(t)
 next.DB.prepare("CREATE TRIGGER fail BEFORE INSERT ON results BEGIN SELECT RAISE(ABORT,'test');END").bind().execute()
 assert.equal((await claim((await (await issue()).json()).code)).status,503)
 for(const table of ['players','developer_access','moved_profiles','results'])assert.equal((await next.DB.prepare('SELECT count(*) n FROM '+table).bind().first()).n,0)
})
test('guest-only profile cannot claim developer access or inject credentials',async t=>{
 const {old,claim,issue}=setup(t)
 old.ENABLE_PLAYER_MOVES='yes'
 const ticket=await issue({'x-reflect-device':'','x-reflect-guest':'','oai-authenticated-user-id':''},{local:{'reflect.visitor.v1':'{}','reflect.owner.v1':device},dev:{allSkins:true}})
 const result=await (await claim((await ticket.json()).code)).json()
 assert.deepEqual(result,{local:{'reflect.visitor.v1':'{}'},signed:false})
})
test('a second developer code cancels the first, and the pending save is sealed',async t=>{
 const {issue,claim,old}=setup(t)
 const first=await (await issue()).json(),last=await (await issue()).json()
 const tickets=(await old.DB.prepare('SELECT * FROM move_tickets').bind().all()).results
 assert.equal(tickets.length,1)
 for(const text of [last.code,'old-id','reflect.skin.onyx',device,guest])assert.equal(JSON.stringify(tickets).includes(text),false)
 assert.equal((await claim(first.code)).status,400)
 assert.equal((await claim(last.code)).status,200)
})
