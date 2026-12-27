import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assess} from '../lib/benchmark.mjs'
import {readBenchmark, maxBytes} from '../lib/benchmark-import.mjs'

const id = 'PHI-C0FFEE00'
const batch = {id, cases:Array.from({length:12},(_,i) => ({seed:3217 + i*51, at:i+2}))}
function fixture(mode,n){
  return assess(batch, Array.from({length:n},(_,i)=>({
    model:mode==='models'?'Model '+i:'Model',
    config:mode==='configs'?'Nastavení '+i:'Výchozí',
    reply:JSON.stringify({id,p:Array(48).fill(i/6)})
  })),mode)
}
const sample = fixture('models',2)
test('P1.0 exports replay in either mode, even with reordered keys',()=>{
  for (const [mode,n] of [['models',2],['configs',6]]){
    const original = fixture(mode,n)
    const raw = JSON.stringify(Object.fromEntries(Object.entries(original).reverse()))
    const loaded = readBenchmark('\uFEFF'+raw)
    assert.deepEqual(loaded.result,original)
    assert.deepEqual(loaded.batch,batch)
    assert.equal(loaded.mode,mode)
    assert.equal(loaded.common,mode==='models'?'Výchozí':'Model')
    assert.equal(loaded.rows.length,n)
    assert.deepEqual(JSON.parse(loaded.rows[1].reply).p, original.results[1].p)
  }
})
test('reject inconsistent exports instead of trusting reported results',()=>{
  for(const edit of [
    x=>{x.results[0].brier+=.05},x=>{x.primary.decision='edited'},
    x=>{x.cases[2].y[0]^=1},x=>{x.results[1].p[2]=.84},
    x=>{x.prompt+=' new'},x=>{x.baselines[0].brier+=.1},
    x=>{x.cases[1].seed=703}, x=>{x.extra={}},
  ]){
    const clone = structuredClone(sample)
    edit(clone)
    assert.throws(()=>readBenchmark(JSON.stringify(clone)),/mismatch/)
  }
})
test('reject invalid files before they replace a draft',()=>{
  for(const edit of [
    x=>{x.protocol='other'},x=>{x.engine=null},x=>{x.cases[0]=null},
    x=>{x.results[0].model='a'.repeat(301)},x=>{x.results[0]=null},
    x=>{x.results[1].p[2]=1.01},x=>{x.cases[0].seed=x.cases[1].seed},
    x=>{x.mode='wrong'},x=>{x.id='bad'},x=>{x.results[1].config='wrong'},
    x=>{x.results=[...x.results,...x.results,...x.results,...x.results]},
  ]){
    const clone = structuredClone(sample)
    edit(clone)
    assert.throws(()=>readBenchmark(JSON.stringify(clone)),/file|version/)
  }
  assert.throws(()=>readBenchmark('bad'),/file/)
  assert.throws(()=>readBenchmark('🧪'.repeat(maxBytes/3)),/size/)
})
test('optional legacy note is preserved as text only and never bypasses scoring',()=>{
 const r={...sample,note:'Independent pilot annotation'}
 assert.deepEqual(readBenchmark(JSON.stringify(r)).result,r)
 assert.throws(()=>readBenchmark(JSON.stringify({...r,note:{}})),/file/)
 assert.throws(()=>readBenchmark(JSON.stringify({...r,changes:99})),/mismatch/)
})
