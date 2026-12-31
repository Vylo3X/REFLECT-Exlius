export type Pool='casual'|'ranked'
export type Rating={elo:number,rated:number,victories:number,peak?:number}
export type Standing=Rating & {name:string,position:number,mine:boolean}
export type Board={leaders:Standing[],me:(Rating & {position:number,name:string})|null}
export const divisions=[
  {name:'Bronze',floor:0,color:'#ffa474'},
  {name:'Silver',floor:1000,color:'#d5e3ed'},
  {name:'Gold',floor:1300,color:'#ffdc50'},
  {name:'Platinum',floor:1600,color:'#61ece4'},
  {name:'Diamond',floor:1900,color:'#7dbcff'},
  {name:'Prism',floor:2200,color:'#cb94ff'},
  {name:'Eclipse',floor:2500,color:'#ff6777'},
  {name:'Exelion',floor:2800,color:'#b4baff'}
]
export function tier(elo:number){
  let i=0
  while(i+1<divisions.length&&elo>=divisions[i+1].floor)i++
  return divisions[i]
}
const steps=divisions.flatMap((rank,i)=>{
  const starts=i===0?[0,800,900]:i<5?[rank.floor,rank.floor+100,rank.floor+200]:[rank.floor]
  return starts.map((floor,j)=>({rank,floor,title:rank.name+(i<5?' '+['III','II','I'][j]:'')}))
})
export function standing(elo:number){
  const index=steps.filter(d=>elo>=d.floor).length-1
  const step=steps[Math.max(0,index)],next=steps[index+1]
  const percent=next?Math.floor((elo-step.floor)*100/(next.floor-step.floor)):100
  return {...step,index,next,percent,progress:next?percent+'%':'+'+(elo-step.floor)}
}
export function mirror(a:number,b:number){
  const s=standing(a)
  return a===b&&!!s.next&&s.next.floor-a<=16
}
export function changes(ratings:number[],winner:number){
  const defeated=1-winner
  const amount=Math.min(ratings[defeated],Math.max(1,Math.round(32/(1+10**((ratings[winner]-ratings[defeated])/400)))))
  return winner===0?[amount,-amount]:[-amount,amount]
}
export function range(wait:number){
  return wait>=45000?Infinity:100+100*Math.floor(Math.max(wait,0)/10000)
}
