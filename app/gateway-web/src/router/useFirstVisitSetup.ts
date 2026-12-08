import {useEffect,useRef} from 'react'
import {firstVisitDestination} from './first-visit'
import type {Navigate} from './routes'
export function useFirstVisitSetup(ready:boolean,path:string,navigate:Navigate){
 const handled=useRef(false)
 useEffect(()=>{
  if(!ready||handled.current||(path!=='/'&&path!=='/setup'))return
  handled.current=true
  const destination=firstVisitDestination(path,{getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)})
  if(destination)navigate(destination,{replace:true})
 },[ready,path,navigate])
}
