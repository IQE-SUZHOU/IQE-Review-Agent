import {Empty,Tag,Typography} from '@arco-design/web-react'
import {JsonBlock} from './shared'
export interface HistoryEvent{type:string;seq:number;time:number;data:Record<string,unknown>;surfaceOp?:unknown}
function Content({value}:{value:unknown}){
 if(typeof value==='string'){let parsed:unknown;try{parsed=JSON.parse(value)}catch{return <div className="message-text">{value}</div>}return <JsonBlock value={parsed}/>}
 if(Array.isArray(value))return <>{value.map((part:any,index)=>part?.type==='text'?<Content key={index} value={part.text}/>:part?.type==='tool-call'?<details key={index}><summary>Tool request: {part.name??part.toolName??'tool'}</summary><JsonBlock value={part.arguments??part}/></details>:part?.type==='reasoning'?<details key={index}><summary>Reasoning</summary><Content value={part.text??part.reasoning}/></details>:<JsonBlock key={index} value={part}/>)}</>
 return value==null?null:<JsonBlock value={value}/>
}
export function Conversation({events}:{events:HistoryEvent[]}){
 const visible=events.filter(event=>(event.surfaceOp===undefined||event.surfaceOp==='append')&&['user/message','assistant/message','tool/call','tool/result','agent/error'].includes(event.type))
 return visible.length?<div className="conversation" aria-label="Conversation history">{visible.map(event=>{
  const d=event.data,message=d.message as any,tool=event.type.startsWith('tool/'),user=event.type==='user/message'
  const label=user?'Input':event.type==='assistant/message'?'Assistant':event.type==='tool/call'?String(d.name??'Tool call'):event.type==='tool/result'?'Tool result':'Error'
  const content=user?d.content:event.type==='assistant/message'?message?.content:event.type==='tool/call'?d.arguments:message?.content??d.result??d.error??d
  return <article key={event.seq} className={'conversation-message '+(user?'message-user':tool?'message-tool':'message-assistant')}><header><Tag color={user?'arcoblue':tool?'orange':undefined}>{label}</Tag><Typography.Text type="secondary">{new Date(event.time).toLocaleString()}</Typography.Text></header>{tool?<details><summary>{event.type==='tool/call'?'View tool arguments':'View tool response'}</summary><Content value={content}/></details>:<Content value={content}/>}</article>
 })}</div>:<Empty description="No conversation messages yet"/>
}
