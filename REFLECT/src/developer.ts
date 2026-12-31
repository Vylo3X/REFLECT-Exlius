import {profileStudio} from "./style.ts"
import {ownerHeaders} from './device.ts'
export const perks={allResonants:false,allSkins:false,preview:false,chrome:0,orbit:0,badge:0,lab:0,appearance:[0,0,0]}
export function accessMenu(){
 const el=(id:string)=>document.getElementById(id)!
 const form=el('claimForm') as HTMLFormElement,code=el('grantCode') as HTMLInputElement
 const panel=el('accessShade'),gear=el('devGear'),note=el('accessNote')
 let busy=false
 function close(){panel.hidden=true;code.value='';code.blur()}
 el('accessClose').onclick=close
 el('accessButton').onclick=()=>{panel.hidden=false;if(!perks.preview&&!busy)note.textContent='Use your code only on the device you want to link.'}
 panel.onclick=e=>{if(e.target===panel)close()}
 const items={badge:'Developer badge',orbit:'Silver orbit',lab:'Halo crown · Beta'}
 const buttons=new Map<string,HTMLButtonElement>()
 for(const [id,label] of Object.entries(items)){
  const b=document.createElement('button');b.textContent=label
  b.onclick=()=>void sync({op:'equip',item:id,enabled:b.getAttribute('aria-pressed')!=='true'})
  buttons.set(id,b);gear.append(b)
 }
 async function sync(packet:{op:string,code?:string,item?:string,enabled?:boolean,style?:number[]}){
  if(busy)return
  busy=true;note.textContent='Checking access…'
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),9000)
  try{
   const headers=ownerHeaders(packet.op==='activate')
   const r=await fetch('/api/developer',{method:'POST',signal:ctrl.signal,cache:'no-store',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(packet)})
   if(r.status===403){note.textContent='Code invalid or already used.';return}
   if(!r.ok)throw Error()
   const data=await r.json()
   if(!data.preview)throw Error()
   Object.assign(perks,data)
   code.value='';code.blur();form.hidden=true;gear.hidden=false
   el('accessTitle').textContent='DEVELOPER'
   el('accessButton').textContent='DEV MENU'
   el('stage').classList.toggle('owner',!!data.badge)
   for(const [key,b] of buttons)b.setAttribute('aria-pressed',String(!!data[key]))
   note.textContent='All skins unlocked · Equip them in Resonants'
   document.dispatchEvent(new Event('gearChanged'))
  }catch{note.textContent='Access unavailable. Check your connection and try again.'}
  finally{busy=false;clearTimeout(timer)}
 }
 profileStudio(()=>perks,async style=>{await sync({op:"appearance",style});return style.every((v,i)=>perks.appearance[i]===v)})
 form.onsubmit=e=>{e.preventDefault();void sync({op:'activate',code:code.value.trim().toLowerCase()})}
 try{if(ownerHeaders()['X-Reflect-Device'])void sync({op:'read'})}catch{}
}
