import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Motion, solve} from '../src/motion.ts'
import {FrameMeter, resolution} from '../src/display.ts'
import {fresh, step, idle, distance} from '../src/match.ts'

const gap=(u,v)=>Math.hypot(u.x-v.x,u.y-v.y)
function checkLimb(l,a,b){
  assert.ok(Math.abs(gap(l.base,l.joint)-a)<.0001)
  assert.ok(Math.abs(gap(l.joint,l.end)-b)<.0001)
}
test('limbs are finite at the shoulder, at the hip and beyond full extension',()=>{
  const rig=new Motion()
  for(const [a,b,sign,part] of [[47,54,-1,rig.arms[0]],[65,63,1,rig.legs[0]]]){
    for(const x of [0,-500,350,0]){
      part.end.x=x;part.end.y=0
      solve(part,0,0,a,b,sign)
      checkLimb(part,a,b)
    }
  }
})
test('running makes continuous strides, feet lift and plant, then settle on release',()=>{
  const rig=new Motion(),m=fresh(),p=m.players[0]
  const frames=new Set()
  let plants=0
  p.vx=430
  for(let i=0;i<120;i++){
    rig.sample(p,m,1/60,0,p.x,0)
    if(i<60)continue
    const shoe=rig.legs[0].end
    if(Math.abs(shoe.y+16)<.01)plants++
    frames.add([shoe.x.toFixed(1),shoe.y.toFixed(1)].join('/'))
  }
  assert.ok(frames.size>50)
  assert.ok(plants>=15 && plants<40)
  p.vx=0
  for(let i=0;i<40;i++)rig.sample(p,m,1/60,0,p.x,0)
  assert.ok(rig.weight<.001)
})
test('a jump tucks the knee and landing bends then returns to guard',()=>{
  const rig=new Motion(),m=fresh(),p=m.players[0]
  for(let i=0;i<15;i++)rig.sample(p,m,1/60,220,p.x,0)
  assert.ok(rig.legs[0].end.y<-70)
  for(let i=0;i<5;i++)rig.sample(p,m,1/60,0,p.x,0)
  assert.ok(rig.hipY>-110)
  for(let i=0;i<20;i++)rig.sample(p,m,1/60,0,p.x,0)
  assert.ok(rig.hipY<-115)
})
test('a sudden high return blends out of the running swing and recovers',()=>{
  const m=fresh(),p=m.players[0],rig=new Motion()
  p.vx=480;m.phase='rally'
  for(let i=0;i<60;i++)rig.sample(p,m,1/120,0,p.x,0)
  p.swing=26;p.pose=3
  for(let i=0;i<9;i++)rig.sample(p,m,1/120,0,p.x,0)
  p.swing=0;p.pose=4
  rig.event(p,{kind:'hit',side:0,x:p.x+164,h:184})
  const before=structuredClone(m)
  let minY=0
  for(let i=0;i<60;i++){
    const old={...rig.legs[0].end}
    rig.sample(p,m,1/120,0,p.x,0)
    assert.ok(gap(rig.legs[0].end,old)<55)
    minY=Math.min(minY,rig.legs[0].end.y)
  }
  assert.ok(minY<-150)
  assert.ok(rig.legs[0].end.y>-90)
  assert.deepEqual(m,before)
})
test('30, 60, 90 and 120 Hz pose sampling leaves the same 120 Hz match result',()=>{
  let ref
  for(const hz of [30,60,90,120]){
    const rigs=[new Motion(),new Motion()],m=fresh()
    for(let k=1;k<=10*hz;k++){
      while(m.tick<Math.floor(k*120/hz)){
        const inputs=m.players.map(p=>({...idle(),move:Math.sin(m.tick/40+p.side*2),
          jump:m.tick%226===p.side*154,dash:m.tick%523===p.side*96,
          aim:Math.floor(m.tick/5)%3-1,reflect:m.ball.to===p.side&&distance(p,m.ball)<230}))
        for(const e of step(m,inputs))rigs[e.side].event(m.players[e.side],e)
        assert.notEqual(m.phase,'over')
      }
      for(const p of m.players){
        const r=rigs[p.side]
        r.sample(p,m,1/hz,p.h,p.x,0)
        for(const leg of r.legs){
          checkLimb(leg,65,63)
          assert.ok(leg.end.y<=p.h-16+.001)
        }
        for(const arm of r.arms)checkLimb(arm,47,54)
      }
    }
    assert.ok(m.best>0)
    if(ref)assert.deepEqual(m,ref)
    ref=m
  }
})
test('the meter measures display cadence and excludes paused time',()=>{
  const meter=new FrameMeter()
  for(const hz of [30,60,90,120]){
    meter.reset()
    for(let i=0;i<=hz;i++)meter.frame(1000*i/hz)
    assert.equal(meter.fps,hz)
    assert.equal(meter.frame(50000),false)
  }
})
test('quality adapts after sustained slowdown and recovers gradually',()=>{
  const meter=new FrameMeter()
  let t=0
  const run=(hz,seconds)=>{for(let i=0;i<hz*seconds;i++)meter.frame(t+=1000/hz)}
  run(54,1);assert.equal(meter.level,0)
  run(54,1);assert.equal(meter.level,1)
  run(35,4);assert.equal(meter.level,2)
  run(60,5);assert.equal(meter.level,2)
  run(60,10);assert.equal(meter.level,1)
  run(60,15);assert.equal(meter.level,0)
})
test('full HD canvas keeps 1080 lines at every supported aspect',()=>{
  for(const [w,h] of [[844,390],[740,360],[1600,900],[2400,1080]]){
    const size=resolution(w,h)
    assert.equal(size.height,1080)
    assert.equal(size.width,Math.round(1080*w/h))
  }
})

test('high refresh phones shed work before a decline reaches 60 Hz',()=>{
  const meter=new FrameMeter()
  let t=0
  for(const hz of [120,110,95,80,72,68,65,62]){
    for(let i=0;i<hz;i++)meter.frame(t+=1000/hz)
  }
  assert.ok(meter.level>0)
  assert.ok(meter.fps>=60&&meter.fps<=66)
})
test('a 60 Hz display ignores one hitch, responds to persistent 57 FPS, and still reports real frames',()=>{
  const meter=new FrameMeter()
  let t=0
  function run(hz,seconds){for(let i=0;i<hz*seconds;i++)meter.frame(t+=1000/hz)}
  run(60,2);t+=28;run(60,2)
  assert.equal(meter.level,0)
  run(57,3)
  assert.ok(meter.level>=1)
  assert.equal(meter.fps,57)
  run(45,2)
  assert.equal(meter.level,2)
  assert.equal(meter.fps,45)
})

test('Phaser delivers every available frame at 60, 90, 120 and 144 Hz',async()=>{
  const {default:TimeStep}=await import('phaser/src/core/TimeStep.js')
  const {COURT_FPS}=await import('../src/display.ts')
  const prior=globalThis.window
  try{
    globalThis.window={performance:{now:()=>0}}
    for(const hz of [60,90,120,144]){
      const loop=new TimeStep({},COURT_FPS)
      const meter=new FrameMeter()
      let fire,frames=0
      // Feed synthetic display timestamps into Phaser's chosen step function.
      loop.raf.start=(step,timer)=>{assert.equal(timer,false);fire=step}
      loop.start((now,dt)=>{
        assert.ok(Math.abs(dt-1000/hz)<1e-6)
        meter.frame(now)
        frames++
      })
      assert.equal(loop.targetFps,120)
      assert.equal(loop.hasFpsLimit,false)
      assert.equal(loop.smoothStep,false)
      for(let i=1;i<=hz*10;i++)fire(1000*i/hz)
      assert.equal(frames,hz*10)
      assert.equal(meter.fps,hz)
    }
  }finally{
    if(prior===undefined)delete globalThis.window
    else globalThis.window=prior
  }
})
