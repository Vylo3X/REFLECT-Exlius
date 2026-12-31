import {test} from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from '../scripts/local-db.mjs'
import {rallyPoint} from '../src/orb.ts'
import {equip,equipped,owned} from '../src/skins.ts'
import {perks} from '../src/developer.ts'
import worker from '../worker/index.js'
test('each of four flights meets the next offscreen, independent of refresh rate',()=>{
 for(let leg=0;leg<4;leg++){
  const end=rallyPoint(leg,1),next=rallyPoint(leg+1,0)
  assert(Math.abs(end.x-next.x)<1e-6&&Math.abs(end.y-next.y)<1e-6)
  for(const hz of [30,60,90,120])for(let i=0;i<hz*2;i++){
   const p=rallyPoint(leg,i/(hz*2))
   assert(p.y>.16&&p.y<.81)
  }
 }
})
test('per-fighter choices respect unlocks and the developer exception',()=>{
 const storage=new Map()
 const prior=globalThis.localStorage
 globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
 try{
  assert(!owned(1,2));assert(owned(1,3));assert(!equip(8,2,999))
  assert(equip(8,1,3));assert.equal(equipped(13,3),0)
  perks.allSkins=true
  for(const kit of [8,18,19]){assert(equip(kit,3,0));assert.equal(equipped(kit,0),3)}
  assert(!equip(13,3,0));assert(equip(8,1,3))
  assert(equip(13,2,0));assert.equal(equipped(13,0),2);assert.equal(equipped(8,3),1)
  perks.allSkins=false;assert.equal(equipped(13,0),0)
 }finally{perks.allSkins=false;globalThis.localStorage=prior}
})
test('room cards require real ranked progress and cannot self-award Eclipse',async t=>{
 const DB=localDB();t.after(()=>DB.close())
 const create=async skin=>{
  const req=new Request('https://reflect.test/api/room',{method:'POST',headers:{'Content-Type':'application/json','oai-authenticated-user-id':'example'},body:JSON.stringify({op:'create',falseReflection:true,shield:true,iceLock:true,overdrive:1.8,mapVoting:true,card:{name:'Guest',kit:8,skin,sport:1,chrome:1}})})
  const r=await worker.fetch(req,{DB});return (await r.json()).cards[0]
 }
 assert(!(await create(1)).sport)
 await DB.prepare('INSERT INTO players(account,slot,name,rated) VALUES(?,?,?,?)').bind('example','slot','Example',3).run()
 assert.equal((await create(1)).sport,1)
 assert(!(await create(2)).chrome)
})
