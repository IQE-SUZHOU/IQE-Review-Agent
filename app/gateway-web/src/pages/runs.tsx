import {useState} from 'react'
import {Alert,Button,Descriptions,Empty,Input,Pagination,Space,Tag,Typography} from '@arco-design/web-react'
import {api,useRemote} from '../api'
import {Conversation,type HistoryEvent} from '../components/conversation'
import {ErrorNotice,LoadingState,PageHeader,Section} from '../components/shared'
import type {Run} from '../types'
interface History{run:Run;records:{type:string;event:HistoryEvent}[];hasMore:boolean;cursor:number;unavailable?:string}
const statusLabel:Record<string,string>={running:'Running',ok:'Completed',retryable:'Execution failed',expired:'Expired',interrupted:'Interrupted',failed:'Failed'}
function RunStatus({run}:{run:Run}){return <Tag color={run.status==='ok'?'green':run.status==='running'?'arcoblue':run.status==='expired'?'orange':'red'}>{statusLabel[run.status]??run.status}</Tag>}
export function Runs(){
 const [search,setSearch]=useState(''),[page,setPage]=useState(1),[selected,setSelected]=useState(()=>new URLSearchParams(location.search).get('run')??'')
 const list=useRemote<{items:Run[];total:number}>('/gateway-api/runs?limit=20&offset='+((page-1)*20)+'&search='+encodeURIComponent(search),3000)
 function select(id:string){setSelected(id);history.replaceState(null,'','/runs?run='+encodeURIComponent(id))}
 return <><PageHeader autoRefresh={list.error?'error':'active'} title="Runs" description="Trace MQ task identifiers to Agent sessions and read their conversation history."/><div className="runs-layout"><Section title="Executions"><Input.Search allowClear placeholder="Task, subtask, message, session or role" aria-label="Search executions" value={search} onChange={value=>{setSearch(value);setPage(1)}}/><ErrorNotice error={list.error}/><LoadingState loading={list.loading}>
 <div className="run-list">{list.data?.items.map(run=><button key={run.id} className={'run-list-item'+(selected===run.id?' selected':'')} onClick={()=>select(run.id)}><div><strong>{run.taskId||run.messageId||run.id}</strong><RunStatus run={run}/></div><span>{run.role} · {run.subTaskId||run.stepId||run.preset}</span><time>{new Date(run.startedAt).toLocaleString()}</time></button>)}{!list.data?.items.length&&<Empty description="No matching runs"/>}</div>
 <Pagination simple size="small" current={page} pageSize={20} total={list.data?.total??0} onChange={setPage}/></LoadingState></Section>{selected?<RunDetail key={selected} id={selected}/>:<Section><Empty description="Select a run to view its conversation"/></Section>}</div></>
}
function RunDetail({id}:{id:string}){
 const latest=useRemote<History>('/gateway-api/run-history?id='+encodeURIComponent(id),2000),[older,setOlder]=useState<HistoryEvent[]>([]),[more,setMore]=useState<boolean>(),[loading,setLoading]=useState(false),[error,setError]=useState('')
 // Preserve loaded older pages while live refreshes update the newest window.
 const all=new Map<number,HistoryEvent>();for(const event of [...older,...(latest.data?.records.map(record=>record.event)??[])])all.set(event.seq,event)
 const events=[...all.values()].sort((a,b)=>a.seq-b.seq),run=latest.data?.run,hasMore=older.length?more:latest.data?.hasMore
 async function loadOlder(){if(!latest.data||!events.length)return;setLoading(true);try{const data=await api<History>('/gateway-api/run-history?id='+encodeURIComponent(id)+'&beforeSeq='+events[0].seq+'&throughSeq='+latest.data.cursor);setOlder([...events,...data.records.map(record=>record.event)]);setMore(data.hasMore);setError('')}catch(e){setError((e as Error).message)}finally{setLoading(false)}}
 return <Section title="Conversation history" extra={run&&<RunStatus run={run}/>}><LoadingState loading={latest.loading} error={latest.error} retry={latest.reload}>{run&&<><Descriptions column={1} size="small" data={[{label:'Task ID',value:run.taskId||'—'},{label:'Subtask / step',value:[run.subTaskId,run.stepId].filter(Boolean).join(' / ')||'—'},{label:'Message ID',value:run.messageId||'—'},{label:'AMQP message ID',value:run.deliveryMessageId||'—'},{label:'Receive queue',value:run.queue||'—'},{label:'Correlation ID',value:run.correlationId||'—'},{label:'Idempotency key',value:run.idempotencyKey},{label:'Role / preset',value:run.role+' / '+run.preset},{label:'Session ID',value:run.sessionId||'No session'},{label:'Attempt',value:run.attempt??'—'}]}/><Typography.Paragraph type="secondary">Execution status is separate from result delivery. Publisher confirmations are recorded in Debug.</Typography.Paragraph>{run.error&&<Alert type="error" content={run.error}/>}{latest.data?.unavailable&&<Alert type="info" content={latest.data.unavailable}/>}<ErrorNotice error={error}/>{hasMore&&<Space className="section-actions"><Button loading={loading} onClick={()=>void loadOlder()}>Load earlier messages</Button></Space>}<Conversation events={events} runStatus={run.status}/></>}</LoadingState></Section>
}
