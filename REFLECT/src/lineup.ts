import {clamp} from './match.ts'

// The HTML platforms and canvas sprites share these anchors. Y is the center
// of each landing surface, measured against the whole stage (including HUD).
export const pads=[{x:.536,y:.655,zoom:1.75},{x:.83,y:.609,zoom:1.36}] as const
export const selectPads=[{x:.29,y:.65,zoom:1.30},{x:.71,y:.65,zoom:1.30}] as const
export const spotlight={x:378,y:587,zoom:1.85}
export function anchors(){
  return pads.map(({x,y},i)=>'--x'+i+':'+x*100+'%;--y'+i+':'+y*100+'%').join(';')
    +';--focusX:'+spotlight.x/16+'%;--focusY:'+spotlight.y/9+'%'
}
export function stance(t:number,side:number,still:boolean){
  if(still)return 0
  const phase=(t+side*3.1)%7.7
  return phase>1.4&&phase<2.6?Math.sin((phase-1.4)*Math.PI/1.2)**2:0
}
export function orbit(t:number,since:number,still:boolean){
  const phase=clamp((since-.075)/.86,0,1)
  const arc=still?0:4*phase*(1-phase)
  return {
    x:105+(still?0:5*Math.sin(2*t))+66*arc,
    y:-155+(still?0:12*Math.sin(2.8*t))-93*arc,
    spin:still?0:t*.44+phase*Math.PI*2
  }
}
