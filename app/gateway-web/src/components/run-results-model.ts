import {eventContent,groupConversation,type HistoryEvent} from './conversation-model'
export function runResult(events:HistoryEvent[],runStatus:string){
 if(runStatus==='running')return undefined
 const turn=groupConversation(events,runStatus).filter(turn=>turn.number!==undefined).at(-1)
 if(turn?.status!=='Completed')return undefined
 const last=turn.events.at(-1)
 if(last?.type!=='assistant/message')return undefined
 const content=eventContent(last)
 if(Array.isArray(content)&&content.some(part=>part?.type==='tool-call'))return undefined
 const text=typeof content==='string'?content:Array.isArray(content)?content.filter(part=>part?.type==='text').map(part=>part.text).filter(text=>typeof text==='string').join('\n\n'):''
 return text.trim()?{text,time:last.time}:undefined
}
