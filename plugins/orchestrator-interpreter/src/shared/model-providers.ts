import {randomUUID} from 'node:crypto'
import type {Context} from '@deepseek-ai/cordis'
import {credentialRef,credentialKey} from '@deepseek-ai/dsh-credentials'
import {supportedProtocols} from '@deepseek-ai/dsh-llm-pi-ai'
import type {LlmConfigurableProvider} from '@deepseek-ai/dsh-llm/types'
import {z} from 'zod'
import {ApiError,readApi,writeApi} from './index.js'
const modelSchema=z.object({id:z.string().trim().min(1).max(300),name:z.string().max(300).default(''),contextWindow:z.number().int().positive().optional(),maxTokens:z.number().int().positive().optional(),input:z.array(z.enum(['text','image'])).min(1).optional()})
export const providerEditSchema=z.object({id:z.string().min(1).max(200),revision:z.number().int(),create:z.boolean(),displayName:z.string().trim().max(200),baseURL:z.string().trim().max(2000),api:z.string().max(100),inheritModels:z.boolean(),models:z.array(modelSchema).max(200),apiKey:z.string().trim().max(8192).refine(value=>!value||!(/\s/.test(value)),'API keys must not contain whitespace').default('')}).refine(value=>!value.create||(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/).test(value.id)&&value.id.length<=80,'Use a lowercase hyphenated provider ID').refine(value=>new Set(value.models.map(model=>model.id)).size===value.models.length,'Model IDs must be unique')
export function validateProviderEndpoint(ns:string,value:string){
 if(!value)return
 let url:URL;try{url=new URL(value)}catch{throw new ApiError(400,'Enter a valid HTTP or HTTPS API endpoint')}
 if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.hash)throw new ApiError(400,'Use an HTTP or HTTPS endpoint without embedded credentials or fragments')
 if(ns==='llm-deepseek'&&url.hostname==='api.deepseek.com'&&['','/v1'].includes(url.pathname.replace(/\/+$/,'')))throw new ApiError(400,'The built-in DeepSeek provider uses Messages. Use https://api.deepseek.com/anthropic or add a separate OpenAI-compatible provider.')
}
export function buildProviderProfile(previous:Record<string,any>,input:z.infer<typeof providerEditSchema>,ns:string){
 validateProviderEndpoint(ns,input.baseURL)
 const profile={...previous}
 if(ns==='llm-pi-ai'){
  if(input.displayName)profile.displayName=input.displayName;else delete profile.displayName
  if(input.api){if(!supportedProtocols().includes(input.api))throw new ApiError(400,'Select a supported API protocol');profile.api=input.api}else delete profile.api
 }
 if(input.baseURL)profile.baseURL=input.baseURL;else delete profile.baseURL
 if(input.inheritModels)delete profile.models
 else{
  if(!input.models.length)throw new ApiError(400,'Declare at least one model or use the provider catalog')
  if(previous.modelOverrides&&Object.keys(previous.modelOverrides).length)throw new ApiError(400,'This provider has model overrides. Keep its catalog or edit those overrides in DSH.')
  profile.models=input.models.map(model=>{
   const original=Array.isArray(previous.models)?previous.models.find((entry:any)=>entry.id===model.id):undefined,value={...original,id:model.id}
   for(const field of ['name','contextWindow','maxTokens'] as const){if(model[field]!==undefined&&model[field]!=='')value[field]=model[field];else delete value[field]}
   if(model.input)value[ns==='llm-deepseek'?'inputModalities':'input']=model.input
   return value
  })
 }
 return profile
}
function atPath(value:unknown,path:readonly string[]):Record<string,any>{let node:any=value;for(const key of path){if(!node||typeof node!=='object'||!Object.hasOwn(node,key))return {};node=node[key]}return node&&typeof node==='object'&&!Array.isArray(node)?node:{}}
export function registerModelProviders(ctx:Context){ctx.inject(['settings','llm','credentials'],web=>{
 const section=(ns:string)=>{const found=web.settings.describe({redactSecrets:false}).find(item=>item.ns===ns||item.ns.endsWith(':'+ns));if(!found)throw new ApiError(503,'The provider adapter is not available in this profile');return found}
 const directory=()=>web.llm.listConfigurableProviders().filter(item=>['llm-pi-ai','llm-deepseek'].includes(item.settingsNs))
 function locate(id:string,create:boolean){
  const entry=directory().find(item=>item.provider===id)
  if(create&&entry)throw new ApiError(409,'This provider already exists. Configure it instead.')
  if(!create&&!entry)throw new ApiError(404,'Provider not found. Refresh the provider list.')
  const ns=entry?.settingsNs??'llm-pi-ai',descriptor=section(ns),path=entry?.settingsPath??['providers',id]
  return {entry,ns,descriptor,path,profile:atPath(descriptor.value,path)}
 }
 async function credentialStatus(entry:LlmConfigurableProvider,profile:Record<string,any>){
  try{
   if(typeof profile.apiKeyEnv==='string')return await web.credentials.describe(credentialRef(profile.apiKeyEnv))
   for(const ref of entry.nativeAuth?.env??[]){const info=await web.credentials.describe(credentialRef(ref));if(info.configured)return info}
   if(entry.nativeAuth?.oauth){const info=await web.credentials.describeRecord(credentialKey('llm-pi-ai',entry.provider));if(info.configured)return {...info,source:'native'} }
   return {configured:false,writable:true,source:'native'}
  }catch{return {configured:false,writable:false,source:'unavailable'}}
 }
 readApi(web,'/gateway-api/model-providers',async()=>{
  const providers=await Promise.all(directory().map(async entry=>{
   const {descriptor,profile}=locate(entry.provider,false)
   const models=Array.isArray(profile.models)?profile.models.map((model:any)=>({id:String(model.id),name:model.name??'',...(model.contextWindow?{contextWindow:model.contextWindow}:{}),...(model.maxTokens?{maxTokens:model.maxTokens}:{}),...((model.input??model.inputModalities)?{input:(model.input??model.inputModalities).filter((value:string)=>['text','image'].includes(value))}:{})})):[]
   return {id:entry.provider,displayName:profile.displayName??entry.displayName,namespace:entry.settingsNs,revision:descriptor.revision,configured:entry.settingsPath.length===0||Object.keys(profile).length>0,custom:entry.declared===true,defaultBaseURL:entry.defaultBaseURL??'',error:entry.error,credential:await credentialStatus(entry,profile),profile:{displayName:profile.displayName??'',baseURL:profile.baseURL??'',api:profile.api??'',inheritModels:!Array.isArray(profile.models)||(!entry.declared&&!models.length),models}}
  }))
  let customRevision:number|undefined;try{customRevision=section('llm-pi-ai').revision}catch{}
  return {writable:web.settings.writable,customRevision,protocols:supportedProtocols(),providers}
 })
 let saving=false
 writeApi(web,'/gateway-api/model-provider',async raw=>{
  if(saving)throw new ApiError(409,'Another provider update is in progress. Retry after refreshing.')
  saving=true;let storedRef:ReturnType<typeof credentialRef>|undefined,committed=false
  try{
   const input=providerEditSchema.parse(raw),target=locate(input.id,input.create)
   if(!web.settings.writable)throw new ApiError(403,'This profile is read-only')
   if(target.descriptor.revision!==input.revision)throw new ApiError(409,'Provider settings changed elsewhere. Close the editor and reopen it.')
   if((input.create||target.entry?.declared)&&(input.inheritModels||!input.baseURL||!input.api))throw new ApiError(400,'A custom provider requires an endpoint, protocol, and explicit model list')
   const profile=buildProviderProfile(target.profile,input,target.ns)
   if(input.apiKey){
    storedRef=credentialRef('LAI_GATEWAY_PROVIDER_'+input.id.toUpperCase().replace(/[^A-Z0-9]+/g,'_').slice(0,80)+'_'+randomUUID().replaceAll('-','').toUpperCase())
    try{await web.credentials.set(storedRef,input.apiKey)}catch{throw new ApiError(400,'The API key could not be stored. Provider settings were not changed.')}
    profile.apiKeyEnv=storedRef
   }
   const ops=target.path.length?[{op:'set' as const,path:[...target.path],value:profile}]:['baseURL','models','apiKeyEnv'].filter(key=>JSON.stringify(profile[key])!==JSON.stringify(target.profile[key])).map(key=>profile[key]===undefined?{op:'unset' as const,path:[key]}:{op:'set' as const,path:[key],value:profile[key]})
   if(ops.length)await web.settings.mutate(target.descriptor.ns,ops,input.revision)
   committed=true
   return {saved:true,id:input.id}
  }finally{
   if(storedRef&&!committed)await web.credentials.unset(storedRef).catch(()=>{})
   saving=false
  }
 })
 writeApi(web,'/gateway-api/model-provider/discover',async raw=>{
  const input=z.object({id:z.string().max(200).optional(),baseURL:z.string().max(2000),api:z.string().max(100),apiKey:z.string().max(8192).default('')}).parse(raw)
  const entry=input.id?directory().find(item=>item.provider===input.id):undefined,ns=entry?.settingsNs??'llm-pi-ai'
  validateProviderEndpoint(ns,input.baseURL)
  let key=input.apiKey.trim()
  if(!key&&entry){const profile=locate(entry.provider,false).profile;if(typeof profile.apiKeyEnv==='string')key=(await web.credentials.resolve(credentialRef(profile.apiKeyEnv)))?.value??''}
  try{const models=await web.llm.discoverModels(ns,{...(entry?{provider:entry.provider}:{}),...(input.baseURL?{baseURL:input.baseURL}:{}),...(input.api?{api:input.api}:{}),...(key?{apiKey:key}:{})},AbortSignal.timeout(15000));return {models}}
  catch{throw new ApiError(400,'Could not discover models. Check the endpoint, protocol, and authentication, or add model IDs manually.')}
 })
})}
