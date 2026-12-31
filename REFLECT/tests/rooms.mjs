import test from 'node:test'
import assert from 'node:assert/strict'
import {room} from '../worker/rooms.js'
import worker from '../worker/index.js'
import {localDB} from '../scripts/local-db.mjs'
import {idle,distance,fresh,step} from '../src/match.ts'
import {mirror,mirrorEvent,replay} from '../src/timeline.ts'
import {Prediction} from '../src/online.ts'
const guest='1'.repeat(32),other='2'.repeat(32)
async function setup(card){
  const db=localDB()
  let now=1_800_000_000_000
  const query=o=>room(db,o,()=>now)
  const host=(await query({op:'create',card})).body
  const call=(i,op='sync',extra={})=>query({key:[host.key,guest,other][i],code:host.code,op,epoch:1,...extra})
  const ok=async(...args)=>{
    const res=await call(...args)
    assert.equal(res.status,200,JSON.stringify(res.body.error))
    return res.body
  }
  const start=async()=>{
    await ok(1,'join')
    await ok(0,'ready')
    const voting=await ok(1,'ready')
    assert.equal(voting.stage,'vote')
    await ok(0,'vote',{epoch:0,place:'skybreak'})
    const r=await ok(1,'vote',{epoch:0,place:'skybreak'})
    assert.equal(r.stage,'live')
    now=r.start
    return r
  }
  return {db,host,query,call,ok,start,advance:ms=>now+=ms}
}
test('room codes expire and keys are scoped to a single seat',async()=>{
  const {host,call,ok,advance}=await setup()
  assert.match(host.code,/^[1-9]\d{5}$/)
  assert.equal((await call(2)).status,403)
  assert.equal((await call(1,'join',{code:'Bad.'})).status,400)
  const r=await ok(0,'ready')
  assert.deepEqual(r.ready,[false,false])
  assert.equal(JSON.stringify(r).includes(host.key),false)
  advance(605000)
  assert.equal((await call(1,'join')).status,404)
})
test('only one guest can win a simultaneous join, and ready needs both seats',async()=>{
  const {call,ok,host}=await setup()
  const res=await Promise.all([call(1,'join'),call(2,'join')])
  assert.deepEqual(res.map(r=>r.status).sort(),[200,409])
  const winner=res[0].status===200?1:2
  assert.equal((await ok(winner,'join')).side,1)
  assert.equal((await ok(winner,'ready')).stage,'lobby')
  const vote=await ok(0,'ready')
  assert.equal(vote.stage,'vote')
  await ok(0,'vote',{epoch:0,place:'volt'})
  const r=await ok(winner,'vote',{epoch:0,place:'volt'})
  assert.equal(r.stage,'live')
  assert.equal(r.place,'volt')
  assert.equal(JSON.stringify(r).includes(host.key),false)
  assert.equal(JSON.stringify(r).includes(guest),false)
  assert.equal((await call(2,'sync',{key:'9'.repeat(32)})).status,403)
})
test('concurrent controls survive retries, ignore duplicate presses and reject malformed frames',async()=>{
  const {call,ok,start,advance}=await setup()
  await start();advance(300)
  const inputs=[[[1,12,15,-1,2]],[[1,8,-7,1,4]]]
  await Promise.all([0,1].map(i=>ok(i,'sync',{commands:inputs[i]})))
  const r=await ok(0,'sync',{commands:inputs[0],winner:0,score:[5,0],side:1})
  assert.deepEqual(r.ack,[1,1]);assert.deepEqual(r.commands,inputs)
  for(const c of [[2,2,33,1,1],[2,2,0,0,16],[2,2,0,3,4],[2,2,0,0,.5]])
    assert.equal((await call(0,'sync',{commands:[c]})).status,400)
  advance(660)
  const s=await ok(0)
  assert.deepEqual(s.base.m.score,[0,0])
  assert.ok(s.base.m.players[0].h>100)
  assert.ok(s.base.m.players[1].dashCd>0)
  assert.equal(s.base.m.winner,null)
})
test('a delayed tap reverses a predicted point before the authoritative score commits',async()=>{
  const {start,ok,advance}=await setup()
  const r=await start(),m=fresh()
  let contactTick
  while(m.phase!=='point'){
    step(m,[idle(),idle()])
    if(m.phase==='rally'&&distance(m.players[0],m.ball)<145&&!contactTick)contactTick=m.tick
  }
  const ms=Math.ceil((m.tick+8)*1000/120)
  advance(ms)
  const early=await ok(1)
  const pred=new Prediction()
  pred.sync(early,m.tick+8)
  assert.equal(pred.match.phase,'point')
  assert.deepEqual(early.base.m.score,[0,0])
  const update=await ok(0,'sync',{commands:[[1,contactTick,0,0,1]]})
  assert.equal(update.epoch,r.epoch)
  const late=await ok(1)
  pred.sync(late,m.tick+8)
  assert.equal(pred.match.phase,'rally')
  assert.equal(pred.match.ball.to,0)
  assert.equal(pred.match.rally,1)
  advance(470)
  const locked=await ok(1)
  assert.deepEqual(locked.base.m.score,[0,0]);assert.equal(locked.base.m.rally,1)
})
test('both players see identical authoritative results and a rematch switches serve',async()=>{
  const {start,ok,advance}=await setup()
  await start()
  let a,b
  for(let i=0;i<55;i++){
    advance(480)
    a=await ok(0);b=await ok(1)
    assert.deepEqual(a.base,b.base)
    if(a.stage==='over')break
  }
  assert.equal(b.stage,'over');assert.equal(a.base.m.winner,1)
  assert.deepEqual(b.base.m.score,[0,5])
  assert.equal((await ok(1,'again')).stage,'over')
  const ballot=await ok(0,'again')
  assert.equal(ballot.stage,'vote')
  assert.deepEqual(ballot.votes,[null,null])
  assert.equal(ballot.place,undefined)
  const old=await ok(1,'vote',{epoch:0,place:'skybreak'})
  assert.deepEqual(old.votes,[null,null])
  await ok(1,'vote',{place:'ridge'})
  const next=await ok(0,'vote',{place:'ridge'})
  assert.equal(next.place,'ridge')
  assert.equal(next.epoch,2);assert.equal(next.base.m.serve,1)
  assert.deepEqual(next.base.m.score,[0,0])
  advance(2300)
  const stale=await ok(0,'sync',{commands:[[1,1,20,0,4]]})
  assert.deepEqual(stale.ack,[0,0])
  await ok(0,'leave')
  assert.equal((await ok(1)).stage,'left')
})
test('a drop freezes the clock, reconnect counts down, a longer loss closes the match',async()=>{
  const {start,ok,advance}=await setup()
  await start()
  for(let i=0;i<6;i++){advance(560);await ok(0);await ok(1)}
  for(let i=0;i<6;i++){advance(500);await ok(0)}
  const paused=await ok(0)
  assert.ok(paused.paused)
  advance(1000)
  const wait=await ok(0)
  assert.equal(wait.base.m.tick,paused.base.m.tick)
  const back=await ok(1)
  assert.equal(back.paused,0);assert.ok(back.resumeAt>back.now)
  advance(1800)
  assert.ok((await ok(0)).base.m.tick>paused.base.m.tick)
  for(let i=0;i<20;i++){advance(1000);await ok(0)}
  const gone=await ok(0)
  assert.equal(gone.stage,'left');assert.equal(gone.left,1)
})
test('both devices predict their own movements to the left and reconcile the other player',async()=>{
  const {start,ok,advance}=await setup()
  const r=await start()
  const players=[new Prediction(),new Prediction()]
  for(let i=0;i<2;i++)players[i].sync({...r,side:i},0)
  for(let tick=0;tick<80;tick++){
    players[0].frame({...idle(),move:-1,jump:tick===1})
    players[1].frame({...idle(),move:-1,dash:tick===4})
  }
  for(const p of players)assert.ok(p.match.players[0].x<280)
  advance(240)
  for(let i=0;i<2;i++)await ok(i,'sync',{commands:players[i].pending})
  advance(470)
  for(let i=0;i<2;i++)players[i].sync(await ok(i),80)
  assert.deepEqual(players[0].sim,players[1].sim)
  assert.deepEqual(players[1].match,mirror(players[0].match))
  assert.deepEqual(players[0].pending,[])
  const e={kind:'hit',side:1,x:1240,h:175}
  assert.deepEqual(mirrorEvent(mirrorEvent(e)),e)
})
test('intermittent network delivery still reproduces a full 120Hz rally on the server',async()=>{
  const {ok,start,advance}=await setup()
  await start()
  const offline=fresh()
  const tape=[[],[]],seq=[0,0]
  for(let t=1;t<=1200;t++){
    const moves=offline.players.map((p,i)=>{
      const fire=offline.phase==='rally'&&offline.ball.to===i&&distance(p,offline.ball)<135+offline.ball.speed/120
      if(fire)tape[i].push([++seq[i],t,0,0,1])
      return {...idle(),reflect:fire}
    })
    step(offline,moves)
    if(t%12===0){
      advance(100)
      const side=(t/12)%2
      const r=await ok(side,'sync',{commands:tape[side]})
      tape[side]=[]
      assert.deepEqual(r.base.m.score,[0,0])
    }
  }
  assert.ok(offline.best>=6)
  for(let i=0;i<2;i++)await ok(i,'sync',{commands:tape[i]})
  const final=await ok(0)
  replay(final.base,final.commands,1200)
  assert.deepEqual(final.base.m,offline)
})

test('direct signalling requires two explicit choices and is cleared on connect',async()=>{
  const offer='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n'
  const reply=offer+'a=setup:active\r\n'
  for(const both of [false,true]){
    const {ok,db}=await setup()
    await ok(1,'join')
    await ok(0,'ready',{direct:true})
    await ok(1,'ready',{direct:both})
    await ok(0,'vote',{epoch:0,place:'volt'})
    const r=await ok(1,'vote',{epoch:0,place:'volt'})
    assert.equal(r.fast,both)
    await ok(0,'sync',{signal:offer+'m=audio 9'})
    await ok(0,'sync',{signal:offer,epoch:0})
    assert.equal((await ok(1)).signal,undefined)
    const sender=await ok(0,'sync',{signal:offer})
    assert.equal(sender.signal,undefined)
    assert.equal(sender.signals,undefined)
    assert.equal(sender.opt,undefined)
    const other=await ok(1,'sync',{signal:reply})
    assert.equal(other.signal,both?offer:undefined)
    assert.equal((await ok(0,'sync',{connected:true})).signal,both?reply:undefined)
    assert.equal((await ok(1,'sync',{connected:true})).signal,undefined)
    assert.equal((await ok(0,'sync',{signal:offer})).signal,undefined)
    assert.equal((await ok(1)).signal,undefined)
    db.close()
  }
})
test('direct input previews are capped, deduplicated and superseded by the server',async()=>{
  const {start,ok,advance}=await setup()
  const r=await start()
  const p=new Prediction()
  p.sync({...r,side:0},20)
  const press=[[1,8,-20,0,2]]
  for(const [epoch,data] of [[2,press],[1,[[1,2,0,0,99]]],[1,[[1,1000,-20,0,1]]],[1,{score:[5,0]}]]){
    assert.equal(p.remote({...r,side:0},epoch,data),undefined)
    assert.equal(p.match.players[1].h,0)
  }
  const e=p.remote({...r,side:0},1,press)
  assert.equal(e.filter(x=>x.kind==='jump').length,1)
  assert.ok(p.match.players[1].h>0)
  assert.equal(p.remote({...r,side:0},1,press),undefined)
  advance(180)
  await ok(1,'sync',{commands:press,through:20})
  const echo=await ok(0)
  assert.deepEqual(p.sync(echo,20),[])
  assert.equal(p.remote(echo,1,press),undefined)
  p.remote(echo,1,[[2,18,20,0,4]])
  assert.ok(p.match.players[1].dashCd)
  await ok(1,'sync',{commands:[[2,18,20,0,4]]})
  p.sync(await ok(0),20)
  assert.equal(p.match.players[1].dashCd,0)
})
test('a dropped release gets resent and a pre-frame touch is consumed only once',async()=>{
  const {start,ok,advance}=await setup()
  const r=await start(),p=new Prediction()
  p.sync({...r,side:0},0)
  const touch={...idle(),move:1,jump:true}
  assert.equal(p.capture(touch),true)
  assert.equal(p.sim.m.tick,0)
  assert.deepEqual(p.pending,[[1,1,20,0,2]])
  assert.equal(p.frame(touch)[0].kind,'jump')
  assert.equal(p.pending.length,1)
  advance(36)
  p.sync(await ok(0,'sync',{commands:p.pending,through:1}),4)
  p.capture(idle())
  advance(820)
  p.sync(await ok(0,'sync',{commands:p.pending}),102)
  assert.equal(p.pending.length,0)
  p.frame(idle())
  assert.deepEqual(p.pending,[[3,103,0,0,0]])
  const v=await ok(0,'sync',{commands:p.pending})
  assert.deepEqual(v.commands[0].at(-1),p.pending[0])
})
test('late phone taps have 600 ms to arrive unless both sides confirmed the tick',async()=>{
  const {start,ok,advance}=await setup()
  await start();advance(1000)
  const c=await ok(1,'sync',{commands:[[1,54,0,0,2]],through:110})
  assert.equal(c.base.m.tick,48)
  assert.equal(c.commands[1].length,1)
  const v=await ok(0,'sync',{through:112})
  assert.equal(v.base.m.tick,110)
  assert.ok(v.base.m.players[1].h>0)
  assert.equal((await ok(1,'sync',{commands:[[2,109,0,0,1]]})).commands[1].length,0)
})

test('simultaneous active inputs take one operation per seat, idle views make zero writes',async()=>{
  const {start,ok,advance,db,host}=await setup()
  await start();advance(340)
  const prepare=db.prepare.bind(db)
  const operations=[]
  db.prepare=sql=>{operations.push(sql.split(/\s/)[0]);return prepare(sql)}
  await Promise.all([0,1].map(side=>ok(side,'sync',{commands:[[1,30,side?10:-10,0,2]],through:36})))
  assert.deepEqual(operations,['UPDATE','UPDATE'])
  const stored=async()=>JSON.parse((await prepare('SELECT session FROM rooms WHERE code=?').bind(host.code).first()).session)
  assert.equal((await stored()).queue.length,2)
  operations.length=0
  advance(76)
  const r=await ok(0,'sync',{peek:true})
  assert.deepEqual(operations,['SELECT'])
  assert.equal(r.queue,undefined)
  assert.equal(r.cursor,undefined)
  assert.deepEqual(r.ack,[1,1])
  assert.ok(r.base.m.players.every(p=>p.h>0))
  for(let i=0;i<18;i++){
    advance(65)
    await ok(i%2)
  }
  assert.equal((await stored()).queue,undefined)
  assert.deepEqual((await stored()).ack,[1,1])
  db.close()
})

test('a lost response after an append cannot replay a tap twice',async()=>{
  const {start,ok,advance,db}=await setup()
  await start();advance(500)
  const prepare=db.prepare.bind(db)
  let lost=false
  db.prepare=sql=>{
    if(lost||!sql.includes('RETURNING'))return prepare(sql)
    return {bind(...args){return {async first(){
      await prepare(sql).bind(...args).first()
      lost=true
      throw Error('lost response')
    }}}}
  }
  const r=await ok(0,'sync',{commands:[[1,51,0,0,2]]})
  assert.equal(lost,true)
  assert.equal(r.commands[0].length,1)
  assert.deepEqual(r.ack,[1,0])
  assert.deepEqual((await ok(1,'sync',{peek:true})).commands,r.commands)
  db.close()
})

test('the server picks a shared timing budget only before serving and hides individual samples',async()=>{
  const {start,advance,ok}=await setup()
  await start()
  const a=await ok(0,'sync',{pace:132})
  assert.equal(a.base.m.latency,undefined)
  const b=await ok(1,'sync',{pace:203})
  assert.equal(b.samples,undefined)
  assert.equal(b.base.m.latency,200)
  advance(800)
  for(const i of [0,1])await ok(i,'sync',{pace:200,through:95})
  advance(600)
  for(const i of [0,1])await ok(i,'sync',{pace:200,through:166})
  const c=await ok(1,'sync',{pace:999999})
  assert.equal(c.base.m.phase,'rally')
  assert.equal(c.base.m.latency,200)
  assert.equal(c.base.m.ball.speed,570)
  assert.equal(c.base.m.ball.power,570)
})

test('the room only accepts one valid vote from each player and waits before starting',async()=>{
  const {ok,call,advance,db}=await setup()
  const cast=(side,place)=>ok(side,'vote',{epoch:0,place})
  assert.equal((await cast(0,'volt')).stage,'lobby')
  await ok(1,'join');await ok(1,'ready')
  const open=await ok(0,'ready')
  assert.deepEqual(open.votes,[null,null])
  assert.equal(open.stage,'vote')
  for(const place of [null,'invalid','constructor',[],1]){
    assert.equal((await call(0,'vote',{epoch:0,place})).status,400)
  }
  assert.equal((await call(2,'vote',{epoch:0,place:'ridge'})).status,403)
  const first=await cast(0,'volt')
  assert.deepEqual(first.votes,['volt',null])
  assert.deepEqual((await cast(0,'ridge')).votes,first.votes)
  advance(7000)
  const resume=await ok(0,'sync',{epoch:undefined})
  assert.equal(resume.stage,'vote')
  assert.equal(resume.base.m.tick,0)
  assert.equal(resume.start,0)
  assert.deepEqual(resume.votes,first.votes)
  const playing=await cast(1,'volt')
  assert.equal(playing.stage,'live')
  assert.equal(playing.start-playing.now,5000)
  assert.equal(playing.place,'volt')
  assert.deepEqual(playing.votes,['volt','volt'])
  assert.equal((await ok(0)).place,playing.place)
  db.close()
})

test('simultaneous split votes choose only a voted map, resolve once and survive reconnects',async()=>{
  for(const pair of [['moon','volt'],['ridge','orbit'],['frost','blackout']]){
    const {ok,db}=await setup()
    await ok(1,'join');await ok(1,'ready');await ok(0,'ready')
    const votes=await Promise.all(pair.map((place,i)=>ok(i,'vote',{place,epoch:0})))
    const live=votes.find(r=>r.stage==='live')
    assert.ok(live&&pair.includes(live.place))
    assert.deepEqual(live.votes,pair)
    const third=['volt','moon','ridge'].find(p=>!pair.includes(p))
    for(const r of [await ok(0),await ok(1,'sync',{epoch:undefined}),await ok(1,'vote',{epoch:0,place:third})]){
      assert.equal(r.epoch,1);assert.equal(r.start,live.start)
      assert.equal(r.place,live.place);assert.deepEqual(r.votes,pair)
    }
    db.close()
  }
})

test('leaving while the rival votes closes the room without starting a match',async()=>{
  const {ok,db}=await setup()
  await ok(1,'join');await ok(0,'ready');await ok(1,'ready')
  await ok(1,'vote',{epoch:0,place:'volt'})
  await ok(0,'leave')
  const end=await ok(1)
  assert.equal(end.stage,'left');assert.equal(end.start,0)
  db.close()
})

test('the online API prompts older tabs to refresh before claiming a seat',async()=>{
  const DB=localDB()
  const post=async data=>{
    const req=new Request('https://reflect.test/api/room',{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
    const response=await worker.fetch(req,{DB})
    return {status:response.status,...await response.json()}
  }
  assert.match((await post({op:'create'})).error,/Refresh/)
  assert.match((await post({op:'create',mapVoting:true})).error,/ONYX/)
  assert.match((await post({op:'create',mapVoting:true,falseReflection:true,shield:true,iceLock:true,overdrive:true})).error,/Refresh/)
  assert.match((await post({op:'create',mapVoting:true,overdrive:1.8})).error,/Refresh/)
  assert.equal((await post({op:'create',mapVoting:true,iceLock:true,overdrive:1.8})).status,409)
  const host=await post({op:'create',mapVoting:true,falseReflection:true,shield:true,iceLock:true,overdrive:1.8})
  assert.equal(host.status,200)
  const join={code:host.code,key:guest,op:'join'}
  assert.equal((await post(join)).status,409)
  assert.equal((await post({...join,mapVoting:true})).status,409)
  const second=await post({...join,key:other,mapVoting:true,falseReflection:true,shield:true,iceLock:true,overdrive:1.8})
  assert.equal(second.paired,true)
  DB.close()
})

test('both room seats and the server agree on a boosted hit, retry and ordinary reply',async()=>{
  const {start,ok,advance}=await setup()
  const r=await start(),s=structuredClone(r.base),m=s.m
  let now=0
  async function play(side,commands){
    const ms=Math.ceil(m.tick*1000/120)
    advance(ms-now);now=ms
    const body={commands,through:m.tick}
    await ok(side,'sync',body)
    await ok(side,'sync',body)
    const rival=await ok(1-side,'sync',{through:m.tick})
    const own=await ok(side)
    assert.deepEqual(own.base.m,rival.base.m)
    assert.deepEqual(own.base.m,m)
    for(const room of [own,rival]){
      const p=new Prediction()
      p.sync(room,m.tick)
      assert.deepEqual(p.match,room.side?mirror(m):m)
    }
  }
  while(m.phase==='ready'||distance(m.players[0],m.ball)>180)step(m,[idle(),idle()])
  step(m,[{...idle(),drive:true,reflect:true},idle()])
  assert.ok(m.ball.boosted)
  assert.equal(m.ball.speed,m.ball.power*1.8)
  await play(0,[[1,m.tick,0,0,8],[2,m.tick,0,0,1]])
  while(m.phase==='rally'&&distance(m.players[1],m.ball)>180)step(m,[idle(),idle()])
  step(m,[idle(),{...idle(),reflect:true}])
  assert.equal(m.rally,2)
  assert.equal(m.ball.speed,m.ball.power)
  assert.equal(m.ball.boosted,false)
  await play(1,[[1,m.tick,0,0,1]])
})

test('room uses selected kits for Ice Lock and both seats agree through a retried freeze and manual release',async()=>{
  const {start,advance,ok}=await setup({kit:13})
  const r=await start(),m=structuredClone(r.base.m)
  assert.deepEqual(m.players.map(p=>p.rime),[true,false])
  let now=0,seq=0
  const send=async(mask)=>{
    const at=Math.ceil(m.tick*1000/120)
    advance(at-now);now=at
    const data={commands:[[++seq,m.tick,0,0,mask]],through:m.tick}
    await ok(0,'sync',data);await ok(0,'sync',data)
    const rival=await ok(1,'sync',{through:m.tick})
    const own=await ok(0)
    for(const client of [own,rival]){
      const p=new Prediction()
      p.sync(client,m.tick)
      assert.deepEqual(p.match,client.side?mirror(m):m)
    }
  }
  while(m.phase==='ready'||distance(m.players[0],m.ball)>169)step(m,[idle(),idle()])
  step(m,[{...idle(),reflect:true},idle()]);await send(1)
  for(let i=0;i<42;i++)step(m,[idle(),idle()])
  step(m,[{...idle(),drive:true},idle()]);await send(8)
  assert.equal(m.ball.ice,96)
  const x=m.ball.x
  for(let i=0;i<36;i++)step(m,[idle(),idle()])
  assert.equal(m.ball.x,x)
  step(m,[{...idle(),drive:true},idle()]);await send(8)
  assert.equal(m.ball.ice,0);assert.equal(m.players[0].driveCd,1200)
})

test('MULK automatically blocks from a single retried Special on both room views',async t=>{
  const {start,advance,ok,db}=await setup({kit:18,name:'Mulk'})
  t.after(()=>db.close())
  const r=await start(),m=structuredClone(r.base.m)
  assert(m.players[0].mulk&&!m.players[0].rime)
  const data={commands:[[1,1,0,0,8]],through:1}
  advance(9) // First live tick, after the network countdown.
  await ok(0,'sync',data);await ok(0,'sync',data)
  for(let i=0;i<224;i++)step(m,[{...idle(),drive:i===0},idle()])
  assert.equal(m.players[0].shieldLeft,3)
  advance(Math.ceil(m.tick*1000/120)-9)
  for(const side of [0,1])await ok(side,'sync',{through:m.tick})
  for(const side of [0,1]){
    const client=await ok(side)
    const p=new Prediction();p.sync(client,m.tick)
    assert.deepEqual(p.match,side?mirror(m):m)
  }
})

test('Direct offers can cross during map voting only with two opt-ins, and survive the vote',async t=>{
  const offer='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n'
  for(const both of [false,true]){
    const {ok,db}=await setup()
    t.after(()=>db.close())
    await ok(1,'join')
    await ok(0,'ready',{direct:true})
    await ok(1,'ready',{direct:both})
    await ok(0,'sync',{epoch:0,signal:offer})
    const packet=await ok(1,'sync',{epoch:0,peek:true})
    assert.equal(packet.stage,'vote')
    assert.equal(packet.signal,both?offer:undefined)
    await ok(1,'vote',{place:'volt',epoch:0,signal:offer+'a=setup:active\r\n'})
    const live=await ok(0,'vote',{place:'volt',epoch:0})
    assert.equal(live.stage,'live')
    assert.equal(live.signal,both?offer+'a=setup:active\r\n':undefined)
    await ok(0,'sync',{connected:true})
    assert.equal((await ok(1,'sync',{connected:true})).signal,undefined)
  }
})

test('a routine journal fold does not hold the reply or overwrite a later input',async t=>{
  const {db,start,advance,ok,host}=await setup()
  t.after(()=>db.close())
  const r=await start()
  for(let n=1;n<20;n++){advance(10);await ok(n%2)}
  const prepare=db.prepare.bind(db)
  let release,work
  const gate=new Promise(resolve=>{release=resolve})
  db.prepare=sql=>{
    const stmt=prepare(sql)
    if(!sql.includes('UPDATE rooms SET session=?,expires=?'))return stmt
    return {bind(...a){return {run:()=>gate.then(()=>stmt.bind(...a).run())}}}
  }
  const out=await room(db,{op:'sync',code:host.code,key:host.key,epoch:1,commands:[[1,20,5,0,1]]},
    ()=>r.start+200,null,{}, {waitUntil:p=>{work=p}})
  assert.ok(work)
  assert.deepEqual(out.body.ack,[1,0])
  db.prepare=prepare
  advance(25)
  await ok(1,'sync',{commands:[[1,21,-5,0,2]]})
  release()
  assert.equal((await work).meta.changes,0)
  assert.deepEqual((await ok(0,'sync',{peek:true})).ack,[1,1])
})

test('Ozen special retries mark one shot for the server and both players',async t=>{
  const {start,advance,ok,db}=await setup({kit:19,name:'Ozen'})
  t.after(()=>db.close())
  const r=await start(),m=structuredClone(r.base.m)
  assert.ok(m.players[0].ozen)
  let sent=0
  for(let tick=1;tick<=260;tick++){
    const fire=!sent&&m.phase==='rally'&&distance(m.players[0],m.ball)<180
    if(fire){
      advance(Math.ceil(tick*1000/120))
      const data={commands:[[1,tick,0,0,9]],through:tick}
      await ok(0,'sync',data);await ok(0,'sync',data)
      sent=tick
    }
    step(m,[{...idle(),reflect:fire,drive:fire},idle()])
  }
  assert.equal(m.ball.marked,true)
  advance(Math.ceil(m.tick*1000/120)-Math.ceil(sent*1000/120))
  for(const side of [0,1]){
    const client=await ok(side,'sync',{through:m.tick})
    const prediction=new Prediction()
    prediction.sync(client,m.tick)
    assert.deepEqual(prediction.match,side?mirror(m):m)
  }
})

import {voteMarks} from '../src/votes.ts'
import {arenas} from '../src/worlds.ts'
test('six arenas preserve each vote, fighter and name through the countdown',async()=>{
 for(const place of arenas){
  const {ok,db}=await setup({kit:18,name:'Vylo'})
  await ok(1,'join',{card:{kit:19,name:'Kairo'}})
  await ok(0,'ready');await ok(1,'ready')
  const cast=await ok(0,'vote',{place,epoch:0})
  assert.deepEqual(voteMarks(cast,place),[{local:true,name:'Vylo',face:'mulk'}])
  const live=await ok(1,'vote',{place,epoch:0})
  assert.equal(live.place,place)
  assert.deepEqual(voteMarks(live,place),[{local:true,name:'Kairo',face:'ozen'},{local:false,name:'Vylo',face:'mulk'}])
  db.close()
 }
})
