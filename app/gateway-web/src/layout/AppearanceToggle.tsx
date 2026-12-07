import {Button,Tooltip} from '@arco-design/web-react'
import {IconMoon,IconSun} from '@arco-design/web-react/icon'
export function AppearanceToggle({theme,onToggle}:{theme:'light'|'dark';onToggle:()=>void}){
 const label=theme==='dark'?'Switch to light mode':'Switch to dark mode'
 return <Tooltip content={label}><Button type="text" icon={theme==='dark'?<IconSun/>:<IconMoon/>} aria-label={label} onClick={onToggle}/></Tooltip>
}
