import {createRoot} from 'react-dom/client'
import {ConfigProvider} from '@arco-design/web-react'
import enUS from '@arco-design/web-react/es/locale/en-US'
import '@arco-design/web-react/dist/css/arco.css'
import './styles.css'
import './theme.css'
import {App} from './App'
createRoot(document.getElementById('root')!).render(<ConfigProvider locale={enUS} componentConfig={{Button:{size:'default'},Input:{size:'default'},Select:{size:'default'}}}><App/></ConfigProvider>)
