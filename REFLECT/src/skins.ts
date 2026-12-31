import {isOzen,isMulk,isRime} from './kit.ts'
import {perks} from './developer.ts'
export const target=3
export const ids=(kit:number)=>isOzen(kit)?[0,3]:isRime(kit)?[0,1,2]:[0,1,2,3]
export const label=(kit:number,id:number)=>['Original',isMulk(kit)?'Titan':isRime(kit)?'Glacier':'Circuit','Eclipse',isOzen(kit)?'Parallax':isMulk(kit)?'Deep Six':'Black Tie'][id]
export const names=(kit:number)=>ids(kit).map(id=>label(kit,id))
export const owned=(skin:number,rated:number)=>skin===0||perks.allSkins||skin===1&&rated>=target
export const hint=(id:number,rated:number)=>id===1?'Complete '+target+' ranked matches · '+rated+' / '+target:'Developer exclusive'
const cache=new Map<string,string|null>()
const storage=(kit:number)=>'reflect.skin.'+(isOzen(kit)?'ozen':isMulk(kit)?'mulk':isRime(kit)?'rime':'onyx')
export function equipped(kit:number,rated:number){
 let id=0
 try{const key=storage(kit);if(!cache.has(key))cache.set(key,localStorage.getItem(key));const value=cache.get(key);id=value===null?(perks.chrome?2:0):Number(value)}catch{}
 return ids(kit).includes(id)&&owned(id,rated)?id:0
}
export function equip(kit:number,id:number,rated:number){
 if(!ids(kit).includes(id)||!owned(id,rated))return false
 try{localStorage.setItem(storage(kit),String(id));cache.set(storage(kit),String(id));return true}catch{return false}
}
