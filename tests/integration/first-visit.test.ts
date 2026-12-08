import {test} from 'node:test'
import assert from 'node:assert/strict'
import {firstVisitDestination,setupSeenKey} from '../../app/gateway-web/src/router/first-visit.js'
function storage(){const entries=new Map<string,string>();return {getItem:(key:string)=>entries.get(key)??null,setItem:(key:string,value:string)=>{entries.set(key,value)}}}
test('first Dashboard visit opens setup once and later visits stay on Dashboard',()=>{const store=storage();assert.equal(firstVisitDestination('/',store),'/setup');assert.equal(store.getItem(setupSeenKey),'true');assert.equal(firstVisitDestination('/',store),undefined)})
test('direct setup visits count as onboarding and explicit run links are preserved',()=>{const store=storage();assert.equal(firstVisitDestination('/runs',store),undefined);assert.equal(store.getItem(setupSeenKey),null);assert.equal(firstVisitDestination('/setup',store),undefined);assert.equal(firstVisitDestination('/',store),undefined)})
test('blocked browser storage does not prevent opening setup',()=>{const store={getItem:()=>{throw Error('Blocked')},setItem:()=>{throw Error('Blocked')}};assert.equal(firstVisitDestination('/',store),'/setup')})
