import {Button,Empty,Tag,Typography} from '@arco-design/web-react'
import type {Preset,Run} from '../types'
import {Section} from './shared'
function elapsed(start:string){
 const seconds=Math.max(0,Math.floor((Date.now()-Date.parse(start))/1000))
 if(!Number.isFinite(seconds))return 'Unknown duration'
 if(seconds<60)return seconds+'s'
 if(seconds<3600)return Math.floor(seconds/60)+'m '+seconds%60+'s'
 return Math.floor(seconds/3600)+'h '+Math.floor(seconds%3600/60)+'m'
}
export function ActiveRuns({data,presets,navigate}:{data:{items:Run[];total:number};presets:Pick<Preset,'id'|'name'>[];navigate:(path:string)=>void}){
 return <Section title="Active runs" extra={<Button type="text" onClick={()=>navigate('/runs')}>View all runs</Button>}>
  {!data.items.length?<Empty description="No active runs"/>:<div className="run-list">{data.items.map(run=><button type="button" key={run.id} className="run-list-item active-run-item" onClick={()=>navigate('/runs?run='+encodeURIComponent(run.id))} aria-label={'View active run '+(run.taskId||run.id)}>
   <div className="active-run-summary"><div><strong>{run.taskId||run.messageId||run.id}</strong><Tag color="arcoblue">Running</Tag></div><span>{run.role} · {presets.find(p=>p.id===run.preset)?.name||run.preset}</span>{run.stepId&&<span>Step {run.stepId} · attempt {run.attempt??'—'}</span>}</div>
   <div className="active-run-timing"><strong>{elapsed(run.startedAt)}</strong><time dateTime={run.startedAt}>{new Date(run.startedAt).toLocaleString()}</time></div>
  </button>)}</div>}
  {data.total>data.items.length&&<Typography.Text type="secondary">Showing {data.items.length} of {data.total} active runs</Typography.Text>}
 </Section>
}
