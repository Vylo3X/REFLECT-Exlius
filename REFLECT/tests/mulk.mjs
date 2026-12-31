import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,step,idle,SHIELD_REACH} from '../src/match.ts'
import {Motion} from '../src/motion.ts'
import {baseKit,isRime,MULK} from '../src/kit.ts'

function play(m,drive=false,reflect=false){
 const pair=[idle(),idle()]
 Object.assign(pair[m.ball.to],{drive,reflect})
 return step(m,pair)
}
function hit(m,shield=false){
 const p=m.players[m.ball.to]
 m.freeze=0
 Object.assign(m.ball,{x:p.x+(p.side?-145:145),h:115,vx:p.side?920:-920,vy:0,speed:920})
 const e=play(m,shield,!shield).find(e=>e.kind==='hit')
 assert(e)
 assert.equal(!!e.shield,shield)
 return e
}
test('MULK blocks one return and waits for three later contacts, including opposing shields',()=>{
 assert.equal(isRime(MULK),false);assert.equal(baseKit(MULK),MULK)
 const m=fresh();m.phase='rally'
 const [a,b]=m.players;a.mulk=b.mulk=true
 const e=hit(m,true)
 assert(!e.boosted&&!e.perfect&&!a.armed)
 assert.equal(a.shieldLeft,3)
 hit(m,true)
 assert.equal(a.shieldLeft,2);assert.equal(b.shieldLeft,3)
 m.freeze=0;play(m,true)
 assert(!a.armed)
 hit(m);assert.equal(a.shieldLeft,1)
 hit(m);assert.equal(a.shieldLeft,0)
 hit(m,true);assert.equal(a.shieldLeft,3);assert.equal(b.shieldLeft,0)
})
test('Bulwark holds through frozen flight and intercepts a boosted shot without inheriting Overdrive',()=>{
 const m=fresh(false,true);m.phase='rally';m.rally=1
 const p=m.players[0];p.mulk=true
 Object.assign(m.ball,{ice:12,x:p.x+SHIELD_REACH+6,h:130,vx:-3000,speed:3000,power:1667,boosted:true})
 for(let i=0;i<11;i++)play(m,true,true)
 assert.equal(m.rally,1);assert(p.armed)
 assert(play(m).some(e=>e.shield))
 assert.equal(m.ball.to,1);assert(!m.ball.boosted)
 assert.equal(p.shieldLeft,3)
 for(let i=0;i<300;i++)play(m)
 assert.equal(m.players[0].shieldLeft,3);assert(m.players[0].mulk)
})
test('automatic return without reflect at 30–144 Hz, then smooth retraction',()=>{
 for(const hz of [30,60,90,120,144]){
  const m=fresh(),p=m.players[0],r=new Motion()
  p.mulk=true
  const before=structuredClone(m)
  let expanded=false,blocked=0
  for(let i=1;i<=hz*2.25;i++){
   while(m.tick<Math.floor(i*120/hz)){
    for(const e of play(m,m.tick===0)){
     if(e.shield)blocked++
     if(!e.side)r.event(p,e)
    }
   }
   r.sample(p,m,1/hz,p.h,p.x,0)
   if(r.unfold===1)expanded=true
  }
  assert.equal(before.rally,0);assert.equal(blocked,1);assert(expanded)
  assert.equal(r.plate,0);assert.equal(m.rally,1)
 }
})
