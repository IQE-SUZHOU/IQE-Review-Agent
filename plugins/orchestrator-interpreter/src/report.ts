import {Ajv} from 'ajv'
import {Ajv2020} from 'ajv/dist/2020.js'
import type {ValidateFunction} from 'ajv'
import {createRequire} from 'node:module'
const addFormats=createRequire(import.meta.url)('ajv-formats')
export type OutputSchema=Record<string,unknown>
export const DEFAULT_OUTPUT_SCHEMA:OutputSchema={type:'object',additionalProperties:true}
export const REVIEW_OUTPUT_SCHEMA:OutputSchema={
 type:'object',additionalProperties:false,
 properties:{
  verdict:{type:'string',enum:['approve','needs_info','reject']},
  reason_code:{type:'string',minLength:1},
  requested_info:{type:'array',items:{type:'string',minLength:1}},
  checks:{type:'object',additionalProperties:true},notes:{type:'string'},
 },
 required:['verdict','reason_code','requested_info','checks'],
 allOf:[
  {if:{properties:{verdict:{const:'approve'}}},then:{properties:{reason_code:{const:'ok'}}},else:{properties:{reason_code:{not:{const:'ok'}}}}},
  {if:{properties:{verdict:{const:'needs_info'}}},then:{properties:{requested_info:{minItems:1}}},else:{properties:{requested_info:{maxItems:0}}}},
 ],
}
export function compileOutputSchema(value:unknown):ValidateFunction{
 if(!value||typeof value!=='object'||Array.isArray(value)||(value as OutputSchema).type!=='object')throw new Error('Output schema must define type: object')
 const definition=value as OutputSchema
 if(definition.$async)throw new Error('Asynchronous output schemas are not supported')
 const Constructor=String(definition.$schema??'').includes('draft-07')?Ajv:Ajv2020
 const validator=new Constructor({allErrors:true,strictSchema:true,strictTypes:false,allowUnionTypes:true})
 addFormats(validator)
 return validator.compile(definition)
}
export interface ReportIssue{path:string;message:string;keyword:string}
export class ReportSubmissionError extends Error{}
export class ResultReport{
 readonly schema:OutputSchema
 private validate:ValidateFunction
 private submitted?:Record<string,unknown>
 constructor(schema:OutputSchema=DEFAULT_OUTPUT_SCHEMA){this.schema=structuredClone(schema);this.validate=compileOutputSchema(this.schema)}
 submit(value:unknown):{accepted:boolean;errors?:ReportIssue[]}{
  if(!this.validate(value))return {accepted:false,errors:this.validate.errors?.map(issue=>({path:issue.instancePath||'/',message:issue.message??'Invalid value',keyword:issue.keyword}))??[]}
  if(this.submitted!==undefined){
   if(JSON.stringify(this.submitted)===JSON.stringify(value))return {accepted:true}
   return {accepted:false,errors:[{path:'/',message:'A result has already been accepted; it cannot be replaced.',keyword:'already_submitted'}]}
  }
  this.submitted=structuredClone(value as Record<string,unknown>)
  return {accepted:true}
 }
 get accepted(){return this.submitted!==undefined}
 result():Record<string,unknown>{
  if(this.submitted===undefined)throw new ReportSubmissionError('No valid report_result submission was received')
  return structuredClone(this.submitted)
 }
}
