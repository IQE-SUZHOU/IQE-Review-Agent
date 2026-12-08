import type { Context, Volatile } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-settings'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-client-connection'
import { z } from 'zod'
import type {} from '@deepseek-ai/dsh-web-app'
import type {IncomingMessage} from 'node:http'
function expectedOrigin(ctx:Context,req:IncomingMessage){const advertised=ctx.get('webApp')?.getAdvertisedUrl();return advertised?`${new URL(advertised).protocol}//${req.headers.host}`:`${('encrypted' in req.socket&&req.socket.encrypted)?'https':'http'}://${req.headers.host}`}
export interface DebugEvent { at:string; kind:string; details:unknown }
export class Diagnostics {
 private events:DebugEvent[]=[]
 add(kind:string,details:unknown){
  const json=JSON.stringify(details)??'null'
  if(Buffer.byteLength(json)>1048576)details={truncated:true,preview:json.slice(0,262144)}
  this.events.push({at:new Date().toISOString(),kind,details})
  while(this.events.length>50||Buffer.byteLength(JSON.stringify(this.events))>2097152)this.events.shift()
 }
 snapshot(){return structuredClone(this.events)}
}
export function errorDetails(error:unknown){return error instanceof Error?{name:error.name,message:error.message,stack:error.stack}:String(error)}
export function settingsApi<T>(ctx:Context,options:{namespace:string;path:string;schema:z.ZodType<T>;settings:Volatile<T>;apply:()=>Promise<void>;validate?:(next:T,previous:T)=>Promise<void>;status:()=>unknown;debug?:()=>unknown;preserve?:(next:unknown,previous:T)=>unknown}){
 ctx.inject(['settings','webServer','connection'],web=>{
  web.effect(()=>web.settings.configure({auto:false},ctx.fiber))
  const section=()=>web.settings.describe({redactSecrets:true}).find(s=>s.ns===options.namespace||s.ns.endsWith(':'+options.namespace))
  web.effect(()=>web.webServer.register({kind:'exact',path:options.path,handler:async(req,res)=>{
   const rejected=web.connection.requestRejection(req)
   if(rejected!==undefined){res.writeHead(rejected);res.end();return}
   res.setHeader('content-type','application/json');res.setHeader('cache-control','no-store')
   const descriptor=section()
   if(!descriptor){res.writeHead(503);res.end(JSON.stringify({error:'Settings not ready'}));return}
   const view=()=>({revision:section()!.revision,value:(section()!.value as {settings:T}).settings,secrets:section()!.secrets,status:options.status()})
   if(req.method==='GET'){res.end(JSON.stringify(view()));return}
   if(req.method!=='POST'){res.writeHead(405);res.end('{}');return}
   if(req.headers['x-iqe-config']!=='1'||(req.headers.origin&&req.headers.origin!==expectedOrigin(web,req))){res.writeHead(403);res.end('{}');return}
   try{
    let body='';for await(const chunk of req){body+=chunk.toString();if(Buffer.byteLength(body)>262144){res.writeHead(413);res.end('{}');return}}
    const request=JSON.parse(body)
    if(!Number.isInteger(request.revision))throw new Error('Missing settings revision')
    const next=options.schema.parse(options.preserve?options.preserve(request.value,options.settings.get() as T):request.value)
    await options.validate?.(next,options.settings.get() as T)
    await web.settings.mutate(descriptor.ns,[{op:'set',path:['settings'],value:next}],request.revision)
    await options.apply()
    res.end(JSON.stringify(view()))
   }catch(error){
    const conflict=error&&typeof error==='object'&&'code' in error&&error.code==='SETTINGS_CONFLICT'
    res.writeHead(conflict?409:400);res.end(JSON.stringify({error:conflict?'Settings changed elsewhere; reload first.':error instanceof ApiError?error.message:error instanceof z.ZodError?error.issues.map(i=>`${i.path.join('.')}: ${i.message}`).join('\n'):'Could not apply settings. Check status and diagnostic details.'}))
   }
  }}))
  if(options.debug)web.effect(()=>web.webServer.register({kind:'exact',path:options.path+'/debug',handler:async(req,res)=>{
   const rejected=web.connection.requestRejection(req);if(rejected!==undefined){res.writeHead(rejected);res.end();return}
   if(req.method!=='GET'){res.writeHead(405);res.end();return}
   res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(options.debug!()))
  }}))
 })
}
export function readApi(ctx:Context,path:string,read:(request:import('node:http').IncomingMessage)=>unknown|Promise<unknown>){
 ctx.inject(['webServer','connection'],web=>web.effect(()=>web.webServer.register({kind:'exact',path,handler:async(req,res)=>{
  const rejected=web.connection.requestRejection(req)
  if(rejected!==undefined){res.writeHead(rejected);res.end();return}
  if(req.method!=='GET'){res.writeHead(405);res.end();return}
  res.setHeader('content-type','application/json');res.setHeader('cache-control','no-store')
  try{res.end(JSON.stringify(await read(req)))}catch(error){res.writeHead(error instanceof ApiError?error.status:503);res.end(JSON.stringify({error:error instanceof ApiError?error.message:'Data temporarily unavailable; check plugin status.'}))}
 }})))
}

export class ApiError extends Error{constructor(readonly status:number,message:string){super(message)}}
export function writeApi(ctx:Context,path:string,write:(value:unknown)=>Promise<unknown>){
 ctx.inject(['webServer','connection'],web=>web.effect(()=>web.webServer.register({kind:'exact',path,handler:async(req,res)=>{
  const rejected=web.connection.requestRejection(req);if(rejected!==undefined){res.writeHead(rejected);res.end();return}
  res.setHeader('content-type','application/json');res.setHeader('cache-control','no-store')
  if(req.method!=='POST'){res.writeHead(405);res.end('{}');return}
  if(req.headers['x-iqe-config']!=='1'||(req.headers.origin&&req.headers.origin!==expectedOrigin(web,req))){res.writeHead(403);res.end('{}');return}
  try{
   let body='';for await(const chunk of req){body+=chunk.toString();if(Buffer.byteLength(body)>262144)throw new ApiError(413,'Request exceeds the configuration limit')}
   let input:unknown;try{input=JSON.parse(body)}catch{throw new ApiError(400,'Invalid JSON request')}
   res.end(JSON.stringify(await write(input)))
  }catch(error){const conflict=error&&typeof error==='object'&&'code' in error&&error.code==='SETTINGS_CONFLICT';res.writeHead(error instanceof ApiError?error.status:conflict?409:400);res.end(JSON.stringify({error:error instanceof ApiError?error.message:conflict?'Settings changed elsewhere. Reload before applying.':error instanceof z.ZodError?error.issues.map(i=>`${i.path.join('.')}: ${i.message}`).join('\n'):'Could not apply configuration. Check diagnostics.'}))}
 }})))
}
