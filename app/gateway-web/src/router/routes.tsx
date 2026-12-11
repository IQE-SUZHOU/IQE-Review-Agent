import type {ReactNode} from 'react'
import {IconBranch,IconCloud,IconFile,IconBook,IconHistory,IconApps,IconBug,IconDashboard,IconInfoCircle,IconRobot,IconLink,IconSwap} from '@arco-design/web-react/icon'
import {Dashboard} from '../pages/dashboard'
import {Wizard} from '../pages/wizard'
import {Presets,Roles,Settings} from '../pages/configuration'
import {Runs} from '../pages/runs'
import {Skills} from '../pages/skills'
import {Models} from '../pages/models'
import {About,Debug} from '../pages/insights'
export type Navigate=(path:string,options?:{replace?:boolean})=>void
interface Route{path:string;label:string;icon:ReactNode;footer?:boolean;hidden?:boolean;debugOnly?:boolean;group?:'agents'|'settings';render:(navigate:Navigate)=>ReactNode}
export const navigationGroups={agents:{label:'Agents',icon:<IconRobot/>},settings:{label:'Connections',icon:<IconLink/>}}
export const routes:Route[]=[
 {path:'/',label:'Dashboard',icon:<IconDashboard/>,render:navigate=><Dashboard navigate={navigate}/>},
 {path:'/runs',label:'Runs',icon:<IconHistory/>,render:()=> <Runs/>},
 {path:'/setup',label:'Configuration wizard',hidden:true,icon:<IconApps/>,render:navigate=><Wizard navigate={navigate}/>},
 {path:'/roles',label:'Agent roles',group:'agents',icon:<IconBranch/>,render:navigate=><Roles navigate={navigate}/>},
 {path:'/presets',label:'Agent Presets',group:'agents',icon:<IconFile/>,render:()=> <Presets/>},
 {path:'/skills',label:'Skills',group:'agents',icon:<IconBook/>,render:navigate=><Skills navigate={navigate}/>},
 {path:'/settings',label:'MQ Connection',group:'settings',icon:<IconSwap/>,render:()=> <Settings/>},
 {path:'/models',label:'Model Providers',group:'settings',icon:<IconCloud/>,render:()=> <Models/>},
 {path:'/debug',label:'Debug',debugOnly:true,icon:<IconBug/>,render:()=> <Debug/>},
 {path:'/about',label:'About',icon:<IconInfoCircle/>,footer:true,render:navigate=> <About navigate={navigate}/>},
]
