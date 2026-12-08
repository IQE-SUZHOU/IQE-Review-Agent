import {useCallback,useEffect,useState} from 'react'
import {routes,type Navigate} from './routes'
export function useRouter(){
 const [path,setPath]=useState(location.pathname)
 useEffect(()=>{const back=()=>setPath(location.pathname);window.addEventListener('popstate',back);return()=>window.removeEventListener('popstate',back)},[])
 const navigate=useCallback<Navigate>((next,options)=>{if(options?.replace)history.replaceState(null,'',next);else history.pushState(null,'',next);setPath(new URL(next,location.origin).pathname)},[])
 useEffect(()=>{document.getElementById('gateway-viewport')?.scrollTo(0,0)},[path])
 return {path,navigate}
}
export function RouterView({path,navigate}:{path:string;navigate:Navigate}){
 const route=routes.find(item=>item.path===path)??routes[0]
 return <>{route.render(navigate)}</>
}
