import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ICE_TIME,ICE_CD,HZ,fresh,idle,step} from '../src/match.ts'
import {mirror,replay} from '../src/timeline.ts'
import {isRime,kitTone,withJersey,rivalKit,RIME,ONYX,colors} from '../src/kit.ts'
import {playerCard} from '../src/career.ts'
import {Bot} from '../src/bot.ts'

const tap=()=>({...idle(),drive:true})
const swing=()=>({...idle(),reflect:true})
const advance=(m,count=1)=>{for(let i=0;i<count;i++)step(m,[idle(),idle()])}
function flight(){
  const m=fresh(true,true)
  m.phase='rally';m.rally=1
  Object.assign(m.ball,{x:1070,h:112,vx:1080,vy:0,to:1,power:1080,speed:1080,flight:47})
  return m
}
test('all RIME jackets persist and mirror colors never switch opponents to another fighter',()=>{
  for(let i=0;i<colors.length;i++){
    const k=withJersey(i,RIME),opponent=rivalKit(k,k)
    assert.equal(playerCard({kit:k}).kit,k)
    assert.ok(isRime(k)&&isRime(opponent))
    assert.notEqual(k,opponent)
    assert.equal(kitTone(k),i)
    assert.equal(rivalKit(ONYX,k),k)
  }
})
test('only the last hitter can freeze a return, never a serve or incoming ball',()=>{
  const m=fresh(true,true)
  step(m,[tap(),tap()]);advance(m,143)
  step(m,[tap(),tap()])
  assert.equal(m.rally,0);assert.equal(m.ball.ice,0)
  assert.ok(m.players.every(p=>!p.driveCd&&!p.armed))
  const n=flight()
  assert.deepEqual(step(n,[idle(),tap()]),[])
  assert.equal(n.ball.ice,0)
  assert.equal(step(n,[tap(),idle()])[0].kind,'lock')
  assert.deepEqual(step(n,[idle(),tap()]),[])
  assert.equal(n.ball.ice,ICE_TIME-1)
  assert.equal(mirror(n).ball.to,0)
})
test('manual release resumes the same flight and starts a 10s cooldown, then both fighters reset for next point',()=>{
  const m=flight(),normal=structuredClone(m)
  step(m,[tap(),idle()]);advance(m,23)
  assert.equal(m.ball.x,1070)
  assert.equal(step(m,[tap(),idle()])[0].kind,'thaw')
  advance(normal)
  assert.deepEqual(normal.ball,m.ball)
  assert.equal(m.players[0].driveCd,10*HZ)
  step(m,[tap(),idle()]);assert.equal(m.ball.ice,0)
  advance(m,25)
  assert.equal(m.phase,'point')
  advance(m,m.timer)
  assert.equal(m.players[0].driveCd,0)
  assert.ok(m.players.every(p=>p.rime))
  assert.equal(m.ball.ice,0)
})
test('0.8 seconds auto-releases once and both players keep moving during the freeze',()=>{
  const m=flight()
  step(m,[tap(),idle()])
  const ball={...m.ball}
  for(let i=1;i<96;i++){
    const events=step(m,[{...idle(),move:1},{...idle(),move:-1,jump:i===1}])
    assert.equal(events.some(e=>e.kind==='thaw'),false)
    assert.deepEqual(m.ball,{...ball,ice:96-i})
  }
  assert.ok(m.players[1].h>0&&m.players[1].x<1320&&m.players[0].x>280)
  const events=step(m,[idle(),idle()])
  assert.equal(events.filter(e=>e.kind==='thaw').length,1)
  assert.equal(m.ball.ice,0);assert.equal(m.players[0].driveCd,ICE_CD)
  assert.ok(m.ball.x>ball.x)
})
test('a baited swing expires while frozen but a correctly timed block can return the thawed ball',()=>{
  const m=flight()
  step(m,[tap(),swing()]);advance(m,30)
  assert.equal(m.players[1].swing,0)
  assert.ok(m.players[1].cd>0)
  step(m,[tap(),swing()]);advance(m,21)
  assert.deepEqual(m.score,[1,0])
  const n=flight()
  step(n,[tap(),idle()]);advance(n,36)
  step(n,[tap(),swing()]);advance(n,7)
  assert.equal(n.rally,2)
  assert.equal(n.ball.to,0)
  assert.equal(n.ball.ice,0)
})
test('buffered special survives hit pause, replay, serialization and mirrored views',()=>{
  const s={m:flight(),held:[idle(),idle()]}
  s.m.freeze=4
  const commands=[[[1,2,0,0,8],[2,44,0,0,8]],[]]
  const direct=structuredClone(s)
  replay(direct,commands,49)
  replay(s,[[commands[0][0]],[]],20)
  const resume=JSON.parse(JSON.stringify(s))
  assert.equal(resume.m.ball.ice,81)
  replay(resume,[[commands[0][1]],[]],49)
  assert.deepEqual(resume,direct)
  assert.equal(mirror(resume.m).players[1].driveCd,ICE_CD-5)
})
test('the CPU can use Ice Lock and gets no free response to a baited reflect',()=>{
  const bot=new Bot(1),m=mirror(flight())
  m.ball.flight=0
  for(let i=0;i<14&&!m.ball.ice;i++)step(m,[idle(),bot.input(m)])
  assert.ok(m.ball.ice)
  for(let i=0;i<96&&m.ball.ice;i++)step(m,[idle(),bot.input(m)])
  assert.ok(m.players[1].driveCd>0)
  const n=flight();n.players[1].rime=false
  const guard=new Bot(2)
  advance(n,3)
  step(n,[tap(),guard.input(n)])
  assert.ok(n.players[1].swing>0)
  for(let i=0;i<30;i++)step(n,[idle(),guard.input(n)])
  step(n,[tap(),guard.input(n)])
  for(let i=0;i<22;i++)step(n,[idle(),guard.input(n)])
  assert.deepEqual(n.score,[1,0])
})
