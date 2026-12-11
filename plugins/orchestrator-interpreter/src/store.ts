import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type {PromptSnapshot} from './presets/prompts.js'
import type {Run} from './runs.js'
import type { Outbound } from './transport/index.js'
export class Store {
 private db:DatabaseSync
 constructor(directory:string) {
  mkdirSync(directory,{recursive:true,mode:0o700})
  this.db=new DatabaseSync(join(directory,'reviewer.sqlite'))
  const hadRuns=!!this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='runs'").get()
  this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
   CREATE TABLE IF NOT EXISTS results (key TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, session TEXT NOT NULL, result TEXT NOT NULL, created_at TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, key TEXT NOT NULL, session TEXT NOT NULL, decision TEXT NOT NULL, evidence TEXT NOT NULL, created_at TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, data TEXT NOT NULL);
   CREATE INDEX IF NOT EXISTS runs_started ON runs(json_extract(data,'$.startedAt') DESC);
   CREATE TABLE IF NOT EXISTS run_prompts (run_id TEXT PRIMARY KEY, data TEXT NOT NULL);
   CREATE INDEX IF NOT EXISTS audit_key ON audit(key);`)
  if(!hadRuns){
   // Recover existing result-to-session links without replaying messages or inventing preset identity.
   for(const row of this.db.prepare('SELECT r.*,a.evidence FROM results r LEFT JOIN audit a ON a.key=r.key').all()){
    const output=JSON.parse(String(row.result)),input=row.evidence?JSON.parse(String(row.evidence)):null,meta=input?.orchestrator??{},role=String(row.key).split(':')[0]
    this.db.prepare('INSERT OR IGNORE INTO runs VALUES(?,?)').run(String(row.session),JSON.stringify({id:String(row.session),role,preset:'Unknown (historical)',queue:'',taskId:meta.task_id??output.correlationId??null,subTaskId:meta.sub_task_id??null,stepId:meta.step_id??null,attempt:meta.attempt??null,messageId:meta.msg_id??null,deliveryMessageId:null,correlationId:output.correlationId??null,idempotencyKey:meta.idempotency_key??String(row.key).slice(role.length+1),sessionId:output.headers?.status==='expired'?null:String(row.session),startedAt:String(row.created_at),finishedAt:String(row.created_at),status:output.headers?.status??'ok',error:null}))
   }
  }
 }
 get(key:string):{fingerprint:string;session:string;result:Outbound}|undefined {
  const row=this.db.prepare('SELECT * FROM results WHERE key=?').get(key)
  return row ? {fingerprint:String(row.fingerprint),session:String(row.session),result:JSON.parse(String(row.result))}:undefined
 }
 responseForRun(id:string):Outbound|null{
  const row=this.db.prepare('SELECT result FROM results WHERE session=?').get(id)
  return row?JSON.parse(String(row.result)):null
 }
 saveRunPrompt(id:string,snapshot:PromptSnapshot){this.db.prepare('INSERT OR IGNORE INTO run_prompts VALUES(?,?)').run(id,JSON.stringify(snapshot))}
 runPrompt(id:string):PromptSnapshot|null{const row=this.db.prepare('SELECT data FROM run_prompts WHERE run_id=?').get(id);return row?JSON.parse(String(row.data)):null}
 startRun(run:Run){this.db.prepare('INSERT INTO runs VALUES(?,?)').run(run.id,JSON.stringify(run))}
 getRun(id:string):Run|undefined{const row=this.db.prepare('SELECT data FROM runs WHERE id=?').get(id);return row?JSON.parse(String(row.data)):undefined}
 finishRun(id:string,status:string,error:string|null=null){const run=this.getRun(id);if(run)this.db.prepare('UPDATE runs SET data=? WHERE id=?').run(JSON.stringify({...run,status,error,finishedAt:new Date().toISOString()}),id)}
 recoverRuns(){for(const row of this.db.prepare("SELECT id FROM runs WHERE json_extract(data,'$.status')='running'").all())this.finishRun(String(row.id),'interrupted','The host stopped before execution settled.')}
 activeRuns(limit=5){
  const where="json_extract(data,'$.status')='running'"
  const items=this.db.prepare(`SELECT data FROM runs WHERE ${where} ORDER BY json_extract(data,'$.startedAt') DESC,id DESC LIMIT ?`).all(limit).map(row=>JSON.parse(String(row.data)) as Run)
  const total=Number(this.db.prepare(`SELECT count(*) AS count FROM runs WHERE ${where}`).get()!.count)
  return {items,total}
 }
 listRuns(search:string,limit:number,offset:number){
  // Search identifiers and labels only, never serialized message bodies or credentials.
  const where="instr(lower(coalesce(json_extract(data,'$.taskId'),'')||' '||coalesce(json_extract(data,'$.subTaskId'),'')||' '||coalesce(json_extract(data,'$.stepId'),'')||' '||coalesce(json_extract(data,'$.messageId'),'')||' '||coalesce(json_extract(data,'$.deliveryMessageId'),'')||' '||coalesce(json_extract(data,'$.correlationId'),'')||' '||json_extract(data,'$.idempotencyKey')||' '||coalesce(json_extract(data,'$.sessionId'),'')||' '||json_extract(data,'$.role')||' '||json_extract(data,'$.preset')),lower(?))>0"
  const items=this.db.prepare(`SELECT data FROM runs WHERE ${where} ORDER BY json_extract(data,'$.startedAt') DESC,id DESC LIMIT ? OFFSET ?`).all(search,limit,offset).map(row=>JSON.parse(String(row.data)) as Run)
  const total=Number(this.db.prepare(`SELECT count(*) AS count FROM runs WHERE ${where}`).get(search)!.count)
  return {items,total,limit,offset}
 }
 save(key:string,fingerprint:string,session:string,result:Outbound,evidence:unknown,runId?:string,status='ok',error:string|null=null) {
  this.db.exec('BEGIN IMMEDIATE')
  try {
   this.db.prepare('INSERT INTO results VALUES(?,?,?,?,?)').run(key,fingerprint,session,JSON.stringify(result),new Date().toISOString())
   this.db.prepare('INSERT INTO audit(key,session,decision,evidence,created_at) VALUES(?,?,?,?,?)').run(key,session,JSON.stringify(result.body),JSON.stringify(evidence),new Date().toISOString())
   if(runId)this.finishRun(runId,status,error)
   this.db.exec('COMMIT')
  } catch(e){this.db.exec('ROLLBACK');throw e}
 }
 close(){this.db.close()}
}
