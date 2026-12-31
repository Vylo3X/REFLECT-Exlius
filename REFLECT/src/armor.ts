import {isMulk,isOzen,isRime,RIME} from './kit.ts'
import {rimeSheet} from './rime.ts'
type C=CanvasRenderingContext2D
const parts=[
 [[8,35,389,419],[426,9,305,462],[857,37,218,421],[1258,1,190,470],[61,527,272,479],[453,529,231,468],[778,658,368,244],[1186,546,325,433]],
 [[1,7,380,451],[410,1,338,490],[827,41,276,430],[],[33,520,300,487],[418,519,283,502],[773,635,355,278],[1179,566,349,435]],
 [[8,55,367,347],[387,55,372,394],[831,54,236,407],[1244,27,199,446],[39,527,292,466],[459,530,227,465],[773,661,333,256],[1143,515,391,481]],
 [[24,34,394,375],[439,13,325,485],[862,32,242,426],[1238,13,195,471],[80,525,248,481],[478,525,180,477],[780,708,332,212],[1231,563,219,412]]
]
export function armor(c:C,img:HTMLImageElement,kit:number,base:HTMLImageElement){
 const index=isMulk(kit)?2:isRime(kit)?1:isOzen(kit)?3:0
 if(index===1)rimeSheet(c,base,RIME)
 parts[index].forEach(([x,y,w,h],n)=>{
  if(!w)return
  c.clearRect(n*144,0,144,256)
  c.drawImage(img,x,y,w,h,n*144,2,140,246)
 })
 if(index===1){
  // Original ice arm, open palm and fingers, with the new trousers on both legs.
  for(const n of [4,5])c.drawImage(c.canvas,n*288,4,280,492,(n+7)*144,2,140,246)
 }
 if(index===2){
  // Sample the original visor, mouth and beard inside the new brass rim.
  c.save();c.translate(-8*140/367,2-55*246/347);c.scale(140/367,246/347)
  c.beginPath();c.moveTo(217,248);c.bezierCurveTo(220,174,322,140,347,218)
  c.lineTo(355,329);c.bezierCurveTo(341,373,207,330,217,248);c.clip()
  c.fillStyle='#211919';c.fillRect(190,150,180,215)
  c.drawImage(base,183,174,166,230,202,168,155,184);c.restore()
 }
 // Discard faint matte noise outside the ink outlines once at load time.
 const a=c.getImageData(0,0,c.canvas.width,c.canvas.height)
 for(let j=3;j<a.data.length;j+=4)if(a.data[j]<38)a.data[j]=0
 c.putImageData(a,0,0)
}
export function porthole(c:C,sheet:HTMLCanvasElement,open:number,t:number){
 const w=97+open*66
 c.save();c.scale(w/155,w/155)
 c.drawImage(sheet,2016,4,280,492,-75,-92,150,184)
 c.translate(9,1);c.beginPath();c.ellipse(0,0,47,51,0,0,7);c.clip()
 c.fillStyle='rgba(79,237,255,.19)'
 for(let j=0;j<3;j++){
  c.beginPath()
  for(let x=-50;x<=50;x+=4)c.lineTo(x,Math.sin(x*.076+t*2.8+j)*4-40+j*32)
  c.lineTo(51,60);c.lineTo(-51,60);c.fill()
 }
 c.fillStyle='#baffff'
 for(let j=0;j<10;j++){
  c.beginPath();c.arc((j%2?1:-1)*(26+j*2+4*Math.sin(t*3+j)),54-(t*27+19*j)%108,1+j%3*.55,0,7);c.fill()
 }
 const blink=Math.min(1,Math.abs((t%3.9)-1.7)*7)
 c.translate(7,0)
 c.fillStyle='#37234b';c.beginPath();c.ellipse(0,0,17,19,-.1,0,7);c.fill()
 c.scale(1,.045+.955*blink)
 const g=c.createRadialGradient(0,0,1,0,0,19)
 g.addColorStop(0,'#fffee0');g.addColorStop(.55,'#ffcd33');g.addColorStop(1,'#be442e')
 c.fillStyle=g;c.beginPath();c.ellipse(0,0,16,18,0,0,7);c.fill()
 c.translate(Math.sin(t*1.9)*6,Math.cos(t*1.55)*3)
 c.fillStyle='#0c102a';c.beginPath();c.ellipse(0,0,4,13,0,0,7);c.fill()
 c.fillStyle='white';c.beginPath();c.arc(-4,-6,2.3,0,7);c.fill();c.restore()
}
