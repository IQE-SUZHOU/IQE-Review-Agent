export interface HistoryEvent{type:string;seq:number;time:number;data:Record<string,unknown>;surfaceOp?:unknown}
export interface ConversationTurn{id:string;firstSeq:number;number?:number;events:HistoryEvent[];status:string;title:string;reason?:string;partial:boolean}
const visibleTypes=new Set(['user/message','assistant/message','tool/call','tool/result','agent/error'])
const turnNumber=(value:unknown)=>typeof value==='number'&&Number.isInteger(value)&&value>=0?value:undefined
export function groupConversation(events:HistoryEvent[],runStatus?:string):ConversationTurn[]{
 const ordered=[...new Map(events.map(event=>[event.seq,event])).values()].sort((a,b)=>a.seq-b.seq)
 const groups:ConversationTurn[]=[],byNumber=new Map<number,ConversationTurn>(),started=new Set<string>(),ended=new Set<string>()
 let active:ConversationTurn|undefined,pending:HistoryEvent[]=[]
 function ensure(number:number,seq:number){let group=byNumber.get(number);if(!group){group={id:'turn-'+number,firstSeq:seq,number,events:[],status:'Unknown',title:'Agent execution',partial:true};groups.push(group);byNumber.set(number,group)}return group}
 function context(){if(!pending.length)return;groups.push({id:'context-'+pending[0].seq,firstSeq:pending[0].seq,events:pending,status:'Context',title:'Input and context',partial:false});pending=[]}
 for(const event of ordered){
  const number=turnNumber(event.data.turn)
  if(event.type==='turn/start'&&number!==undefined){active=ensure(number,event.seq);started.add(active.id);active.partial=false;active.events.push(...pending);pending=[];continue}
  if(event.type==='turn/end'&&number!==undefined){const group=ensure(number,event.seq),reason=event.data.reason as {kind?:string;error?:{message?:string}}|undefined
   const statuses:Record<string,string>={completed:'Completed',aborted:'Cancelled',blocked:'Blocked',error:'Failed','max-tokens':'Token limit',interrupted:'Interrupted',forked:'Forked'}
   group.status=statuses[reason?.kind??'']??'Ended';group.reason=reason?.error?.message;ended.add(group.id);if(active===group)active=undefined;continue
  }
  if(!visibleTypes.has(event.type)||(event.surfaceOp!==undefined&&event.surfaceOp!=='append'))continue
  if(number!==undefined){active=ensure(number,event.seq);active.events.push(...pending);pending=[]}
  if(active)active.events.push(event);else pending.push(event)
 }
 context()
 const visible=groups.sort((a,b)=>Math.min(a.firstSeq,a.events[0]?.seq??Infinity)-Math.min(b.firstSeq,b.events[0]?.seq??Infinity))
 const lastTurn=visible.filter(group=>group.number!==undefined).at(-1)
 for(const group of visible){
  if(group.number===undefined)continue
  if(!ended.has(group.id)){if(group===lastTurn&&runStatus==='running')group.status='Running';else if(group===lastTurn&&runStatus==='interrupted')group.status='Interrupted'}
  group.partial=!started.has(group.id)
  if(group.events.some(event=>event.type==='tool/call'&&event.data.name==='report_result'))group.title='Result report'
 }
 return visible
}
export function eventLabel(event:HistoryEvent){
 if(event.type==='user/message')return (event.data.source as {kind?:string}|undefined)?.kind==='runtime-context'?'Runtime Context':'Input Message'
 if(event.type==='assistant/message')return 'Assistant Message'
 if(event.type==='tool/call')return 'Tool Call · '+String(event.data.name??'tool')
 return event.type==='tool/result'?'Tool Result':'Error'
}
export function eventContent(event:HistoryEvent):unknown{
 const d=event.data,message=d.message as {content?:unknown}|undefined
 return event.type==='user/message'?d.content:event.type==='assistant/message'?message?.content:event.type==='tool/call'?d.arguments:message?.content??d.result??d.error??d
}
export function eventPreview(event:HistoryEvent):string{
 function text(value:unknown):string{
  if(typeof value==='string')return value
  if(Array.isArray(value))return value.map(part=>part?.type==='text'?text(part.text):part?.type==='tool-call'?'Requests '+String(part.name??part.toolName??'tool'):part?.type==='reasoning'?'Reasoning':text(part)).join(' ')
  return value==null?'':JSON.stringify(value)
 }
 const value=text(eventContent(event)).replace(/\s+/g,' ').trim()
 return value.length>180?value.slice(0,177)+'…':value||'No text content'
}
