/// <reference types="phaser" />
import {sheets,registerMythics} from './mythic.ts'
import {UNIT_SPEED,wallPractice,fresh,step,idle,distance,inRange,finalRally,DT,SWING_CD,DASH_CD,DRIVE_CD,ICE_CD,OVERDRIVE,REACH,clamp, type Frame, type Signal} from './match.ts'
import {layoutEditor} from './layout.ts'
import {standing} from './ladder.ts'
import {Lobby} from './lobby.ts'
import {isRime,isMulk,isOzen,baseKit,RIME,ONYX} from './kit.ts'
import {Club} from './club.ts'
import {Tour} from './tour.ts'
import {matchup} from './duel.ts'
import {arenaNames,readArena} from './worlds.ts'
import {spaceRally} from './orb.ts'
import {anchors} from './lineup.ts'
import {Warmup} from './warmup.ts'
import {reward} from './career.ts'
import type {Place} from './timeline.ts'
import {Bot,difficulties,type Difficulty} from './bot.ts'
import {Arena} from './draw.ts'
import {FrameMeter,resolution,COURT_FPS} from './display.ts'
import {Feedback,type Bank} from './feedback.ts'
import {Music} from './music.ts'
import {intensity} from './feel.ts'
import {CourtView} from './presentation.ts'
declare const REFLECT_SFX:Bank
const courtView=new CourtView()
const meter=new FrameMeter()
let onSize:undefined|(()=>void)
const $=(s:string)=>document.getElementById(s)!
const stage=$('stage'),stick=$('stick'),thumb=$('thumb'),panel=$('panel')
let paintPads:(()=>void)|undefined
let portrait=false,viewW=1600,viewH=900,stickBounds:DOMRect|undefined
let sizedW=0,sizedH=0
function resize(){
  stickBounds=undefined
  const w=innerWidth,h=innerHeight
  // WebView may initially have no surface while switching to landscape.
  if(!(w>0&&h>0))return
  sizedW=w;sizedH=h
  portrait=h>w
  const width=Math.min(Math.max(w,h),2.55*Math.min(w,h)),height=Math.min(Math.min(w,h),width/1.48)
  viewW=width;viewH=height;stage.classList.toggle('portrait',portrait)
  stage.classList.toggle('compact',width/height<1.7)
  stage.style.cssText='width:'+width+'px;height:'+height+'px;transform:translate(-50%,-50%) rotate('+(portrait?'90':'0')+'deg);--s:'+Math.min(height/900,width/1490)+'px;'+anchors()
  paintPads?.();meter.reset();onSize?.()
}
resize()
window.addEventListener('resize',resize)
function ensureSize(){
  if(innerWidth!==sizedW||innerHeight!==sizedH)resize()
}
window.addEventListener('pageshow',ensureSize)
window.visualViewport?.addEventListener('resize',ensureSize)
document.addEventListener('visibilitychange',ensureSize)
for(const delay of [150,600,1500])setTimeout(ensureSize,delay)
$('bootState').textContent='Loading fighters…'
const noOpponent=idle()
let state=fresh(),bot=new Bot(),inputs=idle(),arena:Arena
let screen:'title'|'match'|'pause'|'help'|'settings'|'end'='title'
let back:'title'|'pause'|'match'='title'
let carry=0,elapsed=0,noticeUntil=0,noticeText='',noticeClass='',joystick:number|null=null
const readout=$('fps'),mapResult=$('mapResult'),feedback=new Feedback(REFLECT_SFX)
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)')
const calm=()=>reducedMotion.matches
const music=new Music()
const volume=$('musicVolume') as HTMLInputElement
let priorMix={effects:true,music:true}
try{
  const saved=localStorage.getItem('reflect.musicVolume')
  if(saved!==null&&Number.isFinite(Number(saved)))volume.value=saved
}catch{}
const settings={
  shake:true,showFps:true,lefty:false,effects:true,music:true,buzz:false,large:false
}
const tips={
  shake:'A small camera kick on perfect returns and points. The controls stay still.',
  showFps:'The FPS counter shows how often the game draws a frame.',
  lefty:'Left-handed mode moves the action buttons to your left thumb.',
  effects:'Button clicks, moves and impacts. The match speaker mutes all audio.',
  music:'Skybound · Music gets quieter during matches so you can hear each hit.',
  buzz:'Feel one pulse on a return and two on a perfect hit.',
  large:'Enlarge the stick and action buttons for easier thumb control.'
}
const names=Object.keys(settings) as (keyof typeof settings)[]
for(const k of names){
  try{
    const val=localStorage.getItem(k==='showFps'?'reflect.fps':'reflect.'+k)
    if(val!==null)settings[k]=val==='1'
    else if(k==='music')settings.music=settings.effects // Honor old mute preferences.
  }catch{}
  $(k).onclick=()=>toggle(k)
}
function fpsUI(){
  readout.hidden=!settings.showFps||!active()
}
function mixMusic(){
  $('volumeValue').textContent=volume.value+'%'
  music.mix(settings.music ? volume.valueAsNumber*.0075 : 0,active())
}
function unlockAudio(){
  const c=feedback.enable(settings.music)
  if(c&&settings.music)music.unlock(c)
}
function applySettings(){
  for(const k of names){
    const btn=$(k) as HTMLButtonElement
    const unsupported=k==='buzz'&&!navigator.vibrate||(k==='effects'||k==='music')&&typeof AudioContext==='undefined'
    if(unsupported)settings[k]=false
    btn.disabled=unsupported||(k==='shake'&&calm())
    const on=settings[k]&&!btn.disabled
    btn.setAttribute('aria-pressed',String(on))
    btn.querySelector('b')!.textContent=unsupported?'N/A':on?'ON':'OFF'
  }
  stage.classList.toggle('still',calm())
  stage.classList.add('quiet')
  stage.classList.toggle('lefty',settings.lefty)
  stage.classList.toggle('large',settings.large)
  paintPads?.()
  stickBounds=undefined
  feedback.audio=settings.effects;feedback.vibration=settings.buzz
  const audible=settings.effects||settings.music
  volume.disabled=typeof AudioContext==='undefined'
  mixMusic()
  $('mute').setAttribute('aria-label',audible?'Mute all audio':'Enable audio')
  $('wave').setAttribute('d',audible?'M20 10Q26 16 20 22M24 6Q34 16 24 26':'M21 12L29 20M21 20L29 12')
  fpsUI()
  onSize?.()
}
function saveSwitch(k:keyof typeof settings,on:boolean){
  settings[k]=on
  try{localStorage.setItem(k==='showFps'?'reflect.fps':'reflect.'+k,settings[k]?'1':'0')}catch{}
}
function toggle(k:keyof typeof settings){
  saveSwitch(k,!settings[k])
  put('settingHint',tips[k])
  applySettings()
  if(k==='effects'||k==='music')unlockAudio()
  if(k==='buzz'&&settings.buzz){try{navigator.vibrate?.([10,18,14])}catch{}}
}
reducedMotion.addEventListener?.('change',applySettings)
$('mute').onclick=()=>{
  const mute=settings.effects||settings.music
  if(mute)priorMix={effects:settings.effects,music:settings.music}
  saveSwitch('effects',!mute&&priorMix.effects)
  saveSwitch('music',!mute&&priorMix.music)
  applySettings()
  if(!mute)unlockAudio()
}
volume.oninput=()=>{
  if(!settings.music){saveSwitch('music',true);applySettings();unlockAudio()}
  else mixMusic()
}
volume.onchange=()=>{try{localStorage.setItem('reflect.musicVolume',volume.value)}catch{}}
// Touch browsers can grant audio on release rather than pointerdown.
for(const event of ['pointerdown','touchend','keydown']){
  document.addEventListener(event,unlockAudio,{passive:true,capture:true})
}
function startTheme(){
  if(settings.music&&!document.hidden)unlockAudio()
}
document.addEventListener('click',e=>{
  const b=e.target instanceof Element?e.target.closest('button,a[href]'):null
  if(!b||b.closest('#hud')||b.matches('.pad,[aria-disabled=true]'))return
  // A click also covers keyboard activation and unlocks touch browsers on release.
  unlockAudio()
  if(b.matches('#pickBack,#goBack,#leave,#cancelPads,#cancelName,#placesBack,#returnToList,#erase,[data-page=play]'))feedback.play('back')
  else if(b.matches('#ready,#direct,#savePads,#lockIn,#submitCode,#makeRoom,#boardAction,#casual,#posters button,button[type=submit]'))feedback.play('confirm')
  else if(b.matches('#startBlock button,#pools button,#friends button,#postersRight button,#playerTag,#resume,#fighterChoices button,#ballot button'))feedback.play('select')
  else feedback.play('tap')
})
const press=new Map<number,string>()
const active=()=>screen==='match'
const intro=()=>screen==='title'||((screen==='help'||screen==='settings')&&back==='title')
const put=(id:string,s:string)=>{if($(id).textContent!==s)$(id).textContent=s}
applySettings()
startTheme()
// The practice preference only preselects a poster. The lobby always uses
// its own backdrop, including when returning from another player's vote.
const posters=Array.from(document.querySelectorAll<HTMLButtonElement>('#posters button'))
const places=$('places')
const levels=Array.from(document.querySelectorAll<HTMLButtonElement>('#difficulty button'))
let difficulty:Difficulty='normal'
try{difficulty=difficulties.find(d=>d===localStorage.getItem('reflect.difficulty'))??'normal'}catch{}
function chooseDifficulty(level:Difficulty){
  difficulty=level
  for(const button of levels)button.setAttribute('aria-pressed',String(button.dataset.skill===level))
  const notes={easy:'Original CPU',normal:'Quicker reactions and more specials',hard:'Tight timing and aggressive returns'}
  put('soloHint',notes[level]+' · Tap a map to start.')
}
for(const button of levels)button.onclick=()=>chooseDifficulty(button.dataset.skill as Difficulty)
let wallRecord=0
try{wallRecord=Math.max(0,parseInt(localStorage.getItem('reflect.wallBest')||'0',10)||0)}catch{}
function pickDrill(){
  if(lobby.connection)return
  stage.classList.add('solo')
  places.hidden=false;home.inert=topBar.inert=true
  $('drills').hidden=false;$('posters').hidden=$('difficulty').hidden=true
  put('mapMode','TRAINING')
  put('locationTitle','Choose training')
  put('soloHint','Wall Drill speeds up with every return.')
}
$('cpuMode').onclick=pickMap
$('wallMode').onclick=()=>{
  if(places.hidden||lobby.connection)return
  topBar.inert=false
  begin(true)
}
function pickMap(){
  if(lobby.connection)return
  $('drills').hidden=true;$('posters').hidden=false
  put('mapMode','TRAINING  /  CPU DUEL')
  put('locationTitle','Choose arena')
  $('difficulty').hidden=false;chooseDifficulty(difficulty)
  let preference:string|null=null
  try{preference=localStorage.getItem('reflect.arena')}catch{}
  const selected=readArena(preference)
  for(const button of posters)button.setAttribute('aria-pressed',String(button.dataset.place===selected))
  stage.classList.add('solo')
  places.hidden=false
  home.inert=true;topBar.inert=true
}
$('placesBack').onclick=()=>{
  if(!$('posters').hidden){pickDrill();return}
  places.hidden=true;stage.classList.remove('solo')
  home.inert=screen!=='title';topBar.inert=false
}
for(const button of posters)button.onclick=()=>{
  if(places.hidden||!stage.classList.contains('solo'))return
  const name=button.dataset.place!
  $('backdrop').dataset.place=name
  try{localStorage.setItem('reflect.arena',name);localStorage.setItem('reflect.difficulty',difficulty)}catch{}
  places.hidden=true
  topBar.inert=false
  begin()
}
function sendTouch(){
  const c=network()
  if(active()&&c&&!c.stalled&&!c.room?.paused&&!c.countdown&&c.room?.stage==='live'&&
    (state.phase==='rally'||state.phase==='ready')&&c.game.capture(inputs))c.changed()
}
function joystickInput(e:PointerEvent){
  const r=stickBounds??=stick.getBoundingClientRect()
  const x=(e.clientX-r.left-r.width/2)/(r.width*.41)
  const y=(e.clientY-r.top-r.height/2)/(r.height*.41)
  const len=Math.max(1,Math.hypot(x,y)), dx=(portrait?y:x)/len,dy=(portrait?-x:y)/len
  inputs.move=Math.abs(dx)<.18?0:clamp(dx*1.22,-1,1)
  inputs.aim=dy<-.36?1:dy>.36?-1:0
  thumb.style.transform='translate('+dx*62+'%,'+dy*62+'%)'
  sendTouch()
}
function release(id:number,flush=true){
  if(id===joystick){
    joystick=null;stickBounds=undefined;thumb.style.transform='';inputs.move=0;inputs.aim=0;stick.classList.remove('held')
    if(flush)sendTouch()
  }
  const a=press.get(id)
  if(a){press.delete(id);$(a).classList.remove('held')}
}
function clear(){
  for(const id of press.keys())release(id)
  if(joystick!==null)release(joystick,false)
  carry=0;inputs=idle()
}
for(const event of ['pointerup','pointercancel','lostpointercapture']){
  window.addEventListener(event,e=>release((e as PointerEvent).pointerId))
}
window.addEventListener('pointermove',e=>{
  if(joystick===e.pointerId)joystickInput(e)
})
window.addEventListener('contextmenu',e=>e.preventDefault())
function bindPad(el:HTMLElement,name:keyof Pick<Frame,'jump'|'dash'|'reflect'|'drive'>|'stick'){
  el.addEventListener('pointerdown',e=>{
    if(!arena||!active())return
    e.preventDefault()
    if(name==='stick'&&joystick!==null)return
    if(el.hasPointerCapture(e.pointerId)===false)el.setPointerCapture(e.pointerId)
    el.classList.add('held')
    if(name==='stick'){joystick=e.pointerId;joystickInput(e)}
    else{inputs[name]=true;press.set(e.pointerId,name);sendTouch()}
  })
}
bindPad(stick,'stick')
for(const id of ['jump','dash','reflect','drive'] as const)bindPad($(id),id)
import {accessMenu,perks} from './developer.ts'
const club=new Club((kit,id)=>arena.inspect(kit,id))
accessMenu()
import {transferMenu} from './transfer.ts'
transferMenu(club,perks)
document.addEventListener('skinChange',()=>{menuDrawn=false;stillKey=''})
document.addEventListener('gearChanged',()=>{menuDrawn=false;stillKey=''})
const tour=new URLSearchParams(location.search).get('tour')==='1'?new Tour():undefined
const home=$('home'),topBar=document.querySelector('header')!,onlinePanel=$('duel'),nameDialog=$('rename') as HTMLDialogElement
const skip=$('skipTour'),tourBand=$('tourBand')
function stopTour(){
  if(tourBand.hidden)return
  tourBand.hidden=true
  stage.classList.remove('tour')
  home.inert=topBar.inert=false
  club.tour('finish')
  const url=new URL(location.href)
  url.searchParams.delete('tour')
  try{history.replaceState(null,'',url)}catch{/* Some embedded previews only allow the current URL. */}
  lobby.resume()
}
function showTour(delta:number,skipAhead=false){
  if(!tour||tourBand.hidden)return
  const moment=tour.advance(reducedMotion.matches?0:delta,skipAhead)
  if(!moment)return
  if(moment==='finish'){stopTour();return}
  if(moment==='kick'){lastMove=performance.now()/1000;arena.pose(warmup.state,true)}
  else club.tour(moment)
}
skip.onclick=stopTour
$('nextScene').onclick=()=>showTour(0,true)
const warmup=new Warmup()
const lineup=fresh()
const finish=fresh()
finish.phase='over'
const closeUp={close:1,gesture:0,still:false}
let memory:Club['highlight']
let inLineup=false,menuDrawn=false,stillKey='',lastMove=-10
function menuVisible(){
  return $('skinShade').hidden&&screen==='title'&&places.hidden&&!nameDialog.open&&club.tab!=='history'
    &&(onlinePanel.hidden?club.tab!=='play':onlinePanel.dataset.ui==='room')
}
function previewCourt(c:CanvasRenderingContext2D,delta:number){
  const focus=club.tab==='wardrobe'||club.tab==='profile'
  const row=club.highlight
  if(row!==memory){
    memory=row;stillKey='';menuDrawn=false
    if(row)finish.winner=row.scored>row.conceded?0:1
  }
  const scene=row?finish:warmup.state
  const still=reducedMotion.matches
  const kit=club.outfit
  const picking=club.selection
  const stageView=club.tab==='play'||!!picking
  const room=stageView&&onlinePanel.dataset.ui==='room'&&!onlinePanel.hidden?lobby.connection?.room:undefined
  const other=room?.paired?room.cards?.[1-room.side]?.kit:undefined
  const local=room?.cards?.[room.side]?.kit??kit
  if(inLineup!==stageView){inLineup=stageView;menuDrawn=false;stillKey=''}
  const key=still?[club.tab,picking,local,other,!!room,!!room?.paired,c.canvas.width,c.canvas.height,$('backdrop').dataset.place].join('-'):''
  if(still&&key===stillKey&&performance.now()/1000-lastMove>.6)return
  stillKey=key
  if(!menuDrawn){
    menuDrawn=true
    arena.reset();arena.beforeTick(scene)
  }
  if(picking){
    const cpu=picking==='TRAINING'
    dress(kit,isRime(kit)?ONYX:RIME)
    arena.lineup(c,lineup,delta,viewW,viewH,cpu,still,performance.now()/1000-lastMove,true)
    return
  }
  if(stageView){
    if(!room)return
    dress(local,other,room?.cards?.[1-room.side])
    arena.lineup(c,lineup,delta,viewW,viewH,!!room.paired,still,performance.now()/1000-lastMove)
    return
  }
  // Preserve the equipped fighter on the left. The sparring partner always
  // contrasts with it, even when both kits use the same base color.
  dress(kit)
  if(row){
    closeUp.still=still
    arena.draw(c,finish,still ? .6 : delta,viewW,viewH,1,closeUp)
    return
  }
  warmup.advance(delta,focus,still,arena,true)
  const dt=focus?delta:delta*(warmup.tempo+(1-warmup.tempo)*warmup.view.close)
  arena.draw(c,warmup.state,dt,viewW,viewH,warmup.alpha,warmup.view)
}
function dress(kit:number,opponent?:number,rival?:import('./career.ts').Card){
  arena.dress(baseKit(kit),baseKit(opponent??ONYX),club.look(kit),rival)
}
const lobby=new Lobby({
  club,
  home(){
    const returning=trial
    trial=undefined
    if(returning)dress(club.card.kit)
    club.open('play');state=fresh();screen='title';clear();arena.reset();feedback.reset();noticeUntil=0;elapsed=0;refresh()
    returning?.done()
  },
  packet(c,r,events,reset){
    if(reset){
      dress(r.cards?.[r.side]?.kit??club.card.kit,r.cards?.[1-r.side]?.kit,r.cards?.[1-r.side])
      if(r.place){
        $('backdrop').dataset.place=readArena(r.place)
        const label=posters.find(p=>p.dataset.place===readArena(r.place))?.textContent||''
        mapResult.querySelector('b')!.textContent=label
        mapResult.querySelector('small')!.textContent=r.votes?.[0]===r.votes?.[1]?'BOTH PICKED':'SPLIT VOTE  /  50–50 DRAW'
      }
      clear();arena.reset();feedback.reset();elapsed=noticeUntil=0;screen='match'
    }
    const done=r.stage==='over'
    if(!reset&&screen==='end'&&done){
      if(r.pool)return
      put('resume',r.again[r.side]?'WAITING…':'REMATCH')
      if(r.again[1-r.side])put('summary','Your rival wants a rematch')
      return
    }
    state=c.game.match
    elapsed=state.tick*DT
    if(reset){
      courtView.reset(state)
      arena.resync(courtView.current,[])
    }else courtView.receive(events)
    if(done){
      if(!r.sharedProfile&&r.matchId&&r.place){
        const m=r.base.m
        club.finish({id:r.matchId,mode:'online',played:Date.now(),rival:r.cards?.[1-r.side]?.name||'Rival',
          pool:r.pool,delta:r.delta?.[r.side],walkover:Number(!!r.forfeit),
          place:r.place,scored:m.score[r.side],conceded:m.score[1-r.side],perfects:m.perfects[r.side],best:m.best})
      }
      screen='end';clear()
    }
    if(reset||done)refresh()
    put('ping',c.label)
    hud()
  }
})
function network(){
  const c=lobby.connection
  return c?.room?.stage==='live'||c?.room?.stage==='over'?c:undefined
}
let trial:{kit:number,actor:import('./athlete.ts').Athlete,done:()=>void}|undefined
let practiceIntro=0
function begin(wall=false){
  if(lobby.connection)return
  const kit=trial?.kit??club.card.kit,ice=isRime(kit)
  if(trial)arena.wearTrial(trial.actor)
  else dress(kit,ice?ONYX:RIME)
  clear();state=wall?wallPractice(ice,isMulk(kit)):fresh(ice,!ice);state.players[0].mulk=isMulk(kit)
  state.players[0].ozen=isOzen(kit)
  practiceIntro=wall?0:3.5
  bot=new Bot(Date.now()>>>0,difficulty)
  carry=elapsed=noticeUntil=0;arena.reset();feedback.reset();screen='match';refresh()
}
function refresh(){
  mixMusic()
  if(!intro()){menuDrawn=false;stillKey=''}
  meter.reset();fpsUI()
  stage.dataset.screen=screen
  const wasHome=stage.classList.contains('cover')
  stage.classList.toggle('cover',intro())
  if(wasHome!==intro()&&meter.level>0)onSize?.()
  $('home').hidden=!intro()
  $('home').inert=screen!=='title'
  $('earned').hidden=screen!=='end'
  $('ratingResult').hidden=true
  $('wordmark').hidden=!intro()
  $('hud').hidden=screen==='end'||intro()
  stage.classList.remove('solo')
  places.hidden=true
  panel.classList.toggle('result',screen==='end')
  panel.classList.toggle('won',state.winner===0)
  const net=network()
  const wall=!!state.wall&&!intro()&&!net
  stage.classList.toggle('wall',wall)
  $('wallCount').hidden=!wall
  $('scores').hidden=sub.hidden=wall
  put('rival',net?'RIVAL':'CPU · '+bot.difficulty.toUpperCase())
  $('ping').hidden=!net||!active()
  $('pause').classList.toggle('live',!!net)
  $('pause').setAttribute('aria-label',net?'Leave match':'Pause')
  $('pause').querySelector('path')!.setAttribute('d',net?'M6 6L26 26M26 6L6 26':'M10 4V28M22 4V28')
  if(active())put('fps','– FPS')
  $('resume').hidden=false
  const prefs=screen==='settings'
  panel.hidden=!prefs&&screen!=='help'&&screen!=='pause'&&screen!=='end'
  $('settings').hidden=!intro()
  $('mute').hidden=!active()||typeof AudioContext==='undefined'
  $('preferences').hidden=!prefs
  $('adjust').hidden=screen!=='pause'
  $('startBlock').hidden=!intro()
  $('hud').inert=!active()
  $('pause').hidden=!active()
  $('rules').hidden=screen!=='help'
  $('guide').hidden=screen!=='pause'
  $('tourLink').hidden=screen!=='help'||back!=='title'
  $('leave').hidden=screen==='help'||prefs
  $('restart').hidden=screen!=='pause'
  put('leave',trial?'BACK TO SHOP':'EXIT')
  $('practiceOnline').hidden=!!trial||!!net||(screen!=='pause'&&screen!=='end')
  $('summary').hidden=screen!=='end'
  if(prefs){
    put('heading','Settings');put('kicker','');put('resume','DONE')
  }
  if(screen==='help'){
    put('heading','How to play');put('kicker','REFLECT');put('resume','GOT IT')
  }
  if(screen==='pause'){
    put('heading','Paused');put('kicker',state.wall?'WALL DRILL  /  '+state.wall.returns+' RETURNS':'You  '+state.score[0]+'   •   '+state.score[1]+'  CPU · '+bot.difficulty.toUpperCase());put('resume','RESUME')
  }
  if(screen==='end'){
    put('heading',state.winner===0?'Victory':'Defeat')
    put('kicker',net?(net.room?.pool==='ranked'?'RANKED 1V1':net.room?.pool?'CASUAL 1V1':'CUSTOM 1V1'):'TRAINING')
    put('finalMine',String(state.score[0]))
    put('finalTheirs',String(state.score[1]))
    put('finalRival',net?'RIVAL':'CPU')
    put('finalRally',String(state.best))
    put('finalPerfect',String(state.perfects[0]))
    put('summary','')
    put('earned',net?.room?.sharedProfile?'SAME PROFILE · NO XP':'+'+reward(net?'online':'practice',state.winner===0)+' XP')
    const game=net?.room
    if(game?.ratings&&game.delta){
      const delta=game.delta[game.side],rating=game.ratings[game.side]+delta
      $('ratingResult').hidden=false
      const after=standing(rating),before=standing(rating-delta)
      const change=after.index>before.index?'PROMOTED · ':after.index<before.index?'DEMOTED · ':''
      const badge=document.createElement('span')
      badge.className='rankIcon';badge.dataset.rank=after.rank.name
      const line=document.createElement('div')
      line.textContent=rating+' ELO ('+(delta>0?'+':'')+delta+') · '+(after.next?after.percent+'% to '+after.next.title:'Top rank')
      $('ratingResult').replaceChildren(badge,change+after.title.toUpperCase(),line)
      $('ratingResult').classList.toggle('rankChange',!!change)
      if(game.forfeit)put('summary',state.winner===0?'Rival forfeited':'You forfeited')
    }
    put('resume',game?.pool?'NEXT MATCH':'REMATCH')
  }
  hud()
}
function pause(){
  if(network()){clear();sendTouch();return}
  if(active()){screen='pause';clear();feedback.silence();refresh()}
}
function training(){
  if(lobby.connection)return
  const prior=screen
  screen='title';refresh()
  club.choose('TRAINING',pickDrill,()=>{screen=prior;refresh()})
}
$('play').onclick=training
$('pause').onclick=()=>{if(network()){clear();lobby.leave()}else pause()}
$('guide').onclick=()=>{
  back=screen==='title'?'title':'pause';screen='help';clear();refresh()
}
paintPads=layoutEditor(stage,settings,()=>{stickBounds=undefined;refresh()})
const duelIntro=$('duelIntro')
const groups:Record<"screen"|"pads"|"sound",string[]>={screen:["showFps","shake"],pads:["lefty","large"],sound:["music","effects","buzz"]}
function settingsPage(group:keyof typeof groups){
  $('editLayout').hidden=group!=='pads'
  $('mixLevel').hidden=group!=='sound'
  for(const id of names)$(id).hidden=!groups[group].includes(id)
  for(const b of document.querySelectorAll<HTMLButtonElement>('#prefTabs button'))b.setAttribute('aria-pressed',String(b.dataset.group===group))
  put('settingHint',group==='pads'?'Drag each control and adjust its size and opacity.':tips[groups[group][0] as keyof typeof settings])
}
for(const b of document.querySelectorAll<HTMLButtonElement>('#prefTabs button'))b.onclick=()=>settingsPage(b.dataset.group as keyof typeof groups)
$('settings').onclick=$('adjust').onclick=()=>{
  settingsPage('screen')
  back=screen==='title'?'title':'pause';screen='settings';clear();refresh()
}
$('restart').onclick=()=>state.wall?begin(true):training()
$('resume').onclick=()=>{
  if(screen==='end'){
    const c=network()
    if(c?.room?.pool){lobby.next();return}
    if(c){c.action('again');put('resume','WAITING…')}else training()
    return
  }
  screen=(screen==='help'||screen==='settings')?back:'match';clear();refresh()
}
$('leave').onclick=()=>lobby.exit()
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){feedback.silence();pause()}else {startTheme();lobby.connection?.wake()}
  mixMusic()
})
window.addEventListener('blur',pause)
$('full').hidden=!document.fullscreenEnabled
$('full').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
    resize()
  }catch{$('full').hidden=true}
}
function notice(s:string,style:string,duration:number){
  noticeText=s;noticeClass=style;noticeUntil=elapsed+duration
}
function respond(e:Signal){
  if(state.wall&&e.kind==='hit'&&e.side===0&&state.wall.best>wallRecord){
    wallRecord=state.wall.best
    try{localStorage.setItem('reflect.wallBest',String(wallRecord))}catch{}
  }
  feedback.event(e,state)
  if(e.kind==='serve'||e.kind==='hit'){
    noticeUntil=0
    if(e.falseReflection)notice('FALSE REFLECTION',e.side===0?'clean':'counter',.28)
    else if(e.boosted)notice('OVERDRIVE  '+drivePower,e.side===0?'clean':'counter',.34)
    else if(e.kind==='hit'&&e.perfect)notice(e.side===0?'PERFECT!':network()?'RIVAL PERFECT':'CPU PERFECT',e.side===0?'clean':'counter',.28)
  }
  if(e.kind==='miss'&&e.side===0)notice('TOO EARLY','bad',.33)
}
// Reuse the same text nodes throughout play. A return changes several
// labels together, including the tally, target and cooldown.
function label(id:string){
  const el=$(id),text=document.createTextNode(el.textContent||'')
  el.replaceChildren(text)
  return (s:string)=>{if(text.data!==s)text.data=s}
}
function cooldown(el:HTMLElement,cost:number){
  let shown=-1
  return (left:number,total=cost)=>{
    const tenths=Math.ceil(left*DT*10)
    if(tenths===shown)return
    shown=tenths
    el.classList.toggle('spent',left>0)
    if(left>0){
      el.style.setProperty('--remain',Math.round(left/total*100)+'%')
      el.dataset.cd=(tenths/10).toFixed(1)
    }
  }
}
const reflect=$('reflect'),sub=$('sub'),note=$('notice'),statusLabel=$('status')
const reflectCD=cooldown(reflect,SWING_CD),dashCD=cooldown($('dash'),DASH_CD)
const drivePower=OVERDRIVE+'×'
const drive=$('drive'),driveCD=cooldown(drive,DRIVE_CD),driveText=label('driveLabel')
const driveValue=drive.querySelector('b')!
let lastDrive='',lastValue=drivePower
const showUs=label('us'),showThem=label('them'),tally=label('sub')
const banner=label('noticeLabel'),action=label('actionLabel')
let lastNotice='',lastStatus='',lastCue=-1,lastTier='',lastFinal=false
function hud(){
  const m=state,b=m.ball,p=m.players[0],d=distance(p,b)
  const net=network(),room=net?.room
  const waiting=!!net&&(net.stalled||!!room?.paused||net.countdown>0)
  const reveal=active()&&!!room?.place&&!!net&&!room.paused&&!net.stalled&&room.start>net.now
  const remaining=room&&net?room.start-net.now:0
  const vs=active()&&!m.wall&&(net?reveal&&remaining<=3900&&remaining>400&&m.tick===0&&$('voteReveal').hidden:practiceIntro>0&&m.phase==='ready'&&m.score[0]+m.score[1]===0)
  if(duelIntro.hidden===vs){
    duelIntro.hidden=!vs
    if(vs){
      const local=room?.side??0,rival=1-local
      const me=room?.cards?.[local]??{...club.card,appearance:perks.appearance,badge:perks.badge}
      const other=room?.cards?.[rival]??{name:net?'Rival':'CPU',kit:isRime(me.kit)?ONYX:RIME}
      const key=readArena($('backdrop').dataset.place)
      duelIntro.style.setProperty('--view','var(--'+({ridge:'art-ridge',volt:'art-volt',moon:'art-skybreak',orbit:'space',blackout:'forge',frost:'icefield'})[key]+')')
      matchup(duelIntro,arenaNames[key],room?.pool|| (net?'Custom':'Training'),[me,other],[room?.ratings?.[local],room?.ratings?.[rival]],net?'':difficulty)
    }
  }
  if(mapResult.hidden===reveal)mapResult.hidden=!reveal
  const pendingPoint=!!room&&m.phase==='point'&&room.base.m.phase!=='point'
  if(m.wall){put('returns',String(m.wall.returns));put('wallBest',String(wallRecord))}
  const theirs=m.wall?'WALL':net?'RIVAL':'CPU'
  const live=m.phase==='rally',incoming=live&&b.to===0&&!b.turnIn
  const approaching=(b.x-p.x)*(b.vx-p.vx)+(b.h-p.h-112)*(b.vy-p.vy)<0
  const lit=!(p.mulk&&p.armed)&&incoming&&!b.ice&&!p.cd&&(d<=REACH || (approaching && d<=REACH+b.speed*.115))
  const perfect=!(p.mulk&&p.armed)&&live&&!b.turnIn&&!b.ice&&inRange(p,b)&&d<=138
  const cue=(lit?1:0)+(perfect&&!p.cd?2:0)
  if(cue!==lastCue){
    reflect.classList.toggle('ready',lit);reflect.classList.toggle('perfect',perfect&&!p.cd)
    lastCue=cue
  }
  reflectCD(p.cd);dashCD(p.dashCd);driveCD(p.driveCd||0,p.rime?ICE_CD:DRIVE_CD)
  const outgoing=live&&m.rally>0&&b.to===1
  const armed=p.rime?outgoing&&!!b.ice:!!p.armed&&(live||m.phase==='ready')
  const driveState=p.mulk?(p.shieldLeft?'RETURNS':armed?'GUARDING':'SHIELD'):p.driveCd?'CHARGING':p.rime?(armed?'RELEASE':outgoing?'FREEZE':'ICE LOCK'):armed?'ARMED':p.ozen?'FALSE REFLECT':'OVERDRIVE'
  const key=(p.mulk?'shield'+p.shieldLeft:p.ozen?'falseReflection':p.rime?'ice':'power')+driveState
  if(key!==lastDrive){
    lastDrive=key
    driveText(driveState)
    drive.classList.toggle('falseReflection',!!p.ozen)
    drive.classList.toggle('shield',!!p.mulk)
    drive.classList.toggle('blockedShield',!!p.shieldLeft)
    drive.classList.toggle('ice',!!p.rime)
    drive.classList.toggle('blocked',!!p.rime&&!outgoing)
    drive.classList.toggle('armed',armed)
    drive.setAttribute('aria-pressed',String(armed))
    drive.setAttribute('aria-label',p.ozen?'False Reflection, '+driveState:p.mulk?(p.shieldLeft?p.shieldLeft+' returns until shield ready':armed?'Shield deployed':'Deploy shield'):p.rime?(armed?'Release frozen ball':p.driveCd?'Ice Lock recharging':outgoing?'Freeze ball':'Ice Lock, return the ball first'):
      'Overdrive, '+(armed?'armed':p.driveCd?'recharging':'ready')+', '+drivePower+' next reflection')
  }
  const value=p.ozen?'↶':p.mulk?(p.shieldLeft?String(p.shieldLeft):''):armed&&p.rime?(Math.ceil(b.ice/12)/10).toFixed(1):drivePower
  if(value!==lastValue){driveValue.textContent=value;lastValue=value}
  const confirmed=room?room.base.m:m
  const us=room?.side??0
  showUs(String(confirmed.score[us]))
  showThem(String(confirmed.score[1-us]))
  const final=finalRally(confirmed)
  const matchPoint=confirmed.winner===null&&(confirmed.score[0]===4||confirmed.score[1]===4)
  if(active()&&!waiting&&final)feedback.ready(m)
  if(lastFinal!==final){stage.classList.toggle('decider',final);lastFinal=final}
  const returning=live&&m.rally>0
  const heat=returning?intensity(m):0
  const tier=returning?heat>=.73?'3':heat>=.34?'2':'1':'0'
  if(lastTier!==tier){sub.dataset.heat=tier;lastTier=tier}
  tally(returning?'RALLY  '+m.rally:final?'NEXT POINT WINS':matchPoint?'MATCH POINT':'FIRST TO 5')
  let text='',style=''
  if(!intro()&&screen!=='end'){
    if(waiting&&net&&room){
      style='online'
      text=net.stalled?'RECONNECTING…':room.paused?'RIVAL RECONNECTING…':String(net.countdown)
    }else if(pendingPoint){
      text=''
    }else if(m.wall&&m.phase==='point'){
      text=m.wall.returns+' RETURN'+(m.wall.returns===1?'':'S')
    }else if(m.phase==='point'){
      const us=b.to===1
      text=us?'YOUR POINT':theirs+' POINT';style=us?'good':'bad'
    }else if(m.phase==='ready'){
      text=m.timer<=39?'GO!':final?'SUDDEN DEATH':'READY?'
      if(final)style=m.timer>39?'lastServe':'lastGo'
    }else if(elapsed<noticeUntil){text=noticeText;style=noticeClass}
  }
  if(text+style!==lastNotice){
    lastNotice=text+style
    if(note.hidden===!!text)note.hidden=!text
    if(note.className!==style)note.className=style
    banner(text)
  }
  const speed=live&&!b.ice?b.speed:0
  const main=!intro()&&screen!=='end'?(speed/UNIT_SPEED).toFixed(1)+'×':''
  if(lastStatus!==main){
    lastStatus=main
    statusLabel.hidden=!main
    action(main)
  }
}
declare const MULK_SHEET:string,OZEN_SHEET:string
class Court extends Phaser.Scene{
  preload(){
    this.load.image('onyx','/onyx.webp')
    sheets().forEach((src,i)=>this.load.image('mythic'+i,src))
    this.load.image('ozen',OZEN_SHEET)
    this.load.image('mulk',MULK_SHEET)
    this.load.image('rime','/rime.webp')
    this.load.on('loaderror',()=>{put('bootState','Fighter download failed. Tap Retry.')})
  }
  create(){
    if(!this.textures.exists('ozen')||!this.textures.exists('mulk')||!this.textures.exists('onyx')||!this.textures.exists('rime'))return
    ensureSize()
    put('bootState','Opening lobby…')
    const art=(n:string)=>this.textures.get(n).getSourceImage() as HTMLImageElement
    const drift=spaceRally($('highSky'),ice=>feedback.returnSound(ice))
    registerMythics(art)
    arena=new Arena(art('onyx'),$('backdrop'),art('rime'),art('mulk'),art('ozen'))
    this.textures.remove('ozen');this.textures.remove('mulk');this.textures.remove('onyx');this.textures.remove('rime')
    let detail=-1
    onSize=()=>{
      stillKey=''
      detail=intro()?0:meter.level
      arena.liveScenery=!reducedMotion.matches
      arena.steadyCamera=true
      arena.shake=settings.shake&&!calm()
      arena.cachedDetails=detail>0
      stage.classList.toggle('fixed',arena.steadyCamera)
      const size=resolution(viewW,viewH)
      if(size.width!==this.game.canvas.width||size.height!==this.game.canvas.height){
        this.scale.resize(size.width,size.height)
      }
    }
    onSize()
    const c=this.game.canvas.getContext('2d')!
    // Some embedded mobile browsers stall animation callbacks even when
    // visible. Keep updating only the active, foreground court until the
    // native cadence recovers. A background tab never starts this timer loop.
    let nativeAt=performance.now(),lastDraw=nativeAt,manual=false,rescue=false
    const check=()=>{
      const now=performance.now()
      const animateHome=((screen==='title'&&club.tab==='play'&&(onlinePanel.hidden||onlinePanel.dataset.ui==='choose'))||menuVisible()||!tourBand.hidden)&&!reducedMotion.matches
      if((!active()&&screen!=='end'&&!animateHome)||document.hidden||!this.game.loop.running)rescue=false
      else if(now-nativeAt>125)rescue=true
      if(rescue){
        const interval=1000/60
        if(now-lastDraw>=interval-1.7){
          manual=true
          try{this.game.loop.tick()}finally{manual=false}
        }
        window.setTimeout(check,Math.max(2,Math.ceil(interval-(performance.now()-lastDraw))))
      }else window.setTimeout(check,active()?60:250)
    }
    let tourAt=performance.now()
    document.addEventListener('visibilitychange',()=>{
      tourAt=nativeAt=lastDraw=performance.now()
      rescue=false
      meter.resume()
    })
    window.setTimeout(check,320)
    this.events.on('render',()=>{
      lastDraw=performance.now()
      if(!manual){
        if(lastDraw-nativeAt<88)rescue=false
        nativeAt=lastDraw
      }
      // Use the same animation-frame timestamp as the fixed-step accumulator.
      // A busy callback should not shorten the following stride or camera pan.
      const now=this.game.loop.now
      const delta=Math.min(.05,Math.max(0,this.game.loop.delta)*.001)
      if(!document.hidden&&screen==='title'&&tour&&!tourBand.hidden){
        showTour((lastDraw-tourAt)*.001)
        tourAt=lastDraw
      }
      if(!document.hidden&&screen==='title'&&$('shopView').hidden&&club.tab==='play'&&(onlinePanel.hidden||onlinePanel.dataset.ui==='choose')&&places.hidden){
        drift(lastDraw,reducedMotion.matches,!nameDialog.open&&$('accessShade').hidden,viewW,viewH)
      }else if(!document.hidden&&menuVisible()){
        previewCourt(c,delta)
      }else if(active()||screen==='end'){
        // Adjust effects between impacts, keeping the backing resolution fixed.
        if(detail!==meter.level&&!arena.inImpact&&(meter.level>detail||state.phase!=='rally'))onSize?.()
        arena.draw(c,network()&&active()?courtView.current:state,delta,viewW,viewH,clamp(carry/DT,0,1))
        if(active()&&meter.frame(now)&&settings.showFps)put('fps',meter.fps+' FPS')
      }
    })
    refresh();$('load').hidden=true; $('startup').remove()
    if(tour){
      tourAt=performance.now()
      stage.classList.add('tour')
      tourBand.hidden=false
      topBar.inert=home.inert=true
      showTour(0)
    }else lobby.resume()
  }
  update(time:number,delta:number){
    if(!arena||!active())return
    const net=network()
    if(net){
      if(net.stalled||net.room?.paused||net.countdown>0){
        inputs.reflect=inputs.jump=inputs.dash=inputs.drive=false
        hud();return
      }
      const target=net.clock
      const pending=net.game.pending.length
      const score=net.room!.base.m.score
      let budget=14
      while(state.tick<Math.floor(target)&&state.phase!=='over'&&budget-->0){
        arena.beforeTick(courtView.current)
        const controls=net.game.frame(inputs)
        state=net.game.match
        elapsed=state.tick*DT
        const events=courtView.sample(state,score[0]+score[1],controls)
        arena.tick(courtView.current,events)
        events.forEach(respond)
      }
      if(net.game.pending.length>pending)net.changed()
      carry=clamp(target-state.tick,0,1)*DT
      hud();return
    }
    if(practiceIntro>0){practiceIntro=Math.max(0,practiceIntro-delta/1000);inputs=idle();hud();return}
    carry+=Math.min(.1,Math.max(0,delta/1000))
    while(carry>=DT){
      carry-=DT;elapsed+=DT
      arena.beforeTick(state)
      const frozen=state.freeze>0
      const events=step(state,[inputs,state.wall?noOpponent:bot.input(state)])
      if(!frozen)inputs.reflect=inputs.dash=inputs.jump=inputs.drive=false
      arena.tick(state,events)
      events.forEach(respond)
      if(state.phase==='over'){
        club.finish({id:crypto.randomUUID(),mode:'practice',played:Date.now(),rival:'CPU',
          place:$('backdrop').dataset.place as Place,scored:state.score[0],conceded:state.score[1],
          best:state.best,perfects:state.perfects[0]})
        screen='end';clear();refresh();return
      }
    }
    hud()
  }
}
function startCourt(){
if(!sizedW||!sizedH){
  ensureSize()
  if(!sizedW||!sizedH){put('bootState','Waiting for display…');setTimeout(startCourt,100);return}
}
put('bootState','Loading fighters…')
new Phaser.Game({
  type:Phaser.CANVAS,parent:'court',width:1920,height:1080,transparent:true,
  scale:{mode:Phaser.Scale.NONE},render:{antialias:true,clearBeforeRender:false},
  input:{keyboard:false,mouse:false,touch:false,gamepad:false},banner:false,
  audio:{noAudio:true},scene:Court,fps:COURT_FPS
})
}
startCourt()
import {shop} from './shop.ts'
$('shopOpen').onclick=()=>{
 const view=$('shopView')
 view.hidden=false
 shop(view,()=>{view.hidden=true;view.replaceChildren();$('shopOpen').focus()},(kit,actor,done)=>{
   if(lobby.connection||screen!=='title'){done();return}
   trial={kit,actor,done}
   begin(true)
 })
 view.querySelector('button')!.focus({preventScroll:true})
}
