import {ownerHeaders} from './device.ts'
import {apiHeaders,matchHeaders} from './device.ts'
import {Direct,validControls} from './direct.ts'
import {OVERDRIVE,HZ,clamp,distance,REACH,fresh, type Signal,type Frame,type Match} from './match.ts'
import {type Place,type Command,type Room,type Snapshot,type Tape,snapshot,control,runFrame,replay,mirror,mirrorEvent} from './timeline.ts'

type Seat={code:string,key:string}
const cache='reflect.room.v2'
export function saved():Seat|null{
  try{return JSON.parse(sessionStorage.getItem(cache)||'null')}catch{return null}
}
function remember(seat:Seat|null){
  try{if(seat)sessionStorage.setItem(cache,JSON.stringify(seat));else sessionStorage.removeItem(cache)}catch{}
}
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
class Rejected extends Error{}
export async function post(body:object){
  const timeout=new AbortController()
  const job=setTimeout(()=>timeout.abort(),4500)
  try{
    const response=await fetch('/api/room',{method:'POST',body:JSON.stringify(body),
      headers:{...matchHeaders((body as {code?:string}).code),...(['create','join'].includes((body as any).op)?{...ownerHeaders(),...apiHeaders((body as any).card?.skin===1)}:{})},cache:'no-store',signal:timeout.signal})
    const packet=await response.json()
    if(!response.ok){
      if(response.status>=500)throw Error('Retry')
      throw new Rejected(packet.error||'Room unavailable.')
    }
    if(!packet.base||!packet.code)throw Error('Invalid reply')
    return packet as Room & {key?:string}
  }finally{clearTimeout(job)}
}

// Predict local inputs immediately. Every reply rebuilds the small uncommitted
// portion of the timeline, including any local packets still in transit.
export class Prediction{
  sim:Snapshot=snapshot()
  side:0|1=0
  epoch=0
  pending:Command[]=[]
  private seq=0
  private future:Tape=[[],[]]
  private peer=new Map<number,Command>()
  remote(r:Room,epoch:number,commands:unknown){
    if(epoch!==this.epoch||r.epoch!==epoch||r.paused||r.stage!=='live'||
      !validControls(commands,this.sim.m.tick))return
    const side=1-this.side
    let changed=false
    for(const c of commands){
      if(c[0]<=r.ack[side]||c[0]>r.ack[side]+128||this.peer.has(c[0])||c[1]<=r.base.m.tick)continue
      this.peer.set(c[0],c)
      changed=true
    }
    if(changed)return this.sync(r,this.sim.m.tick)
  }
  private view=fresh()
  private sentAt=-10
  private move=0;private aim=0
  private seen=new Set<string>()
  private convert(events:Signal[],e:Signal,t:number){
    const id=t+'-'+e.kind+'-'+e.side
    if(this.seen.has(id))return
    if(this.seen.size>200)this.seen.delete(this.seen.values().next().value!)
    this.seen.add(id)
    events.push(this.side?mirrorEvent(e):e)
  }
  get match(){return this.side?mirror(this.sim.m,this.view):this.sim.m}
  sync(r:Room,wall:number){
    const reset=r.epoch!==this.epoch
    this.side=r.side
    const ack=r.ack[this.side]
    if(reset){
      this.epoch=r.epoch;this.pending=[];this.seq=ack;this.seen.clear();this.peer.clear()
      this.sentAt=-10;this.move=this.aim=0
    }
    this.seq=Math.max(this.seq,ack)
    this.pending=this.pending.filter(c=>c[0]>ack)
    // A refresh or an expired release may restore an old held stick.
    // Compare future touches with the last input the server actually kept.
    if(!this.pending.length){
      const last=r.commands[r.side].at(-1)
      this.move=last?last[2]:Math.round(r.base.held[this.side].move*20)
      this.aim=last?last[3]:r.base.held[this.side].aim
    }
    const old=this.sim.m.tick
    const target=reset||wall-old>45||r.paused||r.resumeAt>r.now?wall:old
    this.sim=JSON.parse(JSON.stringify(r.base))
    this.future=[r.commands[0].slice(),r.commands[1].slice()]
    this.future[r.side].push(...this.pending.filter(c=>c[1]>this.sim.m.tick))
    const rival=1-this.side
    for(const [seq,c] of this.peer){
      if(seq<=r.ack[rival]||c[1]<=this.sim.m.tick||r.paused||r.resumeAt>r.now)this.peer.delete(seq)
      else this.future[rival].push(c)
    }
    if(this.peer.size)this.future[rival].sort((a,b)=>a[1]-b[1]||a[0]-b[0])
    const events:Signal[]=[]
    replay(this.sim,this.future,target,(e,t)=>{
      if(t>=target-60)this.convert(events,e,t)
    })
    this.future=this.future.map(list=>list.filter(c=>c[1]>this.sim.m.tick)) as Tape
    return events
  }
  // Touch events can arrive between frames, especially on a busy phone.
  // Stamp and send them immediately but apply only on the next physics tick.
  capture(f:Frame){
    const tick=this.sim.m.tick+1
    const move=Math.round(f.move*20)*(this.side?-1:1),aim=f.aim
    const mask=Number(f.reflect)+2*Number(f.jump)+4*Number(f.dash)+(f.drive?8:0)
    if(this.pending.length<48&&(mask||aim!==this.aim||move!==this.move&&(!move||!this.move||tick-this.sentAt>=5))){
      const c:Command=[++this.seq,tick,move,aim,mask]
      this.pending.push(c)
      this.future[this.side].push(c)
      this.sentAt=tick;this.move=move;this.aim=aim
      f.reflect=f.jump=f.dash=f.drive=false
      return true
    }
    return false
  }
  frame(f:Frame){
    const tick=this.sim.m.tick+1
    this.capture(f)
    f.reflect=f.jump=f.dash=f.drive=false
    for(let i=0;i<2;i++){
      const q=this.future[i]
      while(q.length&&q[0][1]<=tick)control(this.sim.held[i],q.shift()!)
    }
    const events:Signal[]=[]
    for(const e of runFrame(this.sim))this.convert(events,e,tick)
    return events
  }
}
type Hooks={
  update:(room:Room,events:Signal[],reset:boolean)=>void,
  failed:(message:string)=>void
}
export class Connection {
  room?:Room
  game=new Prediction()
  private key=''
  private timer=0
  private last=0;private began=0;private busy=false;private closed=false
  private lastBatch=-Infinity
  private sentSignal=''
  private sentConnected=false
  private priority=false
  private lookAhead=false
  private pollTimer=0
  private sentSeq=0
  private opted=false
  private link?:Direct
  private attempted=false
  get directPing(){return this.link?.live?this.link.ping:0}
  get label(){return this.directPing?'DIRECT  /  '+this.directPing+' MS':'SERVER  /  '+this.ping+' MS'}
  private connect(r:Room){
    if(!this.opted||!r.fast||r.pool||(r.stage!=='live'&&r.stage!=='vote'))return
    if(!this.attempted){
      this.attempted=true
      try{
        this.link=new Direct(r.side,()=>this.wake(),(epoch,commands)=>{
          const packet=this.room
          if(!packet||this.closed)return
          const events=this.game.remote(packet,epoch,commands)
          if(events)this.hooks.update(packet,events,false)
        })
      }catch{return}
    }
    if(r.stage==='live')this.link?.beginMatch()
    if(r.signal)this.link?.accept(r.signal)
  }
  private request:'ready'|'again'|'vote'|'leave'|null=null
  private choice?:Place
  private offset=0
  private minPing=Infinity
  private times:number[]=[]
  private get pace(){
    // Use a rolling median so a single long request cannot slow the next point.
    const a=this.times.slice().sort((a,b)=>a-b)
    return this.directPing||a[Math.floor((a.length-1)/2)]||this.ping
  }
  ping=0
  private hooks:Hooks
  constructor(hooks:Hooks){this.hooks=hooks}
  get now(){return performance.now()+this.offset}
  get stalled(){return performance.now()-this.last>1800}
  get countdown(){
    const r=this.room
    return r?Math.max(0,Math.ceil((Math.max(r.start,r.resumeAt)-this.now)/1000)):0
  }
  get clock(){
    const r=this.room
    if(!r||r.stage!=='live')return this.game.sim.m.tick
    const ms=r.paused||Math.max(this.now,r.resumeAt)
    return Math.max(0,(ms-r.start)*HZ/1000)
  }
  private receive(r:Room,start:number){
    const end=performance.now(),rtt=Math.max(0,end-start)
    // Priority packets and normal polls may return in either order.
    const prev=this.room
    if(r.stage!=='left'&&prev&&(r.epoch<prev.epoch||r.epoch===prev.epoch&&(
      r.now<prev.now||r.ack[0]<prev.ack[0]||r.ack[1]<prev.ack[1]||
      r.base.m.tick<prev.base.m.tick&&!r.paused&&!r.resumeAt||
      prev.stage==='over'&&r.stage==='live'||
      prev.stage==='vote'&&r.stage!=='vote')))return
    const reset=!prev||prev.epoch!==r.epoch
    if(reset)this.sentSeq=0
    this.last=end
    this.ping=Math.round(rtt)
    if(r.stage==='live'&&prev?.stage==='live'||r.stage==='lobby'){
      this.times.push(this.ping)
      if(this.times.length>9)this.times.shift()
    }
    const offset=r.now-(start+end)/2
    this.minPing=Math.min(rtt,this.minPing+1)
    if(!prev||Math.abs(this.offset-offset)>1000&&rtt<500||
      (prev.stage==='lobby'||this.now<r.start)&&rtt<=this.minPing+10)this.offset=offset
    else if(rtt<this.minPing+55)this.offset+=clamp((offset-this.offset)*.12,-1.2,1.2)
    if(r.stage==='left'){
      this.close(false)
      this.hooks.failed(r.expired?'Map vote timed out. No rating change.':r.left===r.side?'You disconnected.':'Your rival left the room.')
      return
    }
    this.room=r
    if(r.pool&&r.stage==='over')remember(null)
    let events:Signal[]=[]
    if(r.stage==='live'||r.stage==='over'){
      events=this.game.sync(r,r.stage==='over'?r.base.m.tick:Math.floor(this.clock))
    }
    this.connect(r)
    this.hooks.update(r,events,reset)
  }
  async open(mode:'create'|'join'|'sync',code='',key=nonce(),card?:import('./career.ts').Card){
    this.key=key
    const start=performance.now()
    try{
      // Two tabs can share one guest record. Keep the room marker local
      // and short-lived. Only a boolean travels on the join request.
      let sameDevice=false
      if(mode==='join')try{
        const marker=JSON.parse(localStorage.getItem('reflect.host')||'null')
        sameDevice=marker?.code===code&&marker.until>Date.now()
      }catch{}
      const r=await post({op:mode,code,key,mapVoting:true,falseReflection:true,shield:true,iceLock:true,overdrive:OVERDRIVE,card,sameDevice})
      if(mode==='create')try{
        localStorage.setItem('reflect.host',JSON.stringify({code:r.code,until:Date.now()+600000}))
      }catch{}
      this.key=r.key||key
      if(this.closed){this.depart(r.code);return}
      remember({code:r.code,key:this.key})
      this.receive(r,start)
      this.schedule()
    }catch(e){
      if(this.closed)return
      if(e instanceof Rejected)remember(null)
      this.hooks.failed(e instanceof Rejected?e.message:'Connection failed. Try again.')
    }
  }
  private schedule(){
    if(this.closed||!this.room)return
    const r=this.room
    if(r.pool&&r.stage==='over')return
    const interval=r.stage==='live'?(r.paused?430:this.game.pending.length?34:this.directPing?245:68):
      r.stage==='vote'&&this.link?.negotiating?150:r.stage==='lobby'&&!r.paired?1100:540
    const unsent=this.link?.signal&&this.link.signal!==this.sentSignal
    const delay=this.request||unsent?0:Math.max(10,interval-(performance.now()-this.began))
    window.clearTimeout(this.timer)
    this.timer=window.setTimeout(()=>void this.pulse(),delay)
  }
  action(op:'ready'|'again'|'leave',direct=false){
    if(op==='ready')this.opted=direct
    this.request=op;this.wake()
  }
  vote(place:Place){
    const r=this.room
    if(r?.stage!=='vote'||r.votes?.[r.side]||this.request==='vote')return
    this.choice=place
    this.request='vote';this.wake()
  }
  private controls(){
    this.sentSeq=this.game.pending.at(-1)?.[0]??this.sentSeq
    return {commands:this.game.pending,through:this.game.sim.m.tick,pace:this.pace}
  }
  changed(){
    this.link?.inputs(this.game.epoch,this.game.pending)
    this.wake()
  }
  private get freshInput(){
    const c=this.game.pending.at(-1)
    return c&&c[0]>this.sentSeq?c:undefined
  }
  wake(){
    if(this.closed||!this.room)return
    if(this.busy){
      // A time-critical button press need not wait for a slow poll. The
      // normal stream confirms this batch by sequence, including duplicates.
      const latest=this.freshInput
      if(!this.priority&&this.room.stage==='live'&&latest&&
        (latest[4]||!latest[2]||!this.directPing&&performance.now()-this.began>40)){
        this.priority=true
        const start=performance.now()
        void post({op:'sync',code:this.room.code,key:this.key,epoch:this.room.epoch,...this.controls()})
          .then(r=>{if(!this.closed)this.receive(r,start)})
          .catch(()=>{}).finally(()=>{
            this.priority=false
            // Flush any tap that arrived while both requests were in flight.
            if(this.freshInput)this.wake()
          })
      }
      return
    }
    window.clearTimeout(this.timer)
    const latest=this.freshInput
    if(latest&&(latest[4]||!latest[2])){void this.pulse();return}
    this.timer=window.setTimeout(()=>void this.pulse(),Math.max(0,34-(performance.now()-this.began)))
  }
  // On a long round trip, waiting for one response to start the next
  // can add an entire poll of delay at contact. Stagger one extra read
  // only around a rival return. The separate button lane stays free.
  private checkReturn(){
    const r=this.room,m=this.game.sim.m
    if(!r||r.stage!=='live'||r.paused||this.directPing||this.ping<115||
      this.lookAhead||this.priority||m.ball.to===r.side||document.hidden)return
    const eta=(distance(m.players[m.ball.to],m.ball)-REACH)/Math.max(1,m.ball.speed)
    const waiting=m.phase==='point'&&m.score[0]+m.score[1]>r.base.m.score[0]+r.base.m.score[1]
    if(!waiting&&(m.phase!=='rally'||eta>clamp(this.ping*.002+.09,.32,.72)))return
    this.pollTimer=window.setTimeout(()=>{
      if(this.closed||this.directPing||this.priority||document.hidden||!this.busy||
          this.room?.stage!=='live'||this.room?.epoch!==r.epoch||this.room.paused)return
      this.lookAhead=true
      const start=performance.now()
      // Never duplicate an in-flight write or acknowledge unsent input on a speculative read.
      void post({op:'sync',code:r.code,key:this.key,epoch:r.epoch,peek:true})
        .then(reply=>{if(!this.closed)this.receive(reply,start)})
        .catch(()=>{}).finally(()=>{this.lookAhead=false})
    },clamp(Math.round(this.ping*.5),68,260))
  }
  private async pulse(){
    if(!this.room||this.busy||this.closed)return
    this.busy=true
    this.began=performance.now()
    const op=this.request||'sync'
    const {epoch,code}=this.room
    if(op==='sync')this.checkReturn()
    try{
      const local=this.link?.signal
      const signal=local&&local!==this.sentSignal?local:undefined
      const connected=!!this.directPing
      const peek=op==='sync'&&this.room.stage==='live'&&!this.room.paused&&!this.game.pending.length&&
        !signal&&connected===this.sentConnected&&this.began-this.lastBatch<350
      const r=await post(this.room.stage==='vote'
        ?{op,code,key:this.key,epoch,place:op==='vote'?this.choice:undefined,connected,signal,peek:op==='sync'&&!signal&&!connected}
        :{op,code,key:this.key,epoch,...this.controls(),falseReflection:true,shield:true,iceLock:op==='sync'?undefined:true,overdrive:op==='sync'?undefined:OVERDRIVE,direct:this.opted,connected,signal,peek})
      if(!peek)this.lastBatch=this.began
      if(signal&&epoch===r.epoch)this.sentSignal=signal
      this.sentConnected=connected
      if(this.closed)return
      if(this.request===op)this.request=null
      this.receive(r,this.began)
    }catch(e){
      if(this.closed)return
      if(e instanceof Rejected||performance.now()-this.last>20000){
        this.close(false);this.hooks.failed(e instanceof Rejected?e.message:'Connection lost. Start a new room.')
        return
      }
      this.busy=false
      window.clearTimeout(this.pollTimer)
      this.timer=window.setTimeout(()=>void this.pulse(),600)
      return
    }
    this.busy=false
    window.clearTimeout(this.pollTimer)
    this.schedule()
  }
  private depart(code:string){
    void fetch('/api/room',{method:'POST',headers:matchHeaders(code),keepalive:true,
      body:JSON.stringify({op:'leave',key:this.key,code})}).catch(()=>{})
  }
  close(notify=true){
    this.closed=true;this.link?.close();remember(null);window.clearTimeout(this.timer);window.clearTimeout(this.pollTimer)
    if(notify&&this.room&&!(this.room.pool&&this.room.stage==='over'))this.depart(this.room.code)
  }
}
export type {Room,Match}
