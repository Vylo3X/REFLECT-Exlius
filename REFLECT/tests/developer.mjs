import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomBytes} from 'node:crypto'
import worker from '../worker/index.js'
import {localDB} from '../scripts/local-db.mjs'
test('one-time developer binding, saved choices, revocation and public cards',async t=>{
 const DB=localDB();t.after(()=>DB.close())
 const code=randomBytes(16).toString('hex'),owner=randomBytes(32).toString('hex'),guest=randomBytes(32).toString('hex')
 const env={DB,EXL_OWNER_HASH:createHash('sha256').update(code).digest('hex')}
 async function send(token,packet,path='developer',status=200){
  const r=await worker.fetch(new Request('https://test.local/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Reflect-Device':token},body:JSON.stringify(packet)}),env)
  assert.equal(r.status,status);const text=await r.text()
  for(const secret of [token,code,env.EXL_OWNER_HASH])assert(!text.includes(secret))
  return JSON.parse(text)
 }
 const deny=(t,p)=>send(t,p,'developer',403)
 await deny(guest,{op:'activate',code:'0'.repeat(32)})
 await deny(guest,{op:'read'})
 const first=await send(owner,{op:'activate',code})
 assert(first.allResonants&&first.allSkins&&first.preview&&first.chrome&&first.badge&&first.orbit)
 await deny(guest,{op:'activate',code})
 await deny(guest,{op:'equip',item:'lab',enabled:true})
 await deny(owner,{op:'equip',item:'device',enabled:true})
 await send(owner,{op:'equip',item:'lab',enabled:true})
 assert.equal((await send(owner,{op:'read'})).lab,1)
 await deny(guest,{op:'appearance',style:[1,2,3]})
 await deny(owner,{op:'appearance',style:[1,2,5]})
 await send(owner,{op:'appearance',style:[4,2,3]})
 assert.deepEqual((await send(owner,{op:'read'})).appearance,[4,2,3])
 const packet={op:'create',falseReflection:true,shield:true,iceLock:true,overdrive:1.8,mapVoting:true,card:{name:'Vylo',appearance:[2,1,1],kit:8,chrome:1,badge:1,lab:1}}
 for(const kit of [8,13,18,19]){
  const request={...packet,card:{...packet.card,kit,skin:3}}
  const allowed=await send(owner,request,"room")
  assert.equal(allowed.cards[0].skin,kit===13?undefined:3)
  assert.equal((await send(guest,request,"room")).cards[0].skin,undefined)
 }
 const a=await send(owner,packet,'room')
 assert.equal(a.cards[0].badge,1)
 const b=await send(guest,{...packet,op:'join',key:randomBytes(16).toString('hex'),code:a.code},'room')
 assert.equal(b.cards[0].lab,1);assert(!b.cards[1].badge&&!b.cards[1].chrome)
 assert.deepEqual(b.cards[0].appearance,[4,2,3])
 assert.equal(b.cards[1].appearance,undefined)
 env.EXL_OWNER_HASH='1'.repeat(64)
 await deny(owner,{op:'read'})
})

test('VS cards retain separate avatar, name effect, banner and fighter in either seat',async()=>{
 const {matchup}=await import('../src/duel.ts')
 const old=globalThis.document
 const make=()=>({dataset:{},style:{},prepend(child){this.firstChild=child},append(...children){this.children=children},replaceChildren(...children){this.children=children}})
 try{
  globalThis.document={createElement:make}
  const root=make(),cards=[{name:'Vylo',kit:19,appearance:[4,2,3]},{name:'Rival',kit:18,appearance:[3,1,2]}]
  for(const pair of [cards,cards.slice().reverse()]){
   matchup(root,'Moonfall','ranked',pair,[1200,1300])
   for(const [i,p] of pair.entries()){
    const panel=root.children[i?3:1],[avatar,title,strip]=panel.children
    assert.deepEqual([panel.dataset.banner,title.dataset.ink,avatar.dataset.avatar],p.appearance.map(String))
    assert.equal(title.textContent,p.name)
    assert.equal(strip.children[0].className,p.kit===19?'ozenFace':'mulkFace')
   }
  }
 }finally{globalThis.document=old}
})
