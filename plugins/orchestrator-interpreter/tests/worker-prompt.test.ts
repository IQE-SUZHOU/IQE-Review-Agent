import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {executePreset} from '../src/worker.js'
import type {Preset} from '../src/presets/index.js'
import type {PromptSnapshot} from '../src/presets/prompts.js'
test('an in-flight worker pins its prompt, tools, schema and model while later tasks use edited settings',async()=>{
 const directory=mkdtempSync(join(tmpdir(),'gateway-worker-prompt-'))
 const initial:Preset={id:'review',name:'Inspector',description:'',provider:'provider-a',model:'model-a',reasoningEffort:'',prompt:'',promptSections:{'role/identity':'Inspect original {{literal}} instructions.'},tools:['read'],outputSchema:{type:'object',required:['answer'],properties:{answer:{type:'string'}},additionalProperties:false}}
 let current=structuredClone(initial),settingsRevision=1
 const snapshots:PromptSnapshot[]=[],texts:string[]=[],restrictions:string[][]=[],schemas:unknown[]=[],models:unknown[]=[],inputs:unknown[]=[]
 const ctx:any={presetCatalog:{resolve:async()=>({...structuredClone(current),settingsRevision})},workspaceRegistry:{create:async()=>({id:'workspace'})},sessionPersistence:{flush:async()=>{}},on:()=>()=>{}}
 ctx.sessionController={create:async()=>{},resolveAgent:async()=>{
  let assemble:any,tool:any,selection:any
  const agent:any={ctx:{tools:{restrict:({allow}:{allow:string[]})=>{restrictions.push([...allow]);return()=>{}},register:(definition:any)=>{tool=definition;schemas.push(structuredClone(definition.parameters));return()=>{}}},on:(name:string,callback:any)=>{assert.equal(name,'system-prompt/assemble');assemble=callback;return()=>{}}},model:{select:(value:unknown)=>{models.push(value);selection=value}},followup:(message:any)=>inputs.push(message.content),cancel:()=>{},whenIdle:async()=>{
   // A concurrent edit happens before the first request, after this execution resolved its preset.
   current={...current,model:'model-b',promptSections:{'role/identity':'New instructions'},tools:['bash'],outputSchema:{type:'object',required:['different'],properties:{different:{type:'boolean'}}}};settingsRevision=2
   for(let i=0;i<2;i++){
    const presentation={sections:[{name:'harness:identity',text:'Framework instructions'},{name:'deployment:persona-prefix',text:'Newly mounted persona'}],contexts:[],variables:{}}
    const result=await assemble(presentation,{modelSelection:selection},async()=>presentation)
    texts.push(result.sections.find((section:any)=>section.name==='deployment:persona-prefix').text)
   }
   const payload=schemas.length===1?{answer:'done'}:{different:true};assert.equal((await tool.execute(payload)).accepted,true)
  }}
  return {agent}
 }}
 try{
  await executePreset(ctx,directory,{preset:'review',sessionId:'first',input:{task:'original'},signal:new AbortController().signal,recordPrompt:snapshot=>snapshots.push(structuredClone(snapshot))})
  assert.equal(snapshots.length,1);assert.equal(snapshots[0].settingsRevision,1);assert.equal(snapshots[0].preset.model,'model-a');assert.deepEqual(snapshots[0].preset.tools,['read']);assert.match(texts[0],/original \{\{literal\}\}/);assert.equal(texts[0],texts[1]);assert.match(snapshots[0].systemPrompt!,/Framework instructions/);assert.deepEqual(restrictions[0],['read']);assert.deepEqual((schemas[0] as any).required,['answer'])
  await executePreset(ctx,directory,{preset:'review',sessionId:'second',input:{task:'next'},signal:new AbortController().signal,recordPrompt:snapshot=>snapshots.push(structuredClone(snapshot))})
  assert.equal(snapshots.length,2);assert.equal(snapshots[1].settingsRevision,2);assert.equal(snapshots[1].preset.model,'model-b');assert.equal((snapshots[1].modelSelection as any).model,'model-b');assert.notEqual(snapshots[0].revision,snapshots[1].revision);assert.match(texts[2],/New instructions/);assert.deepEqual(restrictions[1],['bash']);assert.deepEqual((schemas[1] as any).required,['different']);assert.equal(inputs.length,2)
 }finally{rmSync(directory,{recursive:true,force:true})}
})
