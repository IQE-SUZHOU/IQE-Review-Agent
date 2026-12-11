import {useMemo,useState} from 'react'
import {Button,Collapse,Empty,Input,List,Space,Switch,Tag,Typography} from '@arco-design/web-react'
import {useRemote} from '../api'
import type {EventRecord} from '../types'
import {JsonBlock,LoadingState,PageHeader,Section} from '../components/shared'
import {useDebugNavigation} from '../router/debug-navigation'
export function Debug(){
 const {data,error,loading,reload}=useRemote<{events:EventRecord[]}>('/gateway-api/events',3000),[search,setSearch]=useState('')
 const events=useMemo(()=>data?.events.filter(event=>JSON.stringify(event).toLowerCase().includes(search.toLowerCase())).slice(0,50)??[],[data,search])
 return <><PageHeader autoRefresh={error?'error':'active'} title="Debug" description="Raw messages and runtime events. Updates every three seconds."/><Section><Input.Search aria-label="Search events" placeholder="Search events, queues or task IDs" value={search} onChange={setSearch} className="section-actions"/><LoadingState loading={loading} error={error} retry={()=>void reload()}>{!events.length?<Empty description="No events match"/>:<Collapse accordion>{events.map((event,i)=><Collapse.Item key={event.at+i} name={String(i)} header={<Space wrap><Tag>{event.kind.replaceAll('_',' ')}</Tag><Typography.Text type="secondary">{new Date(event.at).toLocaleString()}</Typography.Text></Space>}><JsonBlock value={event.details}/></Collapse.Item>)}</Collapse>}</LoadingState></Section></>
}
export function About({navigate}:{navigate:(path:string)=>void}){
 const {data,error,loading,reload}=useRemote<Record<string,string>>('/interpreter-api/about')
 const debug=useDebugNavigation()
 const information=[...Object.entries(data??{}).map(([label,value])=>({label,value})),{label:'Debug menu',value:<Switch checked={debug.enabled} onChange={debug.setEnabled} aria-label="Show Debug in navigation"/>}]
 return <><PageHeader autoRefresh={error?'error':'active'} title="About" description="LAI Gateway connects message queues to schema-validated DSH agents."/><LoadingState loading={loading} error={error} retry={()=>void reload()}><Section title="Instance information"><List bordered={false} dataSource={information} render={item=><List.Item key={item.label}><div className="instance-information-row"><Typography.Text type="secondary" className="instance-information-label">{item.label}</Typography.Text><div className="instance-information-value">{item.value}</div></div></List.Item>}/><Typography.Paragraph type="secondary">Enable the Debug menu to show runtime events in this browser's navigation.</Typography.Paragraph><Button href="/dsh/">Open DSH workspace</Button></Section></LoadingState><Section title="Configuration wizard"><Typography.Paragraph type="secondary">Connect a broker, choose an Agent Preset, and configure receive and reply queues.</Typography.Paragraph><Button type="primary" onClick={()=>navigate('/setup')}>Open configuration wizard</Button></Section></>
}
