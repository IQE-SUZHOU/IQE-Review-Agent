import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {ResultReport} from '../src/report.js'
const preset=JSON.parse(readFileSync(new URL('../project-presets/iqe-reviewer-6a.json',import.meta.url),'utf8'))
const example=()=>JSON.parse(readFileSync(new URL('../../../examples/reports/gate6a.report.json',import.meta.url),'utf8'))
function approve(){const report=example();report.verdict='approve';report.reason_code='ok';report.requested_info=[];report.checks.regression_coverage={status:'pass',reason:'Targeted boundary and adjacent behavior checks passed on the fixed revision.'};return report}
function reject(){const report=approve();report.verdict='reject';report.reason_code='verification_failed';report.checks.original_failure_resolution={status:'fail',reason:'The original failure still occurs on the proposed fix revision.'};return report}
test('Gate 6a accepts consistent decisions without mandatory evidence references',()=>{
 for(const value of [approve(),example(),reject()]){
  const report=new ResultReport(preset.outputSchema);assert.equal(report.submit(value).accepted,true);assert.deepEqual(report.result(),value)
 }
 const value=approve();value.checks.regression_coverage={status:'not_applicable',reason:'The isolated documentation-only correction does not change executable behavior.'}
 value.checks.patch_traceability.evidence_refs=['patch-1'];assert.equal(new ResultReport(preset.outputSchema).submit(value).accepted,true)
})
test('Gate 6a refuses inconsistent verdicts and missing or malformed checks',()=>{
 const invalid:any[]=[]
 let value=example();value.requested_info=[];invalid.push(value)
 value=example();value.reason_code='ok';invalid.push(value)
 value=approve();value.checks.regression_coverage.status='missing';invalid.push(value)
 value=approve();value.checks.original_failure_resolution.status='not_applicable';invalid.push(value)
 value=approve();value.reason_code='verification_failed';invalid.push(value)
 value=approve();value.verdict='reject';value.reason_code='verification_failed';invalid.push(value)
 value=approve();value.verdict='needs_info';value.reason_code='insufficient_evidence';value.requested_info=['Supply logs'];invalid.push(value)
 value=reject();value.requested_info=['Supply logs'];invalid.push(value)
 value=approve();delete value.checks.patch_traceability;invalid.push(value)
 value=approve();value.checks.evidence_consistency.reason='   ';invalid.push(value)
 value=approve();value.checks.evidence_consistency.status=true;invalid.push(value)
 value=example();value.requested_info=['   '];invalid.push(value)
 value=approve();value.checks.regression_coverage.evidence_refs=[''];invalid.push(value)
 for(const original of invalid){const snapshot=structuredClone(original),report=new ResultReport(preset.outputSchema);assert.equal(report.submit(original).accepted,false);assert.equal(report.accepted,false);assert.deepEqual(original,snapshot)}
})
test('Gate 6a business reports reject transport wrappers and permit correction before immutable acceptance',()=>{
 for(const value of [{agent:approve(),orchestrator:{}},{...approve(),task_id:'invented-task'},{...approve(),error:{code:'timeout'}}])assert.equal(new ResultReport(preset.outputSchema).submit(value).accepted,false)
 const report=new ResultReport(preset.outputSchema);const invalid=example();invalid.checks.regression_coverage.reason=''
 assert.equal(report.submit(invalid).accepted,false);assert.equal(report.submit(example()).accepted,true)
 assert.equal(report.submit(approve()).accepted,false);assert.deepEqual(report.result(),example())
})
