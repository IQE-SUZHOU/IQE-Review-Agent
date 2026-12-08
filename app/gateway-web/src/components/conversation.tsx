import {useState} from 'react'
import {Empty,Tag} from '@arco-design/web-react'
import {IconDown,IconRight} from '@arco-design/web-react/icon'
import {JsonBlock} from './shared'
import {eventContent,eventLabel,eventPreview,groupConversation,type HistoryEvent} from './conversation-model'
import './conversation.css'
export type {HistoryEvent} from './conversation-model'
function Content({value}:{value:unknown}){
 if(typeof value==='string'){let parsed:unknown;try{parsed=JSON.parse(value)}catch{return <div className="message-text">{value}</div>}return <JsonBlock value={parsed}/>}
 if(Array.isArray(value))return <>{value.map((part:any,index)=>part?.type==='text'?<Content key={index} value={part.text}/>:part?.type==='tool-call'?<details key={index}><summary>Tool request: {part.name??part.toolName??'tool'}</summary><JsonBlock value={part.arguments??part}/></details>:part?.type==='reasoning'?<details key={index}><summary>Reasoning</summary><Content value={part.text??part.reasoning}/></details>:<JsonBlock key={index} value={part}/>)}</>
 return value==null?null:<JsonBlock value={value}/>
}
export function Conversation({events,runStatus}:{events:HistoryEvent[];runStatus?:string}){
 const [expanded,setExpanded]=useState<Record<string,boolean>>({}),groups=groupConversation(events,runStatus)
 return groups.length?<div className="conversation-turns" aria-label="Conversation history">{groups.map((group,index)=>{
  const open=expanded[group.id]??(index===0||group.status==='Running'),panelId='history-'+group.id
  const color=group.status==='Completed'?'green':group.status==='Running'?'arcoblue':group.status==='Failed'?'red':['Cancelled','Blocked','Interrupted','Token limit'].includes(group.status)?'orange':undefined
  return <section key={group.id} className="conversation-turn"><button type="button" className="turn-heading" aria-expanded={open} aria-controls={panelId} onClick={()=>setExpanded(old=>({...old,[group.id]:!open}))}><strong>{group.number===undefined?group.title:`Turn ${String(group.number).padStart(2,'0')} · ${group.title}`}</strong><span className="turn-heading-meta"><Tag color={color} className="turn-status">{group.status}</Tag><span className="turn-event-count">{group.events.length} {group.events.length===1?'event':'events'}</span>{open?<IconDown/>:<IconRight/>}</span></button>
   <div id={panelId} hidden={!open} className="turn-events">{group.partial&&<p className="turn-note">This page starts within the turn. Load earlier messages for its beginning.</p>}{group.reason&&<p className="turn-error">{group.reason}</p>}{group.events.map(event=><details key={event.seq} className="turn-event"><summary><span className="turn-event-heading"><span>{eventLabel(event)}</span><time dateTime={new Date(event.time).toISOString()}>{new Date(event.time).toLocaleTimeString()}</time></span><span className="turn-event-preview">{event.type==='tool/call'?'Arguments: ':event.type==='tool/result'?'Result: ':''}{eventPreview(event)}</span></summary><div className="turn-event-content"><Content value={eventContent(event)}/></div></details>)}</div>
  </section>
 })}</div>:<Empty description="No conversation messages yet"/>
}
