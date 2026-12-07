import {Menu} from '@arco-design/web-react'
import {routes,type Navigate} from '../router/routes'
export function Navigation({path,navigate,compact=false,footer=false}:{path:string;navigate:Navigate;compact?:boolean;footer?:boolean}){
 return <Menu collapse={compact} selectedKeys={[path]} onClickMenuItem={navigate}>{routes.filter(item=>!!item.footer===footer).map(item=><Menu.Item key={item.path} renderItemInTooltip={()=>item.label}>{item.icon}<span className="navigation-label">{item.label}</span></Menu.Item>)}</Menu>
}
