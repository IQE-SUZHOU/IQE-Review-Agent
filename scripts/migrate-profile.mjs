import {readFile,writeFile,copyFile,chmod} from 'node:fs/promises'
import {load,dump} from 'js-yaml'
export async function migrateProfile(path){
 let text;try{text=await readFile(path,'utf8')}catch(e){if(e.code==='ENOENT')return;throw e}
 const rows=load(text);if(!Array.isArray(rows))throw Error('Profile patch must be an array')
 let namesChanged=false
 for(const row of rows){
  const names={'@lai/mq-transport':'@lai/orchestrator-interpreter/transport','@lai/agent-presets':'@lai/orchestrator-interpreter/presets'}
  if(names[row?.name]){row.name=names[row.name];namesChanged=true}
 }
 if(namesChanged){
  const backup=path+'.before-single-plugin-'+Date.now()+'.bak';await copyFile(path,backup);await chmod(backup,0o600)
  await writeFile(path,dump(rows,{lineWidth:120,noRefs:true}));await chmod(path,0o600)
 }
 const current=rows.find(row=>row?.id==='orchestrator-interpreter')
 const transport=rows.find(row=>row?.id==='mq-transport')
 if(current&&transport){
  const subscriptions=transport.config?.settings?.subscriptions??[]
  const migrated=new Set();let changed=false
  for(const route of current.config?.settings?.routes??[]){
   if(['reviewer','json'].includes(route.adapter)){route.adapter='orchestrator_v1';changed=true}
   for(const key of ['matchType','bodyPattern','regexFlags','routingKey','stage','mode','inputMapping','outputMapping'])if(key in route){delete route[key];changed=true}
   const sub=subscriptions.find(s=>s.id===route.subscription)
   if(!route.queue&&sub){route.queue=sub.queue;route.concurrency=sub.concurrency??2;route.useOwnCredentials=false;changed=true;migrated.add(sub.id)}
  }
  if(changed){
   const backup=path+'.before-role-queues-'+Date.now()+'.bak';await copyFile(path,backup);await chmod(backup,0o600)
   transport.config.settings.subscriptions=subscriptions.filter(s=>!migrated.has(s.id))
   await writeFile(path,dump(rows,{lineWidth:120,noRefs:true}));await chmod(path,0o600)
   console.log('Moved receive queues into LAI role configuration; backup saved.')
  }
  return
 }
 const legacy=rows.find(row=>row?.id==='iqe-reviewer-mq')
 if(!legacy||rows.some(row=>row?.id==='orchestrator-interpreter'))return
 const settings=legacy.config?.settings??{},broker=settings.broker??settings.input??{host:'127.0.0.1',port:5672,vhost:'ci',username:'',password:'',tls:false}
 const gate=String(settings.queue??'').match(/\.(gate[123])$/)?.[1]??'gate2'
 // Preserve connection identities and queue names: migration never silently takes over another queue.
 const mq={id:'mq-transport',name:'@lai/orchestrator-interpreter/transport',config:{settings:{enabled:!!settings.enabled,broker,subscriptions:[],reconnectMs:settings.reconnectMs??3000,maxMessageBytes:settings.maxMessageBytes??1048576}}}
 const preset={id:'agent-presets',name:'@lai/orchestrator-interpreter/presets',config:{settings:{presets:[{id:settings.agentPreset??'iqe-reviewer',name:'IQE Reviewer',description:'Migrated Reviewer preset',provider:'',model:'',reasoningEffort:'',prompt:settings.rubric??'Review IQE CI evidence. Only adjudicate. Approve only with supplied evidence; request missing evidence with needs_info.',tools:[]}]}}}
 const processor={id:'orchestrator-interpreter',name:'@lai/orchestrator-interpreter',config:{settings:{enabled:!!settings.enabled,debugMode:!!settings.debugMode,timeoutMs:settings.timeoutMs??600000,workspaceRoot:settings.workspaceRoot??'.runtime/processor/workspaces',stateDirectory:settings.stateDirectory??'.runtime/processor/state',routes:[{id:'reviewer',enabled:true,subscription:'reviewer',queue:settings.queue??'q.agent.reviewer.gate2',concurrency:settings.concurrency??2,useOwnCredentials:false,username:'',password:'',preset:settings.agentPreset??'iqe-reviewer',adapter:'orchestrator_v1',resultExchange:settings.resultExchange??'ci.result',resultRoutingKey:settings.resultRoutingKey??'ci.result.reviewer.'+gate}]}}}
 const backup=path+'.before-pipeline-'+Date.now()+'.bak';await copyFile(path,backup);await chmod(backup,0o600)
 await writeFile(path,dump(rows.flatMap(row=>row===legacy?[mq,preset,processor]:[row]),{lineWidth:120,noRefs:true}),{mode:0o600})
 await chmod(path,0o600)
 console.log('Migrated legacy Reviewer settings to MQ / Presets / Processor; backup saved beside profile.')
}
