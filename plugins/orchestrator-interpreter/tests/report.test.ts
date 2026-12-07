import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ResultReport,ReportSubmissionError,REVIEW_OUTPUT_SCHEMA,compileOutputSchema} from '../src/report.js'
const valid=()=>({verdict:'approve',reason_code:'ok',requested_info:[],checks:{evidence:true}})
test('report checks required fields, types, enums, extra properties and conditional rules',()=>{
 const report=new ResultReport(REVIEW_OUTPUT_SCHEMA)
 for(const value of [{}, {...valid(),verdict:'unknown'}, {...valid(),requested_info:'logs'}, {...valid(),extra:1}, {...valid(),reason_code:'wrong'}, {...valid(),verdict:'needs_info',reason_code:'insufficient_evidence'}]){
  const response=report.submit(value);assert.equal(response.accepted,false);assert(response.errors?.length);assert.equal(report.accepted,false)
 }
 assert.throws(()=>report.result(),ReportSubmissionError)
 assert.equal(report.submit({verdict:'needs_info',reason_code:'insufficient_evidence',requested_info:['Logs'],checks:{}}).accepted,true)
 assert.equal(report.result().verdict,'needs_info')
})
test('accepted report is copied, immutable and cannot be replaced by another submission',()=>{
 const report=new ResultReport(REVIEW_OUTPUT_SCHEMA),input=valid();assert.equal(report.submit(input).accepted,true)
 input.checks.evidence=false;assert.deepEqual(report.result(),valid());const read=report.result();read.verdict='reject';assert.equal(report.result().verdict,'approve')
 assert.equal(report.submit(valid()).accepted,true);assert.equal(report.submit({...valid(),notes:'replace'}).accepted,false)
})
test('independent output schemas accept different fields and do not coerce or remove data',()=>{
 const report=new ResultReport({type:'object',properties:{count:{type:'integer',minimum:0}},required:['count'],additionalProperties:false})
 assert.equal(report.submit({count:'3'}).accepted,false);assert.equal(report.submit({count:3,extra:true}).accepted,false);assert.equal(report.submit({count:3}).accepted,true)
})
test('invalid, asynchronous and unresolved schemas are rejected before activation',()=>{
 for(const schema of [{type:'array'}, {type:'object',properties:{a:{type:'invalid'}}}, {type:'object',$async:true}, {type:'object',$ref:'https://example.invalid/unknown.json'}, {type:'object',typoKeyword:true}])assert.throws(()=>compileOutputSchema(schema))
 assert(compileOutputSchema({$schema:'http://json-schema.org/draft-07/schema#',type:'object'})({}))
})
