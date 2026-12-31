import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Motion} from '../src/motion.ts'
import {fresh,FLOOR} from '../src/match.ts'
import {Debris,bakeImpacts,impactPrint} from '../src/print.ts'
import {Arena} from '../src/draw.ts'

test('each fighter can win or kneel at different frame rates, without changing the completed match',()=>{
  for(const winner of [0,1])for(const hz of [30,60,90,120]){
    const m=fresh()
    m.phase='over';m.winner=winner;m.score[winner]=5
    const snapshot=structuredClone(m)
    for(const p of m.players){
      const rig=new Motion()
      for(let t=0;t<hz;t++)rig.sample(p,m,1/hz,0,p.x,0)
      assert.equal(rig.facing,p.side?-1:1)
      for(const leg of rig.legs)assert.ok(leg.end.y<=-16+.001)
      if(p.side===winner){
        assert.ok(rig.arms[0].end.y<-200&&rig.arms[0].end.y>-230&&rig.hipY<-116)
      }else{
        assert.ok(rig.hipY>-80&&rig.lean>.55)
      }
    }
    assert.deepEqual(m,snapshot)
  }
})

test('cloth and hair respond to a dash, then settle independently of the match',()=>{
  for(const hz of [30,60,120]){
    const m=fresh(),p=m.players[0],rig=new Motion()
    m.phase='rally';p.vx=510;p.dash=1
    for(let t=0;t<hz/2;t++)rig.sample(p,m,1/hz,0,p.x,0)
    assert.ok(rig.wind>1&&rig.hem>10&&rig.locks<-3&&rig.cord>.6)
    p.vx=0;p.dash=0
    for(let t=0;t<hz;t++)rig.sample(p,m,1/hz,0,p.x,0)
    assert.ok(Math.abs(rig.wind)<.01&&Math.abs(rig.hem)<3&&Math.abs(rig.locks)<2.5)
  }
})

// Exercise real render paths without a DOM or graphics driver. Reject
// invalid transforms and unbalanced context saves, even on a correction.
function canvasSpy(){
  let depth=0
  const fills=new Set()
  const canvas={width:1200,height:510}
  const ctx=new Proxy({canvas,
    createRadialGradient(){return {addColorStop(){}}},createLinearGradient(){return {addColorStop(){}}},
    getImageData(x,y,w,h){return {data:new Uint8ClampedArray(w*h*4)}},
    save(){depth++},restore(){assert.ok(--depth>=0)},
    fill(){fills.add(this.fillStyle)}
  },{
    get(target,key){
      if(key in target)return target[key]
      return (...args)=>{
        for(const x of args)if(typeof x==='number')assert.ok(Number.isFinite(x),String(key))
      }
    }
  })
  canvas.getContext=()=>ctx
  return {ctx,canvas,fills,balanced(){assert.equal(depth,0)}}
}

test('each print uses one cached image, scales continuously and skips expired frames',()=>{
  const {canvas,ctx,balanced}=canvasSpy()
  bakeImpacts(ctx)
  balanced()
  const calls=[]
  const out={save(){},restore(){},translate(){},scale(){},drawImage(...args){calls.push(args)}}
  for(const lite of [false,true])for(const perfect of [false,true])for(const side of [0,1]){
    calls.length=0
    const e={kind:'hit',side,perfect,x:600,h:100}
    for(const t of [0,.05,.1,.45])impactPrint(out,canvas,e,t,1,lite,1)
    assert.equal(calls.length,3)
    for(const [img,x,y,w,h] of calls){
      assert.equal(img,canvas)
      assert.ok(x>=0&&x+w<=1536&&y>=768&&y+h<=1536)
    }
    assert.ok(calls[0][7]<calls[1][7]&&calls[1][7]<calls[2][7])
  }
})

test('a full pool of shards needs at most one fill per ink',()=>{
  const d=new Debris(),{ctx}=canvasSpy()
  for(const side of [0,1])for(const kind of ['hit','perfect'])d.emit(kind,500,320,side,1,10,false)
  assert.equal(d.count,Debris.limit)
  let fills=0
  ctx.fill=()=>fills++
  d.paint(ctx,10.03)
  assert.equal(fills,5)
})

test('effects reuse a bounded pool and performance mode reduces bursts',()=>{
  const d=new Debris(),{ctx}=canvasSpy()
  const emit=(kind,lite)=>d.emit(kind,500,FLOOR-152,0,1,10,lite)
  emit('trail',true);emit('step',true);assert.equal(d.count,0)
  emit('perfect',true);const small=d.count
  d.clear();emit('perfect',false)
  assert.ok(small>0&&d.count>small)
  for(let i=0;i<100;i++)for(const kind of ['land','dash','hit','perfect','win'])emit(kind,false)
  assert.equal(d.count,Debris.limit)
  d.paint(ctx,10.08);d.paint(ctx,11);d.paint(ctx,13)
  assert.equal(d.count,0)
})

test('all six courts render normal and perfect returns, resyncs and results without mutating game state',()=>{
  const prior=globalThis.document
  try{
    globalThis.document={createElement:()=>canvasSpy().canvas}
    for(const place of ['moon','volt','ridge','orbit','blackout','frost'])for(const lite of [false,true]){
      const {ctx,fills,balanced}=canvasSpy()
      const moves=[]
      const scenery={dataset:{place},querySelector:()=>({style:{set transform(v){moves.push(v)}}}),classList:{toggle(){}}}
      const arena=new Arena({},scenery)
      arena.dress(8,9)
      arena.steadyCamera=lite;arena.shake=true
      const m=fresh()
      function frame(events=[],intro=false,resync=false){
        const before=structuredClone(m)
        if(resync)arena.resync(m,events)
        else arena.tick(m,events)
        arena.draw(ctx,m,1/60,844,390,.7,intro?{close:0,still:false,gesture:0}:undefined)
        balanced()
        assert.deepEqual(m,before)
      }
      frame([],true);arena.reset();frame()
      m.phase='rally';m.players[0].h=124
      frame([{kind:'jump',side:0,x:300,h:0}])
      m.players[0].h=0
      frame([{kind:'dash',side:1,x:1300,h:0}])
      for(const perfect of [false,true]){
        fills.clear();moves.length=0
        m.ball.perfect=perfect
        frame([{kind:'hit',side:0,x:430,h:110,perfect}],false,true)
        assert.equal(fills.has('#ffea53'),perfect)
        assert.ok(arena.inImpact)
        for(let k=0;k<44;k++){arena.beforeTick(m);m.ball.x+=10;frame()}
        if(lite)assert.equal(moves.length,0)
        assert.equal(arena.inImpact,false)
      }
      assert.equal(arena.trail.count,lite?19:40)
      if(lite)assert.equal(arena.zoom,1)
      else assert.ok(arena.zoom>1)
      m.score=[4,4];frame()
      m.score[1]=5;m.phase='point';m.timer=130
      frame([{kind:'score',side:1,x:360,h:108}])
      m.phase='over';m.winner=1;frame()
    }
  }finally{
    if(prior===undefined)delete globalThis.document
    else globalThis.document=prior
  }
})

test('the score that triggers sudden death needs no new texture',()=>{
  const prior=globalThis.document
  try{
    let created=0
    globalThis.document={createElement:()=>{created++;return canvasSpy().canvas}}
    const {ctx}=canvasSpy()
    const scenery={dataset:{place:'volt'},querySelector:()=>({style:{}}),classList:{toggle(){}}}
    const arena=new Arena({},scenery)
    arena.dress(8,9)
    const m=fresh()
    const frame=()=>arena.draw(ctx,m,1/60,844,390,.5)
    const initial=created
    m.score=[4,3];m.timer=110;frame()
    assert.equal(created,initial+1)
    m.timer=86;frame()
    assert.equal(created,initial+2)
    m.phase='point';m.score=[4,4];m.timer=130
    arena.tick(m,[{kind:'score',x:400,h:100,side:1}]);frame()
    assert.equal(created,initial+2)
  }finally{
    if(prior===undefined)delete globalThis.document
    else globalThis.document=prior
  }
})

test('a long rally reuses its textures and bounds its transient effects',()=>{
  const prior=globalThis.document
  try{
    let created=0
    globalThis.document={createElement:()=>{created++;return canvasSpy().canvas}}
    const {ctx,balanced}=canvasSpy()
    const scenery={dataset:{place:'volt'},querySelector:()=>({style:{}}),classList:{toggle(){}}}
    const arena=new Arena({},scenery)
    arena.dress(8,9)
    const initial=created
    const m=fresh()
    m.phase='rally'
    for(let i=0;i<2400;i++){
      arena.steadyCamera=i>=800
      arena.cachedDetails=i>=1600
      for(let k=0;k<2;k++){
        arena.beforeTick(m)
        m.tick++
        m.ball.x=800+500*Math.sin(m.tick*Math.PI/48)
        m.ball.h=120+35*Math.sin(m.tick/9)
        const hit=m.tick%48===24
        if(hit){m.ball.to=1-m.ball.to;m.ball.boosted=++m.rally%3===0}
        arena.tick(m,hit?[{kind:'hit',side:1-m.ball.to,x:m.ball.x,h:m.ball.h,perfect:true,boosted:m.ball.boosted}]:[])
      }
      arena.draw(ctx,m,1/60,844,390,.5)
      balanced()
      assert.equal(created,initial)
      assert.ok(arena.trail.count<=(arena.steadyCamera?19:40))
      assert.ok(arena.fx.length<=5)
      assert.ok(arena.debris.count<=Debris.limit)
    }
  }finally{
    if(prior===undefined)delete globalThis.document
    else globalThis.document=prior
  }
})

test('warm-up, profile poses and recaps share fixed textures and reset the camera before a real serve',()=>{
  const prior=globalThis.document
  let count=0,writes=0
  try{
    globalThis.document={createElement:()=>{count++;return canvasSpy().canvas}}
    const {ctx,balanced}=canvasSpy()
    const sky={style:{}},floor={style:{}}
    const backdrop={dataset:{place:'volt'},querySelector:id=>id==='#deck'?floor:sky,classList:{toggle(){}}}
    const arena=new Arena({},backdrop)
    const m=fresh(),still=structuredClone(m)
    arena.steadyCamera=true
    const start=count
    for(let i=0;i<500;i++){
      const f={close:Math.min(1,i/40),gesture:(Math.sin(i*.04)+1)*.5,still:false}
      if(i%60===0)arena.pose(m,i%120===0)
      const past=floor.style.transform
      arena.draw(ctx,m,1/60,844,390,.5,f)
      if(past!==floor.style.transform)writes++
      balanced()
    }
    assert.deepEqual(m,still);assert.equal(count,start);assert.ok(writes<=41)
    assert.notEqual(sky.style.transform,'none')
    const recap=fresh()
    recap.phase='over';recap.winner=0
    for(const width of [640,844,920]){
      arena.draw(ctx,recap,.02,width,390,1,{close:1,still:false,gesture:0})
      balanced()
    }
    arena.reset()
    arena.draw(ctx,m,.016,844,390,1)
    assert.equal(floor.style.transform,'none');assert.equal(sky.style.transform,'none')
    assert.equal(arena.inImpact,false)
    assert.equal(arena.trail.count,0)
    assert.equal(count,start)
  }finally{
    if(prior===undefined)delete globalThis.document
    else globalThis.document=prior
  }
})

test('lobby poses draw both slots without writing game state or creating textures each frame',()=>{
  const prior=globalThis.document
  let created=0
  try{
    globalThis.document={createElement:()=>{created++;return canvasSpy().canvas}}
    const {ctx,balanced}=canvasSpy()
    const scenery={dataset:{place:'skybreak'},querySelector:()=>({style:{}}),classList:{toggle(){},remove(){}}}
    const arena=new Arena({},scenery)
    arena.dress(8,9)
    const m=fresh(),before=structuredClone(m)
    arena.dress(0,5)
    const initial=created
    for(const [w,h] of [[844,390],[658,320],[568,320],[740,500],[1020,400]])for(const paired of [false,true]){
      arena.reset()
      arena.pose(m,paired)
      for(let i=0;i<40;i++){
        arena.cachedDetails=paired
        arena.cover(ctx,1/30,w,h,i===39,i/30)
        balanced()
        arena.lineup(ctx,m,1/30,w,h,paired,i===39,i/30)
        balanced()
      }
    }
    assert.equal(created,initial)
    assert.deepEqual(m,before)
    assert.equal(arena.inImpact,false)
  }finally{
    if(prior===undefined)delete globalThis.document
    else globalThis.document=prior
  }
})

test('RIME returns, locks and thaws reuse textures in both graphics modes',()=>{
  const prior=globalThis.document
  try{
    let created=0
    globalThis.document={createElement:()=>{created++;return canvasSpy().canvas}}
    const {ctx,balanced}=canvasSpy()
    const scenery={dataset:{place:'skybreak'},querySelector:()=>({style:{}}),classList:{toggle(){}}}
    const arena=new Arena({},scenery,{})
    arena.dress(13,14)
    const m=fresh(true,true),initial=created
    m.phase='rally';m.rally=1;m.ball.to=1
    for(let i=0;i<750;i++){
      arena.steadyCamera=i>=375
      const t=i%125
      arena.beforeTick(m)
      m.ball.ice=t<96?96-t:0
      m.tick++
      const kind=t===0?'lock':t===96?'thaw':''
      const snapshot=structuredClone(m)
      arena.tick(m,kind?[{kind,side:0,x:m.ball.x,h:m.ball.h}]:[])
      arena.draw(ctx,m,1/120,844,390,.5)
      balanced()
      assert.deepEqual(m,snapshot)
      assert.equal(created,initial)
      if(m.ball.ice)assert.equal(arena.trail.count,0)
    }
  }finally{
    if(prior===undefined)delete globalThis.document
    else globalThis.document=prior
  }
})
