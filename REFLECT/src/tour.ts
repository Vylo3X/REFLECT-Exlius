import type {Book,Result} from './career.ts'

// Isolated display data for the optional ?tour=1 link. No profile or match
// writes. Any history opened from the normal menu reads the actual book.
export function sampleBook(now:number):Book{
  const recent:Result[]=[]
  for(let i=0;i<5;i++){
    const won=i===0||i===1||i===4
    recent.push({
      id:'example-'+i,mode:'online',played:now-(i+1)*2400000,
      place:(['volt','ridge','moon','volt','ridge'] as const)[i],
      rival:['Orbit','Echo','Pixel','Luma','Ash'][i],pool:'ranked',
      scored:won?5:3,conceded:won?i%3+2:5,
      best:19-i*2,perfects:5-i,delta:won?14:-13
    })
  }
  return {name:'Onyx',kit:0,elo:1254,rated:32,victories:23,
    online:{games:40,wins:26,best:19,perfects:133},
    practice:{games:12,wins:8,best:11,perfects:44},recent}
}
const moments=[
  [0,'rally'],[3.7,'profile'],[5.85,'kick'],[7.6,'locker'],
  [9.1,'iris'],[10.6,'volt'],[11.8,'history'],[13.6,'victory'],[16.7,'finish']
] as const
export type Moment=(typeof moments)[number][1]
export class Tour{
  private clock=0
  private scene=-1
  get done(){return this.scene===moments.length-1}
  advance(dt:number,skip=false):Moment|undefined{
    if(this.done)return
    const next=this.scene+1
    this.clock=skip?moments[next][0]:this.clock+Math.max(0,dt)
    if(this.clock<moments[next][0])return
    this.scene=next
    return moments[next][1]
  }
}
