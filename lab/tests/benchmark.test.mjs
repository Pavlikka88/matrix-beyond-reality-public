import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, question, parseReply, assess } from '../lib/benchmark.mjs'
import { initial } from '../lib/omega.mjs'
import { mi, step, measure, essence } from '../lib/phi.mjs'
import { referenceWorld } from '../lib/replay.mjs'

const id = 'PHI-ABC123EF'
const batch = {
  id, cases: Array.from({length:12}, (_,i) => ({seed:1987463250+i*803227, at:i*7%24}))
}
const answer = (x, code=id) => JSON.stringify({id:code,p:Array(48).fill(x)})
const row = (model,config,x) => ({model,config,reply:answer(x)})
const rows = [row('Model A','standard',0), row('Model B','standard',0.5)]
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-12, a+' vs '+b)

test('random draws skip zero, the public demo and repeated seeds', t => {
  const values = [0,423001,99,23,99,...Array.from({length:11},(_,i)=>[i+1,24+i]).flat()]
  t.mock.method(globalThis.crypto, 'getRandomValues', a => {
    assert.ok(values.length)
    a[0]=values.shift()
    return a
  })
  const series=fresh()
  assert.match(series.id,/^PHI-[A-F0-9]{8}$/)
  assert.deepEqual(series.cases.map(c=>c.seed),[99,1,2,3,4,5,6,7,8,9,10,11])
  assert.ok(series.cases.every(c=>Number.isInteger(c.at)&&c.at>=0&&c.at<24))
})

test('bad series cannot silently fall back to the public starting world', () => {
  const replace = c => ({id,cases:[c,...batch.cases.slice(1)]})
  for (const seed of [0,423001,batch.cases[1].seed,1.2,-2,2**32,'11',undefined]) {
    assert.throws(()=>question(replace({at:0,seed})))
  }
  for(const at of [-1,24,1.8]) assert.throws(()=>question(replace({at,seed:1})))
  assert.throws(()=>question({...batch,id:'PHI-12345678\nextra'}))
  assert.throws(()=>question({id,cases:batch.cases.slice(1)}))
})

test('the common prompt contains observations only, in case and target order', () => {
  const q=question(batch)
  assert.deepEqual(question(structuredClone(batch)),q)
  assert.deepEqual(Object.keys(q).sort(),['prompt','views'])
  assert.match(q.prompt,/PHI-ABC123EF/)
  assert.doesNotMatch(q.prompt,/\b(seed|outcomes?|truth|solution|variant|control)\b/i)
  assert.equal(q.views.length,12)
  const lines=q.prompt.split('\n').filter(l=>/^\d+\s+\d+\//.test(l))
  assert.equal(lines.length,12)
  q.views.forEach((v,i)=>{
    const {at,seed}=batch.cases[i]
    assert.ok(!q.prompt.includes(String(seed)))
    assert.equal(v.source,at+1)
    assert.deepEqual(Object.keys(v).sort(),['bits','copy','source','targets'])
    assert.equal(v.targets.length,4)
    for (const t of v.targets) assert.deepEqual(Object.keys(t).sort(),['bits','id','link'])
    assert.deepEqual(lines[i].split(/\s+/),[
      String(i+1),v.source+'/'+v.bits,String(v.copy),...v.targets.map(t=>t.id+'/'+t.bits+'/'+t.link)
    ])
  })
})

test('predictions must be one correctly bound flat vector of finite probabilities', () => {
  assert.deepEqual(parseReply('```json\n'+answer(1)+'\n```',id),{p:Array(48).fill(1)})
  assert.deepEqual(parseReply(answer(0),id),{p:Array(48).fill(0)})
  assert.equal(parseReply(answer(.5,'PHI-FFFFFFFF'),id).error,'id')
  for(const x of [null, true, '0.5', [0], {p:0}, -1e-6, 1.01]) {
    assert.equal(parseReply(answer(x),id).error,'range')
  }
  assert.equal(parseReply(answer(.5).replace('0.5','1e999'),id).error,'range')
  for(const size of [0,47,49]) {
    assert.equal(parseReply(JSON.stringify({id,p:Array(size).fill(.25)}),id).error,'length')
  }
  for(const x of [null,'null','{}','[]','bad JSON','x'.repeat(12001),answer(.1).replace('}',',"extra":0}')]) {
    assert.equal(parseReply(x,id).error,'format')
  }
})

test('comparisons enforce a single changing factor and a complete set of replies', () => {
  const a=rows[0]
  for(const r of [[a],Array(7).fill(a)]) assert.throws(()=>assess(batch,r,'models'),/rows/)
  assert.throws(()=>assess(batch,rows,'mixed'),/rows/)
  assert.throws(()=>assess(batch,[a,row('  ','standard',.2)],'models'),/label/)
  assert.throws(()=>assess(batch,[a,row(' model A ','Standard',.1)],'models'),/labels/)
  assert.throws(()=>assess(batch,[a,row('Model B','different',.1)],'models'),/labels/)
  assert.throws(()=>assess(batch,[a,row('Model B','different',.1)],'configs'),/labels/)
  assert.throws(()=>assess(batch,[a,row('Model A','Standard ',.1)],'configs'),/labels/)
  assert.throws(()=>assess(batch,[a,{...rows[1],reply:answer(0,'PHI-00000000')}],'models'),/id/)
})

// Reconstruct target selection from the raw buffers, independently of the edge list.
// Run the two trajectories separately and read their final buffers, not node reports.
function independent({seed,at}) {
  const s=initial(seed)
  for(let i=0;i<12;i++)step(s)
  const weight=(i,j)=>mi(s.buffer[Math.min(i,j)],s.buffer[Math.max(i,j)])
  const indices=s.buffer.map((_,i)=>i)
  const targets=indices.filter(i=>i!==at).sort((a,b)=>weight(at,b)-weight(at,a)||a-b).slice(0,4)
  const observed=targets.map(i=>{
    const total=indices.filter(j=>j!==i).reduce((a,j)=>a+weight(i,j)**3+.00005,0)
    return {id:i+1,bits:s.buffer[i].slice(-8).join(''),link:+((weight(i,at)**3+.00005)/total).toFixed(4)}
  })
  function project(flip){
    const c=structuredClone(s)
    if(flip){
      c.buffer[at][47]=1-c.buffer[at][47]
      Object.assign(c,measure(c))
      Object.assign(c,essence(c.r0,c.rho))
    }
    for(let i=0;i<3;i++)step(c)
    return targets.map(i=>c.buffer[i].at(-1))
  }
  return {observed,control:project(false),variant:project(true)}
}

test('reveal matches independent pre-flip target selection and step +3, leaving originals intact', () => {
  const before=structuredClone({batch,rows})
  const original=referenceWorld()
  const report=assess(batch,rows,'models')
  assert.deepEqual({batch,rows},before)
  assert.deepEqual(referenceWorld(),original)
  assert.equal(report.prompt,question(batch).prompt)
  assert.equal(report.cases.length,12)
  report.cases.forEach((c,i)=>{
    const {observed,control,variant}=independent(batch.cases[i])
    assert.deepEqual(c.observation.targets,observed)
    assert.deepEqual(c.control,control)
    assert.deepEqual(c.variant,variant)
    assert.deepEqual(c.y,control.map((v,k)=>v^variant[k]))
  })
  assert.equal(report.cases.flatMap(c=>c.y).join(''),'000100000000000011000000110000000000000001011111')
  assert.equal(report.changes,11)
  close(report.results[0].brier,11/48)
  close(report.results[1].brier,.25)
  close(report.baselines[0].brier,11/48)
  close(report.baselines[1].brier,.25)
  close(report.primary.diff,-1/48)
  close(report.primary.ci95[0],-.22913626927860922)
  close(report.primary.ci95[1],.18746960261194254)
  assert.equal(report.primary.decision,'tie')
})

test('two configurations can be compared and a third entry cannot change the primary pair', () => {
  const other={id,cases:batch.cases.map(c=>({...c,seed:c.seed+1}))}
  const a=row('same','A',.5), b=row('same','B',0), c=row('same','C',.1)
  const report=assess(other,[a,b,c],'configs')
  assert.equal(report.changes,5)
  assert.equal(report.results.length,3)
  assert.equal(report.primary.decision,'B')
  close(report.primary.diff,.25-5/48)
  const reverse=assess(other,[b,a],'configs')
  assert.equal(reverse.primary.decision,'A')
  close(reverse.primary.diff,-report.primary.diff)
})

import {tools as matrixTools,validInput as validateInput,benchmarkResult} from '../lib/matrix-tools.mjs'
test('MCP offers only fixed public links without saved world or seed',()=>{
 const t=matrixTools.find(t=>t.name==='omega_a_benchmark')
 assert.ok(t.annotations.readOnlyHint)
 for(const lang of ['en','cs'])for(const mode of ['models','configs']){
  assert.ok(validateInput(t,{lang,mode}))
  const r=benchmarkResult({lang,mode})
  assert.equal(r.url,'https://matrix-omega-a.slopedgate6.chatgpt.site/benchmark?lang='+lang+'&mode='+mode)
 }
 for(const v of [{mode:'bad'},{lang:'bad'},{seed:1},{id:'test'}])assert.equal(validateInput(t,v),false)
})
