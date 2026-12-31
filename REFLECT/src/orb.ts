// One texture for the lobby, serve, every return and both Resonants.
// Sample the curved metal panels and softbox reflections only at startup.
let texture:HTMLCanvasElement|undefined
export function metal(){
 if(texture)return texture
 const o=document.createElement('canvas');o.width=o.height=384
 const g=o.getContext('2d')!,p=g.getImageData(0,0,384,384),d=p.data
 const q=Math.cos(.36),s=Math.sin(.36)
for(let j=0;j<384;j++)for(let i=0;i<384;i++){
 let x=(i-191.5)/191,y=(j-191.5)/191,r=x*x+y*y;if(r>1)continue
 let z=Math.sqrt(1-r),u=x*q-y*s,v=x*s+y*q,b=Math.atan2(u,z),w=Math.abs(v),k=(384*j+i)*4
 let X=2*z*x,Y=2*z*y,Z=2*z*z-1
 let h=Y+.24*X-.19*Math.sin(3*X+Z),f=1-z
 let metal=39+133*Math.max(0,-h)+60*Math.max(0,h)+90*Math.exp(-((h-.23)**2)/.035)+111*Math.exp(-((h+.51)**2)/.027)-32*Math.exp(-((h+.06)**2)/.018)+56*Math.exp(-((h-.82)**2)/.009)
 let rim=100*f**3+55*f**8
 let l=metal,blue=1,green=1
 let cut=Math.abs((b*3+15*Math.PI)%(2*Math.PI)-Math.PI)
 let line=w-.43-.085*Math.min(1,cut*1.3)
 if(w<.204||Math.abs(line)<.021||w>.87&&w<.895){l=metal*.14;blue=1.75;green=1.34}
 if(w>.204&&w<.23||line>.022&&line<.041)l+=78
 if(w<.027&&cut<2.54){l=218;green=1.17;blue=1.4}
 if(cut<.05&&line>.02&&w<.88)l*=.23
 let spec=135*Math.max(0,-.46*x-.77*y+.44*z)**38
 d[k]=l*.92+rim+spec;d[k+1]=l*green+rim+spec;d[k+2]=(l*1.08+14)*blue+rim+spec;d[k+3]=Math.min(255,(1-r)*11000)
}
 g.putImageData(p,0,0)
 texture=o
 return o
}

const path=[.67,.51,.40,.64,.67],bend=[-.153,.15,-.125,-.183]
export function rallyPoint(leg:number,u:number){
 const n=leg%4
 return {x:leg%2?1.055-1.11*u:1.11*u-.055,y:path[n]+(path[n+1]-path[n])*u+bend[n]*Math.sin(Math.PI*u)}
}
export function spaceRally(parent:HTMLElement,_sound:(ice:boolean)=>void){
 const canvas=document.createElement('canvas')
 canvas.id='rallyBall';canvas.width=1920;canvas.height=1080
 parent.append(canvas)
 const c=canvas.getContext('2d')!
 c.scale(1.5,1.5)
 let time=0,prior=0
 return (now:number,still:boolean,_audible:boolean,_width:number,_height:number)=>{
  if(still&&prior===-1)return
  if(!still&&prior>0&&now-prior<150)time+=(now-prior)/1000
  prior=still?-1:now
  const t=still?0:time
  c.clearRect(0,0,1280,720)
  for(let i=1;i<53;i++){
   const x=(i*357.7+t*(10+i%14))%1280,y=720-((i*97+t*(6+i%11))%720)
   c.fillStyle=i%3?'#fff9db':'#b9faff'
   c.globalAlpha=.42+.4*Math.sin(t*1.6+i)
   c.beginPath();c.arc(x,y,1+i%3*.55,0,7);c.fill()
  }
  c.globalAlpha=1
 }
}
