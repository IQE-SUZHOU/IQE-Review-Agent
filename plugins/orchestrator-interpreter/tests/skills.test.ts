import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ManagedSkills,managedSkillsSchema,type ManagedSkill} from '../src/presets/skills.js'
const skill:ManagedSkill={name:'review-evidence',description:'Review the supplied evidence',content:'  Preserve instruction spacing.\n',enabled:true,modelInvocable:true,userInvocable:false}
test('skill validation rejects invalid and duplicate definitions while preserving Markdown',()=>{
 assert.equal(managedSkillsSchema.parse([skill])[0].content,skill.content)
 for(const invalid of [{...skill,name:'Bad_Name'},{...skill,description:''},{...skill,content:'  '},{...skill,content:'x'.repeat(64001)}])assert.equal(managedSkillsSchema.safeParse([invalid]).success,false)
 assert.equal(managedSkillsSchema.safeParse([skill,skill]).success,false)
})
test('managed skill updates, disabling, removal and shutdown release only owned registrations',async()=>{
 const entries=new Map<string,any>();let registrations=0
 const ctx:any={skills:{list:async()=>[...entries.values()],register:(entry:any)=>{registrations++;entries.set(entry.name,entry);return()=>{if(entries.get(entry.name)===entry)entries.delete(entry.name)}}}}
 const registry=new ManagedSkills(ctx);await registry.validate([skill]);registry.apply([skill]);registry.apply([skill]);assert.equal(registrations,1);assert.equal(entries.get(skill.name).invocation.userInvocable,false)
 registry.apply([{...skill,content:'Updated'}]);assert.equal(entries.get(skill.name).content,'Updated');assert.equal(registrations,2)
 registry.apply([{...skill,enabled:false}]);assert.equal(entries.size,0);registry.apply([skill]);registry.apply([]);assert.equal(entries.size,0);registry.apply([skill]);registry.dispose();assert.equal(entries.size,0)
})
test('enabled managed skills cannot override a catalog entry from another provider',async()=>{
 const ctx:any={skills:{list:async()=>[{name:skill.name,provider:'filesystem'}]}}
 const registry=new ManagedSkills(ctx);await assert.rejects(registry.validate([skill]),/another provider/);await registry.validate([{...skill,enabled:false}])
})
