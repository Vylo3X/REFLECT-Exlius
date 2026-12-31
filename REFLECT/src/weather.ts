import {FLOOR} from './match.ts'
type Ctx=CanvasRenderingContext2D
const {sin,cos,floor,PI}=Math
const wrap=(x:number)=>x-floor(x)
const a=Array.from({length:256},(_,i)=>wrap(17893*sin(i*31.47+8)))
const b=a.slice().reverse()
// Bake translucent brushes once. All motion uses elapsed game time and
// fixed particle counts, independent of the camera and simulation ticks.
function brush(color:string,cloud=false){
 const tile=document.createElement('canvas')
 tile.width=tile.height=128
 const c=tile.getContext('2d')!
 for(let i=0;i<(cloud?34:1);i++){
  const x=cloud?34+a[i]*60:64,y=cloud?36+b[i]*56:64,r=cloud?14+20*a[i+11]:64
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(1,color+'00')
  c.globalAlpha=cloud?.24:1;c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
 }
 return tile
}
function curtain(){
 const tile=document.createElement('canvas')
 tile.width=800;tile.height=160
 const c=tile.getContext('2d')!
 for(let i=0;i<800;i++){
  const x=i/800,y=94+24*sin(9*x)+14*cos(17*x)+4*sin(42*x)
  const g=c.createLinearGradient(0,0,0,y+12)
  g.addColorStop(0,'#787cff00');g.addColorStop(.52,'#389de944')
  g.addColorStop(.88,'#45ffcc');g.addColorStop(1,'#76ffdc00')
  c.globalAlpha=sin(x*PI)**2*(.72+.28*b[i%256]);c.fillStyle=g;c.fillRect(i,0,1,160)
 }
 return tile
}
export class Weather{
 private steam=brush('#ffe1c5',true)
 private mist=brush('#ffe4fa',true)
 private gold=brush('#ffae43')
 private blue=brush('#68dfff')
 private pink=brush('#ff3388')
 private lights=curtain()
 paint(c:Ctx,place:string,t:number,lite:boolean){
  c.save()
  // The deck extends 1.2% past each edge for tracking camera overscan.
  c.translate(-19.2,0);c.scale(1.024,1)
  c.beginPath();c.rect(0,0,1600,FLOOR);c.clip()
  if(place==='volt'){
   for(let j=0;j<3;j++){
    const x=j===0?543:j===1?1061:1298,y=j===2?82:188
    c.globalAlpha=.18+.75*Math.max(0,cos(3*t+j))**8
    c.drawImage(this.pink,x-46,y-46,92,92)
   }
   // Paired fall/splash phases share the same impact position.
   for(let j=0;j<2;j++){
    c.strokeStyle=j?'#c2edff':'#8dcdff';c.lineWidth=j?2.05:1.25
    c.globalAlpha=j?.62:.4;c.beginPath()
    for(let i=j;i<(lite?86:184);i+=2){
     const f=wrap(b[i]+t*(1.03+.46*a[i]+j*.48)),x=1700*a[i]-70
     if(f<.86){
      const y=f*805-40,u=x+(FLOOR-y)*.14,l=12+10*j+15*b[i]
      c.moveTo(u,y);c.lineTo(u+l*.14,y-l)
     }else{
      const p=(f-.86)/.14,w=p*(6+7*b[i]),y=FLOOR-20*p*(1-p)
      c.moveTo(x-w,y);c.lineTo(x-w-3,y-2);c.moveTo(x+w,y);c.lineTo(x+w+3,y-2)
     }
    }
    c.stroke()
   }
  }else if(place==='blackout'){
   c.globalAlpha=.42+.1*sin(t*5)+.05*sin(t*11)
   c.drawImage(this.gold,660,258,710,670)
   for(let j=0;j<3;j++){
    const x=j===0?531:j===1?1060:1390,y=j===0?496:j===1?651:375
    for(let i=0;i<(lite?5:9);i++){
     const p=wrap(t*(.24+.04*j)+i/(lite?5:9)),d=84+340*p
     c.globalAlpha=.46*sin(PI*p)*(1-p*.56)
     c.drawImage(this.steam,x-d*.5+p*(74*sin(t*.96+j-p*3)-68),y-d*.53-p*388,d,d*1.16)
    }
   }
   c.fillStyle='#ffc267'
   for(let i=0;i<(lite?16:37);i++){
    const p=wrap(a[i]+t*(.18+.2*b[i]))
    c.globalAlpha=sin(PI*p);c.fillRect(610+620*b[i]+36*sin(t*2+i),653-480*p,2.8,5+6*a[i])
   }
  }else if(place==='frost'){
   c.globalAlpha=.69;c.drawImage(this.lights,110+105*sin(t*.31),-55+23*cos(t*.61),1360,326)
   c.globalAlpha=.33;c.drawImage(this.lights,300+135*cos(t*.41),-40+29*sin(t*.46),1090,377)
   c.fillStyle='#9aeaff'
   for(let i=0;i<26;i++){
    c.globalAlpha=.24+.21*sin(t*2.8+i)
    c.fillRect(320+980*a[i]+15*cos(i+t),510+128*b[i],12+36*b[i],1.7)
   }
   c.fillStyle='#fff'
   for(let i=0;i<(lite?36:86);i++){
    const p=wrap(a[i]+t*(.084+.111*b[i])),d=1.5+3.4*b[i]
    c.globalAlpha=.34+.57*b[i]
    c.fillRect(1600*wrap(b[i]+t*.024+.021*sin(i+t)),p*FLOOR,d,d)
   }
  }else if(place==='orbit'){
   c.globalAlpha=.55+.22*sin(t*1.6);c.drawImage(this.blue,518,169,564,209)
   c.fillStyle='#fff'
   for(let i=0;i<(lite?20:48);i++){
    const x=200+1200*a[i],y=b[i]*238
    c.globalAlpha=.42+.42*sin(t*(1+2*a[i])+i)
    c.fillRect(x,y,2,2)
    if(i%5===0){c.fillRect(x-4,y,10,1);c.fillRect(x,y-4,1,10)}
   }
   for(let i=0;i<3;i++){
    const p=wrap(t*.19+i*.33)
    if(p>.28)continue
    const u=p/.28,x=1340-i*231-u*514,y=10+48*i+u*168
    c.strokeStyle='#c6edff'
    for(let j=0;j<10;j++){
     c.globalAlpha=(1-j/10)*sin(u*PI);c.lineWidth=2.8-.22*j
     c.beginPath();c.moveTo(x+14*j,y-4.57*j);c.lineTo(x+14*j+14,y-4.57*j-4.57);c.stroke()
    }
   }
  }else{
   const moon=place==='moon'
   c.globalAlpha=.28+.09*sin(t*1.45)
   if(moon)c.drawImage(this.mist,511,-96,539,543)
   else c.drawImage(this.gold,1051,72,596,453)
   for(let i=0;i<(lite?3:6);i++){
    const p=wrap(a[i]+t*(.021+.011*b[i]))
    c.globalAlpha=.33*sin(p*PI)
    c.drawImage(this.mist,2150*p-560,(moon?260:354)+126*b[i]+15*sin(i+t*.48),710,123)
   }
   if(moon){
    for(let i=0;i<(lite?21:44);i++){
     const p=wrap(a[i]+t*(.093+.091*b[i])),x=1600*wrap(b[i]+.047*t+.03*sin(t*1.6+i))
     c.globalAlpha=.89*sin(p*PI)**.4;c.fillStyle=i%3?'#ffcae8':'#ff7fbc'
     c.beginPath();c.ellipse(x,p*FLOOR,6+4*a[i],1.5+3.5*Math.abs(sin(i+4*t)),t*2+i,0,2*PI);c.fill()
    }
   }else{
    c.fillStyle='#382840';c.globalAlpha=.85
    for(let i=0;i<8;i++){
     const x=2100*wrap(.039*t+(i>4?.48:0))+i*45-450,y=171+35*Math.abs(i-3)+27*sin(t*.74+i*.43)
     const dy=9*sin(6*t+i),w=13+6*b[i]
     c.beginPath();c.moveTo(x-w,y-dy);c.quadraticCurveTo(x-5,y-5,x,y)
     c.quadraticCurveTo(x+6,y-5,x+w,y-dy);c.lineTo(x,y+5);c.fill()
    }
    c.fillStyle='#fff4a8'
    for(let i=0;i<21;i++){
     c.globalAlpha=.46+.36*sin(t*2+i)
     c.fillRect(1600*wrap(a[i]+.043*t),430+179*b[i]+27*cos(i+t*1.8),4,3)
    }
   }
  }
  c.restore()
 }
}
