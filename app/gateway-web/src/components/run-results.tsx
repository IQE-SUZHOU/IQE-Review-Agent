import {Empty,Typography} from '@arco-design/web-react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type {HistoryEvent} from './conversation-model'
import {runResult} from './run-results-model'
export function RunResults({events,runStatus}:{events:HistoryEvent[];runStatus:string}){
 const result=runResult(events,runStatus)
 return <><Typography.Paragraph type="secondary">Final Markdown output after this task ends. The accepted business report and orchestrator response remain separate from this document.</Typography.Paragraph>{result?<article className="run-result"><div className="run-result-heading"><Typography.Text bold>Final output</Typography.Text><time dateTime={new Date(result.time).toISOString()}>{new Date(result.time).toLocaleString()}</time></div><div className="markdown-document"><Markdown remarkPlugins={[remarkGfm]} skipHtml components={{a:({children,href})=><a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,img:({alt})=><span>[Image: {alt||'attachment'}]</span>}}>{result.text}</Markdown></div></article>:<Empty description={runStatus==='running'?'Waiting for final model output':'No final model document available'}/>}</>
}
