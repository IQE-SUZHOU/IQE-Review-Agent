import {useEffect,useState} from 'react'
import {Alert,Button,Checkbox,Form,Input,Space,Tabs,Typography} from '@arco-design/web-react'
import {useRemote} from '../api'
import type {Preset,Schema,ToolGroup} from '../types'
import {ErrorNotice} from './shared'
import {ModelFields} from './fields'
export function OutputSchemaEditor({value,onChange,onValidationChange}:{value:Schema;onChange:(schema:Schema)=>void;onValidationChange:(error:string)=>void}){
 const [text,setText]=useState(()=>JSON.stringify(value,null,2)),[error,setError]=useState('')
 const {data}=useRemote<{review:Schema}>('/presets-api/output-schema')
 useEffect(()=>onValidationChange(''),[onValidationChange])
 function update(text:string){setText(text);try{const schema=JSON.parse(text);if(!schema||Array.isArray(schema)||schema.type!=='object')throw Error('The root schema must declare type: object.');setError('');onValidationChange('');onChange(schema)}catch(e){const message=(e as Error).message;setError(message);onValidationChange('Fix the Output JSON Schema: '+message)}}
 return <><Typography.Paragraph type="secondary">Define the business object submitted through report_result. Save and apply validates and stores required fields, types, enums and conditional rules.</Typography.Paragraph><Space className="section-actions"><Button disabled={!data} onClick={()=>update(JSON.stringify(data!.review,null,2))}>Load Review example</Button></Space><Input.TextArea aria-label="JSON Schema" value={text} onChange={update} autoSize={{minRows:14,maxRows:22}} className="code-editor"/><ErrorNotice error={error}/></>
}
export function ToolPicker({value,onChange}:{value:string[];onChange:(tools:string[])=>void}){
 const [search,setSearch]=useState(''),{data,error,loading}=useRemote<{groups:ToolGroup[]}>('/presets-api/tools')
 return <><Alert type="info" content={<span><strong>report_result</strong> is always included for MQ workers. Select optional task tools below.</span>}/><Input.Search aria-label="Search tools" placeholder="Search tools" value={search} onChange={setSearch} className="section-actions"/><ErrorNotice error={error}/>{loading&&<Typography.Paragraph type="secondary">Loading tools…</Typography.Paragraph>}{data?.groups.map(group=>{
  const tools=group.tools.filter(t=>(t.name+' '+t.description).toLowerCase().includes(search.toLowerCase()));if(!tools.length)return null
  return <section className="tool-group" key={group.id}><div className="tool-group-header"><strong>{group.name}</strong><Space><Button type="text" size="mini" onClick={()=>onChange([...new Set([...value,...tools.map(t=>t.name)])])}>Select all</Button><Button type="text" size="mini" onClick={()=>onChange(value.filter(name=>!tools.some(t=>t.name===name)))}>Clear</Button></Space></div><div className="tool-grid">{tools.map(tool=><Checkbox key={tool.name} checked={value.includes(tool.name)} onChange={checked=>onChange(checked?[...value,tool.name]:value.filter(name=>name!==tool.name))} title={tool.description}>{tool.name}</Checkbox>)}</div></section>
 })}<Typography.Text type="secondary">{value.length} optional tools selected</Typography.Text></>
}
export function PresetFields({value,onChange,onValidationChange}:{value:Preset;onChange:(value:Preset)=>void;onValidationChange:(error:string)=>void}){
 return <Tabs defaultActiveTab="general" destroyOnHide={false} className="preset-editor-tabs">
  <Tabs.TabPane key="general" title="General"><Form layout="vertical"><Form.Item label="Display name" required><Input value={value.name} onChange={name=>onChange({...value,name})}/></Form.Item><Form.Item label="Description"><Input value={value.description} onChange={description=>onChange({...value,description})}/></Form.Item></Form><ModelFields value={value} onChange={onChange}/></Tabs.TabPane>
  <Tabs.TabPane key="instructions" title="System prompt"><Form layout="vertical"><Form.Item label="System instructions" required><Input.TextArea aria-label="System instructions" value={value.prompt} onChange={prompt=>onChange({...value,prompt})} autoSize={{minRows:12,maxRows:20}} placeholder="Describe the agent's task and ask it to submit through report_result."/></Form.Item></Form></Tabs.TabPane>
  <Tabs.TabPane key="output" title="Output"><OutputSchemaEditor value={value.outputSchema??{type:'object'}} onChange={outputSchema=>onChange({...value,outputSchema})} onValidationChange={onValidationChange}/></Tabs.TabPane>
  <Tabs.TabPane key="tools" title="Optional tools"><ToolPicker value={value.tools} onChange={tools=>onChange({...value,tools})}/></Tabs.TabPane>
 </Tabs>
}
