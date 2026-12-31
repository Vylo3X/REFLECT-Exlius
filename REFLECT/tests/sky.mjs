import test from 'node:test'
import assert from 'node:assert/strict'
import {pads,anchors,stance,orbit} from '../src/lineup.ts'
import {arenas,arenaNames,readArena,arenaKey} from '../src/worlds.ts'
import {localDB} from '../scripts/local-db.mjs'
import {player} from '../worker/players.js'

test('lobby, ballots and saved preferences have the same six courts',()=>{
  assert.deepEqual(arenas.map(readArena),['ridge','volt','moon','orbit','frost','blackout'])
  assert.deepEqual(arenas.map(place=>arenaNames[place]),['Sunset Ridge','Neon Heights','Moonfall','Zero Gravity','Frostveil','Blackout'])
  assert.deepEqual(['cairo','nile','giza'].map(readArena),['moon','volt','ridge'])
  for(const invalid of ['x',[],null,3,{},'__proto__']){
    assert.equal(arenaKey(invalid),undefined)
    assert.equal(readArena(invalid),arenas[0])
  }
})
test('saved matches and queued results keep their scores and use the new arena names',async t=>{
  const db=localDB();t.after(()=>db.close())
  const read=async()=>(await player(db,'returning',{op:'read'})).body.book
  const {slot}=await read(),id=crypto.randomUUID()
  await db.prepare('INSERT INTO results(account,mode,id,played,place,rival,scored,conceded,best,perfects) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .bind('returning','online',id,1,'nile','Rival',5,4,25,3).run()
  const row={id:crypto.randomUUID(),mode:'practice',place:'giza',scored:2,conceded:5,best:12,perfects:1}
  for(let retry=0;retry<2;retry++)assert.equal((await player(db,'returning',{op:'practice',row,slot})).status,200)
  const book=await read()
  assert.deepEqual(book.recent.map(r=>[r.id,r.place,r.scored,r.conceded]),[[row.id,'ridge',2,5],[id,'volt',5,4]])
  assert.deepEqual({...book.online},{games:1,wins:1,best:25,perfects:3})
  assert.equal(book.practice.games,1)
})
test('actors remain inside their lanes at both aspect limits and the orb settles after a pose',()=>{
  const vars=Object.fromEntries(anchors().split(';').map(entry=>entry.split(':')))
  for(const [i,p] of pads.entries()){
    assert.equal(parseFloat(vars['--x'+i]),p.x*100)
    assert.equal(parseFloat(vars['--y'+i]),p.y*100)
    for(const ratio of [1.48,568/320,844/390,2.55]){
      const half=90*p.zoom/(900*ratio)
      assert.ok(p.x-half>(i?.68:.365)&&p.x+half<(i?.965:.69))
      assert.ok(p.y-265*p.zoom/900>.12)
    }
    for(let frame=0;frame<480;frame++){
      const t=frame/60,s=stance(t,i,false)
      assert.ok(s>=0&&s<=1)
      assert.equal(stance(t,i,true),0)
    }
  }
  assert.deepEqual(orbit(20,.52,true),orbit(0,0,true))
  const start=orbit(1,0,false),mid=orbit(1,.505,false),end=orbit(1,1,false)
  assert.ok(mid.y<start.y-90&&mid.x>start.x+60)
  assert.equal(end.x,start.x);assert.equal(end.y,start.y)
})
