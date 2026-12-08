import {test} from 'node:test'
import assert from 'node:assert/strict'
import {groupConversation,eventPreview,type HistoryEvent} from '../../app/gateway-web/src/components/conversation-model.js'
const event=(seq:number,type:string,data:Record<string,unknown>={}):HistoryEvent=>({seq,type,time:seq*1000,data})
test('conversation groups by real turns and preserves ordered event counts and outcomes',()=>{
 const events=[event(0,'turn/start',{turn:1}),event(1,'user/message',{content:[{type:'text',text:'Review input'}]}),event(2,'assistant/message',{turn:1,message:{content:[{type:'text',text:'Analyzing changes'}]}}),event(3,'tool/call',{turn:1,name:'inspect_repository',arguments:{branch:'main'}}),event(4,'tool/result',{turn:1,message:{content:[{type:'text',text:'5 files inspected'}]}}),event(5,'turn/end',{turn:1,reason:{kind:'completed'}}),event(6,'turn/start',{turn:2}),event(7,'tool/call',{turn:2,name:'report_result',arguments:{answer:'done'}}),event(8,'turn/end',{turn:2,reason:{kind:'error',error:{message:'Provider failed'}}})]
 const turns=groupConversation([...events].reverse(),'ok');assert.equal(turns.length,2);assert.equal(turns[0].number,1);assert.equal(turns[0].events.length,4);assert.deepEqual(turns[0].events.map(event=>event.seq),[1,2,3,4]);assert.equal(turns[0].status,'Completed');assert.equal(turns[1].title,'Result report');assert.equal(turns[1].status,'Failed');assert.equal(turns[1].reason,'Provider failed')
})
test('partial pages merge into a single turn without inventing completion or duplicating events',()=>{
 const chunk=[event(12,'assistant/message',{turn:4,message:{content:[{type:'text',text:'Working'}]}}),event(13,'tool/call',{turn:4,name:'inspect'})]
 const partial=groupConversation(chunk,'running');assert.equal(partial[0].id,'turn-4');assert.equal(partial[0].partial,true);assert.equal(partial[0].status,'Running')
 const earlier=[event(10,'turn/start',{turn:4}),event(11,'user/message',{content:[]})]
 const merged=groupConversation([...chunk,...earlier,...chunk],'ok');assert.equal(merged.length,1);assert.equal(merged[0].events.length,3);assert.equal(merged[0].id,partial[0].id);assert.equal(merged[0].partial,false);assert.equal(merged[0].status,'Unknown')
})
test('empty failed turns, cancellation and interrupted live turns remain visible',()=>{
 const turns=groupConversation([event(0,'turn/start',{turn:1}),event(1,'turn/end',{turn:1,reason:{kind:'error',error:{message:'No model available'}}}),event(2,'turn/start',{turn:2}),event(3,'turn/end',{turn:2,reason:{kind:'aborted'}}),event(4,'turn/start',{turn:3}),event(5,'assistant/message',{turn:3,message:{content:[]}})],'interrupted')
 assert.equal(turns.length,3);assert.equal(turns[0].events.length,0);assert.equal(turns[0].status,'Failed');assert.equal(turns[1].status,'Cancelled');assert.equal(turns[2].status,'Interrupted')
})
test('input context attaches to its next turn and replacement copies do not duplicate human history',()=>{
 const input=event(0,'user/message',{content:'input'}),replacement={...event(3,'assistant/message',{turn:1,message:{content:[]}}),surfaceOp:{op:'replace',startSeq:0,endSeq:2}}
 const turns=groupConversation([input,event(1,'turn/start',{turn:1}),event(2,'assistant/message',{turn:1,message:{content:[]}}),replacement,event(4,'turn/end',{turn:1,reason:{kind:'completed'}}),event(5,'user/message',{content:'Queued next input'})],'ok')
 assert.equal(turns.length,2);assert.deepEqual(turns[0].events.map(event=>event.seq),[0,2]);assert.equal(turns[1].status,'Context');assert.equal(turns[1].number,undefined)
})
test('compact event previews retain text and bound long tool JSON',()=>{
 assert.equal(eventPreview(event(1,'assistant/message',{message:{content:[{type:'text',text:'Inspecting\nfiles'}]}})),'Inspecting files')
 assert.equal(eventPreview(event(2,'tool/result',{message:{content:[{type:'text',text:'5 files inspected'}]}})),'5 files inspected')
 assert(eventPreview(event(3,'tool/call',{arguments:{value:'x'.repeat(500)}})).length<=180)
})
