import amqp,{type ConsumeMessage,type ConfirmChannel,type ChannelModel,type Channel,type Options} from 'amqplib'
import { setTimeout as delay } from 'node:timers/promises'
import { Diagnostics,errorDetails } from '../shared/index.js'
export interface Endpoint{host:string;port:number;vhost:string;username:string;password:string;tls:boolean}
export interface Subscription{id:string;queue:string;concurrency:number;enabled:boolean;username?:string;password?:string;useOwnCredentials?:boolean}
export interface TransportSettings{enabled:boolean;broker:Endpoint;subscriptions:Subscription[];reconnectMs:number;maxMessageBytes:number}
export interface Delivery{body:Buffer;fields:ConsumeMessage['fields'];properties:ConsumeMessage['properties'];subscription:string;signal:AbortSignal}
export interface Outbound{exchange:string;routingKey:string;body:unknown;messageId?:string;correlationId?:string;headers?:Record<string,unknown>}
export type Handler=(delivery:Delivery)=>Promise<Outbound>
export class RejectMessage extends Error{}
export function confirmedPublish(channel:ConfirmChannel,result:Outbound,signal:AbortSignal):Promise<void>{
 signal.throwIfAborted()
 return new Promise((resolve,reject)=>{
  let settled=false,returned=false
  const id=result.messageId
  const cleanup=()=>{clearTimeout(timer);channel.off('return',onReturn);channel.off('error',onError);channel.off('close',onClose);signal.removeEventListener('abort',onAbort)}
  const done=(error?:unknown)=>{if(settled)return;settled=true;cleanup();error?reject(error):resolve()}
  const onReturn=(m:ConsumeMessage)=>{if(m.properties.messageId===id)returned=true}
  const onError=(e:Error)=>done(e),onClose=()=>done(new Error('Publisher channel closed')),onAbort=()=>done(signal.reason??new Error('Publish aborted'))
  const timer=setTimeout(()=>done(new Error('Publisher confirm timed out')),15000)
  channel.on('return',onReturn);channel.on('error',onError);channel.on('close',onClose);signal.addEventListener('abort',onAbort,{once:true})
  try{channel.publish(result.exchange,result.routingKey,Buffer.from(JSON.stringify(result.body)),{persistent:true,mandatory:true,contentType:'application/json',messageId:id,correlationId:result.correlationId,headers:result.headers} as Options.Publish,error=>done(error??(returned?new Error('Result has no bound destination'):undefined)))}catch(error){done(error)}
 })
}
export async function processDelivery(channel:Pick<Channel,'ack'|'nack'>,publisher:ConfirmChannel,message:ConsumeMessage,handler:Handler,delivery:Delivery,debug:Diagnostics){
 try{
  const outgoing=await handler(delivery)
  delivery.signal.throwIfAborted()
  debug.add('result_ready',outgoing)
  await confirmedPublish(publisher,outgoing,delivery.signal)
  delivery.signal.throwIfAborted()
  channel.ack(message);debug.add('message_acked',{messageId:message.properties.messageId})
 }catch(error){
  debug.add('processing_error',errorDetails(error))
  if(error instanceof RejectMessage){channel.nack(message,false,false);debug.add('message_rejected',{reason:error.message});return}
  throw error // Supervisor closes the channel: unacked delivery is redelivered by RabbitMQ.
 }
}
export class Transport {
 readonly diagnostics=new Diagnostics()
 readonly handlers=new Map<string,Handler>()
 private overrides=new Map<string,Subscription>()
 private runs:{abort:AbortController;promise:Promise<void>}[]=[]
 private serialized=Promise.resolve()
 private settings?:TransportSettings
 states:Record<string,string>={}
 get enabled(){return !!this.settings?.enabled}
 configure(settings:TransportSettings){this.settings=structuredClone(settings);return this.restart()}
 register(id:string,handler:Handler,subscription?:Subscription){if(this.handlers.has(id))throw new Error('Subscription already owned: '+id);this.handlers.set(id,handler);if(subscription)this.overrides.set(id,structuredClone(subscription));void this.restart();return()=>{if(this.handlers.get(id)===handler){this.handlers.delete(id);this.overrides.delete(id);void this.restart()}}}
 private restart(){this.serialized=this.serialized.catch(()=>{}).then(async()=>{
  for(const run of this.runs)run.abort.abort()
  await Promise.allSettled(this.runs.map(r=>r.promise));this.runs=[];this.states={}
  const settings=this.settings;if(!settings?.enabled)return
  const subscriptions=new Map(settings.subscriptions.map(s=>[s.id,s]))
  for(const [id,s] of this.overrides)subscriptions.set(id,s)
  for(const subscription of subscriptions.values()){
   const handler=this.handlers.get(subscription.id)
   if(!subscription.enabled)continue
   if(!handler){this.states[subscription.id]='Waiting for a message processor';continue}
   const abort=new AbortController();const promise=this.supervise(settings,subscription,handler,abort.signal)
   this.runs.push({abort,promise})
  }
 });return this.serialized}
 async settled(){await this.serialized}
 async stop(){this.settings=undefined;await this.restart()}
 private async supervise(settings:TransportSettings,subscription:Subscription,handler:Handler,signal:AbortSignal){
  while(!signal.aborted){
   const lifetime=new AbortController();const joined=AbortSignal.any([signal,lifetime.signal]);let connection:ChannelModel|undefined;const tasks=new Set<Promise<void>>()
   joined.addEventListener('abort',()=>{this.states[subscription.id]=signal.aborted?'Stopped':'Reconnecting'},{once:true})
   try{
    this.states[subscription.id]='Connecting'
    const e={...settings.broker,...(subscription.useOwnCredentials?{username:subscription.username??'',password:subscription.password??''}:{})}
    connection=await amqp.connect({protocol:e.tls?'amqps':'amqp',hostname:e.host,port:e.port,vhost:e.vhost,username:e.username,password:e.password,heartbeat:15},{timeout:10000})
    connection.on('error',()=>lifetime.abort());connection.on('close',()=>lifetime.abort())
    joined.throwIfAborted()
    const consumer=await connection.createChannel()
    consumer.on('error',()=>lifetime.abort());consumer.on('close',()=>lifetime.abort())
    // Serialise confirms per subscription so a mandatory return cannot be mistaken for another result.
    const publisher=await connection.createConfirmChannel();publisher.on('error',()=>lifetime.abort());publisher.on('close',()=>lifetime.abort())
    let publishes=Promise.resolve()
    const serialHandler:Handler=async delivery=>handler(delivery)
    await consumer.checkQueue(subscription.queue);await consumer.prefetch(subscription.concurrency)
    await consumer.consume(subscription.queue,message=>{
     if(!message){lifetime.abort();return}
     this.diagnostics.add('message_received',{subscription:subscription.id,body:message.content.toString('utf8'),bytes:message.content.length,fields:message.fields,properties:message.properties})
     const delivery={body:message.content,fields:message.fields,properties:message.properties,subscription:subscription.id,signal:joined}
     // The processing work may run concurrently; only publication/ACK is serialized below.
     const task=(async()=>{
      if(message.content.length>settings.maxMessageBytes){consumer.nack(message,false,false);this.diagnostics.add('message_rejected',{reason:'Message exceeds maximum bytes'});return}
      let outgoing:Outbound
      try{outgoing=await serialHandler(delivery)}catch(error){if(error instanceof RejectMessage){consumer.nack(message,false,false);this.diagnostics.add('message_rejected',errorDetails(error));return}throw error}
      const publish=publishes.then(()=>processDelivery(consumer,publisher,message,async()=>outgoing,delivery,this.diagnostics))
      publishes=publish.catch(()=>{});await publish
     })().catch(error=>{this.diagnostics.add('transport_error',errorDetails(error));lifetime.abort()})
     tasks.add(task);void task.finally(()=>tasks.delete(task))
    },{noAck:false})
    this.states[subscription.id]='Subscribed';this.diagnostics.add('subscription_active',{id:subscription.id,queue:subscription.queue})
    if(!joined.aborted)await new Promise<void>(resolve=>joined.addEventListener('abort',()=>resolve(),{once:true}))
   }catch(error){if(!signal.aborted){this.states[subscription.id]='Reconnecting';this.diagnostics.add('connection_error',errorDetails(error))}}
   finally{lifetime.abort();await connection?.close().catch(()=>{});await Promise.allSettled(tasks)}
   if(!signal.aborted)await delay(settings.reconnectMs,undefined,{signal}).catch(()=>{})
  }
 }
}
