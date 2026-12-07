import type {} from '@deepseek-ai/dsh-settings'
import {Context,Service,type Volatile} from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import {z as schema} from 'zod'
import {settingsApi} from '../shared/index.js'
import {Transport,type TransportSettings} from './core.js'
export * from './core.js'
export const EndpointSchema=z.object({host:z.string().default('127.0.0.1'),port:z.number().default(5672),vhost:z.string().default('ci'),username:z.string().role('secret').default(''),password:z.string().role('secret').default(''),tls:z.boolean().default(false)})
export const SettingsSchema=z.object({enabled:z.boolean().default(false),broker:EndpointSchema.default({}),subscriptions:z.array(z.object({id:z.string(),queue:z.string(),concurrency:z.number().default(2),enabled:z.boolean().default(true)})).default([]),reconnectMs:z.number().default(3000),maxMessageBytes:z.number().default(1048576)})
export const transportSchema=schema.object({enabled:schema.boolean(),broker:schema.object({host:schema.string().min(1),port:schema.number().int().min(1).max(65535),vhost:schema.string().min(1),username:schema.string(),password:schema.string(),tls:schema.boolean()}),subscriptions:schema.array(schema.object({id:schema.string().regex(/^[a-zA-Z0-9_-]+$/),queue:schema.string().min(1),concurrency:schema.number().int().min(1).max(32),enabled:schema.boolean()})).max(32),reconnectMs:schema.number().int().min(100).max(60000),maxMessageBytes:schema.number().int().min(1024).max(16777216)}).refine(v=>new Set(v.subscriptions.map(s=>s.id)).size===v.subscriptions.length,'Duplicate subscription id').refine(v=>new Set(v.subscriptions.filter(s=>s.enabled).map(s=>s.queue)).size===v.subscriptions.filter(s=>s.enabled).length,'Duplicate active queue')
declare module '@deepseek-ai/cordis'{interface Context{mqTransport:MqTransport}}
export default class MqTransport extends Service{
 static Config=z.object({settings:SettingsSchema.volatile()})
 readonly transport=new Transport()
 private last=''
 constructor(ctx:Context,private config:{settings:Volatile<TransportSettings>}){
  super(ctx,'mqTransport')
  const apply=()=>this.refresh()
  settingsApi(ctx,{namespace:'mq-transport',path:'/mq-api/settings',schema:transportSchema,settings:config.settings,apply,status:()=>this.transport.states,debug:()=>({status:this.transport.states,events:this.transport.diagnostics.snapshot()}),preserve:(next,previous)=>{
   const n=next as TransportSettings
   return {...n,broker:{...n.broker,username:n.broker?.username||previous.broker.username,password:n.broker?.password||previous.broker.password}}
  }})
  ctx.on('settings/document-updated',()=>{void apply().catch(e=>this.transport.diagnostics.add('configuration_error',String(e)))})
  ctx.effect(()=>()=>this.transport.stop())
  void apply()
 }
 async refresh(){const settings=transportSchema.parse(this.config.settings.get()),json=JSON.stringify(settings);if(json===this.last)return;await this.transport.configure(settings);this.last=json}
 register(...args:Parameters<Transport['register']>){return this.transport.register(...args)}
}
