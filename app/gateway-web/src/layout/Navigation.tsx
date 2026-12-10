import {useEffect,useState} from 'react'
import {Menu} from '@arco-design/web-react'
import {navigationGroups,routes,type Navigate} from '../router/routes'
import {useDebugNavigation} from '../router/debug-navigation'
export function Navigation({path,navigate,compact=false,footer=false}:{path:string;navigate:Navigate;compact?:boolean;footer?:boolean}){
 const debug=useDebugNavigation()
 const activeGroup=routes.find(item=>item.path===path)?.group
 const [openKeys,setOpenKeys]=useState<string[]>(()=>activeGroup?[activeGroup]:[])
 useEffect(()=>{if(activeGroup)setOpenKeys(keys=>keys.includes(activeGroup)?keys:[...keys,activeGroup])},[activeGroup])
 const items=routes.filter(item=>!item.hidden&&(!item.debugOnly||debug.enabled)&&!!item.footer===footer)
 const link=(item:typeof routes[number])=><Menu.Item key={item.path} renderItemInTooltip={()=>item.label}>{item.icon}<span className="navigation-label">{item.label}</span></Menu.Item>
 return <Menu collapse={compact} selectedKeys={[path]} openKeys={openKeys} onClickSubMenu={(_key,keys)=>setOpenKeys(keys)} onClickMenuItem={navigate}>{items.map(item=>{
  if(!item.group)return link(item)
  if(items.find(candidate=>candidate.group===item.group)!==item)return null
  const group=navigationGroups[item.group]
  return <Menu.SubMenu key={item.group} title={<>{group.icon}<span className="navigation-label">{group.label}</span></>}>{items.filter(child=>child.group===item.group).map(link)}</Menu.SubMenu>
 })}</Menu>
}
