import {ownerHeaders} from './device.ts'
import {OVERDRIVE} from './match.ts'
import {apiHeaders,guestRankKey,rememberRanked} from './device.ts'
import {divisions,standing,range,type Pool,type Board} from './ladder.ts'
import type {Club} from './club.ts'

export type SearchPanel='rank'|'search'|'board'
type Hooks={
  pick:(pool:Pool)=>void
  open:(code:string,key:string)=>void
  panel:(p:SearchPanel|'choose',hint?:string)=>void
}
const $=(id:string)=>document.getElementById(id)!
const put=(id:string,s:string)=>{$(id).textContent=s}
const stamp=(n:number)=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
class Ended extends Error{}
async function request<T>(data:object,guest=false):Promise<T>{
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),5500)
  try{
    const r=await fetch('/api/queue',{method:'POST',cache:'no-store',signal:controller.signal,
      headers:{...apiHeaders(guest||(data as any).card?.skin===1),...((data as any).op==='start'?ownerHeaders():{})},body:JSON.stringify(data)})
    if(r.status>=500)throw Error()
    const packet=await r.json()
    if(!r.ok)throw new Ended(packet.error||'Search unavailable.')
    return packet
  }finally{clearTimeout(timer)}
}
function cell(parent:HTMLElement,tag:string,s:string){
  const el=document.createElement(tag)
  el.textContent=s;parent.appendChild(el);return el
}
function crest(el:HTMLElement,name:string){
  const badge=cell(el,'span','')
  badge.className='rankIcon'
  badge.dataset.rank=name
  badge.setAttribute('aria-hidden','true')
}
type SearchReply={code:string,key:string}|{waiting:true,elapsed:number,elo:number}
export class Search{
  private ticket=''
  private guestRanked=false
  private timer=0
  private counter=0
  private version=0
  private hooks:Hooks
  private club:Club
  private retry=false
  private fromRank=false
  constructor(club:Club,hooks:Hooks){
    this.club=club;this.hooks=hooks
    $('casual').onclick=()=>this.hooks.pick('casual')
    $('ranked').onclick=()=>this.rank()
    $('rankSearch').onclick=()=>this.hooks.pick('ranked')
    $('showBoard').onclick=()=>this.standings()
    $('boardAction').onclick=()=>{if(this.retry)void this.board();else this.rank()}
    window.addEventListener('pagehide',()=>{if(this.ticket)this.back()})
  }
  standings(){
    this.fromRank=!$('duel').hidden&&$('duel').dataset.ui==='rank'
    void this.board()
  }
  back(){
    const rank=$('duel').dataset.ui==='board'&&this.fromRank
    this.stop()
    if(rank)this.rank()
    else this.hooks.panel('choose')
  }
  stop(){
    this.version++
    window.clearTimeout(this.timer);window.clearInterval(this.counter)
    if(this.ticket){
      void fetch('/api/queue',{method:'POST',keepalive:true,headers:apiHeaders(this.guestRanked),
        body:JSON.stringify({op:'cancel',ticket:this.ticket})}).catch(()=>{})
      this.ticket=''
    }
  }
  rank(){
    this.stop()
    const v=this.version
    this.hooks.panel('rank')
    $('rankSearch').hidden=true
    $('divisionTrack').replaceChildren()
    put('rankText','Checking profile…')
    void this.club.ready.then(()=>{
      if(v!==this.version)return
      const active=!!this.club.account,elo=this.club.elo
      const current=standing(elo),group=current.rank
      put('rankTitle',current.title)
      put('rankPoints',elo+' ELO')
      put('rankTarget',current.next?current.percent+'% · '+(current.next.floor-elo)+' Elo to '+current.next.title:'Highest rank · '+current.progress+' above cutoff')
      $('rankMeter').style.width=current.percent+'%'
      $('rankGate').style.setProperty('--rankColor',group.color)
      $('rankMeter').parentElement!.hidden=!current.next
      put('rankPeak','Peak '+this.club.peak+' Elo')
      $('rankSearch').hidden=false
      for(const d of divisions){
        const el=cell($('divisionTrack'),'div','')
        crest(el,d.name);cell(el,'b',d.name);cell(el,'small',d.floor+'+')
        if(d===group)el.classList.add('current')
      }
      put('roomTag',group.name.toUpperCase()+'  /  '+elo+' ELO')
      put('rankText',active?'Playing as '+this.club.card.name+'. Your nickname and record will be public. Leaving a live match counts as a loss.':
        'Guest rank stays in this browser. Your nickname and record are public. Leaving a live match counts as a loss.')
    })
  }
  start(pool:Pool){
    this.stop()
    const v=this.version
    const ticket=this.ticket=crypto.randomUUID().replaceAll('-','')
    const rated=pool==='ranked'
    this.guestRanked=false
    let start=performance.now(),joined=false,errors=0
    this.hooks.panel('search')
    const tick=()=>{
      const elapsed=Math.max(0,performance.now()-start),gap=range(elapsed)
      put('clockLabel',stamp(Math.floor(elapsed/1000)))
      put('rangeLabel',errors?'Reconnecting…':!rated?'Waiting for another casual player':isFinite(gap)?
        'Looking within '+gap+' Elo of your rating':'Searching all divisions')
    }
    put('roomTag',rated?'RANKED  /  '+this.club.elo+' ELO':'CASUAL  /  ONLINE 1V1')
    tick();this.counter=window.setInterval(tick,1000)
    const poll=async()=>{
      if(v!==this.version)return
      try{
        const data=await request<SearchReply>({op:joined?'poll':'start',falseReflection:true,shield:true,iceLock:true,overdrive:OVERDRIVE,pool,ticket,resonant:this.club.matchKit,slot:this.club.account,card:this.club.card},this.guestRanked)
        if(v!==this.version)return
        if('code' in data){
          if(this.guestRanked)rememberRanked(data.code)
          this.ticket='';this.stop()
          this.hooks.open(data.code,data.key)
          return
        }
        joined=true;start=performance.now()-data.elapsed;errors=0
      }catch(e){
        if(v!==this.version)return
        if(e instanceof Ended||++errors>=3){
          this.stop()
          this.hooks.panel('choose',e instanceof Ended?e.message:'Search interrupted. Try again.')
          return
        }
      }
      tick()
      this.timer=window.setTimeout(poll,1550)
    }
    void this.club.ready.then(()=>{
      if(v!==this.version)return
      this.guestRanked=rated&&!this.club.account
      if(this.guestRanked)guestRankKey(true)
      return poll()
    })
  }
  private async board(){
    this.stop()
    const v=this.version
    this.hooks.panel('board')
    const rows=$('boardRows'),blank=$('boardBlank')
    rows.hidden=$('myPlace').hidden=$('boardAction').hidden=true
    blank.hidden=false
    rows.replaceChildren()
    put('boardTitle','Loading standings…');put('boardNote','')
    try{
      await this.club.ready
      if(v!==this.version)return
      const {me,leaders}=await request<Board>({op:'board'},!this.club.account)
      if(v!==this.version)return
      this.retry=false
      if(leaders.length===0){
        put('boardTitle','The top spot is open')
        put('boardNote','Finish a ranked match to appear here.')
        put('boardAction','PLAY RANKED');$('boardAction').hidden=false;return
      }
      blank.hidden=true;rows.hidden=false
      $('myPlace').hidden=false
      put('myPlace',me?.position?'YOU   #'+me.position+'   /   '+standing(me.elo).title+'   /   '+me.elo+' ELO   /   '+me.victories+' W   '+(me.rated-me.victories)+' L':
        me?'Finish a ranked match to place on the board.':'Play Ranked to join the board.')
      for(const p of leaders){
        const rank=standing(p.elo),row=cell(rows,'article','')
        row.classList.toggle('mine',p.mine)
        cell(row,'em','#'+p.position)
        const name=cell(row,'b',p.name);name.dir='auto'
        const medal=cell(row,'span','')
        crest(medal,rank.rank.name);cell(medal,'b',rank.title).style.color=rank.rank.color
        cell(row,'span',p.victories+'W  '+(p.rated-p.victories)+'L')
        cell(row,'strong',p.elo+' ELO')
      }
      rows.scrollTop=0
    }catch{
      if(v!==this.version)return
      this.retry=true
      put('boardTitle','Standings unavailable');put('boardNote','Check your connection and try again.')
      put('boardAction','RETRY');$('boardAction').hidden=false
    }
  }
}
