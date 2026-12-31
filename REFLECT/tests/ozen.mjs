import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,idle,step,distance,DRIVE_CD,wallPractice,WALL_X} from '../src/match.ts'
import {mirror} from '../src/timeline.ts'
import {OZEN,baseKit,fighterName,rivalKit} from '../src/kit.ts'
import {names,equipped,equip} from '../src/skins.ts'
const skip=m=>step(m,[idle(),idle()])
test('False Reflection curves back once and lets the rival defend again',()=>{
  const m=fresh()
  m.players[0].ozen=true;m.phase='rally'
  Object.assign(m.ball,{h:112,x:460,speed:820,vx:-820})
  const e=step(m,[{...idle(),reflect:true,drive:true},idle()])
  assert.ok(e[1].falseReflection&&m.ball.marked)
  assert.equal(m.players[0].driveCd,DRIVE_CD)
  for(let i=0;i<240&&distance(m.players[1],m.ball)>175;i++)skip(m)
  step(m,[idle(),{...idle(),reflect:true}])
  assert.ok(m.ball.turnIn>0&&m.ball.to===0)
  const start=m.ball.x
  for(let i=0;i<60&&m.ball.turnIn;i++)skip(m)
  assert.ok(m.ball.x<start-80)
  assert.equal(m.ball.to,1);assert.equal(m.players[1].cd,0)
  assert.equal(mirror(m).ball.to,0)
  assert.equal(m.rally,2)
  const miss=structuredClone(m)
  for(let i=0;i<240&&miss.phase==='rally';i++)skip(miss)
  assert.deepEqual(miss.score,[1,0])
  for(let i=0;i<240&&distance(m.players[1],m.ball)>175;i++)skip(m)
  step(m,[idle(),{...idle(),reflect:true}])
  assert.equal(m.rally,3);assert.equal(m.ball.turnIn,0);assert.equal(m.ball.to,0)
})
test('Ozen has only Original and Parallax',()=>{
  assert.equal(baseKit(OZEN),OZEN);assert.equal(fighterName(OZEN),'OZEN')
  assert.equal(rivalKit(OZEN,OZEN),OZEN)
  assert.deepEqual(names(OZEN),['Original','Parallax'])
  assert.equal(equipped(OZEN,99),0);assert.equal(equip(OZEN,1,99),false)
})
test('speed growth continues in a paced room, high-speed shots hit player and wall',()=>{
  const speeds=[]
  for(const power of [1850,3000,5000,10000,100000]){
    const m=fresh();m.latency=120;m.phase='rally'
    Object.assign(m.ball,{h:112,x:460,speed:950,vx:-950,power})
    step(m,[{...idle(),reflect:true},idle()])
    speeds.push(m.ball.speed)
  }
  assert.ok(speeds.every((s,i)=>!i||s>speeds[i-1]))
  assert.ok(speeds.at(-1)>1840)
  const m=wallPractice();m.phase='rally'
  Object.assign(m.ball,{to:1,x:380,h:112,speed:400000,vx:400000})
  skip(m);assert.equal(m.ball.x,WALL_X)
  while(m.freeze)skip(m)
  skip(m);assert.equal(m.phase,'point')
})
