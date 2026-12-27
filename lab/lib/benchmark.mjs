import {initial,version} from './omega.mjs'
import {step,measure,essence} from './phi.mjs'

export const protocol='MATRIX Φ · P1.0'
const count=12, horizon=3, warmup=12, targets=4
const ids=Array.from({length:24},(_,i)=>i)
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length
export function fresh(){
 const draw=()=>crypto.getRandomValues(new Uint32Array(1))[0]
 const salt=new Set([0,423001]), cases=[]
 while(cases.length<count){
   const seed=draw()
   if(salt.has(seed))continue
   salt.add(seed)
   cases.push({seed,at:draw()%24})
 }
 return {id:'PHI-'+crypto.randomUUID().slice(0,8).toUpperCase(),cases}
}
function start(seed){
 const s=initial(seed)
 for(let k=0;k<warmup;k++)step(s)
 return s
}
function observe(s,at){
 const w=Array(24).fill(0)
 for(const {i,j,weight} of s.edges){
  if(i===at)w[j]=weight
  if(j===at)w[i]=weight
 }
 const list=ids.filter(i=>i!==at).sort((a,b)=>w[b]-w[a]||a-b).slice(0,targets)
 const bits=i=>s.buffer[i].slice(-8).join('')
 return {source:at+1,bits:bits(at),copy:+(.68+.21*Math.tanh(2000*s.memory)).toFixed(4),
  targets:list.map(i=>{
   let total=23*.00005
   for(const e of s.edges)if(e.i===i||e.j===i)total+=e.weight**3
   return {id:i+1,bits:bits(i),link:+((w[i]**3+.00005)/total).toFixed(4)}
  })}
}
export function question(batch){
 if(!/^PHI-[A-F0-9]{8}$/.test(batch.id)||!Array.isArray(batch.cases)||batch.cases.length!==count||
  batch.cases.some(c=>!c||!ids.includes(c.at)||!Number.isInteger(c.seed)||c.seed<1||c.seed>0xffffffff||c.seed===423001)||new Set(batch.cases.map(c=>c.seed)).size!==count) throw Error('series')
 const views=batch.cases.map(({seed,at})=>observe(start(seed),at))
 const lines=views.map((v,i)=>[i+1,v.source+'/'+v.bits,v.copy,...v.targets.map(t=>t.id+'/'+t.bits+'/'+t.link)].join('  '))
 const prompt=[
  protocol+' | '+batch.id+' | Blind probability forecast. No tools, code, web, outside data or follow-ups. One answer, at most 1024 output tokens.',
  '12 independent 24-node binary networks, one per row. Each has two copies with identical future random draws. Flip the last bit of the source ONLY in the second copy. At exactly step +3, what is the probability that a given target bit differs BETWEEN copies? This is not a change from its past bit.',
  'At each synchronous step, each node copies a neighbor with probability C, otherwise it uses its own history-based forecast. The selected bit has a 10% flip chance. C varies with network memory. Neighbors are sampled with weights (mutual information over 48 bits)^3 + 0.00005. Weights and forecasts are recomputed after the intervention and at every step. Only partial pre-intervention observations follow.',
  'Row format: case  sourceID/last8bits  C  then 4 targets ID/last8bits/L. Newest bit on right. L is the pre-flip probability of selecting the source, conditional on copying. Targets have the four strongest source links by mutual information before the flip, ties by ID.',
  ...lines,
  'Return ONLY a JSON object with id "'+batch.id+'" and p, a flat array of exactly 48 numeric probabilities in [0,1], in row order, four per row from left to right. Lower mean squared probability error wins.'
 ].join('\n')
 return {views,prompt}
}
export function parseReply(text,id){
 if(typeof text!=='string'||text.length>12000)return {error:'format'}
 let o
 try{o=JSON.parse(text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1'))}catch{return {error:'format'}}
 if(!o||!Array.isArray(o.p)||Object.keys(o).length!==2)return {error:'format'}
 if(o.id!==id)return {error:'id'}
 if(o.p.length!==count*targets)return {error:'length'}
 if(o.p.some(n=>!Number.isFinite(n)||n<0||n>1))return {error:'range'}
 return {p:o.p}
}
function reveal({seed,at},view){
 const a=start(seed), b=structuredClone(a)
 b.buffer[at][47]^=1
 Object.assign(b,measure(b));Object.assign(b,essence(b.r0,b.rho))
 for(let i=0;i<horizon;i++){step(a);step(b);if(a.state!==b.state)throw Error('noise')}
 const sample=s=>view.targets.map(x=>s.nodes[x.id-1].bit)
 const control=sample(a),variant=sample(b)
 return {control,variant,y:control.map((v,i)=>Number(v!==variant[i]))}
}
export function assess(batch,rows,mode){
 if(!['models','configs'].includes(mode)||!Array.isArray(rows)||rows.length<2||rows.length>6)throw Error('rows')
 const {views,prompt}=question(batch)
 const entries=rows.map(({model,config,reply})=>{
  const {p,error}=parseReply(reply,batch.id)
  if(error)throw Error(error)
  if(!model.trim()||!config.trim())throw Error('label')
  return {model:model.trim(),config:config.trim(),p}
 })
 const distinct=key=>new Set(entries.map(r=>r[key].toLowerCase())).size
 if(distinct(mode==='models'?'model':'config')!==rows.length||distinct(mode==='models'?'config':'model')!==1)throw Error('labels')
 const cases=batch.cases.map((c,i)=>({...c,observation:views[i],...reveal(c,views[i])}))
 const y=cases.flatMap(c=>c.y),changes=y.reduce((a,b)=>a+b,0)
 const score=r=>{
  const losses=y.map((v,i)=>(r.p[i]-v)**2)
  const byCase=cases.map((_,i)=>mean(losses.slice(i*targets,(i+1)*targets)))
  return {...r,byCase,brier:mean(byCase)}
 }
 const baselines=[0,.5].map(x=>score({constant:x,p:y.map(()=>x)}))
 const results=entries.map(score)
 const d=results[0].byCase.map((x,i)=>x-results[1].byCase[i])
 const diff=mean(d),radius=2.201*Math.sqrt(d.reduce((a,v)=>a+(v-diff)**2,0)/(count-1)/count)
 const decision=changes&&Math.abs(diff)>=.01&&Math.abs(diff)>radius?(diff<0?'A':'B'):'tie'
 return {protocol,engine:version,warmup,horizon,id:batch.id,mode,prompt,cases,changes,results,baselines,
  primary:{pair:'A - B',diff,ci95:[diff-radius,diff+radius],decision,rule:'Absolute paired difference >= 0.01, approximate paired t interval excludes zero and at least one change. Exploratory only.'},
  budget:'Manual, unverified. One new chat per entry, 1024 output tokens, no tools. No retries.'}
}
