import test from 'node:test'
import assert from 'node:assert/strict'
import {wallPractice,step,idle,distance,MAX_SPEED,WALL_X} from '../src/match.ts'

test('wall always rebounds at its face, accelerates past the old limit and counts only the player',()=>{
  for(const aim of [-1,0,1]){
    const m=wallPractice()
    let hits=0,walls=0
    for(let i=0;i<7500&&walls<21;i++){
      const before=m.ball.speed
      const reflect=m.ball.to===0&&distance(m.players[0],m.ball)<175+before/120
      for(const e of step(m,[{...idle(),aim,reflect},idle()])){
        if(e.kind==='hit'){
          assert.equal(m.ball.speed,before+82)
          if(e.side===1){
            walls++
            assert.equal(e.x,WALL_X)
            assert.equal(m.ball.to,0)
            assert.ok(m.ball.vx<0)
          }else hits++
        }
      }
      assert.equal(m.wall.returns,hits)
      assert.equal(m.phase==='point',false)
    }
    assert.equal(walls,21)
    assert.ok(m.ball.speed>MAX_SPEED)
    assert.equal(m.wall.best,hits)
  }
})
test('misses restart indefinitely without a CPU score, preserving the best streak and kit',()=>{
  const m=wallPractice(false,true)
  let misses=0,serves=0
  for(let i=0;i<5000&&serves<9;i++){
    for(const e of step(m,[{...idle(),drive:!serves},idle()])){
      if(e.kind==='score')misses++
      if(e.kind==='serve'){serves++;assert.equal(m.wall.returns,0);assert.equal(m.ball.to,0)}
    }
  }
  assert.equal(misses,8)
  assert.equal(m.wall.best,1)
  assert.equal(m.players[0].mulk,true)
  assert.deepEqual(m.score,[0,0]);assert.equal(m.winner,null)
})
