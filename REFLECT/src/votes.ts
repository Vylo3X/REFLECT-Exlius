import type {Room} from './timeline.ts'
import {fighterName} from './kit.ts'
import {readArena} from './worlds.ts'
export function voteMarks(r:Room,place:string,pending?:string){
 const list=[]
 for(const side of [r.side,1-r.side]){
  const local=side===r.side
  const picked=r.votes?.[side]||(local?pending:null)
  if(!picked||readArena(picked)!==place)continue
  const card=r.cards?.[side]
  list.push({local,name:card?.name||(local?'You':'Rival'),face:fighterName(card?.kit??8).toLowerCase()})
 }
 return list
}
export function showVotes(cards:HTMLButtonElement[],r:Room,pending?:string){
 for(const card of cards){
  const marks=voteMarks(r,card.dataset.place!,pending)
  const signature=JSON.stringify(marks)
  if(card.dataset.picks===signature)continue
  card.dataset.picks=signature
  card.classList.toggle('mine',marks.some(m=>m.local))
  card.classList.toggle('theirs',marks.some(m=>!m.local))
  const tags=card.querySelector('b')!
  tags.replaceChildren()
  for(const mark of marks){
   const chip=document.createElement('i'),face=document.createElement('em'),name=document.createElement('strong')
   chip.className=mark.local?'self':'rival'
   face.className=mark.face+'Face'
   face.setAttribute('role','img');face.setAttribute('aria-label',mark.face)
   name.dir='auto';name.textContent=mark.name
   chip.append(face,name);tags.append(chip)
  }
 }
}
