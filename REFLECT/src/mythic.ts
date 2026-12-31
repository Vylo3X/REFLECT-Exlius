import {ONYX,MULK,OZEN,baseKit} from './kit.ts'
import {Athlete} from './athlete.ts'
declare const MYTHIC:string[]
export const kits=[ONYX,MULK,OZEN]
export const sheets=()=>MYTHIC
const cache=new Map<number,Athlete>()
export function registerMythics(art:(key:string)=>HTMLImageElement){
 for(const [i,kit] of kits.entries()){
  const img=art('mythic'+i)
  cache.set(kit,new Athlete(img,kit,false,false,false,kit===MULK?art('mulk'):img))
 }
}
export function mythic(kit:number){return cache.get(baseKit(kit))!}
