import assert from 'node:assert/strict'
import {origin,advance,transition,experiment,verify,summaryLevels,audit} from '../lib/omega.mjs'
import {laws} from '../lib/laws.mjs'
import {levels} from '../lib/levels.mjs'
const start=1_000_000, now=start+360*60000
const a=origin(start),b=origin(start)
assert.equal(laws.length,14);assert.equal(new Set(laws.map(x=>x.id)).size,14)
assert.equal(summaryLevels(a).length,13);assert.equal(levels.length,13)
const w=origin(start)
for(let i=0;i<360;i++)advance(w)
assert.equal(w.s.t,360)
while(a.next<=now){assert(transition(a,'tick',now)<=64);verify(JSON.parse(JSON.stringify(a)))}
for(let n=1;n<=360;n++)transition(b,'tick',start+n*60000)
assert.deepEqual(a,b);assert.deepEqual(a.s,w.s);assert.deepEqual(a.correction,w.correction)
const prev=structuredClone(a)
transition(a,'pause',now);transition(a,'tick',now+3600000);assert.deepEqual(a.s,b.s)
transition(a,'step',now);advance(b);assert.deepEqual(a.s,b.s)
transition(a,'resume',now+3600000);assert.equal(transition(a,'tick',now+3600000),0)
assert.throws(()=>transition(a,'step',now))
for(const key of ['phi','memory','depth','sigma','r0','rho']){
 const v=structuredClone(b);v.s[key]+=0.1;assert.throws(()=>verify(v))
}
for(const t of ['memory','noise','sigma','bit']){
 const x=experiment(prev,t,10)
 assert.deepEqual(x,experiment(prev,t,10))
 assert(x.samples.length===48)
 if(t==='sigma')assert(x.passed===true)
 console.log(t,x.first,x.flips,x.maxDelta)
}
assert.deepEqual(prev.s,w.s)
const state=origin(start)
for(let i=0;i<48;i++)advance(state)
let d=audit(state)
console.log('OK',d.last,state.correction)
