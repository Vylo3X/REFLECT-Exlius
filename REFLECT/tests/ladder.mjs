import test from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from '../scripts/local-db.mjs'
import {player} from '../worker/players.js'
import {queue} from '../worker/queue.js'
import {room} from '../worker/rooms.js'
import worker from '../worker/index.js'
import {changes,tier,range} from '../src/ladder.ts'

const ticket=()=>crypto.randomUUID().replaceAll('-','')
function setup(t){
  const db=localDB()
  t.after(()=>db.close())
  let now=1_820_000_000_000
  const clock=()=>now
  const read=async id=>(await player(db,id,{op:'read'})).body.book
  const board=async(id=null)=>(await queue(db,id,{op:'board'},clock)).body
  const add=async(id,name='Hero',elo=1000)=>{
    const b=id?await read(id):null
    if(id)await db.prepare('UPDATE players SET name=?,elo=?,kit=3 WHERE account=?').bind(name,elo,id).run()
    return {id,slot:b?.slot,ticket:ticket(),card:{name,kit:5}}
  }
  const q=(u,op='start',pool='ranked')=>queue(db,u.id,{...u,op,pool},clock)
  const match=async(a,b,pool='ranked')=>{
    assert.equal((await q(a,'start',pool)).body.waiting,true)
    const y=await q(b,'start',pool),x=await q(a,'poll',pool)
    assert.ok(y.body.code)
    assert.equal(x.body.code,y.body.code)
    assert.notEqual(x.body.key,y.body.key)
    const send=(side,op='sync',extra={},id=[a,b][side].id)=>room(db,{...[x,y][side].body,op,epoch:1,...extra},clock,id)
    const run=async(...args)=>{
      const r=await send(...args)
      assert.equal(r.status,200,r.body.error)
      return r.body
    }
    const vote=async()=>{
      await run(0,'vote',{epoch:0,place:'ridge'})
      const r=await run(1,'vote',{epoch:0,place:'ridge'})
      now=r.start
      assert.equal(r.stage,'live')
      return r
    }
    return {send,run,vote}
  }
  return {db,q,match,read,board,add,advance:n=>now+=n}
}
test('divisions and Elo reward upsets and keep equal results symmetric',()=>{
  assert.deepEqual(changes([1000,1000],0),[16,-16])
  assert.deepEqual(changes([1000,1000],1),[-16,16])
  assert.ok(changes([800,1200],0)[0]>16)
  assert.equal(tier(999).name,'Bronze');assert.equal(tier(1000).name,'Silver')
  assert.equal(tier(1300).name,'Gold');assert.equal(tier(1600).name,'Platinum')
  assert.equal(range(0),100);assert.equal(range(45000),Infinity)
})
test('ranked needs a verified identity, honors queue boundaries and prevents matching yourself',async t=>{
  const {add,q}=setup(t),guest=await add(null),a=await add('userA')
  assert.equal((await q(guest)).status,401)
  assert.equal((await q({...a,slot:'other'})).status,409)
  assert.ok((await q(guest,'start','casual')).body.waiting)
  assert.ok((await q(a)).body.waiting)
  assert.equal((await q({...a,ticket:ticket()})).status,409)
  assert.equal((await q({...a,id:'userB'},'poll')).status,409)
  assert.equal((await q({...guest,id:'userB'},'poll','casual')).status,409)
})
test('cancelled, hidden and expired searches cannot occupy another seat',async t=>{
  const {add,q,advance}=setup(t),a=await add('A'),b=await add('B'),c=await add('C')
  await q(a,'cancel')
  assert.equal((await q(a)).status,409)
  assert.ok((await q(b)).body.waiting)
  advance(13000)
  assert.ok((await q(c)).body.waiting)
  assert.equal((await q(b,'poll')).status,409)
  await q(c,'cancel')
  assert.ok((await q({...b,ticket:ticket()})).body.waiting)
})
test('ranked widens the skill window with wait time and prefers the closer candidate',async t=>{
  const {add,q,advance}=setup(t),a=await add('A','Ace',1000),b=await add('B','Bee',1170),c=await add('C','See',1090)
  assert.ok((await q(a)).body.waiting)
  assert.ok((await q(b)).body.waiting)
  const seat=(await q(c)).body
  assert.ok(seat.code)
  assert.equal((await q(b,'poll')).body.code,seat.code)
  const d=await add('D','Dart',1180)
  assert.ok((await q(d)).body.waiting)
  advance(10500)
  assert.ok((await q(a,'poll')).body.code)
})
test('concurrent searches and retries allocate each opponent exactly once',async t=>{
  const {add,q}=setup(t)
  const users=await Promise.all(['A','B','C','D'].map(id=>add(id)))
  await Promise.all(users.map(u=>q(u)))
  const rooms=new Map()
  for(const u of users){
    const x=(await q(u,'poll')).body
    assert.ok(x.code);assert.equal((await q(u)).body.key,x.key)
    rooms.set(x.code,(rooms.get(x.code)??new Set()).add(x.key))
  }
  assert.equal(rooms.size,2)
  for(const seats of rooms.values())assert.equal(seats.size,2)
})
test('matched seats are private, server-only, time out before play and never lose Elo for missing a vote',async t=>{
  const {add,match,advance,board,q}=setup(t),a=await add('secretA','Rush'),b=await add('secretB','Axle')
  const {send,run}=await match(a,b)
  const r=await run(1,'sync',{epoch:0})
  assert.equal(r.stage,'vote');assert.equal(r.fast,false)
  assert.equal(r.cards[0].name,'Rush')
  assert.equal(JSON.stringify(r).includes('secret'),false)
  assert.equal((await send(0,'join')).status,409)
  assert.equal((await send(0,'sync',{},b.id)).status,403)
  assert.equal((await send(1,'sync',{},null)).status,403)
  advance(31000)
  assert.ok((await run(1)).expired)
  assert.deepEqual((await board()).leaders,[])
  assert.ok((await q({...a,ticket:ticket()})).body.waiting)
})
test('normal ranked finish scores once under simultaneous final polls, saved deltas mirror, public board exposes nicknames only',async t=>{
  const {db,add,match,advance,read,board}=setup(t),a=await add('secretA','Rush'),b=await add('secretB','Axle')
  const {run,vote,send}=await match(a,b)
  const game=await vote()
  assert.equal((await send(1,'sync',{commands:[]},a.id)).status,403)
  let state
  for(let i=0;i<70;i++){
    advance(450)
    const pair=await Promise.all([run(0),run(1)])
    state=pair.find(r=>r.stage==='over')
    if(state)break
  }
  assert.ok(state);assert.equal(state.delta[state.base.m.winner],16)
  assert.equal((await send(0,'again')).status,409)
  await run(1,'leave');await run(0,'sync')
  for(const side of [0,1]){
    const p=await read([a,b][side].id)
    assert.equal(p.rated,1);assert.equal(p.online.games,1)
    assert.equal(p.elo,1000+state.delta[side])
    assert.equal(p.recent[0].id,game.matchId)
    assert.equal(p.recent[0].delta,state.delta[side])
    assert.equal(p.recent[0].pool,'ranked')
  }
  const list=await board()
  assert.equal(list.me,null)
  assert.deepEqual(list.leaders.map(r=>r.elo),[1016,984])
  assert.ok(!JSON.stringify(list).includes('secret'))
  assert.ok(!JSON.stringify(list).includes(a.slot))
  assert.equal((await board(a.id)).leaders.filter(r=>r.mine).length,1)
  assert.equal((await db.prepare('SELECT count(*) AS n FROM matchmaking').bind().first()).n,0)
})
test('ranked surrender and network drop count once, but cancelling the ballot is free',async t=>{
  const {add,q,match,advance,read}=setup(t)
  for(const end of ['leave','drop','cancel']){
    const a=await add('A'+end),b=await add('B'+end)
    const {vote,run}=await match(a,b)
    if(end==='cancel'){
      await q(a,'cancel')
      assert.equal((await run(1)).stage,'left')
      assert.equal((await read(b.id)).rated,0)
      continue
    }
    await vote()
    if(end==='drop'){
      for(let i=0;i<20;i++){advance(1000);await run(1)}
    }else await run(0,'leave')
    const result=await run(1)
    assert.equal(result.forfeit,true)
    assert.equal(result.base.m.winner,1)
    assert.equal((await read(b.id)).elo,1016)
    assert.equal((await read(a.id)).elo,984)
    assert.equal((await read(a.id)).recent[0].walkover,1)
  }
})
test('casual matches can pair guests with signed players without touching ratings',async t=>{
  const {add,match,advance,read,board}=setup(t)
  const {vote,run}=await match(await add(null),await add('saved'),'casual')
  const start=await vote()
  assert.ok(!start.ratings)
  for(let i=0;i<65;i++){
    advance(450);await run(0)
    if((await run(1)).stage==='over')break
  }
  const b=await read('saved')
  assert.equal(b.elo,1000);assert.equal(b.rated,0)
  assert.equal(b.recent[0].pool,'casual');assert.equal(b.recent[0].delta,null)
  assert.deepEqual((await board()).leaders,[])
})
test('queue HTTP route enforces hosted identity and keeps writes same-origin',async t=>{
  const {db}=setup(t)
  for(const [origin,status] of [['https://play.test',401],['https://other.test',403]]){
    const res=await worker.fetch(new Request('https://play.test/api/queue',{method:'POST',
      headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({op:'start',falseReflection:true,shield:true,iceLock:true,overdrive:1.8,pool:'ranked',ticket:ticket(),account:'fake'})}),{DB:db})
    assert.equal(res.status,status)
    assert.equal(res.headers.get('Cache-Control'),'no-store')
  }
})
test('ranked confirms the alias and a casual search cannot silently enter a ranked game',async t=>{
  const {q,match,add}=setup(t),a=await add('one','First'),b=await add('two','Second')
  assert.equal((await q({...a,card:{name:'Outdated'}})).status,409)
  const {run}=await match(a,b)
  const {code}=await run(0,'sync',{epoch:0})
  assert.equal((await q({...a,ticket:ticket()},'start','casual')).status,409)
  assert.equal((await q({...a,ticket:ticket()})).body.code,code)
  assert.equal((await run(0,'sync',{epoch:0})).cards[0].kit,3)
})
test('losing both connections voids the public game and releases both accounts',async t=>{
  const {q,match,advance,add,read}=setup(t),a=await add('one'),b=await add('two')
  const {vote,run}=await match(a,b)
  await vote();advance(20000)
  assert.equal((await run(0)).stage,'left')
  assert.equal((await read(a.id)).rated,0)
  assert.equal((await read(b.id)).rated,0)
  assert.ok((await q({...a,ticket:ticket()})).body.waiting)
})
test('global top 50 preserves ties, gives a personal position outside the cut and never republishes a private rename',async t=>{
  const {db,board,add}=setup(t)
  for(let i=0;i<55;i++){
    const u=await add('private'+i,'Updated'+i,1300-Math.floor(i/2))
    await db.prepare('UPDATE players SET rated=1,alias=? WHERE account=?').bind('Nick'+i,u.id).run()
  }
  const own=await board('private54')
  assert.equal(own.leaders.length,50)
  assert.deepEqual(own.leaders.slice(0,3).map(r=>r.position),[1,1,3])
  assert.equal(own.me.position,55)
  const publicList=JSON.stringify(await board())
  assert.ok(!publicList.includes('Updated')&&!publicList.includes('private'))
})

test('match tickets use the selected Resonant without editing saved outfits',async t=>{
  const {match,add,read}=setup(t),a=await add('one','First'),b=await add('two','Second')
  const {run}=await match({...a,resonant:13},{...b,resonant:8})
  assert.deepEqual((await run(0,'sync',{epoch:0})).cards.map(c=>c.kit),[13,8])
  assert.equal((await read(a.id)).kit,3)
})
for(const pool of ['casual','ranked'])test(pool+' starts with MULK on either seat',async t=>{
  const {match,add}=setup(t),a=await add('one','First'),b=await add('two','Second')
  const {vote}=await match({...a,resonant:18},{...b,resonant:18},pool)
  assert((await vote()).base.m.players.every(p=>p.mulk&&!p.rime))
})
for(const pool of ['casual','ranked'])test(pool+' starts with Ozen on either seat',async t=>{
  const {match,add}=setup(t),a=await add('one','First'),b=await add('two','Second')
  const {vote}=await match({...a,resonant:19},{...b,resonant:19},pool)
  assert((await vote()).base.m.players.every(p=>p.ozen&&!p.mulk&&!p.rime))
})

test('all eight ranks, division boundaries and mirror matches',async()=>{
 const {standing,mirror}=await import('../src/ladder.ts')
 for(const [elo,title] of [[0,'Bronze III'],[800,'Bronze II'],[900,'Bronze I'],[1000,'Silver III'],[1300,'Gold III'],[1600,'Platinum III'],[1900,'Diamond III'],[2200,'Prism'],[2500,'Eclipse'],[2800,'Exelion']]){
  assert.equal(standing(elo).title,title)
  if(elo)assert.equal(standing(elo-1).next.title,title)
 }
 assert.equal(standing(2190).percent,90)
 assert.equal(standing(2350).percent,50)
 assert.equal(standing(2816).progress,'+16')
 assert.equal(mirror(2190,2190),true)
 assert.equal(mirror(2183,2183),false)
 assert.equal(mirror(2190,2191),false)
 assert.equal(mirror(2800,2800),false)
})
