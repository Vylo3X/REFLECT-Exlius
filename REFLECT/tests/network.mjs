import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,idle,distance,step,MAX_SPEED,HZ} from '../src/match.ts'
import {snapshot,replay} from '../src/timeline.ts'
import {Prediction} from '../src/online.ts'
import {CourtView} from '../src/presentation.ts'
import {Direct} from '../src/direct.ts'
import {localDB} from '../scripts/local-db.mjs'
import {room} from '../worker/rooms.js'

test('a late return keeps the ball visible, confirmed points start from the contact pose',()=>{
  for(const confirmed of [false,true]){
    const v=new CourtView(),m=fresh()
    m.ball.to=1;m.phase='rally'
    v.reset(m)
    m.phase='point';m.timer=130;m.score[0]=1
    const fx={kind:'score',side:0,x:m.ball.x,h:m.ball.h}
    assert.deepEqual(v.sample(m,0,[fx]),[])
    assert.equal(v.current.phase,'rally')
    assert.deepEqual(v.current.score,[0,0])
    m.timer=54
    if(confirmed){
      const events=v.sample(m,1,[])
      assert.deepEqual(events,[fx])
      assert.equal(v.current.timer,130)
      m.timer=27
      assert.deepEqual(v.sample(m,1,[]),[])
      assert.equal(v.current.timer,65)
    }else{
      m.phase='rally';m.ball.to=0;m.ball.x=213;m.ball.speed=1700;m.score[0]=0
      v.receive([{kind:'hit',side:1,x:213,h:170}])
      const events=v.sample(m,0,[])
      assert.equal(v.current.phase,'rally')
      assert.ok(v.current.ball.x>=774)
      assert.equal(events[0].x,v.current.ball.x)
      for(let i=0;i<50;i++)v.sample(m,0,[])
      assert.equal(v.current.ball.x,m.ball.x)
    }
  }
})

test('two 120 Hz clients and the real room reconcile under 100–450 ms round trips, reordering and loss',async t=>{
  const db=localDB()
  let now=1800000000000
  const call=async data=>{
    const result=await room(db,data,()=>now)
    assert.equal(result.status,200)
    return structuredClone(result.body)
  }
  const host=await call({op:'create'})
  const seat=[host.key,'b'.repeat(32)].map(key=>({key,code:host.code,epoch:1}))
  await call({...seat[1],op:'join'})
  await call({...seat[0],op:'ready'})
  await call({...seat[1],op:'ready'})
  await call({...seat[0],op:'vote',epoch:0,place:'skybreak'})
  const start=await call({...seat[1],op:'vote',epoch:0,place:'skybreak'})
  const players=[0,1].map(side=>{
    const p=new Prediction(),v=new CourtView(),r={...start,side}
    p.sync(r,0);v.reset(p.match)
    return {p,v,r,side}
  })
  const reference=snapshot()
  const events=new Map()
  const later=(t,f)=>events.set(t,[...(events.get(t)||[]),f])
  let worstRaw=0,worstDraw=0,skipped=0,outOfOrder=0,n=0
  const delay=()=>6+(n++*13%22)
  let hits=0
  for(let tick=1;tick<=1800;tick++){
    now=start.start+Math.ceil(tick*1000/HZ)
    for(const f of events.get(tick)||[])await f()
    const inputs=reference.m.players.map((p,i)=>{
      const m=reference.m
      const fire=m.phase==='rally'&&m.ball.to===i&&distance(p,m.ball)<145&&!m.freeze
      if(fire)hits++
      const move=tick<=1440?Math.sign(Math.sin((tick+45*i)/47)):0
      return {...idle(),move,reflect:fire,jump:tick===42+135*i||tick===680+38*i,
        dash:tick===86+21*i||tick===505+120*i}
    })
    step(reference.m,inputs)
    for(const client of players){
      const {p,v,side}=client,view=v.current
      const f={...inputs[side],move:inputs[side].move*(side?-1:1)}
      const old=view.players[1],x=old.x,h=old.h
      const phase=view.phase,bx=view.ball.x,by=view.ball.h
      const e=p.frame(f)
      const raw=p.match
      worstRaw=Math.max(worstRaw,Math.abs(x-raw.players[1].x))
      v.sample(raw,client.r.base.m.score.reduce((a,b)=>a+b),e)
      const dx=Math.abs(old.x-x)
      worstDraw=Math.max(worstDraw,dx)
      if(view.phase!=='ready'||phase==='ready'){
        assert.ok(dx<=15.0001)
        assert.ok(Math.abs(old.h-h)<=11.2501)
      }
      if(phase==='rally'&&view.phase==='rally'){
        assert.ok(Math.hypot(view.ball.x-bx,view.ball.h-by)<=Math.max(MAX_SPEED+1280,view.ball.speed*1.25)/HZ+.0001)
      }
      if(tick%10===0||p.pending.at(-1)?.[1]===tick){
        if((tick+side)%70===0){skipped++;continue}
        const data={...seat[side],op:'sync',commands:structuredClone(p.pending),through:tick}
        later(tick+delay(),async()=>{
          const r=await call(data)
          later(tick+delay(),()=>{
            if(r.now<client.r.now){outOfOrder++;return}
            client.r=r
            v.receive(p.sync(r,p.sim.m.tick))
          })
        })
      }
    }
  }
  assert.ok(skipped>0&&outOfOrder>0&&hits>5)
  const r=await call({...seat[0],op:'sync'})
  const verified=structuredClone(r.base)
  replay(verified,r.commands,1800)
  assert.deepEqual(verified.m,reference.m)
  for(const {p,side} of players){
    p.sync({...r,side},1800)
    assert.deepEqual(p.sim,verified)
  }
  t.diagnostic(JSON.stringify({skipped,outOfOrder,hits,worstRaw,worstDraw}))
  db.close()
})

test('the direct link relays rapid taps, acknowledges ping, and stops on disconnection',async t=>{
  const peers=[],received=[[],[]]
  const before=[global.window,global.RTCPeerConnection]
  global.window=global
  const sdp='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n'
  global.RTCPeerConnection=class{
    constructor(){peers.push(this)}
    createDataChannel(name,opts){
      assert.equal(name,'input')
      assert.deepEqual(opts,{ordered:false,negotiated:true,id:0})
      const index=peers.indexOf(this)
      return this.dc={readyState:'connecting',bufferedAmount:0,
        send:data=>queueMicrotask(()=>peers[1-index].dc.onmessage({data})),
        close(){this.readyState='closed'}}
    }
    async createOffer(){return {type:'offer',sdp}}
    async createAnswer(){return {type:'answer',sdp:sdp+'a=setup:active\r\n'}}
    async setLocalDescription(d){this.localDescription=d}
    async setRemoteDescription(d){this.remoteDescription=d}
    close(){this.closed=true}
  }
  const links=[0,1].map(i=>new Direct(i,()=>{},(e,data)=>received[i].push([e,data])))
  t.after(()=>{
    links.forEach(l=>l.close())
    ;[global.window,global.RTCPeerConnection]=before
  })
  await new Promise(resolve=>setImmediate(resolve))
  links[1].accept(peers[0].localDescription.sdp)
  await new Promise(resolve=>setImmediate(resolve))
  links[0].accept(peers[1].localDescription.sdp)
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(peers.map(pc=>pc.remoteDescription.type),['answer','offer'])
  for(const pc of peers){pc.dc.readyState='open';pc.dc.onopen()}
  await new Promise(resolve=>setImmediate(resolve))
  assert.ok(links.every(l=>l.live&&l.ping>=1))
  links[0].inputs(1,[[1,9,20,0,2]])
  links[0].inputs(1,[[2,10,0,0,0]])
  links[1].inputs(1,[[1,10,0,0,1]])
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(received,[[[1,[[1,10,0,0,1]]]],[[1,[[1,9,20,0,2]]],[1,[[2,10,0,0,0]]]]])
  peers[0].connectionState='failed';peers[0].onconnectionstatechange()
  assert.equal(links[0].live,false)
  assert.equal(peers[0].closed,true)
})

test('a later server answer wins even if an old poll returns last',async()=>{
  const {Connection}=await import('../src/online.ts')
  let current,reason
  const c=new Connection({update:r=>{current=r},failed:message=>{reason=message}})
  const latest={base:snapshot(),side:0,ack:[1,1],epoch:2,stage:'live',now:13100,start:13000,
    paused:0,resumeAt:0,commands:[[],[]],code:'100001'}
  latest.base.m.tick=9
  const old={...latest,now:13040,base:snapshot()}
  c.receive(latest,performance.now())
  for(const stale of [old,{...old,epoch:1,now:14000},{...old,now:13200,ack:[1,0]}])
    c.receive(stale,performance.now())
  assert.equal(current,latest)
  assert.ok(c.game.sim.m.tick>=12&&c.game.sim.m.tick<20)
  const original=global.window
  try{
    global.window=global
    c.receive({...old,now:13250,stage:'left',left:1},performance.now())
    assert.match(reason,/rival left/)
  }finally{global.window=original}
})

test('original touch sounds are short, finite, quiet at both ends and safe to mix',async()=>{
  const {impact}=await import('../src/feedback.ts')
  for(const key of ['dash','jump','miss','hit','perfect','serve','score']){
    const buffer=impact(key,48000)
    assert.ok(buffer.length<48000*.31&&buffer.length>1000)
    assert.ok(buffer.every(x=>Number.isFinite(x)&&Math.abs(x)<.55))
    assert.ok(buffer.some(x=>Math.abs(x)>.02))
    assert.ok(Math.abs(buffer[0])+Math.abs(buffer.at(-1))<.001)
  }
})

// Both controllers see only their own rendered court. A reaction is queued
// on a 60 Hz frame and performed after 125 ms. No access to future returns.
test('a close-range volley stays playable from visual cues at 200 ms with variable delivery',async t=>{
  const db=localDB()
  t.after(()=>db.close())
  let now=1800000000000
  const call=async data=>{
    const result=await room(db,data,()=>now)
    assert.equal(result.status,200)
    return structuredClone(result.body)
  }
  const host=await call({op:'create'})
  const seat=[host.key,'b'.repeat(32)].map(key=>({key,code:host.code,epoch:1}))
  await call({...seat[1],op:'join'})
  await call({...seat[0],op:'ready'})
  await call({...seat[1],op:'ready'})
  await call({...seat[0],op:'vote',epoch:0,place:'skybreak'})
  const start=await call({...seat[1],op:'vote',epoch:0,place:'skybreak'})
  const players=[0,1].map(side=>{
    const p=new Prediction(),v=new CourtView(),r={...start,side}
    p.sync(r,0);v.reset(p.match)
    return {p,v,r,side,task:-1,poll:false,lastWrite:-100}
  })
  const events=new Map()
  const later=(at,f)=>events.set(at,[...(events.get(at)||[]),f])
  let n=0,clock=0
  const delay=()=>Math.round(12*(1+((n++*13%17-8)/50)))
  for(clock=1;clock<=3000;clock++){
    now=start.start+Math.ceil(clock*1000/HZ)
    for(const f of events.get(clock)||[])await f()
    for(const client of players){
      const {p,v,side}=client,m=v.current
      const [a,b]=[m.players[0],m.ball]
      const lit=m.phase==='rally'&&b.to===0&&!a.cd&&distance(a,b)<=202+b.speed*.115
      if(clock%2===0&&lit&&client.task<0)client.task=clock+15
      const tap=client.task===clock
      if(tap)client.task=-1
      const e=p.frame({...idle(),reflect:tap,move:1})
      v.sample(p.match,client.r.base.m.score.reduce((a,b)=>a+b),e)
      const change=p.pending.at(-1)?.[1]===clock
      const normal=!client.poll
      if(normal||change){
        if(normal)client.poll=true
        const send=(extra=false)=>{
          const peek=!p.pending.length&&(extra||clock-client.lastWrite<42)
          if(!peek)client.lastWrite=clock
          const data={...seat[side],op:'sync',commands:structuredClone(p.pending),through:clock,pace:200,peek}
          later(clock+delay(),async()=>{
            const r=await call(data)
            later(clock+delay(),()=>{
              if(normal&&!extra)client.poll=false
              if(r.now<client.r.now)return
              client.r=r
              v.receive(p.sync(r,p.sim.m.tick))
            })
          })
        }
        send()
        if(normal&&m.ball.to===1&&(m.phase==='rally'||m.phase==='point'))later(clock+12,()=>send(true))
      }
    }
  }
  const r=await call({...seat[0],op:'sync',peek:true})
  assert.equal(r.base.m.latency,200)
  assert.ok(r.base.m.best>=30)
  assert.ok(r.base.m.players[1].x-r.base.m.players[0].x<=601)
  t.diagnostic('Best close-range rally at 200 ms was '+r.base.m.best+' returns')
})

test('an immediate reflect bypasses the 34 ms poll timer and a queued second tap flushes as soon as a lane frees',async t=>{
  const {Connection}=await import('../src/online.ts')
  const original=[global.window,global.fetch,global.document]
  global.window=global;global.document={hidden:false}
  const c=new Connection({update:()=>{},failed:()=>{}})
  const r={base:snapshot(),side:0,ack:[0,0],epoch:1,stage:'live',now:10000,start:10000,
    paused:0,resumeAt:0,commands:[[],[]],code:'100001'}
  const calls=[]
  global.fetch=(_,opts)=>new Promise(resolve=>calls.push({data:JSON.parse(opts.body),resolve}))
  t.after(()=>{
    c.close(false)
    for(const job of calls)job.resolve(Response.json(r))
    ;[global.window,global.fetch,global.document]=original
  })
  c.receive(r,performance.now())
  c.began=performance.now()
  const press=button=>{c.game.capture({...idle(),[button]:true});c.changed()}
  press('reflect')
  assert.equal(calls.length,1)
  press('jump')
  press('dash')
  assert.equal(calls.length,2)
  calls[1].resolve(Response.json({...r,now:10001,ack:[2,0]}))
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(calls.length,3)
  assert.deepEqual(calls[2].data.commands,[[3,1,0,0,4]])
})
