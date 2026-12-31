import {fresh, idle, step, WIDTH, type Match, type Frame, type Side, type Signal} from './match.ts'

// The only information a phone can submit is a sequence of control changes.
// seq, simulation tick, signed stick, aim, buttons (reflect/jump/dash/overdrive)
export type Command=[number,number,number,number,number]
export type Tape=[Command[],Command[]]
export type Snapshot={m:Match,held:[Frame,Frame]}
import {arenas} from './worlds.ts'
export const places=arenas
export type Place=typeof places[number]
export type Room={
  pool?:import('./ladder.ts').Pool,ratings?:number[],delta?:number[],forfeit?:boolean,deadline?:number,expired?:boolean,
  sharedProfile?:boolean,matchId?:string,cards?:[import('./career.ts').Card,import('./career.ts').Card],
  votes?:[Place|null,Place|null],place?:Place,
  signal?:string,fast?:boolean,code:string,side:Side,stage:'lobby'|'vote'|'live'|'over'|'left',paired:boolean,epoch:number,
  ready:boolean[],again:boolean[],now:number,start:number,resumeAt:number,paused:number,away:number,
  base:Snapshot,commands:Tape,ack:[number,number],left?:number
}
export const snapshot=():Snapshot=>({m:fresh(),held:[idle(),idle()]})
export function control(f:Frame,c:Command){
  f.move=c[2]/20;f.aim=c[3] as -1|0|1
  f.reflect ||= !!(c[4]&1);f.jump ||= !!(c[4]&2);f.dash ||= !!(c[4]&4);f.drive ||= !!(c[4]&8)
}
export function runFrame(s:Snapshot){
  const frozen=s.m.freeze>0
  const events=step(s.m,s.held)
  if(!frozen)for(const f of s.held)f.reflect=f.jump=f.dash=f.drive=false
  return events
}
// Used identically by the Worker for committed ticks and by each client for
// prediction. Older snapshots are never modified by a client's tap.
export function replay(s:Snapshot,tape:Tape,until:number,signal?:(e:Signal,t:number)=>void){
  const cursors=[0,0]
  while(s.m.tick<until&&s.m.phase!=='over'){
    for(let i=0;i<2;i++){
      const a=tape[i]
      while(cursors[i]<a.length&&a[cursors[i]][1]<=s.m.tick+1){
        control(s.held[i],a[cursors[i]++])
      }
    }
    const events=runFrame(s)
    if(signal)for(const e of events)signal(e,s.m.tick)
  }
}
export const switchSide=(n:Side):Side=>n===0?1:0
export function mirrorEvent(e:Signal):Signal{
  return {...e,side:switchSide(e.side),x:WIDTH-e.x}
}
// Both phones present the local fighter on the left. The simulation is
// canonical. Only the displayed positions and the horizontal stick are flipped.
export function mirror(m:Match,view:Match=fresh()){
  Object.assign(view,m,{players:view.players,perfects:view.perfects,score:view.score,ball:view.ball})
  for(const i of [0,1] as const){
    const j=switchSide(i),p=m.players[j]
    Object.assign(view.players[i],p,{side:i,x:WIDTH-p.x,vx:-p.vx,dashDir:-p.dashDir})
    view.perfects[i]=m.perfects[j];view.score[i]=m.score[j]
  }
  Object.assign(view.ball,m.ball,{x:WIDTH-m.ball.x,vx:-m.ball.vx,to:switchSide(m.ball.to)})
  view.serve=switchSide(m.serve)
  view.winner=m.winner===null?null:switchSide(m.winner)
  return view
}
