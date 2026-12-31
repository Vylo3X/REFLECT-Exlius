import type {Place} from './timeline.ts'

export type Mode='online'|'practice'
export type Card={name:string,kit:number,skin?:number,sport?:number,chrome?:number,orbit?:number,badge?:number,lab?:number,appearance?:number[]}
export type Result={
  id:string,mode:Mode,played:number,place:Place,rival:string,
  pool?:import('./ladder.ts').Pool,delta?:number,walkover?:number,
  scored:number,conceded:number,best:number,perfects:number
}
export type Stats={games:number,wins:number,best:number,perfects:number}
export type Book=Card & Partial<import('./ladder.ts').Rating> & {recent:Result[],online:Stats,practice:Stats}
export const limit=20
import {KIT_COUNT} from './kit.ts'
export const kits=KIT_COUNT
export function validName(name:unknown):name is string{
  return typeof name==='string'&&/^[\p{L}\p{N}][\p{L}\p{N}_-]{1,13}$/u.test(name)
}
export function validKit(kit:unknown):kit is number{
  return typeof kit==='number'&&Number.isInteger(kit)&&kit>=0&&kit<kits
}
export function playerCard(value:Partial<Card>|null|undefined):Card{
  return {name:validName(value?.name)?value.name:'Guest',kit:validKit(value?.kit)?value.kit:0}
}
const blank=():Stats=>({games:0,wins:0,best:0,perfects:0})
export const guest=():Book=>({name:'Guest',kit:0,online:blank(),practice:blank(),recent:[]})
export function addResult(book:Book,row:Result){
  if(book.recent.some(r=>r.id===row.id&&r.mode===row.mode))return false
  const s=book[row.mode]
  s.games++;s.wins+=Number(row.scored>row.conceded)
  s.best=Math.max(s.best,row.best);s.perfects+=row.perfects
  let count=0
  book.recent=[row,...book.recent].filter(r=>r.mode!==row.mode||++count<=limit)
  return true
}
export const reward=(mode:Mode,win:boolean)=>(mode==='online'?50:25)*(win?2:1)
export function progress(book:Book){
  const {practice:a,online:b}=book
  const xp=reward('practice',false)*(a.games+a.wins)+reward('online',false)*(b.games+b.wins)
  return {xp,level:1+Math.floor(xp/500),within:xp%500}
}
