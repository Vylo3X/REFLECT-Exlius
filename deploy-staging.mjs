import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs'
const config=JSON.parse(readFileSync('wrangler.jsonc','utf8'))
const db=config.d1_databases[0]
if(db.database_name!=='reflect-staging-db'||db.binding!=='DB')throw Error('Expected the staging database binding')
function lookup(){
  const list=JSON.parse(execFileSync('wrangler',['d1','list','--json'],{encoding:'utf8',stdio:['ignore','pipe','inherit']}))
  return list.find(item=>item.name===db.database_name)
}
const run=(...args)=>execFileSync('wrangler',args,{stdio:['ignore','inherit','inherit']})
if(!db.database_id){
  let found=lookup()
  if(!found){
    run('d1','create',db.database_name,'--no-update-config')
    found=lookup()
  }
  db.database_id=found?.uuid
}
if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(db.database_id)||!/[1-9a-f]/i.test(db.database_id))
  throw Error('Could not resolve the staging D1 database ID')
const path='.wrangler-staging-'+process.pid+'.json'
writeFileSync(path,JSON.stringify(config),{flag:'wx',mode:0o600})
try{
  run('d1','migrations','apply','DB','--remote','--config',path)
  run('deploy','--config',path)
}finally{unlinkSync(path)}
