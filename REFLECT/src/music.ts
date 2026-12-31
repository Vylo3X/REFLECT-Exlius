// Queue the loop even on a suspended context. A gesture can resume it
// without fetching or decoding the theme again.
export class Music {
  private context?:AudioContext
  private buffer?:AudioBuffer
  private source?:AudioBufferSourceNode
  private bus?:GainNode
  private loading=false
  private retryAt=0
  private offset=0
  private startTime=0
  private level=0

  mix(volume:number,playing:boolean){
    this.level=volume*(playing ? .42 : 1)
    this.sync()
  }
  unlock(c:AudioContext){
    if(this.context===c&&(this.loading||this.buffer||performance.now()<this.retryAt))return
    this.context=c
    if(!this.level||document.hidden)return
    this.loading=true
    void fetch('/skybound.mp3?mix=2').then(r=>{
      if(!r.ok)throw Error('Theme unavailable')
      return r.arrayBuffer()
    }).then(bytes=>c.decodeAudioData(bytes)).then(buffer=>{
      this.buffer=buffer
      this.sync()
    }).catch(()=>{this.retryAt=performance.now()+15000})
      .finally(()=>{this.loading=false})
  }
  private sync(){
    const c=this.context,b=this.buffer
    if(!c||!b)return
    if(!this.level||document.hidden){
      if(this.source){
        this.offset=(this.offset+c.currentTime-this.startTime)%b.duration
        this.source.stop()
        this.source.disconnect()
        this.source=undefined
      }
      return
    }
    if(!this.bus){
      this.bus=c.createGain()
      this.bus.connect(c.destination)
    }
    const gain=this.bus.gain
    if(!this.source){
      gain.cancelScheduledValues(c.currentTime)
      gain.setValueAtTime(this.offset===0?this.level:0,c.currentTime)
      const s=this.source=c.createBufferSource()
      s.buffer=b;s.loop=true
      s.connect(this.bus)
      this.startTime=c.currentTime
      s.start(0,this.offset)
    }
    gain.setTargetAtTime(this.level,c.currentTime,.085)
  }
}
