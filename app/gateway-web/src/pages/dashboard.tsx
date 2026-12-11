import {Button,Descriptions,Empty,Grid,Space,Statistic,Table,Timeline,Typography} from '@arco-design/web-react'
import {useRemote} from '../api'
import type {DashboardData} from '../types'
import {LoadingState,PageHeader,Section,StatusTag} from '../components/shared'
import {ActiveRuns} from '../components/active-runs'
export function Dashboard({navigate}:{navigate:(path:string)=>void}){
 const {data,error,loading,reload}=useRemote<DashboardData>('/gateway-api/dashboard',4000)
 return <><PageHeader autoRefresh={error?'error':'active'} title="Dashboard" description="Your agents, connections and recent activity in one place." /><LoadingState loading={loading} error={error} retry={()=>void reload()}>
 {data&&<><div className="stats-grid">{[{title:'Active runs',value:data.activeRuns.total},{title:'Agent roles',value:data.roles.length},{title:'Connected roles',value:data.roles.filter(r=>r.label==='Ready').length},{title:'Agent Presets',value:data.presets.length}].map(s=><Section key={s.title}><Statistic title={s.title} value={s.value}/></Section>)}</div>
 <ActiveRuns data={data.activeRuns} presets={data.presets} navigate={navigate}/>
 {!data.roles.some(r=>r.enabled)&&<Section title="Connect your first agent"><Typography.Paragraph type="secondary">Open the configuration wizard from About to connect your first agent.</Typography.Paragraph><Button type="primary" onClick={()=>navigate('/about')}>Open About</Button></Section>}
 <Section title="Agent roles" extra={<Button type="text" onClick={()=>navigate('/roles')}>Manage roles</Button>}><Table rowKey="id" pagination={false} scroll={{x:720}} data={data.roles} noDataElement={<Empty description="No roles configured"/>} columns={[{title:'Role',dataIndex:'id'},{title:'Connection',render:(_,row)=><StatusTag status={row}/>},{title:'Receive queue',dataIndex:'queue'},{title:'Reply queue',dataIndex:'resultQueue'},{title:'Source',dataIndex:'resultSource'}]}/></Section>
 <div className="dashboard-columns"><Section title="Message broker"><Descriptions column={1} data={[{label:'Address',value:`${data.broker.host}:${data.broker.port}`},{label:'Virtual host',value:data.broker.vhost},{label:'TLS',value:data.broker.tls?'Enabled':'Disabled'},{label:'Subscriptions',value:data.broker.enabled?'Enabled':'Disabled'}]}/><Button type="text" onClick={()=>navigate('/settings')}>MQ Connection</Button></Section><Section title="Recent activity">{!data.events.length?<Empty description="Waiting for messages"/>:<Timeline>{data.events.slice(0,6).map((event,i)=><Timeline.Item key={event.at+i} label={new Date(event.at).toLocaleTimeString()}>{event.kind.replaceAll('_',' ')}</Timeline.Item>)}</Timeline>}<Button type="text" onClick={()=>navigate('/debug')}>View event details</Button></Section></div></>}
 </LoadingState></>
}
