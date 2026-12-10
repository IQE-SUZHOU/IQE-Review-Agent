import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {mkdtemp,mkdir,writeFile,readFile,readdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import amqp from 'amqplib'
const root=resolve(import.meta.dirname,'../..')
async function until<T>(probe:()=>Promise<T|undefined>,ms=40000):Promise<T>{const end=Date.now()+ms;while(Date.now()<end){const value=await probe();if(value!==undefined)return value;await delay(100)}throw Error('Integration timeout')}
test('MQ subscription → fixed preset → confirmed result',{skip:!process.env.PIPELINE_TEST_MQ,timeout:120000},async()=>{
 const systemProject=process.env.PIPELINE_TEST_PROJECT_PRESET==='1'
 const v4=process.env.PIPELINE_TEST_ADAPTER==='orchestrator_v4',adapter=v4?'orchestrator_v4':'orchestrator_v1'
 const port=Number(process.env.PIPELINE_TEST_MQ),username=process.env.PIPELINE_TEST_USER??'guest',password=process.env.PIPELINE_TEST_PASS??'guest',vhost=process.env.PIPELINE_TEST_VHOST??'ci'
 const connection=await amqp.connect({hostname:'127.0.0.1',port,username,password,vhost});const channel=await connection.createConfirmChannel()
 const work=await mkdtemp(resolve(root,'.runtime/modular-')),name='iqe.modular.'+Date.now(),queue=name+'.in',jsonQueue=name+'.json-in',outQueue=name+'.out',results=name+'.results'
 await channel.assertExchange(name,'topic',{durable:false});await channel.assertExchange(results,'topic',{durable:false});await channel.assertQueue(queue,{durable:false});await channel.assertQueue(outQueue,{durable:false});await channel.assertQueue(jsonQueue,{durable:false});await channel.bindQueue(queue,name,'ci.cmd.reviewer.gate2');await channel.bindQueue(jsonQueue,name,'jobs.convert');await channel.bindQueue(outQueue,results,'#')
 let calls=0;const prompts:string[]=[]
 const model=createServer(async(req,res)=>{
  if(req.method==='GET'&&req.url==='/v1/models'){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:[{id:'discovered-fixture'}]}));return}
  let text='';for await(const chunk of req)text+=chunk
  const body=JSON.parse(text);calls++;prompts.push(JSON.stringify(body.messages))
  const user=body.messages.find((m:any)=>m.role==='user')
  const content=typeof user.content==='string'?user.content:user.content.map((b:any)=>b.text??'').join('')
  const c=JSON.parse(content)
  const checks=systemProject?Object.fromEntries(['patch_traceability','original_failure_resolution','regression_coverage','evidence_consistency'].map(key=>[key,{status:'pass',reason:'Deterministic fixture evidence supports this check on the fixed revision.'}])):{evidence:'provided'}
  const output=c.orchestrator?{verdict:'approve',reason_code:'ok',requested_info:[],checks}:{answer:'converted:'+c.payload.text}
  res.writeHead(200,{'content-type':'text/event-stream'})
  const event=(delta:any,finish_reason:any=null)=>res.write('data: '+JSON.stringify({id:'fixture',object:'chat.completion.chunk',created:Math.floor(Date.now()/1000),model:'fixture',choices:[{index:0,delta,finish_reason}]})+'\n\n')
  const contentOf=(m:any)=>typeof m.content==='string'?m.content:m.content?.map((x:any)=>x.text??'').join('')??''
  const accepted=body.messages.some((m:any)=>m.role==='tool'&&/"accepted"\s*:\s*true/.test(contentOf(m)))
  if(accepted){event({role:'assistant',content:'Report submitted.'});event({},'stop')}
  else{event({role:'assistant',tool_calls:[{index:0,id:'report_'+Date.now(),type:'function',function:{name:'report_result',arguments:JSON.stringify(output)}}]});event({},'tool_calls')}
  res.end('data: [DONE]\n\n')
 });model.listen(0,'127.0.0.1');await once(model,'listening');const modelPort=(model.address() as {port:number}).port
 const preset=(id:string,prompt:string)=>({id,name:id,description:'fixture',provider:'fixture',model:'fixture',reasoningEffort:'',prompt,tools:[]})
 const route=(id:string,_routingKey:string,preset:string,adapter:string)=>({id,enabled:true,subscription:adapter!=='raw_json'?'review-jobs':'json-jobs',queue:adapter!=='raw_json'?queue:jsonQueue,concurrency:2,useOwnCredentials:true,username,password,preset,adapter,resultSource:'review',resultQueue:outQueue,resultExchange:results,resultRoutingKey:'unused'})
 const overlay=[
  {id:'agent-default-model',config:{provider:'fixture',model:'fixture'}},
  {id:'llm-pi-ai',config:{providers:{fixture:{apiKeyEnv:'PIPELINE_FIXTURE_KEY',api:'openai-completions',baseURL:`http://127.0.0.1:${modelPort}/v1`,models:[{id:'fixture',contextWindow:32768,maxTokens:1024}]}}}},
  {id:'mq-transport',name:'@lai/orchestrator-interpreter/transport',config:{settings:{enabled:true,broker:{host:'127.0.0.1',port,username:'',password:'',vhost,tls:false},subscriptions:[],reconnectMs:100,maxMessageBytes:1048576}}},
  {id:'agent-presets',name:'@lai/orchestrator-interpreter/presets',config:{settings:{presets:[preset('fixture-review','REVIEW_PRESET_MARKER Review supplied evidence.'),preset('fixture-json','JSON_PRESET_MARKER Convert the input text.')]}}},
  {id:'orchestrator-interpreter',name:'@lai/orchestrator-interpreter',config:{settings:{enabled:true,debugMode:false,timeoutMs:20000,workspaceRoot:resolve(work,'workers'),stateDirectory:resolve(work,'state'),routes:[route('gate2','ci.cmd.reviewer.gate2',systemProject?'project:iqe-reviewer-6a':'fixture-review',adapter),route('json','jobs.convert','fixture-json','raw_json')]}}}
 ]
 await mkdir(resolve(work,'dsh/profiles/iqe-reviewer'),{recursive:true});await writeFile(resolve(work,'dsh/profiles/iqe-reviewer/cordis.patch.yml'),JSON.stringify(overlay))
 let log='';const app=spawn(process.execPath,['scripts/start.mjs','--no-open','--port','3094'],{cwd:root,env:{...process.env,REVIEWER_DSH_HOME:resolve(work,'dsh'),PIPELINE_FIXTURE_KEY:'fixture-only'},stdio:['ignore','pipe','pipe']});app.stdout.on('data',d=>log+=d);app.stderr.on('data',d=>log+=d)
 try{
  const url=await until(async()=>log.match(/http:\/\/127\.0\.0\.1:3094\/\?token=[^\s]+/)?.[0]);const auth=await fetch(url,{redirect:'manual'});const cookie=auth.headers.get('set-cookie')!.split(';')[0],headers={cookie}
  const get=async(path:string)=>{const r=await fetch('http://127.0.0.1:3094'+path,{headers});return r.ok?r.json():undefined}
  await until(async()=>{const mq=await get('/mq-api/settings'),processor=await get('/interpreter-api/settings');return mq?.status['review-jobs']==='Subscribed'&&mq?.status['json-jobs']==='Subscribed'&&processor?.status==='Ready'?true:undefined})
  assert.equal((await fetch('http://127.0.0.1:3094/mq-api/settings')).status,401)
  const mq=await get('/mq-api/settings');assert(!JSON.stringify(mq).includes(password),'MQ password redacted')
  const catalog=await get('/presets-api/models');assert(catalog.groups.some((g:any)=>g.id==='fixture'&&g.models.some((m:any)=>m.id==='fixture')));assert(Array.isArray((await get('/presets-api/tools')).tools));
  const interpreter=await get('/interpreter-api/settings');assert(!JSON.stringify(interpreter).includes(password),'role credentials redacted');assert.equal(interpreter.value.routes[0].queue,queue);assert.equal(interpreter.value.routes[1].queue,jsonQueue);
  const now=new Date().toISOString(),command={orchestrator:{schema:'v1',msg_id:'01JBQ9E7F9H1K3M5P7R9T2V4W6',msg_type:'command',produced_at:now,task_id:'fixture-task',sub_task_id:'fixture-sub',data_source:'verification',step_id:'r1',attempt:1,idempotency_key:'fixture-sub:r1:1',ttl_ms:600000},agent:{evidence:['fixture evidence']}}
  const wireHeaders={'x-ci-schema':'v4',msg_id:command.orchestrator.msg_id,task_id:'fixture-task',run_id:'fixture-run',stage:'reviewer',mode:'gate2',step_id:'r1',attempt:1,idempotency_key:'fixture-task:r1:1',produced_at:now,ttl_ms:600000}
  const reviewInput=v4?{orchestrator:{task_id:'fixture-task',run_id:'fixture-run',step_id:'r1',attempt:1,scenario_hint:null},agent:command.agent}:command
  let replyHeaders:any
  const send=async(key:string,body:unknown,messageId:string)=>{channel.publish(name,key,Buffer.from(JSON.stringify(body)),{messageId,persistent:true,...(v4&&key==='ci.cmd.reviewer.gate2'?{headers:wireHeaders}:{})});await channel.waitForConfirms();return until(async()=>{const m=await channel.get(outQueue,{noAck:true});if(!m)return;replyHeaders=m.properties.headers;return JSON.parse(m.content.toString())})}
  const a=await send('ci.cmd.reviewer.gate2',reviewInput,'fixture-command');assert.deepEqual(Object.keys(a).sort(),['agent','orchestrator']);if(v4){assert.equal(replyHeaders['x-ci-schema'],'v4');assert.equal(replyHeaders['x-ci-status'],'ok');assert.equal(replyHeaders.stage,'reviewer');assert.equal(a.orchestrator.produced_by,'reviewer');if(process.env.PIPELINE_TEST_RESULT_FILE)await writeFile(process.env.PIPELINE_TEST_RESULT_FILE,JSON.stringify({body:a,headers:replyHeaders}))}else assert.equal(a.orchestrator.data_source,'review');assert.equal(a.orchestrator.task_id,command.orchestrator.task_id);assert.equal(a.agent.verdict,'approve');assert(!('ttl_ms' in a.orchestrator))
  const duplicate=await send('ci.cmd.reviewer.gate2',reviewInput,'fixture-command');if(v4)assert.deepEqual(duplicate,a);else assert.equal(duplicate.orchestrator.msg_id,a.orchestrator.msg_id);assert.equal(calls,2)
  const b=await send('jobs.convert',{payload:{text:'hello'}},'generic-command');assert.deepEqual(b,{answer:'converted:hello'});assert.equal(calls,4)
  assert(prompts[0].includes(systemProject?'You are IQE Reviewer 6a':'REVIEW_PRESET_MARKER'));assert(prompts[2].includes('JSON_PRESET_MARKER'));if(systemProject){assert(prompts[0].includes('Review the fix, test results, and evidence.'));assert(prompts[0].includes('Assess regression risk.'));assert(prompts[0].includes('accepted:true'));assert(prompts[0].includes('Complete every task'))}
  assert.equal((await fetch('http://127.0.0.1:3094/gateway-api/runs')).status,401)
  const runs=await get('/gateway-api/runs?search=fixture-task');assert.equal(runs.total,1);const run=runs.items[0];assert.equal(run.taskId,'fixture-task');assert.equal(run.subTaskId,v4?null:'fixture-sub');assert.equal(run.preset,systemProject?(await get('/presets-api/settings')).value.projectPresets['iqe-reviewer-6a']:'fixture-review');assert.equal(run.status,'ok');assert.equal((await get('/gateway-api/runs?search=fixture-command')).total,1);assert(run.sessionId.startsWith('processor-'))
  const countBeforeRead=calls,history=await get('/gateway-api/run-history?id='+encodeURIComponent(run.id));assert.equal(history.run.sessionId,run.sessionId);assert(history.records.some((r:any)=>r.event.type==='user/message'));assert(history.records.some((r:any)=>r.event.type==='tool/call'&&r.event.data.name==='report_result'));assert.equal(calls,countBeforeRead,'Reading history must not activate a model')
  const oldPage=await get('/gateway-api/run-history?id='+encodeURIComponent(run.id)+'&beforeSeq='+history.records[0].event.seq+'&throughSeq='+history.cursor);assert.equal(oldPage.records.length,0)
  assert.equal((await fetch('http://127.0.0.1:3094/gateway-api/run-history?id=unknown',{headers})).status,404)
  assert.equal((await fetch('http://127.0.0.1:3094/gateway-api/runs?limit=1000',{headers})).status,400)
  const presets=await get('/presets-api/settings');assert.equal(presets.status['fixture-review'],'Ready')
  const r=await fetch('http://127.0.0.1:3094/mq-api/settings',{method:'POST',headers:{...headers,'content-type':'application/json','x-iqe-config':'1'},body:JSON.stringify({revision:mq.revision,value:{...mq.value,broker:{...mq.value.broker,username:'',password:''},enabled:false}})});assert.equal(r.status,200);assert.deepEqual((await r.json()).status,{})
  assert.equal((await fetch('http://127.0.0.1:3094/gateway-api/session')).status,401)
  assert.equal((await fetch('http://127.0.0.1:3094/dsh/mq-api/settings')).status,401)
  const shell=await fetch('http://127.0.0.1:3094/dsh/',{headers});assert.equal(shell.status,200);const html=await shell.text();assert.match(html,/DeepSeek Harness/)
  const asset=html.match(/src="\.\/([^"]+\.js)"/)?.[1];assert(asset);assert.equal((await fetch('http://127.0.0.1:3094/dsh/'+asset,{headers})).status,200)
  assert.match(await (await fetch('http://127.0.0.1:3094/',{headers})).text(),/LAI Gateway/)
  const post=async(path:string,value:unknown,origin='http://127.0.0.1:3094')=>fetch('http://127.0.0.1:3094'+path,{method:'POST',headers:{...headers,origin,'content-type':'application/json','x-iqe-config':'1'},body:JSON.stringify(value)})
  const views=async()=>({mq:await get('/mq-api/settings'),presets:await get('/presets-api/settings'),processor:await get('/interpreter-api/settings')})
  const projectBefore=await get('/presets-api/settings'),projectId=projectBefore.value.projectPresets['iqe-reviewer-6a'],project=projectBefore.value.presets.find((p:any)=>p.id===projectId)
  assert(project);assert.equal(project.name,'IQE Reviewer 6a');assert.equal(project.tools.length,33)
  assert.equal((await post('/presets-api/settings',{revision:projectBefore.revision,value:{...projectBefore.value,projectPresets:{},presets:projectBefore.value.presets.filter((p:any)=>p.id!==projectId)}})).status,400,'Clearing client metadata cannot delete a fixed project')
  assert.equal((await post('/presets-api/settings',{revision:projectBefore.revision,value:{...projectBefore.value,presets:projectBefore.value.presets.map((p:any)=>p.id===projectId?{...p,name:'Edited project',prompt:'User-edited project prompt'}:p)}})).status,200)
  const projectAfter=await get('/presets-api/settings');assert.equal(projectAfter.value.presets.find((p:any)=>p.id===projectId).prompt,'User-edited project prompt');assert.equal(projectAfter.value.projectPresets['iqe-reviewer-6a'],projectId)
  assert.equal((await fetch('http://127.0.0.1:3094/presets-api/skills')).status,401)
  assert.equal((await fetch('http://127.0.0.1:3094/gateway-api/model-providers')).status,401)
  const providerBefore=await get('/gateway-api/model-providers');assert(providerBefore.providers.some((item:any)=>item.id==='fixture'));assert(providerBefore.protocols.includes('openai-completions'))
  const providerKey='fixture-only-provider-key',providerDraft={id:'fixture-managed',revision:providerBefore.customRevision,create:true,displayName:'Fixture managed provider',baseURL:`http://127.0.0.1:${modelPort}/v1`,api:'openai-completions',inheritModels:false,models:[{id:'fixture-managed-model',name:'Managed model',contextWindow:32768,maxTokens:1024,input:['text']}],apiKey:providerKey}
  assert.equal((await post('/gateway-api/model-provider',{...providerDraft,baseURL:'file:///invalid'})).status,400)
  assert.equal((await post('/gateway-api/model-provider',{...providerDraft,models:[providerDraft.models[0],providerDraft.models[0]]})).status,400)
  const discovery=await post('/gateway-api/model-provider/discover',{baseURL:providerDraft.baseURL,api:providerDraft.api,apiKey:providerKey});assert.equal(discovery.status,200,await discovery.clone().text());assert((await discovery.json()).models.some((item:any)=>item.id==='discovered-fixture'))
  const providerSaved=await post('/gateway-api/model-provider',providerDraft);assert.equal(providerSaved.status,200,await providerSaved.text())
  const managedProvider:any=await until(async()=>{const view=await get('/gateway-api/model-providers');return view?.providers.find((item:any)=>item.id===providerDraft.id)})
  assert.equal(managedProvider.credential.configured,true);assert(!JSON.stringify(await get('/gateway-api/model-providers')).includes(providerKey),'Provider credentials are never returned')
  assert(!String(await readFile(resolve(work,'dsh/profiles/iqe-reviewer/cordis.patch.yml'))).includes(providerKey),'Keys are stored outside the profile')
  await until(async()=>{const catalog=await get('/presets-api/models');return catalog?.groups.some((group:any)=>group.id===providerDraft.id&&group.models.some((item:any)=>item.id==='fixture-managed-model'))?true:undefined})
  assert.equal((await post('/gateway-api/model-provider',{...providerDraft,create:false,displayName:'Stale provider'})).status,409)
  const providerEdited=await post('/gateway-api/model-provider',{...providerDraft,create:false,revision:managedProvider.revision,displayName:'Edited provider',apiKey:''});assert.equal(providerEdited.status,200,await providerEdited.text())
  const afterProvider=await get('/gateway-api/model-providers'),editedProvider=afterProvider.providers.find((item:any)=>item.id===providerDraft.id);assert.equal(editedProvider.displayName,'Edited provider');assert.equal(editedProvider.credential.configured,true,'Blank keys preserve credentials');assert.equal(calls,4,'Provider configuration and discovery never run model inference')
  const skillBefore=await get('/presets-api/settings'),skill={name:'fixture-review-skill',description:'Inspect fixture review evidence',content:'Check every fixture claim and explain missing evidence.',enabled:true,modelInvocable:true,userInvocable:false}
  const skillSettings={...skillBefore.value,skills:[skill]}
  const skillSave=await post('/presets-api/settings',{revision:skillBefore.revision,value:skillSettings});assert.equal(skillSave.status,200,await skillSave.text())
  const skillCatalog=await get('/presets-api/skills');assert(skillCatalog.skills.some((item:any)=>item.name===skill.name&&item.provider==='lai-gateway'));const skillBody=await get('/presets-api/skill?name='+skill.name);assert.equal(skillBody.content,skill.content);assert.equal(skillBody.invocation.userInvocable,false)
  assert.equal((await post('/presets-api/settings',{revision:skillBefore.revision,value:skillSettings})).status,409)
  const savedSkill=await get('/presets-api/settings');const changedSkill={...skill,content:'Updated fixture instructions.'};assert.equal((await post('/presets-api/settings',{revision:savedSkill.revision,value:{...savedSkill.value,skills:[changedSkill]}})).status,200);assert.equal((await get('/presets-api/skill?name='+skill.name)).content,changedSkill.content)
  const editBefore=await get('/presets-api/settings');assert.equal((await post('/presets-api/settings',{revision:editBefore.revision,value:{presets:editBefore.value.presets}})).status,200);assert.equal((await get('/presets-api/settings')).value.skills.length,1,'Saving presets without a skills field preserves managed definitions')
  const before=await views(),wizardPreset=preset('fixture-wizard','WIZARD_PRESET_MARKER'),wizardRole={...route('wizard','unused',wizardPreset.id,'orchestrator_v1'),subscription:'wizard',queue:name+'.wizard',enabled:false}
  const setup={mq:{revision:before.mq.revision,value:before.mq.value},presets:{revision:before.presets.revision,value:{presets:[...before.presets.value.presets,wizardPreset]}},processor:{revision:before.processor.revision,value:{...before.processor.value,routes:[...before.processor.value.routes,wizardRole]}},roleId:'wizard'}
  assert.equal((await post('/gateway-api/connection-test',{},'http://untrusted.invalid')).status,403)
  const invalid:any=structuredClone(setup);invalid.presets.value.presets.at(-1).outputSchema={type:'array'}
  assert.equal((await post('/gateway-api/setup',invalid)).status,400);assert.deepEqual(await views(),before)
  const missing=structuredClone(setup);missing.mq.value.enabled=true;missing.processor.value.routes.at(-1).enabled=true
  assert.equal((await post('/gateway-api/setup',missing)).status,400);assert.deepEqual(await views(),before)
  const applied=await post('/gateway-api/setup',setup);if(applied.status!==200)console.error(JSON.stringify((await get('/interpreter-api/settings/debug')).events.filter((e:any)=>e.kind==='setup_error')));assert.equal(applied.status,200,await applied.text())
  assert((await get('/presets-api/settings')).value.presets.some((p:any)=>p.id===wizardPreset.id))
  const lockViews=await views();assert.equal(lockViews.presets.value.projectPresets['iqe-reviewer-6a'],projectId,'Wizard preserves project bindings even when omitted by the client')
  const removeProjectSetup={mq:lockViews.mq,presets:{...lockViews.presets,value:{...lockViews.presets.value,projectPresets:{},presets:lockViews.presets.value.presets.filter((p:any)=>p.id!==projectId)}},processor:lockViews.processor,roleId:'wizard'}
  assert.equal((await post('/gateway-api/setup',removeProjectSetup)).status,400,'Wizard cannot remove a fixed project')
  assert((await get('/interpreter-api/settings')).value.routes.some((r:any)=>r.id==='wizard'&&!r.enabled))
  assert.equal((await post('/gateway-api/setup',setup)).status,409)
  assert.equal((await get('/presets-api/skill?name='+skill.name)).content,changedSkill.content,'Wizard preserves managed skills')
  const stable=await views(),badRole={...wizardRole,id:'rollback',subscription:'rollback',enabled:true,username:'',password:''}
  const rollback={mq:{revision:stable.mq.revision,value:stable.mq.value},presets:{revision:stable.presets.revision,value:stable.presets.value},processor:{revision:stable.processor.revision,value:{...stable.processor.value,routes:[...stable.processor.value.routes,badRole]}},roleId:'rollback'}
  assert.equal((await post('/gateway-api/setup',rollback)).status,400)
  const restored=await views();for(const key of ['mq','presets','processor'] as const)assert.deepEqual(restored[key].value,stable[key].value)
  assert.equal(restored.processor.status,'Ready')
  const disableSkill=await get('/presets-api/settings');assert.equal((await post('/presets-api/settings',{revision:disableSkill.revision,value:{...disableSkill.value,skills:[{...changedSkill,enabled:false}]}})).status,200);assert(!(await get('/presets-api/skills')).skills.some((item:any)=>item.name===skill.name));assert.equal((await fetch('http://127.0.0.1:3094/presets-api/skill?name='+skill.name,{headers})).status,404)
  const removeSkill=await get('/presets-api/settings');assert.equal((await post('/presets-api/settings',{revision:removeSkill.revision,value:{...removeSkill.value,skills:[]}})).status,200)
  console.log('Verified real DSH managed presets, fixed queue-to-preset bindings, intact JSON, deduplication, authenticated APIs and secret-preserving saves.')
 }catch(error){console.error(log.replace(/token=[^\s]+/g,'token=[redacted]'));throw error}
 finally{
  if(app.exitCode===null){app.kill('SIGTERM');await Promise.race([once(app,'exit'),delay(5000).then(()=>app.kill('SIGKILL'))])}
  model.closeAllConnections();model.close();await channel.deleteQueue(queue);await channel.deleteQueue(jsonQueue);await channel.deleteQueue(outQueue);await channel.deleteExchange(name);await channel.deleteExchange(results);await connection.close();await writeFile(resolve(work,'boot.log'),log.replace(/token=[^\s]+/g,'token=[redacted]'))
 }
})
