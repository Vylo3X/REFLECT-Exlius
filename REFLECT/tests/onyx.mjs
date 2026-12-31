import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,idle,step,DRIVE_CD,MAX_SPEED,UNIT_SPEED,HZ,distance} from '../src/match.ts'
import {mirror,replay} from '../src/timeline.ts'
import {Bot} from '../src/bot.ts'
import {validControls} from '../src/direct.ts'
import {Prediction} from '../src/online.ts'
import {CourtView} from '../src/presentation.ts'
import {Motion} from '../src/motion.ts'
import {ONYX,colors,normalizeKit,rivalKit,fighters} from '../src/kit.ts'

function rally(power=1000,latency=0,perfect=false){
  const m=fresh()
  m.phase='rally';m.latency=latency
  Object.assign(m.ball,{x:m.players[0].x+(perfect?115:185),h:125,vx:-power,vy:0,speed:power,power})
  return m
}
const tap=()=>({...idle(),reflect:true})
const arm=()=>({...idle(),drive:true})
const strike=()=>({...tap(),drive:true})
const wait=m=>step(m,[idle(),idle()])
test('old profiles and matched jackets resolve to distinct ONYX outfits',()=>{
  assert.deepEqual(fighters,['ONYX','RIME','MULK','OZEN'])
  for(let k=0;k<ONYX;k++)assert.equal(normalizeKit(k),ONYX)
  for(let k=ONYX;k<ONYX+colors.length;k++){
    assert.equal(normalizeKit(k),k)
    assert.notEqual(rivalKit(k,k),k)
    assert.equal(rivalKit(k,9),k===9?8:9)
  }
})
test('Overdrive is one 1.8× flight for normal, perfect, high-speed and latency-adjusted returns',()=>{
  for(const power of [570,1000,MAX_SPEED])for(const latency of [0,220])for(const perfect of [false,true]){
    const m=rally(power,latency,perfect),normal=structuredClone(m)
    const [charge,hit]=step(m,[strike(),idle()])
    step(normal,[tap(),idle()])
    assert.equal(charge.kind,'drive')
    assert.equal(hit.kind,'hit')
    assert.equal(hit.perfect,perfect)
    assert.equal(hit.boosted,true)
    assert.equal(m.ball.speed,normal.ball.speed*1.8)
    assert.equal(m.ball.power,normal.ball.power)
    assert.ok(Math.abs(Math.hypot(m.ball.vx,m.ball.vy)-m.ball.speed)<1e-8)
    assert.equal(m.players[0].armed,false)
    assert.equal(m.players[0].driveCd,8*HZ)
    assert.equal(m.ball.to,1)
    assert.equal(mirror(m).players[1].driveCd,8*HZ)
    assert.equal(mirror(m).ball.boosted,true)
    for(const s of [normal,m]){
      while(s.freeze)wait(s)
      Object.assign(s.ball,{x:s.players[1].x-155-s.ball.speed/HZ,h:112,vx:s.ball.speed,vy:0})
      const result=step(s,[idle(),tap()])
      assert.equal(result[0].kind,'hit')
      assert.equal(result[0].boosted,false)
      assert.equal(s.ball.to,0)
      assert.equal(s.ball.boosted,false)
    }
    assert.equal(m.ball.speed,normal.ball.speed)
    assert.equal(m.ball.power,normal.ball.power)
  }
})
test('charging survives an early swing, a feint and a second tap, with no extra uses during cooldown',()=>{
  const m=fresh()
  assert.equal(step(m,[arm(),arm()]).length,2)
  while(m.phase==='ready')wait(m)
  step(m,[strike(),strike()])
  for(let i=0;i<30;i++)wait(m)
  for(const p of m.players){assert.ok(p.armed);assert.equal(p.driveCd,0)}
  assert.equal(m.rally,0)
  while(distance(m.players[0],m.ball)>175)wait(m)
  step(m,[tap(),idle()])
  assert.equal(m.players[0].driveCd,DRIVE_CD)
  while(m.freeze)wait(m)
  step(m,[arm(),idle()])
  assert.equal(m.players[0].armed,false)
  while(m.phase==='rally'&&distance(m.players[1],m.ball)>175)wait(m)
  step(m,[idle(),tap()])
  assert.equal(m.rally,2)
  assert.equal(m.ball.speed,m.ball.power*1.8)
  assert.equal(m.players[1].driveCd,DRIVE_CD)
  while(m.phase==='rally'||m.phase==='point')wait(m)
  assert.equal(m.phase,'ready')
  assert.equal(m.ball.boosted,false)
  for(const p of m.players){assert.ok(!p.armed);assert.equal(p.driveCd,0)}
  assert.equal(step(m,[arm(),arm()]).length,2)
})
test('Overdrive becomes ready after exactly eight seconds of active play',()=>{
  const m=rally()
  step(m,[strike(),idle()])
  while(m.freeze)wait(m)
  for(let i=0;i<8*HZ-1;i++){
    m.ball.x=800
    step(m,[arm(),idle()])
    assert.equal(m.players[0].armed,false)
  }
  assert.equal(m.players[0].driveCd,1)
  assert.equal(step(m,[arm(),idle()])[0].kind,'drive')
  assert.equal(m.players[0].driveCd,0)
})
test('a charge during hit pause survives replay, prediction and the direct connection',()=>{
  const pred=new Prediction()
  pred.sim.m=rally()
  const source=structuredClone(pred.sim)
  pred.frame(strike())
  assert.equal(pred.pending[0][4],9)
  assert.equal(pred.match.ball.boosted,true)
  assert.equal(validControls(pred.pending,1),true)
  assert.equal(validControls([[1,1,0,0,15]],1),true)
  assert.equal(validControls([[1,1,0,0,16]],1),false)
  const remote=[1,2,0,0,8]
  const room={base:source,commands:[[],[]],side:0,stage:'live',epoch:0,ack:[0,0]}
  pred.remote(room,0,[remote])
  while(pred.match.tick<6)pred.frame(idle())
  const ref=structuredClone(source)
  replay(ref,[pred.pending,[remote]],6)
  assert.deepEqual(pred.sim,ref)
  assert.equal(pred.match.players[1].armed,true)
  assert.equal(pred.sim.held[1].drive,false)
})
test('the visible ball tracks the fastest boosted crossing without clipping or skipping contact',()=>{
  const m=rally(MAX_SPEED)
  const view=new CourtView()
  step(m,[strike(),idle()]);view.reset(m)
  assert.equal(m.ball.speed,(MAX_SPEED+UNIT_SPEED/10)*1.8)
  for(let n=0;n<90&&m.phase==='rally';n++){
    const events=wait(m)
    view.sample(m,1,events)
    assert.ok(Math.abs(m.ball.x-view.current.ball.x)<1e-6)
    assert.ok(Math.abs(m.ball.h-view.current.ball.h)<1e-6)
  }
  assert.equal(m.phase,'point')
  assert.deepEqual(m.score,[1,0])
})
test('the bot can charge and ONYX uses a palm strike even for high perfect returns',()=>{
  let count=0
  for(let seed=1;seed<=150;seed++){
    const m=rally()
    m.rally=3;m.ball.to=1
    const bot=new Bot(seed)
    if(bot.input(m).drive)count++
    m.players[1].driveCd=1
    assert.ok(!bot.input(m).drive)
  }
  assert.ok(count>0&&count<150)
  const m=rally(1000,0,true),rig=new Motion()
  const [,hit]=step(m,[{...strike(),aim:1},idle()])
  rig.event(m.players[0],hit)
  for(let n=0;n<6;n++)rig.sample(m.players[0],m,1/60,0,m.players[0].x,0)
  assert.ok(rig.palm>.9)
  assert.equal(m.ball.aim,1)
})
