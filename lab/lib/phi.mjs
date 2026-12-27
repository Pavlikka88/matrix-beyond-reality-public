// MATRIX Φ • discrete interpretation 0.1. No coordinates, observers, or layer labels.
const N=24,W=48,MAX=4294967295,MODES=['feedback','noMemory','shuffle']
const range=n=>Array.from({length:n},(_,i)=>i)
const sum=a=>a.reduce((s,x)=>s+x,0)
const finite=Number.isFinite, integer=Number.isSafeInteger
function rnd(s) {
  let x=s.state
  x^=x<<13;x^=x>>>17;x^=x<<5
  return (s.state=x>>>0)/4294967296
}
export function mi(a,b) {
  const cells=[0,0,0,0], n=a.length
  if(!n||n!==b.length)throw Error('Nesouhlasí počet měření')
  for(let k=0;k<n;k++)cells[2*a[k]+b[k]]++
  let v=0
  for(let k=0;k<4;k++){
    const c=cells[k],r=k&2,h=k&1
    if(c)v+=c*Math.log2(n*c/((cells[r]+cells[r+1])*(cells[h]+cells[h+2])))/n
  }
  return Math.min(1,Math.max(0,v))
}
// A nested predictor asks whether the last predictor will be mistaken.
// The extra levels are retained only while error histories are informative.
export function selfModel(a){
  let d=1,bit=a.at(-1),q=a
  while(d<5){
    const e=q.slice(1).map((b,k)=>b^q[k])
    if(mi(e.slice(1),e.slice(0,-1))<.10)break
    bit^=e.at(-1);q=e;d++
  }
  return {depth:d,bit}
}
export function partition(edges,cut=.10){
  const g=range(N)
  for(const {i,j,weight} of edges)if(weight>=cut&&g[i]!==g[j]){
    const a=Math.min(g[i],g[j]),b=Math.max(g[i],g[j])
    for(let k=0;k<N;k++)if(g[k]===b)g[k]=a
  }
  const ids=[...new Set(g)]
  return g.map(i=>ids.indexOf(i))
}
export function measure(s) {
  const m=s.buffer.map(selfModel),edges=[],raws=[]
  for(let i=0;i<N;i++)for(let j=i+1;j<N;j++){
    const weight=mi(s.buffer[i],s.buffer[j]);raws.push(weight)
    if(weight>0)edges.push({i,j,weight})
  }
  const groups=partition(edges), components=Math.max(...groups)+1
  const raw=sum(raws)
  return {nodes:m.map(({depth,bit},id)=>({id,depth,bit:s.buffer[id].at(-1),forecast:bit,group:groups[id]})),
    edges,raw,phi:raw/raws.length,depth:sum(m.map(v=>v.depth))/N,
    rho:Math.sqrt(sum(raws.map(x=>x*x))/raws.length),components,
    largest:Math.max(...groups.map(a=>groups.filter(b=>a===b).length))}
}
export function processRate(phi0,d0,phi,d){
  return phi0>0&&d0>0?(phi-phi0)/phi0*((d-d0)/d0)+0:null
}
export function remember(m,phi,omega,lambda){
  if(m===null||omega===null)return null
  return Math.exp(-lambda)*m+phi*omega*(lambda===0?1:-Math.expm1(-lambda)/lambda)
}
const tags=['resonance','gamma','pi','psi','theta']
// Numerator is a squared product. Preserve sign of odd denominators and
// magnitudes even when their materialization would underflow binary64.
export function diagnostics(phi,omega,memory){
  let xs=[phi,omega,memory].map(v=>v===null?null:({s:Math.sign(v),l:v===0?-Infinity:Math.log(Math.abs(v))}))
  const result={log10:{},sign:{}}
  for(const key of tags){
    const n=xs.length,power=n===3?2:n
    let x=null
    if(xs.every(Boolean)){
      const peak=Math.max(...xs.map(z=>z.l))
      if(finite(peak)){
        const den=sum(xs.map(z=>(power%2?z.s:1)*Math.exp(power*(z.l-peak))))
        if(den!==0) x={s:xs.some(z=>!z.s)?0:Math.sign(den),l:2*sum(xs.map(z=>z.l))-power*peak-Math.log(Math.abs(den))}
      }
    }
    const a=x&&Math.exp(x.l)
    result[key]=x?.s===0?0:(!a||!finite(a)?null:x.s*a)
    result.log10[key]=x&&finite(x.l)?x.l/Math.LN10:null
    result.sign[key]=x?.s??null
    xs.push(x)
  }
  return result
}
export function essence(r0,r){
  return {sigma:(r*r-r0*r0)/2,sigmaLog:r0>0&&r>0?Math.log(r/r0):null}
}
function record(s){
  const {t,phi,memory,components,omega}=s
  s.history.push({t,phi,memory,components,omega})
  if(s.history.length>240)s.history.shift()
}
export function create({seed=423001,mode='feedback',decay=.03}={}){
  if(!integer(seed)||seed<1||seed>MAX||!MODES.includes(mode)||!finite(decay)||decay<0||decay>1)throw Error('Neplatné parametry')
  const s={version:1,t:0,seed,state:seed,mode,decay,history:[],negativeOmega:0,stable:1,defined:false,memory:0,iota:0,omega:null}
  s.buffer=range(N).map(()=>range(W).map(()=>Number(rnd(s)<.5)))
  Object.assign(s,measure(s))
  s.r0=s.rho
  Object.assign(s,diagnostics(s.phi,null,0),essence(s.r0,s.rho))
  record(s);return s
}
export function step(s){
  const w=range(N).map(()=>range(N).map(()=>0))
  for(const e of s.edges)w[e.i][e.j]=w[e.j][e.i]=e.weight**3
  const feedback=s.mode==='feedback'?Math.tanh(2000*(s.memory??0)):0
  // One weighted interaction per node, synchronous. Equal RNG draws in controls.
  const bits=s.nodes.map(({id,forecast})=>{
    const row=w[id].map((v,i)=>i===id?0:v+.00005)
    let u=rnd(s)*sum(row),j=0
    while(j<N-1&&u>=row[j]){u-=row[j];j++}
    const use=rnd(s)<.68+.21*feedback,noise=rnd(s),fresh=Number(rnd(s)<.5)
    return s.mode==='shuffle'?fresh:((use?s.nodes[j].bit:forecast)^Number(noise<.10))
  })
  for(let i=0;i<N;i++){s.buffer[i].shift();s.buffer[i].push(bits[i])}
  const a=measure(s),om=processRate(s.phi,s.depth,a.phi,a.depth)
  const memory=remember(s.memory,a.phi,om,s.decay)
  const diag=diagnostics(a.phi,om,memory),sig=essence(s.r0,a.rho)
  const stable=a.nodes.every((v,i)=>v.group===s.nodes[i].group)?s.stable+1:1
  // For a subnormal Θ smaller than 2⁻¹⁰⁷⁴ its correction cannot change 1 in binary64.
  const target=diag.theta===null?(diag.log10.theta!==null&&diag.log10.theta< -323?1:null):1+diag.theta*sig.sigma*a.rho
  const iota=target===null||s.iota===null?null:target+(s.iota-target)*Math.exp(-1)
  Object.assign(s,a,diag,sig,{t:s.t+1,negativeOmega:s.negativeOmega+Number(om!==null&&om<0),
    defined:om!==null,omega:om,memory,iota,stable})
  record(s);return s
}
export function view(s){
  const {state,buffer,r0,...data}=s
  return structuredClone(data)
}
export function restore(o){
  const bad=()=>{throw Error('Neplatný nebo nekonzistentní snímek MATRIX Φ')}
  if(!o||o.version!==1||!integer(o.t)||o.t<0||o.t>Number.MAX_SAFE_INTEGER-1||!integer(o.state)||o.state<1||o.state>MAX)bad()
  const s=create({seed:o.seed,mode:o.mode,decay:o.decay})
  if(!Object.keys(s).every(k=>Object.hasOwn(o,k))||Object.keys(s).length!==Object.keys(o).length)bad()
  if(!Array.isArray(o.buffer)||o.buffer.length!==N||o.buffer.some(a=>!Array.isArray(a)||a.length!==W||a.some(b=>b!==0&&b!==1)))bad()
  const optional=x=>x===null||finite(x)
  if(!integer(o.stable)||o.stable<1||o.stable>o.t+1||!integer(o.negativeOmega)||o.negativeOmega<0||o.negativeOmega>o.t||
    !optional(o.memory)||!optional(o.iota)||!optional(o.omega)||o.defined!==(o.omega!==null))bad()
  if(!Array.isArray(o.history)||o.history.length!==Math.min(o.t+1,240))bad()
  const history=o.history.map(({t,phi,components,memory,omega},k)=>{
    if(t!==o.t-o.history.length+k+1||!finite(phi)||phi<0||phi>1||!integer(components)||components<1||components>N||!optional(memory)||!optional(omega))bad()
    return {t,phi,components,memory,omega}
  })
  const almost=(a,b)=>a===b||finite(a)&&finite(b)&&Math.abs(a-b)<=1e-12*Math.max(Math.abs(a),Math.abs(b))
  if(history.some((h,i)=>i>0&&!almost(h.memory,remember(history[i-1].memory,h.phi,h.omega,o.decay))))bad()
  for(const k of Object.keys(history.at(-1)))if(o[k]!==history.at(-1)[k])bad()
  const {t,state,stable,negativeOmega,defined,memory,iota,omega,buffer}=o
  Object.assign(s,{r0:o.r0,t,state,stable,negativeOmega,defined,memory,iota,omega,history,buffer:buffer.map(a=>a.slice())})
  Object.assign(s,measure(s))
  Object.assign(s,diagnostics(s.phi,omega,memory),essence(s.r0,s.rho))
  function compare(a,b){
    if(a&&typeof a==='object'){
      if(!b||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b)||Object.keys(a).length!==Object.keys(b).length)bad()
      for(const k of Object.keys(a))compare(a[k],b[k])
    }else if(!almost(a,b))bad()
  }
  compare(s,o);return s
}
