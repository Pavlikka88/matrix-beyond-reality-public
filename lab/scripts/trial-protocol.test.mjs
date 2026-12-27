import {test} from 'node:test'
import assert from 'node:assert/strict'
import {normalize,trial,summarize} from '../lib/trials.mjs'
import {defaults,presets,parseInput,fromURL,linkFor,asCsv,validateFile,matches} from '../lib/trial-protocol.mjs'
test('hypothesis URLs preserve numeric plan, exclude notes and result',()=>{
 for(const a of Object.values(presets)){
   const p={...defaults,...a}
   const url=linkFor({...p,hypothesis:'PRIVATE',note:'PRIVATE',rows:[1,2]},'cs')
   assert(!url.includes('PRIVATE'))
   assert.deepEqual(fromURL(new URL(url,'https://test.invalid').search),normalize(p))
   assert.deepEqual(fromURL('?kind='+a.kind),normalize(p))
 }
 assert.equal(parseInput({...defaults,threshold:'2,35'}).threshold,2.35)
 for(const x of ['','-1','1+2','100','NaN','<a>'])assert.throws(()=>parseInput({...defaults,threshold:x}))
 for(const q of ['?v=H2.0','?kind=unknown','?steps=999','?n=0','?seed=0','?node=-1'])assert.throws(()=>fromURL(q))
})
test('real H1.0 report, alternate results and invalid formats',()=>{
 const p={...defaults,n:8},r=summarize(p,Array.from({length:p.n},(_,i)=>trial(p,i)))
 const file=JSON.parse(JSON.stringify({...r,hypothesis:'a'}))
 assert.deepEqual(validateFile(file),normalize(p));assert.ok(matches(r,file))
 file.rows[0].samples[0].delta++;assert.ok(!matches(r,file))
 for(const wrong of [{plan:{...p,n:500}},{hypothesis:'x'.repeat(401)},{protocol:'P1.0'},{engine:null},{rows:[]}]){
   assert.throws(()=>validateFile({...file,...wrong}))
 }
 assert.equal(asCsv(r).trim().split('\n').length,p.n*p.steps+1)
})
