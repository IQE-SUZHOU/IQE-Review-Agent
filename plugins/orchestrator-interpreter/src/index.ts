import {registerModelProviders} from './shared/model-providers.js'
import {registerRuns} from './runs.js'
import {registerGateway} from './gateway/index.js'
import {createRequire} from 'node:module'
import type {} from '@deepseek-ai/dsh-settings'
import {Context,Service,type Volatile} from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import {settingsApi,readApi,Diagnostics,errorDetails} from './shared/index.js'
import type {} from './transport/index.js'
import type {} from './presets/index.js'
import {Processor,processorSchema,type ProcessorSettings} from './core.js'
import {roleConnectionStatus} from './status.js'
import {executePreset} from './worker.js'
const RouteSettings=z.object({
 id:z.string(),enabled:z.boolean().default(true),subscription:z.string(),queue:z.string().default(''),concurrency:z.number().default(2),
 useOwnCredentials:z.boolean().default(false),username:z.string().role('secret').default(''),password:z.string().role('secret').default(''),
 preset:z.string(),resultSource:z.string().default('review'),adapter:z.string().default('orchestrator_v4'),
 resultQueue:z.string().default(''),resultExchange:z.string().default(''),resultRoutingKey:z.string().default(''),
})
export const SettingsSchema=z.object({enabled:z.boolean().default(false),debugMode:z.boolean().default(false),timeoutMs:z.number().default(600000),workspaceRoot:z.string().default('.runtime/processor/workspaces'),stateDirectory:z.string().default('.runtime/processor/state'),routes:z.array(RouteSettings).default([])})
export default class OrchestratorInterpreter extends Service{
 static inject=['settings','mqTransport','presetCatalog','sessionController','workspaceRegistry','sessionPersistence','agents','tools','systemPrompt']
 static Config=z.object({settings:SettingsSchema.volatile()})
 private pending=Promise.resolve()
 private processor?:Processor
 private off:(()=>void)[]=[]
 private last=''
 private closed=false
 private status='Disabled'
 private diagnostics=new Diagnostics()
 constructor(ctx:Context,private config:{settings:Volatile<ProcessorSettings>}){
  super(ctx,'orchestratorInterpreter')
  const roles=()=>{
   const settings=this.config.settings.get(),transport=ctx.mqTransport.transport
   return Object.fromEntries(settings.routes.map(role=>[role.id,{queue:role.queue,subscription:role.subscription,...roleConnectionStatus(role.enabled,settings.enabled,transport.enabled,this.status,transport.states[role.subscription])}]))
  }
  registerModelProviders(ctx)
  registerRuns(ctx,()=>this.config.settings.get().stateDirectory)
  readApi(ctx,'/interpreter-api/status',()=>({roles:roles()}))
  registerGateway(ctx,{roles,events:()=>[...ctx.mqTransport.transport.diagnostics.snapshot(),...this.diagnostics.snapshot(),...(this.processor?.diagnostics.snapshot()??[])].sort((a,b)=>a.at.localeCompare(b.at)),apply:()=>this.applySettings(),status:()=>this.status,failed:error=>this.diagnostics.add('setup_error',errorDetails(error)),version:createRequire(import.meta.url)('../package.json').version})
  readApi(ctx,'/interpreter-api/about',()=>{
   const require=createRequire(import.meta.url)
   const own=require('../package.json')
   let dshVersion='Unknown';try{dshVersion=require('@deepseek-ai/dsh/package.json').version}catch{dshVersion=own.peerDependencies['@deepseek-ai/dsh-agent']}
   return {'Plugin':'LAI Gateway','Version':own.version,'DSH':dshVersion,'Node.js':process.version,'Reply protocol':'orchestrator_v4 / orchestrator_v1 / raw_json'}
  })
  settingsApi(ctx,{namespace:'orchestrator-interpreter',path:'/interpreter-api/settings',schema:processorSchema,settings:config.settings,apply:()=>this.applySettings(),status:()=>this.status,preserve:(value,previous)=>{const next=value as ProcessorSettings;return {...next,routes:next.routes.map(route=>{const old=previous.routes.find(r=>r.id===route.id);return {...route,username:route.username||old?.username||'',password:route.password||old?.password||''}})}},debug:()=>({status:this.status,events:[...this.diagnostics.snapshot(),...(this.processor?.diagnostics.snapshot()??[])]})})
  ctx.on('settings/document-updated',()=>{void this.applySettings().catch(()=>{})})
  ctx.effect(()=>async()=>{this.closed=true;await this.pending;for(const off of this.off)off();await ctx.mqTransport.transport.settled();this.processor?.close()})
  void this.applySettings().catch(()=>{})
 }
 private applySettings(){this.pending=this.pending.catch(()=>{}).then(async()=>{
  if(this.closed)return
  const settings=processorSchema.parse(this.config.settings.get()),json=JSON.stringify(settings)
  if(json===this.last)return
  for(const off of this.off)off();this.off=[]
  await this.ctx.mqTransport.transport.settled();this.processor?.close();this.processor=undefined
  if(!settings.enabled){this.status='Disabled';this.last=json;return}
  try{
   for(const route of settings.routes.filter(r=>r.enabled))route.preset=(await this.ctx.presetCatalog.resolve(route.preset)).id
   this.processor=new Processor(settings,request=>executePreset(this.ctx,settings.workspaceRoot,request))
   for(const subscription of new Set(settings.routes.filter(r=>r.enabled).map(r=>r.subscription))){
    const roles=settings.routes.filter(r=>r.enabled&&r.subscription===subscription)
    const role=roles[0]
    if(roles.some(r=>r.queue!==role.queue||r.concurrency!==role.concurrency||r.username!==role.username||r.password!==role.password||r.useOwnCredentials!==role.useOwnCredentials))throw new Error('Rules sharing a role must use identical queue and credentials')
    if(role.useOwnCredentials&&(!role.username||!role.password))throw new Error('Role credentials are incomplete')
    this.off.push(this.ctx.mqTransport.register(subscription,d=>this.processor!.handle(d),role.queue?{id:subscription,queue:role.queue,concurrency:role.concurrency,enabled:true,useOwnCredentials:role.useOwnCredentials,username:role.username,password:role.password}:undefined))
   }
   this.status='Ready';this.last=json
  }catch(error){this.last='';for(const off of this.off)off();this.off=[];await this.ctx.mqTransport.transport.settled();this.processor?.close();this.processor=undefined;this.status='Configuration error';this.diagnostics.add('configuration_error',errorDetails(error));throw error}
 });return this.pending}
}
