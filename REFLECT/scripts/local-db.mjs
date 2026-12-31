// Local D1 subset for preview and tests. Ships neither Node nor SQLite to the worker.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
export function localDB(path=':memory:'){
  const db=new DatabaseSync(path)
  db.exec('BEGIN IMMEDIATE')
  try{
    db.exec('CREATE TABLE IF NOT EXISTS local_migrations(name TEXT PRIMARY KEY)')
    const seen=db.prepare('SELECT name FROM local_migrations WHERE name=?')
    const mark=db.prepare('INSERT INTO local_migrations(name) VALUES (?)')
    for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort()){
      if(seen.get(name))continue
      db.exec(readFileSync('drizzle/'+name,'utf8').replaceAll('--> statement-breakpoint',''))
      mark.run(name)
    }
    db.exec('COMMIT')
  }catch(error){db.exec('ROLLBACK');db.close();throw error}
  return {prepare(sql){
    const s=db.prepare(sql)
    return {bind(...args){return {
      async first(){return s.get(...args)??null},
      async all(){return {results:s.all(...args)}},
      async run(){return {meta:s.run(...args)}},
      execute(){return {meta:s.run(...args)}}
    }}}
  }, async batch(statements){
    db.exec('BEGIN')
    try{
      const out=statements.map(statement=>statement.execute())
      db.exec('COMMIT')
      return out
    }catch(e){db.exec('ROLLBACK');throw e}
  },close(){db.close()}}
}
