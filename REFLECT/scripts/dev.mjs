import {createServer} from 'node:http'
import site from '../dist/server/index.js'
import {localDB} from './local-db.mjs'
import {mkdirSync} from 'node:fs'
mkdirSync('.local',{recursive:true,mode:0o700})
const DB=localDB('.local/reflect.sqlite')
const args=process.argv.slice(2)
const param=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]:fallback
createServer(async(req,res)=>{
  try{
    const chunks=[]
    for await(const chunk of req)chunks.push(chunk)
    delete req.headers["oai-authenticated-user-id"]
    const request=new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,
      body:chunks.length?Buffer.concat(chunks):undefined})
    const out=await site.fetch(request,{DB})
    res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()))
  }catch{res.writeHead(500);res.end()}
}).listen(Number(param('--port',process.env.PORT||4173)),param('--host','127.0.0.1'),()=>console.log('Reflect preview ready'))
