// Local sparring partner: outputs the same per-tick control frame a remote player would send.
// Cannot alter the ball, rules or result. Seed controls its reaction variations for repeatable tests.
import {idle,distance, type Match,type Aim} from './match.ts'
export const difficulties=['easy','normal','hard'] as const
export type Difficulty=typeof difficulties[number]
// All levels submit ordinary inputs. Easy retains the original sparring partner.
const profiles={
  easy:  {wait:11,jitter:11,miss:1,   jump:.38,move:.60,charge:.25,lock:.55},
  normal:{wait:8, jitter:8, miss:.32, jump:.49,move:.77,charge:.52,lock:.73},
  hard:  {wait:5, jitter:5, miss:.055,jump:.62,move:.94,charge:.84,lock:.90}
}
export class Bot {
  readonly difficulty:Difficulty
  delay=0; target=1305; contact=161; aim:Aim=0; evade=false; jumping=false; skip=false
  private freezeAt=0;private releaseAt=0
  seed:number
  constructor(seed=819,difficulty:Difficulty='easy'){this.seed=seed;this.difficulty=difficulty}
  random(){this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;return this.seed/4294967296}
  input(m:Match){
    const skill=profiles[this.difficulty],hard=this.difficulty==='hard'
    const cmd=idle(), p=m.players[1], b=m.ball
    if(m.phase!=='rally'||m.freeze)return cmd
    if(b.turnIn)return cmd
    if(b.to===0){
      if(p.rime&&m.rally&&!p.driveCd){
        if(!b.ice&&b.flight===0){
          this.freezeAt=this.random()<skill.lock?
            (hard?220+this.random()*40:230+this.random()*135):0
          this.releaseAt=hard?40+Math.floor(this.random()*21):28+Math.floor(this.random()*32)
        }
        cmd.drive=b.ice?b.ice<=this.releaseAt:this.freezeAt>0&&distance(m.players[0],b)<this.freezeAt
      }
      this.target=1330;cmd.move=Math.abs(p.x-this.target)>20?Math.sign(this.target-p.x)*.5:0
      return cmd
    }
    if(!b.ice&&b.flight===0){
      const risk=Math.min(.60, .08+m.rally*.040+(b.perfect ? .135 : 0)+(b.aim!==0 ? .09 : 0))
      this.skip=this.random()<risk*skill.miss
      this.target=hard?(b.boosted?1420:1120+this.random()*180):1140+this.random()*310
      this.evade=this.random()<skill.jump || b.aim===1
      this.contact=hard?114+this.random()*32:this.difficulty==='normal'?120+this.random()*52:126+this.random()*68
      this.delay=skill.wait+Math.round(this.random()*skill.jitter)
      const r=this.random()
      this.aim=hard?(m.players[0].h>80?-1:r<.46?1:r<.84?-1:0):
        m.rally<(this.difficulty==='normal'?1:3)?0:r<.24?1:r<.52?-1:0
      // Telegraph the charge before the return. The bot presses the
      // same button and can still miss, so practice can teach the tell.
      if(!p.rime&&m.rally>=(hard?1:3)&&!this.skip&&!p.armed&&!p.driveCd&&this.random()<skill.charge)cmd.drive=true
      this.jumping=false
    }
    if(b.ice||--this.delay>0)return cmd
    if(Math.abs(this.target-p.x)>22)cmd.move=Math.sign(this.target-p.x)*skill.move
    const d=distance(p,b)
    // Move after the launch so the player can see the ball bend in pursuit.
    const eta=(d-135)/b.speed
    if(this.evade && !this.jumping && eta<.42 && eta>.12 && p.h===0){
      cmd.jump=true;this.jumping=true
      if(p.x<1380 && this.target>p.x){cmd.move=1;cmd.dash=true}
    }
    if(this.skip){
      if(d<=360&&d>255)cmd.move=.7
      return cmd
    }
    // React to a fast crossing without reading the player's next input.
    const threshold=hard?Math.max(this.contact,92+(b.speed+Math.abs(p.vx))/120):this.contact
    if(d<=threshold||(m.players[0].rime&&m.rally>0&&eta<(hard?.025:.09))){cmd.reflect=true;cmd.aim=this.aim}
    return cmd
  }
}
