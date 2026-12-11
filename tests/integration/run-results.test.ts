import {test} from 'node:test'
import assert from 'node:assert/strict'
import {runResult} from '../../app/gateway-web/src/components/run-results-model.js'
import type {HistoryEvent} from '../../app/gateway-web/src/components/conversation-model.js'
const event=(seq:number,type:string,data:Record<string,unknown>={}):HistoryEvent=>({seq,type,time:seq*1000,data})
test('results show one final task document, excluding earlier turns, tool commentary and reasoning',()=>{
 const events=[event(1,'turn/start',{turn:1}),event(2,'assistant/message',{turn:1,message:{content:[{type:'text',text:'Inspecting'},{type:'tool-call',name:'inspect'}]}}),event(3,'tool/call',{turn:1,name:'inspect'}),event(4,'tool/result',{turn:1,message:{content:'inspected'}}),event(5,'assistant/message',{turn:1,message:{content:[{type:'reasoning',text:'private reasoning'},{type:'text',text:'# Review\n\n**Approved**'}]}}),event(6,'turn/end',{turn:1,reason:{kind:'completed'}}),event(7,'turn/start',{turn:2}),event(8,'tool/call',{turn:2,name:'report_result',arguments:{verdict:'approve'}}),event(9,'tool/result',{turn:2,message:{content:'accepted'}}),event(10,'assistant/message',{turn:2,message:{content:'## Summary\n\nDone.'}}),event(11,'turn/end',{turn:2,reason:{kind:'completed'}})]
 assert.equal(runResult([...events,...events].reverse(),'ok')?.text,'## Summary\n\nDone.')
 assert.equal(runResult(events,'running'),undefined)
})
test('results do not invent final text for running, failed or tool-only turns',()=>{
 const events=[event(1,'turn/start',{turn:1}),event(2,'assistant/message',{turn:1,message:{content:'Still working'}})]
 assert.deepEqual(runResult(events,'running'),undefined)
 assert.deepEqual(runResult([...events,event(3,'turn/end',{turn:1,reason:{kind:'error'}})],'failed'),undefined)
 assert.deepEqual(runResult([...events,event(3,'tool/call',{turn:1,name:'report_result'}),event(4,'tool/result',{turn:1,message:{content:'accepted'}}),event(5,'turn/end',{turn:1,reason:{kind:'completed'}})],'ok'),undefined)
 assert.deepEqual(runResult([event(1,'turn/start',{turn:1}),event(2,'assistant/message',{turn:1,message:{content:[{type:'text',text:'Calling tool'},{type:'tool-call',name:'inspect'}]}}),event(3,'turn/end',{turn:1,reason:{kind:'completed'}})],'ok'),undefined)
})
test('results survive partial history and deduplicate when earlier pages load',()=>{
 const tail=[event(5,'assistant/message',{turn:3,message:{content:'# Final'}}),event(6,'turn/end',{turn:3,reason:{kind:'completed'}})]
 assert.equal(runResult(tail,'ok')?.text,'# Final')
 assert.equal(runResult([...tail,event(1,'turn/start',{turn:3}),...tail],'ok')?.text,'# Final')
})
