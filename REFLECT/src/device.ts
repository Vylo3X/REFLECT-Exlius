// Allocate a private browser credential only when a guest queues for Ranked.
// Keep the seat binding per tab, so Casual never inherits this identity.
const deviceKey='reflect.ranked.device.v1',seatKey='reflect.ranked.match.v1'
let key='',match=''
try{match=sessionStorage.getItem(seatKey)??''}catch{}
export function guestRankKey(create=false){
  if(!key){
    try{key=localStorage.getItem(deviceKey)??''}catch{}
    if(!/^[0-9a-f]{64}$/.test(key))key=''
  }
  if(!key&&create){
    key=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')
    try{localStorage.setItem(deviceKey,key)}catch{/* In-memory play is still available. */}
  }
  return key
}
export function apiHeaders(rated=false):Record<string,string>{
  const headers:Record<string,string>={'Content-Type':'application/json'}
  if(rated&&guestRankKey())headers['X-Reflect-Guest']=key
  return headers
}
export function rememberRanked(code:string){
  match=code
  try{sessionStorage.setItem(seatKey,code)}catch{}
}
export function matchHeaders(code?:string){return apiHeaders(!!code&&code===match)}

const ownerKey='reflect.owner.v1'
export function ownerHeaders(create=false):Record<string,string>{
 let key:string|null=null
 try{key=localStorage.getItem(ownerKey)}catch{if(create)throw Error();return {}}
 if(create&&!key){
  key=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('')
  localStorage.setItem(ownerKey,key)
 }
 return key?{'X-Reflect-Device':key}:{}
}
