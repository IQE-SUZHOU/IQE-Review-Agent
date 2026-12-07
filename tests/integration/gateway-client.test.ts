import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
test('DSH client registers its native Gateway page independently of the Arco application',async()=>{
 const packageJson=JSON.parse(await readFile(new URL('../../plugins/orchestrator-interpreter/package.json',import.meta.url),'utf8'))
 assert.equal(packageJson.exports['./client'],'./client/index.js')
 assert.equal(packageJson.dsh.client.platform,'web')
 assert(packageJson.files.includes('client'))
 let factory:any
 runInNewContext(await readFile(new URL('../../plugins/orchestrator-interpreter/client/index.js',import.meta.url),'utf8'),{window:{__ModuleLoader__:{load:(module:any)=>{assert.equal(module.id,packageJson.name);factory=module.factory}}}})
 const registrations:Array<{options:any,component:any}>=[]
 const plugin=factory((name:string)=>{if(name==='react')return {createElement:(type:string,props:any,...children:any[])=>({type,props,children}),useState:(value:any)=>[value,()=>{}],useEffect:()=>{},useRef:()=>({current:null})};assert.equal(name,'@deepseek-ai/dsh-client-ui-primitives');return {Button:'button',Switch:'switch'}})
 plugin.apply({effect:(fn:()=>void)=>fn(),locale:{register:(key:string,value:any)=>{assert.equal(value.en.title,'LAI Gateway')}},slots:{inject:(_name:string,fn:()=>void)=>fn(),register:(options:any,component:any)=>registrations.push({options,component})}})
 const sidebar=registrations.find(item=>item.options.name==='sidebar.panellist')!
 const main=registrations.find(item=>item.options.name==='main')!
 assert.equal(sidebar.options.label(),'LAI Gateway');assert.equal(sidebar.options.id,main.options.key)
 const page=main.component();assert.equal(page.type,'div');assert.equal(page.props.className,'pipeline')
 const tree=JSON.stringify(page);assert.doesNotMatch(tree,/iframe|embedded=1/);for(const label of ['MQ Transport','Agent Presets','Agent Roles','Debug','About'])assert(tree.includes(label))
})
