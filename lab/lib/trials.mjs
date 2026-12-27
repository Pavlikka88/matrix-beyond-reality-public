// MATRIX Φ H1.0. All state belongs to this run. No stored world, network, or clock.
import {initial,version} from './omega.mjs'
import {step,measure,essence} from './phi.mjs'

export const protocol='MATRIX Φ · H1.0'
export const warmup=12
const nodes=24
// Student quantiles at 0.975 for df = n - 1. The unit of analysis is a pair.
const critical={8:2.364624251593,16:2.131449545559,32:2.039513446396}
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length
const valid=(condition,key)=>{if(!condition)throw new RangeError(key)}
const within=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max

export function normalize(input){
 valid(input&&typeof input==='object'&&!Array.isArray(input),'plan')
 const {seed,kind,node,steps,n,metric,direction,threshold}=input
 valid(Number.isInteger(seed)&&within(seed,1,2147483647),'seed')
 valid(['bit','memory','noise','sigma'].includes(kind),'kind')
 valid(Number.isInteger(node)&&within(node,1,nodes),'node')
 valid([12,24,48].includes(steps),'steps')
 valid([8,16,32].includes(n),'n')
 valid(['bits','phi'].includes(metric),'metric')
 valid(['gt','lt'].includes(direction),'direction')
 valid(metric==='bits'?within(threshold,0,100):within(threshold,-1,1),'threshold')
 return {seed,kind,node,steps,n,metric,direction,threshold}
}

// Preserve the first seed, then scramble a counter so adjacent starts do not
// simply advance the model's xorshift stream by a few draws. Skip zero and repeats.
function starts({seed,n}){
 const seen=new Set([seed])
 for(let i=1;seen.size<n;i++){
  let x=(seed+Math.imul(i,0x9e3779b9))>>>0
  x=Math.imul(x^(x>>>16),0x85ebca6b)
  x=Math.imul(x^(x>>>13),0xc2b2ae35)
  x=(x^(x>>>16))>>>0
  if(x)seen.add(x)
 }
 return [...seen]
}

function describe(plan,index,seed,samples){
 const differentBits=samples.reduce((s,v)=>s+v.delta,0)
 const bits=100*differentBits/(nodes*plan.steps)
 const phi=mean(samples.map(v=>v.phi))
 return {
  index,seed,differentBits,firstDifference:samples.find(v=>v.delta>0)?.k??null,
  meanA:mean(samples.map(v=>v.a)),meanB:mean(samples.map(v=>v.b)),
  bits,phi,value:plan.metric==='bits'?bits:phi,samples
 }
}

export function trial(input,index){
 const plan=normalize(input)
 valid(Number.isInteger(index)&&within(index,0,plan.n-1),'index')
 const seed=starts(plan)[index]
 const a=initial(seed)
 for(let i=0;i<warmup;i++)step(a)
 const b=structuredClone(a)
 // Same interventions as omega.experiment, applied once to B after warm-up.
 if(plan.kind==='bit'){
  b.buffer[plan.node-1][47]^=1
  Object.assign(b,measure(b))
  Object.assign(b,essence(b.r0,b.rho))
 }else if(plan.kind==='memory')b.mode='noMemory'
 else if(plan.kind==='noise')b.mode='shuffle'
 else{b.sigma+=1;b.sigmaLog-=1;b.iota+=.5}

 const samples=[]
 for(let k=1;k<=plan.steps;k++){
  step(a);step(b)
  valid(a.state===b.state,'rng')
  const delta=a.nodes.reduce((d,v,j)=>d+Number(v.bit!==b.nodes[j].bit),0)
  samples.push({k,delta,a:a.phi,b:b.phi,bits:100*delta/nodes,phi:b.phi-a.phi})
 }
 return describe(plan,index,seed,samples)
}

// Validate the complete series, preserving order and deriving all statistics
// from the underlying measurements. To check a file's provenance, rerun the plan.
export function summarize(input,observations){
 const plan=normalize(input)
 const {n,metric,direction,threshold,steps}=plan
 valid(Array.isArray(observations)&&observations.length===n,'rows')
 const seeds=starts(plan)
 const rows=seeds.map((seed,i)=>{
  const row=observations[i]
  valid(row?.index===i&&row.seed===seed,'order')
  valid(Array.isArray(row.samples)&&row.samples.length===steps,'steps')
  const samples=Array.from(row.samples,(s,j)=>{
   valid(s?.k===j+1&&Number.isInteger(s.delta)&&within(s.delta,0,nodes)&&
    within(s.a,0,1)&&within(s.b,0,1)&&s.phi===s.b-s.a&&s.bits===100*s.delta/nodes,'sample')
   return {k:s.k,delta:s.delta,a:s.a,b:s.b,bits:s.bits,phi:s.phi}
  })
  const checked=describe(plan,i,seed,samples)
  for(const key of ['differentBits','firstDifference','meanA','meanB','bits','phi','value'])
   valid(checked[key]===row[key],'row')
  return checked
 })
 const series=Array.from({length:steps},(_,j)=>{
  const values=rows.map(r=>r.samples[j])
  const avg=key=>mean(values.map(s=>s[key]))
  return {k:j+1,bits:avg('bits'),phi:avg('phi'),a:avg('a'),b:avg('b'),value:avg(metric)}
 })
 const allIdentical=rows.every(r=>r.samples.every(s=>s.delta===0&&s.phi===0))
 const controlPassed=plan.kind==='sigma'?allIdentical:null
 const v=rows.map(r=>r.value)
 const constant=v.every(y=>y===v[0])
 const center=constant?v[0]:mean(v)
 const sd=Math.sqrt(v.reduce((s,y)=>s+(y-center)**2,0)/(n-1))
 const halfWidth=critical[n]*sd/Math.sqrt(n)
 const ci95=halfWidth>0?[center-halfWidth,center+halfWidth]:null
 let decision='uncertain'
 if(ci95&&controlPassed!==false){
  const side=ci95[0]>threshold?'gt':ci95[1]<threshold?'lt':null
  if(side)decision=side===direction?'supported':'opposite'
 }
 return {
  protocol,engine:version,warmup,plan,seeds,rows,n,mean:center,sd,ci95,decision,allIdentical,controlPassed,series,
  method:'A and B use identical draws within each pair. A follows the original rules. Apply the intervention to B after 12 warm-up steps. Exclude the intervention instant. Per pair, bits = 100 × differing node-steps / (24 × steps), phi = time mean of Φ(B) minus Φ(A). Φ is mean mutual information over 276 node pairs. Compare the untruncated two-sided 95% Student interval for the mean across starts with the threshold. No decision at zero variance or if the diagnostic control fails.',
  limits:'Distinct pseudorandom starts share the model and initial perturbation pattern. Intervals assume approximately independent pair summaries and are exploratory, especially for small samples or skewed outcomes. No correction for repeated tests or selection. Identical means all observed bits and Φ matched at every measured step. The sigma control changes diagnostics only. A simulation does not establish a physical law.'
 }
}
