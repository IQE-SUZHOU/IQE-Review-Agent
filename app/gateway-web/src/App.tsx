import {useEffect,useState} from 'react'
import {Spin} from '@arco-design/web-react'
import {api} from './api'
import {useAppearance} from './appearance'
import {GatewayLayout} from './layout/GatewayLayout'
import {AppearanceToggle} from './layout/AppearanceToggle'
import {RouterView,useRouter} from './router'
import {useFirstVisitSetup} from './router/useFirstVisitSetup'
import {DebugNavigationProvider} from './router/debug-navigation'
import {ConnectionError,SignIn} from './pages/access'
export function App(){
 const appearance=useAppearance(),{path,navigate}=useRouter()
 const [auth,setAuth]=useState<'loading'|'ready'|'required'>('loading'),[failure,setFailure]=useState('')
 useEffect(()=>{const controller=new AbortController();void api('/gateway-api/session',{signal:controller.signal}).then(()=>setAuth('ready')).catch(error=>{if(controller.signal.aborted)return;if(error.status===401)setAuth('required');else setFailure(error.message)});const unauthorized=()=>setAuth('required');window.addEventListener('gateway:unauthorized',unauthorized);return()=>{controller.abort();window.removeEventListener('gateway:unauthorized',unauthorized)}},[])
 useFirstVisitSetup(auth==='ready',path,navigate)
 if(failure)return <ConnectionError message={failure}/>
 if(auth==='loading')return <div className="loading"><Spin/></div>
 if(auth==='required')return <><div className="signin-appearance"><AppearanceToggle theme={appearance.theme} onToggle={appearance.toggleTheme}/></div><SignIn/></>
 return <DebugNavigationProvider><GatewayLayout path={path} navigate={navigate} {...appearance}><RouterView path={path} navigate={navigate}/></GatewayLayout></DebugNavigationProvider>
}
