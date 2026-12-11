import type {PromptSnapshot} from './presets/prompts.js'
import {createHash,randomUUID} from 'node:crypto'
import {z} from 'zod'
import {Diagnostics,errorDetails} from './shared/index.js'
import {RejectMessage,type Delivery,type Outbound} from './transport/index.js'
import {Command,parseDebugCommand,result,validateResult,deadline,type Command as ReviewCommand,type Result} from './contract.js'
import {ReportSubmissionError} from './report.js'
import {Store} from './store.js'
import {parseWireV4,wireV4Result,type WireV4} from './wire-v4.js'
export const routeSchema=z.object({
 id:z.string().regex(/^[a-zA-Z0-9_-]+$/),enabled:z.boolean(),subscription:z.string().min(1),
 queue:z.string().default(''),concurrency:z.number().int().min(1).max(32).default(2),
 useOwnCredentials:z.boolean().default(false),username:z.string().default(''),password:z.string().default(''),
 preset:z.string().min(1),resultSource:z.string().trim().min(1).default('review'),adapter:z.enum(['orchestrator_v4','orchestrator_v1','raw_json']),resultQueue:z.string().default(''),resultExchange:z.string().default(''),resultRoutingKey:z.string().default(''),
}).refine(r=>!!r.resultQueue.trim()||!!(r.resultExchange&&r.resultRoutingKey),'Specify a reply queue or an exchange and routing key')
export const processorSchema=z.object({enabled:z.boolean(),debugMode:z.boolean(),timeoutMs:z.number().int().min(1000).max(3600000),workspaceRoot:z.string().min(1),stateDirectory:z.string().min(1),routes:z.array(routeSchema).max(100)})
 .refine(v=>new Set(v.routes.map(r=>r.id)).size===v.routes.length,'Duplicate role id')
 .refine(v=>new Set(v.routes.filter(r=>r.enabled).map(r=>r.subscription)).size===v.routes.filter(r=>r.enabled).length,'Each subscription must bind exactly one Agent Preset')
 .refine(v=>{const queues=v.routes.filter(r=>r.enabled&&r.queue).map(r=>r.queue);return new Set(queues).size===queues.length},'Different roles must use independent receive queues')
export type Route=z.infer<typeof routeSchema>
export type ProcessorSettings=z.infer<typeof processorSchema>
export interface Execution{preset:string;input:unknown;command?:ReviewCommand;sessionId:string;signal:AbortSignal;recordPrompt?:(snapshot:PromptSnapshot)=>void}
export type Executor=(request:Execution)=>Promise<unknown>
export function roleForSubscription(roles:Route[],subscription:string):Route{
 const rolesForQueue=roles.filter(role=>role.enabled&&role.subscription===subscription)
 if(rolesForQueue.length!==1)throw new RejectMessage('Subscription must bind exactly one enabled Agent Preset')
 return rolesForQueue[0]
}
function fingerprint(value:unknown):string{
 const canonical=(v:any):any=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v
 return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex')
}
export class Processor{
 readonly diagnostics=new Diagnostics()
 private store:Store
 private locks=new Map<string,Promise<void>>()
 constructor(private settings:ProcessorSettings,private execute:Executor){this.store=new Store(settings.stateDirectory);this.store.recoverRuns()}
 close(){this.store.close()}
 async handle(delivery:Delivery):Promise<Outbound>{
  let body:unknown,route:Route,command:ReviewCommand|undefined,input:unknown,wire:WireV4|undefined
  try{
   body=JSON.parse(delivery.body.toString('utf8'));route=roleForSubscription(this.settings.routes,delivery.subscription)
   input=body
   if(route.adapter==='orchestrator_v4'){wire=parseWireV4(body,delivery.properties.headers,delivery.properties.messageId,this.settings.debugMode);command=wire.context}
   if(route.adapter==='orchestrator_v1'){
    const strict=Command.safeParse(body)
    if(this.settings.debugMode){command=parseDebugCommand(body);if(!strict.success)this.diagnostics.add('validation_bypassed',{route:route.id,issues:strict.error.issues})}
    else command=Command.parse(body)
   }
  }catch(error){this.diagnostics.add('validation_error',{error:errorDetails(error),issues:error instanceof z.ZodError?error.issues:undefined});throw error instanceof RejectMessage?error:new RejectMessage(error instanceof Error?error.message:'Invalid JSON command')}
  const identity=command?.orchestrator.idempotency_key??delivery.properties.messageId??(body as any)?.msg_id
  if(typeof identity!=='string'||!identity)throw new RejectMessage('messageId or msg_id is required for idempotency')
  // Namespace by rule: different preset routes must never reuse each other's result.
  const key=route.id+(wire?':v4:':':')+identity,hash=fingerprint({body,input,...(wire?{headers:wire.headers}:{}),route:{...route,password:undefined,username:undefined}})
  const previous=this.locks.get(key)??Promise.resolve();let release!:()=>void
  const held=new Promise<void>(r=>{release=r});const lock=previous.then(()=>held);this.locks.set(key,lock)
  await previous
  let runId:string|undefined
  try{
   delivery.signal.throwIfAborted()
   const cached=this.store.get(key)
   if(cached&&cached.fingerprint!==hash)throw new RejectMessage('Conflicting message under the same idempotency key')
   if(cached){this.diagnostics.add('cached_result',{route:route.id,key});return cached.result}
   const sessionId='processor-'+randomUUID();const timeout=new AbortController()
   const remaining=command?deadline(command)-Date.now():this.settings.timeoutMs
   runId=sessionId
   this.store.startRun({id:sessionId,role:route.id,preset:route.preset,queue:route.queue,taskId:command?.orchestrator.task_id??delivery.properties.correlationId??null,subTaskId:command?.orchestrator.sub_task_id??null,stepId:command?.orchestrator.step_id??null,attempt:command?.orchestrator.attempt??null,messageId:command?.orchestrator.msg_id??delivery.properties.messageId??null,deliveryMessageId:delivery.properties.messageId??null,correlationId:delivery.properties.correlationId??null,idempotencyKey:identity,sessionId:remaining<=0?null:sessionId,startedAt:new Date().toISOString(),finishedAt:null,status:'running',error:null})
   const timer=setTimeout(()=>timeout.abort(new Error('Processor timeout')),Math.max(1,Math.min(remaining,this.settings.timeoutMs)))
   const signal=AbortSignal.any([delivery.signal,timeout.signal])
   let response:unknown
   let status='ok',runError:string|null=null,executionError:{code:string;message:string}|undefined
   try{
    this.diagnostics.add('role_selected',{role:route.id,preset:route.preset,adapter:route.adapter,input})
    if(remaining<=0&&command){status='expired';executionError={code:'timeout',message:'Command TTL elapsed'};response=result(command,{error:executionError},route.resultSource)}
    else{
     const value=await this.execute({preset:route.preset,input,command,sessionId,signal,recordPrompt:snapshot=>this.store.saveRunPrompt(sessionId,snapshot)})
     response=command?result(command,value,route.resultSource):value
    }
   }catch(error){
    runError=timeout.signal.aborted?'Processor execution deadline exceeded':error instanceof Error?error.message:'Preset execution failed'
    delivery.signal.throwIfAborted();this.diagnostics.add('execution_error',errorDetails(error))
    if(!command)throw error
    status=timeout.signal.aborted&&deadline(command)<=Date.now()?'expired':'retryable'
    executionError={code:timeout.signal.aborted?'timeout':error instanceof ReportSubmissionError?'schema_invalid':'source_unavailable',message:timeout.signal.aborted?'Processor execution deadline exceeded':'Preset failed or returned an invalid agent object'}
    response=result(command,{error:executionError},route.resultSource)
   }finally{clearTimeout(timer)}
   delivery.signal.throwIfAborted()
   if(command)validateResult(response)
   const outgoing:Outbound={exchange:route.resultQueue?'':route.resultExchange,routingKey:route.resultQueue||route.resultRoutingKey,body:response,messageId:(command?(response as Result).orchestrator.msg_id:(response as any)?.msg_id)??randomUUID(),correlationId:command?.orchestrator.task_id??delivery.properties.correlationId,headers:command?{status,data_source:route.resultSource,idempotency_key:command.orchestrator.idempotency_key,task_id:command.orchestrator.task_id,...(command.orchestrator.sub_task_id!==undefined?{sub_task_id:command.orchestrator.sub_task_id}:{}),attempt:command.orchestrator.attempt}:undefined}
   if(wire){const r=response as Result;Object.assign(outgoing,wireV4Result(wire,r.agent,status,executionError,Math.max(0,Date.now()-Date.parse(wire.headers.produced_at)),r.orchestrator.msg_id,r.orchestrator.produced_at))}
   this.store.save(key,hash,sessionId,outgoing,input,runId,status,runError)
   this.diagnostics.add('result_ready',outgoing)
   return outgoing
  }catch(error){if(runId)this.store.finishRun(runId,delivery.signal.aborted?'interrupted':'failed',error instanceof Error?error.message:'Execution failed');throw error}
  finally{release();if(this.locks.get(key)===lock)this.locks.delete(key)}
 }
}
