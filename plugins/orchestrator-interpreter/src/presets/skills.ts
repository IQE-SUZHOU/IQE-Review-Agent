import type {Context} from '@deepseek-ai/cordis'
import {isSkillName,type SkillSummary} from '@deepseek-ai/dsh-skill'
import {z} from 'zod'
import {ApiError} from '../shared/index.js'
export const managedSkillSchema=z.object({name:z.string().max(64).refine(isSkillName,'Use a lowercase kebab-case skill name'),description:z.string().trim().min(1).max(2000),content:z.string().max(64000).refine(value=>!!value.trim(),'Enter Markdown instructions'),enabled:z.boolean(),modelInvocable:z.boolean(),userInvocable:z.boolean()})
export type ManagedSkill=z.infer<typeof managedSkillSchema>
export const managedSkillsSchema=z.array(managedSkillSchema).max(50).refine(skills=>new Set(skills.map(skill=>skill.name)).size===skills.length,'Duplicate skill name')
export class ManagedSkills{
 private active=new Map<string,{json:string;dispose:()=>void}>()
 constructor(private ctx:Context){}
 async validate(skills:ManagedSkill[],observed?:SkillSummary[]){
  const catalog=observed??await this.ctx.skills.list({cwd:process.cwd(),signal:AbortSignal.timeout(10000)})
  for(const skill of skills.filter(skill=>skill.enabled))if(catalog.some(item=>item.name===skill.name&&item.provider!=='lai-gateway'))throw new ApiError(400,'A skill with this name is supplied by another provider. Choose a different name.')
 }
 apply(skills:ManagedSkill[]){
  const enabled=new Map(skills.filter(skill=>skill.enabled).map(skill=>[skill.name,skill]))
  for(const [name,entry] of this.active)if(!enabled.has(name)||entry.json!==JSON.stringify(enabled.get(name))){entry.dispose();this.active.delete(name)}
  for(const skill of enabled.values())if(!this.active.has(skill.name)){
   const dispose=this.ctx.skills.register({name:skill.name,description:skill.description,content:skill.content,source:'runtime',provider:'lai-gateway',invocation:{modelInvocable:skill.modelInvocable,userInvocable:skill.userInvocable}})
   this.active.set(skill.name,{json:JSON.stringify(skill),dispose})
  }
 }
 dispose(){for(const entry of this.active.values())entry.dispose();this.active.clear()}
}
