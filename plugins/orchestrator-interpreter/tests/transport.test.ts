import {test} from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import type {ConfirmChannel,ConsumeMessage} from 'amqplib'
import {Diagnostics} from '../src/shared/index.js'
import {processDelivery,RejectMessage,Transport} from '../src/transport/core.js'
class Publisher extends EventEmitter{
 sent:unknown[]=[];fail=false;returned=false
 publish(_e:string,_r:string,body:Buffer,properties:any,callback:(error?:Error)=>void){this.sent.push(JSON.parse(body.toString()));queueMicrotask(()=>{if(this.returned)this.emit('return',{properties});callback(this.fail?new Error('publish failure'):undefined)});return true}
}
const message={content:Buffer.from('{"task":"fixture"}'),fields:{routingKey:'task.run'},properties:{messageId:'m1'}} as ConsumeMessage
const delivery={body:message.content,fields:message.fields,properties:message.properties,subscription:'jobs',signal:new AbortController().signal}
const outgoing={exchange:'test.results',routingKey:'result.done',body:{ok:true},messageId:'r1'}
test('ACK follows confirmed result; failures and mandatory returns leave input unacked',async()=>{
 for(const mode of ['ok','failure','return']){
  const calls:string[]=[],p=new Publisher();p.fail=mode==='failure';p.returned=mode==='return'
  const channel={ack:()=>calls.push('ack'),nack:()=>calls.push('nack')}
  const run=processDelivery(channel,p as unknown as ConfirmChannel,message,async()=>outgoing,delivery,new Diagnostics())
  if(mode==='ok'){await run;assert.deepEqual(calls,['ack'])}else{await assert.rejects(run);assert.deepEqual(calls,[])}
 }
})
test('explicit rejection uses nack without requeue; generic processor errors do not ACK',async()=>{
 for(const error of [new RejectMessage('bad message'),new Error('transient error')]){
  const calls:unknown[]=[],channel={ack:()=>calls.push('ack'),nack:(_m:unknown,all:boolean,requeue:boolean)=>calls.push([all,requeue])}
  const run=processDelivery(channel,new Publisher() as unknown as ConfirmChannel,message,async()=>{throw error},delivery,new Diagnostics())
  if(error instanceof RejectMessage){await run;assert.deepEqual(calls,[[false,false]])}else{await assert.rejects(run);assert.deepEqual(calls,[])}
 }
})
test('transport without processor handler never starts consuming',async()=>{
 const transport=new Transport()
 await transport.configure({enabled:true,broker:{host:'unused.invalid',port:5672,vhost:'ci',username:'',password:'',tls:false},subscriptions:[{id:'jobs',queue:'q.jobs',concurrency:1,enabled:true}],reconnectMs:100,maxMessageBytes:1024})
 assert.equal(transport.states.jobs,'Waiting for a message processor');await transport.stop()
})
