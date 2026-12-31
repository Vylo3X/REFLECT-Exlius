import {mythic,kits} from './mythic.ts'
import {Motion} from './motion.ts'
import {wallPractice} from './match.ts'
const drop=[
 ['ONYX','Black Tie','#ff8186','Porcelain mask, ivory lapels and a gold pocket watch.'],
 ['MULK','Deep Six','#ffc15a','A living eye watches through the water in his shield.'],
 ['OZEN','Parallax','#cf96ff','Violet energy pulses through his crystal armor.']
]
export function shop(root:HTMLElement,leave:()=>void,train:(kit:number,actor:import('./athlete.ts').Athlete,done:()=>void)=>void){
 const art='<canvas width="640" height="840" class="look"></canvas>'
 root.innerHTML=`<div class="shopBar"><button id="shopBack" aria-label="Back">‹</button><b>SHOP</b><span>MYTHIC SKINS</span></div>
 <div class="rack">${drop.map(([hero,name,color],i)=>`<button style="--t:${color}"><em>0${i+1}</em>${art}<span>${hero}</span><b>${name}</b></button>`).join('')}</div>
 <div class="fitting" hidden><div class="figure">${art}</div><div class="copy"><span></span><b></b><p></p><button>TRY IN WALL DRILL</button></div></div>
 <div class="shopFoot">SELECT A SKIN TO INSPECT</div>`
 const rack=root.querySelector<HTMLElement>('.rack')!,fit=root.querySelector<HTMLElement>('.fitting')!,foot=root.querySelector<HTMLElement>('.shopFoot')!,back=root.querySelector<HTMLButtonElement>('#shopBack')!
 let last=0,trial=false,frame=0
 const cards=rack.querySelectorAll('button')
 const draws=drop.map((_,i)=>{
  const m=wallPractice(false,i===1),rig=new Motion(),p=m.players[0]
  p.ozen=i===2
  for(let j=0;j<40;j++)rig.sample(p,m,.016,0,p.x,0,1,.93,0,p.rime,p.mulk,true)
  const actor=mythic(kits[i])
  return ((cv:HTMLCanvasElement,dt:number)=>{
   rig.sample(p,m,dt,0,p.x,0,1,.93,0,p.rime,p.mulk,true)
   const c=cv.getContext('2d')!
   c.resetTransform();c.clearRect(0,0,640,840)
   const z=i===1?2.54:2.58
   c.setTransform(z,0,0,z,i===1?264:305,765)
   actor.draw(c,rig)
  })
 })
 const canvases=root.querySelectorAll('canvas')
 Promise.all(draws).then(render=>{
  let then=performance.now()
  function loop(now:number){
   if(!back.isConnected)return
   if(!trial&&!document.hidden){
    const dt=Math.min(.05,(now-then)/1000)
    if(fit.hidden)render.forEach((draw,i)=>draw(canvases[i],dt))
    else render[last](canvases[drop.length],dt)
   }
   then=now;frame=requestAnimationFrame(loop)
  }
  loop(then)
 }).catch(()=>foot.textContent='Skin unavailable. Reopen the shop.')
 function reset(){fit.hidden=true;rack.hidden=false;foot.hidden=false;back.hidden=false}
 function show(i:number){
   last=i;const [hero,name,color,description]=drop[i]
   fit.style.setProperty('--t',color)
   fit.querySelector('span')!.textContent=hero
   fit.querySelector('b')!.textContent=name
   fit.querySelector('p')!.textContent=description
   fit.hidden=false;rack.hidden=true;foot.hidden=true;back.hidden=false
   fit.querySelector('button')!.focus({preventScroll:true})
 }
 cards.forEach((b,i)=>b.onclick=()=>show(i))
 back.onclick=()=>{if(fit.hidden){cancelAnimationFrame(frame);leave()}else{reset();cards[last].focus({preventScroll:true})}}
 const start=fit.querySelector('button')!
 start.onclick=async()=>{
  if(trial)return
  trial=true;start.disabled=true
  const i=last
  const done=()=>{trial=false;start.disabled=false;root.hidden=false;start.focus({preventScroll:true})}
  try{
   const actor=mythic(kits[i])
   if(!start.isConnected)return
   root.hidden=true
   train(kits[i],actor,done)
  }catch{done();fit.querySelector('p')!.textContent='Could not load skin. Try again.'}
 }
 root.onkeydown=e=>{if(trial)return;if(e.key==='Escape')back.click();if(!fit.hidden&&['ArrowRight','ArrowLeft'].includes(e.key))show((last+(e.key==='ArrowRight'?1:drop.length-1))%drop.length)}
 reset()
}
