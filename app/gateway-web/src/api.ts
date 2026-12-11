import {useCallback,useEffect,useState} from 'react'
import type {Bundle,SettingsView} from './types'
export class ApiError extends Error{constructor(readonly status:number,message:string){super(message)}}
export async function api<T>(path:string,options:{value?:unknown;signal?:AbortSignal}={}):Promise<T>{
 const response=await fetch(path,{method:options.value===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',signal:options.signal,headers:options.value===undefined?undefined:{'content-type':'application/json','x-iqe-config':'1'},body:options.value===undefined?undefined:JSON.stringify(options.value)})
 let data:any;try{data=await response.json()}catch{data={}}
 if(!response.ok){if(response.status===401)window.dispatchEvent(new Event('gateway:unauthorized'));throw new ApiError(response.status,data.error||`Request failed (${response.status})`)}
 return data as T
}
export const paths={mq:'/mq-api/settings',presets:'/presets-api/settings',processor:'/interpreter-api/settings'}
export async function loadBundle():Promise<Bundle>{const [mq,presets,processor]=await Promise.all([api<Bundle['mq']>(paths.mq),api<Bundle['presets']>(paths.presets),api<Bundle['processor']>(paths.processor)]);return {mq,presets,processor}}
export async function saveSection<T>(key:keyof typeof paths,view:SettingsView<T>,value:T){return api<SettingsView<T>>(paths[key],{value:{revision:view.revision,value}})}
export function useRemote<T>(path:string,interval=5000){
 const [data,setData]=useState<T>(),[error,setError]=useState(''),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0)
 const reload=useCallback(()=>setRevision(n=>n+1),[])
 useEffect(()=>{const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined
  const load=async()=>{try{const result=await api<T>(path,{signal:controller.signal});if(!controller.signal.aborted){setData(result);setError('')}}catch(e){if(!controller.signal.aborted)setError((e as Error).message)}finally{if(!controller.signal.aborted){setLoading(false);if(interval)timer=setTimeout(load,interval)}}}
  void load();return()=>{controller.abort();clearTimeout(timer)}
 },[path,interval,revision]);return {data,error,loading,reload}
}
export function useBundle(poll=true){
 const [bundle,setBundle]=useState<Bundle>(),[error,setError]=useState(''),[loading,setLoading]=useState(true)
 const reload=useCallback(async(accept:()=>boolean=()=>true)=>{try{const next=await loadBundle();if(accept()){setBundle(next);setError('')}}catch(e){if(accept())setError((e as Error).message)}finally{if(accept())setLoading(false)}},[])
 useEffect(()=>{if(!poll)return;let active=true,timer:ReturnType<typeof setTimeout>|undefined;const load=async()=>{await reload(()=>active);if(active&&poll)timer=setTimeout(load,5000)};void load();return()=>{active=false;clearTimeout(timer)}},[reload,poll]);return {bundle,error,loading,reload}
}
