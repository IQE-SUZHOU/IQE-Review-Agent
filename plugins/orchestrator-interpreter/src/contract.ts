import {z} from 'zod'
import {randomBytes} from 'node:crypto'
const text=z.string().min(1).max(4096)
const Metadata=z.object({
 msg_id:z.string().regex(/^[A-Z0-9]{26}$/),msg_type:z.literal('command'),schema:z.literal('v1'),
 produced_at:z.string().datetime({offset:true}),task_id:text,sub_task_id:z.string().max(4096).nullable().optional(),
 data_source:z.string().max(4096).nullable().optional(),step_id:z.string().regex(/^[a-z][a-z0-9_]{0,15}$/).optional(),attempt:z.number().int().min(1).max(5),
 idempotency_key:text,ttl_ms:z.number().int().min(1000).max(3600000),
}).strict()
// Business fields are owned by the preset, not by the transport envelope.
export const AgentOutput=z.record(z.string(),z.unknown())
export const Command=z.object({orchestrator:Metadata,agent:AgentOutput}).strict()
export type Command=z.infer<typeof Command>
const DebugCommand=Command.extend({orchestrator:Metadata.passthrough()}).passthrough()
export function parseDebugCommand(value:unknown):Command{return DebugCommand.parse(value)}
export const Result=z.object({
 orchestrator:Metadata.omit({ttl_ms:true}).extend({msg_type:z.literal('result'),data_source:text}),
 agent:AgentOutput,
}).strict()
export type Result=z.infer<typeof Result>
export function validateResult(value:unknown):asserts value is Result{Result.parse(value)}
export function result(command:Command,agent:unknown,source:string):Result{
 const original=command.orchestrator
 const output={orchestrator:{
  msg_id:messageId(),msg_type:'result' as const,schema:'v1' as const,
  produced_at:new Date().toISOString(),task_id:original.task_id,...(original.sub_task_id!==undefined?{sub_task_id:original.sub_task_id}:{}),
  data_source:source,...(original.step_id!==undefined?{step_id:original.step_id}:{}),attempt:original.attempt,idempotency_key:original.idempotency_key,
 },agent:AgentOutput.parse(agent)}
 validateResult(output)
 return output
}
export const deadline=(command:Command)=>Date.parse(command.orchestrator.produced_at)+command.orchestrator.ttl_ms

// ULID encoding: 48-bit millisecond timestamp followed by 80 random bits.
function messageId():string{
 const alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ'
 let bits=(BigInt(Date.now())<<80n)|BigInt('0x'+randomBytes(10).toString('hex')),id=''
 for(let i=0;i<26;i++){id=alphabet[Number(bits&31n)]+id;bits>>=5n}
 return id
}
