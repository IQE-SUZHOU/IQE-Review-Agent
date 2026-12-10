import {createContext,useContext,useEffect,useState,type ReactNode} from 'react'
const storageKey='lai-gateway.debug-navigation'
const DebugNavigationContext=createContext({enabled:false,setEnabled:(_enabled:boolean)=>{}})
function read(){try{return localStorage.getItem(storageKey)==='true'}catch{return false}}
export function DebugNavigationProvider({children}:{children:ReactNode}){
 const [enabled,setEnabled]=useState(read)
 useEffect(()=>{try{localStorage.setItem(storageKey,String(enabled))}catch{/* The switch remains usable when browser storage is unavailable. */}},[enabled])
 return <DebugNavigationContext.Provider value={{enabled,setEnabled}}>{children}</DebugNavigationContext.Provider>
}
export function useDebugNavigation(){return useContext(DebugNavigationContext)}
