import {projectPresetId} from '../presets/project-presets.js'
import {Store} from '../store.js'
import type {Context} from '@deepseek-ai/cordis'
import amqp from 'amqplib'
import {z} from 'zod'
import {readApi,writeApi,ApiError,type DebugEvent} from '../shared/index.js'
import {transportSchema,type TransportSettings} from '../transport/index.js'
import {presetSchema} from '../presets/index.js'
import {processorSchema,type ProcessorSettings} from '../core.js'
interface GatewayHooks{roles:()=>Record<string,unknown>;events:()=>DebugEvent[];apply:()=>Promise<void>;status:()=>string;version:string;failed:(error:unknown)=>void}
const change=z.object({revision:z.number().int(),value:z.unknown()})
const setupSchema=z.object({mq:change,presets:change,processor:change,roleId:z.string().min(1)})
export function registerGateway(ctx:Context,hooks:GatewayHooks){
 const section=(name:string)=>{const descriptor=ctx.settings.describe({redactSecrets:false}).find(s=>s.ns===name||s.ns.endsWith(':'+name));if(!descriptor)throw new ApiError(503,'Configuration is not ready');return descriptor}
 const current=<T>(name:string)=>(section(name).value as {settings:T}).settings
 const broker=(value:unknown)=>{
  const before=current<TransportSettings>('mq-transport'),input=z.record(z.string(),z.unknown()).parse(value??{})
  return transportSchema.parse({...before,broker:{...before.broker,...input,username:input.username||before.broker.username,password:input.password||before.broker.password}}).broker
 }
 async function testConnection(endpoint:ReturnType<typeof broker>,queue?:string){
  let connection:Awaited<ReturnType<typeof amqp.connect>>|undefined
  try{
   connection=await amqp.connect({protocol:endpoint.tls?'amqps':'amqp',hostname:endpoint.host,port:endpoint.port,vhost:endpoint.vhost,username:endpoint.username,password:endpoint.password,heartbeat:15},{timeout:5000})
   connection.on('error',()=>{})
   if(queue){const channel=await connection.createChannel();channel.on('error',()=>{});await channel.checkQueue(queue)}
  }catch{throw new ApiError(400,queue?'Could not connect or access the receive queue. Verify broker settings, permissions, and the existing queue.':'Could not connect to RabbitMQ. Verify the host, port, vhost, TLS, and credentials.')}
  finally{await connection?.close().catch(()=>{})}
 }
 readApi(ctx,'/gateway-api/session',()=>({authenticated:true}))
 readApi(ctx,'/gateway-api/dashboard',()=>{
  const mq=current<TransportSettings>('mq-transport'),presets=current<z.infer<typeof presetSchema>>('agent-presets'),processor=current<ProcessorSettings>('orchestrator-interpreter')
  const store=new Store(processor.stateDirectory)
  try{return {version:hooks.version,processorStatus:hooks.status(),activeRuns:store.activeRuns(),broker:{enabled:mq.enabled,host:mq.broker.host,port:mq.broker.port,vhost:mq.broker.vhost,tls:mq.broker.tls},presets:presets.presets.map(p=>({id:p.id,name:p.name,model:p.model,provider:p.provider})),roles:processor.routes.map(role=>({id:role.id,enabled:role.enabled,queue:role.queue,resultQueue:role.resultQueue,resultSource:role.resultSource,preset:role.preset,...(hooks.roles()[role.id] as object)})),events:hooks.events().slice(-12).reverse()}}finally{store.close()}
 })
 readApi(ctx,'/gateway-api/events',()=>({events:hooks.events().sort((a,b)=>b.at.localeCompare(a.at))}))
 writeApi(ctx,'/gateway-api/connection-test',async raw=>{
  const input=z.object({broker:z.unknown().optional(),queue:z.string().optional(),role:z.object({id:z.string().optional(),useOwnCredentials:z.boolean(),username:z.string().optional(),password:z.string().optional()}).optional()}).parse(raw)
  const endpoint=broker(input.broker)
  if(input.role?.useOwnCredentials){const previous=current<ProcessorSettings>('orchestrator-interpreter').routes.find(r=>r.id===input.role?.id);endpoint.username=input.role.username||previous?.username||'';endpoint.password=input.role.password||previous?.password||''}
  await testConnection(endpoint,input.queue);return {connected:true,queue:input.queue??null}
 })
 let saving=false
 writeApi(ctx,'/gateway-api/setup',async raw=>{
  if(saving)throw new ApiError(409,'Another setup is being applied. Wait and reload.')
  saving=true
  const written:{name:string;before:unknown;after:number}[]=[]
  try{
   const input=setupSchema.parse(raw)
   const mqInput=z.record(z.string(),z.unknown()).parse(input.mq.value)
   const mq=transportSchema.parse({...mqInput,broker:broker(mqInput.broker)})
   const beforePresets=current<z.infer<typeof presetSchema>>('agent-presets'),presetInput=z.record(z.string(),z.unknown()).parse(input.presets.value)
   const presets=presetSchema.parse({...presetInput,skills:presetInput.skills??beforePresets.skills??[],projectPresets:beforePresets.projectPresets??{}}),oldProcessor=current<ProcessorSettings>('orchestrator-interpreter')
   if(JSON.stringify(presets.skills)!==JSON.stringify(beforePresets.skills??[]))await ctx.presetCatalog.validateSkills(presets.skills)
   const processor=processorSchema.parse(input.processor.value)
   for(const route of processor.routes){const old=oldProcessor.routes.find(r=>r.id===route.id);route.username=route.username||old?.username||'';route.password=route.password||old?.password||''}
   const role=processor.routes.find(r=>r.id===input.roleId);if(!role)throw new ApiError(400,'The configured role was not found')
   if(!role.queue.trim())throw new ApiError(400,'Enter an existing receive queue for this role')
   if(processor.routes.some(r=>r.enabled&&!presets.presets.some(p=>p.id===projectPresetId(r.preset,presets.projectPresets))))throw new ApiError(400,'Each enabled role must reference an available Agent Preset')
   const steps=[{name:'agent-presets',revision:input.presets.revision,value:presets,apply:()=>ctx.presetCatalog.refresh()},{name:'mq-transport',revision:input.mq.revision,value:mq,apply:()=>ctx.mqTransport.refresh()},{name:'orchestrator-interpreter',revision:input.processor.revision,value:processor,apply:hooks.apply}]
   for(const step of steps)if(section(step.name).revision!==step.revision)throw new ApiError(409,'Settings changed elsewhere. Reload the wizard before applying.')
   if(role.enabled&&processor.enabled&&mq.enabled){const endpoint={...mq.broker,...(role.useOwnCredentials?{username:role.username,password:role.password}:{})};await testConnection(endpoint,role.queue)}
   for(const step of steps){
    const descriptor=section(step.name);if(descriptor.revision!==step.revision)throw new ApiError(409,'Settings changed while setup was being checked. Reload the wizard.')
    const before=structuredClone((descriptor.value as {settings:unknown}).settings)
    await ctx.settings.mutate(descriptor.ns,[{op:'set',path:['settings'],value:step.value}],step.revision)
    written.push({name:step.name,before,after:section(step.name).revision});await step.apply()
   }
   return {saved:true,roleId:role.id}
  }catch(error){
   hooks.failed(error)
   let incomplete=false
   for(const item of written.reverse())try{const descriptor=section(item.name);if(descriptor.revision!==item.after){incomplete=true;continue}await ctx.settings.mutate(descriptor.ns,[{op:'set',path:['settings'],value:item.before}],item.after)}catch{incomplete=true}
   if(written.length){await ctx.presetCatalog.refresh().catch(()=>{});await ctx.mqTransport.refresh().catch(()=>{});await hooks.apply().catch(()=>{})}
   if(incomplete)throw new ApiError(409,'Setup did not finish and newer settings were preserved. Reload configuration and review the current state.')
   throw error
  }finally{saving=false}
 })
}
