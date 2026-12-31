import {clamp,MAX_SPEED,type Match,type Signal} from './match.ts'

// A return can carry more power than it travels at on a short crossing.
// Keep the feedback consistent between the two seats. A serve starts cold.
export function intensity(m:Match){
  if(m.phase!=='rally'||m.rally<1)return 0
  const build=clamp((m.rally-1)/9,0,1)
  const speed=clamp((Math.max(m.ball.speed,m.ball.power)-820)/(MAX_SPEED-820),0,1)
  return .4*build+.6*speed
}

// The simulator already stops for seven ticks on a clean deflection.
// Let the orb slow its rotation through the existing contact window.
export const perfectStop=(m:Match)=>m.phase==='rally'&&m.ball.perfect&&m.freeze>0

// One damped lateral kick in court units. Multiple cues never stack.
// No changes to aim, collision, the fixed-step clock or the touch layer.
export function recoil(e:Signal,age:number,heat:number){
  if(age<0||age>=.112)return 0
  const hit=e.kind==='hit',sign=e.side===0?1:-1
  if(!(hit&&e.perfect)&&e.kind!=='score')return 0
  const strength=hit?2.3+.7*heat:2
  const q=age/.112
  return sign*strength*(1-q)**2*Math.cos(q*5)
}
