export const fighters=['ONYX','RIME','MULK','OZEN'] as const
export const colors=['Ivory','Mint','Flame','Volt','Iris'] as const
export const shades=['#f4e5d1','#43dbd1','#ff6650','#d5ec31','#ae90ff'] as const
// 0..7 are saved outfits from the retired roster. Map them to the original
// ivory jacket, keeping existing player records and match history intact.
export const ONYX=8,RIME=ONYX+colors.length,MULK=RIME+colors.length,OZEN=MULK+1,KIT_COUNT=OZEN+1
export const isRime=(kit:number)=>kit>=RIME&&kit<MULK
export const isMulk=(kit:number)=>kit===MULK
export const isOzen=(kit:number)=>kit===OZEN
export const baseKit=(kit:number)=>isOzen(kit)?OZEN:isMulk(kit)?MULK:isRime(kit)?RIME:ONYX
export const fighterName=(kit:number)=>fighters[isOzen(kit)?3:isMulk(kit)?2:isRime(kit)?1:0]
export const normalizeKit=(kit:number)=>Number.isInteger(kit)&&kit>=ONYX&&kit<KIT_COUNT?kit:ONYX
export const kitTone=(kit:number)=>(normalizeKit(kit)-ONYX)%colors.length
export const withJersey=(tone:number,kit=ONYX)=>isOzen(kit)?OZEN:isMulk(kit)?MULK:baseKit(kit)+tone
export const rivalKit=(own:number,other=ONYX)=>normalizeKit(own)===normalizeKit(other)
  ?withJersey(kitTone(own)===0?1:0,own):normalizeKit(other)

// Dye only the three jacket pieces. Preserve mask reflections, socks and soles.
export function printDye(c:CanvasRenderingContext2D,kit:number){
  const tone=kitTone(kit)
  if(!tone)return
  const color=parseInt(shades[tone].slice(1),16)
  const frame=c.getImageData(288,0,864,512),p=frame.data
  for(let i=0;i<p.length;i+=4){
    if(!p[i+3]||p[i]<56)continue
    const value=p[i]/246
    p[i]=value*(color>>16)
    p[i+1]=value*((color>>8)&255)
    p[i+2]=value*(color&255)
  }
  c.putImageData(frame,288,0)
}
