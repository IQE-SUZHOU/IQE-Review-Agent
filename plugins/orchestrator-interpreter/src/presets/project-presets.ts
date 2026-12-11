import {LEGACY_REVIEWER_PROMPT} from './legacy-reviewer-prompt.js'
import {readFile,readdir} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import type {Preset,PresetSettings} from './index.js'
export interface ProjectPreset{key:string;preset:Omit<Preset,'id'>}
export function projectPresetId(reference:string,bindings:Readonly<Record<string,string>>={}):string{
 if(!reference.startsWith('project:'))return reference
 const key=reference.slice('project:'.length),id=Object.hasOwn(bindings,key)?bindings[key]:undefined
 if(!id)throw new Error('Project preset not available: '+key)
 return id
}
export async function loadProjectPresets(parse:(value:unknown)=>Omit<Preset,'id'>,directory=new URL('../../project-presets/',import.meta.url)):Promise<ProjectPreset[]>{
 const names=(await readdir(directory)).filter(name=>name.endsWith('.json')).sort()
 return Promise.all(names.map(async name=>{
  const key=name.slice(0,-5)
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key))throw new Error('Invalid project preset filename: '+name)
  return {key,preset:parse(JSON.parse(await readFile(new URL(name,directory),'utf8')))}
 }))
}
export function seedProjectPresets(current:PresetSettings,projects:ProjectPreset[]):{settings:PresetSettings;changed:boolean}{
 const settings=structuredClone(current),bindings={...current.projectPresets}
 let changed=false
 for(const project of projects){
  const bound=bindings[project.key]
  const existing=bound?settings.presets.find(p=>p.id===bound):settings.presets.find(p=>p.name===project.preset.name&&!Object.values(bindings).includes(p.id))
  const id=existing?.id??bound??'preset-'+randomUUID()
  if(existing&&!existing.promptSections&&project.key==='iqe-reviewer-6a'&&existing.prompt===LEGACY_REVIEWER_PROMPT){
   existing.prompt='';existing.promptSections=structuredClone(project.preset.promptSections);changed=true
  }
  if(!existing){settings.presets.push({...structuredClone(project.preset),id});changed=true}
  if(bindings[project.key]!==id){bindings[project.key]=id;changed=true}
 }
 settings.projectPresets=bindings
 return {settings,changed}
}
