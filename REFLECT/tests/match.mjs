import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fresh,step,idle,distance,BODY,finalRally,MAX_SPEED, OVERDRIVE, SWING_CD,DASH_CD, HZ} from '../src/match.ts'
import {Bot} from '../src/bot.ts'
function run(m,frames=1){
 for(let i=0;i<frames;i++)step(m,[idle(),idle()])
}
function setup(d=152,h=140){
 const m=fresh()
 m.phase='rally'
 Object.assign(m.ball,{x:m.players[0].x+d,h,vx:-1000,speed:1000})
 return m
}
test('Open serve, direct hit and reset',()=>{
 const m=fresh();run(m,144)
 assert.equal(m.phase,'rally');assert.equal(m.ball.to,0)
 for(let i=0;i<160&&m.phase==='rally';i++)run(m)
 assert.equal(m.phase,'point');assert.equal(m.reason,'body')
 assert.ok(distance(m.players[0],m.ball)<=BODY)
 assert.deepEqual(m.score,[0,1]);run(m,129);assert.equal(m.phase,'point');run(m,1);assert.equal(m.phase,'ready')
 assert.equal(m.players[0].cd,0)
})
test('A wide turn at the back edge keeps its lock and scores only on contact',()=>{
 const m=setup(-235,445)
 for(let i=0;i<300&&m.phase==='rally';i++){
   run(m)
   assert.equal(m.ball.to,0)
   assert.ok(m.ball.x>=36 && m.ball.x<=1564)
   if(distance(m.players[0],m.ball)>BODY)assert.deepEqual(m.score,[0,0])
 }
 assert.equal(m.reason,'body');assert.deepEqual(m.score,[0,1])
})
test('The same serve bends up after a jump and takes longer after a retreat',()=>{
 const base=fresh();run(base,144+34)
 const jump=structuredClone(base),dash=structuredClone(base)
 step(jump,[{...idle(),jump:true},idle()])
 step(dash,[{...idle(),dash:true,move:-1},idle()])
 run(base,53);run(jump,52);run(dash,52)
 assert.ok(jump.ball.h>base.ball.h+75)
 assert.ok(jump.ball.vy>0&&base.ball.vy<0)
 run(base,20);run(dash,20)
 assert.equal(base.phase,'point');assert.equal(dash.phase,'rally')
 run(dash,70);assert.equal(dash.reason,'body')
})
test('Crossing over the ball forces a U-turn and a rear reflect can switch its lock',()=>{
 const m=fresh();run(m,144+50)
 step(m,[{...idle(),jump:true},idle()]);run(m,27)
 step(m,[{...idle(),dash:true,move:1},idle()]);run(m,30)
 assert.ok(m.ball.x<m.players[0].x-80&&m.ball.vx>0)
 assert.equal(m.ball.to,0);assert.deepEqual(m.score,[0,0])
 const miss=structuredClone(m)
 run(miss,60);assert.equal(miss.reason,'body')
 step(m,[{...idle(),reflect:true},idle()])
 assert.equal(m.ball.to,1);assert.equal(m.rally,1);assert.equal(m.players[0].rear,true)
 run(m,50);assert.deepEqual(m.score,[0,0])
})
test('Normal and perfect contacts add 0.1x without a ceiling',()=>{
 for(const [d,speed,want] of [[178,1000,1082],[110,1000,1082],[122,1800,1882]]){
  const m=setup(d)
  m.ball.speed=speed
  const e=step(m,[{...idle(),reflect:true},idle()])
  assert.ok(Math.abs(Math.hypot(m.ball.vx,m.ball.vy)-want)<.0001);assert.equal(m.ball.to,1);assert.equal(m.rally,1)
  assert.equal(e[0].perfect,d<=138)
 }
})
test('High and low curves converge on the same receiver',()=>{
 const heights=[]
 for(const aim of [-1,0,1]){
  const m=setup()
  step(m,[{...idle(),reflect:true,aim},idle()])
  run(m,48);heights.push(m.ball.h)
  for(let i=0;i<180&&m.phase==='rally';i++)run(m)
  assert.deepEqual(m.score,[1,0]);assert.equal(m.reason,'body')
 }
 assert.ok(heights[0]+60<heights[1] && heights[1]+65<heights[2],heights.toString())
})
test('Equal speed shots track a moving target on either side',()=>{
 for (const i of [0,1]){
   const m=fresh()
   m.ball.to=m.serve=i;run(m,144+35)
   const controls=[idle(),idle()];controls[i].jump=true
   step(m,controls);run(m,49)
   assert.ok(m.ball.vy>0)
   assert.equal(m.ball.to,i)
   run(m,110);assert.equal(m.reason,'body');assert.equal(m.score[1-i],1)
 }
})
test('Dash, movement constraints and jump do not allow flight or crossovers',()=>{
 const m=fresh()
 step(m,[{...idle(),dash:true,jump:true},idle()])
 assert.equal(m.players[0].dashCd,DASH_CD)
 for(let i=0;i<119;i++)step(m,[{...idle(),dash:true,move:1}, {...idle(),move:-1}])
 assert.equal(m.players[0].dashCd,DASH_CD-119);assert.equal(m.players[0].h,0)
 assert.equal(m.players[0].x,500);assert.equal(m.players[1].x,1100)
})
test('Missed swing locks out button spam, feint leaves flight alone',()=>{
 const m=setup(530)
 const action={...idle(),reflect:true}
 step(m,[action,action])
 assert.ok(m.players[1].feint);assert.equal(m.players[1].cd,0)
 assert.equal(m.players[0].cd,SWING_CD)
 for(let i=0;i<60;i++)step(m,[action,idle()])
 assert.equal(m.phase,'point');assert.deepEqual(m.score,[0,1])
})
test('Rapid exchange near center re-arms successful returns before cooldown',()=>{
 const m=setup()
 m.players[0].x=500;m.players[1].x=1100;m.ball.x=675
 m.ball.speed=MAX_SPEED
 for(let i=0;i<280;i++){
  const keys=m.players.map(p=>({...idle(),reflect:p.side===m.ball.to&&distance(p,m.ball)<173+m.ball.speed/HZ}))
  step(m,keys)
 }
 assert.ok(m.rally>10);assert.deepEqual(m.score,[0,0])
})
test('Sudden death terminates the game exactly once',()=>{
 const m=setup();m.score=[4,4];assert.equal(finalRally(m),true);run(m,170)
 assert.deepEqual(m.score,[4,5]);assert.equal(m.phase,'over');assert.equal(m.winner,1)
 const saved=structuredClone(m);run(m,500);assert.deepEqual(m,saved)
})
test('A serialized snapshot replays identically on a second simulation',()=>{
 const m=fresh(),commands=[]
 const bot=new Bot(91)
 run(m,170)
 const copy=JSON.parse(JSON.stringify(m))
 for(let n=0;n<1300;n++){
  const input=[{...idle(),reflect:distance(m.players[0],m.ball)<165&&m.ball.to===0},bot.input(m)]
  commands.push(structuredClone(input));step(m,input)
 }
 for(const cmd of commands)step(copy,cmd)
 assert.deepEqual(copy,m)
})
test('100 simulated matches terminate with bounded physics and both sides win',()=>{
 const winners=[0,0];let maxRally=0,returns=0
 for(let seed=1;seed<=100;seed++){
  const bot=new Bot(8539*seed),m=fresh()
  for(let i=0;i<120*HZ&&m.phase!=='over';i++){
   const p=m.players[0],b=m.ball,cmd=idle()
   if(m.phase==='rally' && b.to===0 && !m.freeze){
    const d=distance(p,b)
    if(seed%3===0&&b.aim===1&&(d-155)/b.speed<.26&&p.h===0)cmd.jump=true
    cmd.reflect=d<((seed%5===0)?55:122+seed%80)
    cmd.aim=seed%3-1
   }
   step(m,[cmd,bot.input(m)])
   assert.ok(Number.isFinite(b.h)&&b.h>=0&&b.h<=510&&Number.isFinite(b.speed)&&b.speed>=0)
   if(b.to===1&&b.flight===0&&m.phase==='rally'&&m.freeze===0)returns++
  }
  assert.equal(m.phase,'over');assert.equal(m.score[m.winner],5)
  winners[m.winner]++;maxRally=Math.max(maxRally,m.best)
 }
 console.log({winners,maxRally,returns})
 assert.ok(winners.every(Boolean));assert.ok(maxRally>=8)
})
test('Both opening returns add 0.1x',()=>{
 const opening=d=>{
  const m=fresh()
  run(m,144)
  while(distance(m.players[0],m.ball)>d)run(m)
  step(m,[{...idle(),reflect:true},idle()])
  assert.equal(m.rally,1)
  return m.ball.speed
 }
 assert.equal(opening(129),570+82);assert.equal(opening(184),570+82)
})
