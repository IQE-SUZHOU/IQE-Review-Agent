import {z} from 'zod'
import {Command,AgentOutput,type Command as CommandContext} from './contract.js'
const text=z.string().min(1).max(4096)
const stage=z.enum(['monitor','triage','reviewer','remediation','reproduction','regression','ticketing','reporting'])
const headersSchema=z.object({
 'x-ci-schema':z.literal('v4'),task_id:text,stage,mode:text,
 step_id:z.string().regex(/^[a-z][a-z0-9_]{0,15}$/),attempt:z.number().int().min(1).max(5),
 idempotency_key:z.string().regex(/^[A-Za-z0-9_-]+:[a-z][a-z0-9_]*:[0-9]+$/),
 produced_at:z.string().datetime({offset:true}),ttl_ms:z.number().int().min(1000).max(3600000),
 msg_id:z.string().regex(/^[A-Z0-9]{26}$/).optional(),correlation_id:text.optional(),run_id:text.nullable().optional(),
 scenario_hint:z.string().max(64).nullable().optional(),produced_by:text.optional(),
})
const echo=z.object({task_id:text,step_id:text.nullable().optional(),attempt:z.number().int().min(1).max(5).nullable().optional()}).passthrough()
const bodySchema=z.object({orchestrator:echo,agent:AgentOutput}).strict()
export interface WireV4{headers:z.infer<typeof headersSchema>;context:CommandContext}
export function parseWireV4(body:unknown,headers:unknown,messageId:unknown,debug=false):WireV4{
 const h=headersSchema.parse(headers),b=(debug?bodySchema.passthrough():bodySchema).parse(body)
 for(const key of ['task_id','step_id','attempt'] as const)if(b.orchestrator[key]!=null&&b.orchestrator[key]!==h[key])throw new Error('Command body/header mismatch: '+key)
 // Reuse the internal execution context for TTL, history and deduplication. The
 // original wire body, not this internal representation, reaches the preset.
 const context=Command.parse({orchestrator:{msg_id:h.msg_id??messageId,msg_type:'command',schema:'v1',produced_at:h.produced_at,task_id:h.task_id,step_id:h.step_id,attempt:h.attempt,idempotency_key:h.idempotency_key,ttl_ms:h.ttl_ms},agent:b.agent})
 return {headers:h,context}
}
export function wireV4Result(wire:WireV4,report:unknown,status:string,error:{code:string;message:string}|undefined,durationMs:number,id:string,at:string){
 const h=wire.headers
 return {
  messageId:id,correlationId:h.correlation_id??h.task_id,
  body:error?{}:{orchestrator:{task_id:h.task_id,step_id:h.step_id,attempt:h.attempt,produced_by:h.stage,duration_ms:durationMs},agent:AgentOutput.parse(report)},
  headers:{'x-ci-schema':'v4',msg_id:id,task_id:h.task_id,stage:h.stage,mode:h.mode,step_id:h.step_id,attempt:h.attempt,idempotency_key:h.idempotency_key,produced_at:at,produced_by:h.stage,correlation_id:h.correlation_id??h.task_id,...(h.run_id!=null?{run_id:h.run_id}:{}),'x-ci-status':status,'x-ci-duration-ms':durationMs,...(error?{'x-ci-error-code':error.code,'x-ci-error-detail':error.message}:{})},
 }
}
