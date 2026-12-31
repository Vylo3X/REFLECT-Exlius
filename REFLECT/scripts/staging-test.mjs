import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import worker from '../dist/cloud/worker.mjs'
import {localDB} from './local-db.mjs'
const DB=localDB()
const env={DB,STATIC:{fetch(req){
  const path='dist/cloud/static'+new URL(req.url).pathname
  return existsSync(path)?new Response(readFileSync(path)):new Response(null,{status:404})
}}}
const call=(path,init)=>worker.fetch(new Request('https://stage.test'+path,init),env)
const post=(path,data,origin='https://stage.test')=>call('/api/'+path,{method:'POST',
  headers:{origin,'content-type':'application/json','oai-authenticated-user-id':'untrusted'},
  body:JSON.stringify(data)})
try{
  const html=await (await call('/')).text()
  assert.equal(await (await call('/online')).text(),html)
  const assets=html.match(/\/[0-9a-f]{12}-(?:game\.js|design\.css)/g)
  assert.equal(new Set(assets).size,2)
  for(const path of assets)assert.equal((await call(path)).status,200)
  assert.equal((await call('/exlius/Exlius-3.apk')).status,404)
  assert.equal((await call('/api/health')).status,200)
  assert.deepEqual(await (await post('player',{op:'read'})).json(),{signed:false})
  assert.equal((await post('player',{op:'read'},'https://other.test')).status,403)
  assert.equal((await post('developer',{op:'read'})).status,403)
  const flags={falseReflection:true,shield:true,iceLock:true,overdrive:1.8,mapVoting:true}
  const host=await (await post('room',{...flags,op:'create',card:{name:'Home'}})).json()
  assert.ok(host.code && host.key)
  const guest=await (await post('room',{...flags,op:'join',key:crypto.randomUUID().replaceAll('-',''),code:host.code,card:{name:'Away'}})).json()
  assert.equal(guest.paired,true)
  assert.deepEqual(guest.cards.map(c=>c.name),['Home','Away'])
  console.log('Staging smoke test passed')
}finally{DB.close()}
