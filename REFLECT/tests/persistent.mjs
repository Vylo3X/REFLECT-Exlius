import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {localDB} from '../scripts/local-db.mjs'
test('saved ratings survive a local server restart',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'reflect-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const file=join(dir,'test.sqlite')
 const first=localDB(file)
 first.prepare('INSERT INTO players(account,slot,name,elo) VALUES(?,?,?,?)').bind('test','slot','Guest',1234).execute()
 first.close()
 const second=localDB(file)
 assert.equal((await second.prepare('SELECT elo FROM players WHERE account=?').bind('test').first()).elo,1234)
 second.close()
})
