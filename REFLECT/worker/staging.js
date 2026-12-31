import {session,accept,ownerGrant} from './move.js'
import game from './index.js'
export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url)
    if(url.pathname.startsWith('/api/')){
      if(url.pathname==='/api/move/claim')return accept(request,env)
      if(url.pathname.startsWith('/api/move/'))return new Response(null,{status:404})
      const clean=new Request(request)
      clean.headers.delete('oai-authenticated-user-id')
      if(url.pathname==='/api/health'){
        try{
          const status=await env.DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('players','results','rooms','matchmaking','developer_access','moved_profiles','move_tickets')").bind().first()
          if(status.n===7)return Response.json({ready:true},{headers:{'Cache-Control':'no-store'}})
        }catch{}
        return Response.json({ready:false},{status:503,headers:{'Cache-Control':'no-store'}})
      }
      const {account}=await session(clean,env.DB)
      if(account)clean.headers.set('oai-authenticated-user-id',account)
      return game.fetch(clean,{DB:env.DB,EXL_OWNER_HASH:ownerGrant,moved:true},ctx)
    }
    if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405})
    if(['/','/online','/online/'].includes(url.pathname))url.pathname='/index.html'
    const asset=await env.STATIC.fetch(new Request(url,request))
    const out=new Response(asset.body,asset)
    out.headers.set('X-Robots-Tag','noindex')
    out.headers.set('X-Content-Type-Options','nosniff')
    if(url.pathname.endsWith('.html'))out.headers.set('Cache-Control','no-store')
    return out
  }
}
