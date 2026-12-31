import {test} from 'node:test'
import assert from 'node:assert/strict'
import {impact,bakeBank,Feedback} from '../src/feedback.ts'
import {intensity,perfectStop,recoil} from '../src/feel.ts'
import {Motion} from '../src/motion.ts'
import {fresh,idle,step,MAX_SPEED,DT} from '../src/match.ts'

const hit={kind:'hit',side:0,x:395,h:110,perfect:true}
const rms=x=>Math.sqrt(x.reduce((n,s)=>n+s*s,0)/x.length)
const bank=bakeBank(samples=>Buffer.from(samples.buffer).toString('base64'))

test('impact strength builds with the rally, agrees on shortened flights and resets at a point',()=>{
  const m=fresh()
  m.phase='rally'
  let prior=0
  for(let i=1;i<=21;i++){
    m.rally=i
    m.ball.power=Math.min(MAX_SPEED,820*1.08**(i-1))
    m.ball.speed=m.ball.power
    const level=intensity(m)
    assert.ok(level>=prior&&level<=1)
    prior=level
    m.ball.speed=520
    assert.equal(intensity(m),level)
  }
  assert.equal(prior,1)
  m.phase='point'
  assert.equal(intensity(m),0)
})

test('both fighters animate through the seven simulation ticks of perfect contact',()=>{
  const m=fresh(),p=m.players[0],rigs=[new Motion(),new Motion()]
  m.phase='rally';Object.assign(m.ball,{x:397,h:110,speed:850,vx:-850})
  const sample=()=>rigs.forEach((rig,i)=>rig.sample(m.players[i],m,DT,0,m.players[i].x,0))
  sample()
  const events=step(m,[{...idle(),reflect:true},idle()])
  assert.equal(m.freeze,7)
  assert.equal(events[0].perfect,true)
  rigs[0].event(p,events[0])
  const ball=structuredClone(m.ball)
  for(let i=7;i>0;i--){
    assert.equal(perfectStop(m),true)
    const before=structuredClone(m)
    const hems=rigs.map(rig=>rig.hem)
    sample()
    assert.deepEqual(m,before)
    rigs.forEach((rig,j)=>assert.notEqual(rig.hem,hems[j]))
    step(m,[idle(),idle()])
    assert.deepEqual(m.ball,ball)
  }
  assert.equal(perfectStop(m),false)
  assert.ok(rigs[0].strike>.95)
  step(m,[idle(),idle()])
  assert.notEqual(m.ball.x,ball.x)
  m.ball.perfect=false;m.freeze=3
  assert.equal(perfectStop(m),false)
})

test('camera kick is short, mirrored, and absent on ordinary strikes',()=>{
  for(let ms=0;ms<160;ms++){
    const age=ms/1000
    const x=recoil(hit,age,1)
    assert.ok(Math.abs(x)<5.2)
    assert.ok(recoil({...hit,side:1},age,1)===-x)
    assert.equal(recoil({...hit,perfect:false},age,1),0)
    if(ms>=112)assert.equal(x,0)
  }
  assert.ok(recoil(hit,0,1)>0&&recoil({...hit,kind:'score'},0,0)>0)
})

test('packed impact and decider clips are distinct, peak-limited and have no hard edge',()=>{
  const clips=Object.values(bank).flat()
  assert.equal(new Set(clips).size,clips.length)
  assert.equal(clips.length,22)
  for(const packed of clips){
    const samples=Buffer.from(packed,'base64')
    let peak=0
    for(let i=0;i<samples.length;i+=2)peak=Math.max(peak,Math.abs(samples.readInt16LE(i)))
    assert.ok(peak>1000&&peak<16384)
    assert.equal(samples.readInt16LE(0),0)
    assert.ok(Math.abs(samples.readInt16LE(samples.length-2))<40)
  }
  for(const key of ['hit','perfect']){
    const body=level=>rms(impact(key,24000,level).slice(1080,2160))
    assert.ok(body(1)>1.1*body(0))
  }
  // Compare the same 125–180 ms window, before the shorter clip ends.
  assert.ok(rms(impact('perfect',24000).slice(3000,4320))>2*rms(impact('hit',24000).slice(3000,4320)))
})

test('one decider cue, bounded voices, immediate mute and optional local-only vibration',t=>{
  const played=[],pulses=[]
  let created=0
  const define=(root,key,value)=>{
    const prev=Object.getOwnPropertyDescriptor(root,key)
    Object.defineProperty(root,key,{value,configurable:true})
    t.after(()=>{if(prev)Object.defineProperty(root,key,prev);else delete root[key]})
  }
  define(globalThis,'document',{hidden:false})
  define(navigator,'vibrate',pulse=>pulses.push(pulse))
  define(globalThis,'AudioContext',class{
    state='running'
    createBuffer(_,size,rate){
      const samples=new Float32Array(size)
      return {getChannelData:()=>samples,duration:size/rate}
    }
    createBufferSource(){
      created++
      return {playbackRate:{value:1},connect(){},start(){played.push(this)},
        stop(){this.stopped=true},disconnect(){this.off=true}}
    }
  })
  const m=fresh(),f=new Feedback(bank)
  f.enable()
  assert.equal(created,3)
  f.ready(m)
  m.phase='point';m.score=[4,4];f.ready(m)
  assert.equal(played.length,0)
  m.phase='ready';m.timer=114
  for(let i=0;i<50;i++)f.ready(m)
  assert.equal(played.length,1)
  assert.ok(played[0].buffer.duration>.5)
  assert.equal(created,3)
  played[0].onended()
  assert.equal(created,4)
  m.phase='rally';m.rally=20;m.ball.speed=MAX_SPEED
  f.event(hit,m)
  assert.ok(played.at(-1).playbackRate.value>1)
  assert.equal(created,4)
  assert.equal(pulses.length,0)
  f.vibration=true
  f.event({...hit,side:1},m)
  assert.equal(pulses.length,0)
  f.event(hit,m);f.event(hit,m)
  assert.deepEqual(pulses,[[10,18,14]])
  for(let i=0;i<6;i++)f.play('jump')
  assert.equal(played.filter(s=>!s.off).length,3)
  f.audio=false
  assert.ok(played.every(s=>s.off))
  const n=played.length
  f.play('hit');f.reset()
  f.event({...hit,perfect:false},m)
  assert.equal(played.length,n)
  assert.equal(pulses.at(-1),12)
  f.audio=true;f.reset()
  m.phase='ready';f.ready(m)
  assert.equal(played.length,n+1)
  document.hidden=true
  f.event(hit,m)
  assert.equal(played.length,n+1)
})
