import {clamp,finalRally,type Signal,type Match} from './match.ts'
import {intensity} from './feel.ts'

// Short, original one-shots. Only the level of the snap and the length of
// the air tail increase with speed. Keep the low thud audible on small speakers.
const voices={
  // seconds, start frequency, decay, body gain, noise gain
  dash:[.15,122,24,.05,.12],jump:[.09,164,34,.08,.04],miss:[.11,82,22,.05,.08],
  hit:[.18,246,23,.21,.13],perfect:[.27,318,21,.22,.12],
  serve:[.14,130,18,.09,.09],score:[.29,154,13,.22,.16],
  decider:[.52,178,14,.18,.08],
  deploy:[.235,185,19,.11,.06],block:[.34,235,14,.22,.11],gauntlet:[.18,184,23,.22,.105],
  falseReflection:[.29,435,21,.16,.06],prism:[.18,315,23,.18,.085],
  drive:[.23,368,19,.09,.055],overdrive:[.385,246,17,.15,.105],
  frost:[.22,213,22,.15,.05],lock:[.28,132,19,.13,.05],thaw:[.27,250,26,.09,.08]
} as const
type Effect=keyof typeof voices
const tau=2*Math.PI
export function impact(key:Effect,rate:number,level=0){
  const [time,base,decay,weight,hiss]=voices[key]
  const samples=new Float32Array(Math.ceil(rate*time))
  const air=key==='dash'||key==='miss',clean=key==='perfect',hit=clean||key==='hit'
  const heat=hit?clamp(level,0,1):0
  let smooth=0,phase=0,seed=79,last=0
  for(let i=0;i<samples.length;i++){
    const t=i/rate
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const noise=seed/2147483648-1
    smooth+=(noise-smooth)*.25
    const edge=noise-last
    last=noise
    phase+=tau*base*(.27+.73*Math.exp(-32*t))/rate
    const a=air?smooth*2*Math.sin(Math.PI*t/time):noise-smooth
    let out=Math.exp(-decay*t)*(Math.sin(phase)*weight+a*hiss*Math.exp(-t*(air?0:38)))
    if(key==='falseReflection'||key==='prism'){
      for(let j=0;j<(key==='falseReflection'?3:1);j++){
        const d=t-.054*j
        if(d>=0)out+=.15*Math.exp(-29*d)*Math.sin(tau*(740+370*j)*d)
      }
    }else if(key==='deploy'){
      const d=t-.095
      out+=smooth*.24*Math.sin(Math.PI*t/time)
      if(d>=0)out+=Math.exp(-37*d)*(.23*edge+.13*Math.sin(tau*990*d))
    }else if(key==='block'||key==='gauntlet'){
      const v=tau*t,full=key==='block'
      out+=(.14*Math.sin(683*v)+.095*Math.sin(1481*v)+.04*Math.sin(2413*v))*Math.exp(-(full?13:33)*t)
      out+=.22*edge*Math.exp(-118*t)
    }else if(key==='lock'){
      // A short icy suction into a solid latch.
      const d=t-.088
      out+=.24*smooth*Math.sin(Math.PI*Math.min(1,t/.11))
      if(d>=0)out+=Math.exp(-23*d)*(.15*Math.sin(tau*1260*d)+.088*Math.sin(tau*2914*d)+.11*edge*Math.exp(-130*d))
    }else if(key==='thaw'){
      // A cluster of small cracks and an airy release.
      for(const delay of [0,.019,.047]){
        const d=t-delay
        if(d>=0)out+=Math.exp(-33*d)*(.15*edge*Math.exp(-57*d)+.103*Math.sin(tau*(2300-17200*delay)*d))
      }
      out+=.27*smooth*Math.sin(Math.PI*t/time)**2
    }else if(key==='frost'){
      out+=Math.exp(-19*t)*(.147*Math.sin(tau*1137*t)+.097*Math.sin(tau*1828*t)+.1*edge*Math.exp(-103*t))
    }else if(key==='drive'){
      // A quick reverse draw into the click of the lock.
      const u=t/time
      out+=.17*smooth*Math.sin(u*Math.PI)**2+
        .084*Math.sin(tau*(346*t+1420*t*t))*Math.sin(u*Math.PI)**2
      if(t>.134)out+=.195*Math.sin(tau*1570*t)*Math.exp(-43*(t-.134))
    }else if(key==='overdrive'){
      // Brittle glass snap, two tiny splinters and a low pressure wave.
      const d=t-.026
      out+=.19*edge*Math.exp(-160*t)
      out+=(.115*Math.sin(tau*1830*t)+.078*Math.sin(tau*2762*t))*Math.exp(-24*t)
      if(d>0){
        const boom=tau*(69*d+2.8*(1-Math.exp(-42*d)))
        out+=Math.min(1,220*d)*Math.exp(-9*d)*(.32*Math.sin(boom)+
          .125*Math.sin(boom*2.07)+.31*smooth)
      }
    }else if(hit){
      // ONYX palm: a short vitreous tick over the dry glove contact.
      out+=(.071*Math.sin(tau*1691*t)+.049*Math.sin(tau*2483*t))*Math.exp(-42*t)
      // Dry glove crack, hollow casing and a short compressed-air release.
      const v=tau*t*(1+.24*heat)
      out+=Math.sin(2.1*phase)*.086*Math.exp(-35*t)
      out+=(.086+.033*heat)*Math.sin(v*(clean?831:534))*Math.exp(-64*t)
      out+=edge*(.048+.04*heat)*Math.exp(-175*t)
      out+=smooth*(.10+.33*heat)*Math.sin(Math.min(1,t/.13)*Math.PI)*Math.exp(-15*t)
      if(clean){
        // Two inharmonic metal resonances and a single, short latch click.
        out+=(.095*Math.sin(v*1073)+.054*Math.sin(v*2068))*Math.exp(-14.5*t)
        out+=.13*Math.sin(tau*642*t)*Math.exp(-10*t)
        if(t>.023)out+=.10*edge*Math.exp(-230*(t-.023))
      }
    }else if(key==='decider'){
      // A double knock and closing rush of air before the final serve.
      const d=t-.178
      out+=.18*smooth*Math.sin(Math.PI*t/time)**2
      if(d>=0)out+=Math.min(1,d*900)*Math.exp(-12*d)*(
        .23*Math.sin(tau*(109*d+1.14*(1-Math.exp(-90*d))))+
        .092*Math.sin(tau*317*d)+.13*edge*Math.exp(-98*d))
    }else if(key==='score'){
      out+=.12*Math.sin(phase*2.42)*Math.exp(-20*t)+.16*smooth*Math.exp(-12*t)
    }
    const fade=Math.min(1,t*1200,(time-t)*175)
    samples[i]=.52*Math.tanh(out/.52)*fade
  }
  return samples
}

// Render these sounds during the site build. One bundled bank avoids
// network round trips and expensive synthesis on the player's first tap.
const RATE=24000
export type MenuSound='tap'|'select'|'back'|'confirm'
type Clip=Effect|MenuSound
export type Bank=Record<Effect,string[]>&Partial<Record<MenuSound,string[]>>
export function bakeBank(encode:(samples:Int16Array)=>string){
  const bank={} as Bank
  for(const key of Object.keys(voices) as Effect[]){
    const levels=(key==='hit'||key==='perfect')?[0,.5,1]:[0]
    bank[key]=levels.map(level=>{
      const data=impact(key,RATE,level)
      return encode(Int16Array.from(data,sample=>Math.round(sample*32767)))
    })
  }
  return bank
}
export class Feedback{
  private bank:Bank
  constructor(bank:Bank){this.bank=bank}
  private enabled=true
  vibration=false
  private context?:AudioContext
  private clips=new Map<Clip,AudioBuffer[]>()
  private live=new Set<AudioBufferSourceNode>()
  private queued:AudioBufferSourceNode[]=[]
  // Web Audio sources are single-use. Prepare a small reserve on the
  // opening tap, then replace each used voice when its sound ends.
  private voice(c:AudioContext){
    const source=c.createBufferSource()
    source.connect(c.destination)
    source.onended=()=>{
      source.disconnect()
      this.live.delete(source)
      source.onended=null
      if(this.queued.length<3&&c.state==='running')this.queued.push(this.voice(c))
    }
    return source
  }
  private lastPulse=-Infinity
  private lastHit=-Infinity
  private lastArm=-Infinity
  private announced=false
  get audio(){return this.enabled}
  set audio(on:boolean){
    this.enabled=on
    if(!on)this.silence()
  }
  private stop(source:AudioBufferSourceNode){
    source.onended=null
    try{source.stop()}catch{}
    source.disconnect()
    this.live.delete(source)
  }
  silence(){
    for(const s of this.live)this.stop(s)
  }
  reset(){
    this.silence()
    this.announced=false
    this.lastArm=this.lastPulse=this.lastHit=-Infinity
  }
  enable(music=false){
    if((!this.audio&&!music)||typeof AudioContext==='undefined')return
    try{
      if(!this.context){
        const c=this.context=new AudioContext({latencyHint:'interactive'})
        for(let i=0;i<3;i++)this.queued.push(this.voice(c))
        for(const key of Object.keys(this.bank) as Clip[]){
          this.clips.set(key,this.bank[key]!.map(encoded=>{
            const bytes=atob(encoded)
            const buffer=c.createBuffer(1,bytes.length/2,RATE)
            const samples=buffer.getChannelData(0)
            for(let i=0;i<samples.length;i++){
              const s=bytes.charCodeAt(2*i)|(bytes.charCodeAt(2*i+1)<<8)
              samples[i]=(s<<16>>16)/32768
            }
            return buffer
          }))
        }
      }
      if(this.context.state!=='running')void this.context.resume().catch(()=>{})
      return this.context
    }catch{this.audio=false}
  }
  returnSound(ice:boolean){
    const ctx=this.context,clip=this.clips.get(ice?'frost':'perfect')?.[0]
    if(!this.audio||!ctx||!clip||ctx.state!=='running'||document.hidden||this.live.size>=2)return
    const source=ctx.createBufferSource(),gain=ctx.createGain()
    source.buffer=clip;source.playbackRate.value=ice?1.22:.82
    gain.gain.value=.22
    const pan=ctx.createStereoPanner?.()
    source.connect(gain)
    if(pan){pan.pan.value=ice?.69:-.69;gain.connect(pan);pan.connect(ctx.destination)}
    else gain.connect(ctx.destination)
    source.onended=()=>{this.live.delete(source);source.disconnect();gain.disconnect();pan?.disconnect()}
    this.live.add(source);source.start()
  }
  play(key:Clip,heat=0){
    const c=this.context,clips=this.clips.get(key)
    if(!this.audio||!c||!clips||c.state!=='running'||document.hidden)return
    const contact=key==='hit'||key==='perfect'
    if(this.live.size>=3)this.stop(this.live.values().next().value!)
    const source=this.queued.pop()??this.voice(c)
    source.buffer=clips[contact?Math.round(heat*2):0]
    if(contact)source.playbackRate.value=1+.13*heat
    this.live.add(source)
    source.start()
  }
  // Only on entry to the 4–4 countdown, never on a speculative score.
  ready(m:Match){
    if(!this.announced&&m.phase==='ready'&&finalRally(m)){
      this.announced=true
      if(m.timer>66)this.play('decider')
    }
  }
  event(e:Signal,m:Match){
    if(document.hidden||e.kind==='feint'||(e.side===1&&(e.kind==='jump'||e.kind==='dash'||e.kind==='miss')))return
    if(e.kind==='reversal'){this.play('prism');return}
    if(e.kind==='drive'){
      const now=performance.now()
      if(now-this.lastArm>90){this.play(m.players[e.side].mulk?'deploy':'drive');this.lastArm=now}
      return
    }
    if(e.kind!=='hit'){this.play(e.kind);return}
    const now=performance.now(),heat=intensity(m)
    if(e.side===0&&this.vibration&&now-this.lastPulse>90){
      this.lastPulse=now
      try{navigator.vibrate?.(e.perfect?[10,18,14]:8+Math.round(heat*4))}catch{}
    }
    // Reconciliation can deliver more than one contact in the same frame.
    if(now-this.lastHit<35)return
    this.lastHit=now
    if(e.perfect&&(m.players[e.side].ozen||m.players[e.side].mulk||m.players[e.side].rime||e.boosted))this.play('perfect',heat)
    this.play(m.players[e.side].ozen?(e.falseReflection?'falseReflection':'prism'):e.shield?'block':m.players[e.side].mulk?'gauntlet':e.boosted?'overdrive':m.players[e.side].rime?'frost':e.perfect?'perfect':'hit',heat)
  }
}
