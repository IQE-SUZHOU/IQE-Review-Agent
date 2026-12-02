import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Outbound } from './transport/index.js'
export class Store {
 private db:DatabaseSync
 constructor(directory:string) {
  mkdirSync(directory,{recursive:true,mode:0o700})
  this.db=new DatabaseSync(join(directory,'reviewer.sqlite'))
  this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
   CREATE TABLE IF NOT EXISTS results (key TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, session TEXT NOT NULL, result TEXT NOT NULL, created_at TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, key TEXT NOT NULL, session TEXT NOT NULL, decision TEXT NOT NULL, evidence TEXT NOT NULL, created_at TEXT NOT NULL);`)
 }
 get(key:string):{fingerprint:string;session:string;result:Outbound}|undefined {
  const row=this.db.prepare('SELECT * FROM results WHERE key=?').get(key)
  return row ? {fingerprint:String(row.fingerprint),session:String(row.session),result:JSON.parse(String(row.result))}:undefined
 }
 save(key:string,fingerprint:string,session:string,result:Outbound,evidence:unknown) {
  this.db.exec('BEGIN IMMEDIATE')
  try {
   this.db.prepare('INSERT INTO results VALUES(?,?,?,?,?)').run(key,fingerprint,session,JSON.stringify(result),new Date().toISOString())
   this.db.prepare('INSERT INTO audit(key,session,decision,evidence,created_at) VALUES(?,?,?,?,?)').run(key,session,JSON.stringify(result.body),JSON.stringify(evidence),new Date().toISOString())
   this.db.exec('COMMIT')
  } catch(e){this.db.exec('ROLLBACK');throw e}
 }
 close(){this.db.close()}
}
