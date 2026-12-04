import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {RejectMessage,type Delivery} from '../src/transport/index.js'
import {Processor,roleForSubscription,processorSchema,type Route,type Execution} from '../src/core.js'
const at=()=>new Date().toISOString()
const command=()=>({schema:'v1',msg_id:'01JBQ9E7F9H1K3M5P7R9T2V4W6',msg_type:'command',produced_by:'orchestrator',produced_at:at(),stage:'reviewer',correlation_id:'case-1',run_id:'run-1',case_id:'case-1',step_id:'g2',attempt:1,idempotency_key:'case-1:g2:1',ttl_ms:600000,payload:{mode:'gate2',input:{case_id:'case-1',source:'ci',job:'nightly',signal:'error',rca:'infra',loop_seq:1,requested_focus:null}}})
const route:Route={id:'gate2',enabled:true,subscription:'jobs',routingKey:'ci.cmd.reviewer.gate2',stage:'reviewer',mode:'gate2',preset:'preset-gate2',adapter:'orchestrator_v1',inputMapping:{},outputMapping:{},resultExchange:'ci.result',resultRoutingKey:'ci.result.reviewer.gate2'}
const delivery=(body:unknown,rk='ci.cmd.reviewer.gate2'):Delivery=>({body:Buffer.from(JSON.stringify(body)),fields:{routingKey:rk} as any,properties:{messageId:'fixture-message'},subscription:'jobs',signal:new AbortController().signal})
const decision=()=>({case_id:'case-1',verdict:'approve',reason_code:'ok',requested_info:[]})
function setup(execute:(r:Execution)=>Promise<unknown>,routes=[route]){
 const directory=mkdtempSync(join(tmpdir(),'processor-'));const processor=new Processor({enabled:true,debugMode:false,timeoutMs:1000,workspaceRoot:directory,stateDirectory:directory,routes},execute)
 return {processor,close(){processor.close();rmSync(directory,{force:true,recursive:true})}}
}
test('gate routing selects correct preset and retains reviewer envelope identity',async()=>{
 let request:Execution|undefined;const s=setup(async r=>{request=r;return decision()})
 try{const c=command();const result=await s.processor.handle(delivery(c));assert.equal(request!.preset,'preset-gate2');assert.equal(result.routingKey,'ci.result.reviewer.gate2');assert.equal((result.body as any).payload.output.gate,'gate2');assert.equal((result.body as any).idempotency_key,c.idempotency_key)}finally{s.close()}
})
test('duplicate concurrent messages reuse one durable preset execution',async()=>{
 let calls=0;const s=setup(async()=>{calls++;await new Promise(r=>setImmediate(r));return decision()})
 try{const d=delivery(command());const [a,b]=await Promise.all([s.processor.handle(d),s.processor.handle(d)]);assert.equal(calls,1);assert.deepEqual(a,b)}finally{s.close()}
})
test('a subscription always uses its one fixed preset, independent of message content',()=>{
 const c=command();assert.equal(roleForSubscription([route],'jobs').preset,'preset-gate2')
 assert.throws(()=>roleForSubscription([route],'another-subscription'),RejectMessage)
 assert.throws(()=>roleForSubscription([route,{...route,id:'duplicate'}],'jobs'),RejectMessage)
})
test('JSON messages reach the fixed preset intact and JSON results are returned intact',async()=>{
 const jsonRoute:Route={...route,id:'json',preset:'generic-json',adapter:'raw_json'}
 let input:unknown;const s=setup(async r=>{assert.equal(r.preset,'generic-json');input=r.input;return{answer:'converted'}},[jsonRoute])
 try{const original={arbitrary:{text:'hello'},mode:'anything'};const result=await s.processor.handle(delivery(original,'arbitrary.routing.key'));assert.deepEqual(input,original);assert.deepEqual(result.body,{answer:'converted'})}finally{s.close()}
})
test('preset failures become validated retryable reviewer results',async()=>{
 const s=setup(async()=>{throw Error('fixture failed')})
 try{const result=await s.processor.handle(delivery(command()));assert.equal((result.body as any).payload.status,'retryable')}finally{s.close()}
})

test('reply queue publishes through the default exchange and overrides exchange routing',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'direct-reply-'))
 const settings=processorSchema.parse({enabled:true,debugMode:true,timeoutMs:5000,workspaceRoot:dir,stateDirectory:dir,routes:[{...route,resultQueue:'custom.reply.queue'}]})
 const processor=new Processor(settings,async()=>({verdict:'approve',reason_code:'ok',requested_info:[],checks:[]}))
 try{const output=await processor.handle(delivery(command()));assert.equal(output.exchange,'');assert.equal(output.routingKey,'custom.reply.queue')}finally{processor.close();rmSync(dir,{recursive:true,force:true})}
})
