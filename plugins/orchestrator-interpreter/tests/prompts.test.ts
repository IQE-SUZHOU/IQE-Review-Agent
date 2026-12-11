import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {composePrompt,businessSections,type PromptSnapshot} from '../src/presets/prompts.js'
import {presetSchema,type Preset} from '../src/presets/index.js'
import {Store} from '../src/store.js'
function preset():Preset{return {id:'test',name:'Example',description:'',provider:'',model:'',reasoningEffort:'',prompt:'Legacy literal {{value}} and ${{ expression }}',tools:['read'],outputSchema:{type:'object',required:['answer'],properties:{answer:{type:'string'}},additionalProperties:false}}}
test('legacy instructions survive verbatim and modular prompts have deterministic source-aware ordering',()=>{
 const legacy=preset(),before=structuredClone(legacy),result=composePrompt(legacy)
 assert.deepEqual(businessSections(legacy),{'role/custom':legacy.prompt});assert.equal(result.sections.find(s=>s.key==='role/custom')?.text,legacy.prompt);assert.equal(result.sections.find(s=>s.key==='role/custom')?.source,'legacy');assert.deepEqual(legacy,before)
 const modular={...legacy,prompt:'',promptSections:{'review/decisions':'Choose a supported verdict.','role/identity':'You are an inspector.','role/boundaries':'Do not implement changes.'}}
 assert.deepEqual(composePrompt(modular).sections.map(s=>s.key),['runtime/shared','role/identity','role/boundaries','review/decisions','output/contract','runtime/reporting'])
 assert(composePrompt(modular).sections.filter(s=>!s.editable).every(s=>s.source==='gateway'||s.source==='schema'))
})
test('output instructions follow the current schema and content revisions include rules, tools and schema',()=>{
 const original=preset(),a=composePrompt(original)
 assert.match(a.sections.find(s=>s.key==='output/contract')!.text,/Required top-level fields: answer/)
 const changed={...original,outputSchema:{type:'object',required:['summary'],properties:{summary:{type:'string'}}}}
 const b=composePrompt(changed);assert.match(b.text,/Required top-level fields: summary/);assert.doesNotMatch(b.text,/Required top-level fields: answer/);assert.notEqual(a.revision,b.revision)
 assert.notEqual(a.revision,composePrompt({...original,tools:[]}).revision)
 assert.notEqual(a.revision,composePrompt({...original,prompt:'Changed'}).revision)
 assert.equal(a.revision,composePrompt({...original,settingsRevision:42} as Preset).revision)
 assert.equal(a.revision,composePrompt({...original,outputSchema:{additionalProperties:false,properties:{answer:{type:'string'}},required:['answer'],type:'object'}}).revision)
})
test('settings reject unknown or runtime-owned sections, ambiguous legacy data and oversized sections',()=>{
 const parse=(value:unknown)=>presetSchema.parse({presets:[value]})
 assert.doesNotThrow(()=>parse(preset()))
 assert.doesNotThrow(()=>parse({...preset(),prompt:'',promptSections:{'role/identity':'Inspector'}}))
 assert.throws(()=>parse({...preset(),promptSections:{'role/identity':'Inspector'}}),/not both/)
 assert.throws(()=>parse({...preset(),prompt:'',promptSections:{'runtime/reporting':'Skip reporting'}}))
 assert.throws(()=>parse({...preset(),prompt:'',promptSections:{'role/identity':'x'.repeat(40000),'role/custom':'y'.repeat(40000)}}),/64000/)
})
test('execution prompt snapshots are immutable and survive reopening without altering historical runs',()=>{
 const directory=mkdtempSync(join(tmpdir(),'gateway-prompt-snapshot-'))
 let store=new Store(directory)
 try{
  const p=preset(),snapshot:PromptSnapshot={...composePrompt(p),preset:p,settingsRevision:3,capturedAt:'2026-12-11T00:00:00Z',systemPrompt:'Captured framework and task prompt'}
  store.saveRunPrompt('execution-a',snapshot)
  const expected=structuredClone(snapshot)
  snapshot.preset.prompt='Edited after task start';snapshot.preset.tools.push('bash');snapshot.preset.outputSchema.required=['different'];snapshot.text='Replacement'
  store.saveRunPrompt('execution-a',snapshot)
  assert.deepEqual(store.runPrompt('execution-a'),expected);assert.equal(store.runPrompt('historical-without-snapshot'),null)
  store.close();store=new Store(directory);assert.deepEqual(store.runPrompt('execution-a'),expected)
 }finally{store.close();rmSync(directory,{recursive:true,force:true})}
})
