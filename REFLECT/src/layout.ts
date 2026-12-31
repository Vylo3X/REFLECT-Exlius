import {clamp} from './match.ts'

const ids=['stick','drive','reflect','dash','jump'] as const
const titles=['Move','Special','Reflect','Dash','Jump']
const key='reflect.layout.v1'
type Pad={x:number,y:number,size:number,opacity:number}
const $=(id:string)=>document.getElementById(id)!
function read():Pad[]|null{
  try{
    const pads=JSON.parse(localStorage.getItem(key)||'null')
    if(Array.isArray(pads)&&pads.length===ids.length&&pads.every(p=>p&&
      [p.x,p.y,p.size,p.opacity].every(Number.isFinite)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&
      p.size>=60&&p.size<=160&&p.opacity>=10&&p.opacity<=100))return pads
  }catch{}
  return null
}

// Use game coordinates, including the 90-degree rotation on upright phones.
export function relative(r:DOMRect,x:number,y:number,portrait:boolean){
  const u=(x-r.left)/r.width,v=(y-r.top)/r.height
  return portrait?{x:v,y:1-u}:{x:u,y:v}
}
export function position(p:Pad,w:number,h:number,diameter:number,stick:boolean,large:boolean,lefty:boolean){
  const unit=Math.min(h/900,w/1490)
  const scale=p.size/100*(large?(stick?209/181:1.14):1)
  const margin=diameter*scale*unit/2+5*unit
  // Reserve the pause/navigation bar and the labels under the actions.
  return {x:clamp((lefty?1-p.x:p.x)*w,margin,w-margin)/w,
    y:clamp(p.y*h,.15*h+margin,h-margin-(stick?0:34*scale*unit))/h,scale}
}
export function layoutEditor(stage:HTMLElement,settings:{large:boolean,lefty:boolean},close:()=>void){
  const hud=$('hud'),bar=$('layoutTools'),buttons=ids.map($)
  const size=$('padSize') as HTMLInputElement,opacity=$('padOpacity') as HTMLInputElement
  let saved=read(),draft:Pad[]|null=null,chosen=2,reset=false
  let drag:{id:number,dx:number,dy:number}|null=null
  const flip=(x:number)=>settings.lefty?1-x:x
  function paint(){
    const data=draft||saved
    hud.classList.toggle('customPads',!!data)
    if(!data)return
    const w=stage.clientWidth,h=stage.clientHeight
    buttons.forEach((el,i)=>{
      const p=data[i],v=position(p,w,h,i===0?181:i===2?161:137,i===0,settings.large,settings.lefty)
      el.style.setProperty('--pad-x',v.x*100+'%')
      el.style.setProperty('--pad-y',v.y*100+'%')
      el.style.setProperty('--pad-scale',String(v.scale))
      el.style.setProperty('--pad-alpha',String(p.opacity/100))
    })
  }
  function defaults(){
    hud.classList.remove('customPads')
    const r=stage.getBoundingClientRect()
    return buttons.map(el=>{
      const b=el.getBoundingClientRect()
      const {x,y}=relative(r,b.left+b.width/2,b.top+b.height/2,stage.classList.contains('portrait'))
      return {x:flip(x),y,size:100,opacity:100}
    })
  }
  function select(i:number){
    chosen=i
    buttons.forEach((b,j)=>b.classList.toggle('selectedPad',i===j))
    const pad=draft![i]
    $('whichPad').textContent=titles[i]+'  ›'
    size.value=String(pad.size);opacity.value=String(pad.opacity)
    $('sizeValue').textContent=pad.size+'%'
    $('opacityValue').textContent=pad.opacity+'%'
  }
  $('editLayout').onclick=()=>{
    $('panel').hidden=true;hud.hidden=false;hud.inert=false;bar.hidden=false
    hud.classList.add('editingPads')
    draft=saved?saved.map(p=>({...p})):defaults()
    reset=!saved
    select(2);paint()
  }
  $('whichPad').onclick=()=>select((chosen+1)%buttons.length)
  size.oninput=opacity.oninput=()=>{
    if(!draft)return
    reset=false
    draft[chosen].size=Number(size.value);draft[chosen].opacity=Number(opacity.value)
    select(chosen);paint()
  }
  buttons.forEach((el,i)=>{
    el.addEventListener('pointerdown',e=>{
      if(!draft||drag)return
      e.preventDefault()
      const b=el.getBoundingClientRect()
      drag={id:e.pointerId,dx:e.clientX-b.left-b.width/2,dy:e.clientY-b.top-b.height/2}
      el.setPointerCapture(e.pointerId)
      select(i)
    })
    el.addEventListener('pointermove',e=>{
      if(!draft||drag?.id!==e.pointerId)return
      const {x,y}=relative(stage.getBoundingClientRect(),e.clientX-drag.dx,e.clientY-drag.dy,stage.classList.contains('portrait'))
      draft[i].x=clamp(flip(x),0,1);draft[i].y=clamp(y,0,1)
      reset=false;paint()
    })
    el.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)drag=null})
  })
  $('resetPads').onclick=()=>{draft=defaults();reset=true;select(chosen);paint()}
  function finish(save:boolean){
    let warning=false
    if(save){
      saved=reset?null:draft
      try{if(saved)localStorage.setItem(key,JSON.stringify(saved));else localStorage.removeItem(key)}
      catch{warning=true}
    }
    draft=null;drag=null;bar.hidden=true;hud.classList.remove('editingPads')
    buttons.forEach(b=>b.classList.remove('selectedPad'))
    paint();close()
    if(save)$('settingHint').textContent=warning?'Storage unavailable. Layout applied for this session.':reset?'Default layout restored.':'Layout saved on this device.'
  }
  $('savePads').onclick=()=>finish(true)
  $('cancelPads').onclick=()=>finish(false)
  paint()
  return paint
}
