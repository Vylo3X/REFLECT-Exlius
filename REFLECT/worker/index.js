import {original} from './move.js'
import {developer,marks} from './developer.js'
import {OVERDRIVE} from '../src/match.ts'
import {queue} from './queue.js'
import {room} from './rooms.js'
import {identity,player,withPeak} from './players.js'
const types={apk:'application/vnd.android.package-archive',mp3:'audio/mpeg',js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',woff2:'font/woff2',txt:'text/plain',webp:'image/webp',png:'image/png'}
const response=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
// Guests can establish a ranked identity without a hosted account. Never
// accept an account name in the packet or persist the browser's credential.
async function guestRank(req){
  const token=req.headers.get('X-Reflect-Guest')
  if(!token||!/^[0-9a-f]{64}$/.test(token))return null
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))
  return 'guest-rank:'+Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
}
// Cosmetic eligibility never changes the seat identity or combat statistics.
async function cosmetics(env,req,packet,user){
 const dev=await marks(env,req)
 const skin=packet?.card?.skin
 if(skin===undefined)return dev
 if(skin===2&&dev.badge!==undefined)return {...dev,chrome:1}
 if(dev.badge!==undefined)dev.chrome=0
 if(skin===3&&dev.badge!==undefined&&[8,18,19].includes(packet.card.kit))return {...dev,skin:3}
 if(skin!==1)return dev
 if(dev.badge!==undefined)return {...dev,sport:1}
 const id=user||await guestRank(req)
 if(!id)return dev
 const row=await env.DB.prepare('SELECT rated FROM players WHERE account=?').bind(id).first()
 return row?.rated>=3?{sport:1}:dev
}
export default {
  async fetch(req,env,ctx){
    const url=new URL(req.url)
    if(url.pathname.startsWith('/api/move/'))return original(req,env)
    const dev=url.pathname==='/api/developer'
    const account=url.pathname==='/api/player'
    const search=url.pathname==='/api/queue'
    if(dev||account||search||url.pathname==='/api/room'){
      const origin=req.headers.get('Origin')
      if(origin&&origin!==url.origin)return response({error:'Open the game directly.'},403)
      if(req.method!=='POST')return response({error:'POST required.'},405)
      if(!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>6500)
        return response({error:'Invalid packet.'},400)
      let packet
      try{
        const raw=await req.text()
        if(raw.length>6500)throw Error()
        packet=JSON.parse(raw)
      }catch{return response({error:'Invalid packet.'},400)}
      if(dev){
        try{const result=await developer(env,req,packet);return response(result.body,result.status)}
        catch{return response({error:'Access check unavailable.'},503)}
      }
      // Both clients must predict the same boosted speed as the server.
      // Let games in progress finish and keep profile access independent.
      const entering=search?packet?.op==='start'||packet?.op==='poll':
        !account&&['create','join','ready','again'].includes(packet?.op)
      if(entering&&(packet.falseReflection!==true||packet.shield!==true||packet.iceLock!==true||packet.overdrive!==OVERDRIVE))
        return response({error:'Refresh the game to play with ONYX, RIME, MULK and OZEN.'},409)
      const user=identity(req)
      const rated=search?packet?.pool==='ranked'||['board','cancel'].includes(packet?.op)
        :account?packet?.op==='read':typeof packet?.code==='string'&&/^m[a-f0-9]{32}$/.test(packet.code)
      const device=!user&&rated?await guestRank(req):null
      if(search){
        try{
          const result=await queue(env.DB,user||device,packet,Date.now,!!device,packet?.op==='start'?await cosmetics(env,req,packet,user):{})
          return response(result.body,result.status)
        }catch{return response({error:'Matchmaking unavailable. Try again.'},503)}
      }
      if(account){
        try{
          if(device){
            const rating=await env.DB.prepare('SELECT elo,rated,victories FROM players WHERE account=?').bind(device).first()
            return response({signed:false,rating:await withPeak(env.DB,device,rating)})
          }
          const result=await player(env.DB,user,packet)
          if(env.moved&&result.body)delete result.body.signOutPath
          return response(result.body,result.status)
        }catch{return response({error:'Player sync unavailable.'},503)}
      }
      // An older open tab has no way to show the ballot. Tell that player
      // how to update before occupying either seat in a new room.
      if((packet?.op==='create'||packet?.op==='join')&&packet.mapVoting!==true)
        return response({error:'Refresh the game to enable map voting.'},409)
      try{
        const result=await room(env.DB,packet,Date.now,user||device,['create','join'].includes(packet?.op)?await cosmetics(env,req,packet,user):{},ctx)
        return response(result.body,result.status)
      }catch{return response({error:'Room service unavailable.'},503)}
    }
    const path=['/','/online','/online/'].includes(url.pathname)?'/index.html':url.pathname.replace(/^\/[0-9a-f]{12}-(game\.js|design\.css)$/, '/$1')
    if(!Object.hasOwn(ASSETS,path)||!['GET','HEAD'].includes(req.method))return new Response('Not found',{status:404})
    const ext=path.split('.').pop()
    const headers={'Content-Type':types[ext]+(['txt','html','js','css'].includes(ext)?'; charset=utf-8':''),
      'Cache-Control':ext==='html'||path.startsWith('/exlius/')?'no-store':['css','js'].includes(ext)?'no-cache':'public, max-age=86400',
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
    if(req.method==='HEAD')return new Response(null,{headers})
    // During deployment an old HTML page can request a script from the new
    // Worker. Never run a new client against stale menu markup.
    if(path==='/game.js'&&url.pathname!==path&&url.pathname!==GAME_URL){
      headers['Cache-Control']='no-store'
      return new Response(recoverPage,{headers})
    }
    const bytes=atob(ASSETS[path]),data=new Uint8Array(bytes.length)
    for(let i=0;i<bytes.length;i++)data[i]=bytes.charCodeAt(i)
    return new Response(data,{headers})
  }
}

// Keep /online and any sign-in return parameters. If two releases are still
// overlapping, give the player a way to retry without an automatic reload loop.
const recoverPage=`(()=>{
  const next=new URL(location.href)
  if(!next.searchParams.has('_refresh')){
    next.searchParams.set('_refresh','1')
    location.replace(next.href)
    return
  }
  const retry=document.createElement('button')
  retry.textContent='UPDATE READY · TAP TO REFRESH'
  retry.style.cssText='padding:16px;background:#61eee1;color:#121211;font:bold 16px sans-serif'
  retry.onclick=()=>location.reload()
  const screen=document.getElementById('load')||document.body
  screen.replaceChildren(retry)
})()`
