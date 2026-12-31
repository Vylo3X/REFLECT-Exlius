import {mythicFiles} from './mythic-files.mjs'
import {build} from 'esbuild'
import {bakeBank} from './src/feedback.ts'
import {createHash} from 'node:crypto'
import {cpSync,readFileSync,writeFileSync,readdirSync,rmSync,mkdirSync} from 'node:fs'
// Retain Phaser's asset paths. Serve the existing site from the Worker along
// with the game API, so both use the same origin even without an assets binding.
const resources={}
const include=(name,file)=>{resources['/'+name]=readFileSync(file).toString('base64')}
for(const f of readdirSync('public'))include(f,'public/'+f)
for(const f of readdirSync('exlius'))include('exlius/'+f,'exlius/'+f)
// Make the pads, scenery and posters part of the same versioned response.
// Reserve the original image paths for older clients during rollout.
// Exlius 0.3 caches versioned JS and CSS but cannot add standalone paths.
const fighterImage=name=>'data:image/webp;base64,'+readFileSync('assets/fighters/'+name+'.webp').toString('base64')
const artCSS=(readFileSync('public/design.css','utf8')+readFileSync('src/shop.css','utf8')).replace(/arena-([a-z]+)\.webp/g,(_,id)=>'data:image/webp;base64,'+readFileSync('assets/arenas/'+id+'.webp').toString('base64')).replace(/(mulk|ozen)-face\.webp/g,(_,id)=>fighterImage(id+'-face')).replace(/style-([ab][1-4])\.webp/g,(_,id)=>'data:image/webp;base64,'+readFileSync('assets/styles/'+id+'.webp').toString('base64')).replace('horizon.webp','data:image/webp;base64,'+readFileSync('assets/horizon.webp').toString('base64')).replace(
  /url\(((?:skybreak|volt|ridge|hoverpad|summit)\.webp)\)/g,
  (_,file)=>'url("data:image/webp;base64,'+resources['/'+file]+'")'
)
const badges=readdirSync('assets/ranks').map(file=>{
  const url='data:image/webp;base64,'+readFileSync('assets/ranks/'+file).toString('base64')
  return '.rankIcon[data-rank="'+file.split('.')[0]+'"]{--badge:url("'+url+'")}'
}).join('\n')
resources['/design.css']=Buffer.from(artCSS+'\n'+badges).toString('base64')
for(const [font,w] of [['anton',400],['barlow-condensed',800]]){
  const base='node_modules/@fontsource/'+font
  include(font+'.woff2',base+'/files/'+font+'-latin-'+w+'-normal.woff2')
  include(font+'-license.txt',base+'/LICENSE')
}
include('phaser.js','node_modules/phaser/dist/phaser.min.js')
include('phaser-license.txt','node_modules/phaser/LICENSE.md')
const bank=bakeBank(samples=>{
  const bytes=Buffer.alloc(samples.length*2)
  samples.forEach((sample,i)=>bytes.writeInt16LE(sample,2*i))
  return bytes.toString('base64')
})
// Small menu clips are mono PCM16LE at the same 24 kHz as the impacts.
for(const key of ['tap','select','back','confirm']){
  bank[key]=[readFileSync('assets/menu/'+key+'.pcm').toString('base64')]
}
const client=await build({entryPoints:['src/app.ts'],bundle:true,minify:true,target:['es2020'],
  define:{MYTHIC:JSON.stringify(mythicFiles()),OZEN_SHEET:JSON.stringify(fighterImage('ozen')),MULK_SHEET:JSON.stringify(fighterImage('mulk')),REFLECT_SFX:JSON.stringify(bank)},write:false})
resources['/game.js']=Buffer.from(client.outputFiles[0].contents).toString('base64')
// Older phones may still hold the CPU-only page's game.js and stylesheet.
// Give each build's UI assets content-based URLs, keeping the old paths valid.
let page=readFileSync('public/index.html','utf8')
let gameUrl
for(const name of ['game.js','design.css']){
  const key='/'+name,revision=createHash('sha256').update(resources[key]).digest('hex').slice(0,12)
  const url='/'+revision+'-'+name
  if(name==='game.js')gameUrl=url
  page=page.replace('"'+name+'"',JSON.stringify(url))
}
resources['/index.html']=Buffer.from(page).toString('base64')
const worker=await build({entryPoints:['worker/index.js'],bundle:true,format:'esm',minify:true,target:'es2022',
  define:{GAME_URL:JSON.stringify(gameUrl)},write:false,banner:{js:'const ASSETS='+JSON.stringify(resources)+';'}})
rmSync('dist',{recursive:true,force:true})
mkdirSync('dist/server',{recursive:true})
mkdirSync('dist/.openai',{recursive:true})
cpSync('.openai/hosting.json','dist/.openai/hosting.json')
cpSync('drizzle','dist/.openai/drizzle',{recursive:true})
writeFileSync('dist/server/index.js',worker.outputFiles[0].contents)

// Keep large game assets outside the independent Worker's script.
const cloud='dist/cloud',staticDir=cloud+'/static'
mkdirSync(staticDir,{recursive:true})
for(const [name,data] of Object.entries(resources)){
  if(name.startsWith('/exlius/'))continue // The signed launcher still targets the original service.
  writeFileSync(staticDir+name,Buffer.from(data,'base64'))
  if(['/game.js','/design.css'].includes(name)){
    const revision=createHash('sha256').update(data).digest('hex').slice(0,12)
    writeFileSync(staticDir+'/'+revision+'-'+name.slice(1),Buffer.from(data,'base64'))
  }
}
await build({entryPoints:['worker/staging.js'],bundle:true,format:'esm',target:'es2022',
  define:{GAME_URL:JSON.stringify(gameUrl),ASSETS:'{}'},outfile:cloud+'/worker.mjs'})
