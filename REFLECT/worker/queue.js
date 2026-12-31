import {ONYX,RIME,MULK,OZEN} from '../src/kit.ts'
import {playerCard} from '../src/career.ts'
import {range} from '../src/ladder.ts'
import {publicGame,room} from './rooms.js'

const ok=body=>({status:200,body})
const bad=(error,status=400)=>({status,body:{error}})
const key=()=>crypto.randomUUID().replaceAll('-','')
const FRESH=12000
const lookup=(db,ticket)=>db.prepare('SELECT * FROM matchmaking WHERE ticket=?').bind(ticket).first()

// Show the nickname a player took into Ranked, never a sign-in identity or
// a subsequent nickname change that has only been used in private rooms.
async function leaderboard(db,account){
  const leaders=(await db.prepare(`SELECT alias AS name,elo,rated,victories,
    rank() OVER (ORDER BY elo DESC) AS position,account=? AS mine
    FROM players WHERE rated>0 ORDER BY elo DESC,victories DESC,slot ASC LIMIT 50`)
    .bind(account).all()).results.map(r=>({...r,mine:!!r.mine}))
  const me=account?await db.prepare(`SELECT p.name,p.elo,p.rated,p.victories,
    CASE WHEN p.rated>0 THEN 1+(SELECT count(*) FROM players WHERE rated>0 AND elo>p.elo) ELSE 0 END AS position
    FROM players p WHERE account=?`).bind(account).first():null
  return ok({me,leaders})
}
async function clearOld(db,now){
  await db.batch([
    db.prepare('DELETE FROM matchmaking WHERE ticket IN (SELECT ticket FROM matchmaking WHERE code IS NULL AND seen<? LIMIT 64)').bind(now-FRESH),
    db.prepare(`DELETE FROM matchmaking WHERE code IN (SELECT code FROM rooms WHERE expires<=? LIMIT 64)
      OR ticket IN (SELECT t.ticket FROM matchmaking t LEFT JOIN rooms r ON t.code=r.code
        WHERE t.code IS NOT NULL AND r.code IS NULL LIMIT 64)`).bind(now),
    db.prepare('DELETE FROM rooms WHERE code IN (SELECT code FROM rooms WHERE expires<=? LIMIT 64)').bind(now)
  ])
}
async function pair(db,me,now){
  // Either player's wait can widen the search. Prefer the closest rating,
  // then the longest waiting player. Casual is open immediately.
  const gap=me.pool==='casual'?1e9:Math.min(1e9,range(now-me.joined))
  const rival=await db.prepare(`SELECT *,abs(elo-?) AS gap FROM matchmaking
    WHERE pool=? AND ticket<>? AND code IS NULL AND seen>=? AND (account IS NULL OR account IS NOT ?)
      AND (abs(elo-?)<=? OR joined<=? OR abs(elo-?)<=100+100*CAST((?-joined)/10000 AS INTEGER))
    ORDER BY gap,joined LIMIT 1`).bind(me.elo,me.pool,me.ticket,now-FRESH,me.account,
      me.elo,gap,now-45000,me.elo,now).first()
  if(!rival)return
  const code='m'+key(),a=key(),b=key()
  const game=publicGame(rival,me,now)
  // Insert only when BOTH tickets still qualify. The two seat assignments
  // and room creation commit together, even with simultaneous search polls.
  const create=db.prepare(`INSERT INTO rooms(code,owner,guest,expires,session)
    SELECT ?,?,?,?,? WHERE EXISTS (
      SELECT 1 FROM matchmaking a, matchmaking b
      WHERE a.ticket=? AND b.ticket=? AND a.pool=? AND b.pool=a.pool
      AND a.joined=? AND b.joined=? AND a.account IS ? AND b.account IS ?
      AND a.code IS NULL AND b.code IS NULL AND min(a.seen,b.seen)>=?)`)
    .bind(code,a,b,now+60000,JSON.stringify(game),rival.ticket,me.ticket,me.pool,
      rival.joined,me.joined,rival.account,me.account,now-FRESH)
  const assign=db.prepare(`UPDATE matchmaking SET code=?,seat=CASE WHEN ticket=? THEN ? ELSE ? END
    WHERE ticket IN (?,?) AND EXISTS (SELECT 1 FROM rooms WHERE code=?)`)
    .bind(code,rival.ticket,a,b,rival.ticket,me.ticket,code)
  await db.batch([create,assign])
}
export async function queue(db,account,data,clock=Date.now,guest=false,marks={}){
  if(data?.op==='board')return leaderboard(db,account)
  const {op,pool,ticket}=data||{},now=clock()
  if(!['start','poll','cancel'].includes(op)||typeof ticket!=='string'||!/^[a-f0-9]{32}$/.test(ticket))return bad('Invalid search.')
  if(op==='cancel'){
    // A tombstone prevents a late start packet from reviving a cancelled ticket.
    await db.prepare(`INSERT INTO matchmaking(ticket,pool,card,elo,joined,seen)
      VALUES(?,'closed','{}',0,?,?) ON CONFLICT(ticket) DO UPDATE SET pool='closed',account=NULL,seen=excluded.seen
      WHERE account IS ? AND code IS NULL`).bind(ticket,now,now,account).run()
    const found=await lookup(db,ticket)
    if(found?.account===account&&found.code){
      await room(db,{op:'cancel',code:found.code,key:found.seat},clock,account)
    }
    return ok({cancelled:true})
  }
  if(!['casual','ranked'].includes(pool))return bad('Choose a mode.')
  if(pool==='ranked'&&!account)return bad('Ranked profile unavailable. Please reload.',401)
  if(op==='start'){
    await clearOld(db,now)
    // Only the server can select the browser identity. Refresh the public
    // nickname and outfit without replacing the original slot or record.
    if(guest&&pool==='ranked'){
      const card=playerCard(data.card)
      await db.prepare('INSERT INTO players(account,slot,name,kit) VALUES(?,?,?,?) ON CONFLICT(account) DO UPDATE SET name=excluded.name,kit=excluded.kit WHERE players.name<>excluded.name OR players.kit<>excluded.kit')
        .bind(account,crypto.randomUUID(),card.name,card.kit).run()
    }
    const player=account?await db.prepare('SELECT name,kit,elo,slot FROM players WHERE account=?').bind(account).first():null
    if(pool==='ranked'&&(!player||(!guest&&player.slot!==data.slot)))return bad('Reload to verify your profile.',409)
    if(pool==='ranked'&&player.name!==data.card?.name)return bad('Your nickname changed. Reload before playing Ranked.',409)
    const card={...playerCard(player??data.card),...marks}
    // New clients lock in a base fighter for this ticket only.
    if(data.resonant===ONYX||data.resonant===RIME||data.resonant===MULK||data.resonant===OZEN)card.kit=data.resonant
    await db.prepare(`INSERT OR IGNORE INTO matchmaking(ticket,account,pool,card,elo,joined,seen)
      VALUES(?,?,?,?,?,?,?)`).bind(ticket,account,pool,JSON.stringify(card),player?.elo??1000,now,now).run()
  }
  let me=await lookup(db,ticket)
  if(!me&&account&&op==='start'){
    // An identified player can resume a paired game from a new tab, but
    // cannot be paired twice, including during a reconnect.
    const current=await db.prepare('SELECT * FROM matchmaking WHERE account=?').bind(account).first()
    if(current?.code&&current.pool!==pool)return bad('Reopen '+(current.pool==='ranked'?'Ranked':'Casual')+' to finish your current match.',409)
    if(current?.code)return ok({code:current.code,key:current.seat})
    if(current)return bad('Already searching. Cancel the other search or wait 12 seconds.',409)
  }
  if(!me||me.account!==account||me.pool!==pool)return bad('Search ended. Try again.',409)
  if(!me.code){
    if(me.seen<now-FRESH)return bad('Search expired. Try again.',409)
    if(now-me.seen>2500)await db.prepare('UPDATE matchmaking SET seen=? WHERE ticket=? AND pool=? AND code IS NULL')
      .bind(now,ticket,pool).run()
    await pair(db,me,now)
    me=await lookup(db,ticket)
    if(!me||me.pool!==pool||me.account!==account)return bad('Search ended.',409)
  }
  return ok(me.code?{code:me.code,key:me.seat}:{waiting:true,elapsed:Math.max(0,now-me.joined),elo:me.elo})
}
