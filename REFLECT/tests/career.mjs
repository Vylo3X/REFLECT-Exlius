import test from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from '../scripts/local-db.mjs'
import {player} from '../worker/players.js'
import {room} from '../worker/rooms.js'
import site from '../worker/index.js'
import {validName,playerCard,addResult,guest,progress,limit} from '../src/career.ts'

const result=(scored=5,conceded=3)=>({id:crypto.randomUUID(),mode:'practice',played:Date.now(),rival:'CPU',scored,conceded,place:'ridge',best:11,perfects:3})
const read=async(db,id)=>(await player(db,id,{op:'read'})).body.book

test('the same XP rules and separate records apply even when older items leave the device history',()=>{
  const b=guest(),row=result()
  assert.ok(addResult(b,row))
  assert.equal(addResult(b,row),false)
  for(let i=0;i<24;i++)addResult(b,result(1,5))
  addResult(b,{...result(),mode:'online'})
  assert.equal(b.recent.length,limit+1)
  assert.deepEqual(b.practice,{games:25,wins:1,best:11,perfects:75})
  assert.equal(b.online.wins,1)
  assert.deepEqual(progress(b),{level:2,xp:750,within:250})
})
test('nicknames accept Arabic and short handles, and never include markup or a private field',()=>{
  assert.ok(validName('محمد'));assert.ok(validName('Rush_14'))
  assert.deepEqual(playerCard({name:'<div>',kit:50,slot:'private'}),{name:'Guest',kit:0})
  assert.ok(!validName('a@example.com'))
})
test('profile requests use only hosted identity, never trust a posted account and reject foreign origins',async t=>{
  const DB=localDB();t.after(()=>DB.close())
  const run=async(data,id='',origin='https://match.test')=>{
    const req=new Request('https://match.test/api/player',{method:'POST',headers:{
      'Content-Type':'application/json',origin,'oai-authenticated-user-id':id
    },body:JSON.stringify(data)})
    const out=await site.fetch(req,{DB})
    assert.equal(out.headers.get('Cache-Control'),'no-store')
    return {status:out.status,...await out.json()}
  }
  const anonymous=await run({op:'read',account:'A'})
  assert.equal(anonymous.signed,false)
  assert.equal(anonymous.signOutPath,undefined)
  assert.equal((await run({op:'profile',account:'A'})).status,401)
  assert.equal((await run({op:'read'},'A','https://other.test')).status,403)
  const synced=await run({op:'read'},'A')
  assert.equal(synced.signOutPath,'/signout-with-chatgpt?return_to=%2F')
  const a=synced.book
  const change={op:'profile',slot:a.slot,kit:7,name:'Jet_2'}
  assert.equal((await run(change,'A')).status,200)
  assert.equal((await run({...change,kit:20},'A')).status,400)
  assert.equal((await run(change,'B')).status,409)
  assert.equal((await run({op:'read'},'A')).book.name,'Jet_2')
  assert.equal((await run({op:'read'},'B')).book.kit,0)
})
test('practice writes are idempotent, separate from online and limited to valid completed matches',async t=>{
  const db=localDB();t.after(()=>db.close())
  const {slot}=await read(db,'sample'),row=result()
  const send=r=>player(db,'sample',{op:'practice',slot,row:r})
  for(const delta of [{mode:'online'},{scored:4},{conceded:5},{scored:9},{perfects:-1},{place:'x'}]){
    assert.equal((await send({...row,...delta})).status,400)
  }
  await send(row);await send(row)
  const b=await read(db,'sample')
  assert.equal(b.online.games,0)
  assert.equal(b.practice.games,1)
  assert.equal(b.recent[0].rival,'CPU')
  assert.equal(b.recent[0].id,row.id)
})
test('both seats get one mirrored result per server finish and no account identifier in packets',async t=>{
  const db=localDB();t.after(()=>db.close())
  const users=['private_first','private_second']
  let now=Date.now(),code='',epoch=0
  const keys=['','2'.repeat(32)]
  const call=async(i,op='sync',packet={})=>{
    const r=await room(db,{op,code,epoch,key:keys[i],...packet},()=>now,users[i])
    assert.equal(r.status,200)
    assert.ok(!JSON.stringify(r.body).includes('private_'))
    return r.body
  }
  const host=await call(0,'create',{card:{name:'Alex',kit:2}})
  keys[0]=host.key;code=host.code
  await call(1,'join',{card:{name:'Rally',kit:5}})
  await call(0,'ready');await call(1,'ready')
  for(let round=1;round<=2;round++){
    await call(0,'vote',{place:'volt'})
    const game=await call(1,'vote',{place:'volt'})
    assert.deepEqual(game.cards,[{name:'Alex',kit:2},{name:'Rally',kit:5}])
    epoch=game.epoch;now=game.start
    let last
    for(let i=0;i<58;i++){
      now+=480
      last=await call(0,'sync',{peek:round===2&&i%3!==0})
      await call(1)
      if(last.stage==='over')break
    }
    assert.equal(last.stage,'over')
    for(const i of [0,1]){
      await call(i);await call(i)
      const b=await read(db,users[i])
      assert.equal(b.online.games,round)
      assert.equal(b.recent[0].scored,last.base.m.score[i])
      assert.equal(b.recent[0].rival,game.cards[1-i].name)
      assert.equal(b.recent[0].place,'volt')
      assert.equal(b.recent[0].id,game.matchId)
      assert.equal(b.practice.games,0)
    }
    await call(0,'again');await call(1,'again')
  }
  assert.equal((await read(db,users[0])).online.wins,1)
})

test('a shared profile can play both seats without a win, a loss or XP',async t=>{
  for(const sameAccount of [true,false]){
    const db=localDB();t.after(()=>db.close())
    const user=sameAccount?'sharedUser':null
    let now=Date.now()
    const post=async data=>(await room(db,data,()=>now,user)).body
    const {code,key}=await post({op:'create'})
    const send=(seat,op,epoch=0)=>post({op,epoch,code,key:seat?'a'.repeat(32):key,sameDevice:!sameAccount,place:'ridge'})
    assert.equal((await send(1,'join')).sharedProfile,true)
    await send(0,'ready');await send(1,'ready')
    await send(0,'vote')
    now=(await send(1,'vote')).start
    let r
    for(let i=0;i<55;i++){
      now+=480
      await send(0,'sync',1);r=await send(1,'sync',1)
      if(r.stage==='over')break
    }
    assert.equal(r.stage,'over')
    assert.equal(r.sharedProfile,true)
    assert.equal((await db.prepare('SELECT count(*) AS n FROM results').bind().first()).n,0)
  }
})
