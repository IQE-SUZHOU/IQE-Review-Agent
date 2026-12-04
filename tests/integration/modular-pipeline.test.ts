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
 const port=Number(process.env.PIPELINE_TEST_MQ),username=process.env.PIPELINE_TEST_USER??'guest',password=process.env.PIPELINE_TEST_PASS??'guest',vhost=process.env.PIPELINE_TEST_VHOST??'ci'
 const connection=await amqp.connect({hostname:'127.0.0.1',port,username,password,vhost});const channel=await connection.createConfirmChannel()
 const work=await mkdtemp(resolve(root,'.runtime/modular-')),name='iqe.modular.'+Date.now(),queue=name+'.in',jsonQueue=name+'.json-in',outQueue=name+'.out',results=name+'.results'
 await channel.assertExchange(name,'topic',{durable:false});await channel.assertExchange(results,'topic',{durable:false});await channel.assertQueue(queue,{durable:false});await channel.assertQueue(outQueue,{durable:false});await channel.assertQueue(jsonQueue,{durable:false});await channel.bindQueue(queue,name,'ci.cmd.reviewer.gate2');await channel.bindQueue(jsonQueue,name,'jobs.convert');await channel.bindQueue(outQueue,results,'#')
 let calls=0;const prompts:string[]=[]
 const model=createServer(async(req,res)=>{
  let text='';for await(const chunk of req)text+=chunk
  const body=JSON.parse(text);calls++;prompts.push(JSON.stringify(body.messages))
  const user=body.messages.find((m:any)=>m.role==='user')
  const content=typeof user.content==='string'?user.content:user.content.map((b:any)=>b.text??'').join('')
  const c=JSON.parse(content)
  const output=c.case_id?{case_id:c.case_id,verdict:'approve',reason_code:'ok',requested_info:[],checks:{evidence:'provided'}}:{answer:'converted:'+c.payload.text}
  res.writeHead(200,{'content-type':'text/event-stream'})
  const event=(delta:any,finish_reason:any=null)=>res.write('data: '+JSON.stringify({id:'fixture',object:'chat.completion.chunk',created:Math.floor(Date.now()/1000),model:'fixture',choices:[{index:0,delta,finish_reason}]})+'\n\n')
  event({role:'assistant',content:JSON.stringify(output)});event({},'stop');res.end('data: [DONE]\n\n')
 });model.listen(0,'127.0.0.1');await once(model,'listening');const modelPort=(model.address() as {port:number}).port
 const preset=(id:string,prompt:string)=>({id,name:id,description:'fixture',provider:'fixture',model:'fixture',reasoningEffort:'',prompt,tools:[]})
 const route=(id:string,routingKey:string,preset:string,adapter:string)=>({id,enabled:true,subscription:adapter==='orchestrator_v1'?'review-jobs':'json-jobs',queue:adapter==='orchestrator_v1'?queue:jsonQueue,concurrency:2,useOwnCredentials:true,username,password,routingKey,stage:adapter==='orchestrator_v1'?'reviewer':'',mode:adapter==='orchestrator_v1'?'gate2':'',preset,adapter,matchType:'bodyRegex',bodyPattern:adapter==='orchestrator_v1'?'"case_id"\\s*:':'"text"\\s*:',regexFlags:'',inputMapping:adapter==='json'?{text:'body.payload.text'}:{},outputMapping:adapter==='json'?{answer:'result.answer',requestId:'properties.messageId'}:{},resultQueue:outQueue,resultExchange:results,resultRoutingKey:adapter==='orchestrator_v1'?'ci.result.reviewer.gate2':'converted'})
 const overlay=[
  {id:'agent-default-model',config:{provider:'fixture',model:'fixture'}},
  {id:'llm-pi-ai',config:{providers:{fixture:{apiKeyEnv:'PIPELINE_FIXTURE_KEY',api:'openai-completions',baseURL:`http://127.0.0.1:${modelPort}/v1`,models:[{id:'fixture',contextWindow:32768,maxTokens:1024}]}}}},
  {id:'mq-transport',name:'@lai/orchestrator-interpreter/transport',config:{settings:{enabled:true,broker:{host:'127.0.0.1',port,username:'',password:'',vhost,tls:false},subscriptions:[],reconnectMs:100,maxMessageBytes:1048576}}},
  {id:'agent-presets',name:'@lai/orchestrator-interpreter/presets',config:{settings:{presets:[preset('fixture-review','REVIEW_PRESET_MARKER Review supplied evidence.'),preset('fixture-json','JSON_PRESET_MARKER Convert the input text.')]}}},
  {id:'orchestrator-interpreter',name:'@lai/orchestrator-interpreter',config:{settings:{enabled:true,debugMode:false,timeoutMs:20000,workspaceRoot:resolve(work,'workers'),stateDirectory:resolve(work,'state'),routes:[route('gate2','ci.cmd.reviewer.gate2','fixture-review','orchestrator_v1'),route('json','jobs.convert','fixture-json','raw_json')]}}}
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
  const now=new Date().toISOString(),command={schema:'v1',msg_id:'01JBQ9E7F9H1K3M5P7R9T2V4W6',msg_type:'command',produced_by:'orchestrator',produced_at:now,stage:'reviewer',correlation_id:'fixture-case',run_id:'fixture-run',case_id:'fixture-case',step_id:'g2',attempt:1,idempotency_key:'fixture-case:g2:1',ttl_ms:600000,payload:{mode:'gate2',input:{case_id:'fixture-case',source:'ci',job:'nightly',signal:'error',rca:'infra',loop_seq:1,requested_focus:null}}}
  const send=async(key:string,body:unknown,messageId:string)=>{channel.publish(name,key,Buffer.from(JSON.stringify(body)),{messageId,persistent:true});await channel.waitForConfirms();return until(async()=>{const m=await channel.get(outQueue,{noAck:true});return m?JSON.parse(m.content.toString()):undefined})}
  const a=await send('ci.cmd.reviewer.gate2',command,'fixture-command');if(!a.payload.output)console.error(JSON.stringify(await get('/interpreter-api/settings/debug'),null,2));assert.equal(a.stage,'reviewer');assert.equal(a.payload.output.gate,'gate2');assert.equal(a.payload.output.verdict,'approve')
  const duplicate=await send('ci.cmd.reviewer.gate2',command,'fixture-command');assert.equal(duplicate.msg_id,a.msg_id);assert.equal(calls,1)
  const b=await send('jobs.convert',{payload:{text:'hello'}},'generic-command');assert.deepEqual(b,{answer:'converted:hello'});assert.equal(calls,2)
  assert(prompts[0].includes('REVIEW_PRESET_MARKER'));assert(prompts[1].includes('JSON_PRESET_MARKER'))
  const presets=await get('/presets-api/settings');assert.equal(presets.status['fixture-review'],'Ready')
  const r=await fetch('http://127.0.0.1:3094/mq-api/settings',{method:'POST',headers:{...headers,'content-type':'application/json','x-iqe-config':'1'},body:JSON.stringify({revision:mq.revision,value:{...mq.value,broker:{...mq.value.broker,username:'',password:''},enabled:false}})});assert.equal(r.status,200);assert.deepEqual((await r.json()).status,{})
  console.log('Verified real DSH managed presets, fixed queue-to-preset bindings, intact JSON, deduplication, authenticated APIs and secret-preserving saves.')
 }catch(error){console.error(log.replace(/token=[^\s]+/g,'token=[redacted]'));throw error}
 finally{
  if(app.exitCode===null){app.kill('SIGTERM');await Promise.race([once(app,'exit'),delay(5000).then(()=>app.kill('SIGKILL'))])}
  model.closeAllConnections();model.close();await channel.deleteQueue(queue);await channel.deleteQueue(jsonQueue);await channel.deleteQueue(outQueue);await channel.deleteExchange(name);await channel.deleteExchange(results);await connection.close();await writeFile(resolve(work,'boot.log'),log.replace(/token=[^\s]+/g,'token=[redacted]'))
 }
})
