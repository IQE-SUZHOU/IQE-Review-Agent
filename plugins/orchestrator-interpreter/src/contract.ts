import { Ajv2020 } from 'ajv/dist/2020.js'
import { createRequire } from 'node:module'
const addFormats=createRequire(import.meta.url)('ajv-formats')
import envelopeSchema from './schemas/envelope.schema.json' with {type:'json'}
import outputSchema from './schemas/reviewer-output.schema.json' with {type:'json'}
import { z } from 'zod'
import { randomBytes } from 'node:crypto'
const text = z.string().min(1).max(4096)
export const ReviewInput = z.object({
  case_id: text, source: text, job: text, signal: z.enum(['none', 'error']), rca: text,
  confidence: z.number().min(0).max(1).optional(), reproducible: text.optional(),
  ticket_status: text.optional(), ticket_sections: z.record(z.string(), z.unknown()).optional(),
  duplicate_of: z.string().nullable().optional(), evidence_count: z.number().int().nonnegative().optional(),
  requested_focus: z.string().nullable().optional(), loop_seq: z.number().int().min(1).max(5),
}).passthrough() // Preserve key_frames, repro_attempted, verify_result and future evidence.
export const Command = z.object({
 schema:z.literal('v1'),msg_id:z.string().regex(/^[A-Z0-9]{26}$/),msg_type:z.literal('command'),
 produced_by:z.literal('orchestrator'),produced_at:z.string().datetime({offset:true}),
 correlation_id:text,run_id:text,case_id:text,stage:z.literal('reviewer'),step_id:z.string().regex(/^[a-z][a-z0-9_]{0,15}$/),
 attempt:z.number().int().min(1).max(5),idempotency_key:text,ttl_ms:z.number().int().min(1000).max(3600000),
 payload:z.object({mode:z.enum(['gate1','gate2','gate3']),input:ReviewInput}),
}).passthrough().superRefine((v,c)=>{
 if(v.case_id!==v.payload.input.case_id||v.correlation_id!==v.case_id)c.addIssue({code:'custom',message:'case_id and correlation_id must agree'})
 if(v.idempotency_key!==`${v.case_id}:${v.step_id}:${v.attempt}`)c.addIssue({code:'custom',message:'idempotency_key must be case_id:step:attempt'})
})
export type Command = z.infer<typeof Command>
// Debug input retains upstream fields and only validates what runtime bookkeeping needs.
const DebugCommand = z.object({
 case_id:text, run_id:text.optional(), correlation_id:text.optional(),
 msg_id:text.optional(), step_id:text.optional(), idempotency_key:text.optional(),
 attempt:z.number().int().positive().default(1),
 produced_at:z.string().datetime({offset:true}).optional(),
 timestamp:z.string().datetime({offset:true}).optional(),
 ttl_ms:z.number().int().positive().default(600000),
 payload:z.object({input:z.record(z.string(),z.unknown()).default({})}).passthrough(),
}).passthrough()
export function parseDebugCommand(raw:unknown):Command {
 const value=DebugCommand.parse(raw)
 const at=value.produced_at??value.timestamp??new Date().toISOString()
 // This boundary intentionally accepts stage/mode and input shapes outside the strict contract.
 return {...value,msg_id:value.msg_id??randomBytes(13).toString('hex').toUpperCase(),
  run_id:value.run_id??value.case_id,correlation_id:value.correlation_id??value.case_id,
  produced_at:at,timestamp:value.timestamp??at,
  idempotency_key:value.idempotency_key??`${value.case_id}:${value.step_id??'v1'}:${value.attempt}`,
 } as unknown as Command
}
export const Decision = z.object({
  case_id: text, verdict: z.enum(['approve','needs_info','reject']),
  reason_code: z.enum(['ok','insufficient_evidence','inconsistent_evidence','missing_repro','missing_ticket_sections','duplicate_ticket','wrong_path','fix_not_verified','wrong_owner','mock_reject','loop_exhausted']),
  requested_info: z.array(z.string().min(1).max(2000)).max(10).default([]),
  decision:z.enum(['internal','external','none']).optional(),
  checks: z.record(z.string(), z.unknown()).optional(), quality_scores: z.record(z.string(), z.number()).optional(),
  notes: z.string().max(1000).optional(),
}).strict().superRefine((v,c) => {
  if ((v.verdict === 'approve') !== (v.reason_code === 'ok')) c.addIssue({ code:'custom', message:'Only approve uses reason_code=ok' })
  if (v.verdict === 'needs_info' && !v.requested_info.length) c.addIssue({ code:'custom', message:'needs_info requires requested_info' })
})
export type Decision = z.infer<typeof Decision>
export type Failure = { status: 'retryable'|'blocked'|'expired'; error: { code: 'timeout'|'mock_fault'|'schema_invalid'|'schema_mismatch'|'no_evidence'|'disabled'|'source_unavailable'|'quota_exceeded'; message: string } }
// Vendored authoritative schemas from iqe-agent-orchestrator (df00230548c5).
const ajv=new Ajv2020({allErrors:true,strict:false})
addFormats(ajv)
const validateEnvelope=ajv.compile(envelopeSchema)
const validateOutput=ajv.compile(outputSchema)
export function validateResult(value:unknown):void {
 if(!validateEnvelope(value))throw new Error(`Invalid result envelope: ${ajv.errorsText(validateEnvelope.errors)}`)
 const env=value as {stage:string;produced_by:string;payload:{stage:string;status:string;output?:unknown}}
 if(env.stage!=='reviewer'||env.produced_by!=='reviewer'||env.payload.stage!=='reviewer')throw new Error('Result stage must be reviewer')
 if(env.payload.status==='ok'&&!validateOutput(env.payload.output))throw new Error(`Invalid reviewer output: ${ajv.errorsText(validateOutput.errors)}`)
}
export function result(command: Command, outcome: Decision | Failure) {
 const at=new Date().toISOString()
 const mode:string=command.payload.mode
 const gate=mode==='run'?'gate2':mode
 if(!['gate1','gate2','gate3'].includes(gate))throw new Error('Unsupported reviewer gate')
 let payload
 if('verdict' in outcome){
  const decision=Decision.parse(outcome)
  if(decision.case_id!==command.case_id)throw new Error('Result case_id mismatch')
  const {checks,...fields}=decision
  payload={stage:'reviewer',attempt:command.attempt,status:'ok',duration_ms:Math.max(0,Date.now()-Date.parse(command.produced_at)),
   output:{...fields,gate,...(checks?{checks:Object.entries(checks).map(([name,value])=>({name,value}))}:{})}}
 }else payload={stage:'reviewer',attempt:command.attempt,status:outcome.status,error:{code:outcome.error.code,detail:outcome.error.message}}
 const env={schema:'v1',msg_id:randomBytes(13).toString('hex').toUpperCase(),msg_type:'result',produced_by:'reviewer',
  produced_at:at,correlation_id:command.correlation_id,run_id:command.run_id,case_id:command.case_id,stage:'reviewer',
  ...(command.step_id?{step_id:command.step_id}:{}),attempt:command.attempt,idempotency_key:command.idempotency_key,payload}
 validateResult(env)
 return env
}
export type Result = ReturnType<typeof result>
export const deadline = (c: Command) => Date.parse(c.produced_at) + c.ttl_ms
