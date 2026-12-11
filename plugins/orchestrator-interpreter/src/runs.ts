import {SessionId} from '@deepseek-ai/dsh-session'
import type {Context} from '@deepseek-ai/cordis'
import {Store} from './store.js'
import {ApiError,readApi} from './shared/index.js'
export interface Run{
 id:string;role:string;preset:string;queue:string;taskId:string|null;subTaskId:string|null;stepId:string|null;attempt:number|null;messageId:string|null;deliveryMessageId:string|null;correlationId:string|null;idempotencyKey:string;sessionId:string|null;startedAt:string;finishedAt:string|null;status:string;error:string|null
}
export function registerRuns(ctx:Context,directory:()=>string){
 const withStore=<T>(read:(store:Store)=>T)=>{const store=new Store(directory());try{return read(store)}finally{store.close()}}
 readApi(ctx,'/gateway-api/runs',req=>{
  const query=new URL(req.url??'/','http://localhost').searchParams
  const limit=Number(query.get('limit')??50),offset=Number(query.get('offset')??0),search=query.get('search')??''
  if(!Number.isInteger(limit)||limit<1||limit>100||!Number.isInteger(offset)||offset<0||search.length>500)throw new ApiError(400,'Invalid run search or page')
  return withStore(store=>store.listRuns(search,limit,offset))
 })
 readApi(ctx,'/gateway-api/run-prompt',req=>{
  const id=new URL(req.url??'/','http://localhost').searchParams.get('id');if(!id)throw new ApiError(400,'A run ID is required')
  return withStore(store=>{if(!store.getRun(id))throw new ApiError(404,'Run not found');return {snapshot:store.runPrompt(id)}})
 })
 readApi(ctx,'/gateway-api/run-history',async req=>{
  const query=new URL(req.url??'/','http://localhost').searchParams,id=query.get('id')
  if(!id)throw new ApiError(400,'A run ID is required')
  const {run,response}=withStore(store=>({run:store.getRun(id),response:store.responseForRun(id)}));if(!run)throw new ApiError(404,'Run not found')
  const before=query.has('beforeSeq')?Number(query.get('beforeSeq')):undefined,cut=query.has('throughSeq')?Number(query.get('throughSeq')):undefined
  if([before,cut].some(value=>value!==undefined&&(!Number.isInteger(value)||value<0)))throw new ApiError(400,'Invalid history cursor')
  if(!run.sessionId)return {run,response,records:[],hasMore:false,cursor:0,unavailable:'This command did not start an Agent session.'}
  try{
   const page=await ctx.sessionController.events({address:{kind:'session',sessionId:SessionId(run.sessionId)},maxMessages:50,...(before===undefined?{}:{beforeSeq:before}),...(cut===undefined?{}:{throughSeq:cut})},AbortSignal.timeout(15000))
   return {run,response,...page}
  }catch(error){
   if(error&&typeof error==='object'&&'code' in error&&error.code==='session/not-found')return {run,response,records:[],hasMore:false,cursor:0,unavailable:'Session history is not available. The session may not have started or its history was removed.'}
   throw error
  }
 })
}
