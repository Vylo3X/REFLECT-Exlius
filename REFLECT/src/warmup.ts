import {DT,clamp,distance,fresh,idle,step,type Frame,type Match,type Signal} from './match.ts'

export type Focus={close:number,gesture:number,still:boolean}
type Painter={beforeTick(m:Match):void,tick(m:Match,events:Signal[]):void}
const arc=(t:number)=>{const v=clamp(t,0,1);return v*v*(3-2*v)}
const pattern=[0,1,0,-1,1,0,1,-1,0,1,-1,0] as const

// This is an exhibition between two local players. Its inputs are never sent
// to the network, its results never enter the book and it has no audio bus.
export class Warmup{
  readonly state=fresh()
  private controls:[Frame,Frame]=[idle(),idle()]
  private left=0
  private lens=0
  private hold=0
  private jumped=-1
  readonly view:Focus={close:0,gesture:0,still:false}
  get tempo(){return Math.min(.91,730/Math.max(1,this.state.ball.speed))}
  get alpha(){return this.left/DT}
  constructor(){
    const m=this.state
    m.timer=1
    m.players[0].x=328;m.players[1].x=1272
    step(m,this.controls)
  }
  private direct(){
    const m=this.state,b=m.ball
    for(const p of m.players){
      const i=p.side,input=this.controls[i]
      const dst=328+57*Math.sin(m.tick*.014+i*2.9)+28*Math.sin(m.tick*.031+i*1.7)
      input.move=clamp(((i?1600-dst:dst)-p.x)*.035,-.53,.53)
      input.jump=false;input.reflect=false
      input.aim=pattern[m.rally%pattern.length]
      if(i!==b.to||m.freeze||m.phase!=='rally')continue
      const d=distance(p,b)
      const leap=m.rally%7===2||m.rally%11===6
      if(leap&&!p.h&&this.jumped!==m.rally&&d<135+b.speed*.32){
        input.jump=true;this.jumped=m.rally
      }
      input.reflect=d<(m.rally%5===3?135:173)
    }
  }
  advance(dt:number,inspect:boolean,still:boolean,arena:Painter,cut=false){
    dt=clamp(dt,0,.05)
    this.view.still=still
    this.lens=still||cut?Number(inspect):clamp(this.lens+(inspect?1:-1)*dt/.56,0,1)
    const u=this.view.close=arc(this.lens)
    this.hold=inspect?this.hold+dt:0
    const t=this.hold%6.8
    this.view.gesture=still?0:u*arc((t-.55)/.4)*(1-arc((t-1.2)/.38))
    if(still||inspect||this.lens>0)return
    const m=this.state
    // Keep the ball readable on the menu. The rules and trajectories still
    // advance one exact 120 Hz step at a time, even on high refresh displays.
    this.left+=dt*this.tempo
    while(this.left>=DT){
      this.left-=DT
      this.direct()
      arena.beforeTick(m)
      const events=step(m,this.controls)
      // The menu exhibition loops indefinitely at a readable pace.
      if(m.ball.power>1800)m.ball.power=1450
      arena.tick(m,events)
      if(m.phase==='point'){
        // A missed catch should always return to a neutral warm-up.
        m.score[0]=m.score[1]=0
        this.jumped=-1
      }
    }
  }
}
