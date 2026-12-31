import {fresh,HZ,clamp,type Match,type Signal} from './match.ts'

// A network rewind may correct hundreds of court units at once. Advance
// the drawing on ordinary simulation ticks, keeping collision logic separate.
export class CourtView{
  current=fresh()
  private correction:Signal[]=[]
  private heldPoint=false
  private revealTimer=130
  reset(m:Match){
    this.current=JSON.parse(JSON.stringify(m))
    this.correction.length=0;this.heldPoint=false;this.revealTimer=130
  }
  receive(events:Signal[]){
    for(const e of events)if(e.kind!=='score')this.correction.push(e)
  }
  sample(m:Match,confirmedPoints:number,events:Signal[]){
    const v=this.current,b=v.ball
    const pending=m.phase==='point'&&m.ball.to===1&&m.score[0]+m.score[1]>confirmedPoints
    const reset=m.phase==='ready'&&v.phase!=='ready'
    const bx=b.x,by=b.h
    const prevPhase=v.phase
    Object.assign(v,m,{players:v.players,ball:v.ball,score:v.score,perfects:v.perfects})
    for(let i=0;i<2;i++){
      const f=v.players[i],p=m.players[i],x=f.x,h=f.h
      v.score[i]=m.score[i];v.perfects[i]=m.perfects[i]
      Object.assign(f,p)
      if(!reset){
        const dx=p.x-x,dy=p.h-h
        const horizontal=Math.min(1800,Math.max(650,Math.abs(p.vx))+Math.abs(dx)*7)/HZ
        const vertical=Math.min(1350,Math.max(550,Math.abs(p.vy))+Math.abs(dy)*7)/HZ
        f.x=x+clamp(dx,-horizontal,horizontal)
        f.h=h+clamp(dy,-vertical,vertical)
        if(Math.abs(f.x-p.x)>.01)f.vx=(f.x-x)*HZ
        if(Math.abs(f.h-p.h)>.01)f.vy=(f.h-h)*HZ
      }
    }
    Object.assign(b,m.ball)
    if(pending){
      // A predicted miss is reversible. Withhold the burst, recoil and reset.
      v.phase='rally'
      v.score[0]--
      b.speed=b.vx=b.vy=0
    }
    if(v.phase==='rally'&&prevPhase==='rally'){
      const dx=b.x-bx,dy=b.h-by,d=Math.hypot(dx,dy)
      const normal=Math.max(b.speed,620)/HZ
      const limit=normal+Math.min(Math.max(3120/HZ-normal,normal*.25),Math.max(0,d-normal)*.26)
      if(d>limit){b.x=bx+dx*limit/d;b.h=by+dy*limit/d}
    }
    const out=this.correction
    if(v.phase==='point'){
      // A late confirmation still starts the recoil at the contact pose.
      if(this.heldPoint){
        this.revealTimer=Math.max(1,m.timer)
        out.push({kind:'score',side:0,x:bx,h:by})
      }
      v.timer=130*m.timer/this.revealTimer
    }else this.revealTimer=130
    this.heldPoint=pending
    for(const e of events)if(!pending||e.kind!=='score')out.push(e)
    if(!out.length)return events.length?[]:events
    this.correction=[]
    for(let i=0;i<out.length;i++){
      if(out[i].kind==='hit')out[i]={...out[i],x:b.x,h:b.h}
    }
    return out
  }
}
