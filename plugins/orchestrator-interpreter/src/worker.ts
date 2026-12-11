import {composePrompt,type PromptSnapshot} from './presets/prompts.js'
import {renderPrompt} from '@deepseek-ai/dsh-system-prompt'
import type {Context} from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-api-session-controller'
import type {} from '@deepseek-ai/dsh-workspace'
import type {} from '@deepseek-ai/dsh-session-persistence'
import type {} from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from './presets/index.js'
import {SessionId} from '@deepseek-ai/dsh-session'
import {MessageId,ReasoningEffortId,freezeMessage,type ContextFormed} from '@deepseek-ai/dsh-llm'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {ResultReport} from './report.js'
import type {ToolDefinition} from '@deepseek-ai/dsh-tools'
import type {Execution} from './core.js'
declare module '@deepseek-ai/dsh-llm'{interface MessageSourceMap{'iqe-processor':{kind:'iqe-processor'}&ContextFormed}}
export async function executePreset(ctx:Context,workspaceRoot:string,request:Execution):Promise<unknown>{
 const {signal,sessionId:id}=request;signal.throwIfAborted()
 const preset=await ctx.presetCatalog.resolve(request.preset)
 const snapshot:PromptSnapshot={...composePrompt(preset),preset:structuredClone(preset),settingsRevision:preset.settingsRevision,capturedAt:new Date().toISOString()}
 const cwd=resolve(workspaceRoot,id);await mkdir(cwd,{recursive:true,mode:0o700})
 const workspace=await ctx.workspaceRegistry.create(cwd)
 await ctx.sessionController.create({sessionId:SessionId(id),workspaceId:workspace.id,agentPreset:preset.id})
 const resolved=await ctx.sessionController.resolveAgent(SessionId(id));if('error' in resolved)throw resolved.error
 const {agent}=resolved
 // Select only this session model; never mutate the deployment-wide default.
 if(preset.provider&&preset.model)agent.model.select({provider:preset.provider,model:preset.model,...(preset.reasoningEffort?{reasoningEffort:ReasoningEffortId(preset.reasoningEffort)}:{})})
 const report=new ResultReport(preset.outputSchema)
 const releases=[agent.ctx.tools.restrict({allow:preset.tools})]
 // This scoped tool is always available, independent of the optional task tools.
 releases.push(agent.ctx.tools.register({
  name:'report_result',description:'Submit the final business JSON object for this task. Follow the parameter schema. Correct validation errors and resubmit until accepted is true. Do not include an orchestrator envelope. After acceptance, stop working.',
  parameters:report.schema as ToolDefinition['parameters'],
  output:{schema:{type:'object',additionalProperties:true},render:(_args,value)=>[{type:'text',text:JSON.stringify(value)}]},
  execute:async(args)=>{signal.throwIfAborted();return report.submit(args)},
 }))
 let captured=false
 releases.push(agent.ctx.on('system-prompt/assemble',async(_assembly,context,next)=>{
  const assembly=await next()
  const persona=assembly.sections.find(section=>section.name==='deployment:persona-prefix')
  if(persona){persona.text=snapshot.text;persona.interpolate=false}else assembly.sections.unshift({name:'gateway:preset',text:snapshot.text,interpolate:false})
  if(!captured){if(context.modelSelection)agent.model.select(context.modelSelection);request.recordPrompt?.({...snapshot,systemPrompt:renderPrompt({...assembly,tools:[]}),modelSelection:context.modelSelection});captured=true}
  return assembly
 }))
 let failed=false,failure:unknown
 const off=ctx.on('agent/error',event=>{if(event.agent===agent){failed=true;failure=event.error}})
 const abort=()=>agent.cancel({kind:'user'},{keepInbox:false});signal.addEventListener('abort',abort,{once:true})
 try{
  signal.throwIfAborted()
  agent.followup(freezeMessage({id:MessageId('processor:'+id),role:'user',content:[{type:'text',text:JSON.stringify(request.input)}],source:{kind:'iqe-processor',form:'relay'}}))
  await agent.whenIdle();signal.throwIfAborted()
  if(failed&&!report.accepted)throw failure instanceof Error?failure:new Error('DSH preset execution failed: '+String(failure))
  const value=report.result();await ctx.sessionPersistence.flush();return value
 }finally{
  signal.removeEventListener('abort',abort)
  if(signal.aborted){abort();await agent.whenIdle()}
  off();for(const release of releases.reverse())release()
  await ctx.sessionPersistence.flush()
 }
}
