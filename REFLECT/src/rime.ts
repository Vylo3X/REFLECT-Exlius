import {kitTone,shades} from './kit.ts'

type Ctx=CanvasRenderingContext2D
// Bone masks in the approved 1774 × 887 sprite sheet. Slot 7 uses the open
// hand from the casting pose. Bake once per equipped color.
const pieces=[
  [245,2,169,155,245,1,411,1,412,157,351,154,308,124,294,145,245,132],
  [223,125,190,287,235,175,295,125,348,146,422,201,392,312,408,403,280,412,254,380,254,324,232,277],
  [391,194,58,167,395,194,447,221,449,353,409,361,391,317],
  [395,333,89,224,395,334,462,333,484,550,439,555,428,472],
  [313,400,138,228,318,408,404,400,422,453,440,562,441,600,426,619,384,626,345,615,330,591,313,532],
  [333,564,121,208,333,626,345,599,364,578,401,568,421,573,439,597,455,704,433,770,350,772],
  [350,757,150,125,357,757,428,757,501,848,501,883,350,883],
  [1413,209,139,145,1414,347,1434,294,1465,209,1553,207,1553,351],
  [174,162,104,185,175,198,231,162,278,213,231,347,175,323],
  [145,303,101,168,151,306,246,303,220,469,147,470],
  [145,453,82,116,146,462,207,453,227,487,220,545,206,564,146,569],
  [202,390,160,242,262,390,362,407,320,594,293,619,248,628,219,619,206,601,212,552,230,473],
  [159,560,156,211,205,604,228,573,247,565,282,566,307,581,314,602,279,746,250,771,170,769,159,641]
]
export function rimeSheet(ctx:Ctx,img:HTMLImageElement,kit:number){
  for(let i=0;i<pieces.length;i++){
    const [x,y,w,h,...poly]=pieces[i]
    ctx.save();ctx.translate(144*i,2);ctx.scale(140/w,246/h)
    ctx.beginPath()
    for(let n=0;n<poly.length;n+=2)ctx.lineTo(poly[n]-x,poly[n+1]-y)
    ctx.closePath();ctx.clip()
    ctx.drawImage(img,x,y,w,h,0,0,w,h)
    ctx.restore()
  }
  const tone=kitTone(kit)
  if(!tone)return
  const rgb=parseInt(shades[tone].slice(1),16)
  // Recolor only the warm white cloth, leaving skin, ice and trim alone.
  for(const i of [1,2,3]){
    const cut=ctx.getImageData(i*288,4,280,492),p=cut.data
    for(let j=0;j<p.length;j+=4){
      if(!p[j+3]||p[j]<86||p[j+2]>p[j]+2||p[j]-p[j+2]>30)continue
      if(i===3&&j>=280*266*4||i===1&&j<280*118*4)continue
      const l=p[j]/250
      p[j]=l*(rgb>>16);p[j+1]=l*((rgb>>8)&255);p[j+2]=l*(rgb&255)
    }
    ctx.putImageData(cut,i*288,4)
  }
}
