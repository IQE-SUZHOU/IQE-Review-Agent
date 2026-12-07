import {test} from 'node:test'
import assert from 'node:assert/strict'
import {roleConnectionStatus} from '../src/status.js'
test('role readiness reflects a live subscription rather than processor configuration',()=>{
 assert.equal(roleConnectionStatus(true,true,true,'Ready','Subscribed').label,'Ready')
 for(const state of [undefined,'Connecting','Reconnecting','Stopped','Waiting for a message processor'])assert.notEqual(roleConnectionStatus(true,true,true,'Ready',state).label,'Ready')
 assert.equal(roleConnectionStatus(true,true,true,'Ready','Reconnecting').label,'Reconnecting')
})
test('disabled processing, disabled MQ and configuration errors override stale transport readiness',()=>{
 assert.equal(roleConnectionStatus(false,true,true,'Ready','Subscribed').label,'Disabled')
 assert.equal(roleConnectionStatus(true,false,true,'Ready','Subscribed').label,'Disabled')
 assert.equal(roleConnectionStatus(true,true,false,'Ready','Subscribed').label,'MQ disabled')
 assert.equal(roleConnectionStatus(true,true,true,'Configuration error','Subscribed').label,'Configuration error')
})
