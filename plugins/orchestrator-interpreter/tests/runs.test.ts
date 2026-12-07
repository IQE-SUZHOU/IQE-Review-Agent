import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {Processor,processorSchema} from '../src/core.js'
import {Store} from '../src/store.js'
import type {Delivery} from '../src/transport/index.js'
function fixture(execute:ConstructorParameters<typeof Processor>[1]){
 const directory=mkdtempSync(join(tmpdir(),'gateway-runs-')),settings=processorSchema.parse({enabled:true,debugMode:false,timeoutMs:1000,workspaceRoot:directory,stateDirectory:directory,routes:[{id:'review',subscription:'jobs',enabled:true,preset:'preset-test',queue:'isolated.jobs',adapter:'orchestrator_v1',resultQueue:'isolated.reply'}]})
 const processor=new Processor(settings,execute),store=new Store(directory)
 const input={orchestrator:{schema:'v1',msg_id:'01JBQ9E7F9H1K3M5P7R9T2V4W6',msg_type:'command',produced_at:new Date().toISOString(),task_id:'search-task',sub_task_id:'search-sub',step_id:'r1',attempt:2,idempotency_key:'search-key',ttl_ms:600000},agent:{}}
 const controller=new AbortController(),delivery:Delivery={subscription:'jobs',body:Buffer.from(JSON.stringify(input)),signal:controller.signal,properties:{messageId:'delivery-id',correlationId:'correlation-id'} as any,fields:{} as any}
 return {processor,store,input,delivery,controller,close(){processor.close();store.close();rmSync(directory,{recursive:true,force:true})}}
}
test('runs link task identifiers to the original session, persist completion and deduplicate replay',async()=>{
 let unblock!:()=>void,session='';const gate=new Promise<void>(resolve=>{unblock=resolve}),f=fixture(async request=>{session=request.sessionId;await gate;return {answer:'done'}})
 try{const pending=f.processor.handle(f.delivery);await new Promise(resolve=>setImmediate(resolve));const active=f.store.listRuns('search-task',10,0);assert.equal(active.total,1);assert.equal(active.items[0].status,'running');assert.equal(active.items[0].sessionId,session)
  unblock();await pending;await f.processor.handle(f.delivery)
  const run=f.store.listRuns('search-sub',10,0).items[0];assert.equal(run.status,'ok');assert(run.finishedAt);assert.equal(run.stepId,'r1');assert.equal(run.attempt,2);assert.equal(run.messageId,f.input.orchestrator.msg_id);assert.equal(run.deliveryMessageId,'delivery-id');assert.equal(f.store.listRuns('delivery-id',10,0).total,1);assert.equal(run.role,'review');assert.equal(run.preset,'preset-test');assert.equal(f.store.listRuns('search-key',10,0).total,1);assert.equal(f.store.listRuns('correlation-id',10,0).total,1);assert.equal(f.store.listRuns('missing',10,0).total,0);assert.equal(f.store.listRuns('',1,1).items.length,0)
 }finally{unblock();f.close()}
})
test('expired tasks have no fabricated session and cancelled tasks remain traceable',async()=>{
 const expired=fixture(async()=>{throw Error('must not execute')});try{expired.input.orchestrator.produced_at='2026-01-01T00:00:00Z';await expired.processor.handle({...expired.delivery,body:Buffer.from(JSON.stringify(expired.input))});const run=expired.store.listRuns('',10,0).items[0];assert.equal(run.status,'expired');assert.equal(run.sessionId,null)}finally{expired.close()}
 const aborted=fixture(async request=>{await new Promise(resolve=>request.signal.addEventListener('abort',resolve,{once:true}));request.signal.throwIfAborted()})
 try{const pending=aborted.processor.handle(aborted.delivery);await new Promise(resolve=>setImmediate(resolve));aborted.controller.abort();await assert.rejects(pending);assert.equal(aborted.store.listRuns('',10,0).items[0].status,'interrupted')}finally{aborted.close()}
})
test('existing results gain searchable history links without executing or changing cached results',()=>{
 const directory=mkdtempSync(join(tmpdir(),'gateway-legacy-runs-'));try{const db=new DatabaseSync(join(directory,'reviewer.sqlite'));db.exec('CREATE TABLE results(key TEXT PRIMARY KEY,fingerprint TEXT,session TEXT,result TEXT,created_at TEXT);CREATE TABLE audit(id INTEGER PRIMARY KEY,key TEXT,session TEXT,decision TEXT,evidence TEXT,created_at TEXT)');const outgoing={body:{agent:{}},headers:{status:'ok'},correlationId:'old-task'},input={orchestrator:{task_id:'old-task',sub_task_id:'old-sub',idempotency_key:'old-key'}};db.prepare('INSERT INTO results VALUES(?,?,?,?,?)').run('review:old-key','hash','old-session',JSON.stringify(outgoing),'2026-12-01T00:00:00Z');db.prepare('INSERT INTO audit VALUES(?,?,?,?,?,?)').run(1,'review:old-key','old-session','{}',JSON.stringify(input),'2026-12-01T00:00:00Z');db.close()
  const store=new Store(directory);try{assert.equal(store.listRuns('old-task',10,0).items[0].sessionId,'old-session');assert.deepEqual(store.get('review:old-key')?.result,outgoing)}finally{store.close()}
  const reopened=new Store(directory);try{assert.equal(reopened.listRuns('',10,0).total,1)}finally{reopened.close()}
 }finally{rmSync(directory,{recursive:true,force:true})}
})

test('a new processor marks unfinished runs interrupted without altering completed history',async()=>{
 const f=fixture(async()=>({answer:'done'}))
 try{await f.processor.handle(f.delivery);const completed=f.store.listRuns('',10,0).items[0];f.store.startRun({...completed,id:'unfinished',sessionId:'unfinished-session',status:'running',finishedAt:null});f.store.recoverRuns();assert.equal(f.store.getRun('unfinished')?.status,'interrupted');assert.equal(f.store.getRun(completed.id)?.status,'ok')}finally{f.close()}
})
