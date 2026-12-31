import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Music} from '../src/music.ts'
import {Feedback} from '../src/feedback.ts'

function audio(t){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{hidden:false}})
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'document',previous);else delete globalThis.document})
  const played=[],levels=[]
  const context={
    state:'running',destination:{},currentTime:0,
    createGain:()=>({connect(){},gain:{cancelScheduledValues(){},setValueAtTime(){},setTargetAtTime(x){levels.push(x)}}}),
    decodeAudioData:async()=>({duration:60}),
    createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n)}),
    createBufferSource:()=>({connect(){},disconnect(){},start(_,offset){this.offset=offset;played.push(this)},stop(){this.stopped=true}})
  }
  return {context,played,levels}
}

test('one music download, lowered match mix, and a continuous playhead across hiding and muting',async t=>{
  const {context:c,played,levels}=audio(t)
  const requests=t.mock.method(globalThis,'fetch',async()=>new Response('theme'))
  const music=new Music()
  music.mix(0,false);music.unlock(c)
  assert.equal(requests.mock.callCount(),0)
  music.mix(.5,false);music.unlock(c);music.unlock(c)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(requests.mock.callCount(),1)
  assert.equal(played[0].loop,true)
  assert.equal(levels.at(-1),.5)
  music.mix(.5,true)
  assert.ok(levels.at(-1)>0&&levels.at(-1)<.5)
  assert.equal(played.length,1)
  c.currentTime=63
  document.hidden=true;music.mix(.5,true)
  assert.equal(played[0].stopped,true)
  c.currentTime=100
  document.hidden=false;music.mix(.5,false)
  assert.equal(played[1].offset,3)
  c.currentTime=104
  music.mix(0,false)
  assert.equal(played[1].stopped,true)
  music.mix(.4,false);music.unlock(c)
  assert.equal(played[2].offset,7)
  assert.equal(requests.mock.callCount(),1)
})

test('muting while the theme loads cannot start it in the background',async t=>{
  const {context:c,played}=audio(t)
  t.mock.method(globalThis,'fetch',async()=>new Response('theme'))
  const music=new Music()
  music.mix(.5,false);music.unlock(c);music.mix(0,false)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(played.length,0)
  music.mix(.5,false)
  assert.equal(played.length,1)
})

test('four short menu clips use the effects switch and leave the theme context available',t=>{
  const {context,played}=audio(t)
  const bank={}
  for(const key of ['tap','select','back','confirm']){
    const pcm=readFileSync(new URL('../assets/menu/'+key+'.pcm',import.meta.url))
    assert.ok(pcm.length>960&&pcm.length<9600)
    assert.equal(pcm.readInt16LE(0),0)
    assert.equal(pcm.readInt16LE(pcm.length-2),0)
    bank[key]=[pcm.toString('base64')]
  }
  const old=globalThis.AudioContext
  globalThis.AudioContext=class{constructor(){return context}}
  t.after(()=>{if(old)globalThis.AudioContext=old;else delete globalThis.AudioContext})
  const feedback=new Feedback(bank)
  feedback.audio=false
  assert.equal(feedback.enable(true),context)
  feedback.play('tap');assert.equal(played.length,0)
  feedback.audio=true
  for(const key of Object.keys(bank))feedback.play(key)
  assert.equal(new Set(played.map(p=>p.buffer)).size,4)
  feedback.audio=false
  assert.ok(played.every(p=>p.stopped))
})

test('a suspended startup context queues the theme once before the first tap',async t=>{
  const {context:c,played}=audio(t)
  c.state='suspended'
  const requests=t.mock.method(globalThis,'fetch',async()=>new Response('theme'))
  const music=new Music()
  music.mix(.45,false)
  music.unlock(c)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(played.length,1)
  assert.equal(played[0].offset,0)
  c.state='running'
  music.unlock(c)
  assert.equal(requests.mock.callCount(),1)
  assert.equal(played.length,1)
})
