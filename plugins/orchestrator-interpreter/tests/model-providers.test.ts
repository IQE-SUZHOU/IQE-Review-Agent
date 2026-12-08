import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildProviderProfile,providerEditSchema,validateProviderEndpoint} from '../src/shared/model-providers.js'
const draft=()=>providerEditSchema.parse({id:'my-provider',revision:1,create:true,displayName:'My provider',baseURL:'https://example.com/v1',api:'openai-completions',inheritModels:false,models:[{id:'my-model',name:'My model',contextWindow:32000,maxTokens:2000}],apiKey:''})
test('provider forms reject duplicate models, malformed IDs and keys with whitespace',()=>{
 const input=draft();assert.equal(providerEditSchema.safeParse({...input,models:[...input.models,...input.models]}).success,false);assert.equal(providerEditSchema.safeParse({...input,id:'../bad'}).success,false);assert.equal(providerEditSchema.safeParse({...input,apiKey:'private key'}).success,false)
})
test('provider endpoint checks distinguish native DeepSeek Messages and OpenAI-compatible APIs',()=>{
 assert.throws(()=>validateProviderEndpoint('llm-pi-ai','file:///tmp/model'))
 assert.throws(()=>validateProviderEndpoint('llm-pi-ai','https://user:secret@example.com'))
 assert.throws(()=>validateProviderEndpoint('llm-deepseek','https://api.deepseek.com/v1'),/Messages/)
 assert.doesNotThrow(()=>validateProviderEndpoint('llm-deepseek','https://api.deepseek.com/anthropic'))
 assert.doesNotThrow(()=>validateProviderEndpoint('llm-pi-ai','http://127.0.0.1:8000/v1'))
})
test('editing provider fields preserves private headers and advanced model capabilities',()=>{
 const original={headers:{'X-Private':'kept'},apiKeyEnv:'EXISTING_KEY',models:[{id:'my-model',reasoningEfforts:{low:'low'},compat:{supportsStore:false},input:['text','image']}],timeoutMs:1234}
 const profile=buildProviderProfile(original,draft(),'llm-pi-ai');assert.deepEqual(profile.headers,original.headers);assert.equal(profile.apiKeyEnv,'EXISTING_KEY');assert.equal(profile.timeoutMs,1234);assert.deepEqual(profile.models[0].compat,original.models[0].compat);assert.deepEqual(profile.models[0].input,['text','image']);assert.deepEqual(original.models[0].reasoningEfforts,{low:'low'})
})
test('catalog mode is explicit and model override configurations are not silently discarded',()=>{
 assert.equal(buildProviderProfile({models:[{id:'my-model'}]},{...draft(),inheritModels:true},'llm-pi-ai').models,undefined)
 assert.throws(()=>buildProviderProfile({modelOverrides:{'my-model':{maxTokens:2000}}},draft(),'llm-pi-ai'),/overrides/)
 assert.throws(()=>buildProviderProfile({}, {...draft(),api:'unsupported-protocol'},'llm-pi-ai'),/protocol/)
 const native=buildProviderProfile({thinking:'enabled'}, {...draft(),models:[{id:'model',name:'',input:['text','image']}]},'llm-deepseek');assert.deepEqual(native.models[0].inputModalities,['text','image']);assert.equal(native.thinking,'enabled');assert.equal(native.api,undefined)
})
