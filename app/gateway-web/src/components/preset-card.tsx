import {Button,Card,Popconfirm,Space,Tag,Typography} from '@arco-design/web-react'
import type {Preset} from '../types'
export function PresetCard({preset,system,inUse,onEdit,onRemove}:{preset:Preset;system:boolean;inUse:boolean;onEdit:()=>void;onRemove:()=>void}){
 const removalReason=system?'System presets cannot be removed.':inUse?'Unbind this preset from its roles before removal.':undefined
 return <Card className="section-card preset-card" title={<Space wrap><Typography.Text bold>{preset.name}</Typography.Text>{system&&<Tag color="arcoblue" size="small">System preset</Tag>}</Space>}>
  {preset.description&&<Typography.Paragraph type="secondary" className="preset-description" title={preset.description}>{preset.description}</Typography.Paragraph>}
  <dl className="preset-metadata">
   <div><dt>Model</dt><dd>{preset.model?(preset.provider?preset.provider+' / ':'')+preset.model:'DSH default'}</dd></div>
   <div><dt>Required report fields</dt><dd>{((preset.outputSchema?.required??[]) as string[]).length}</dd></div>
   <div><dt>Optional tools</dt><dd>{preset.tools.length}</dd></div>
  </dl>
  <Space className="preset-card-actions"><Button type="primary" onClick={onEdit} aria-label={'Edit '+preset.name}>Edit</Button><Popconfirm title="Remove this preset?" onOk={onRemove}><Button status="danger" disabled={system||inUse} title={removalReason} aria-label={'Remove '+preset.name}>Remove</Button></Popconfirm></Space>
 </Card>
}
