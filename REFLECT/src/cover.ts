import type {Limb, Motion} from './motion.ts'
import {clamp} from './match.ts'

// The illustrated title pose uses the exact same segmented sprites and bone
// lengths as gameplay. Angles here are authored from the positive X axis.
function limb(l:Limb,x:number,y:number,a:number,b:number,upper:number,lower:number,tilt=0){
  l.base.x=x;l.base.y=y
  l.joint.x=x+a*Math.cos(upper);l.joint.y=y+a*Math.sin(upper)
  l.end.x=l.joint.x+b*Math.cos(lower);l.end.y=l.joint.y+b*Math.sin(lower)
  l.end.tilt=tilt
}
const wave=(x:number)=>Math.sin(clamp(x,0,1)*Math.PI)**2
export function strikePose(r:Motion,t:number,since:number,still:boolean,ice=false){
  const beat=still?0:Math.sin(t*2.24)
  const sweep=still?0:Math.sin(t*2.24-.65)
  const wind=still?0:wave(since/.27)
  const drive=still?0:wave((since-.14)/.37)
  const ride=still?0:wave((since-.28)/.77)
  // Load the wrist under the chin and step through with the open palm.
  // The front knee stays above the lead sneaker while the back leg extends.
  r.lean=.61+.028*beat-.39*wind+.085*drive
  r.hipX=-24-12*wind+5*drive;r.hipY=3*beat+8*wind
  r.headTilt=-.06+.03*sweep+.14*wind
  r.palmSide=0;r.palm=1-.5*wind
  r.locks=-3+2*sweep
  limb(r.legs[0],r.hipX+12,r.hipY-4,65,63,.10-.046*beat-.17*wind,1.43-.18*wind,0)
  limb(r.legs[1],r.hipX-11,r.hipY+2,65,63,2.42+.06*beat-.32*wind,2.62-.01*beat+.36*wind,-.15-.18*drive)
  const x=r.hipX+Math.sin(r.lean)*61,y=r.hipY-Math.cos(r.lean)*61
  limb(r.arms[0],x+12,y+7,47,54,.09+.042*beat+1.17*wind-.11*drive,-.28-.04*sweep-1.22*wind+.16*drive)
  limb(r.arms[1],x-19,y-3,47,54,2.84+.054*sweep-.40*wind,2.85+.06*beat-.61*wind+.21*drive)
  if(ice){
    r.headTilt=.14+.03*beat-.14*drive
    limb(r.arms[0],x+11,y+6,47,54,.16+.8*wind,-.38-.37*wind+.65*drive)
    limb(r.arms[1],x-19,y-4,47,54,2.81+.08*beat,2.33+.25*wind+.63*drive)
  }
  return {lift:beat*2+wind*3-drive*2,wind,drive,ride,
    orbX:167+2*sweep-11*wind+7*drive+18*ride,orbY:-60+2*beat-3*drive-11*ride,
    spin:still?0:sweep*.08+Math.PI*.5*clamp((since-.22)/.78,0,1)}
}
// Preserve a clear margin between the ball and the leaderboard even
// at full extension on the narrowest supported aspect ratio.
export const coverX=.49
export function coverScale(w:number,h:number){
  return Math.min(2.18,900*w/h*.239/215)
}

type Ctx=CanvasRenderingContext2D
const gold='#ffcc21',sun='#ffed58',white='#fffbed',mint='#91ffff'
function shard(c:Ctx,x:number,y:number,dx:number,dy:number,width:number,color:string){
  c.beginPath();c.moveTo(x,y);c.lineTo(x+dx,y+dy);c.lineTo(x+width,y+width*.84)
  c.closePath();c.fillStyle=color;c.fill()
}
// Short tapered motion lines leave the mask and the ball unobstructed.
export function streak(c:Ctx,t:number,wind:number,drive:number){
  c.save()
  c.rotate(-.13+.045*wind+.017*Math.sin(t*2.24))
  shard(c,-139,-8,230,-10,13,white)
  shard(c,-133,5,247,-17,7,gold)
  shard(c,-154,-25,49,0,5,mint)
  shard(c,-110,24,196,-23,5,sun)
  shard(c,7,9,124+24*drive,-4,11,white)
  c.restore()
}
export function spark(c:Ctx,t:number,drive:number,ride:number){
  c.save()
  c.rotate(.17*Math.sin(t*1.38))
  const size=1+.45*drive-.24*ride
  c.scale(size,size)
  for(let j=0;j<15;j++){
    c.rotate(Math.PI*2/15)
    const reach=(j%3===1?76:j%3===0?56:44)+5*Math.sin(t*3+j*1.6)
    c.beginPath();c.moveTo(-15,15);c.lineTo(-8,reach*.55);c.lineTo(-8,reach);c.lineTo(9,14)
    c.closePath();c.fillStyle=j%3===1?white:j%3===0?gold:sun;c.fill()
  }
  c.restore()
}
export function motes(c:Ctx,t:number){
  c.save()
  for(let j=0;j<22;j++){
    const d=(t*.16+j*.39)%1
    const x=343*((.296*j+d*.11)%1)-169,y=121-249*d
    const a=Math.sin(Math.PI*d)
    c.globalAlpha=a*a*.93
    if(j%4===0){
      const l=8*a
      c.beginPath();c.moveTo(x,y-l);c.lineTo(x+1.55,y-1.5);c.lineTo(x+l*.8,y)
      c.lineTo(x+1.55,y+1.5);c.lineTo(x,y+l);c.lineTo(x-1.55,y+1.5)
      c.lineTo(x-l*.8,y);c.lineTo(x-1.55,y-1.5);c.closePath()
      c.fillStyle=white;c.fill()
    }else shard(c,x,y,8,-6,1.7,j%2?white:sun)
  }
  c.restore()
}
