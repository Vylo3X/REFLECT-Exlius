import {clamp,FLOOR,type Signal} from './match.ts'
type Ctx=CanvasRenderingContext2D
const ink='#171412',cream='#fff2d9',gold='#ffea53',mint='#56efe4',red='#ff4936'
const tau=Math.PI*2
const fract=(v:number)=>v-Math.floor(v)
const seed=Array.from({length:80},(_,i)=>fract(5378.9*Math.sin(i*142.815+33.3)))
const cosines=seed.map(u=>Math.cos(u*tau)),sines=seed.map(u=>Math.sin(u*tau))
const color=(i:number)=>i?red:mint
const inks=[ink,cream,mint,red,gold]
const counts={win:42,step:3,land:10,dash:12,hit:13,perfect:24,trail:1}

// Each shard has an analytic trajectory in seconds. A fixed pool bounds
// costs even when a correction delivers several events at once.
export class Debris{
  static readonly limit=72
  private next=0
  private active=0
  private pieces=Array.from({length:Debris.limit},()=>({
    x:0,y:0,vx:0,vy:0,g:0,born:-10,life:0,w:0,l:0,r:0,spin:0,fill:''
  }))
  clear(){for(const a of this.pieces)a.life=0;this.next=this.active=0}
  get count(){return this.active}
  emit(kind:'step'|'land'|'hit'|'perfect'|'dash'|'win'|'trail',x:number,y:number,side:number,dir:number,time:number,reduced:boolean){
    const floor=kind==='step'||kind==='land'||kind==='dash'
    const win=kind==='win',tail=kind==='trail'
    if(reduced&&(tail||kind==='step'))return
    const n=counts[kind]
    for(let i=0;i<(reduced?Math.ceil(n/3):n);i++){
      const j=this.next,u=seed[j],v=seed[(j+19)%72],s=seed[(j+27)%72]
      this.next=(j+1)%this.pieces.length
      const a=this.pieces[j]
      if(!a.life)this.active++
      a.born=time;a.x=x;a.y=y
      a.fill=j%4===0?ink:j%4===1?cream:kind==='perfect'?gold:color(side)
      if(win){
        a.x=clamp(x+(v-.5)*610,10,1590);a.y=-95-220*s
        a.vx=(s-.5)*270;a.vy=166+272*u;a.g=273
        a.r=12*u;a.spin=23*(v-.5);a.l=7+7*s;a.w=5+5*u;a.life=2.55
      }else if(floor){
        const d=kind==='land'?(i%2?-1:1):-dir
        a.x+=d*(15+45*s);a.vx=(55+240*u)*(kind==='dash'?2:1)*d
        a.vy=-33-v*140;a.g=960
        a.r=-d*v*.48;a.spin=d*(u-.5)*2.8
        a.life=.12+.22*s;a.w=2+5*s;a.l=4+v*(kind==='dash'?49:23)
        if(i%3)a.fill=cream
      }else{
        const r=tau*u,cs=cosines[j],sn=sines[j]
        const speed=tail?33+v*91:145+v*(kind==='perfect'?670:430)
        a.x+=cs*(tail?24:37);a.y+=sn*(tail?23:37)
        a.vx=cs*speed;a.vy=sn*speed-32;a.g=tail?180:590
        a.r=r;a.spin=tail?12:(s-.5)*5
        a.l=tail?5+4*u:8+24*v;a.w=tail?4:3+5*s;a.life=tail?.19:.22+.24*u
      }
    }
  }
  paint(c:Ctx,time:number){
    if(!this.active)return
    // One path per ink, even when the pool fills on consecutive contacts.
    for(const fill of inks){
      let started=false
      for(const a of this.pieces){
        if(!a.life||a.fill!==fill)continue
        const t=time-a.born,q=t/a.life
        if(q>=1){a.life=0;this.active--;continue}
        const x=a.x+a.vx*t,y=a.y+a.vy*t+a.g*t*t*.5
        if(y>FLOOR+21||y<0||x<0||x>1600)continue
        const r=a.r+a.spin*t,cs=Math.cos(r),sn=Math.sin(r)
        const len=(1-q)*a.l,w=a.w*(1-q*q)
        if(!started){c.beginPath();started=true}
        c.moveTo(x-cs*len,y-sn*len)
        c.lineTo(x-sn*w,y+cs*w);c.lineTo(x+cs*len,y+sn*len)
        c.lineTo(x+sn*w*.45,y-cs*w*.45);c.closePath()
      }
      if(started){c.fillStyle=fill;c.fill()}
    }
  }
}

// The lower half of the orb texture holds four different prints in two
// detail levels. Using the same sheet puts it in use before the first serve.
const tile=256,printTop=512
const resolution=[.59,.59,.46,.59]
export function bakeImpacts(c:Ctx){
  for(let row=0;row<2;row++)for(let col=0;col<4;col++){
    c.save()
    c.translate((col+.5)*tile,printTop+(row+.5)*tile)
    c.scale(resolution[col],resolution[col])
    stamp(c,col===2,col===3,row===1,col===2?gold:col===0?mint:red)
    c.restore()
  }
}
function stamp(c:Ctx,perfect:boolean,score:boolean,lite:boolean,accent:string){
  // A cutout shock ring and broken screen-printed wedges, behind the ball.
  const r=perfect?90:72
  c.lineWidth=9;c.strokeStyle=ink
  c.beginPath();c.arc(0,0,r,.15,5.8);c.stroke()
  c.lineWidth=5.5;c.strokeStyle=accent
  c.beginPath();c.arc(0,0,r+2,-1.58,2.1);c.stroke()
  // The two cut-paper strokes point along the return. They leave
  // the ball's centre clear even during the perfect stop.
  if(!score){
    const reach=perfect?84:62
    for(let i=0;i<2;i++){
      const y=(i?-1:1)*(r*.48+7),x=r*.88
      c.beginPath()
      c.moveTo(x,y);c.lineTo(x+reach*(i?.76:1),y*.82)
      c.lineTo(x+6,y+(i?-1:1)*9);c.closePath()
      c.lineWidth=3;c.strokeStyle=ink;c.stroke();c.fillStyle=i?cream:accent;c.fill()
    }
  }
  const n=lite?6:perfect?22:15
  for(let layer=0;layer<3;layer++){
    c.beginPath()
    const s=layer===0?1.17:layer===1?1:.76
    for(let i=0;i<n;i++){
      const angle=tau*i/n+.16*seed[i]+.14
      const x=Math.cos(angle),y=Math.sin(angle)
      const inner=12+r*.62,outer=r+s*(.3+seed[i])*86*(perfect?1.3:1)
      const w=8*s+(layer===0?3:0)
      c.moveTo(x*inner-y*w,y*inner+x*w)
      c.lineTo(x*outer+y*w,y*outer-x*w)
      c.lineTo(x*inner+y*w*.65,y*inner-x*w*.65);c.closePath()
    }
    c.fillStyle=layer===0?ink:layer===1?accent:cream;c.fill()
  }
  if(perfect){
    // A clean gold four-point glint reads at phone scale without a flash.
    c.save()
    c.rotate(-.27)
    c.lineWidth=4;c.strokeStyle=ink;c.fillStyle=gold
    const center=86,l=34
    for(let i=0;i<2;i++){
      c.beginPath();c.moveTo(center-l,0);c.lineTo(center-6,-6)
      c.lineTo(center,-l*.85);c.lineTo(center+6,-6);c.lineTo(center+l,0)
      c.lineTo(center+6,6);c.lineTo(center,l*.85);c.lineTo(center-6,6)
      c.closePath();c.stroke();c.fill()
      c.rotate(Math.PI)
    }
    c.restore()
  }
  if(perfect&&!lite){
    c.rotate(.12);c.fillStyle=ink;c.beginPath()
    for(let i=0;i<34;i++){
      const a=i*tau/34,cs=Math.cos(a),sn=Math.sin(a)
      const x=cs*(r+21),y=sn*(r+21)
      c.moveTo(x+3,y);c.arc(x,y,3,0,tau)
    }
    c.fill()
    for(let i=0;i<4;i++){
      c.rotate(tau/4)
      c.beginPath();c.moveTo(r+13,0);c.lineTo(r+51,6);c.lineTo(r+63,26)
      c.lineTo(r+68,6);c.lineTo(r+110,0);c.lineTo(r+68,-6)
      c.lineTo(r+63,-24);c.lineTo(r+52,-5);c.closePath()
      c.fillStyle=gold;c.fill();c.strokeStyle=ink;c.lineWidth=3;c.stroke()
    }
  }
}

export function impactPrint(c:Ctx,sheet:HTMLCanvasElement,e:Signal,age:number,aspect:number,lite:boolean,heat=0){
  const duration=e.perfect?.38:.31
  const p=clamp(age/(lite?duration*.64:duration),0,1)
  if(p>=1)return
  const col=e.perfect?2:e.kind==='score'?3:e.side
  const growth=1-(1-p)**3
  const size=tile/resolution[col]*(.51+.77*growth)*(lite?.66:1)*(1+.10*heat)
  c.save();c.translate(e.x,FLOOR-e.h)
  c.scale(e.side&&e.kind==='hit'?-aspect:aspect,1)
  c.globalAlpha=(1-p)**.8
  c.drawImage(sheet,col*tile*1.5,(printTop+(lite?tile:0))*1.5,tile*1.5,tile*1.5,-size/2,-size/2,size,size)
  c.restore()
}

// The small details travel with the distant plane. They never enter the
// foreground effects pool or obscure the contact cue.
export function airPrint(c:Ctx,place:string,t:number,sudden:boolean){
  c.save()
  if(['moon','orbit','frost','blackout'].includes(place)){
    const ember=place==='blackout',petals=place==='moon',stars=place==='orbit'
    c.fillStyle=petals?'#ffcbea':ember?'#ffb647':'#e5faff'
    for(let i=0;i<32;i++){
      const x=seed[i]*1600+Math.sin(t+i)*(stars?0:17)
      const y=620*fract(seed[i+31]+(stars?0:ember?-.14:.065)*t)
      c.globalAlpha=.36+.26*Math.sin(i+2*t)
      c.fillRect(x,y,petals?6:2,ember?6:2.5)
    }
  }else if(place==='volt'){
    c.fillStyle=cream
    for(let i=0;i<26;i++){
      const x=68+seed[i]*1480,y=42+seed[i+28]*252
      const r=1.4+1.35*Math.cos(2*t+i*9.4)
      c.fillRect(x-r*.55,y-r*1.7,r*1.1,r*3.4);c.fillRect(x-1.6*r,y-r*.3,3.2*r,.6*r)
    }
    for(let i=0;i<20;i++){
      const w=6+seed[i+20]*21,x=seed[i]*1612-12*Math.sin(t+i*.4)
      c.globalAlpha=.32+.29*Math.sin(2.7*t+8.1*i)
      c.fillRect(x,493+56*seed[i+4],w,2.4)
    }
  }else{
    if(place==='ridge'){
      c.fillStyle=cream;c.globalAlpha=.44
      for(let i=0;i<12;i++){
        const y=442+111*seed[i+10],x=1740*fract(seed[i]+t*(.015+.045*seed[i+1]))-130
        c.fillRect(x,y,40+seed[i+2]*110,2.6)
      }
    }
    c.globalAlpha=.86;c.fillStyle=sudden?ink:place==='ridge'?'#4f2831':ink
    // Small ink swifts. Two loose groups pass behind the court.
    for(let i=0;i<8;i++){
      const x=2080*fract(t*.023+(i>4?.58:.13))-220+seed[i]*170
      const y=(i>4?284:193)+seed[i+12]*79+18*Math.sin(t*1.15+i)
      const h=6*Math.sin((7+i*.23)*t+i),w=6+7*seed[i+21]
      c.beginPath();c.moveTo(x-w,y-h);c.lineTo(x-4,y-3-h*.67)
      c.lineTo(x,y);c.lineTo(x+3,y-4-h*.6);c.lineTo(x+w,y-h-1)
      c.lineTo(x+4,y-h*.25);c.lineTo(x,y+4);c.lineTo(x-3,y-h*.25);c.closePath();c.fill()
    }
  }
  c.restore()
}
