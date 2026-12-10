import {test} from 'node:test'
import assert from 'node:assert/strict'
import {loadProjectPresets,seedProjectPresets,projectPresetId} from '../src/presets/project-presets.js'
import {presetSchema,type PresetSettings} from '../src/presets/index.js'
const parse=(value:unknown)=>{const {id,...definition}=presetSchema.parse({presets:[{...(value as object),id:'validation'}]}).presets[0];return definition}
test('a fresh installation loads the packaged IQE project with random immutable preset identity',async()=>{
 const projects=await loadProjectPresets(parse)
 const first=seedProjectPresets({presets:[],skills:[]},projects),second=seedProjectPresets({presets:[],skills:[]},projects)
 const preset=first.settings.presets.find(p=>p.name==='IQE Reviewer 6a')!
 assert(preset);assert.equal(preset.tools.length,33);assert.deepEqual(preset.outputSchema.required,['verdict','reason_code','requested_info','checks'])
 assert.equal(preset.basePreset,'standard');assert.equal(preset.provider,'');assert.equal(preset.model,'');assert.match(preset.prompt,/report_result/)
 assert.match(preset.id,/^preset-[0-9a-f-]{36}$/);assert.notEqual(preset.id,second.settings.presets[0].id)
 assert.equal(first.settings.projectPresets!['iqe-reviewer-6a'],preset.id)
 assert.equal(seedProjectPresets(first.settings,projects).changed,false)
 assert.doesNotThrow(()=>presetSchema.parse(first.settings))
})
test('existing project settings are adopted without overwriting model, tools, prompt, schema or skills',async()=>{
 const projects=await loadProjectPresets(parse),existing={...projects[0].preset,id:'existing-project',provider:'custom',model:'custom-model',prompt:'User instructions',tools:[],outputSchema:{type:'object',required:['custom'],properties:{custom:{type:'string'}}}}
 const current:PresetSettings={presets:[existing],skills:[]}
 const next=seedProjectPresets(current,projects)
 assert.equal(next.settings.presets.length,1);assert.deepEqual(next.settings.presets[0],existing)
 assert.deepEqual(current,{presets:[existing],skills:[]});assert.equal(next.settings.projectPresets![projects[0].key],existing.id)
 const renamed={...next.settings,presets:[{...existing,name:'My edited name'}]}
 assert.deepEqual(seedProjectPresets(renamed,projects).settings,renamed)
})
test('project definitions remain editable but a bound project cannot be removed or change its ID',async()=>{
 const projects=await loadProjectPresets(parse),{settings}=seedProjectPresets({presets:[],skills:[]},projects)
 assert.throws(()=>presetSchema.parse({...settings,presets:[]}),/Project presets cannot be removed/)
 assert.throws(()=>presetSchema.parse({...settings,presets:settings.presets.map(p=>({...p,id:'replacement'}))}),/Project presets cannot be removed/)
 assert.doesNotThrow(()=>presetSchema.parse({...settings,presets:settings.presets.map(p=>({...p,prompt:'Edited prompt',name:'Edited name'}))}))
 const recovered=seedProjectPresets({...settings,presets:[]},projects)
 assert.equal(recovered.settings.presets[0].id,settings.presets[0].id)
})

test('project role references resolve to the instance-local preset ID without name or ID aliases',async()=>{
 const projects=await loadProjectPresets(parse),{settings}=seedProjectPresets({presets:[],skills:[]},projects)
 const id=settings.projectPresets!['iqe-reviewer-6a']
 assert.equal(projectPresetId('project:iqe-reviewer-6a',settings.projectPresets),id)
 assert.equal(projectPresetId(id,settings.projectPresets),id)
 assert.throws(()=>projectPresetId('project:unknown',settings.projectPresets),/Project preset not available/)
 assert.throws(()=>projectPresetId('project:__proto__',settings.projectPresets),/Project preset not available/)
})
