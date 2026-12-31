import type {Side} from './match.ts'
import type {Command} from './timeline.ts'

export function validControls(a:unknown,now:number):a is Command[]{
  return Array.isArray(a)&&a.length>0&&a.length<=16&&a.every(c=>
    Array.isArray(c)&&c.length===5&&c.every(Number.isSafeInteger)&&c[0]>=1&&c[0]<=1e8&&
    c[1]>0&&c[1]>=now-130&&c[1]<=now+30&&Math.abs(c[2])<=20&&Math.abs(c[3])<=1&&c[4]>=0&&c[4]<=15)
}

// Optional low-latency hints. Only control changes and RTT probes use this
// connection. Neither peer supplies positions, points, clocks or credentials.
export class Direct {
  private pc:RTCPeerConnection
  private dc:RTCDataChannel
  private side:Side
  private timer=0
  private publish=0
  private announce:()=>void
  private expiry=0
  private lastReply=-Infinity
  private remote=''
  private started=false
  private stopped=false
  get negotiating(){return !this.stopped&&!this.live}
  beginMatch(){
    if(this.started||this.stopped)return
    this.started=true
    window.clearTimeout(this.expiry)
    this.expiry=window.setTimeout(()=>{if(!this.live)this.close()},14500)
  }
  private working=Promise.resolve()
  private stamp=0
  private rateStart=0
  private count=0
  ping=0
  signal=''
  get live(){return this.dc.readyState==='open'&&performance.now()-this.lastReply<2600}
  constructor(side:Side,wake:()=>void,receive:(epoch:number,commands:unknown)=>void){
    this.side=side
    const pc=this.pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]})
    const dc=this.dc=pc.createDataChannel('input',{negotiated:true,id:0,ordered:false})
    this.expiry=window.setTimeout(()=>{if(!this.live)this.close()},90000)
    const announce=this.announce=()=>{
      window.clearTimeout(this.publish)
      this.publish=window.setTimeout(()=>{
        const sdp=pc.localDescription?.sdp
        if(!this.stopped&&sdp&&sdp.length<=3400&&!this.live&&sdp!==this.signal){
          this.signal=sdp;wake()
        }
      },75)
    }
    pc.onicecandidate=announce
    pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')this.close()}
    dc.onopen=()=>{
      const probe=()=>{
        this.stamp=performance.now()
        this.send(['p',this.stamp])
      }
      probe()
      this.timer=window.setInterval(probe,800)
    }
    dc.onclose=()=>this.close()
    dc.onmessage=e=>{
      if(typeof e.data!=='string'||e.data.length>1300||this.stopped)return
      let msg
      try{msg=JSON.parse(e.data)}catch{return}
      if(!Array.isArray(msg))return
      const now=performance.now()
      // Permit back-to-back taps in the same browser task. Bound total work
      // instead of dropping a release because it followed another event.
      if(now-this.rateStart>1000){this.rateStart=now;this.count=0}
      if(++this.count>100)return
      if(msg[0]==='p'&&Number.isFinite(msg[1]))this.send(['r',msg[1]])
      else if(msg[0]==='r'&&msg[1]===this.stamp&&this.stamp>0){
        const first=!this.live
        this.ping=Math.max(1,Math.round(now-this.stamp));this.lastReply=now
        this.stamp=0
        if(first){this.signal='';wake()}
      }else if(msg[0]==='i'&&Number.isSafeInteger(msg[1])){
        receive(msg[1],msg[2])
      }
    }
    if(side===0)this.working=pc.createOffer().then(d=>pc.setLocalDescription(d)).then(announce).catch(()=>this.close())
  }
  accept(sdp:string){
    if(this.stopped||!sdp||sdp===this.remote||this.live||sdp.length>3400||/m=(audio|video) /.test(sdp))return
    const prev=this.remote
    this.remote=sdp
    this.working=this.working.then(async()=>{
      if(this.stopped)return
      if(!prev){
        await this.pc.setRemoteDescription({type:this.side?'offer':'answer',sdp})
        if(this.side){
          await this.pc.setLocalDescription(await this.pc.createAnswer())
          this.announce()
        }
      }else{
        for(const line of sdp.split(/\r?\n/)){
          if(line.startsWith('a=candidate:')&&!prev.includes(line)){
            await this.pc.addIceCandidate({candidate:line.slice(2),sdpMLineIndex:0})
          }
        }
      }
    }).catch(()=>this.close())
  }
  private send(data:unknown){
    if(this.dc.readyState==='open'&&this.dc.bufferedAmount<8192){
      try{this.dc.send(JSON.stringify(data))}catch{this.close()}
    }
  }
  inputs(epoch:number,commands:Command[]){
    if(!this.stopped&&commands.length)this.send(['i',epoch,commands.slice(-16)])
  }
  close(){
    if(this.stopped)return
    this.stopped=true;this.signal=''
    window.clearInterval(this.timer);window.clearTimeout(this.expiry);window.clearTimeout(this.publish)
    this.dc.close();this.pc.close()
  }
}
