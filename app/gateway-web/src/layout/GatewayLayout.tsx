import {useState,type ReactNode} from 'react'
import {Button,Drawer,Layout,Space,Tooltip,Typography} from '@arco-design/web-react'
import {IconExport,IconMenu,IconMenuFold,IconMenuUnfold} from '@arco-design/web-react/icon'
import {Brand} from '../components/brand'
import type {Navigate} from '../router/routes'
import {Navigation} from './Navigation'
import {AppearanceToggle} from './AppearanceToggle'
import './styles.css'
interface Props{path:string;navigate:Navigate;theme:'light'|'dark';collapsed:boolean;toggleTheme:()=>void;toggleCollapsed:()=>void;children:ReactNode}
export function GatewayLayout({path,navigate,theme,collapsed,toggleTheme,toggleCollapsed,children}:Props){
 const [drawer,setDrawer]=useState(false)
 const go:Navigate=next=>{navigate(next);setDrawer(false)}
 return <Layout className={'gateway-layout'+(collapsed?' sidebar-collapsed':'')}>
  <Layout.Sider width={232} collapsedWidth={72} collapsed={collapsed} className="gateway-sidebar"><Brand compact={collapsed}/><div className="sidebar-navigation"><Navigation path={path} navigate={go} compact={collapsed}/></div><div className="sidebar-footer"><Navigation path={path} navigate={go} compact={collapsed} footer/></div></Layout.Sider>
  <Layout className="gateway-main"><Layout.Header className="gateway-header"><Space><Tooltip content={collapsed?'Expand navigation':'Collapse navigation'}><Button className="desktop-menu" type="text" icon={collapsed?<IconMenuUnfold/>:<IconMenuFold/>} aria-label={collapsed?'Expand navigation':'Collapse navigation'} aria-expanded={!collapsed} onClick={toggleCollapsed}/></Tooltip><Button className="mobile-menu" type="text" icon={<IconMenu/>} aria-label="Open navigation" onClick={()=>setDrawer(true)}/><Typography.Text className="header-title">Agent workspace</Typography.Text></Space><Space><AppearanceToggle theme={theme} onToggle={toggleTheme}/><Button href="/dsh/" icon={<IconExport/>}>Open DSH</Button></Space></Layout.Header>
   <Layout.Content id="gateway-viewport" className="gateway-viewport"><main className="gateway-content" key={path}>{children}</main></Layout.Content>
  </Layout>
  <Drawer title="LAI Gateway" visible={drawer} placement="left" width={280} footer={null} onCancel={()=>setDrawer(false)}><div className="drawer-navigation"><Navigation path={path} navigate={go}/><div className="drawer-footer"><Navigation path={path} navigate={go} footer/></div></div></Drawer>
 </Layout>
}
