const el=(id:string)=>document.getElementById(id)!
const labels=[
 ['Classic','Silver Orbit','Moonfall','High Tide','Last Light'],
 ['Classic','Quicksilver','Ultraviolet','Frostbite','Solar Flare'],
 ['Resonant','Panther','Spirit Fox','Pilot','King Raven']
]
function paint(card:HTMLElement,name:HTMLElement,face:HTMLElement,a:number[]){
 card.dataset.banner=String(a[0])
 name.dataset.ink=String(a[1])
 face.dataset.avatar=String(a[2])
}
export function roomStyle(name:HTMLElement,a?:number[]){
 const card=name.parentElement!,key=(a??[]).join()
 if((card.dataset.style??'')===key)return
 card.dataset.style=key
 let pic=card.querySelector<HTMLElement>('.portraitArt')
 if(!pic){pic=document.createElement('i');pic.className='portraitArt';card.prepend(pic)}
 paint(card,name,pic,a??[0,0,0])
 pic.hidden=!a?.[2]
}
export function profileStudio(read:()=>{preview:boolean,appearance:number[]},save:(a:number[])=>Promise<boolean>){
 const modal=el('studio'),panel=el('stylePreview'),handle=panel.querySelector('b')!,options=el('styleOptions')
 const status=el('styleStatus'),card=el('styleCard'),tabs=el('styleTabs')
 let tab=0,draft:number[]=[],pending=false
 const pic=(root:HTMLElement)=>root.querySelector<HTMLElement>('.portraitArt')!
 function apply(){
  const {preview,appearance}=read()
  card.hidden=!preview
  if(!preview)return
  paint(card,el('styleName'),pic(card),appearance)
  paint(el('playerTag'),el('handle'),el('playerFace'),appearance)
  for(const id of ['userName','selectPlayer'])el(id).dataset.ink=String(appearance[1])
 }
 function defaultPortrait(){
  if(!read().preview)return
  const source=el('playerFace'),active=source.dataset.avatar
  delete source.dataset.avatar
  const style=getComputedStyle(source)
  el('stage').style.setProperty('--base-pic',style.background)
  source.dataset.avatar=active??'0'
 }
 new MutationObserver(defaultPortrait).observe(el('playerFace'),{attributes:true,attributeFilter:['class']})
 document.addEventListener('gearChanged',()=>{apply();defaultPortrait()})
 function review(){

  paint(panel,handle,pic(panel),draft)
  status.textContent=draft.every((v,i)=>v===read().appearance[i])?'Equipped':'Preview'
  Array.from(options.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===draft[tab])))
 }
 function render(){
  Array.from(tabs.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===tab)))
  options.replaceChildren()
  labels[tab].forEach((title,i)=>{
   const button=document.createElement('button'),sample=document.createElement('div')
   if(tab===0)sample.dataset.banner=String(i)
   if(tab===1){sample.dataset.ink=String(i);sample.textContent='Aa'}
   if(tab===2){sample.className='portraitArt';sample.dataset.avatar=String(i)}
   sample.setAttribute('aria-hidden','true')
   button.append(sample,title)
   button.onclick=()=>{if(!pending){draft[tab]=i;review()}}
   options.append(button)
  })
  review()
 }
 ;['BANNERS','NAME FX','AVATARS'].forEach((title,i)=>{
  const b=document.createElement('button');b.textContent=title
  b.onclick=()=>{if(!pending){tab=i;render()}}
  tabs.append(b)
 })
 card.onclick=()=>{
  if(!read().preview)return
  handle.textContent=el('userName').textContent
  draft=[...read().appearance];tab=0;render()
  modal.hidden=false;el('home').inert=true;document.querySelector('header')!.inert=true
 }
 function close(){
  if(pending||modal.hidden)return
  modal.hidden=true;el('home').inert=false;document.querySelector('header')!.inert=false;card.focus()
 }
 el('styleCancel').onclick=close
 modal.onclick=e=>{if(e.target===modal)close()}
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.hidden){e.preventDefault();close()}})
 el('styleReset').onclick=()=>{if(!pending){draft=[0,0,0];review()}}
 el('styleSave').onclick=async()=>{
  if(pending)return
  pending=true;status.textContent='Saving…'
  const ok=await save([...draft])
  pending=false
  if(ok)close()
  else status.textContent='Save failed · Retry'
 }
}
