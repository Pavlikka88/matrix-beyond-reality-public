import test from 'node:test'
import assert from 'node:assert/strict'
import {normalize,trial,summarize,warmup,protocol} from '../lib/trials.mjs'
import {origin,advance,experiment,version} from '../lib/omega.mjs'

const plan=Object.freeze({kind:'bit',seed:423001,node:11,metric:'bits',threshold:5,direction:'gt',steps:24,n:8})
const run=p=>Array.from({length:p.n},(_,i)=>trial(p,i))
const close=(a,b,tolerance=1e-10)=>assert.ok(Math.abs(a-b)<tolerance,`${a} vs ${b}`)

test('H1.0 uses bounded, numeric, canonical inputs',()=>{
 assert.equal(warmup,12)
 assert.deepEqual(normalize({...plan,extra:1}),plan)
 for(const bad of [null,undefined,[],{},1])assert.throws(()=>normalize(bad),RangeError)
 for(const [key,values] of Object.entries({
  seed:[0,-1,'1',1.2,2147483648],node:[0,1.1,'2',25],kind:['shuffle',0],steps:[0,49,'24'],
  n:[4,17,64,'8'],metric:['sigma',''],threshold:[-1,'10',NaN,null,Infinity,101],direction:['<','>','']
 })){
  for(const value of [...values,undefined])assert.throws(()=>normalize({...plan,[key]:value}),RangeError)
 }
 for(const value of [-1,1])assert.equal(normalize({...plan,metric:'phi',threshold:value}).threshold,value)
 for(const value of [-1.01,1.01])assert.throws(()=>normalize({...plan,metric:'phi',threshold:value}),RangeError)
 for(const i of [-1,8,2.1,NaN])assert.throws(()=>trial(plan,i),RangeError)
})

test('All four interventions at 12 steps of warm-up agree with the original 48-step engine',()=>{
 const original=origin(0)
 for(let i=0;i<warmup;i++)advance(original)
 const before=structuredClone(original)
 for(const [kind,node] of [['bit',1],['bit',24],['memory',11],['noise',11],['sigma',11]]){
  const row=trial({...plan,steps:48,kind,node},0)
  const expected=experiment(original,kind,node-1)
  assert.equal(row.firstDifference,expected.first)
  assert.equal(row.differentBits,expected.flips)
  assert.equal(row.meanA,expected.meanA)
  assert.equal(row.meanB,expected.meanB)
  assert.deepEqual(row.samples.map(({k,delta,a,b})=>({k,delta,a,b})),expected.samples)
  close(row.phi,expected.meanB-expected.meanA)
  close(row.bits,expected.flips*100/1152)
 }
 assert.deepEqual(original,before)
})

test('The pair, not a node-step, is the unit of inference',()=>{
 const rows=run(plan)
 const summary=summarize(plan,rows)
 assert.equal(summary.engine,version)
 assert.equal(summary.protocol,protocol)
 assert.equal(summary.controlPassed,null)
 assert.equal(summary.decision,'supported')
 close(summary.mean,20.030381944444443)
 close(summary.ci95[0],9.526710407109897)
 close(summary.ci95[1],30.53405348177899)
 close(summary.ci95[1]-summary.mean,summary.sd*2.364624251593/Math.sqrt(8))
 assert.equal(summary.series.length,plan.steps)
 close(summary.series.reduce((s,x)=>s+x.value,0)/plan.steps,summary.mean)
 assert.deepEqual(summary,summarize(plan,JSON.parse(JSON.stringify(rows))))
 assert.deepEqual(trial(plan,2),rows[2])
 assert.equal(summarize({...plan,direction:'lt'},rows).decision,'opposite')
 assert.equal(summarize({...plan,threshold:summary.mean},rows).decision,'uncertain')
 for(const bound of summary.ci95)assert.equal(summarize({...plan,threshold:bound},rows).decision,'uncertain')
 assert.equal(summarize({...plan,direction:'lt',threshold:40},rows).decision,'supported')
})

test('Signed Φ shifts use paired, time-averaged B minus A and distinct series seeds',()=>{
 for(const [n,t] of [[16,2.131449545559],[32,2.039513446396]]){
  const p={...plan,metric:'phi',direction:'lt',kind:'noise',threshold:0,seed:2147483647,n,steps:12}
  const out=summarize(p,run(p))
  assert.equal(new Set(out.seeds).size,n)
  assert.equal(out.seeds[0],p.seed)
  assert.ok(out.seeds.every(s=>Number.isInteger(s)&&s>0&&s<=0xffffffff))
  assert.equal(out.decision,'supported')
  close(out.ci95[0],out.mean-out.sd*t/Math.sqrt(n))
  for(const row of out.rows)close(row.value,row.meanB-row.meanA)
  for(const k of out.series)close(k.value,k.b-k.a)
  close(out.series.reduce((s,x)=>s+x.value,0)/p.steps,out.mean)
 }
})

test('Negative control compares every measured bit and Φ. Constant outcomes do not imply confidence',()=>{
 const p={...plan,kind:'sigma',direction:'lt',threshold:50,steps:12}
 const result=summarize(p,run(p))
 assert.equal(result.allIdentical,true)
 assert.equal(result.controlPassed,true)
 assert.equal(result.mean,0)
 assert.equal(result.sd,0)
 assert.equal(result.ci95,null)
 assert.equal(result.decision,'uncertain')
 assert.ok(result.rows.every(r=>r.firstDifference===null))
 // Simulate inconsistent control measurements. Never return support for a failed control.
 const rows=structuredClone(result.rows)
 const row=rows[0]
 row.samples[0].delta=1
 row.samples[0].bits=100/24
 row.differentBits=1
 row.bits=row.value=100/(24*p.steps)
 row.firstDifference=1
 const bad=summarize(p,rows)
 assert.equal(bad.controlPassed,false)
 assert.equal(bad.decision,'uncertain')
})

test('Missing, duplicate, reordered, wrong-seed, and inconsistent measurements fail closed',()=>{
 const rows=run(plan)
 for(const wrong of [rows.slice(1),Array(plan.n),rows.slice().reverse(),rows.map(()=>rows[0])])
  assert.throws(()=>summarize(plan,wrong),RangeError)
 assert.throws(()=>summarize({...plan,seed:17},rows),RangeError)
 for(const edit of [
  x=>{x.samples[0].a=NaN},x=>{x.samples[0].k=2},x=>{x.samples[0].delta=25},
  x=>{x.samples.pop()},x=>{x.value+=1},x=>{x.samples[0].phi+=1},x=>{x.firstDifference=99}
 ]){
  const copy=structuredClone(rows);edit(copy[0])
  assert.throws(()=>summarize(plan,copy),RangeError)
 }
})
