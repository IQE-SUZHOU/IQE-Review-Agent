import {composePrompt,promptSectionsSchema,businessSections,PROMPT_PARTS,SHARED_INSTRUCTIONS,REPORTING_INSTRUCTIONS,type PromptSections} from './prompts.js'
import {entryListSchema} from '@deepseek-ai/cordis-plugin-include'
import {load} from 'js-yaml'
import {ManagedSkills,managedSkillsSchema,type ManagedSkill} from './skills.js'
import {ApiError} from '../shared/index.js'
import {randomUUID} from 'node:crypto'
import {SessionId} from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-api-session-controller'
import type {} from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-settings'
import {Context,Service,type Volatile} from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import {z as schema} from 'zod'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import {settingsApi,readApi,writeApi,Diagnostics,errorDetails} from '../shared/index.js'
import {DEFAULT_OUTPUT_SCHEMA,REVIEW_OUTPUT_SCHEMA,compileOutputSchema,type OutputSchema} from '../report.js'
import {groupTools,type CatalogTool} from './tool-groups.js'
import {loadProjectPresets,seedProjectPresets,projectPresetId} from './project-presets.js'
export interface Preset{basePreset?:string;id:string;name:string;description:string;provider:string;model:string;reasoningEffort:string;prompt:string;promptSections?:PromptSections;tools:string[];outputSchema:OutputSchema}
export interface PresetSettings{presets:Preset[];skills:ManagedSkill[];projectPresets?:Record<string,string>}
const presetConfig=z.object({basePreset:z.string(),id:z.string(),name:z.string().default(''),description:z.string().default(''),provider:z.string().default(''),model:z.string().default(''),reasoningEffort:z.string().default(''),prompt:z.string().default(''),promptSections:z.any(),tools:z.array(z.string()).default([]),outputSchema:z.any().default(DEFAULT_OUTPUT_SCHEMA)})
const skillConfig=z.object({name:z.string(),description:z.string(),content:z.string(),enabled:z.boolean().default(true),modelInvocable:z.boolean().default(true),userInvocable:z.boolean().default(true)})
export const SettingsSchema=z.object({presets:z.array(presetConfig).default([]),skills:z.array(skillConfig).default([]),projectPresets:z.any().default({})})
export const presetSchema=schema.object({skills:managedSkillsSchema.default([]),projectPresets:schema.record(schema.string(),schema.string()).default({}),presets:schema.array(schema.object({basePreset:schema.string().optional(),id:schema.string().regex(/^[a-zA-Z0-9_-]+$/),name:schema.string().max(200),description:schema.string().max(2000),provider:schema.string(),model:schema.string(),reasoningEffort:schema.string(),prompt:schema.string().max(64000),promptSections:promptSectionsSchema.optional(),tools:schema.array(schema.string().min(1)).max(100),outputSchema:schema.record(schema.string(),schema.unknown()).default(DEFAULT_OUTPUT_SCHEMA).superRefine((value,context)=>{try{compileOutputSchema(value)}catch(error){context.addIssue({code:'custom',message:error instanceof Error?error.message:'Invalid output schema'})}})})).max(50)}).refine(v=>new Set(v.presets.map(p=>p.id)).size===v.presets.length,'Duplicate preset id').refine(v=>v.presets.every(p=>!p.promptSections||!p.prompt.trim()),'Use promptSections or a legacy prompt, not both').refine(v=>v.presets.every(p=>!!p.provider===!!p.model),'Provider and model must both be set or both blank').refine(v=>Object.values(v.projectPresets).every(id=>v.presets.some(p=>p.id===id)),'Project presets cannot be removed')
declare module '@deepseek-ai/cordis'{interface Context{presetCatalog:PresetCatalog}}
export default class PresetCatalog extends Service{
 static inject=['agentPresets','settings','skills','agents']
 static Config=z.object({settings:SettingsSchema.volatile()})
 private disposers=new Map<string,{json:string;dispose:()=>Promise<void>}>()
 private pending=Promise.resolve()
 private projects=loadProjectPresets(value=>{const {id,...definition}=presetSchema.parse({presets:[{...(value as object),id:'project-definition'}]}).presets[0];return definition})
 readonly diagnostics=new Diagnostics()
 statuses:Record<string,string>={}
 private closed=false
 private managedSkills:ManagedSkills
 constructor(ctx:Context,private config:{settings:Volatile<PresetSettings>}){
  super(ctx,'presetCatalog')
  this.managedSkills=new ManagedSkills(ctx)
  readApi(ctx,'/presets-api/skills',()=>this.withSkillScope(scope=>ctx.skills.snapshot({scope,cwd:process.cwd(),signal:AbortSignal.timeout(10000)})))
  readApi(ctx,'/presets-api/skill',async req=>{const name=new URL(req.url??'/','http://localhost').searchParams.get('name');if(!name||!schema.string().max(64).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).safeParse(name).success)throw new ApiError(400,'Invalid skill name');const skill=await this.withSkillScope(scope=>ctx.skills.get(name,{scope,cwd:process.cwd(),signal:AbortSignal.timeout(10000)}));if(!skill)throw new ApiError(404,'Skill not found');return skill})
  readApi(ctx,'/presets-api/output-schema',()=>({default:DEFAULT_OUTPUT_SCHEMA,review:REVIEW_OUTPUT_SCHEMA}))
  readApi(ctx,'/presets-api/prompt-defaults',async()=>({parts:PROMPT_PARTS,shared:SHARED_INSTRUCTIONS,reporting:REPORTING_INSTRUCTIONS,projects:(await this.projects).map(project=>({key:project.key,name:project.preset.name,id:this.config.settings.get().projectPresets?.[project.key],sections:businessSections(project.preset)}))}))
  writeApi(ctx,'/presets-api/prompt-preview',async value=>composePrompt(presetSchema.parse({presets:[value]}).presets[0]))
  ctx.inject(['sessionController'],child=>readApi(child,'/presets-api/models',()=>child.sessionController.modelCatalog()))
  ctx.inject(['tools','agents'],child=>readApi(child,'/presets-api/tools',()=>this.toolCatalog(child)))
  settingsApi(ctx,{namespace:'agent-presets',path:'/presets-api/settings',schema:presetSchema,settings:config.settings,validate:async(next,previous)=>{if(JSON.stringify(next.skills)!==JSON.stringify(previous.skills??[]))await this.validateSkills(next.skills)},preserve:(value,previous)=>({...value as object,skills:(value as PresetSettings).skills??previous.skills??[],projectPresets:previous.projectPresets??{}}),apply:()=>this.applySettings(),status:()=>this.statuses,debug:()=>({status:this.statuses,events:this.diagnostics.snapshot()})})
  ctx.on('settings/document-updated',()=>{void this.applySettings().catch(()=>{})})
  ctx.effect(()=>async()=>{this.closed=true;await this.pending;this.managedSkills.dispose();for(const value of this.disposers.values())await value.dispose();this.disposers.clear()})
  void this.applySettings().catch(()=>{})
 }
 private catalogPending?:Promise<{tools:CatalogTool[];groups:ReturnType<typeof groupTools>}>
 private async toolCatalog(ctx:Context){
  if(this.catalogPending)return this.catalogPending
  this.catalogPending=(async()=>{
   const all=new Map<string,CatalogTool>()
   const collect=(scope?:object)=>{for(const tool of ctx.tools.definitions(scope))if(tool.name!=='report_result')all.set(tool.name,{name:tool.name,description:tool.description??'',...('group' in tool&&typeof tool.group==='string'?{group:tool.group}:{})})}
   collect();for(const agent of ctx.agents.list())collect(agent)
   // Most DSH tools are agent-scoped: inspect an idle temporary scope, never execute a tool or call a model.
   const roster=await ctx.agentPresets.list()
   const preset=roster.find(p=>p.id==='standard'&&!p.broken)??roster.find(p=>!p.broken)
   if(preset){
    const handle=await ctx.agents.create({sessionId:SessionId('tool-catalog-'+randomUUID()),meta:{cwd:process.cwd(),origin:'subagent'},setup:async agentCtx=>{await ctx.agentPresets.mount(agentCtx,preset.id)}})
    try{collect(handle.agent)}finally{await handle.dispose()}
   }
   const tools=[...all.values()].sort((a,b)=>a.name.localeCompare(b.name));return {tools,groups:groupTools(tools)}
  })()
  try{return await this.catalogPending}finally{this.catalogPending=undefined}
 }
 private applySettings(){
  this.pending=this.pending.catch(()=>{}).then(async()=>{
   if(this.closed)return
   const seeded=seedProjectPresets(this.config.settings.get() as PresetSettings,await this.projects)
   const settings=presetSchema.parse(seeded.settings)
   if(seeded.changed){
    const section=this.ctx.settings.describe().find(s=>s.ns==='agent-presets'||s.ns.endsWith(':agent-presets'))
    if(!section)throw new Error('Project preset settings are not ready')
    await this.ctx.settings.mutate(section.ns,[{op:'set',path:['settings'],value:settings}],section.revision)
   }
   this.managedSkills.apply(settings.skills)
   const presets=settings.presets
   const ids=new Set(presets.map(p=>p.id))
   for(const [id,value] of this.disposers)if(!ids.has(id)){await value.dispose();this.disposers.delete(id);delete this.statuses[id]}
   for(const p of presets){
    const json=JSON.stringify(p);const old=this.disposers.get(p.id)
    if(old?.json===json)continue
    if(old){await old.dispose();this.disposers.delete(p.id)}
    try{
     const persona={id:'persona',name:'@deepseek-ai/dsh-persona',config:{prefix:composePrompt(p).text,complete:false,includeRuntimeContext:false}}
     const base:any[]=p.basePreset?load((await this.ctx.agentPresets.readDocument(p.basePreset)).content,{schema:entryListSchema}) as any[]:[]
     const plugins=base.some(row=>row.name===persona.name)?base.map(row=>row.name===persona.name?{...row,config:{...row.config,...persona.config}}:row):[...base,persona]
     const dispose=await this.ctx.agentPresets.register({id:p.id,name:p.name||p.id,description:p.description,plugins})
     this.disposers.set(p.id,{json,dispose});this.statuses[p.id]='Ready'
    }catch(error){this.statuses[p.id]='Registration failed';this.diagnostics.add('preset_error',{id:p.id,error:errorDetails(error)});throw error}
   }
   const roster=await this.ctx.agentPresets.list()
   if(!roster.some(p=>p.id===this.ctx.agentPresets.defaultId&&!p.broken)){
    const fallback=presets.find(p=>this.statuses[p.id]==='Ready')?.id??roster.find(p=>!p.broken)?.id
    const section=this.ctx.settings.describe().find(s=>s.ns==='agent-preset-registry'||s.ns.endsWith(':agent-preset-registry'))
    if(fallback&&section)await this.ctx.settings.mutate(section.ns,[{op:'set',path:['selectedDefault'],value:fallback}],section.revision)
   }
  });return this.pending
 }
 private async withSkillScope<T>(read:(scope?:object)=>Promise<T>):Promise<T>{
  await this.pending
  const roster=await this.ctx.agentPresets.list(),preset=roster.find(p=>p.id==='standard'&&!p.broken)??roster.find(p=>!p.broken)
  if(!preset)return read()
  // Inspect the standing Agent scope without creating a conversation or executing a model.
  const handle=await this.ctx.agents.create({sessionId:SessionId('skill-catalog-'+randomUUID()),meta:{cwd:process.cwd(),origin:'subagent'},setup:async agentCtx=>{await this.ctx.agentPresets.mount(agentCtx,preset.id)}})
  try{return await read(handle.agent)}finally{await handle.dispose()}
 }
 async validateSkills(skills:ManagedSkill[]){const catalog=await this.withSkillScope(scope=>this.ctx.skills.list({scope,cwd:process.cwd(),signal:AbortSignal.timeout(10000)}));await this.managedSkills.validate(skills,catalog)}
 async refresh(){await this.applySettings()}
 async resolve(id:string):Promise<Preset&{settingsRevision:number}>{
  await this.pending
  const presets=this.config.settings.get().presets
  const resolved=projectPresetId(id,this.config.settings.get().projectPresets)
  const p=presets.find(p=>p.id===resolved)
  if(!p||!this.disposers.has(resolved))throw new Error('Preset not available: '+id)
  const section=this.ctx.settings.describe().find(s=>s.ns==='agent-presets'||s.ns.endsWith(':agent-presets'))
  return {...structuredClone(p),tools:[...p.tools],settingsRevision:section?.revision??0}
 }
}
