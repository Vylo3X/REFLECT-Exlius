import test from 'node:test'
import assert from 'node:assert/strict'
import {Bot,difficulties} from '../src/bot.ts'
import {fresh,idle,step,distance} from '../src/match.ts'

test('higher CPU levels return more shots under identical player controls and standard cooldowns',()=>{
  const rates=difficulties.map(level=>{
    let hits=0,misses=0
    for(let n=1;n<=16;n++){
      const bot=new Bot(n*8539,level),m=fresh(n%2===0,n%2!==0)
      for(let i=0;i<5400&&m.phase!=='over';i++){
        const mine=idle()
        mine.reflect=m.ball.to===0&&distance(m.players[0],m.ball)<165
        mine.aim=n%3-1
        const input=bot.input(m)
        for(const e of step(m,[mine,input])){
          if(e.kind==='hit'&&e.side===1)hits++
          if(e.kind==='score'&&e.side===0)misses++
        }
      }
    }
    assert.ok(hits>0&&misses>0)
    return hits/(hits+misses)
  })
  console.log('CPU return rates',rates)
  assert.ok(rates[1]>rates[0]+.08)
  assert.ok(rates[2]>rates[1]+.04)
})
