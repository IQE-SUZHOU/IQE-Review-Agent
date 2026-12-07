import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Alert,Button,Card,ConfigProvider,Drawer,Input,Layout,Menu,Space,Spin,Typography} from '@arco-design/web-react'
import enUS from '@arco-design/web-react/es/locale/en-US'
import {IconApps,IconBug,IconDashboard,IconExport,IconInfoCircle,IconMenu,IconRobot,IconSettings,IconSwap} from '@arco-design/web-react/icon'
import '@arco-design/web-react/dist/css/arco.css'
import './styles.css'
import {api} from './api'
import {Dashboard} from './pages/dashboard'
import {Wizard} from './pages/wizard'
import {Presets,Roles,Settings} from './pages/configuration'
import {About,Debug} from './pages/insights'
const items=[{path:'/',label:'Dashboard',icon:<IconDashboard/>},{path:'/setup',label:'Configuration wizard',icon:<IconApps/>},{path:'/roles',label:'Agent roles',icon:<IconSwap/>},{path:'/presets',label:'Agent Presets',icon:<IconRobot/>},{path:'/settings',label:'Connection settings',icon:<IconSettings/>},{path:'/debug',label:'Debug',icon:<IconBug/>},{path:'/about',label:'About',icon:<IconInfoCircle/>}]
function SignIn(){const [input,setInput]=useState(''),[error,setError]=useState('');function enter(){try{let token=input.trim();if(/^https?:/i.test(token)){const url=new URL(token);if(url.origin!==location.origin)throw Error('Use the launch URL for this Gateway instance.');token=url.searchParams.get('token')??''}if(!token)throw Error('Paste the authenticated launch URL or token from the server terminal.');location.assign('/?token='+encodeURIComponent(token))}catch(e){setError((e as Error).message)}}return <div className="signin"><Card><div className="brand"><span className="brand-mark">L</span><strong>LAI Gateway</strong></div><Typography.Title heading={3}>Connect to your instance</Typography.Title><Typography.Paragraph type="secondary">Open the authenticated launch URL printed by the server, or paste it below. Your token is not stored by this form.</Typography.Paragraph><Input.Password aria-label="Launch URL or token" value={input} onChange={setInput} onPressEnter={enter} placeholder="Launch URL or token" autoComplete="off"/>{error&&<Alert type="error" content={error}/>}<Button type="primary" long onClick={enter}>Continue</Button></Card></div>}
function App(){
 const [auth,setAuth]=useState<'loading'|'ready'|'required'>('loading'),[failure,setFailure]=useState(''),[path,setPath]=useState(location.pathname),[drawer,setDrawer]=useState(false)
 useEffect(()=>{void api('/gateway-api/session').then(()=>setAuth('ready')).catch(error=>{if(error.status===401)setAuth('required');else setFailure(error.message)});const unauthorized=()=>setAuth('required'),back=()=>setPath(location.pathname);window.addEventListener('gateway:unauthorized',unauthorized);window.addEventListener('popstate',back);return()=>{window.removeEventListener('gateway:unauthorized',unauthorized);window.removeEventListener('popstate',back)}},[])
 function navigate(next:string){history.pushState(null,'',next);setPath(next);setDrawer(false);window.scrollTo(0,0)}
 const navigation=<Menu selectedKeys={[path]} onClickMenuItem={navigate}>{items.map(item=><Menu.Item key={item.path}>{item.icon}{item.label}</Menu.Item>)}</Menu>
 if(failure)return <div className="signin"><Card><Alert type="error" content={failure}/><Button onClick={()=>location.reload()}>Retry connection</Button></Card></div>
 if(auth==='loading')return <div className="loading"><Spin/></div>
 if(auth==='required')return <SignIn/>
 const page=path==='/setup'?<Wizard navigate={navigate}/>:path==='/roles'?<Roles navigate={navigate}/>:path==='/presets'?<Presets/>:path==='/settings'?<Settings/>:path==='/debug'?<Debug/>:path==='/about'?<About/>:<Dashboard navigate={navigate}/>
 return <Layout className="gateway-layout"><Layout.Sider width={232} className="gateway-sidebar"><div className="brand"><span className="brand-mark">L</span><strong>LAI Gateway</strong></div>{navigation}<div className="sidebar-note">Messages in. Validated reports out.</div></Layout.Sider><Layout><Layout.Header className="gateway-header"><Space><Button className="mobile-menu" type="text" icon={<IconMenu/>} aria-label="Open navigation" onClick={()=>setDrawer(true)}/><Typography.Text className="header-title">Agent workspace</Typography.Text></Space><Button href="/dsh/" icon={<IconExport/>}>Open DSH</Button></Layout.Header><Layout.Content><main className="gateway-content" key={path}>{page}</main></Layout.Content></Layout><Drawer title="LAI Gateway" visible={drawer} placement="left" width={280} footer={null} onCancel={()=>setDrawer(false)}>{navigation}</Drawer></Layout>
}
createRoot(document.getElementById('root')!).render(<ConfigProvider locale={enUS} componentConfig={{Button:{size:'default'},Input:{size:'default'},Select:{size:'default'}}}><App/></ConfigProvider>)
