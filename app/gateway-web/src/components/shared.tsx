import type {ReactNode} from 'react'
import {Alert,Button,Card,Empty,Modal,Space,Spin,Tag,Tooltip,Typography} from '@arco-design/web-react'
import type {RoleStatus} from '../types'
export function PageHeader({title,description,actions}:{title:string;description:string;actions?:ReactNode}){return <header className="page-header"><div><Typography.Title heading={3}>{title}</Typography.Title><Typography.Text type="secondary">{description}</Typography.Text></div><Space wrap>{actions}</Space></header>}
export function Section({title,extra,children}:{title?:string;extra?:ReactNode;children:ReactNode}){return <Card title={title} extra={extra} className="section-card">{children}</Card>}
export function StatusTag({status}:{status?:Partial<RoleStatus>}){const color=status?.tone==='success'?'green':status?.tone==='warning'?'orange':status?.tone==='error'?'red':undefined;return <Tag color={color} title={status?.detail}><span className="status-dot"/>{status?.label||'Checking'}</Tag>}
export function ErrorNotice({error}:{error?:string}){return error?<Alert type="error" content={error} className="error-notice"/>:null}
export function LoadingState({loading,error,empty,retry,children}:{loading:boolean;error?:string;empty?:boolean;retry?:()=>void;children:ReactNode}){if(loading)return <div className="loading"><Spin/></div>;if(error)return <Section><ErrorNotice error={error}/>{retry&&<Button onClick={retry}>Retry</Button>}</Section>;if(empty)return <Empty description="Nothing configured yet"/>;return <>{children}</>}
export function EditorModal({title,children,busy,onCancel,onSave,wide=false,okText='Save and apply'}:{title:string;children:ReactNode;busy?:boolean;onCancel:()=>void;onSave:()=>void;wide?:boolean;okText?:string}){return <Modal title={title} visible onCancel={onCancel} onOk={onSave} confirmLoading={busy} okText={okText} className={wide?'editor-modal editor-modal-wide':'editor-modal'} maskClosable={false} autoFocus focusLock><div className="modal-body">{children}</div></Modal>}
export function JsonBlock({value}:{value:unknown}){return <pre className="json-block">{JSON.stringify(value,null,2)}</pre>}

export function EllipsisText({text}:{text:string}){return <Tooltip trigger={['hover','focus']} content={<div className="full-text-tooltip">{text}</div>}><span tabIndex={0} className="table-ellipsis">{text}</span></Tooltip>}
