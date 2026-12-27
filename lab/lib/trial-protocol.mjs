import {normalize,protocol} from './trials.mjs'
import {version} from './omega.mjs'

export const defaults={kind:'bit',seed:423001,node:11,n:16,steps:24,metric:'bits',threshold:10,direction:'gt'}
export const presets={
 bit:{kind:'bit',metric:'bits',threshold:10,direction:'gt'},
 memory:{kind:'memory',metric:'phi',threshold:0,direction:'lt'},
 noise:{kind:'noise',metric:'bits',threshold:40,direction:'gt'},
 sigma:{kind:'sigma',metric:'bits',threshold:1,direction:'lt'}
}
export function numeric(x){
 if(typeof x==='number')return x
 const s=typeof x==='string'?x.trim().replace(',','.'):''
 return /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)?Number(s):NaN
}
export function parseInput(p){
 const plan=normalize({...p,node:numeric(p.node),steps:numeric(p.steps),n:numeric(p.n),seed:numeric(p.seed),threshold:numeric(p.threshold)})
 if(plan.direction==='gt'&&plan.threshold===(plan.metric==='bits'?100:1)||plan.direction==='lt'&&plan.threshold===(plan.metric==='bits'?0:-1))throw RangeError('impossible')
 return plan
}
export function fromURL(search){
 const q=new URLSearchParams(search)
 if(q.has('v')&&q.get('v')!=='H1.0')throw Error('version')
 const p={...defaults}
 if(Object.hasOwn(presets,q.get('kind')))Object.assign(p,presets[q.get('kind')])
 for(const key of Object.keys(p))if(q.has(key))p[key]=q.get(key)
 return parseInput(p)
}
export function linkFor(plan,lang){
 return '/experiments?'+new URLSearchParams({lang:lang==='cs'?'cs':'en',v:'H1.0',...parseInput(plan)}).toString()
}
export function validateFile(value){
 if(!value||value.protocol!==protocol||value.engine!==version||typeof value.plan!=='object'||!value.plan||!Array.isArray(value.rows))throw Error('version')
 const plan=normalize(value.plan)
 if(value.rows.length!==plan.n||typeof value.hypothesis!=='string'||value.hypothesis.length>400)throw Error('file')
 return parseInput(plan)
}
export function matches(report,input){
 const same=(a,b)=>{
  if(typeof a==='number')return typeof b==='number'&&Number.isFinite(b)&&Math.abs(a-b)<1e-12
  if(Array.isArray(a))return Array.isArray(b)&&b.length===a.length&&a.every((v,i)=>same(v,b[i]))
  if(a&&typeof a==='object')return !!b&&typeof b==='object'&&!Array.isArray(b)&&Object.keys(a).every(k=>same(a[k],b[k]))
  return a===b
 }
 return ['protocol','engine','warmup','plan','seeds','rows','n','mean','sd','ci95','decision','allIdentical','controlPassed','series'].every(k=>same(report[k],input[k]))
}
export function asCsv(result){
 const lines=['pair,seed,step,different_bits,bits_percent,phi_A,phi_B,phi_B_minus_A']
 for(const r of result.rows)for(const t of r.samples)lines.push([r.index+1,r.seed,t.k,t.delta,t.bits,t.a,t.b,t.phi].join(','))
 return lines.join('\r\n')+'\r\n'
}
