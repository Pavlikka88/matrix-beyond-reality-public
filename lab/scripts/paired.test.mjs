import test from 'node:test'
import assert from 'node:assert/strict'
import {parsePairs,signTest} from '../lib/paired.mjs'

test('Reads Czech, English and quoted CSV plus tab-separated data',()=>{
  const examples=[
    '\uFEFFA;B\r\n1,25; -2,5\r\n3;4\r\n',
    'a,b\n1.25, -2.50\n3,4\n',
    '"A","B"\n"1,25","-2,50"\n"3","4"',
    'A\tB\n+1.25e0\t-25e-1\r3\t4',
    '"A";"B"\n"1,25";"-2.5"\n3;4'
  ]
  for(const s of examples)assert.deepEqual(parsePairs(s).pairs,[[1.25,-2.5],[3,4]])
  assert.deepEqual(parsePairs('Before,After\n10,11',true),{labels:['Before','After'],pairs:[[10,11]]})
  assert.deepEqual(parsePairs('"A, ""old""",New\n10,11',true).labels,['A, "old"','New'])
  assert.deepEqual(parsePairs('1,2').pairs,[[1,2]])
})
test('No silent removal of malformed values, extra columns or excess rows',()=>{
  for(const s of ['','\n ','A,B','1;2\n3,4','\t','1,',',1','"",1','1,2,3','3,2,4,2','4 ; 3 ;','"1"2;3','"1,2;4','0x10,1','1e-500,1','1e400,2','NaN,3','Inf;3','1\t2\t3','1;2\t3','1\t2\n\t3','4,5\nA,B','not a number,1','1,2\n'.repeat(501)])assert.throws(()=>parsePairs(s),RangeError)
  assert.throws(()=>parsePairs('1,2\n3,4',true),/header/)
  assert.throws(()=>parsePairs('A,B\n5,6\n\n3,abc'),e=>e.message==='number'&&e.line===4)
  assert.throws(()=>signTest([[0,1]],'invalid'))
})
test('Counts ties separately, includes zeros in descriptive median',()=>{
  const s=signTest([[3,5],[2,2],[4,4],[5,4]],'gt')
  assert.deepEqual([s.higher,s.tied,s.lower,s.n,s.median,s.p,s.decision],[1,2,1,2,0,1,'uncertain'])
  const all=signTest([[3,3],[2,2]],'lt')
  assert.equal(all.p,null)
  assert.equal(all.decision,'tied')
})
test('Doubled binomial tail with independent test cases, both directions, boundaries',()=>{
  const higher=Array(9).fill([0,2])
  const s=signTest([...higher,[100,0],[1,1]],'gt')
  assert.equal(s.p,22/1024)
  assert.equal(s.decision,'supported')
  assert.equal(s.median,2)
  assert.equal(signTest([...higher,[1,0]],'lt').decision,'opposite')
  assert.equal(signTest(higher.slice(0,5),'gt').p,.0625)
  assert.equal(signTest(higher.slice(0,6),'gt').p,.03125)
  assert.equal(signTest(higher.slice(0,5),'gt').decision,'uncertain')
  assert.equal(signTest(higher.slice(0,6),'gt').decision,'supported')
  assert.equal(signTest([[0,8],[0,6]],'gt').median,7)
  const full=Array(500).fill([1,0])
  assert.equal(signTest(full,'lt').p,2**(-499))
  assert.equal(signTest(full.map((r,i)=>i%2?r:[0,1]),'gt').p,1)
  assert.equal(signTest([[0,1],[1,0],[0,1]],'gt').p,1)
})
