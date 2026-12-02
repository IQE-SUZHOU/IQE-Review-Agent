import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,readFile,readdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {load} from 'js-yaml'
// @ts-expect-error Local executable migration is plain JavaScript.
import {migrateProfile} from '../../scripts/migrate-profile.mjs'
test('legacy profile migration preserves settings, backs up once and is idempotent',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pipeline-profile-')),path=join(dir,'cordis.patch.yml')
 const legacy=[{id:'other-plugin',config:{keep:'unchanged'}},{id:'iqe-reviewer-mq',config:{settings:{enabled:true,debugMode:true,broker:{host:'broker.example',port:5672,vhost:'ci',username:'fixture-user',password:'fixture-secret',tls:false},queue:'q.agent.reviewer.gate3',resultExchange:'ci.result',resultRoutingKey:'ci.result.reviewer.gate3',agentPreset:'custom-reviewer',rubric:'Custom rubric',concurrency:3}}}]
 try{
  await writeFile(path,JSON.stringify(legacy));await migrateProfile(path)
  const text=await readFile(path,'utf8'),rows=load(text) as any[]
  assert.deepEqual(rows[0],legacy[0]);assert(!rows.some(r=>r.id==='iqe-reviewer-mq'))
  const mq=rows.find(r=>r.id==='mq-transport').config.settings;assert.equal(mq.broker.password,'fixture-secret');assert.deepEqual(mq.subscriptions,[])
  const presets=rows.find(r=>r.id==='agent-presets').config.settings.presets;assert.equal(presets[0].id,'custom-reviewer');assert.equal(presets[0].prompt,'Custom rubric')
  const processor=rows.find(r=>r.id==='orchestrator-interpreter').config.settings;assert.equal(processor.routes[0].queue,'q.agent.reviewer.gate3');assert(processor.debugMode);assert.equal(processor.routes[0].preset,'custom-reviewer');assert.equal(processor.routes[0].resultRoutingKey,'ci.result.reviewer.gate3')
  assert.equal((await readdir(dir)).filter(p=>p.endsWith('.bak')).length,1)
  await migrateProfile(path);assert.equal(await readFile(path,'utf8'),text);assert.equal((await readdir(dir)).length,2)
 }finally{await rm(dir,{recursive:true,force:true})}
})
