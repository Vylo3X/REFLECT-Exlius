import {arenaKey,readArena} from '../src/worlds.ts'
import {validName,validKit,limit} from '../src/career.ts'
import {changes} from '../src/ladder.ts'
import {places} from '../src/timeline.ts'

const resultSQL='INSERT OR IGNORE INTO results(account,mode,id,played,place,rival,scored,conceded,best,perfects) VALUES '
const values='(?,?,?,?,?,?,?,?,?,?)'
const bad=(error,status=400)=>({status,body:{error}})
const accountCard='SELECT slot,name,kit,elo,rated,victories FROM players WHERE account=?'
export const identity=req=>req.headers.get('oai-authenticated-user-id')||null

// Only the committed game can write online results. Store both seats together.
// A simultaneous final poll or a retry has the same match identifier.
export async function saveDuel(db,g,now){
  if(g.pool||g.sharedProfile||!g.members||!g.matchId||g.base.m.phase!=='over'||g.stage!=='over')return
  const m=g.base.m,rows=[]
  for(const side of [0,1]){
    const account=g.members[side]
    if(!account)continue
    rows.push([account,'online',g.matchId,now,g.place,g.cards[1-side].name,
      m.score[side],m.score[1-side],m.best,m.perfects[side]])
  }
  if(rows.length)await db.prepare(resultSQL+rows.map(()=>values).join(',')).bind(...rows.flat()).run()
}
function practice(r){
  const stat=n=>Number.isInteger(n)&&n>=0&&n<=99999
  return r&&r.mode==='practice'&&typeof r.id==='string'&&/^[0-9a-f-]{36}$/.test(r.id)
    &&places.includes(r.place)&&stat(r.best)&&stat(r.perfects)
    &&stat(r.scored)&&stat(r.conceded)&&Math.max(r.scored,r.conceded)===5&&r.scored!==r.conceded
}
async function read(db,user,card){
  const metrics=async mode=>db.prepare(`SELECT count(*) AS games,
    coalesce(sum(scored>conceded),0) AS wins,coalesce(max(best),0) AS best,
    coalesce(sum(perfects),0) AS perfects FROM results WHERE account=? AND mode=?`).bind(user,mode).first()
  const log=async mode=>(await db.prepare(`SELECT mode,id,played,place,rival,scored,conceded,best,perfects,pool,delta,walkover
    FROM results WHERE account=? AND mode=? ORDER BY played DESC LIMIT ?`).bind(user,mode,limit).all()).results
  const [online,practice,duels,solo]=await Promise.all([metrics('online'),metrics('practice'),log('online'),log('practice')])
  for(const row of [...duels,...solo])row.place=readArena(row.place)
  return {...await withPeak(db,user,card),online,practice,recent:duels.concat(solo).sort((a,b)=>b.played-a.played)}
}
export async function player(db,user,data){
  if(!user)return data?.op==='read'?{status:200,body:{signed:false}}:bad('Sign in to sync.',401)
  if(!['read','profile','practice'].includes(data?.op))return bad('Unknown action.')
  let card=await db.prepare(accountCard).bind(user).first()
  if(data.op==='read'&&!card){
    await db.prepare('INSERT OR IGNORE INTO players(account,slot,name) VALUES(?,?,?)')
      .bind(user,crypto.randomUUID(),'Player').run()
    card=await db.prepare(accountCard).bind(user).first()
  }
  if(data.op!=='read'&&(!card||card.slot!==data.slot))return bad('Account changed. Reload to continue.',409)
  if(data.op==='profile'){
    if(!validName(data.name)||!validKit(data.kit))return bad('Invalid player details.')
    await db.prepare('UPDATE players SET name=?,kit=? WHERE account=?').bind(data.name,data.kit,user).run()
    card.name=data.name;card.kit=data.kit
  }else if(data.op==='practice'){
    const r={...data.row,place:arenaKey(data.row?.place)}
    if(!practice(r))return bad('Invalid practice result.')
    await db.prepare(resultSQL+values).bind(user,'practice',r.id,Date.now(),r.place,'CPU',
      r.scored,r.conceded,r.best,r.perfects).run()
  }
  return {status:200,body:{signed:true,signOutPath:'/signout-with-chatgpt?return_to=%2F',book:await read(db,user,card)}}
}

// Commit a public room's terminal state, both history rows and both ratings
// in a single D1 transaction. Only the writer of THIS revision can score it.
export async function finishPublic(db,code,revision,g,now){
  const m=g.base.m,played=g.stage==='over'&&m.phase==='over'
  const ranked=played&&g.pool==='ranked'
  if(ranked)g.delta=changes(g.ratings,m.winner)
  g.receipt=crypto.randomUUID()
  g.cursor=now
  const gate="EXISTS(SELECT 1 FROM rooms WHERE code=? AND revision=? AND json_extract(session,'$.receipt')=?)"
  const proof=[code,revision+1,g.receipt]
  const tasks=[db.prepare(`UPDATE rooms SET session=?,revision=revision+1,expires=?
    WHERE code=? AND revision=? AND json_extract(session,'$.stage') IN ('vote','live')`)
    .bind(JSON.stringify(g),now+120000,code,revision)]
  if(played)for(const i of [0,1]){
    const account=g.members[i]
    if(!account)continue
    tasks.push(db.prepare(`INSERT INTO results(account,mode,id,played,place,rival,scored,conceded,best,perfects,pool,delta,walkover)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ${gate}`).bind(account,'online',g.matchId,now,g.place,g.cards[1-i].name,
      m.score[i],m.score[1-i],m.best,m.perfects[i],g.pool,g.delta?.[i]??null,Number(!!g.forfeit),...proof))
    if(ranked)tasks.push(db.prepare(`UPDATE players SET elo=elo+?,rated=rated+1,victories=victories+?,alias=?
      WHERE account=? AND ${gate}`).bind(g.delta[i],Number(m.winner===i),g.cards[i].name,account,...proof))
  }
  tasks.push(db.prepare(`DELETE FROM matchmaking WHERE code=? AND ${gate}`).bind(code,...proof))
  return (await db.batch(tasks))[0].meta.changes>0
}

// Reverse each recorded change to include the starting rating and every prior peak.
export async function withPeak(db,account,rating){
  if(!rating)return rating
  const row=await db.prepare(`SELECT min(balance) AS low FROM (
    SELECT sum(delta) OVER (ORDER BY played DESC,rowid DESC ROWS UNBOUNDED PRECEDING) AS balance
    FROM results WHERE account=? AND mode='online' AND pool='ranked'
  )`).bind(account).first()
  return {...rating,peak:rating.elo-Math.min(0,row?.low??0)}
}
