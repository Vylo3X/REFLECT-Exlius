import type {Motion,Limb,Joint} from './motion.ts'
import {porthole} from './armor.ts'
type C=CanvasRenderingContext2D
const ink='#100f19',gold='#d79b45'
const angle=(a:Joint,b:Joint)=>Math.atan2(a.x-b.x,b.y-a.y)
const palettes=[
 ['#251f25','#100f17','#51444a','#171218'],
 ['#ede1d3','#978686','#fff7ec','#c2aea1'],
 ['#232438','#101325','#42425c','#19182c'],
 ['#251e36','#100f1f','#504364','#1c132a']
]
function paint(c:C,color:string,stroke=0){
 c.fillStyle=color;c.fill()
 if(stroke){c.lineWidth=stroke;c.strokeStyle=ink;c.stroke()}
}
// A single silhouette following hip, knee and ankle (or shoulder, elbow
// and wrist). A curved outside edge and a fold inside a bend join the two.
function fabric(c:C,limb:Limb,a:number,b:number,d:number,p:string[],far:boolean,leg:boolean){
 const {base,joint,end}=limb
 const alpha=angle(base,joint),beta=angle(joint,end)-alpha
 const h=Math.hypot(joint.x-base.x,joint.y-base.y)
 const length=Math.hypot(end.x-joint.x,end.y-joint.y)
 const s=Math.sin(beta),co=Math.cos(beta),x=-length*s,y=h+length*co
 const bend=Math.atan2(s,co)/2,dx=Math.cos(bend)*b,dy=Math.sin(bend)*b
 const tx=Math.sin(bend),ty=Math.cos(bend)
 const outside=b*(1+.3*Math.abs(tx)),inside=b*.45
 const hi=bend>0?outside:inside,lo=bend<0?outside:inside
 c.save();c.translate(base.x,base.y);c.rotate(alpha)
 c.beginPath();c.moveTo(-a,0)
 c.bezierCurveTo(-a,-a*1.48,a,-a*1.48,a,0)
 c.bezierCurveTo(a,h*.56,dx+hi*tx,h+dy-hi*ty,dx,h+dy)
 c.bezierCurveTo(dx-hi*tx,h+dy+hi*ty,x+d*co+19*s,y+d*s-19*co,x+d*co,y+d*s)
 c.quadraticCurveTo(x-15*s,y+15*co,x-d*co,y-d*s)
 c.bezierCurveTo(x-d*co+18*s,y-d*s-18*co,-dx-lo*tx,h-dy+lo*ty,-dx,h-dy)
 c.bezierCurveTo(-dx+lo*tx,h-dy-lo*ty,-a,h*.56,-a,0)
 c.closePath();paint(c,far?p[3]:p[0],2.4);c.clip()
 // The shadow, crease and highlight flow around the bend.
 c.beginPath();c.moveTo(-a*1.4,-a);c.lineTo(-a*.55,-a)
 c.quadraticCurveTo(-a*.8,h*.52,-dx*.38,h-dy*.4)
 c.lineTo(dx*.46,h+dy*.48-6);c.lineTo(-dx*.39,h-dy*.5+8)
 c.lineTo(x-co*d*.47,y-s*d*.47);c.lineTo(x-co*d*2,y-s*d*2)
 c.lineTo(-dx*2,h-dy*2);paint(c,p[1])
 c.beginPath();c.moveTo(a*.75,1);c.quadraticCurveTo(a*.83,h*.32,a*.54,h*.6)
 c.lineTo(a*.54,7);paint(c,far?p[0]:p[2])
 c.translate(0,h);c.rotate(beta)
 c.beginPath();c.moveTo(-b,14);c.lineTo(b*.53,5);c.lineTo(-b*.7,20);paint(c,p[1])
 if(leg){
  c.beginPath();c.moveTo(d*.63,length-5);c.lineTo(b*.64,15);c.lineTo(d*.34,length-19);paint(c,far?p[0]:p[2])
 }
 c.restore()
}
function trim(c:C,x:number,y:number,w:number,h:number,color:string){
 c.beginPath();c.roundRect(x,y,w,h,Math.min(h/2,4));paint(c,color,1.6)
}
export function tailored(c:C,m:Motion,sheet:HTMLCanvasElement,n:number){
 const ice=n===1,heavy=n===2,oz=n===3,p=palettes[n]
 const time=performance.now()*.001
 c.save();c.lineJoin='round'
 function art(id:number,x:number,y:number,a:number,l:number,t:number,w:number,h:number,from=0,to=1){
  c.save();c.translate(x,y);c.rotate(a)
  c.drawImage(sheet,id*288,4+492*from,280,492*(to-from),l,t,w,h)
  c.restore()
 }
 function shine(x:number,y:number,size:number,phase:number){
  c.save();c.translate(x,y);c.globalCompositeOperation='lighter'
  c.globalAlpha*=.28+.19*Math.sin(time*3+phase)
  const g=c.createRadialGradient(0,0,0,0,0,size)
  g.addColorStop(0,'#ffdfff');g.addColorStop(.48,'#a132ef');g.addColorStop(1,'#8125fe00')
  c.fillStyle=g;c.fillRect(-size,-size,size*2,size*2);c.restore()
 }
 function leg(i:number){
  const l=m.legs[i],{joint,end,base}=l,theta=angle(joint,end)
  const w=heavy?26:ice?20:oz?18:19
  fabric(c,l,w,w*(ice?.93:.82),ice?15:heavy?16:12,p,heavy&&!i,true)
  c.save();c.translate(base.x,base.y);c.rotate(angle(base,joint))
  if(!n){
   c.beginPath();c.moveTo(-16,0);c.quadraticCurveTo(-14,30,-13,54);c.lineTo(-10,29);c.lineTo(-9,0);paint(c,'#ddc393')
   c.beginPath();c.moveTo(-11,27);c.quadraticCurveTo(8,11,7,28);c.quadraticCurveTo(2,20,-11,31);paint(c,'#ddc393')
  }
  if(heavy&&i)for(const j of [14,33]){
   trim(c,-27,j,20,17,'#945729');trim(c,-25,j+1,16,6,'#d7984e')
   trim(c,-19,j+4,5,8,'#ffce73')
  }
  if(ice){
   c.beginPath();c.moveTo(-19,36);c.lineTo(14,15);c.lineTo(-18,44);paint(c,'#baaaa2')
  }
  c.restore()
  if(heavy||oz)art(5,joint.x,joint.y,theta,heavy?-22:-18,-13,heavy?44:36,83)
  if(ice){
   c.save();c.translate(joint.x,joint.y);c.rotate(theta)
   trim(c,-16,46,32,13,'#0d4854');trim(c,-17,46,34,5,gold);c.restore()
  }
  const shoe=heavy?55:oz?50:ice?51:47
  art(6,end.x,end.y,end.tilt,-16,-17,shoe,33)
 }
 function arm(i:number){
  const l=m.arms[i],{base,joint,end}=l,theta=angle(joint,end),upper=angle(base,joint)
  const palm=m.palmSide===i&&m.palm>.23
  const icy=ice&&i===1
  const cloth=icy?['#acc9dd','#577a9d','#ebfaff','#829ab4']:ice?['#115c65','#102a37','#50d0ba','#123b49']:p
  const w=heavy?22:oz?16:15
  fabric(c,l,w,w*.79,w*.62,cloth,!i,false)
  if(icy){
   art(8,base.x,base.y,upper-.13,-18,-14,37,69)
   art(9,joint.x,joint.y,theta-.13,-16,-10,33,67)
   art(palm?7:10,end.x,end.y,theta,-12,-9,25,31)
  }else{
   if(heavy||oz)art(2,base.x,base.y,upper,-w-3,-w,w*2+6,heavy?51:48,0,.6)
   if(!n){
    c.save();c.translate(base.x,base.y);c.rotate(upper)
    c.beginPath();c.moveTo(-14,4);c.quadraticCurveTo(-11,15,9,9);c.quadraticCurveTo(-2,20,-13,13);paint(c,'#e2ca9e')
    c.restore()
   }
   if(ice){
    c.save();c.translate(joint.x,joint.y);c.rotate(theta)
    trim(c,-13,30,26,18,'#133842');trim(c,-14,42,28,6,gold);c.restore()
    if(palm)art(7,end.x,end.y,theta,-14,-8,28,34)
    else{
     c.save();c.translate(end.x,end.y);c.rotate(theta)
     trim(c,-11,-8,22,22,'#1d3844')
     for(let k=0;k<4;k++)trim(c,-10+k*5,2,6,11-Math.abs(k-1),'#225665')
     trim(c,-13,-5,9,13,'#28717d');c.restore()
    }
   }else{
    const width=heavy?35:oz?32:29
    const top=heavy?-8:oz?-16:19
    art(3,joint.x,joint.y,theta,-width/2,top,width,(palm?55:72)-top,(!n?.39:0),palm?.72:1)
    if(palm)art(7,end.x,end.y,theta-(oz?2.72:1.25)*m.palm,-13,-8,27,36)
    if(oz)shine(joint.x-Math.sin(theta)*15,joint.y+Math.cos(theta)*15,22,i)
   }
  }
 }
 arm(0)
 const a=m.lean,x=m.hipX,y=m.hipY
 if(ice){
  c.save();c.translate(x+Math.sin(a)*77,y-Math.cos(a)*77);c.rotate(a+.18*m.wind)
  c.beginPath();c.moveTo(1,-7);c.quadraticCurveTo(-39,-18,-61,9-m.hem)
  c.lineTo(-46,7-m.hem);c.lineTo(-50,17-m.hem);c.quadraticCurveTo(-21,0,2,6)
  paint(c,'#f5eadb',2);c.restore()
 }
 if(n===0||oz){
  c.save();c.translate(x,y);c.rotate(a+.12*m.wind)
  c.beginPath();c.moveTo(-30,-31);c.quadraticCurveTo(-36,22,-54-m.wind*20,54-m.hem*.6)
  c.quadraticCurveTo(-24,47,-4,8);c.lineTo(12,-15);paint(c,oz?'#6c449f':'#64162c',2);c.restore()
 }
 leg(0);leg(1)
 const tw=heavy?99:oz?77:ice?78:71
 art(1,x,y,a,-tw*.5,heavy?-98:-94,tw,heavy?113:oz?116:109)
 const hx=x+Math.sin(a)*80,hy=y-Math.cos(a)*80
 if(heavy)art(0,hx,hy,m.headTilt,-38,-64,76,71)
 else if(oz){
  art(0,hx,hy,m.headTilt,-52,-69,86,79)
  shine(hx+19,hy-27,18,0);shine(x+Math.sin(a)*46+7,y-47,29,2)
 }else if(ice){
  art(0,hx+2,hy+6,m.headTilt,-43,-76,79,89)
  c.save();c.translate(x,y);c.rotate(a)
  // Wrap the sash over the trouser seam, with a moving split tail.
  c.beginPath();c.moveTo(-32,-8);c.quadraticCurveTo(-3,2,31,-10)
  c.lineTo(30,2);c.quadraticCurveTo(0,13,-32,3);c.closePath();paint(c,'#0e505c',2)
  c.beginPath();c.moveTo(-30,-4);c.quadraticCurveTo(1,5,30,-7)
  c.strokeStyle='#54bcb7';c.lineWidth=2;c.stroke()
  c.translate(13,0);c.rotate(.18+.16*m.wind+.06*Math.sin(time*3))
  for(const side of [-1,1]){
   c.rotate(side*.22);c.beginPath();c.moveTo(-5,0)
   c.lineTo(4,0);c.quadraticCurveTo(6,22,side*9+3,38+side*5)
   c.lineTo(side*9-6,42+side*5);c.closePath();paint(c,side<0?'#123741':'#1e7479',1.6)
   c.rotate(-side*.22)
  }
  trim(c,-7,-6,14,12,gold);c.restore()
 }
 else art(0,hx,hy,m.headTilt-.003*m.locks,-36,-61,69,73)
 arm(1)
 if(heavy&&m.plate>.005){
  const hand=m.arms[1].end
  c.save();c.translate(hand.x+23*m.plate,hand.y-4+49*(1-m.unfold))
  c.rotate(.28*(1-m.plate)-.105*m.unfold+.12*m.bash)
  c.globalAlpha*=Math.min(1,4*m.plate);c.scale(.6+.4*m.plate,.8+.2*m.plate)
  porthole(c,sheet,m.unfold,time);c.restore()
 }
 c.restore()
}
