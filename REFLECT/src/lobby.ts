import {showVotes} from './votes.ts'
import {roomStyle} from "./style.ts"
import {Search,type SearchPanel} from './search.ts'
import type {Club} from './club.ts'
import {Connection,saved,type Room} from './online.ts'
import type {Place} from './timeline.ts'
import type {Signal} from './match.ts'
const $=(id:string)=>document.getElementById(id)!
const txt=(id:string,s:string)=>{if($(id).textContent!==s)$(id).textContent=s}
type Panel=SearchPanel|'vote'|'choose'|'custom'|'code'|'loading'|'room'|'lost'|'leave'|'off'
type Hooks={
  club:Club,
  home:()=>void,
  packet:(c:Connection,r:Room,events:Signal[],reset:boolean)=>void
}
export class Lobby{
  connection?:Connection
  private search:Search
  private mode:Panel='off'
  private shortcut:'board'|undefined
  private digits=''
  private hooks:Hooks
  private cards:HTMLButtonElement[]=[]
  private submitting?:Place
  constructor(hooks:Hooks){
    this.hooks=hooks
    this.search=new Search(hooks.club,{pick:pool=>this.pick(pool),panel:(p,msg)=>this.show(p,msg),open:(code,key)=>this.open('sync',code,key)})
    for(const poster of document.querySelectorAll<HTMLButtonElement>('#posters button')){
      const card=poster.cloneNode(true) as HTMLButtonElement
      card.removeAttribute('aria-pressed')
      card.append(document.createElement('b'))
      card.onclick=()=>{
        const c=this.connection,r=c?.room
        if(!c||r?.stage!=='vote'||r.votes?.[r.side]||this.submitting)return
        this.submitting=card.dataset.place as Place
        this.ballot(r)
        c.vote(this.submitting)
      }
      this.cards.push(card);$('ballot').append(card)
    }
    $('online').onclick=$('practiceOnline').onclick=()=>this.show('choose')
    $('custom').onclick=()=>this.show('custom')
    $('makeRoom').onclick=()=>this.pick('create')
    $('enterRoom').onclick=()=>{this.digits='';this.keys();this.show('code')}
    $('frontBoard').onclick=()=>{this.shortcut='board';this.search.standings()}
    for(const n of '1234567890'){
      const button=document.createElement('button')
      button.textContent=n;button.onclick=()=>this.enter(n)
      $('numbers').append(button)
    }
    $('erase').onclick=()=>{this.digits=this.digits.slice(0,-1);this.keys()}
    $('submitCode').onclick=()=>this.pick('join')
    window.addEventListener('keydown',e=>{
      if(this.mode!=='code'||e.ctrlKey||e.metaKey||e.altKey)return
      if(/^\d$/.test(e.key))this.enter(e.key)
      if(e.key==='Backspace')$('erase').click()
      if(e.key==='Enter'&&this.digits.length===6){e.preventDefault();$('submitCode').click()}
    })
    window.addEventListener('paste',e=>{
      if(this.mode!=='code')return
      const code=e.clipboardData?.getData('text').match(/\b\d{6}\b/)?.[0]
      if(code){this.digits=code;this.keys()}
    })
    $('copyCode').onclick=async()=>{
      const code=this.connection?.room?.code
      if(!code)return
      try{await navigator.clipboard.writeText(code);txt('copyCode','COPIED!')}
      catch{txt('copyCode','CODE '+code)}
      window.setTimeout(()=>txt('copyCode','COPY CODE'),1700)
    }
    $('shareCode').hidden=typeof navigator.share!=='function'
    $('shareCode').onclick=()=>{
      const code=this.connection?.room?.code
      if(code)void navigator.share({title:'Reflect',text:'Play me in Reflect. Join room '+code,url:location.origin+'/online'}).catch(()=>{})
    }
    for(const id of ['direct','ready'])$(id).onclick=()=>{
      this.connection?.action('ready',id==='direct')
      for(const b of ['direct','ready'])($(b) as HTMLButtonElement).disabled=true
      txt(id,'READY…')
    }
    $('stay').onclick=()=>this.show('off')
    $('goBack').onclick=()=>{
      if(this.mode===this.shortcut){
        this.search.stop()
        this.show('off')
      }
      else if(this.mode==='rank'||this.mode==='search'||this.mode==='board')this.search.back()
      else if(this.mode==='leave'&&this.connection?.room?.pool==='ranked'){
        this.connection.action('leave');this.show('loading','Saving result…')
      }
      else if(this.mode==='choose')this.show('off')
      else if(this.mode==='code')this.show('custom')
      else if(this.mode==='custom')this.show('choose')
      else if(this.mode==='lost')this.show('choose')
      else this.exit()
    }
  }
  resume(){
    const seat=saved()
    if(seat)this.open('sync',seat.code,seat.key)
    else if(new URLSearchParams(location.search).has('ranked'))this.search.rank()
    else if(location.pathname.replace(/\/$/,'')==='/online')this.show('choose')
  }
  leave(){this.show('leave')}
  private pick(mode:'casual'|'ranked'|'create'|'join'){
    this.search.stop()
    this.show('off')
    if($('home').hidden)this.hooks.home()
    const title=mode==='casual'?'CASUAL 1V1':mode==='ranked'?'RANKED 1V1':'CUSTOM'
    this.hooks.club.choose(title,()=>{
      if(mode==='create'||mode==='join')this.open(mode,mode==='join'?this.digits:'')
      else this.search.start(mode)
    },()=>this.show(mode==='create'?'custom':mode==='join'?'code':'choose'),
      mode==='casual'||mode==='ranked'?()=>this.search.stop():undefined)
  }
  next(){
    const pool=this.connection?.room?.pool
    if(!pool)return
    this.exit()
    this.pick(pool)
  }
  exit(){
    this.search.stop()
    this.connection?.close()
    this.connection=undefined
    this.show('off')
    this.hooks.home()
  }
  private enter(n:string){
    if(this.digits.length<6){this.digits+=n;this.keys()}
  }
  private keys(){
    txt('digits',this.digits.padEnd(6,'–'));txt('roomHint','')
    ;($('submitCode') as HTMLButtonElement).disabled=this.digits.length!==6
  }
  private ballot(r:Room){
    const mine=r.votes?.[r.side],other=r.votes?.[1-r.side]
    const selected=mine||this.submitting
    for(const card of this.cards)card.disabled=!!selected
    showVotes(this.cards,r,this.submitting)
    const clock=$('voteClock')
    clock.hidden=!r.deadline
    if(r.deadline){
      const left=Math.max(0,r.deadline-r.now)
      clock.querySelector('i')!.style.transform='scaleX('+Math.min(1,left/30000)+')'
      clock.querySelector('span')!.textContent=Math.ceil(left/1000)+'s'
    }
    txt('roomHint',mine?(other?'Votes locked':'Waiting for your rival…'):selected?'Sending vote…':'Tap an arena to vote')
  }
  private reveal(r:Room){
    if(!r.votes?.every(Boolean)||r.start-r.now<4100)return
    const node=$('voteReveal')
    showVotes(this.cards,r)
    const grid=$('ballot').cloneNode(true) as HTMLElement
    grid.removeAttribute('id');grid.inert=true
    const title=document.createElement('h2')
    title.textContent=r.votes[0]===r.votes[1]?'BOTH PICKED THE SAME ARENA':'SPLIT VOTE · 50/50 DRAW'
    node.replaceChildren(title,grid)
    node.hidden=false
    setTimeout(()=>{node.hidden=true;node.replaceChildren()},Math.min(1100,r.start-r.now-3900))
  }
  private show(mode:Panel,hint=''){
    // Search stays in the animated picker. Only leave it for a match or error.
    if(mode==='search')return
    if(mode==='off'&&this.mode==='off')return
    if(this.hooks.club.selection)this.hooks.club.open('play')
    if(mode!=='vote'){this.submitting=undefined;$('voteClock').hidden=true}
    if(mode==='off'||mode==='choose'||mode==='room'||mode==='vote')this.shortcut=undefined
    $('stage').classList.toggle('voting',mode==='vote')
    // Returning from a paused practice game is still possible until a room opens.
    if(mode==='room'&&this.mode!=='room'&&$('home').hidden)this.hooks.home()
    if(mode==='room'&&this.hooks.club.tab!=='play')this.hooks.club.open('play')
    $('stage').classList.toggle('rooming',mode==='room')
    this.mode=mode
    $('stage').classList.toggle('choosing',mode==='choose')
    $('home').inert=mode!=='off'
    document.querySelector('header')!.inert=mode!=='off'
    const box=$('duel')
    box.hidden=mode==='off'
    if(box.hidden)return
    box.dataset.ui=mode
    const r=this.connection?.room,paired=!!r?.paired
    txt('roomTitle',({vote:'Arena vote',choose:'Online',custom:'Custom',rank:'Ranked',board:'Leaderboard',search:'Finding a rival',loading:'Connecting…',room:paired?'Friend duel':'Room code',code:'Enter room code',lost:'Room closed',leave:'Leave match?',off:''})[mode])
    $('ballot').hidden=mode!=='vote'
    txt('roomTag',mode==='vote'?'MATCH '+(r!.epoch+1)+'  /  ONLINE 1V1':mode==='room'&&paired?'ROOM '+r?.code:'REFLECT / ONLINE 1V1')
    $('friends').hidden=mode!=='custom'
    $('roomChoices').hidden=mode!=='choose'
    $('showBoard').hidden=mode!=='choose'&&mode!=='rank'
    $('rankGate').hidden=mode!=='rank'
    $('boardPanel').hidden=mode!=='board'
    if(mode==='custom')txt('roomTag','PLAY WITH FRIENDS')
    if(mode==='choose')txt('roomTag','REFLECT  /  MATCHMAKING')
    if(mode==='board')txt('roomTag','RANKED  /  GLOBAL TOP 50')
    $('keypad').hidden=mode!=='code'
    $('roomWait').hidden=mode!=='room'
    $('door').hidden=$('shareRow').hidden=paired
    $('linkChoices').hidden=!paired
    $('stay').hidden=mode!=='leave'
    txt('goBack',mode==='room'||mode==='vote'?'LEAVE ROOM':mode==='lost'?'PLAY AGAIN':mode==='leave'?'LEAVE':mode==='loading'?'CANCEL':'BACK')
    if(mode==='vote'&&r?.pool)txt('goBack','LEAVE MATCH')
    if(mode==='leave'&&r?.pool==='ranked'){
      hint='Leaving now counts as a ranked loss and costs Elo.'
      txt('goBack','FORFEIT')
    }
    if(mode==='vote'&&r){
      txt('roomTag',r.pool?r.pool.toUpperCase()+' 1V1':'CUSTOM 1V1')
      this.ballot(r);return
    }
    if(mode==='room'&&r){
      txt('door',r.code)
      const ready=r.ready[r.side],them=r.ready[1-r.side]
      roomStyle($('localLabel'),r.cards?.[r.side]?.appearance)
      roomStyle($('foeLabel'),paired?r.cards?.[1-r.side]?.appearance:undefined)
      txt('localLabel',r.cards?.[r.side]?.name||'You')
      txt('foeLabel',paired?r.cards?.[1-r.side]?.name||'Rival':'Open slot')
      txt('localState',(r.cards?.[r.side]?.badge?'DEV · ':'')+(ready?'READY':'YOU'))
      txt('foeState',!paired?'WAITING…':(r.cards?.[1-r.side]?.badge?'DEV · ':'')+(them?'READY':'RIVAL'))
      $('localState').classList.toggle('ready',ready)
      $('foeState').classList.toggle('ready',!!them)
      const canDirect=typeof RTCPeerConnection==='function'&&!ready
      $('direct').hidden=$('privacy').hidden=!canDirect
      for(const b of ['direct','ready'])($(b) as HTMLButtonElement).disabled=ready
      txt('direct','READY · DIRECT')
      txt('ready',ready?'READY!':canDirect?'SERVER ONLY':'READY UP')
      hint=!paired?'Share this code with a friend to start your duel.':
        ready?'Waiting for your rival…':them?'Your rival is ready.':(r.cards?.[1-r.side]?.name||'Rival')+' joined. Ready up to vote.'
    }
    if(paired&&mode==='room'&&r?.sharedProfile)hint+=' Same profile, no XP or stats.'
    txt('roomHint',hint||(mode==='leave'?'The match keeps running. Leaving ends it for both players.':''))
  }
  private open(op:'create'|'join'|'sync',code='',key?:string){
    this.show('loading')
    const con=new Connection({
      update:(r,events,reset)=>{
        if(this.connection!==con)return
        if(r.stage==='vote'){this.show('vote');return}
        if(r.stage==='lobby'){this.show('room');return}
        if(reset&&r.stage==='live')this.reveal(r)
        if(this.mode!=='leave'||r.stage==='over')this.show('off')
        this.hooks.packet(con,r,events,reset)
      },
      failed:message=>{
        if(this.connection!==con)return
        if(con.room?.stage==='over'&&!$('panel').hidden){
          txt('summary','Your rival left. Match complete.')
          $('resume').hidden=true
          return
        }
        this.connection=undefined
        this.hooks.home()
        this.show(!con.room&&op==='join'?'code':!con.room&&op==='create'?'custom':'lost',message)
      }
    })
    this.connection=con
    void con.open(op,code,key,this.hooks.club.card)
  }
}
