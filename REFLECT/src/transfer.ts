import {apiHeaders,ownerHeaders} from './device.ts'
const target='https://reflect-staging.abdelrahman72009.workers.dev'
const source='https://reflect-hard-copy-vylo.coiledhazel17.chatgpt.site'
const names=['visitor.v1','layout.v1','skin.onyx','skin.rime','skin.mulk','skin.ozen','musicVolume','fps','shake','music','effects','buzz','large','lefty','difficulty','arena','wallBest']
const keys=names.map(k=>'reflect.'+k)
const credentials=['reflect.owner.v1','reflect.ranked.device.v1']
export function transferMenu(club:{ready:Promise<void>,account:string},perks:{preview:boolean}){
 const receiving=location.origin===target
 if(!receiving&&location.origin!==source)return
 const el=(id:string)=>document.getElementById(id)!
 const box=el('accessPanel')
 if(receiving){
  el('claimForm').hidden=true
  el('accessButton').addEventListener('click',()=>{if(!perks.preview)el('accessNote').textContent=''})
 }
 const wrap=document.createElement('div')
 wrap.id='movePanel'
 wrap.innerHTML='<strong>PROFILE TRANSFER</strong><p></p><input type="password" aria-label="One-time transfer code" autocomplete="off" spellcheck="false" maxlength="48" placeholder="One-time code"><button type="button"></button><output role="status"></output>'
 box.append(wrap)
 if(!receiving){
  const toggle=()=>{wrap.hidden=!perks.preview}
  toggle()
  document.addEventListener('gearChanged',toggle)
 }
 const note=wrap.querySelector('p')!,field=wrap.querySelector('input')!,button=wrap.querySelector('button')!,status=wrap.querySelector('output')!
 note.textContent=receiving?'Copy your original save here. Use an empty browser profile on your own device. Keep the old game installed.':'Copy your profile, settings and verified access to the Cloudflare test game. Anyone with this code can claim them. Never share it.'
 button.textContent=receiving?'IMPORT MY PROFILE':'CREATE PRIVATE CODE'
 field.hidden=!receiving
 let timer=0,cycle=0
 function clear(){cycle++;field.value='';status.textContent='';window.clearTimeout(timer)}
 el('accessClose').addEventListener('click',clear)
 el('accessShade').addEventListener('click',e=>{if(e.target===el('accessShade'))clear()})
 window.addEventListener('pagehide',clear)
 button.onclick=async()=>{
  window.clearTimeout(timer)
  const seq=++cycle
  status.textContent='Checking save…'
  button.disabled=true
  try{
   await club.ready
   const local:Record<string,string>={}
   for(const key of keys){
    const v=localStorage.getItem(key)
    if(v!==null)local[key]=v
   }
   const code=field.value.toLowerCase().replace(/[\s-]/g,'')
   if(receiving){
    if(!/^[a-f0-9]{32}$/.test(code))throw Error('Enter all 32 characters of the code.')
    if(club.account||credentials.some(k=>localStorage.getItem(k))||local['reflect.visitor.v1']||localStorage.getItem('reflect.imported'))
      throw Error('This browser has a save. Use a fresh browser profile. Do not erase your game.')
    localStorage.setItem('reflect.writeTest','1')
    localStorage.removeItem('reflect.writeTest')
   }else if(club.account&&JSON.parse(localStorage.getItem('reflect.pending.'+club.account)||'[]').length){
    throw Error('Wait for your matches to finish syncing.')
   }
   const r=await fetch(receiving?'/api/move/claim':'/api/move/start',{
    method:'POST',cache:'no-store',redirect:'error',
    headers:receiving?{'Content-Type':'application/json'}:{...apiHeaders(true),...ownerHeaders()},
    body:JSON.stringify(receiving?{code}:{local,signed:!!club.account,expectDev:perks.preview})
   })
   const result=await r.json()
   if(!r.ok)throw Error(result.error||'Transfer failed.')
   if(receiving){
    for(const k of [...keys,...credentials])if(typeof result.local[k]==='string')localStorage.setItem(k,result.local[k])
    localStorage.setItem('reflect.imported','1')
    field.value=''
    location.reload()
   }else if(seq===cycle){
    status.textContent=(result.developer?'DEVELOPER · ':'')+'PRIVATE · 10 MINUTES\n'+result.code.match(/.{4}/g).join(' ')+'\nUse once at '+target+' → Profile → Access.'
    window.clearTimeout(timer)
    timer=window.setTimeout(clear,600000)
   }
  }catch(e){if(seq===cycle)status.textContent=e instanceof Error?e.message:'Transfer failed.'}
  finally{button.disabled=false}
 }
}
