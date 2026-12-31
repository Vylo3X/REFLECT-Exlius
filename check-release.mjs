import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import game from './REFLECT/dist/server/index.js'
const file=p=>readFileSync(new URL('./REFLECT/exlius/'+p,import.meta.url))
const [tag,build,version,ui,apkHash,uiHash]=Buffer.from(file('release.txt').toString().split('.')[0],'base64').toString().split(' ')
assert.equal(tag,'EXLIUS1')
const sha=b=>createHash('sha256').update(b).digest('hex')
assert.equal(sha(file('Exlius-'+build+'.apk')),apkHash)
assert.equal(sha(file('ui-'+ui+'.txt')),uiHash)
const get=async path=>{
 const response=await game.fetch(new Request(new URL(path,'https://reflect.test/')),{})
 assert.equal(response.status,200,path)
 return Buffer.from(await response.arrayBuffer())
}
const html=(await get('/')).toString()
assert.match(html,/rankGate/)
assert.match(html,/headStrip/)
for(const suffix of ['game.js','design.css']){
 const path=html.match(new RegExp('/[a-f0-9]{12}-'+suffix.replace('.','\\.')))[0]
 const body=await get(path)
 assert.ok(body.length>1000&&body.length<=24000000)
 if(suffix==='design.css')for(const rank of ['Bronze','Silver','Gold','Platinum','Diamond','Prism','Eclipse','Exelion'])assert.ok(body.includes('data-rank="'+rank+'"'),rank)
}
for(const path of ['release.txt','ui-'+ui+'.txt','Exlius-'+build+'.apk'])assert.deepEqual(await get('/exlius/'+path),file(path))
console.log('Verified game bundle, all rank styles and Exlius '+version+' UI '+ui+' release files')
