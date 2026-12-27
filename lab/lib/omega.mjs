import {create,measure,step,restore,diagnostics,essence,mi} from './phi.mjs'
export const version='Ω-A / 1.0.0', dt=60000, maxBatch=64
const ids=Array.from({length:24},(_,i)=>i), mean=a=>a.reduce((x,y)=>x+y,0)/a.length
const same=(a,b)=>Math.abs(a-b)<2e-12
const requireOk=(v,label)=>{if(!v)throw Error('Nesoulad • '+label)}
export function initial(seed=423001){
 const s=create({seed,decay:.03,mode:'feedback'})
 // Four prescribed starting histories. Each remaining member has independent flips.
 const raw=s.buffer.map(a=>a.slice())
 let z=72997
 s.buffer=ids.map(i=>raw[6*Math.floor(i/6)].map(bit=>{
  z=(Math.imul(z,1664525)+1013904223)>>>0
  return bit^Number(i%6!==0&&z/4294967296<.15)
 }))
 const m=measure(s)
 Object.assign(s,m)
 s.r0=s.rho
 Object.assign(s,diagnostics(s.phi,null,0),essence(s.r0,s.rho))
 Object.assign(s.history[0],{phi:s.phi,components:s.components})
 return Object.assign(s,{...m,buffer:s.buffer})
}
const baseScore=()=>({n:0,loss:0,repeat:0,adaptive:0,majority:0,belief:0,
 lastChange:0,events:0,calibration:Array.from({length:5},()=>[0,0]),prior:Array(24).fill(.25)})
// Residual δ = ΙΩΤΑ − (1−exp(−t)), computed with signed base-10 logarithms.
export function accumulate(last,s){
 if(last===null||s.sign.theta===null)return null
 const v=s.sign.theta*Math.sign(s.sigma)
 const x=last.sign?last.log-1/Math.LN10:-Infinity
 const y=v?s.log10.theta+Math.log10(Math.abs(s.sigma)*s.rho*(1-Math.exp(-1))):-Infinity
 const m=Math.max(x,y)
 if(m===-Infinity)return {sign:0,log:null}
 const u=last.sign*10**(x-m)+v*10**(y-m)
 return u?{sign:Math.sign(u),log:m+Math.log10(Math.abs(u))}:{sign:0,log:null}
}
export function origin(now){
 const s=initial()
 return {version,s,score:baseScore(),since:now,next:now+dt,running:true,correction:{sign:0,log:null},small:0,zero:0,changes:0}
}
export const summary=w=>({t:w.s.t,phi:w.s.phi,depth:w.s.depth,memory:w.s.memory,omega:w.s.omega,components:w.s.components,active:w.s.edges.filter(e=>e.weight>=.10).length,changes:w.changes,flips:w.score.events,loss:w.score.loss,repeat:w.score.repeat,n:w.score.n,adaptive:w.score.adaptive,majority:w.score.majority})
export function validate(w){
 const s=w.s
 requireOk(same(s.r0,0.1646339221916574)&&w.correction!==null&&(!w.correction.sign||Number.isFinite(w.correction.log)),'rozlišení Θ')
 requireOk(w.version===version && s.seed===423001 && s.mode==='feedback'&&s.decay===.03,'identita')
 requireOk(Number.isSafeInteger(w.next)&&Number.isSafeInteger(w.since)&&typeof w.running==='boolean','hodiny')
 requireOk(w.score.n===24*s.t&&w.score.events>=0&&w.score.events<=w.score.n&&w.score.prior.length===24&&w.score.prior.every(x=>x>=0&&x<=1),'počty měření')
 requireOk(s.nodes.length===24&&s.buffer.every(a=>a.length===48)&&s.phi>0&&s.phi<=1&&s.depth>=1&&s.depth<=5&&Number.isFinite(s.memory)&&(!s.t||Number.isFinite(s.omega)),'stav')
 requireOk(s.edges.every(e=>e.i<e.j&&e.weight>0&&e.weight<=1)&&same(s.edges.reduce((a,e)=>a+e.weight,0)/276,s.phi),'vazby')
 requireOk(s.rho>0&&same(s.sigma,s.r0*s.r0*Math.expm1(2*s.sigmaLog)/2),'převod Σ a L')
 requireOk(s.history.at(-1).t===s.t && s.history.every((r,i,h)=>i===0||r.t===h[i-1].t+1),'časová řada')
 return true
}
export function verify(w){validate(w);restore(w.s);return true}
export function advance(w){
 const s=w.s,c=w.score
 // Register all forecasts before taking a step. No shadow estimate is fed into the world.
 const before=s.nodes, ph=s.phi, d=s.depth, mem=s.memory
 const maj=before.map(v=>Number(before.filter(o=>o.id!==v.id&&o.bit).length>=12))
 const forecasts=before.map(v=>({p:v.forecast,r:v.bit,a:v.forecast?1-c.prior[v.id]:c.prior[v.id]}))
 step(s)
 w.correction=accumulate(w.correction,s)
 if(s.theta===null&&s.log10.theta!==null)w.small++
 if(s.omega===0)w.zero++
 let flips=0
 for(const {id,bit} of s.nodes){
  const {p,r,a}=forecasts[id],err=Number(p!==bit)
  flips+=Number(r!==bit);c.n++;c.loss+=err;c.repeat+=Number(bit!==r)
  c.adaptive+=(a-bit)**2;c.majority+=Number(bit!==maj[id])
  c.belief+=c.prior[id]
  const bin=c.calibration[Math.min(4,Math.floor(5*c.prior[id]))]
  bin[0]++;bin[1]+=err
  c.prior[id]=.95*c.prior[id]+.05*err
 }
 w.changes=flips;c.events+=flips;if(flips)c.lastChange=s.t
 requireOk(s.omega!==null&&same(s.omega,(s.phi/ph-1)*(s.depth/d-1)),'proces Ω')
 requireOk(s.memory!==null&&same(s.memory,mem*Math.exp(-.03)+s.phi*s.omega*(1-Math.exp(-.03))/.03),'bilance M')
 validate(w)
}
export function transition(w,op,now){
 verify(w)
 const t=w.s.t
 if(op==='tick'||op==='pause'){
  if(!w.running)return 0
  const n=Math.max(0,Math.floor((now-w.next)/dt)+1)
  if(op==='pause'&&n>maxBatch)throw Error('Nejdřív dokonči dopočet')
  for(let i=0;i<Math.min(n,maxBatch);i++){advance(w);w.next+=dt}
  if(op==='pause')w.running=false
 }else if(op==='resume'&&!w.running){w.running=true;w.next=now+dt}
 else if(op==='step'&&!w.running)advance(w)
 else throw Error('Tento přechod není povolen')
 verify(w)
 return w.s.t-t
}
export function audit(w){
 const s=w.s
 verify(w)
 const h=s.history
 const pair=s.edges.reduce((a,e)=>e.weight>(a?.weight??0)?e:a,null)
 const unrep=['resonance','gamma','pi','psi','theta'].filter(key=>s[key]===null&&s.sign[key]!==null&&s.log10[key]!==null)
 const missing=['resonance','gamma','pi','psi','theta','iota'].filter(key=>s[key]===null&&!unrep.includes(key))
 return {version,round:s.t,history:h.length,measurements:w.score.n,unchanged:s.t-w.score.lastChange,
  balance:true,maxPair:pair,unrep,missing,flags:['Ρ je náhradní míra','Σ a L mají odlišný význam','R není průkaz dosažené úrovně'],last:summary(w)}
}
export function experiment(w,kind='memory',at=0,onSample=null){
 verify(w)
 const s=w.s
 if(!['memory','bit','noise','sigma'].includes(kind)||!ids.includes(at))throw Error('Neznámá zkouška')
 // No write or random draw in the source universe.
 const a=structuredClone(s),b=structuredClone(s)
 if(kind==='memory')b.mode='noMemory'
 if(kind==='noise')b.mode='shuffle'
 if(kind==='bit'){
  b.buffer[at][47]^=1
  Object.assign(b,measure(b));Object.assign(b,essence(b.r0,b.rho))
 }
 if(kind==='sigma'){
  b.sigma+=1;b.sigmaLog-=1;b.iota+=.5
 }
 const samples=[]
 let first=null, flips=0, mismatch=0, maxDelta=0
 for(let k=1;k<=48;k++){
  step(a);step(b);requireOk(a.state===b.state,'společný zdroj šumu')
  const delta=a.nodes.filter((v,j)=>v.bit!==b.nodes[j].bit).length
  if(delta&&first===null)first=k
  flips+=delta;mismatch+=Number(delta>0)
  maxDelta=Math.max(maxDelta,Math.abs(a.phi-b.phi))
  if(onSample)onSample(a,b)
  samples.push({k,delta,a:a.phi,b:b.phi})
 }
 return {version,from:s.t,kind,at,steps:48,first,flips,mismatch,maxDelta,samples,meanA:mean(samples.map(x=>x.a)),meanB:mean(samples.map(x=>x.b)),endA:a.phi,endB:b.phi,passed:kind==='sigma'?flips===0&&maxDelta===0:null}
}
export function summaryLevels(w){
 const s=w.s,c=w.score, n=c.n
 const pct=x=>n?(100*x/n).toFixed(2).replace('.',',')+' %':'čeká na krok'
 return [
 'Historie 24 uzlů po 48 bitech. Od počátku nastalo '+c.events+' přepnutí.',
 'Pravděpodobnost převzetí informace od souseda podle paměti je '+(100*(.68+.21*Math.tanh(2000*s.memory))).toFixed(2).replace('.',',')+' %. Regulace cíle není součástí tohoto přechodu.',
 'Prediktor se podle vlastních chyb zanořuje do hloubky 1 až 5. Aktuální průměr je '+s.depth.toFixed(3).replace('.',',')+'.',
 'Průměr očekávaných chyb před krokem je '+pct(c.belief)+'. Skutečná chybovost je '+pct(c.loss)+'.',
 'Brierova chyba při průběžném odhadu omylu je '+(n?(c.adaptive/n).toPrecision(4):'zatím neznámá')+'. Bez úpravy je '+(n?(c.loss/n).toPrecision(4):'zatím neznámá')+'.',
 'Otevřeno. Bez testovací podmínky nelze přechod vyhodnotit.',
 'Odhad většiny ostatních 23 uzlů má chybu '+pct(c.majority)+'. Chyba prostého opakování je '+pct(c.repeat)+'.',
 'Odhad omylu se mění s vahou 0,05 za krok. Volbu samotné váhy model neupravuje.',
 'Síť drží konečnou historii a paměť M. Obě jsou modelové konstrukce.',
 'Při hranici 0,10 bitu existuje '+s.components+' komponent. K ani Φnet z tohoto počtu neplynou.',
 'Dotazy Teri probíhají mimo evoluci světa. Přítomnost rozhraní není výsledek testu komunikace.',
 'V části Zkoušky lze obrátit poslední bit jednoho uzlu a ověřit dopad ve dvojici kopií.',
 'Jde o pojem z předlohy. Model mu nepřiřazuje stav ani důkaz dosažení.'
 ]
}