import {useEffect,useState} from 'react'
type Theme='light'|'dark'
function read(key:string){try{return localStorage.getItem(key)}catch{return null}}
function write(key:string,value:string){try{localStorage.setItem(key,value)}catch{/* Appearance remains usable when storage is unavailable. */}}
const themeKey='lai-gateway.theme',collapseKey='lai-gateway.sidebar-collapsed'
const savedTheme=read(themeKey)
const initialTheme:Theme=savedTheme==='dark'||savedTheme!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'
function applyTheme(theme:Theme){if(theme==='dark')document.body.setAttribute('arco-theme','dark');else document.body.removeAttribute('arco-theme');document.documentElement.style.colorScheme=theme}
applyTheme(initialTheme)
export function useAppearance(){
 const [theme,setTheme]=useState<Theme>(initialTheme),[collapsed,setCollapsed]=useState(()=>read(collapseKey)==='true')
 useEffect(()=>{applyTheme(theme);write(themeKey,theme)},[theme])
 useEffect(()=>write(collapseKey,String(collapsed)),[collapsed])
 return {theme,collapsed,toggleTheme:()=>setTheme(value=>value==='dark'?'light':'dark'),toggleCollapsed:()=>setCollapsed(value=>!value)}
}
