// Phaser uses this target for timing. Leave the display cadence uncapped.
export const COURT_FPS={target:120,limit:0,smoothStep:false}

// Retain the display aspect on wide phones and keep 1080 vertical pixels.
// FrameMeter adjusts effects density only, never the backing bitmap.
export const VISIBLE_HEIGHT=900
export function resolution(width:number,height:number){
  return {width:Math.round(1080*width/height),height:1080}
}
export class FrameMeter {
  fps=0
  level=0
  private start=-1
  private count=0
  private slow=0
  private fast=0
  private highRefresh=false
  resume(){this.reset();this.highRefresh=false}
  reset(){this.start=-1;this.fast=this.slow=this.count=0}
  // Sample only consecutive rendered frames, excluding background / pause time.
  frame(time:number){
    if(this.start<0 || time-this.start>2000){
      this.start=time;this.count=0;return false
    }
    this.count++
    const duration=time-this.start
    if(duration<900)return false
    this.fps=Math.round(1000*this.count/duration)
    this.count=0;this.start=time
    // Shed work earlier on high-refresh screens and on a gradual 60 Hz decline.
    if(this.fps>=85)this.highRefresh=true
    const low=this.highRefresh?74:59
    this.slow=this.fps<low?this.slow+(this.fps<49?2:1):0
    this.fast=this.fps>=(this.highRefresh?84:60)?this.fast+1:0
    // Slow down quality changes to avoid resolution oscillation.
    if(this.slow>=2 && this.level<2){this.level++;this.reset()}
    if(this.fast>=14 && this.level>0){this.level--;this.reset()}
    return true
  }
}
