import {useMemo,useState} from 'react'
import {Button,Collapse,Descriptions,Empty,Input,Space,Tag,Typography} from '@arco-design/web-react'
import {useRemote} from '../api'
import type {EventRecord} from '../types'
import {JsonBlock,LoadingState,PageHeader,Section} from '../components/shared'
export function Debug(){
 const {data,error,loading,reload}=useRemote<{events:EventRecord[]}>('/gateway-api/events',3000),[search,setSearch]=useState('')
 const events=useMemo(()=>data?.events.filter(event=>JSON.stringify(event).toLowerCase().includes(search.toLowerCase())).slice(0,50)??[],[data,search])
 return <><PageHeader title="Debug" description="Raw messages and runtime events. Updates every three seconds." actions={<Button onClick={reload}>Refresh</Button>}/><Section><Input.Search aria-label="Search events" placeholder="Search events, queues or task IDs" value={search} onChange={setSearch} className="section-actions"/><LoadingState loading={loading} error={error} retry={reload}>{!events.length?<Empty description="No events match"/>:<Collapse accordion>{events.map((event,i)=><Collapse.Item key={event.at+i} name={String(i)} header={<Space wrap><Tag>{event.kind.replaceAll('_',' ')}</Tag><Typography.Text type="secondary">{new Date(event.at).toLocaleString()}</Typography.Text></Space>}><JsonBlock value={event.details}/></Collapse.Item>)}</Collapse>}</LoadingState></Section></>
}
export function About({navigate}:{navigate:(path:string)=>void}){
 const {data,error,loading,reload}=useRemote<Record<string,string>>('/interpreter-api/about')
 return <><PageHeader title="About" description="LAI Gateway connects message queues to schema-validated DSH agents."/><LoadingState loading={loading} error={error} retry={reload}><Section title="Instance information"><Descriptions column={1} data={Object.entries(data??{}).map(([label,value])=>({label,value}))}/><Typography.Paragraph type="secondary">Dashboard and configuration workflows use shared Arco Design components. The original DSH workspace is mounted at /dsh/.</Typography.Paragraph><Button href="/dsh/">Open DSH workspace</Button></Section></LoadingState><Section title="Configuration wizard"><Typography.Paragraph type="secondary">Connect a broker, choose an Agent Preset, and configure receive and reply queues.</Typography.Paragraph><Button type="primary" onClick={()=>navigate('/setup')}>Open configuration wizard</Button></Section></>
}
