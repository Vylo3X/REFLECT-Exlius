import {tailored} from './tailoring.ts'
import {armor} from './armor.ts'
import {rimeSheet} from './rime.ts'
import {isOzen,isMulk,isRime,printDye,kitTone,shades} from './kit.ts'
import type {Motion,Joint} from './motion.ts'

type Ctx=CanvasRenderingContext2D
// Source rectangles in the transparent ONYX sheet. Separate hand for
// the open-palm drive, with a shared elbow and an independent wrist.
const cuts=[
  [44,29,377,404],[522,19,298,417],[988,29,233,398],[1447,9,202,431],
  [81,462,266,413],[536,465,236,410],[923,569,360,244],[1394,494,325,372]
] as const
// Same joint order as ONYX. Keep the helmet fins clear of the neck pivot.
const ozenParts=[
  [19,97,389,308],[470,24,276,472],[877,49,222,398],[1259,38,163,437],
  [99,538,217,456],[480,542,187,452],[797,700,321,211],[1252,570,188,395]
] as const
const angle=(a:Joint,b:Joint)=>Math.atan2(a.x-b.x,b.y-a.y)
export class Athlete {
  atlas:HTMLCanvasElement
  readonly accent:string
  readonly ice:boolean
  readonly mulk:boolean
  readonly ozen:boolean
  private halo:boolean
  constructor(img:HTMLImageElement,kit:number,chrome=false,halo=false,sport=false,private mythic?:HTMLImageElement){
    this.halo=halo
    this.ice=isRime(kit)
    this.mulk=isMulk(kit)
    this.ozen=isOzen(kit)
    this.accent=this.ozen?'#d9a2ff':this.mulk?'#ffc751':this.ice?'#8be7ff':kitTone(kit)===0?'#bda5fc':shades[kitTone(kit)]
    const a=this.atlas=document.createElement('canvas')
    a.width=288*(this.ice?13:8);a.height=512
    const ctx=a.getContext('2d')!
    ctx.scale(2,2) // draw in design units, read pixels at double density
    ctx.imageSmoothingQuality='high'
    if(mythic){armor(ctx,img,kit,mythic);return}
    if(this.mulk){
      const plates=[
        [42,75,310,332],[404,62,345,400],[843,63,235,397],[1262,47,167,414],
        [61,535,252,447],[489,540,185,442],[786,657,324,238],[1228,509,231,510]
      ]
      for(const [i,[x,y,w,h]] of plates.entries())ctx.drawImage(img,x,y,w,h,i*144,2,140,246)
      if(chrome||sport){
        // Refinish only the ceramic panels. Keep gold hardware, visor and skin.
        const frame=ctx.getImageData(0,0,a.width,a.height),d=frame.data
        for(let i=0;i<d.length;i+=4){
          if(d[i+3]===0||d[i]<96||Math.abs(d[i]-d[i+2])>26||Math.abs(d[i]-d[i+1])>24)continue
          const light=d[i]/255
          const v=chrome?light**6:light**2
          d[i]=chrome?18+135*v:19+28*v
          d[i+1]=chrome?20+147*v:45+102*v
          d[i+2]=chrome?32+153*v:75+179*v
        }
        ctx.putImageData(frame,0,0)
      }
      return
    }
    if(this.ice){rimeSheet(ctx,img,kit);if(chrome)eclipse(ctx,true);else if(sport)race(ctx,true);return}
    const pieces=this.ozen?ozenParts:cuts
    for(let i=0;i<pieces.length;i++){
      const [x,y,w,h]=pieces[i]
      ctx.drawImage(img,x,y,w,h,i*144,2,140,246)
    }
    if(this.ozen)return
    printDye(ctx,kit)
    if(chrome)eclipse(ctx,false)
    else if(sport)race(ctx,false)
  }
  private drawRime(c:Ctx,m:Motion){
    const leg=(near:boolean)=>{
      const {base,joint,end}=m.legs[near?1:0]
      this.part(c,near?11:4,base.x,base.y,angle(base,joint)+(near?-.24:.073),-27,-14,52,98)
      this.part(c,near?12:5,joint.x,joint.y,angle(joint,end)+(near?-.19:.03),-24,-22,46,90)
      this.part(c,6,end.x,end.y,end.tilt,-16,-20,47,36)
    }
    const arm=(near:boolean)=>{
      const {base,joint,end}=m.arms[near?1:0],a=angle(joint,end)
      this.part(c,near?8:2,base.x,base.y,angle(base,joint)+(near?-.21:.13),-18,-14,36,73)
      if(near)this.part(c,9,joint.x,joint.y,a-.14,-17,-14,35,74)
      else this.part(c,3,joint.x,joint.y,a+.16,-17,-14,34,iPalm(false)?70:96,iPalm(false)?.52:1)
      if(iPalm(near))this.part(c,7,end.x,end.y,a+1.85-.31*m.palm,-7,-29,36,33)
      else if(near)this.part(c,10,end.x,end.y,a-.09,-11,-6,24,32)
    }
    const iPalm=(near:boolean)=>m.palmSide===(near?1:0)&&m.palm>.2
    arm(false);leg(false);leg(true)
    const a=m.lean
    this.part(c,1,m.hipX,m.hipY,a,-33,-92,66,101)
    this.part(c,0,m.hipX+Math.sin(a)*79,m.hipY-Math.cos(a)*79,m.headTilt-.002*m.locks,-29,-51,58,55)
    arm(true)
  }
  private drawMulk(c:Ctx,m:Motion){
    const leg=(i:number)=>{
      const {base,joint,end}=m.legs[i]
      this.part(c,4,base.x,base.y,angle(base,joint),-26,-14,49,96)
      this.part(c,5,joint.x,joint.y,angle(joint,end),-18,-13,38,91)
      this.part(c,6,end.x,end.y,end.tilt,-17,-23,54,39)
    }
    const arm=(i:number)=>{
      const {base,joint,end}=m.arms[i]
      this.part(c,2,base.x,base.y,angle(base,joint),-27,-25,53,84)
      this.part(c,3,joint.x,joint.y,angle(joint,end),-18,-12,36,83)
    }
    const a=m.lean
    arm(0);leg(0);leg(1)
    this.part(c,1,m.hipX,m.hipY,a,-48,-95,100,110)
    this.part(c,0,m.hipX+Math.sin(a)*80,m.hipY-Math.cos(a)*80,m.headTilt,-27,-55,63,66)
    arm(1)
    if(m.plate<.005)return
    // Telescoping plates slide behind the center plate. Keep the insignia rigid.
    const open=m.unfold,hand=m.arms[1].end
    c.save()
    c.translate(hand.x+(16+11*open)*m.plate,hand.y-4+49*(1-open))
    c.rotate(.28*(1-m.plate)-.105*open+.12*m.bash)
    c.scale(.52+.48*m.plate,.8+.2*m.plate)
    c.globalAlpha*=Math.min(1,4*m.plate)
    const sheet=this.gray&&this.mono?this.mono:this.atlas
    const dx=-43,dy=44*open
    c.drawImage(sheet,7*288,4,280,154,dx,-80-dy,96,85)
    c.drawImage(sheet,7*288,338,280,158,dx,-3+dy,96,88)
    c.drawImage(sheet,7*288,156,280,186,dx,-47,96,96)
    c.restore()
  }
  draw(c:Ctx,m:Motion){
    if(this.mythic){tailored(c,m,this.atlas,this.mulk?2:this.ice?1:this.ozen?3:0);return}
    if(this.halo){
      c.save();c.translate(m.hipX+Math.sin(m.lean)*76,m.hipY-Math.cos(m.lean)*76-62)
      c.rotate(-.13);c.strokeStyle='#181f35';c.lineWidth=6;c.beginPath();c.ellipse(0,0,32,7,0,0,Math.PI*2);c.stroke()
      c.strokeStyle='#fff1b5';c.lineWidth=3;c.stroke();c.restore()
    }
    if(this.mulk){this.drawMulk(c,m);return}
    if(this.ice){this.drawRime(c,m);return}
    const oz=this.ozen
    const leg=(i:number)=>{
      const {base,joint,end}=m.legs[i]
      this.part(c,4,base.x,base.y,angle(base,joint),oz?-21:-28,-16,oz?42:56,95)
      this.part(c,5,joint.x,joint.y,angle(joint,end),oz?-20:-24,-15,oz?40:48,84)
      this.part(c,6,end.x,end.y,end.tilt,-17,-19,52,35)
    }
    const arm=(i:number)=>{
      const {base,joint,end}=m.arms[i],a=angle(joint,end)
      this.part(c,2,base.x,base.y,angle(base,joint)-(oz?.07:.14),oz?-24:-22,oz?-20:-15,oz?48:41,oz?80:72)
      if(m.palm>.12&&i===m.palmSide){
        this.part(c,3,joint.x,joint.y,a+.06,-16,-12,33,67,oz?.70:.737)
        this.part(c,7,end.x,end.y,a-(oz?2.74:1.25)*m.palm,oz?-11:-14,-6,oz?22:28,oz?40:33)
      }else this.part(c,3,joint.x,joint.y,a+.09,-16,-12,33,85)
    }
    c.save()
    arm(0);leg(0);leg(1)
    const a=m.lean
    const hx=m.hipX+Math.sin(a)*75,hy=m.hipY-Math.cos(a)*75
    if(oz){
      this.part(c,1,m.hipX,m.hipY,a,-33,-91,67,110)
      this.part(c,0,hx,hy,m.headTilt,-54,-55,85,68)
    }else{
      this.part(c,1,m.hipX,m.hipY,a,-35,-87,70,97)
      this.part(c,0,hx,hy,m.headTilt-.003*m.locks,-29,-53,61,65)
    }
    arm(1)
    c.restore()
  }
  private mono?:HTMLCanvasElement
  private gray=false
  monochrome(on:boolean){
    this.gray=on
    if(on)this.prepareMono()
  }
  prepareMono(){
    if(this.mono)return
    const a=this.mono=document.createElement('canvas');a.width=this.atlas.width;a.height=this.atlas.height
    const ctx=a.getContext('2d')!;ctx.filter="grayscale(1)";ctx.drawImage(this.atlas,0,0)
  }
  private part(c:Ctx,id:number,x:number,y:number,angle:number,l:number,t:number,w:number,h:number,crop=1){
    c.save();c.translate(x,y);c.rotate(angle)
    c.drawImage(this.gray&&this.mono?this.mono:this.atlas,id*288,4,280,492*crop,l,t,w,h)
    c.restore()
  }
}

// Bake silver paneling and a four-point insignia once per cached rig.
function eclipse(c:Ctx,ice:boolean){
 const slots=ice?[1,2,4,5,11,12]:[1,2,3,4,5,6]
 for(const i of slots){
  const x=i*288,frame=c.getImageData(x,0,288,512),p=frame.data
  for(let row=0;row<512;row++)for(let col=0;col<288;col++){
   const y=row/2,u=col/2
   const k=4*(row*288+col)
   if(!p[k+3])continue
   const v=(p[k]+p[k+1]+p[k+2])/765
   if(v<.065)continue
   const slash=Math.abs(y+u*.62-(i===1?145:202))
   const steel=slash<8||u<16||u>124||y>222
   const light=steel?118+133*v:(ice?24:12)+v*(ice?62:42)
   p[k]=light*.85;p[k+1]=light;p[k+2]=light+(ice?30:14)
  }
  c.putImageData(frame,x,0)
 }
 c.save();c.globalCompositeOperation='source-atop';c.translate(217,83)
 c.fillStyle=ice?'#94faff':'#fff';c.beginPath()
 for(let i=0;i<8;i++){
  const r=i%2?7:26;c.lineTo(Math.sin(i*Math.PI/4)*r,Math.cos(i*Math.PI/4)*r*1.35)
 }
 c.closePath();c.fill();c.restore()
}

// Sew a diagonal sash, double cuff bands and a chest insignia into the atlas.
function race(c:Ctx,ice:boolean){
 const slots=ice?[1,2,4,5,11,12]:[1,2,3,4,5,6],trim=ice?'#cffffd':'#ffe35e'
 for(const i of slots){
  const x=i*288,a=c.getImageData(x,0,288,512),p=a.data
  for(let row=0;row<512;row++)for(let col=0;col<288;col++){
   const y=row/2,u=col/2
   const k=4*(row*288+col)
   if(!p[k+3])continue
   const v=(p[k]+p[k+1]+p[k+2])/765
   if(v<.055)continue
   const stripe=i===1?y+.74*u:y-u*.21
   const team=i===1?stripe>157:Math.abs(u-74)<38
   const band=Math.abs(stripe-(i===1?157:141))
   const rgb=band<8||band>15&&band<20?(ice?[193,255,253]:[255,213,53]):team?(ice?[35,86,184]:[26,42,61]):ice?[55,197,206]:[226,100,34]
   const gain=.54+.64*v
   for(let j=0;j<3;j++)p[k+j]=rgb[j]*gain
  }
  c.putImageData(a,x,0)
 }
 c.save();c.globalCompositeOperation='source-atop';c.translate(221,75);c.rotate(.28)
 c.fillStyle=trim
 for(const x of [-16,-4,8])c.fillRect(x,-16,7,32)
 c.restore()
}
