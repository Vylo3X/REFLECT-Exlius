// All lengths are in court units. Rig space faces right, Y positive down.
// Draw-time pose changes never feed back into the match or the hit capsules.
import { clamp, type Fighter, type Match, type Signal } from './match.ts'

const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const ramp=(t:number)=>{const v=clamp(t,0,1);return v*v*(3-2*v)}
const damp=(a:number,b:number,rate:number,dt:number)=>mix(a,b,1-Math.exp(-rate*dt))
const PI=Math.PI, TAU=PI*2
export type Joint={x:number,y:number}
type End={x:number,y:number,tilt:number}
export type Limb={base:Joint,joint:Joint,end:End,upper?:number,flex?:number}
const end=():End=>({x:0,y:0,tilt:0})
function limb():Limb{return {base:{x:0,y:0},joint:{x:0,y:0},end:end()}}
function blend(a:End,x:number,y:number,tilt:number,t:number){
  a.x=mix(a.x,x,t);a.y=mix(a.y,y,t);a.tilt=mix(a.tilt,tilt,t)
}
// Two rigid segments, solved at a continuous foot / glove target. Bend forward
// at the knees and backward at the elbows. Clamp extension before solving.
export function solve(l:Limb,x:number,y:number,a:number,b:number,bend:number,dt=1,ground=Infinity,lifted=false){
  const dx=l.end.x-x,dy=l.end.y-y
  const leg=bend>0
  // Keep a minimum joint opening. Passing close to the hip or shoulder
  // would otherwise send the knee or elbow to the other side in one frame.
  const d=clamp(Math.hypot(dx,dy),leg?39:27,a+b-.25)
  const baseAngle=Math.atan2(dx,dy)
  const desired=baseAngle+bend*Math.acos((a*a+d*d-b*b)/(2*a*d))
  const upper=clamp(desired,leg?-.92:-2.04,leg?2.54:lifted?3.09:1.91)
  const flex=Math.acos((d*d-a*a-b*b)/(2*a*b))
  // Ease small adjustments without slowing the attack or foot plant.
  const turn=(leg?27:30)*dt
  l.upper=l.upper===undefined?upper:clamp(leg?upper:damp(l.upper,upper,58,dt),l.upper-turn,l.upper+turn)
  l.flex=l.flex===undefined?flex:clamp(leg?flex:damp(l.flex,flex,58,dt),l.flex-34*dt,l.flex+34*dt)
  l.base.x=x;l.base.y=y
  l.joint.x=x+Math.sin(l.upper)*a;l.joint.y=y+Math.cos(l.upper)*a
  let lower=l.upper-bend*l.flex
  // A foot can touch the floor before its swing finishes.
  if(leg && l.joint.y+Math.cos(lower)*b>ground){
    const contact=Math.acos(clamp((ground-l.joint.y)/b,-1,1))
    lower=lower>0 && l.upper>=contact?contact:-contact
    l.flex=l.upper-lower
  }
  l.end.x=l.joint.x+Math.sin(lower)*b;l.end.y=l.joint.y+Math.cos(lower)*b
}
// Authored heel, passing, knee-drive and landing keys. Cubic Hermite
// interpolation preserves velocity between keys. The planted section moves
// at ground speed, including at the two ends of the swing.
const feet=[
  // phase, x, height, tilt, dx/dphase, dh/dphase, tilt rate
  [0,57,0,0,-268,0,0],[.425,-57,0,0,-268,0,0],
  [.56,-73,33,.76,75,282,3],[.695,-31,54,.97,466,0,-2.4],
  [.85,47,29,-.08,344,-239,-3],[.93,65,9,-.15,0,-190,1],
  [1,57,0,0,-268,0,0]
]
function runKey(t:number,i:number){
  let n=1
  while(n<feet.length-1&&feet[n][0]<t)n++
  const a=feet[n-1],b=feet[n],span=b[0]-a[0],u=(t-a[0])/span
  return mix(a[i],b[i],ramp(u))+span*u*(1-u)*((1-u)*a[i+3]-u*b[i+3])
}
export class Motion {
  plate=0;unfold=0;bash=0;turnScale=1
  private shieldAt=-10;private demoAt=-10;private fold=0
  private pivot=1
  demonstrate(){this.demoAt=this.t}
  hipX=0;hipY=-110;lean=.18;headTilt=0
  stride=0;weight=0;air=0;slide=0;land=0;facing=1
  legs=[limb(),limb()];arms=[limb(),limb()]
  // Secondary motion follows acceleration and impact with separate inertia
  // for the hair, jersey hem and belt. Values stay in local art coordinates.
  wind=0;hem=0;locks=0;cord=0;toss=0;strike=0;finish=0
  // ONYX: a loose low guard, angled palm and a charged shoulder lunge.
  palm=0; palmSide=1
  private cast=0;private thaw=0
  private charge=0
  private powerStrike=false
  private clean=false
  private impulse=0;private locksV=0;private hemV=0;private sway=0
  private t=0; private vx=0;private wasAir=false
  private attackAt=-10;private type=0;private impact=false
  private height=128;private reach=150
  private punch=0;private kick=0;private low=0
  private fromPunch=0;private fromKick=0;private fromLow=0
  private fromHeight=128;private fromReach=150;private aimHeight=128;private aimReach=150
  private reverse=false;private wasActive=false;private lastFrameX=0
  private start(p:Fighter,style:number,impact:boolean,h:number,d:number){
    // A perfect contact may change a punch into a kick mid-swing. Start
    // from the pose actually shown instead of restarting from guard.
    this.fromPunch=this.punch;this.fromKick=this.kick;this.fromLow=this.low
    this.fromHeight=this.aimHeight;this.fromReach=this.aimReach
    this.powerStrike=false
    this.type=style;this.impact=impact;this.clean=false
    this.attackAt=this.t;this.height=clamp(h,50,215);this.reach=clamp(d-20,92,172)
    this.reverse=impact&&p.rear
  }
  event(p:Fighter,e:Signal){
    if(e.kind==='thaw')this.thaw=1
    if(e.kind==='hit'){
      this.impulse=e.perfect?1:.68
      if(e.shield)this.shieldAt=this.t
      this.start(p,p.pose,true,e.h-p.h,Math.abs(e.x-p.x))
      this.clean=!!e.perfect
      this.powerStrike=!!e.boosted
    }
    if(e.kind==='feint')this.start(p,3,false,120,100)
  }
  sample(p:Fighter,m:Match,dt:number,altitude:number,x:number,recoil:number,accent=1,close=0,gesture=0,ice=p.rime,mulk=p.mulk,display=false){
    // The contact window belongs to physics. Keep both rigs, including
    // secondary motion on the non-striking player, moving every frame.
    this.t+=dt
    const over=m.phase==='over'
    const isPoint=m.phase==='point'||over
    this.finish=over?this.finish+dt:0
    const win=over&&m.winner===p.side
    const rise=win?ramp(this.finish/.42):0
    const fall=over&&!win?ramp(this.finish/.56):0
    const pump=win?Math.sin(PI*ramp((this.finish-.15)/.51))+.08*Math.sin(5*this.finish):0
    const forward=p.side?-1:1
    const active=p.swing>0 && !isPoint && !(p.armed&&mulk)
    if(active&&!this.wasActive)this.start(p,p.pose,false,m.ball.h-p.h,168)
    this.wasActive=active
    const age=this.t-this.attackAt
    const wantTurn=(m.phase==='rally'&&m.ball.to===p.side)
      ? (m.ball.x-p.x)*forward < -28 : this.reverse && age<.24 && !isPoint
    // Step through a narrow profile when pivoting instead of mirroring
    // the whole sprite in one frame as a lob passes behind the head.
    const direction=wantTurn?-1:1
    this.pivot+=clamp(direction-this.pivot,-dt*19,dt*19)
    this.facing=forward*(this.pivot<0?-1:1)
    this.turnScale=.42+.58*ramp(Math.abs(this.pivot))
    const velocity=close?0:over?0:isPoint ? (x-this.lastFrameX)/Math.max(.001,dt) : (x<=93||x>=1507||x===500||x===1100?0:p.vx)
    this.lastFrameX=x
    const inAir=altitude>0.8
    if(this.wasAir&&!inAir)this.land=1
    this.wasAir=inAir
    this.land=Math.max(0,this.land-dt*4.8)
    const landing=Math.sin(this.land*PI)*this.land
    this.air=damp(this.air,inAir?1:0,inAir?21:30,dt)
    const prior=this.vx
    this.vx=damp(this.vx,clamp(velocity*this.facing,-540,540),23,dt)
    this.weight=damp(this.weight,Math.min(1,Math.abs(this.vx)/285),20,dt)
    this.slide=damp(this.slide,p.dash&&!isPoint?1:0,p.dash?31:17,dt)
    // Integrate the distance rather than sampling the final speed of a frame.
    this.stride=(this.stride+(prior+this.vx)*.5*dt/268+1)%1
    const accel=clamp((this.vx-prior)/(Math.max(.001,dt)*8500),-1,1)
    this.sway=damp(this.sway,accel,14,dt)
    this.impulse=Math.max(0,this.impulse-dt*3.8)
    this.wind=damp(this.wind,clamp(this.vx/600+this.slide*.64+.5*this.impulse,-1,1.3),11,dt)
    this.toss=damp(this.toss,isPoint?0:clamp(p.vy/920,-1,1),13,dt)
    this.cord=damp(this.cord,this.wind+.17*Math.sin(this.t*9.6+p.side)+.23*this.sway,7.5,dt)
    const clothTarget=2*Math.sin(this.t*5.9)+12*Math.abs(this.wind)-8*this.toss+10*this.impulse-9*landing
    const hairTarget=Math.sin(this.t*6.2)*1.6+this.toss*8-this.wind*5+this.sway*9-8*landing
    for(let left=dt;left>0;left-=1/120){
      const d=Math.min(1/120,left)
      this.hemV+=((clothTarget-this.hem)*370-22*this.hemV)*d
      this.hem+=this.hemV*d
      this.locksV+=((hairTarget-this.locks)*580-26*this.locksV)*d
      this.locks+=this.locksV*d
    }
    const run=this.weight,air=this.air,slide=this.slide
    const step=this.stride*TAU, breath=accent*Math.sin(this.t*4.8+p.side*1.3)
    const apex=1-clamp(Math.abs(p.vy)/1120,0,1)
    // Acceleration through the strike, a short extension, then a longer recovery.
    const wind=ramp(age/(this.powerStrike?.048:this.clean?.045:this.impact?.078:.095))
    const hold=1-ramp((age-(this.impact?.105:.095))/(this.impact?.21:.15))
    const punch=this.punch=mix(this.fromPunch,this.type===3?1:0,wind)*hold
    const kick=this.kick=mix(this.fromKick,this.type===4?1:0,wind)*hold
    const low=this.low=mix(this.fromLow,this.type===5?1:0,wind)*hold
    this.aimHeight=mix(this.fromHeight,this.height,wind)
    this.aimReach=mix(this.fromReach,this.reach,wind)
    this.strike=Math.max(punch,kick,low)
    const since=this.t-this.shieldAt,demo=this.t-this.demoAt
    const blocking=mulk&&!isPoint&&(p.armed||since<.09||demo<.7)
    this.fold=clamp(this.fold+dt*(blocking?(since<.09?40:8.5):-5.2),0,1)
    this.plate=ramp(this.fold*1.55)
    this.unfold=ramp((this.fold-.20)*1.25)
    this.bash=mulk?Math.sin(PI*ramp(since/.19)):0
    const brace=mulk?this.plate:0
    this.charge=damp(this.charge,!mulk&&p.armed&&!isPoint?1:0,13,dt)
    const guard=this.charge*(1-this.strike),drive=this.powerStrike?punch:0
    this.palm=Math.max(punch,guard*.7)
    // RIME opens the free hand to hold the ball, then sweeps it down
    // to release. The ice arm trails behind as a counterbalance.
    this.cast=damp(this.cast,ice&&m.ball.ice&&m.ball.to!==p.side?1:0,26,dt)
    this.thaw=Math.max(0,this.thaw-dt*4.6)
    const sweep=Math.sin(PI*this.thaw),cast=this.cast
    this.palmSide=ice&&cast+sweep>.16?0:1
    if(ice)this.palm=Math.max(this.palm,cast,sweep)
    const sprint=run*(1-air)
    const descend=air*clamp(-p.vy/800,0,1)
    const crouch=win?Math.sin(PI*ramp(this.finish/.24)):0
    const leanForward=this.vx/540
    const dip=Math.max(slide,low)
    this.hipX=13*punch-12*kick+6*dip-12*recoil
    this.hipY=-118 + 2.6*breath + sprint*(2+6*accent*Math.cos(step*2))+landing*(15+10*accent)+
      36*dip - 16*kick + 6*punch - air*7
    this.lean=.12 + leanForward*.35 + .03*breath + .27*punch - .65*kick+
      .38*slide-.41*low-.37*recoil +.09*landing
    this.headTilt=-.035+breath*.039-.08*landing-.24*recoil
    this.hipY+=sprint*2.6*accent*Math.sin(step*2+.8)+6*descend+5*accent*Math.abs(this.sway)
    this.lean+=this.sway*.108*accent+.07*descend
    this.hipX+=this.sway*7+drive*11-guard*9
    this.hipY+=drive*18+guard*7
    this.lean+=.21*drive+.08*punch-.13*guard
    this.headTilt-=.095*drive+.07*guard
    this.headTilt+=accent*(this.toss*.085-.08*this.sway)
    if(ice){
      this.lean+=.19*cast+.23*sweep-.095*(1-run)+.09*punch
      this.hipY+=12*cast+15*sweep-7*(1-run)+4*punch
      this.headTilt+=.12*cast+.15*sweep
      this.hipX+=6*cast+10*sweep
    }
    if(mulk){
      // Lower center of gravity, tuck the chin, absorb contact at the hips.
      this.hipY+=6+9*brace+5*this.bash
      this.hipX-=6*brace+10*this.bash
      this.lean=.78*this.lean+.14*brace-.1*this.bash
      this.headTilt+=.09*brace-.08*this.bash
    }
    this.hipY=mix(this.hipY,-127+16*crouch-5*pump+1.7*breath,rise)
    this.hipY=mix(this.hipY,-68+2.5*breath,fall)
    this.lean=mix(this.lean,-.10-.11*pump,rise)
    this.lean=mix(this.lean,.68+.046*breath,fall)
    this.headTilt=mix(this.headTilt,-.13-.11*pump,rise)
    this.headTilt=mix(this.headTilt,.51+.04*breath,fall)
    // The camera moves in on the same player. Straighten up, shift weight,
    // then brush the edge of the mask using the regular arm solver.
    const relax=close*(1-this.strike)
    const salute=gesture*(1-this.strike)
    this.hipY=mix(this.hipY,(ice?-137:-125)+2.2*breath,relax)
    this.lean=mix(this.lean,.032+.025*breath+.06*salute,relax)
    this.headTilt+=.16*salute-.032*relax
    if(display)this.hipY=-135+1.4*breath
    const resting=mulk?relax*(1-brace):0
    if(mulk)this.plate=Math.max(this.plate,.94*resting)
    for(let i=0;i<2;i++){
      const far=i===0, side=far?1:-1
      const leg=this.legs[i],f=leg.end
      const cycle=(this.stride+(far?0:.5)+2)%1
      const footX=runKey(cycle,1),lift=runKey(cycle,2)
      f.x=far?63:-83;f.y=-16;f.tilt=0
      blend(f,footX,-16-lift*(mulk?.72:1),runKey(cycle,3),run)
      if(mulk)blend(f,far?75:-91,-16,0,brace*(1-run))
      blend(f,far?48+apex*19:-62,-35-(far?47:12)*apex+(far?-13:13)*p.vy/1020,far?.16:.85,air)
      blend(f,far?145:-79,far?-23:-15,far?-.31:.24,dip)
      if(far){
        blend(f,65+drive*18,-16,0,punch*(1-air))
        blend(f,Math.max(111,this.aimReach-15),-clamp(this.aimHeight-6,94,191),-.6,kick)
      }else blend(f,-61,-16,0,kick*(1-air))
      blend(f,far?57:-62,-16,0,rise)
      blend(f,far?88:-87,far?-16:-20,far?0:.8,fall)
      blend(f,ice?(far?38:-44):(far?51:-56),-16,0,relax)
      if(display)blend(f,far?44:-42,-16,0,1)
      f.y=Math.min(-16+altitude,f.y)
      // Chamber the kick in front of the hip on the way up.
      if(far)f.y+=Math.max(0,Math.min(-16+altitude-f.y,170*kick*(1-kick)))
      solve(leg,this.hipX+side*13,this.hipY,65,63,1,dt,-16+altitude)
      const arm=this.arms[i],hand=arm.end
      const cs=Math.cos(this.lean),sn=Math.sin(this.lean)
      const shoulder=mulk?25:ice?21:15
      const sx=this.hipX+sn*61+side*shoulder*cs,sy=this.hipY-cs*61+side*shoulder*sn
      const swing=side*Math.cos(step+.28)
      hand.x=far?68:-21;hand.y=(far?-174:-96)+breath*3;hand.tilt=0
      if(ice){hand.x=far?83:-50;hand.y=(far?-163:-103)+breath*2}
      blend(hand,far?74:9,far?-183:-139,0,guard)
      // Contralateral swing, following the stride with a relaxed elbow.
      const pumpArm=side*Math.cos(step+.16)
      blend(hand,sx+17-(mulk?48:66)*pumpArm,sy+28+37*swing-8*Math.sin(2*step),0,run)
      blend(hand,far?93:-86,far?-180-31*apex:-130+apex*28,0,air)
      blend(hand,far?78:-65,far?-97:-29,0,dip)
      if(!far){
        blend(hand,this.aimReach+19*drive,-this.aimHeight,0,punch)
        blend(hand,-92,-110,0,kick)
      }else{
        blend(hand,-68-24*drive,-105-19*drive,0,punch)
        blend(hand,46,-188,0,kick)
      }
      // Settle the free hand on the collar on victory, brace on a loss.

      if(far){
        blend(hand,sx+42+11*pump,sy-23-8*pump,0,rise)
        blend(hand,98,-72,0,fall)
      }else{
        blend(hand,-29,-120+9*pump,0,rise)
        blend(hand,50,-37+breath*4,0,fall)
      }
      if(relax){
        blend(hand,far?60:-32,far?-197+breath*2:-94+breath*2,0,relax)
        if(far)blend(hand,37+5*Math.sin(salute*PI),-220+3*breath,-.18,salute)
      }
      if(ice){
        blend(hand,far?-44:157,far?-91:-this.aimHeight-9,0,punch)
        blend(hand,far?65:-68,far?-156:-179,0,rise)
        blend(hand,far?88:-50,far?-167:-103,0,relax)
        blend(hand,far?115:-89,far?-194:-116,0,Math.max(salute,cast))
        if(salute>.2){this.palmSide=0;this.palm=salute}
        blend(hand,far?109:-90,far?-99:-142,0,sweep)
      }
      if(mulk){
        const loose=(1-run)*(1-air)*(1-dip)*(1-this.strike)*(1-relax)*(1-rise)*(1-fall)
        blend(hand,far?76:11,(far?-161:-122)+3*breath,0,loose)
        blend(hand,far?39:29,-135+breath*2,0,resting)
        blend(hand,far?88:83,(far?-151:-119)+6*this.bash,0,brace)
      }
      if(display&&!mulk)blend(hand,far?66:-40,(far?-148:-91)+2*breath,0,1)
      solve(arm,sx,sy,47,54,-1,dt,Infinity,win&&far)
    }
  }
}
