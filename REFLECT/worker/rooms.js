import {arenaKey,readArena} from '../src/worlds.ts'
import {isRime,isMulk,isOzen} from '../src/kit.ts'
import {snapshot,replay,places} from '../src/timeline.ts'
import {HZ,clamp} from '../src/match.ts'
import {playerCard} from '../src/career.ts'
import {saveDuel,finishPublic} from './players.js'

const WINDOW=72, GRACE=2600, DROP=18000, TTL=10*60*1000
const validKey=k=>typeof k==='string'&&/^[a-f0-9]{32}$/.test(k)
const seatKey=()=>crypto.randomUUID().replaceAll('-','')
const tick=(g,now)=>Math.max(0,Math.floor((now-g.start)*HZ/1000))
const issue=(status,error)=>({status,body:{error}})
const round=(epoch=0)=>({
  epoch,stage:epoch?'live':'lobby',ready:[false,false],again:[false,false],
  samples:[0,0],through:[0,0],start:0,resumeAt:0,paused:0,away:-1,base:snapshot(),commands:[[],[]],ack:[0,0]
})
export function publicGame(first,second,now){
  const pool=first.pool
  return {...round(),pool,stage:'vote',votes:[null,null],deadline:now+30000,fast:false,
    seen:[now,now],members:[first.account,second.account],
    cards:[JSON.parse(first.card),JSON.parse(second.card)],
    ratings:pool==='ranked'?[first.elo,second.elo]:undefined}
}
function answer(code,side,g,now,paired){
  const {members,receipt,seen,opt,signals,connected,through,cursor,queue,samples,...safe}=g
  if(g.fast&&signals?.[1-side])safe.signal=signals[1-side]
  return {status:200,body:{...safe,code,side,now,paired}}
}
function validate(list){
  return Array.isArray(list)&&list.length<=48&&list.every(c=>Array.isArray(c)&&c.length===5&&
    c.every(Number.isSafeInteger)&&c[0]>0&&c[0]<=1e8&&c[1]>0&&c[1]<=1e8&&
    Math.abs(c[2])<=20&&Math.abs(c[3])<=1&&c[4]>=0&&c[4]<=15)
}
function seal(g,now){
  const wall=tick(g,now)
  const end=Math.min(wall,Math.max(wall-(g.through?WINDOW:48),Math.min(...(g.through??[0,0]))))
  if(end<=g.base.m.tick)return
  replay(g.base,g.commands,end)
  for(let i=0;i<2;i++)g.commands[i]=g.commands[i].filter(c=>c[1]>g.base.m.tick)
  if(g.base.m.phase==='over')g.stage='over'
}
function disconnect(g,side,voidGame=false){
  if(g.pool==='ranked'&&g.stage==='live'&&!voidGame){
    const m=g.base.m
    m.winner=1-side;m.score[m.winner]=5;m.phase='over'
    g.stage='over';g.forfeit=true;g.paused=0
    return
  }
  g.stage='left';g.left=side;g.paused=0;delete g.signals
}
function advance(g,side,data,now,paired){
  const {op,epoch,commands=[]}=data
  let dirty=false
  if(g.stage==='left'||g.pool&&g.stage==='over')return false
  if(g.pool&&g.stage==='vote'&&(now>=g.deadline||op==='cancel')){
    disconnect(g,side);g.expired=now>=g.deadline;return true
  }
  if(op==='cancel')return false
  if(op==='leave'){disconnect(g,side);return true}
  const last=g.seen[side],oldest=Math.min(...g.seen),newest=Math.max(...g.seen)
  if(now-last>=(g.stage==='live'?700:3000)||op==='ready'||op==='again'||op==='vote'){g.seen[side]=now;dirty=true}
  if(g.fast&&g.signals&&epoch===g.epoch&&(g.stage==='vote'||g.stage==='live')){
    if(data.connected===true&&!g.connected[side]){g.connected[side]=true;dirty=true}
    if(g.connected.every(Boolean)||(g.stage==='live'&&now>g.start+12000)){
      delete g.signals;dirty=true
    }else if(typeof data.signal==='string'&&data.signal.length<=3400&&
      data.signal.startsWith('v=0')&&data.signal.includes('m=application ')&&
      !/m=(audio|video) /.test(data.signal)&&g.signals[side]!==data.signal){
      g.signals[side]=data.signal;dirty=true
    }
  }
  if(g.stage==='live'){
    // Pick one bounded crossing budget for both seats before a serve.
    // Never change the rules of a ball that is already in flight.
    if(g.samples&&epoch===g.epoch&&op==='sync'&&Number.isSafeInteger(data.pace)&&data.pace>0){
      const sample=clamp(Math.round(data.pace/10)*10,10,420)
      if(g.samples[side]!==sample){g.samples[side]=sample;dirty=true}
      const m=g.base.m
      if(g.samples.every(Boolean)&&m.phase==='ready'&&m.timer>55){
        const latency=Math.max(...g.samples)
        if(m.latency!==latency){m.latency=latency;dirty=true}
      }
    }
    // Stop the shared clock for both players on a dropped connection. Even
    // if both phones sleep, the server never simulates a long unattended match.
    const stale=g.seen[0]<g.seen[1]?0:1
    if(now-oldest>DROP){
      disconnect(g,now-last>DROP?side:stale,now-newest>DROP);return true
    }
    if(!g.paused&&now-oldest>GRACE){
      g.paused=Math.max(g.start,oldest+GRACE);g.away=now-last>GRACE?side:stale;dirty=true
    }
    if(g.paused&&now-Math.min(...g.seen)<1400){
      g.resumeAt=now+1500
      g.start+=g.resumeAt-g.paused
      g.paused=0;g.away=-1
      for(const f of g.base.held)f.move=f.aim=0
      const heldTick=tick(g,now+1500)
      for(let i=0;i<2;i++){
        const list=g.commands[i]
        if(list.length)list.push([g.ack[i],heldTick+1,0,0,0])
      }
      dirty=true
    }
    const wall=tick(g,g.paused||now)
    if(!g.paused&&now>=g.resumeAt&&epoch===g.epoch&&op==='sync'&&wall>0){
      const list=g.commands[side]
      const committed=g.through?.[side]??0
      for(const c of commands){
        if(c[0]<=g.ack[side])continue
        if(c[0]!==g.ack[side]+1)break
        g.ack[side]=c[0];dirty=true
        if(c[1]<=Math.max(committed,g.base.m.tick)||c[1]<wall-(g.through?WINDOW:48)||c[1]>wall+18)continue
        const at=clamp(c[1],Math.max(g.base.m.tick+1,list.at(-1)?.[1]||1),wall+18)
        const tail=list.at(-1)
        if(tail&&tail[1]===at){
          tail[0]=c[0];tail[2]=c[2];tail[3]=c[3];tail[4]|=c[4]
        }else list.push([c[0],at,c[2],c[3],c[4]])
      }
      // Both players can finalize a tick as soon as they account for all inputs.
      if(g.through&&Number.isSafeInteger(data.through)&&data.through>committed&&
        data.through<=wall+18&&(!commands.length||commands.at(-1)[0]<=g.ack[side])&&
        (dirty||data.through-committed>=32)){
        g.through[side]=Math.min(wall,data.through);dirty=true
      }
    }
    const prior=g.base.m.tick
    seal(g,g.paused||now)
    if(g.stage==='over')delete g.signals
    if(g.stage==='over'||g.base.m.tick-prior>=96)dirty=true
  }
  if((g.stage==='lobby'||g.stage==='vote'||g.stage==='over')&&paired&&now-oldest>90000){disconnect(g,now-last>90000?side:1-side);return true}
  if(op==='ready'&&paired&&g.stage==='lobby'){
    g.opt??=[false,false]
    if(!g.ready[side])g.opt[side]=data.direct===true
    g.ready[side]=true;dirty=true
  }
  if(op==='again'&&g.stage==='over'&&epoch===g.epoch){
    g.again[side]=true;dirty=true
  }
  if(now-Math.min(...g.seen)<12000&&
    ((g.stage==='lobby'&&g.ready.every(Boolean))||(g.stage==='over'&&g.again.every(Boolean)))){
    // Both seats consented. No game clock runs while the players choose.
    if(g.stage==='lobby'){
      g.fast=!!g.opt?.every(Boolean)
      // Only signal after both players explicitly chose Direct.
      if(g.fast){g.signals=[null,null];g.connected=[false,false]}
    }
    g.stage='vote';g.votes=[null,null];delete g.place
    dirty=true
  }
  // The ballot belongs to the epoch that just ended (zero for a new room).
  // The revision check commits both the last vote and the draw atomically.
  if(g.stage==='vote'&&op==='vote'&&epoch===g.epoch&&!g.votes[side]){
    g.votes[side]=data.place;dirty=true
  }
  if(g.stage==='vote'&&g.votes.every(Boolean)&&now-Math.min(...g.seen)<12000){
    const [first,second]=g.votes
    g.place=first===second?first:g.votes[crypto.getRandomValues(new Uint8Array(1))[0]&1]
    g.matchId=crypto.randomUUID()
    Object.assign(g,round(g.epoch+1))
    for(const p of g.base.m.players){
      const kit=g.cards?.[p.side]?.kit
      p.rime=isRime(kit);p.mulk=isMulk(kit);p.ozen=isOzen(kit)
    }
    g.start=now+5000;g.seen=[g.start,g.start]
    if(g.pool)delete g.deadline
    if(g.pool?crypto.getRandomValues(new Uint8Array(1))[0]&1:g.epoch%2===0){g.base.m.serve=1;g.base.m.ball.to=1}
    dirty=true
  }
  return dirty
}

// A journal entry is appended in one atomic query. Concurrent players no
// longer have to read, fight over and retry the same room snapshot on every
// touch. Only the server assigns the seat and time and runs the simulation.
const APPEND=`UPDATE rooms
  SET session=json_insert(json_insert(session,'$.queue',json('[]')),
    '$.queue[#]',json_object('seat',CASE WHEN owner=? THEN 0 ELSE 1 END,'at',?,'data',json(?))),
    revision=revision+1
  WHERE code=? AND (owner=? OR guest=?) AND guest IS NOT NULL AND expires>?
    AND json_extract(session,'$.stage')='live'
    AND json_extract(session,'$.epoch')=?
    AND (code NOT LIKE 'm%' OR json_extract(session,CASE WHEN owner=? THEN '$.members[0]' ELSE '$.members[1]' END) IS ?)
    AND coalesce(json_array_length(session,'$.queue'),0)<56
  RETURNING revision,session`
function materialize(g){
  if(g.place)g.place=readArena(g.place)
  if(g.votes&&g.stage==='vote')for(const i of [0,1])if(g.votes[i])g.votes[i]=readArena(g.votes[i])
  const queue=g.queue
  delete g.queue
  if(!queue)return
  for(const {seat,at,data} of queue){
    g.cursor=Math.max(at,g.cursor||0)
    advance(g,seat,data,g.cursor,true)
  }
}
async function append(DB,code,key,data,clock,account,ctx){
  const at=clock(),epoch=data.epoch
  const batch={op:'sync',epoch,commands:data.commands??[],
    through:Number.isSafeInteger(data.through)?data.through:0}
  if(data.connected===true)batch.connected=true
  if(Number.isSafeInteger(data.pace)&&data.pace>0)batch.pace=clamp(data.pace,1,420)
  const row=await DB.prepare(APPEND).bind(key,at,JSON.stringify(batch),code,key,key,at,epoch,key,account).first()
  if(!row)return
  const g=JSON.parse(row.session),size=g.queue.length,side=g.queue[size-1].seat
  const wasPaused=g.paused,hadSignals=!!g.signals
  materialize(g)
  const now=Math.max(g.cursor,at)
  if(g.pool&&(g.stage==='over'||g.stage==='left')){
    if(await finishPublic(DB,code,row.revision,g,now))return answer(code,side,g,now,true)
    return
  }
  if(g.stage==='over')await saveDuel(DB,g,now)
  // Fold the queue periodically. If another append wins, the original batch
  // is already durable. That writer can fold all the entries together.
  if(size>=20||g.stage!=='live'||wasPaused!==g.paused||(hadSignals&&!g.signals)){
    const fold=DB.prepare('UPDATE rooms SET session=?,expires=?,revision=revision+1 WHERE code=? AND revision=? AND (owner=? OR guest=?)')
      .bind(JSON.stringify(g),now+(g.stage==='left'?30000:TTL),code,row.revision,key,key).run()
    // The input is durable. Only defer routine compaction. A racing append
    // invalidates the revision, so the newer writer retains the full queue.
    if(ctx?.waitUntil&&g.stage==='live'&&wasPaused===g.paused&&hadSignals===!!g.signals&&size<45)ctx.waitUntil(fold)
    else await fold
  }
  return answer(code,side,g,now,true)
}

export async function room(DB,data,clock=Date.now,account=null,marks={},ctx=null){
  if(!data||!['create','join','ready','vote','sync','again','leave','cancel'].includes(data.op)||!validate(data.commands??[]))
    return issue(400,'Invalid request.')
  const {op,key}=data
  if(op==='vote')data={...data,place:arenaKey(data.place)}
  if(op==='vote'&&(!places.includes(data.place)||!Number.isSafeInteger(data.epoch)||data.epoch<0))
    return issue(400,'Choose a valid map.')
  if(op==='create'){
    const now=clock()
    await DB.prepare('DELETE FROM rooms WHERE code IN (SELECT code FROM rooms WHERE expires <= ? LIMIT 32)').bind(now).run()
    const g={...round(),seen:[now,now],members:[account,null],cards:[{...playerCard(data.card),...marks},playerCard()]}
    for(let i=0;i<5;i++){
      const code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000)
      const owner=seatKey()
      const result=await DB.prepare('INSERT OR IGNORE INTO rooms(code,owner,expires,session) VALUES(?,?,?,?)')
        .bind(code,owner,now+TTL,JSON.stringify(g)).run()
      if(result.meta.changes){
        const response=answer(code,0,g,now,false);response.body.key=owner;return response
      }
    }
    return issue(503,'Please try again.')
  }
  const code=data.code
  const automatic=typeof code==='string'&&/^m[a-f0-9]{32}$/.test(code)
  if(automatic&&['join','again','ready'].includes(op))return issue(409,'Start a new search.')
  if(!automatic&&op==='cancel')return issue(400,'Invalid request.')
  if(!automatic&&(typeof code!=='string'||!/^\d{6}$/.test(code)))return issue(400,'Enter a six-digit code.')
  if(!validKey(key))return issue(403,'Seat unavailable.')
  const liveSync=op==='sync'&&Number.isSafeInteger(data.epoch)&&data.epoch>0&&!data.signal
  const peek=liveSync&&data.peek===true&&!data.commands?.length
  if(liveSync&&!peek){
    try{
      const response=await append(DB,code,key,data,clock,account,ctx)
      if(response)return response
    }catch{
      // Older SQLite adapters may not support a returning mutation. If a
      // response was lost, sequence acknowledgements make the retry safe.
    }
  }
  // Optimistic revision check prevents lost updates across isolates and races
  // for the second seat. The guest brings a random retry key, never a user ID.
  for(let attempt=0;attempt<6;attempt++){
    const r=await DB.prepare('SELECT * FROM rooms WHERE code=?').bind(code).first()
    let now=clock()
    if(!r||r.expires<=now)return issue(404,'Room not found or expired.')
    const g=JSON.parse(r.session)
    const side=r.owner===key?0:1
    let dirty=false
    if(op==='join'&&side===1&&!r.guest&&g.stage==='lobby'){
      r.guest=key;g.seen[1]=now;dirty=true
      g.members??=[null,null];g.cards??=[playerCard(),playerCard()]
      g.members[1]=account;g.cards[1]={...playerCard(data.card),...marks}
      if(g.members[0]===account&&(account||data.sameDevice===true))g.sharedProfile=true
    }
    if(side===1&&r.guest!==key)return issue(op==='join'?409:403,op==='join'?'Room full or closed.':'Seat unavailable.')
    if(automatic&&(!g.pool||g.members[side]!==account))return issue(403,'Player changed. Reopen the match in the original browser.')
    const priorStage=g.stage
    materialize(g)
    now=Math.max(g.cursor||0,now)
    if(peek&&g.stage==='live'&&data.epoch===g.epoch&&!g.paused&&now-Math.min(...g.seen)<GRACE){
      seal(g,now)
      if(g.stage!=='over')return answer(code,side,g,now,true)
      delete g.signals
      dirty=true
    }
    if(op==='join'&&g.stage==='left')return issue(404,'Room closed.')
    if(op==='join'&&side===0)return issue(409,'You already host this room.')
    if(priorStage==='live'&&g.stage==='left'&&g.pool)dirty=true
    if(priorStage==='live'&&g.stage==='over'){
      await saveDuel(DB,g,now)
      dirty=true
    }
    const beforeAdvance=g.stage
    dirty=advance(g,side,data,now,Boolean(r.guest))||dirty
    if(beforeAdvance==='live'&&g.stage==='over')await saveDuel(DB,g,now)
    if(dirty){
      if(g.pool&&(g.stage==='over'||g.stage==='left')){
        if(!await finishPublic(DB,code,r.revision,g,now))continue
        return answer(code,side,g,now,true)
      }
      g.cursor=now
      const expiry=g.stage==='left'?now+30000:g.stage==='lobby'&&!r.guest?r.expires:now+TTL
      const result=await DB.prepare('UPDATE rooms SET session=?,guest=?,expires=?,revision=revision+1 WHERE code=? AND owner=? AND revision=?')
        .bind(JSON.stringify(g),r.guest??null,expiry,code,r.owner,r.revision).run()
      if(!result.meta.changes)continue
    }
    return answer(code,side,g,now,Boolean(r.guest))
  }
  return issue(503,'Reconnecting…')
}
