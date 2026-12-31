import {Motion} from './motion.ts'
import {fresh} from './match.ts'
import type {Athlete} from './athlete.ts'
import {addResult,guest,progress,validName,playerCard,type Book,type Mode,type Result} from './career.ts'
import {sampleBook,type Moment} from './tour.ts'
import {equip,equipped,ids,owned,label,hint} from './skins.ts'
import {perks} from './developer.ts'
import {apiHeaders} from './device.ts'
import {tier,standing,type Rating} from './ladder.ts'
import {isRime,isMulk,isOzen,OZEN,RIME,ONYX,MULK,baseKit,fighterName,fighters} from './kit.ts'

const $=(id:string)=>document.getElementById(id)!
const button=(id:string)=>$(id) as HTMLButtonElement
const buttons=(sel:string)=>document.querySelectorAll<HTMLButtonElement>(sel)
const put=(id:string,s:string|number)=>{$(id).textContent=String(s)}
const select=(el:HTMLElement,on:boolean)=>el.setAttribute('aria-pressed',String(on))
const guestKey='reflect.visitor.v1'
import {arenaNames as places,readArena} from './worlds.ts'
// All launch Resonants are available to everyone.
const roster=[{id:'pickOnyx',kit:ONYX,owned:true},{id:'pickRime',kit:RIME,owned:true},{id:'pickMulk',kit:MULK,owned:true},{id:'pickOzen',kit:OZEN,owned:true}]
type Page='play'|'profile'|'wardrobe'|'history'|'recap'
type Save={op:'profile',kit:number,name:string}|{op:'practice',row:Result}
type Server={signed:boolean,signOutPath?:string,rating?:Rating|null,book?:Book & {slot:string}}
function local<T>(key:string,fallback:T):T{
  try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch{return fallback}
}
function write(key:string,value:unknown){
  try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}
}
async function post(data:object,includeGuest=false):Promise<Server>{
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6500)
  try{
    const response=await fetch('/api/player',{method:'POST',cache:'no-store',signal:ctrl.signal,
      headers:apiHeaders(includeGuest),body:JSON.stringify(data),keepalive:true})
    if(!response.ok)throw Error('Sync unavailable')
    return await response.json()
  }finally{clearTimeout(timer)}
}
function visitor(){
  const b=local<Book>(guestKey,guest())
  if(!b?.practice||!b.online||!Array.isArray(b.recent))return guest()
  for(const row of b.recent)row.place=readArena(row.place)
  return {...b,...playerCard(b)}
}
const dates=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})

export class Club{
  private book:Book=visitor()
  private slot=''
  private loaded=false
  private saving=false
  private needsRead=false
  private pending:Save[]=[]
  private historyMode:'all'|Mode='all'
  private mode:Mode='online'
  private page:Page='play'
  private preview=this.book.kit
  get tab(){return this.page}
  private demo?:Book
  private get display(){return this.demo??this.book}
  private selected?:number
  private picking?:{mode:string,ready:()=>void,cancel:()=>void,stop?:()=>void}
  private searching=false
  get selection(){return this.picking?.mode}
  get matchKit(){return this.selected??baseKit(this.book.kit)}
  get outfit(){return this.page==='wardrobe'?this.preview:this.matchKit}
  choose(mode:string,ready:()=>void,cancel:()=>void,stop?:()=>void){
    this.picking={mode,ready,cancel,stop}
    this.open('wardrobe')
  }
  private leavePicker(commit:boolean){
    const pick=this.picking
    if(!pick)return
    if(this.searching){
      pick.stop?.()
      this.setSearching(false)
      return
    }
    if(commit){
      if(this.tryOn!==undefined&&!equip(this.preview,this.tryOn,this.ranked)){
        if(owned(this.tryOn,this.ranked))put('pickNote','Could not save skin. Try again.')
        return
      }
      this.selected=this.preview
    }
    if(commit&&pick.stop){
      this.setSearching(true)
      pick.ready()
      return
    }
    this.open('play')
    if(commit)pick.ready()
    else pick.cancel()
  }
  private setSearching(on:boolean){
    this.searching=on
    $('stage').classList.toggle('inQueue',on)
    $('fighterChoices').inert=on
    $('searchBox').hidden=!on
    $('pickBack').hidden=on
    this.art()
  }
  tour(scene:Moment){
    if(scene==='rally'){
      this.demo=sampleBook(Date.now())
      this.mode='online'
      this.open('play')
    }
    if(scene==='profile'||scene==='history')this.open(scene)
    if(scene==='locker')this.open('wardrobe')
    if(scene==='iris'||scene==='volt'){
      this.preview=scene==='iris'?RIME:ONYX
      this.art()
    }
    if(scene==='victory'&&this.demo)this.inspect(this.demo.recent[0])
    if(scene==='finish'){
      this.demo=undefined
      this.open('play')
    }
  }
  private manualMode=false
  private recent:Result[]=[]
  private index=0
  private origin:'history'|'profile'='history'
  private court=''
  private scroll=0
  get highlight(){return this.page==='recap'?this.recent[this.index]:undefined}
  private deviceOnly=false
  private get key(){return 'reflect.pending.'+this.slot}
  get account(){return this.slot}
  get peak(){return Math.max(this.book.peak??this.elo,this.elo)}
  get elo(){return this.book.elo??1000}
  readonly ready:Promise<void>
  private skinFrame=0
  private get ranked(){return this.book.rated??0}
  get card(){return {...playerCard(this.book),kit:this.matchKit,skin:equipped(this.matchKit,this.ranked)}}
  look(kit:number){
    const skin=this.picking&&this.preview===kit&&this.tryOn!==undefined?this.tryOn:equipped(kit,this.ranked)
    return {skin,chrome:Number(skin===2),sport:Number(skin===1),orbit:perks.orbit,lab:perks.lab}
  }
  private closeSkins(){
    cancelAnimationFrame(this.skinFrame);$('skinShade').hidden=true;$('home').inert=false;button('skinOpen').focus({preventScroll:true})
    document.dispatchEvent(new Event('skinChange'))
  }
  private tryOn?:number
  private stripKey=''
  private rail(kit:number){
    const strip=$('headStrip'),options=ids(kit),rated=this.ranked
    const active=this.tryOn??equipped(kit,rated),locked=!owned(active,rated)
    const key=[kit,rated,perks.allSkins].join('/')
    if(key!==this.stripKey){
      this.stripKey=key
      strip.replaceChildren()
      const choose=(id:number)=>{
        if(this.searching||!this.picking||kit!==this.preview)return
        this.tryOn=id
        this.art()
        document.dispatchEvent(new Event('skinChange'))
      }
      options.forEach(id=>{
        const b=document.createElement('button'),face=document.createElement('canvas')
        b.dataset.id=String(id)
        b.classList.toggle('unowned',!owned(id,rated))
        b.setAttribute('aria-label',label(kit,id)+(owned(id,rated)?'':' locked'))
        face.width=face.height=144
        const ctx=face.getContext('2d')!
        ctx.imageSmoothingQuality='high'
        const atlas=this.skinActor(baseKit(kit),id).atlas
        ctx.drawImage(atlas,0,4,280,492,2,4,140,140)
        b.append(face);strip.append(b)
        b.onclick=()=>choose(id)
      })
      let start=0,at=0,drag=false
      strip.onpointerdown=e=>{
        if(!e.isPrimary||this.searching)return
        start=e.clientX;at=options.indexOf(this.tryOn??equipped(kit,this.ranked));drag=true
        ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
      }
      strip.onpointermove=e=>{
        if(!drag||!e.isPrimary)return
        const dx=e.clientX-start
        if(Math.abs(dx)<6)return
        const step=strip.firstElementChild!.getBoundingClientRect().width
        strip.style.transform='translateX('+Math.max(-step*.24,Math.min(step*.24,dx*.24))+'px)'
      }
      strip.onpointercancel=()=>{drag=false;strip.style.transform=''}
      strip.onpointerup=e=>{
        if(!drag||!e.isPrimary)return
        drag=false;strip.style.transform=''
        const dx=start-e.clientX
        if(Math.abs(dx)<12)return
        const step=strip.firstElementChild!.getBoundingClientRect().width
        const n=at+Math.sign(dx)*Math.max(1,Math.round(Math.abs(dx)/step))
        choose(options[Math.min(options.length-1,Math.max(0,n))])
        strip.addEventListener('click',ev=>ev.stopPropagation(),{capture:true,once:true,signal:AbortSignal.timeout(280)})
      }
      strip.onkeydown=e=>{
        if(!['ArrowLeft','ArrowRight'].includes(e.key))return
        e.preventDefault()
        const n=options.indexOf(this.tryOn??equipped(kit,rated))+(e.key==='ArrowLeft'?-1:1)
        if(options[n]!==undefined){choose(options[n]);(strip.children[n] as HTMLElement).focus()}
      }
    }
    strip.inert=this.searching
    for(const b of buttons('#headStrip button'))select(b,Number(b.dataset.id)===active)
    put('outfitLabel',label(kit,active)+(locked?' · Locked':''))
    $('outfitLock').hidden=!locked
    if(locked){
      button('lockIn').disabled=true
      put('lockIn','SKIN LOCKED')
      put('pickNote',hint(active,rated)+' · Choose an owned skin to ready up.')
    }
  }
  private showSkins(){
    if(this.searching||this.page!=='wardrobe')return
    const kit=this.preview,rated=this.ranked,current=equipped(kit,rated)
    $('skinShade').hidden=false
    $('home').inert=true
    cancelAnimationFrame(this.skinFrame)
    const list=$('skinRows'),options=ids(kit),action=button('skinEquip')
    const canvas=$('skinModel').querySelector('canvas')!,c=canvas.getContext('2d')!
    const rig=new Motion(),m=fresh(isRime(kit)),p=m.players[0]
    p.mulk=isMulk(kit);p.ozen=isOzen(kit)
    let chosen=current,actor=this.skinActor(baseKit(kit),current),last=performance.now()
    const sample=(dt:number)=>rig.sample(p,m,dt,0,p.x,0,1,.93,0,p.rime,p.mulk,true)
    for(let j=0;j<35;j++)sample(.016)
    const render=(t:number)=>{
      sample(Math.min(.05,(t-last)/1000));last=t
      c.resetTransform();c.clearRect(0,0,800,1000)
      c.setTransform(3.1,0,0,3.1,p.mulk?320:376,915)
      actor.draw(c,rig)
      this.skinFrame=requestAnimationFrame(render)
    }
    render(last)
    put('skinCount',options.filter(i=>owned(i,rated)).length+' / '+options.length+' OWNED')
    put('skinTitle',fighterName(kit)+' SKINS')
    list.replaceChildren()
    const show=(i:number)=>{
      if(chosen!==i)actor=this.skinActor(baseKit(kit),i)
      chosen=i
      for(const b of buttons('#skinRows button'))select(b,b.dataset.skin===String(i))
      put('skinName',label(kit,i))
      action.disabled=i===current||!owned(i,rated)
      put('skinEquip',i===current?'EQUIPPED':owned(i,rated)?'EQUIP SKIN':'LOCKED')
      put('skinHint',owned(i,rated)?'':hint(i,rated))
    }
    options.forEach(i=>{
      const name=label(kit,i)
      const row=document.createElement('button'),titleEl=document.createElement('b'),status=document.createElement('span')
      titleEl.textContent=name
      status.textContent=i===current?'Equipped':owned(i,rated)?'Owned':'Locked'
      row.append(titleEl,status);row.dataset.skin=String(i)
      row.onclick=()=>show(i)
      list.append(row)
    })
    show(current)
    action.onclick=()=>{
      if(!owned(chosen,this.ranked))return
      if(!equip(kit,chosen,this.ranked)){put('skinHint','Storage unavailable. Could not save.');return}
      this.art();this.showSkins()
      document.dispatchEvent(new Event('skinChange'))
    }
    button('skinClose').focus({preventScroll:true})
  }
  constructor(private skinActor:(kit:number,id:number)=>Athlete){
    $('skinShade').onkeydown=e=>{if(e.key==='Escape')this.closeSkins()}
    $('skinOpen').onclick=()=>this.showSkins()
    $('skinClose').onclick=()=>this.closeSkins()
    $('skinShade').onclick=e=>{if(e.target===$('skinShade'))this.closeSkins()}
    document.addEventListener('gearChanged',()=>{this.art();if(!$('skinShade').hidden)this.showSkins()})
    for(const b of buttons('#tabs button'))b.onclick=()=>this.open(b.dataset.page as Page)
    $('myProfile').onclick=$('playerTag').onclick=()=>this.open('profile')
    $('myWardrobe').onclick=()=>this.open('wardrobe')
    $('pickBack').onclick=()=>this.leavePicker(false)
    $('lockIn').onclick=()=>this.leavePicker(true)
    $('firstGame').onclick=()=>this.open('play')
    $('returnToList').onclick=()=>this.open(this.origin)
    $('olderGame').onclick=()=>this.turn(1)
    $('newerGame').onclick=()=>this.turn(-1)
    for(const entry of roster){
      const b=button(entry.id)
      b.onclick=()=>{
        if(this.page!=='wardrobe'||b.disabled)return
        if(this.preview!==entry.kit)this.tryOn=undefined
        this.preview=entry.kit
        this.art()
      }
    }
    for(const b of buttons('#statModes button'))b.onclick=()=>{
      this.manualMode=true;this.mode=b.dataset.mode as Mode;this.stats()
    }
    for(const b of buttons('#historyModes button'))b.onclick=()=>{
      this.historyMode=b.dataset.mode as Mode|'all';this.history()
    }
    const dialog=$('rename') as HTMLDialogElement,input=$('nickname') as HTMLInputElement
    $('editName').onclick=()=>{
      input.value=this.book.name
      put('nameHelp','Use 2–14 letters, numbers, dashes or underscores.')
      dialog.showModal();input.focus();input.select()
    }
    $('cancelName').onclick=()=>dialog.close()
    $('renameForm').onsubmit=e=>{
      e.preventDefault()
      const name=input.value.trim()
      if(!validName(name)){
        put('nameHelp','Start with a letter or number. Use 2–14 characters without spaces.')
        input.focus();return
      }
      this.book.name=name;dialog.close();this.saveCard()
    }
    $('retrySave').onclick=()=>{if(this.slot)void this.flush();else void this.load()}
    window.addEventListener('online',()=>{if(this.slot)void this.flush()})
    window.addEventListener('storage',e=>{
      if(e.key===guestKey&&!this.slot){this.book=visitor();this.render()}
    })
    this.open(new URLSearchParams(location.search).has('profile')?'profile':'play')
    this.ready=this.load()
  }
  private async load(){
    if(this.saving)return
    this.saving=true
    try{
      const data=await post({op:'read'},true)
      $('retrySave').hidden=true
      if(data.signed&&data.book){
        const {slot,...book}=data.book
        if(!this.demo&&this.page==='recap')this.open(this.origin)
        this.slot=slot;this.book=book
        if(data.signOutPath)$('signOut').setAttribute('href',data.signOutPath)
        this.pending=local<Save[]>(this.key,[])
        for(const job of this.pending){
          if(job.op==='profile')Object.assign(book,playerCard(job))
          else {job.row.place=readArena(job.row.place);addResult(book,job.row)}
        }
      }else if(!data.signed&&data.rating&&!this.slot){
        Object.assign(this.book,data.rating)
        this.deviceOnly=!write(guestKey,this.book)
      }
    }catch{$('retrySave').hidden=false}
    this.loaded=true;this.saving=false
    if(!this.demo&&this.page!=='wardrobe')this.preview=this.matchKit
    this.render()
    if(this.pending.length)void this.flush()
  }
  private async flush(){
    if(this.saving||!this.slot)return
    this.saving=true
    try{
      while(this.pending.length||this.needsRead){
        const job=this.pending[0]
        this.needsRead=false
        const data=await post(job?{...job,slot:this.slot}:{op:'read'})
        if(!data.signed||data.book?.slot!==this.slot)throw Error('Account changed')
        if(job){this.pending.shift();write(this.key,this.pending)}
        if(!this.pending.length)this.book=data.book
      }
      $('retrySave').hidden=true
    }catch{this.needsRead=true;$('retrySave').hidden=false}
    this.saving=false;this.render()
  }
  private commit(job?:Save){
    if(this.demo)return
    if(!this.slot){
      this.deviceOnly=!write(guestKey,this.book)
    }else{
      if(job){this.pending.push(job);write(this.key,this.pending)}
      else this.needsRead=true
      void this.flush()
    }
    this.render()
  }
  private saveCard(){this.commit({op:'profile',...playerCard(this.book)})}
  finish(row:Result){
    if(!addResult(this.book,row))return
    if(!this.slot&&row.pool==='ranked'&&typeof row.delta==='number'){
      this.book.peak=Math.max(this.peak,this.elo+row.delta)
      this.book.elo=this.elo+row.delta
      this.book.rated=(this.book.rated??0)+1
      this.book.victories=(this.book.victories??0)+Number(row.scored>row.conceded)
    }
    this.manualMode=false
    this.commit(row.mode==='practice'?{op:'practice',row}:undefined)
  }
  open(page:Page){
    if(this.searching)this.setSearching(false)
    if(page!=='wardrobe')this.picking=undefined
    const leaving=this.page==='recap'
    if(leaving){
      $('backdrop').dataset.place=this.court
      this.recent=[]
    }
    if(!$('skinShade').hidden)this.closeSkins()
    this.tryOn=undefined
    this.page=page;this.preview=this.matchKit
    const tab=page
    $('home').dataset.page=tab
    $('stage').classList.toggle('lineup',page==='play')
    $('stage').classList.toggle('recap',page==='recap')
    for(const b of buttons('#tabs button'))select(b,b.dataset.page===(page==='recap'?this.origin:tab))
    $('homePlay').hidden=page!=='play'
    for(const p of ['wardrobe','profile','history','recap'])$(p+'View').hidden=p!==tab
    $('profileStats').hidden=page!=='profile'
    $('stage').classList.toggle('picking',!!this.picking)
    $('pickActions').hidden=!this.picking
    $('pose').hidden=tab!=='wardrobe'&&tab!=='profile'
    this.render()
    if(leaving&&page==='history'&&this.origin==='history')$('ledger').scrollTop=this.scroll
  }
  private inspect(row:Result){
    this.origin=this.page==='profile'?'profile':'history'
    const mode=this.origin==='profile'?this.mode:this.historyMode
    this.recent=this.display.recent.filter(r=>mode==='all'||r.mode===mode)
    this.index=this.recent.indexOf(row)
    if(this.index<0)return
    this.court=$('backdrop').dataset.place||'volt'
    this.scroll=$('ledger').scrollTop
    this.open('recap')
    this.turn(0)
  }
  private turn(by:number){
    const i=this.index+by
    if(i<0||i>=this.recent.length)return
    this.index=i
    const row=this.recent[i],win=row.scored>row.conceded
    const mode=row.pool==='ranked'?'Ranked':row.pool==='casual'?'Casual':row.mode==='online'?'Friend room':'Training'
    $('backdrop').dataset.place=row.place
    $('recapView').classList.toggle('lost',!win)
    put('resultTitle',win?'VICTORY':'DEFEAT')
    put('recapKind',mode+(row.walkover?' · Forfeit':''))
    put('recapPlace',places[row.place])
    put('recapDate',dates.format(row.played))
    put('recapRival',row.rival)
    put('recapScore',row.scored+' – '+row.conceded)
    put('recapRally',row.best);put('recapPerfect',row.perfects)
    $('recapElo').hidden=row.delta===undefined||row.pool!=='ranked'
    put('recapElo',((row.delta??0)>0?'+':'')+(row.delta??0)+' ELO')
    button('newerGame').disabled=i===0
    button('olderGame').disabled=i+1===this.recent.length
  }
  private render(){
    const b=this.display,level=progress(b),elo=b.elo??1000
    put('handle',b.name);put('userName',b.name)
    put('styleName',b.name)
    put('level',level.level);$('xpInk').style.width=level.within/5+'%'
    put('xpLine','LEVEL '+level.level)
    put('xpTotal',level.within+' / 500 XP')
    $('progressFill').style.width=level.within/5+'%'
    $('xpTrack').setAttribute('aria-valuenow',String(level.within))
    $('xpTrack').setAttribute('aria-label','Level '+level.level+' progress')
    if(!this.manualMode)this.mode=b.recent[0]?.mode??'online'
    $('profileRank').hidden=!this.slot&&!this.demo&&!b.rated
    const peak=b.peak??elo
    $('profileBadge').dataset.rank=tier(elo).name
    $('menuBadge').dataset.rank=tier(this.elo).name
    $('peakBadge').dataset.rank=tier(peak).name
    put('peakValue','PEAK '+peak)
    put('rankValue',standing(elo).title.toUpperCase()+' · '+elo)
    put('ratedRecord',(b.victories??0)+'W  '+((b.rated??0)-(b.victories??0))+'L')
    $('profileRank').style.color=tier(elo).color
    put('tierLabel',standing(this.elo).title+' · '+this.elo+' Elo')
    $('signOut').hidden=!this.slot||!!this.demo||!$('signOut').hasAttribute('href')
    $('saveMark').hidden=!!this.demo||!this.loaded||this.deviceOnly||this.saving||!!this.pending.length||this.needsRead
    button('editName').disabled=!this.loaded
    put('saveInfo',this.demo?'Sample match history':!this.loaded?'Loading profile…':this.deviceOnly?'Storage unavailable. Session only.':this.slot?
      (this.saving?'Saving…':this.pending.length||this.needsRead?'Waiting to sync':'Profile synced'):'Guest · Saved in this browser')
    this.art();this.stats()
    if(this.page==='history')this.history()
  }
  private art(){
    const kit=this.outfit,ice=isRime(kit),name=fighterName(kit)
    const unlocked=roster.filter(r=>perks.allResonants||r.owned).length
    for(const item of roster){
      const b=button(item.id)
      select(b,item.kit===kit)
      b.disabled=!!this.picking&&!perks.allResonants&&!item.owned
      b.dataset.status=(perks.allResonants||item.owned)?'Unlocked':'Locked'
    }
    button('lockIn').disabled=!roster.some(item=>item.kit===kit&&(item.owned||perks.allResonants))
    $('iceInfo').hidden=!ice;$('driveInfo').hidden=ice||isMulk(kit)||isOzen(kit)
    $('falseReflectionInfo').hidden=!isOzen(kit)
    $('falseReflectionHelp').hidden=!isOzen(this.matchKit)
    $('skinOpen').hidden=!!this.picking
    $('playerFace').classList.toggle('ozenFace',isOzen(this.matchKit))
    $('shieldInfo').hidden=!isMulk(kit)
    $('playerFace').classList.toggle('mulkFace',isMulk(this.matchKit))
    $('shieldHelp').hidden=!isMulk(this.matchKit)
    $('playerFace').classList.toggle('rimeFace',isRime(this.matchKit))
    $('iceHelp').hidden=!isRime(this.matchKit)
    $('driveHelp').hidden=isOzen(this.matchKit)||isRime(this.matchKit)||isMulk(this.matchKit)
    put('fighterName',name)
    put('skinOpen','SKINS  ·  '+label(kit,equipped(kit,this.ranked)).toUpperCase())
    const mode=this.picking?.mode
    if(mode){
      put('selectName',name)
      put('selectPlayer',this.display.name)
      put('selectOpponent',mode==='TRAINING'?fighters[ice?0:1]:mode==='CUSTOM'?'FRIEND':'RIVAL')
      put('selectStatus',mode==='TRAINING'?'CPU  ·  READY':mode==='CUSTOM'?'CUSTOM ROOM':this.searching?'SEARCHING…':'OPEN SLOT')
      $('openSeat').hidden=mode==='TRAINING'
    }
    put('pickTitle',mode?'Choose a Resonant':'Resonants')
    put('pickMode',mode??'COLLECTION')
    put('pickNote',mode==='RANKED 1V1'?standing(this.elo).title+' · '+this.elo+' Elo · '+standing(this.elo).progress+' · Leaving counts as a loss.':
      mode==='TRAINING'?'Ready up to choose CPU Duel or Wall Drill.':mode==='CASUAL 1V1'?'Ready up to find a rival. No Elo changes.':
      mode?'Ready up to enter your room.':unlocked+' unlocked · '+(roster.length-unlocked)+' locked')
    put('lockIn',this.searching?'CANCEL SEARCH':'READY UP')
    if(mode)this.rail(kit)
  }
  private stats(){
    const s=this.display[this.mode]
    const recent=this.display.recent.filter(row=>row.mode===this.mode).slice(0,5)
    $('recentForm').replaceChildren()
    $('formRow').hidden=!recent.length
    $('firstResult').hidden=!!recent.length
    put('firstResult',this.mode==='practice'?'Finish a training match to record your first score.':'Finish an online match to start your record.')
    for(const row of recent){
      const win=row.scored>row.conceded,b=document.createElement('button')
      b.onclick=()=>this.inspect(row)
      b.textContent=win?'W':'L'
      b.classList.toggle('lost',!win)
      b.setAttribute('aria-label','Recap, '+(win?'won ':'lost ')+row.scored+' to '+row.conceded+' against '+row.rival+', '+dates.format(row.played))
      $('recentForm').append(b)
    }
    put('formLabel',recent.length===1?'LAST GAME':'LAST '+recent.length)
    put('gamesPlayed',s.games===1?'1 game':s.games+' games')
    for(const el of buttons('#statModes button'))select(el,el.dataset.mode===this.mode)
    put('wins',s.wins);put('losses',s.games-s.wins)
    put('rate',s.games?Math.round(s.wins/s.games*100)+'%':'—')
    put('bestRally',s.best);put('perfectCount',s.perfects)
  }
  private history(){
    const list=$('ledger')
    list.replaceChildren();list.scrollTop=0
    for(const el of buttons('#historyModes button'))select(el,el.dataset.mode===this.historyMode)
    for(const item of this.display.recent){
      if(this.historyMode!=='all'&&this.historyMode!==item.mode)continue
      const row=document.createElement('button')
      row.onclick=()=>this.inspect(item)
      row.style.setProperty('--row',String(Math.min(5,list.children.length)))
      row.dataset.place=item.place
      const won=item.scored>item.conceded
      const add=(parent:HTMLElement,tag:string,value:string|number='')=>{
        const el=document.createElement(tag)
        el.textContent=String(value);parent.appendChild(el);return el
      }
      const field=(top:string|number,bottom:string)=>{
        const col=add(row,'span')
        add(col,'b',top).dir='auto';add(col,'small',bottom)
      }
      add(row,'em',won?'WIN':'LOSS').classList.toggle('loss',!won)
      const label=item.pool==='ranked'?'Ranked '+((item.delta??0)>0?'+':'')+item.delta:item.pool==='casual'?'Casual':item.mode==='online'?'Online 1v1':'Training'
      field(item.rival,label+(item.walkover?' · Forfeit':''))
      add(row,'strong',item.scored+' – '+item.conceded)
      const map=add(row,'i')
      map.setAttribute('aria-hidden','true')
      field(places[item.place],dates.format(item.played))
      field(item.best,'Best rally');field(item.perfects,'Perfects')
      add(row,'span','RECAP').className='viewGame'
      list.appendChild(row)
    }
    $('noGames').hidden=!!list.children.length
    list.hidden=!list.children.length
    put('emptyTitle',this.historyMode==='practice'?'No training matches':this.historyMode==='online'?'No online matches':'No matches yet')
  }
}
