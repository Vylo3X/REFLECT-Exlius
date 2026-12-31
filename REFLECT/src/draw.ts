import {mythic} from './mythic.ts'
import {Weather} from './weather.ts'
import {metal} from './orb.ts'
import {strikePose,coverX,coverScale,streak,spark,motes} from './cover.ts'
import {spotlight,pads,selectPads,stance,orbit} from './lineup.ts'
import type {Focus} from './warmup.ts'
import {Debris,bakeImpacts,impactPrint,airPrint} from './print.ts'
import {intensity,perfectStop,recoil} from './feel.ts'
import { Motion } from './motion.ts'
import {ONYX,isOzen,isMulk,isRime,normalizeKit} from './kit.ts'
import { Athlete } from './athlete.ts'
import { VISIBLE_HEIGHT } from './display.ts'
import {WIDTH,FLOOR,ICE_TIME,MAX_SPEED,clamp,finalRally,inRange, type Fighter,type Match,type Signal} from './match.ts'
type Ctx=CanvasRenderingContext2D
type Marks={skin?:number,sport?:number,chrome?:number,orbit?:number,lab?:number}
type Pt=[number,number]
let aspect=1
const paper='#fff3dc',ink='#141310',sky='#62efe7',fire='#fc3421'
const drawPath=(c:Ctx, points:Pt[],fill:string, outline='',width=1)=>{
  c.beginPath()
  for(const p of points)c.lineTo(...p)
  c.closePath();c.fillStyle=fill;c.fill()
  if(outline){c.lineWidth=width;c.strokeStyle=outline;c.stroke()}
}
function circle(c:Ctx,x:number,y:number,r:number,fill:string,line?:string,w=0){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill()
  if(line){c.strokeStyle=line;c.lineWidth=w;c.stroke()}
}
function glint(c:Ctx,x:number,y:number,r:number){
  c.beginPath()
  c.moveTo(x,y-r);c.lineTo(x+r*.24,y-r*.24);c.lineTo(x+r,y);c.lineTo(x+r*.24,y+r*.24)
  c.lineTo(x,y+r);c.lineTo(x-r*.24,y+r*.24);c.lineTo(x-r,y);c.lineTo(x-r*.24,y-r*.24)
  c.closePath();c.fill()
}
function printMetal(c:Ctx,id:number){
  const radius=id<3?35:id<6?42:39
  const ice=id===8||id===9
  if(id===9){
    drawPath(c,[[-51,-14],[-21,-51],[24,-48],[53,-8],[38,38],[-1,54],[-46,33]],'#b9f4ff','#124577',4)
  }
  circle(c,0,0,radius+2,ink,paper,2)
  c.drawImage(metal(),-radius,-radius,radius*2,radius*2)
  if(id===1||id===2||id===4){
    c.strokeStyle=id===2?sky:fire;c.lineWidth=4;c.beginPath();c.arc(0,0,radius+6,0,2*Math.PI);c.stroke()
  }
  if(id>=7&&id!==10){
    c.strokeStyle=c.fillStyle=ice?'#95edff':'#ccb4ff';c.lineWidth=3
    c.beginPath();c.arc(0,0,44,-1.6,-.3);c.stroke()
    glint(c,37,-25,6);glint(c,-33,33,4)
  }
}
// The upper eight stamps cover the orb and targeting cues. The same
// sheet holds the hit artwork so no texture is created on a return.
class Stamps{
  readonly sheet=document.createElement('canvas')
  constructor(){
    const sheet=this.sheet
    sheet.width=1920;sheet.height=1536
    const c=sheet.getContext('2d')!
    c.scale(1.5,1.5)
    for(let i=0;i<8;i++){
      c.save();c.translate((i%4)*256+128,(i>>2)*256+128);c.scale(2,2)
      if(i===6)this.target(c)
      else printMetal(c,i)
      c.restore()
    }
    for(let j=0;j<3;j++){
      c.save();c.translate(1152,128+256*j);c.scale(2,2);printMetal(c,j+8);c.restore()
    }
    bakeImpacts(c)
  }
  private target(c:Ctx){
    const r=23
    circle(c,0,0,r,ink,paper,3)
    circle(c,0,0,r*.62,fire,paper,2)
    for(let i=0;i<4;i++){
      c.rotate(Math.PI/2)
      c.fillStyle=ink;c.fillRect(-5,r-14,10,23)
      c.fillStyle=paper;c.fillRect(-2.5,r-12,5,19)
    }
    circle(c,0,0,5,paper)
  }
  paint(c:Ctx,id:number,x:number,y:number,spin:number,size=128){
    c.save();c.translate(x,y);c.scale(aspect,1)
    if(spin)c.rotate(spin)
    const half=id===6?64:id<2?88:id===3||id===4?104:128
    const w=half*size/128
    c.drawImage(this.sheet,(id>=8?4:id%4)*384+192-half*1.5,(id>=8?id-8:id>>2)*384+192-half*1.5,3*half,3*half,-w/2,-w/2,w,w)
    c.restore()
  }
}
// Reuse packed coordinates across physics steps, including the stroke normals.
// No ring array shifts, per-vertex arrays or individual dot fill calls.
const SAMPLES=40
class Ribbon {
  xs=new Float32Array(SAMPLES);ys=new Float32Array(SAMPLES)
  nx=new Float32Array(SAMPLES);ny=new Float32Array(SAMPLES)
  count=0;start=0
  put(x:number,y:number,limit=SAMPLES){
    while(this.count>=limit){this.start=(this.start+1)%SAMPLES;this.count--}
    const n=(this.start+this.count++)%SAMPLES
    this.xs[n]=x;this.ys[n]=y
  }
  draw(c:Ctx,x:number,y:number,r:number,flash:boolean,danger=false,quiet=false,accent?:string,boost=false,frost=false){
    const n=this.count
    if(n<2)return
    const end=(this.start+n-1)%SAMPLES
    this.xs[end]=x;this.ys[end]=y
    for(let i=0;i<n;i++){
      const j=(i+this.start)%SAMPLES
      const start=i===0?j:(j+SAMPLES-1)%SAMPLES,next=i===n-1?j:(j+1)%SAMPLES
      const dx=this.xs[next]-this.xs[start],dy=this.ys[next]-this.ys[start]
      const mag=Math.max(.01,Math.sqrt(dx*dx+dy*dy))
      this.nx[j]=-dy/mag;this.ny[j]=dx/mag
    }
    if(accent){
      this.band(c,0,r+1,ink,true)
      this.band(c,0,r,flash?'#ffeb83':accent,false)
      this.band(c,0,r*.36,paper,false)
      return
    }
    this.band(c,0,r+2,ink,true)
    this.band(c,0,r,flash?'#ffeb51':danger?'#ff5438':sky,false)
    this.band(c,-1,r*.43,paper,false)
    if(quiet)return
    this.band(c,-34,r*.16,flash?ink:paper,false);this.band(c,35,r*.09,ink,false)
    c.beginPath()
    for(let i=0;i<n-1;i+=3){
      const j=(i+this.start)%SAMPLES
      const span=r*(i/(n-1))*.55
      for(let v=-1;v<=1;v++)c.rect(this.xs[j]+v*3-1.4,this.ys[j]+span*v-1,2.5,2.5)
    }
    c.fillStyle=ink;c.fill()
  }
  band(c:Ctx,offset:number,r:number,color:string,line:boolean){
    c.beginPath()
    const n=this.count
    for(let i=0;i<2*n;i++){
      const p=i<n?i:2*n-i-1,j=(p+this.start)%SAMPLES,k=p/(n-1)
      const u=(1-k)*offset+(i<n?1:-1)*(.035+.965*k)*r
      c.lineTo(this.xs[j]+u*this.nx[j],this.ys[j]+u*this.ny[j])
    }
    c.closePath()
    if(line){c.lineWidth=3;c.strokeStyle=ink;c.stroke()}
    c.fillStyle=color;c.fill()
  }
}
function actor(c:Ctx,p:Fighter,tm:number,locked:boolean,
    rig:Motion,athlete:Athlete,stamps:Stamps,x:number,h:number,over=false,quiet=false,cached=false,showcase=0){
  const foot=FLOOR-h
  const color=p.side?'#ff634e':sky
  c.save()
  if(!quiet && rig.slide>.08){
    c.save();c.globalAlpha=rig.slide
    c.beginPath()
    for(let i=0;i<8;i++){
      const y=foot-11-i*13
      c.moveTo(x,y-6);c.lineTo(x-p.dashDir*(136+(i%3)*49),y+2);c.lineTo(x,y+3)
    }
    c.fillStyle=paper;c.fill();c.restore()
  }
  c.save();c.translate(x,foot)
  c.scale(aspect*rig.facing*rig.turnScale,1)
  if((!quiet||showcase>0)&&rig.strike>.12){
    // Swipe follows the current extension of the striking limb.
    const leg=showcase?showcase===4:p.pose===4||p.pose===5
    const limb=leg?rig.legs[0]:rig.arms[1]
    const theta=Math.atan2(limb.end.y-limb.base.y,limb.end.x-limb.base.x)
    const r=Math.hypot(limb.end.y-limb.base.y,limb.end.x-limb.base.x)+19
    c.save();c.translate(limb.base.x,limb.base.y);c.rotate(theta)
    c.globalAlpha=rig.strike*.92
    for(let j=0;j<3;j++){
      c.beginPath()
      c.arc(0,0,r+10*j,-.12,leg?1.47:1.04)
      c.strokeStyle=j===0?ink:j===1?paper:color;c.lineWidth=j===0?21:j===1?10:4;c.stroke()
    }
    c.restore()
  }
  athlete.draw(c,rig)
  if(p.armed&&!p.mulk&&!over){
    const palm=rig.arms[1].end
    const pulse=quiet?0:Math.sin(tm*12)
    circle(c,palm.x,palm.y,17+pulse*2,'#100d20b0',athlete.accent,3)
    c.fillStyle='#fff8f4';glint(c,palm.x,palm.y,13+2*pulse)
  }
  const markerY=foot+rig.hipY-75*Math.cos(rig.lean)-98
  c.restore()
  if(over){c.restore();return}
  if(locked){
    const size=128*(1+2*Math.sin(tm*9)/23)
    stamps.paint(c,6,x,markerY+8,0,size)
  }else drawPath(c,[[x-20,markerY],[x+20,markerY],[x,markerY+29]],color,ink,4)
  c.restore()
}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
type Location={x:number,h:number}
export class Arena{
  private backdrop:HTMLElement
  private athletes:Athlete[]
  private sheet:HTMLImageElement
  private frost:HTMLImageElement
  private wardrobe=new Map<number,Athlete>()
  private looks=[ONYX,ONYX]
  private rig=[new Motion(),new Motion()]
  private trail=new Ribbon()
  private fx:{event:Signal,t:number,heat:number}[]=[]
  private debris=new Debris()
  private finishAt=-1
  private sky:HTMLElement
  private floor:HTMLElement
  private lastSole=[-1,-1]
  private airborne=[false,false]
  private previous=[{x:280,h:0},{x:1320,h:0},{x:800,h:225}]
  private zoom=1;private pan=0;private tm=0;private spin=0
  private stamps=new Stamps()
  private showcase=0
  // Posing is visual only. Neither the saved exhibition nor a real match
  // receives these events.
  pose(m:Match,high:boolean){
    if(this.athletes[0].mulk){this.rig[0].demonstrate();return}
    this.showcase=high?4:3
    const p=m.players[0]
    this.rig[0].event({...p,pose:this.showcase,rear:false},
      {kind:'hit',side:0,x:p.x+162,h:p.h+(high?196:149)})
  }
  get inImpact(){
    const latest=this.fx[this.fx.length-1]
    return !!latest&&this.tm-latest.t<.15
  }
  shake=false
  cachedDetails=false
  steadyCamera=false
  private weather=new Weather()
  liveScenery=true
  private lastZoom=0;private lastOffset=0;private lastShift=0;private lastW=0;private lastH=0;private mono=false
  private prism:HTMLImageElement
  private armor:HTMLImageElement
  constructor(sheet:HTMLImageElement,backdrop:HTMLElement,frost=sheet,armor=sheet,prism=sheet){
    this.prism=prism
    this.armor=armor
    this.frost=frost
    this.sheet=sheet;this.backdrop=backdrop
    this.sky=backdrop.querySelector<HTMLElement>('#horizon')!
    this.floor=backdrop.querySelector<HTMLElement>('#deck')!
    const original=new Athlete(sheet,ONYX)
    this.wardrobe.set(ONYX,original)
    this.athletes=[original,original]
  }
  inspect(kit:number,id:number){
    if(id===3&&!isRime(kit))return mythic(kit)
    const img=isOzen(kit)?this.prism:isMulk(kit)?this.armor:isRime(kit)?this.frost:this.sheet
    return new Athlete(img,kit,id===2,false,id===1)
  }
  wearTrial(actor:Athlete){
    this.looks[0]=-1
    this.athletes[0]=actor
    actor.monochrome(false)
    this.silver[0]=false
  }
  private silver=[false,false]
  dress(local:number,rival:number,mine:Marks={},other:Marks={}){
    this.silver[0]=!!mine.orbit;this.silver[1]=!!other.orbit
    local=normalizeKit(local);rival=normalizeKit(rival)
    const a=mine.skin===3&&!isRime(local)?800+local:local+(mine.chrome?100:0)+(mine.lab?200:0)+(mine.sport?400:0),b=other.skin===3&&!isRime(rival)?800+rival:rival+(other.chrome?100:0)+(other.lab?200:0)+(other.sport?400:0)
    if(this.looks[0]===a&&this.looks[1]===b)return
    for(const i of [0,1]){
      const kit=i?rival:local,key=i?b:a
      if(this.looks[i]===key)continue
      let art=this.wardrobe.get(key)
      if(!art){
        art=key>=800?mythic(kit):new Athlete(isOzen(kit)?this.prism:isMulk(kit)?this.armor:isRime(kit)?this.frost:this.sheet,kit,key%200>=100,key%400>=200,key>=400)
        this.wardrobe.set(key,art)
        // Limit retained HD and monochrome skin sheets on phones.
        if(this.wardrobe.size>4)for(const old of this.wardrobe.keys()){
          if(old!==a&&old!==b){this.wardrobe.delete(old);break}
        }
      }
      this.athletes[i]=art
      this.looks[i]=key
      this.athletes[i].monochrome(this.mono)
    }
  }
  reset(){
    this.debris.clear();this.finishAt=-1;this.showcase=0
    this.airborne.fill(false);this.lastSole.fill(-1)
    this.trail.count=0;this.fx.length=0;this.zoom=1;this.pan=0;this.spin=0
    this.rig=[new Motion(),new Motion()]
    this.previous=[{x:280,h:0},{x:1320,h:0},{x:800,h:225}]
  }
  // Capture only coordinates, once per fixed step. Discrete events are
  // immediate; positions are sampled between the last two ticks.
  beforeTick(m:Match){
    for(let i=0;i<3;i++){
      const item:Location=i===2?m.ball:m.players[i]
      this.previous[i].x=item.x;this.previous[i].h=item.h
    }
  }
  resync(m:Match,events:Signal[]){
    // A delayed return can change direction. Never draw a trail across
    // the correction or interpolate from the previous point.
    this.trail.count=0
    this.beforeTick(m)
    this.tick(m,events)
    this.beforeTick(m)
  }
  tick(m:Match,events:Signal[]){
    if(m.phase==='ready'){
      this.trail.count=0;this.fx.length=0
      this.previous[2].x=m.ball.x;this.previous[2].h=m.ball.h
      if(m.timer===114)this.beforeTick(m)
    }
    if(m.phase==='rally'&&!m.freeze&&!m.ball.ice){
      this.trail.put(m.ball.x,FLOOR-m.ball.h,m.ball.boosted?12:this.steadyCamera?19:SAMPLES)
      if(m.tick%(m.ball.perfect?3:6)===0)
        this.debris.emit('trail',m.ball.x,FLOOR-m.ball.h,1-m.ball.to,1,this.tm,this.steadyCamera)
    }
    for(const p of m.players){
      const i=p.side
      if(p.h>6)this.airborne[i]=true
      if(this.airborne[i]&&p.h===0){
        this.airborne[i]=false
        if(m.phase!=='point')this.debris.emit('land',p.x,FLOOR,i,1,this.tm,this.steadyCamera)
      }
    }
    for(const e of events){
      this.rig[e.side].event(m.players[e.side],e)
      if(e.kind==='serve'||e.kind==='lock')this.trail.count=0
      if(e.kind==='thaw')this.debris.emit('trail',e.x,FLOOR-e.h,e.side,1,this.tm,this.steadyCamera)
      if(e.kind==='dash'||e.kind==='jump'&&e.h===0)
        this.debris.emit(e.kind==='dash'?'dash':'land',e.x,FLOOR-e.h,e.side,m.players[e.side].dashDir,this.tm,this.steadyCamera)
      if(e.kind==='hit'||e.kind==='score'){
        this.previous[2].x=e.x;this.previous[2].h=e.h
        this.trail.count=0;this.trail.put(e.x,FLOOR-e.h)
        if(this.fx.length>=5)this.fx.shift()
        this.fx.push({event:e,t:this.tm,heat:intensity(m)})
        this.debris.emit(e.perfect?'perfect':'hit',e.x,FLOOR-e.h,e.side,1,this.tm,this.steadyCamera)
      }
    }
  }
  private resetColor(){
    if(this.mono){
      this.mono=false;this.backdrop.classList.remove('mono')
      for(const athlete of this.athletes)athlete.monochrome(false)
    }
  }
  private coverRig=new Motion()
  cover(c:Ctx,dt:number,w:number,h:number,still:boolean,since:number){
    this.resetColor()
    this.tm+=dt
    const t=still?0:this.tm
    const ice=this.athletes[0].ice
    const pose=strikePose(this.coverRig,t,since,still,ice)
    const scale=coverScale(w,h)
    // Keep the artwork circular even on 21:9 phones.
    aspect=1
    c.save()
    c.clearRect(0,0,c.canvas.width,c.canvas.height)
    c.scale(c.canvas.width/1600,c.canvas.height/VISIBLE_HEIGHT)
    c.translate(1600*coverX,462+pose.lift)
    c.scale(scale*16*h/(9*w),scale)
    if(!this.cachedDetails)motes(c,t)
    streak(c,t,pose.wind,pose.drive)
    c.save();c.translate(pose.orbX,pose.orbY)
    spark(c,t,pose.drive,pose.ride)
    this.stamps.paint(c,ice?8:7,0,0,pose.spin,111+17*pose.drive)
    c.restore()
    this.athletes[0].draw(c,this.coverRig)
    c.restore()
  }
  // One lightweight presentation pass. The plinths never move under a
  // fighter's feet. No live-match simulation, audio or network input here.
  lineup(c:Ctx,m:Match,dt:number,w:number,h:number,paired:boolean,still:boolean,since:number,selecting=false){
    this.resetColor()
    this.tm+=dt
    const t=this.tm
    aspect=16*h/(9*w)
    c.save()
    c.clearRect(0,0,c.canvas.width,c.canvas.height)
    c.scale(c.canvas.width/1600,c.canvas.height/VISIBLE_HEIGHT)
    if(!still&&!this.cachedDetails){
      // Thermals over the city. Use tiny vector kites and wind flecks.
      c.fillStyle='#fffce8'
      for(let j=0;j<24;j++){
        const cycle=(t*(.08+.008*(j%5))+j*.263)%1
        const x=1600*((j*.619+cycle*.09)%1),y=725-585*cycle
        const s=1.8+j%4
        c.globalAlpha=Math.sin(cycle*Math.PI)**2*.75
        c.beginPath();c.moveTo(x-s,y);c.lineTo(x,y-s*.54);c.lineTo(x+1.6*s,y-s);c.lineTo(x,y+s*.3);c.fill()
      }
      c.globalAlpha=1
    }
    for(const p of m.players){
      const i=p.side
      if(i===1&&!paired)break
      const rig=this.rig[i],pad=(selecting?selectPads:pads)[i]
      rig.sample(p,m,dt,0,p.x,0,1,.93,stance(t,i,still),this.athletes[i].ice,this.athletes[i].mulk)
      c.save()
      c.translate(1600*pad.x,900*pad.y);c.scale(pad.zoom,pad.zoom);c.translate(0,-FLOOR)
      actor(c,p,t,false,rig,this.athletes[i],this.stamps,0,0,true,true,this.cachedDetails,i===0?this.showcase:0)
      if(!i&&!paired&&!selecting){
        const ball=orbit(t,since,still)
        this.stamps.paint(c,this.athletes[0].ice?8:7,aspect*ball.x,FLOOR+ball.y,ball.spin,111)
      }
      c.restore()
    }
    c.restore()
  }
  draw(c:Ctx,m:Match,dt:number,w:number,h:number,alpha:number,menu?:Focus){
    this.tm+=dt
    const t=this.tm,b=m.ball,last=finalRally(m),[a,z]=m.players
    const live=m.phase==='rally'
    const over=m.phase==='over'
    const stopped=live&&perfectStop(m)
    const close=menu?.close??0
    if(!close)this.showcase=0
    const track=mix(this.previous[0].x,a.x,alpha)
    const follow=live&&!this.steadyCamera&&!menu&&!m.wall
    if(over&&!menu&&this.finishAt<0){
      this.finishAt=t
      const side=m.winner||0
      this.debris.emit('win',side?1320:280,0,side,1,this.tm,this.steadyCamera)
    }
    const target=follow?clamp((Math.min(a.x,WIDTH-z.x)-122)/2350,0,.068):0
    aspect=clamp(16/9*h/w,.7,1.22)
    const bx=mix(this.previous[2].x,b.x,alpha),by=FLOOR-mix(this.previous[2].h,b.h,alpha)
    const lerp=1-Math.exp(-dt*6)
    this.zoom+=(1+target-this.zoom)*lerp
    this.pan+=((follow?clamp((bx-800)*.031,-15,15):0)-this.pan)*lerp
    if(!follow && Math.abs(this.pan)<.025 && this.zoom-1<.0001){
      this.zoom=1;this.pan=0
    }
    // Scenery moves on its own composited layer, without a canvas-sized
    // bitmap copy or resampling of the sky art on every frame.
    const recent=this.fx[this.fx.length-1]
    const kick=this.shake&&recent&&!menu?recoil(recent.event,t-recent.t,recent.heat):0
    // Recoil stays on the moving canvas. A hit never promotes the full
    // scenery to new compositor layers or invalidates the static backdrop.
    const zoom=menu?mix(1.056,over?1.69:spotlight.zoom,close):this.zoom
    const offset=menu?close*(spotlight.x-800+(800-track)*zoom):-this.pan
    const shift=menu?mix(668,spotlight.y,close)-455-(FLOOR-455)*zoom:0
    // Both the deck and the fighters use this exact camera origin. Cache
    // transforms for the steady parts of the menu, including its close-up.
    if(zoom!==this.lastZoom||offset!==this.lastOffset||shift!==this.lastShift||w!==this.lastW||h!==this.lastH){
      this.lastZoom=zoom;this.lastOffset=offset;this.lastShift=shift;this.lastW=w;this.lastH=h
      const camera=(pan:number,y:number,z:number)=>pan===0&&y===0&&z===1?'none':
        'translate3d('+(pan*w/WIDTH).toFixed(2)+'px,'+(y*h/900).toFixed(2)+'px,0) scale('+z.toFixed(5)+')'
      this.floor.style.transform=camera(offset,shift,zoom)
      this.sky.style.transform=camera(offset*.30,shift*.24,1+(zoom-1)*.36)
    }
    // Prepare the two 4–4 textures separately in the preceding countdown.
    // A late join still gets the fallback in monochrome().
    if(m.phase==='ready'&&m.score[0]+m.score[1]===7){
      this.athletes[0].prepareMono()
      if(m.timer<90)this.athletes[1].prepareMono()
    }
    if(last!==this.mono){
      this.backdrop.classList.toggle('mono',last)
      for(const a of this.athletes)a.monochrome(last)
      this.mono=last
    }
    c.save()
    c.clearRect(0,0,c.canvas.width,c.canvas.height)
    c.scale(c.canvas.width/1600,c.canvas.height/VISIBLE_HEIGHT)
    const atmosphere=menu&&!menu.still&&!this.cachedDetails
    if(atmosphere&&!m.wall)airPrint(c,menu&&!over?'skybreak':this.backdrop.dataset.place||'skybreak',t,last)
    if(!menu&&!m.wall&&this.liveScenery){
      c.save();c.translate(800+offset,455);c.scale(zoom,zoom);c.translate(-800,-455)
      this.weather.paint(c,this.backdrop.dataset.place||"ridge",t,this.cachedDetails)
      c.restore()
    }
    c.translate(800+kick+offset,455+shift);c.scale(zoom,zoom);c.translate(-800,-455)
    if(live&&!b.ice&&close<.5){
      c.globalAlpha=1-2*close
      const accent=m.rally&&(!m.wall||b.to===1)?this.athletes[1-b.to].accent:undefined
      const width=(menu||this.steadyCamera?.76:1)*(8+7*Math.min(1,b.speed/MAX_SPEED))
      this.trail.draw(c,bx,by,width,b.perfect,b.to===0,!!menu||this.steadyCamera,accent,b.boosted,m.rally>0&&(!m.wall||b.to===1)&&this.athletes[1-b.to].ice)
      c.globalAlpha=1
    }
    for(const p of m.players){
      const i=p.side,rig=this.rig[i]
      if(i===1&&(close===1||m.wall))continue
      let x=mix(this.previous[i].x,p.x,alpha),height=mix(this.previous[i].h,p.h,alpha),recoil=0
      if(over){
        x=i?1320:280;height=0
      }else if(m.phase==='point'){
        const since=(130-m.timer+alpha)/120
        const k=clamp((since-.32)/.68,0,1)
        x=mix(x,i?1320:280,k*k*(3-2*k))
        height=Math.max(0,height+p.vy*since-1090*since*since)
        recoil=i===b.to?Math.sin(clamp(since/.4,0,1)*Math.PI):0
      }
      if(i===0)height*=1-Math.min(1,close*1.65)
      rig.sample(p,m,dt,height,x,recoil,this.steadyCamera ? .55:1,i===0&&!over?close:0,i===0?menu?.gesture:0,this.athletes[i].ice,this.athletes[i].mulk)
      const sole=rig.stride<0?Math.floor((rig.stride+1)*2):Math.floor(rig.stride*2)
      if(this.lastSole[i]!==sole&&height===0&&rig.weight>.6&&!over&&m.phase!=='point'){
        this.debris.emit('step',x,FLOOR,i,Math.sign(p.vx),t,this.steadyCamera)
      }
      this.lastSole[i]=sole
      actor(c,p,t,(live||m.phase==='ready')&&i===b.to,rig,this.athletes[i],this.stamps,x,height,over||!!menu,this.steadyCamera&&!menu,this.cachedDetails,i===0?this.showcase:0)
    }
    while(this.fx.length&&t-this.fx[0].t>.38)this.fx.shift()
    if(close<.2){
      for(const f of this.fx){
        impactPrint(c,this.stamps.sheet,f.event,t-f.t,aspect,this.steadyCamera,f.heat)
      }
      this.debris.paint(c,t)
    }
    if(close<.5&&m.phase!=='point'&&m.phase!=='over'){
      const ready=m.phase==='ready'
      this.spin+=dt*(stopped?.42:1)*(this.steadyCamera ? .62:1)*(ready?1:6+4*b.speed/MAX_SPEED)*(b.vx<0?-1:1)
      const id=ready?(b.to===0?4:3):b.to!==0?0:live&&inRange(a,b)&&!a.cd?2:1
      c.globalAlpha=1-2*close
      if(b.turnIn){
        c.save();c.translate(bx,by);c.scale(aspect,1);c.rotate(this.spin)
        c.strokeStyle='#e6afff';c.lineWidth=4
        for(let i=0;i<2;i++){
          c.beginPath();c.arc(0,0,49,0,2);c.stroke();c.rotate(Math.PI)
        }
        c.restore()
      }
      if(!ready&&m.rally>0&&(!m.wall||b.to===1)){
        const closeEnough=id===2&&!b.ice
        c.save();c.translate(bx,by);c.scale(aspect,1)
        if(closeEnough||b.boosted){
          c.strokeStyle=closeEnough?sky:'#ede5ff';c.lineWidth=4
          c.beginPath();c.arc(0,0,closeEnough?49:46,0,Math.PI*2);c.stroke()
          if(b.boosted){
            c.fillStyle='#fff9ef'
            glint(c,33,-32,11);glint(c,-32,32,8)
          }
        }
        c.restore()
        const ice=this.athletes[1-b.to].ice
        this.stamps.paint(c,b.ice?9:ice?8:this.athletes[1-b.to].mulk?10:7,bx,by,b.ice?0:this.spin*.34)
        if(m.rally&&this.athletes[1-b.to].mulk){
          c.save();c.translate(bx,by);c.scale(aspect,1);c.rotate(this.spin*.7)
          c.strokeStyle='#ffd45c';c.lineWidth=3.5
          for(let k=0;k<3;k++){
            c.beginPath();c.arc(0,0,45,0,1.06);c.stroke();c.rotate(2*Math.PI/3)
          }
          c.restore()
        }
        if(this.silver[1-b.to]&&!b.ice){
          c.save();c.translate(bx,by);c.scale(aspect,1);c.rotate(-.4)
          c.strokeStyle='#ebf6ff';c.lineWidth=2.8;c.beginPath();c.ellipse(0,0,56,16,0,0,Math.PI*2);c.stroke()
          c.fillStyle='#fff';glint(c,56*Math.cos(this.spin),16*Math.sin(this.spin),10);c.restore()
        }
        if(b.ice){
          c.save();c.translate(bx,by);c.scale(aspect,1)
          c.beginPath();c.arc(0,0,62,-Math.PI/2,Math.PI*(2*b.ice/ICE_TIME-.5))
          c.strokeStyle='#153558';c.lineWidth=10;c.stroke()
          c.strokeStyle='#efffff';c.lineWidth=5;c.stroke();c.restore()
        }
      }else this.stamps.paint(c,id,bx,by+(ready?Math.sin(t*6)*8:0),this.spin)
    }
    c.restore()
  }
}
