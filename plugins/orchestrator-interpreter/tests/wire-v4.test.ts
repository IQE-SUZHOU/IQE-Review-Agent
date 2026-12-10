import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Processor,processorSchema,type Execution} from '../src/core.js'
import {RejectMessage,type Delivery} from '../src/transport/index.js'
const body=()=>({orchestrator:{task_id:'task-1',run_id:'run-1',step_id:'gate2',attempt:1,scenario_hint:null},agent:{evidence:['Unchanged input'],extension:{retained:true}}})
const headers=()=>({'x-ci-schema':'v4',msg_id:'01JBQ9E7F9H1K3M5P7R9T2V4W6',correlation_id:'correlation-1',task_id:'task-1',run_id:'run-1',stage:'reviewer',mode:'gate2',step_id:'gate2',attempt:1,idempotency_key:'task-1:gate2:1',produced_at:new Date().toISOString(),ttl_ms:60000})
const delivery=(b:unknown=body(),h:Record<string,unknown>=headers()):Delivery=>({body:Buffer.from(JSON.stringify(b)),fields:{routingKey:'q.fixture'} as any,properties:{messageId:'fixture',headers:h},subscription:'jobs',signal:new AbortController().signal})
function setup(execute:(request:Execution)=>Promise<unknown>,debugMode=false){
 const dir=mkdtempSync(join(tmpdir(),'wire-v4-'))
 const settings=processorSchema.parse({enabled:true,debugMode,timeoutMs:1000,workspaceRoot:dir,stateDirectory:dir,routes:[{id:'review',enabled:true,subscription:'jobs',preset:'fixed',adapter:'orchestrator_v4',resultQueue:'q.fixture.reply'}]})
 const processor=new Processor(settings,execute)
 return {processor,settings,close(){this.processor.close();rmSync(dir,{recursive:true,force:true})}}
}
test('v4 preserves complete input and publishes two-part business output with v4 headers',async()=>{
 let request:Execution|undefined;const report={verdict:'approve',checks:{synthetic:true}}
 const s=setup(async r=>{request=r;return report})
 try{const b=body(),h=headers(),out=await s.processor.handle(delivery(b,h)),output=out.body as any
  assert.deepEqual(request!.input,b);assert.equal(request!.preset,'fixed');assert.equal(out.exchange,'');assert.equal(out.routingKey,'q.fixture.reply')
  assert.deepEqual(output.agent,report);assert.deepEqual(Object.keys(output).sort(),['agent','orchestrator'])
  assert.equal(output.orchestrator.task_id,h.task_id);assert.equal(output.orchestrator.produced_by,'reviewer')
  for(const key of ['task_id','step_id','attempt','idempotency_key','stage','mode','run_id'])assert.equal(out.headers![key],(h as any)[key])
  assert.equal(out.correlationId,'correlation-1');assert.equal(out.headers!['x-ci-schema'],'v4');assert.equal(out.headers!['x-ci-status'],'ok')
  assert.notEqual(out.messageId,h.msg_id);assert.equal(out.headers!.msg_id,out.messageId);assert(!('ttl_ms' in out.headers!));assert(!('schema' in output.orchestrator))
 }finally{s.close()}
})
test('v4 requires identity headers in normal and Debug modes without coercion',async()=>{
 for(const debug of [false,true]){const s=setup(async()=>{throw Error('Must not execute')},debug)
  try{for(const key of ['x-ci-schema','task_id','stage','mode','step_id','attempt','idempotency_key','produced_at','ttl_ms']){const h:any=headers();delete h[key];await assert.rejects(s.processor.handle(delivery(body(),h)),RejectMessage)}
   await assert.rejects(s.processor.handle(delivery(body(),{...headers(),attempt:'1'})),RejectMessage)
   await assert.rejects(s.processor.handle(delivery({...body(),orchestrator:{...body().orchestrator,task_id:'another-task'}})),RejectMessage)
   await assert.rejects(s.processor.handle(delivery({...body(),orchestrator:{...body().orchestrator,step_id:'other'}})),RejectMessage)
  }finally{s.close()}
 }
})
test('v4 replay after restart retains immutable headers and body without model execution',async()=>{
 let calls=0;const s=setup(async()=>{calls++;return {verdict:'needs_info'}});const d=delivery()
 try{const first=await s.processor.handle(d);s.processor.close();s.processor=new Processor(s.settings,async()=>{calls++;return {}})
  const retry={...d,properties:{...d.properties,headers:{...d.properties.headers,'x-death':[{count:1}]}}}
  assert.deepEqual(await s.processor.handle(retry),first);assert.equal(calls,1)
  await assert.rejects(s.processor.handle({...d,properties:{...d.properties,headers:{...d.properties.headers,stage:'triage'}}}),RejectMessage)
 }finally{s.close()}
})
test('v4 expiry and execution errors use control headers and do not fabricate business reports',async()=>{
 for(const expired of [false,true]){let calls=0;const s=setup(async()=>{calls++;throw Error('Synthetic failure')})
  try{const h=headers();if(expired)h.produced_at='2026-01-01T00:00:00Z'
   const out=await s.processor.handle(delivery(body(),h));assert.deepEqual(out.body,{})
   assert.equal(out.headers!['x-ci-status'],expired?'expired':'retryable');assert.equal(out.headers!['x-ci-error-code'],expired?'timeout':'source_unavailable');assert.equal(calls,expired?0:1)
  }finally{s.close()}
 }
})
