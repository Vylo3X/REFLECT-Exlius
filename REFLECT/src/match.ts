// Authoritative match core. No browser, drawing, clock, transport or random dependencies.
// X increases rightward; height (h) increases upward from the court.
export const HZ = 120, DT = 1/HZ, WIDTH = 1600, FLOOR = 653
export const REACH = 202, BODY = 73, MAX_SPEED = 1840, SWING_CD = 72, DASH_CD = 180
export const SHIELD_RETURNS=3, SHIELD_REACH=164
export const OVERDRIVE = 1.8, DRIVE_CD = 8*HZ
export const ICE_TIME = Math.round(.8*HZ), ICE_CD = 10*HZ
export const SWING = 26, JUMP_SPEED = 1020, GRAVITY = 2180
export const clamp = (v:number,l:number,r:number) => Math.min(r,Math.max(l,v))
export type Side = 0|1
export type Aim = -1 | 0 | 1
export type Frame = {move:number,aim:Aim,reflect:boolean,dash:boolean,jump:boolean,drive:boolean}
export const idle = ():Frame=>({move:0,aim:0,reflect:false,dash:false,jump:false,drive:false})
export type Phase='ready'|'rally'|'point'|'over'
export type Signal={kind:'serve'|'hit'|'miss'|'jump'|'dash'|'score'|'feint'|'drive'|'lock'|'thaw'|'reversal',side:Side,x:number,h:number,perfect?:boolean,boosted?:boolean,shield?:boolean,falseReflection?:boolean}
export function fighter(side:Side,rime=false,mulk=false){
  return {side,x:side?1320:280,h:0,vx:0,vy:0,dash:0,dashDir:0,dashCd:0,cd:0,swing:0,
    rime,mulk,ozen:false,shieldLeft:0,armed:false,driveCd:0,pose:0,poseTime:0,jumpBuffer:0,aim:0 as Aim,hit:0,feint:0,rear:false}
}
export type Fighter = ReturnType<typeof fighter>
export function ball(to:Side){
  return {x:800,h:225,vx:0,vy:0,to,speed:0,aim:0 as Aim,perfect:false,flight:0,power:0,boosted:false,ice:0,marked:false,turnIn:0}
}
export type Ball=ReturnType<typeof ball>
export const WALL_X=1480
export type Match={wall?:{returns:number,best:number},latency?:number,tick:number,phase:Phase,timer:number,players:[Fighter,Fighter],
  score:[number,number],rally:number,best:number,perfects:[number,number],serve:Side,
  ball:Ball,winner:Side|null,reason:'body'|null,freeze:number}
export function fresh(leftIce=false,rightIce=false):Match{
  return {tick:0,phase:'ready',timer:144,players:[fighter(0,leftIce),fighter(1,rightIce)],
    score:[0,0],rally:0,best:0,perfects:[0,0],serve:0,ball:ball(0),winner:null,reason:null,freeze:0}
}
export function wallPractice(ice=false,mulk=false):Match{
  const m=fresh(ice)
  m.players[0].mulk=mulk
  m.players[1].x=WALL_X+32
  m.wall={returns:0,best:0}
  return m
}
export const UNIT_SPEED=820
function returnSpeed(b:Ball){
  return (b.power||b.speed)+UNIT_SPEED/10
}
export const other=(n:Side):Side=>n===0?1:0
export const finalRally=(m:Match)=>m.score[0]===4&&m.score[1]===4
// Distance to the centre line of a torso capsule. Its reflection and damage
// radii work on both sides, including after a pass underneath a jumping target.
export const distance=(p:Fighter,b:Ball)=>Math.hypot(b.x-p.x,b.h-clamp(b.h,p.h+82,p.h+158))
export const inRange=(p:Fighter,b:Ball)=>b.to===p.side && distance(p,b)<=REACH
const headingTo=(b:Ball,p:Fighter)=>Math.atan2(p.h+112-b.h,p.x-b.x)
function steer(b:Ball,angle:number){
  b.vx=Math.cos(angle)*b.speed
  b.vy=Math.sin(angle)*b.speed
}
function advanceBall(b:Ball,target:Fighter,dt:number){
  // Redirect toward the live position every tick. The turn limit lets a player
  // dodge the first pass. Increase agility near contact to avoid a stable orbit.
  const d=distance(target,b)
  const current=Math.atan2(b.vy,b.vx)
  const error=headingTo(b,target)-current
  const turn=Math.atan2(Math.sin(error),Math.cos(error))
  const rate=b.speed/Math.max(46,Math.min(240,d*.60)) + 1.4
  const blend=1-Math.exp(-dt*(3.1+b.speed/Math.max(90,d*.60)))
  steer(b,current+clamp(turn*blend,-rate*dt,rate*dt))
  b.x+=b.vx*dt; b.h+=b.vy*dt
  // Contain a wide turn without losing the lock or awarding a point.
  if(b.h<32){b.h=64-b.h;b.vy=Math.abs(b.vy)}
  if(b.h>510){b.h=1020-b.h;b.vy=-Math.abs(b.vy)}
  if(b.x<36){b.x=72-b.x;b.vx=Math.abs(b.vx)}
  if(b.x>WIDTH-36){b.x=2*(WIDTH-36)-b.x;b.vx=-Math.abs(b.vx)}
}
// At high speed, test along the path instead of skipping a body or wall.
// Stop at the first contact. At extreme speeds a flight fits in a single tick.
function travel(b:Ball,p:Fighter,wall:boolean,radius:number){
  b.flight++
  const steps=Math.ceil(b.speed*DT/28)||1
  const dt=DT/steps
  for(let i=0;i<steps;i++){
    advanceBall(b,p,dt)
    if(wall?b.x>=WALL_X:distance(p,b)<=radius)return true
    if(i===191){
      b.x=wall?WALL_X:p.x;b.h=p.h+112
      return true
    }
  }
  return false
}
function launch(m:Match,to:Side,aim:Aim,speed:number,perfect:boolean,boosted=false){
  const b=m.ball
  b.turnIn=0;b.marked=false
  b.flight=0;b.power=speed;b.aim=aim;b.to=to;b.perfect=perfect
  // In high latency rooms a short, fast crossing can finish before a
  // defender sees the return. Keep the opening serve unchanged. Limit
  // only the affected crossing and carry its full power into the next hit.
  if(m.rally&&m.latency){
    const span=distance(m.players[to],b)-BODY
    const tempo=clamp((speed-820)/(MAX_SPEED-820),0,1)
    const minimum=.23+.00185*m.latency+.09*(1-tempo)
    const knee=Math.max(430,span/minimum)
    // Ease into shorter crossings on slow connections without a ceiling.
    if(speed>knee)speed=knee*(1+.1*Math.log(speed/knee))
  }
  // Multiply only the outgoing flight, after the latency
  // adjustment. power deliberately keeps the ordinary speed for the next hit.
  b.boosted=boosted
  b.speed=boosted?speed*OVERDRIVE:speed
  // Aim shapes departure only. No destination is baked into the shot.
  const lift=aim===1?1.12:aim===-1?-.69:.40
  steer(b,headingTo(b,m.players[to])+(to===1?1:-1)*lift)
  // If a rapid exchange beats the normal cooldown, a successful return rearms on the next contact.
  const r=m.players[to]
  if(r.hit>0){r.cd=0;r.hit=0}
}
function tickPlayer(p:Fighter,i:Frame,m:Match,events:Signal[]){
  const side=p.side,forward=side?-1:1
  const move=Number.isFinite(i.move)?clamp(i.move,-1,1):0
  const pulse=(kind:Signal['kind'])=>events.push({kind,side,x:p.x,h:p.h})
  for(const k of ['driveCd','dashCd','cd','poseTime','swing','hit','jumpBuffer','feint'] as const)
    if(p[k]>0)p[k]--
  if(!p.rime&&!p.shieldLeft&&i.drive&&!p.armed&&!p.driveCd){
    if(p.mulk)p.swing=0
    p.armed=true
    pulse('drive')
  }
  if(i.jump)p.jumpBuffer=10
  if(p.jumpBuffer && p.h===0){
    p.vy=JUMP_SPEED;p.jumpBuffer=0;pulse('jump')
  }
  if(i.dash && !p.dashCd){
    p.dash=16;p.dashCd=DASH_CD;p.dashDir=Math.abs(move)>.15?Math.sign(move):forward;pulse('dash')
  }
  if(p.dash>0){ p.vx=p.dashDir*1540; p.dash-- }
  else {
    const acc=p.h>0?33:56
    p.vx+=clamp(move*515-p.vx,-acc,acc)
  }
  p.x+=p.vx*DT
  const limited=clamp(p.x,side?1100:93,side?1507:500)
  if(limited!==p.x){p.x=limited;p.vx=0}
  p.h+=p.vy*DT;p.vy-=GRAVITY*DT
  if(p.h<=0){p.h=0;p.vy=0}
  if(i.reflect && !(p.mulk&&p.armed) && m.phase==='rally' && p.cd===0){
    if(m.ball.to===side&&!m.ball.turnIn){
      p.cd=SWING_CD;p.swing=SWING;p.aim=i.aim===1?1:i.aim===-1?-1:0
      p.pose=p.aim===-1?5:p.aim===1?4:3;p.poseTime=SWING
    } else if(!p.feint){ p.feint=34;p.poseTime=15;p.pose=3;pulse('feint') }
  }
}
function point(m:Match,events:Signal[]){
  const side=other(m.ball.to)
  if(m.wall){
    m.phase='point';m.timer=130;m.serve=0;m.reason='body'
    events.push({kind:'score',side,x:m.ball.x,h:m.ball.h})
    return
  }
  m.score[side]++;m.reason='body';m.serve=m.ball.to;m.timer=130;m.phase='point'
  if(m.score[side]>=5)m.winner=side
  events.push({kind:'score',side,x:m.ball.x,h:m.ball.h})
}
export function step(m:Match,commands:[Frame,Frame]):Signal[]{
  if(m.phase==='over')return []
  const events:Signal[]=[]
  m.tick++
  if(m.freeze>0){m.freeze--;return events}
  if(m.phase==='point'){
    if(--m.timer===0){
      if(m.winner!==null){m.phase='over';return events}
      m.phase='ready';m.timer=114;m.ball=ball(m.serve);m.rally=0;m.reason=null
      if(m.wall)m.wall.returns=0
      // A point is not a reflection. Keep the remaining count across serves.
      for(const old of m.players){
        const next=fighter(old.side,old.rime,old.mulk)
        if(m.wall&&old.side===1)next.x=WALL_X+32
        next.ozen=old.ozen
        next.shieldLeft=old.shieldLeft||0
        m.players[old.side]=next
      }
    }
    return events
  }
  tickPlayer(m.players[0],commands[0],m,events)
  if(!m.wall)tickPlayer(m.players[1],commands[1],m,events)
  if(m.phase==='ready'){
    if(--m.timer===0){
      m.phase='rally'
      launch(m,m.serve,0,finalRally(m)?720:570,false)
      events.push({kind:'serve',side:m.serve,x:m.ball.x,h:m.ball.h})
    }
    return events
  }
  const b=m.ball,p=m.players[b.to]
  // Only the last reflector can stop their outgoing flight. Unlike hit
  // pause, Ice Lock leaves movement, swing windows and cooldowns running.
  const caster=m.players[other(b.to)]
  if(caster.rime&&m.rally>0){
    const tap=commands[caster.side].drive
    if(b.ice){
      if(tap||--b.ice===0){
        b.ice=0;caster.driveCd=ICE_CD
        events.push({kind:'thaw',side:caster.side,x:b.x,h:b.h})
      }
    }else if(tap&&!caster.driveCd){
      b.ice=ICE_TIME
      events.push({kind:'lock',side:caster.side,x:b.x,h:b.h})
    }
    if(b.ice){
      if(p.swing===1)events.push({kind:'miss',side:p.side,x:p.x,h:p.h})
      return events
    }
  }
  // A marked return starts toward Ozen, then bends back with continuous
  // position and velocity. No synthetic hit, extra speed or rally credit.
  if(b.turnIn>0){
    advanceBall(b,p,Math.min(DT,Math.max(0,distance(p,b)-REACH)*.48/b.speed))
    b.flight++
    if(--b.turnIn===0 || distance(p,b)<=REACH+b.speed*DT){
      b.turnIn=0;b.to=other(b.to);b.flight=0
      const defender=m.players[b.to]
      defender.cd=defender.hit=defender.swing=0
      events.push({kind:'reversal',side:p.side,x:b.x,h:b.h})
    }
    return events
  }
  travel(b,p,!!m.wall&&b.to===1,p.mulk&&p.armed?SHIELD_REACH:p.swing?REACH:BODY)
  if(m.wall&&b.to===1){
    // A solid plane returns shots at every height, even a boosted high shot.
    if(b.x>=WALL_X){
      b.x=WALL_X
      m.rally++
      if(m.players[0].shieldLeft>0)m.players[0].shieldLeft--
      launch(m,0,0,returnSpeed(b),false)
      m.freeze=3
      events.push({kind:'hit',side:1,x:b.x,h:b.h})
    }
    return events
  }
  const d=distance(p,b)
  const shield=!!(p.mulk&&p.armed&&d<=SHIELD_REACH)
  if(shield || (!(p.mulk&&p.armed)&&p.swing>0 && inRange(p,b))){
    const perfect=!shield&&d<=138 && p.swing>=SWING-3
    const high=b.h-p.h>175
    p.pose=(p.aim===-1 || b.h-p.h<86) && p.h===0?5:perfect||high||p.h>0?4:3
    p.rear=(b.x-p.x)*(p.side?-1:1)<0
    p.swing=0;p.poseTime=perfect?31:25;p.hit=SWING_CD
    m.rally++;m.best=Math.max(m.best,m.rally)
    if(perfect)m.perfects[p.side]++
    if(m.wall)m.wall.best=Math.max(m.wall.best,++m.wall.returns)
    const speed=returnSpeed(b)
    // Count only successful contacts, before starting this block's recharge.
    for(const defender of m.players)if(defender.shieldLeft>0)defender.shieldLeft--
    if(shield){
      p.armed=false;p.shieldLeft=SHIELD_RETURNS
      p.pose=6;p.aim=0;p.cd=0
    }
    const falseReflection=p.armed&&p.ozen,boosted=p.armed&&!p.mulk&&!p.ozen
    if(boosted||falseReflection){
      p.armed=false;p.driveCd=DRIVE_CD
      p.pose=3
    }
    const reverse=b.marked
    launch(m,other(p.side),p.aim,speed,perfect,boosted)
    b.marked=falseReflection
    if(reverse){
      // Shorten the feint on fast shots so it never reaches the caster.
      const span=distance(m.players[b.to],b)-REACH
      b.turnIn=clamp(Math.floor(.48*span*HZ/b.speed),1,30)
    }
    m.freeze=perfect?7:3
    events.push({kind:'hit',side:p.side,x:b.x,h:b.h,perfect,boosted,...(falseReflection?{falseReflection:true}:{}),...(shield?{shield:true}:{})})
  }else if(d<=BODY){
    point(m,events)
  }else if(p.swing===1)events.push({kind:'miss',side:p.side,x:p.x,h:p.h})
  return events
}
