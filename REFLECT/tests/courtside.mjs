import {coverScale,coverX,strikePose} from '../src/cover.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Warmup} from '../src/warmup.ts'
import {Tour,sampleBook} from '../src/tour.ts'
import {addResult,guest,progress} from '../src/career.ts'
import {fresh} from '../src/match.ts'
import {Motion} from '../src/motion.ts'
import {ONYX,normalizeKit,kitTone,rivalKit,withJersey,colors} from '../src/kit.ts'

test('old kits map to ivory ONYX and every mirror match has contrasting jackets',()=>{
  for(let i=0;i<8;i++)assert.equal(normalizeKit(i),ONYX)
  for(let tone=0;tone<colors.length;tone++){
    const kit=withJersey(tone)
    assert.equal(kitTone(kit),tone)
    assert.notEqual(kitTone(rivalKit(kit,kit)),tone)
    assert.equal(rivalKit(kit,withJersey((tone+1)%5)),withJersey((tone+1)%5))
  }
})

const noop={beforeTick(){},tick(){}}
test('both sides return and jump on the warm-up court for a full 20 minute session',()=>{
  let hits=[0,0],aerial=[0,0],perfect=0
  const w=new Warmup(),real=fresh(),record=guest()
  const painter={beforeTick(m){assert.notEqual(m,real)},tick(m,events){
    for(const e of events){
      assert.notEqual(e.kind,'score')
      if(e.kind==='hit'){
        hits[e.side]++
        if(m.players[e.side].h>0)aerial[e.side]++
        if(e.perfect)perfect++
      }
    }
  }}
  for(let n=0;n<60*1200;n++){
    w.advance(1/60,false,false,painter)
    assert.ok(w.alpha>=0&&w.alpha<1)
    assert.ok(w.tempo>0&&w.tempo<=1)
  }
  assert.ok(hits.every(count=>count>500))
  assert.ok(aerial.every(count=>count>100))
  assert.ok(perfect>100)
  assert.deepEqual(real,fresh())
  assert.deepEqual(record,guest())
  assert.deepEqual(w.state.score,[0,0])
})
test('profile freezes the same rally, reaches the visor gesture and returns smoothly at all display rates',()=>{
  for(const hz of [30,60,90,120,144]){
    const w=new Warmup(),dt=1/hz
    for(let i=0;i<2.3*hz;i++)w.advance(dt,false,false,noop)
    const before=structuredClone(w.state)
    let high=0,last=0
    for(let i=0;i<hz*2;i++){
      w.advance(dt,true,false,noop)
      assert.ok(w.view.close>=last&&w.view.close-last<3*dt)
      last=w.view.close
      high=Math.max(high,w.view.gesture)
    }
    assert.equal(w.view.close,1);assert.equal(high,1)
    assert.deepEqual(w.state,before)
    for(let i=0;i<hz*.45;i++)w.advance(dt,false,false,noop)
    assert.deepEqual(w.state,before)
    for(let i=0;i<hz*.28;i++)w.advance(dt,false,false,noop)
    assert.equal(w.view.close,0);assert.ok(w.state.tick>before.tick)
  }
})
test('reduced motion, performance mode, rapid reversals and background stalls are bounded',()=>{
  const w=new Warmup(),initial=w.state.tick
  for(let i=0;i<50;i++)w.advance(.2,true,true,noop)
  assert.equal(w.view.close,1);assert.equal(w.view.gesture,0)
  w.advance(.1,false,true,noop)
  assert.equal(w.view.close,0);assert.equal(w.state.tick,initial)
  w.advance(12,false,false,noop)
  assert.ok(w.state.tick-initial<=6)
  for(let i=0;i<500;i++){
    w.advance(1/60,i%17<7,false,noop)
    assert.ok(w.view.close>=0&&w.view.close<=1)
  }
  w.advance(.016,true,false,noop,true)
  assert.equal(w.view.close,1)
  w.advance(.016,false,false,noop,true)
  assert.equal(w.view.close,0)
})
test('profile pose keeps wrists, forearms, legs and planted feet attached',()=>{
  const m=fresh(),p=m.players[0],f=new Motion()
  for(let i=0;i<720;i++){
    const t=i/120
    const g=Math.min(1,Math.max(0,1-Math.abs(1-t)*2))
    if(i===330||i===540)f.event({...p,pose:i===330?4:3},{kind:'hit',side:0,x:p.x+162,h:150})
    f.sample(p,m,1/120,0,p.x,0,1,1,g)
    for(const [a,b,c] of [[f.arms,47,54],[f.legs,65,63]])for(const l of a){
      assert.ok(Math.abs(Math.hypot(l.base.x-l.joint.x,l.base.y-l.joint.y)-b)<.001)
      assert.ok(Math.abs(Math.hypot(l.end.x-l.joint.x,l.end.y-l.joint.y)-c)<.001)
    }
    if(i===120)assert.ok(f.arms[0].end.y<-200)
    assert.ok(f.legs[1].end.y<=-15.99)
  }
})
test('the sample tour uses elapsed time, handles manual steps and has no shared player state',()=>{
  const x=new Tour(),sequence=[]
  for(let i=0;i<167;i++){
    const m=x.advance(.101)
    if(m)sequence.push(m)
  }
  assert.deepEqual(sequence,['rally','profile','kick','locker','iris','volt','history','victory','finish'])
  assert.ok(x.done);assert.equal(x.advance(10,true),undefined)
  const y=new Tour()
  assert.equal(y.advance(0),'rally')
  for(let i=0;i<50;i++)assert.equal(y.advance(0),undefined)
  for(const event of sequence.slice(1))assert.equal(y.advance(0,true),event)
  const account=guest(),demo=sampleBook(100000000)
  assert.deepEqual(progress(demo),{xp:3800,level:8,within:300})
  assert.equal(demo.recent.length,5)
  const win=demo.recent[0]
  addResult(demo,{...win,id:'second'})
  assert.equal(sampleBook(100000000).recent.length,5)
  assert.equal(progress(account).xp,0)
})


test('title palm strike keeps fixed limb lengths and the orb stays clear of the buttons during a strike',()=>{
  const rig=new Motion()
  for(const hz of [30,60,90,120])for(let frame=0;frame<4*hz;frame++){
    const t=frame/hz
    const pose=strikePose(rig,t,t%1.1,false)
    for(const [pair,upper,lower] of [[rig.arms,47,54],[rig.legs,65,63]])for(const l of pair){
      assert.ok(Math.abs(Math.hypot(l.base.x-l.joint.x,l.base.y-l.joint.y)-upper)<1e-5)
      assert.ok(Math.abs(Math.hypot(l.joint.x-l.end.x,l.joint.y-l.end.y)-lower)<1e-5)
    }
    for(const ratio of [1.48,1.78,2.165,2.55]){
      const scale=coverScale(ratio*900,900)
      const right=coverX+(pose.orbX+36+6*pose.drive)*scale/(ratio*900)
      const left=coverX+(rig.arms[1].end.x-16)*scale/(ratio*900)
      assert.ok(right<.75&&left>.303)
      assert.ok(462+pose.lift+(pose.orbY-36-6*pose.drive)*scale>168)
      assert.ok(462+pose.lift+(rig.legs[1].end.y+34)*scale<720)
    }
  }
})
test('reduced motion keeps the same pose, jersey and ball on every title frame',()=>{
  const rig=new Motion()
  const start=strikePose(rig,0,0,true),body=structuredClone(rig)
  for(const t of [.145,.23,.34,.57,1,3,90]){
    assert.deepEqual(strikePose(rig,t,t,true),start)
    assert.deepEqual(structuredClone(rig),body)
  }
})
