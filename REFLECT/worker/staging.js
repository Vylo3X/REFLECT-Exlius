import game from './index.js'
export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url)
    if(url.pathname.startsWith('/api/')){
      const clean=new Request(request)
      clean.headers.delete('oai-authenticated-user-id')
      if(url.pathname==='/api/health'){
        try{
          const status=await env.DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('players','results','rooms','matchmaking','developer_access')").bind().first()
          if(status.n===5)return Response.json({ready:true},{headers:{'Cache-Control':'no-store'}})
        }catch{}
        return Response.json({ready:false},{status:503,headers:{'Cache-Control':'no-store'}})
      }
      return game.fetch(clean,{DB:env.DB},ctx)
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
