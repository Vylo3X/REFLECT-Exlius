import {test} from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from '../scripts/local-db.mjs'
import worker from '../worker/index.js'
import {guestRankKey,apiHeaders,rememberRanked,matchHeaders} from '../src/device.ts'

const id=()=>crypto.randomUUID().replaceAll('-','')
const origin='https://reflect.test'
function setup(t){
  const DB=localDB()
  t.after(()=>DB.close())
  return async (path,data,token='',status=200,account='')=>{
    const headers={origin,'Content-Type':'application/json'}
    if(token)headers['X-Reflect-Guest']=token
    if(account)headers['oai-authenticated-user-id']=account
    const r=await worker.fetch(new Request(origin+'/api/'+path,{method:'POST',headers,body:JSON.stringify({falseReflection:true,shield:true,iceLock:true,overdrive:1.8,...data})}),{DB})
    const result=await r.json()
    assert.equal(r.status,status,result.error)
    assert.ok(!JSON.stringify(result).includes('guest-rank:'))
    if(token.length===64)assert.ok(!JSON.stringify(result).includes(token))
    return result
  }
}
test('browser credential is optional, per ranked seat and never in a friend or casual request',()=>{
  assert.equal(guestRankKey(),'')
  assert.equal(apiHeaders(true)['X-Reflect-Guest'],undefined)
  const key=guestRankKey(true),code='m'+id()
  assert.match(key,/^[a-f0-9]{64}$/)
  rememberRanked(code)
  assert.equal(matchHeaders(code)['X-Reflect-Guest'],key)
  for(const hdr of [apiHeaders(),matchHeaders('123456'),matchHeaders('m'+id()),matchHeaders()]){
    assert.equal(hdr['X-Reflect-Guest'],undefined)
  }
})
test('two anonymous players create, join, ready up and vote into a six-digit friend room',async t=>{
  const api=setup(t)
  const read=await api('player',{op:'read'})
  assert.deepEqual(read,{signed:false})
  const host=await api('room',{op:'create',mapVoting:true,card:{name:'Home'}})
  const {code}=host
  assert.match(code,/^[0-9]{6}$/)
  const keys=[host.key,id()]
  const guest=await api('room',{op:'join',code,key:keys[1],mapVoting:true,card:{name:'Away'}})
  assert.deepEqual(guest.cards.map(c=>c.name),['Home','Away'])
  assert.equal(guest.paired,true)
  const act=(side,op)=>api('room',{code,key:keys[side],op,epoch:0,place:'volt'})
  await act(0,'ready')
  assert.equal((await act(1,'ready')).stage,'vote')
  await act(1,'vote')
  const play=await act(0,'vote')
  assert.equal(play.stage,'live')
  assert.equal(play.place,'volt')
})
test('two distinct guest browsers play Ranked, regain their rating and stay separate from synced profiles',async t=>{
  const api=setup(t)
  const tokens=[id()+id(),id()+id()]
  const cards=['Kiwi','Aqua'].map((name,i)=>({name,kit:i}))
  const tickets=[id(),id()]
  const req=(i,op='start')=>({op,pool:'ranked',card:cards[i],ticket:tickets[i],elo:2200,slot:'anything',account:'hosted'})
  const q=(i,op)=>api('queue',req(i,op),tokens[i])
  await api('queue',req(0),'short',401)
  await api('queue',req(0),tokens[0],409,'hosted')
  const a=await q(0)
  assert.equal(a.elo,1000)
  await api('queue',{...req(0),ticket:id()},tokens[0],409)
  const y=await q(1),x=await q(0,'poll')
  assert.equal(y.code,x.code)
  assert.notEqual(y.key,x.key)
  const vote={op:'vote',place:'volt',epoch:0}
  await api('room',{...x,...vote},tokens[1],403)
  await api('room',{...x,...vote},'',403)
  await api('room',{...x,...vote},tokens[0])
  const game=await api('room',{...y,...vote},tokens[1])
  assert.equal(game.stage,'live')
  assert.deepEqual(game.ratings,[1000,1000])
  const end=await api('room',{...x,op:'leave',epoch:1},tokens[0])
  assert.equal(end.stage,'over')
  assert.deepEqual(end.delta,[-16,16])
  const winner=await api('room',{...y,op:'sync',epoch:1},tokens[1])
  assert.deepEqual(winner.delta,end.delta)
  const read={op:'read'}
  assert.deepEqual(await api('player',read,tokens[1]),{signed:false,rating:{elo:1016,peak:1016,rated:1,victories:1}})
  assert.deepEqual(await api('player',read,tokens[0]),{signed:false,rating:{elo:984,peak:1000,rated:1,victories:0}})
  const account=await api('player',read,tokens[1],200,'hosted')
  assert.equal(account.signed,true)
  assert.equal(account.book.elo,1000)
  await api('player',{op:'profile',slot:account.book.slot,name:'Mint',kit:1},tokens[0],401)
  const board=await api('queue',{op:'board'},tokens[1])
  assert.equal(board.me.position,1)
  assert.equal(board.leaders[0].mine,true)
  tickets[1]=id()
  cards[1].name='NewName'
  assert.equal((await q(1)).elo,1016)
  assert.equal((await q(1,'cancel')).cancelled,true)
  assert.equal((await api('queue',{op:'board'})).leaders[0].name,'Aqua')
})
test('guests can play Casual without a credential, even after joining Ranked in that browser',async t=>{
  const api=setup(t)
  const ticket=id(),idA=id()+id()
  const start={op:'start',pool:'casual',ticket}
  assert.match((await api('queue',{...start,falseReflection:true,shield:true,iceLock:true,overdrive:false},idA,409)).error,/ONYX/)
  assert.ok((await api('queue',start,idA)).waiting)
  const b=await api('queue',{...start,ticket:id()})
  const a=await api('queue',{...start,op:'poll'})
  assert.equal(a.code,b.code)
  const room=await api('room',{...a,op:'sync',epoch:0})
  assert.equal(room.pool,'casual')
  assert.equal(room.ratings,undefined)
})
