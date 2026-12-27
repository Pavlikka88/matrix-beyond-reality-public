import {origin,advance,experiment} from './omega.mjs'

// A fixed starting point shared by the public browser and chat. No account data.
export const kinds=['bit','memory','noise','sigma']
export function referenceWorld(){
  const world=origin(0)
  for(let n=0;n<48;n++)advance(world)
  return world
}
export function replay(kind='bit',node=11,visual=false){
  if(!kinds.includes(kind)||!Number.isInteger(node)||node<1||node>24)throw RangeError('Choose a node from 1 to 24 and a valid experiment.')
  const w=referenceWorld()
  const frames=[]
  const capture=(a,b)=>frames.push({
    bits:a.nodes.map(n=>n.bit),
    other:b.nodes.map(n=>n.bit),
    different:a.nodes.flatMap((n,i)=>n.bit!==b.nodes[i].bit?[i+1]:[]),
    edges:a.edges.filter(e=>e.weight>=.007)
  })
  if(visual)capture(w.s,w.s)
  const target=kind==='bit'?node-1:0
  const result=experiment(w,kind,target,visual?capture:null)
  const {first,flips,mismatch,samples}=result
  const peak=Math.max(...samples.map(v=>v.delta))
  const report={model:result.version,source:'fixed example',from:result.from,kind,
    node:kind==='bit'?node:null,steps:48,firstDifference:first,differentSteps:mismatch,
    differentBits:flips,comparedBits:1152,peakDifferences:peak,
    firstPeakStep:peak?samples.find(v=>v.delta===peak).k:null,
    differencesByStep:samples.map(v=>v.delta),
    finalPhi:{baseline:result.endA,variant:result.endB},
    note:'Only subsequent bits are counted. The same random stream drives both copies. One trajectory in a computational model.'}
  return visual?{report,frames}:report
}
export function replayQuery(kind,node){
  return '?experiment='+kind+(kind==='bit'?'&node='+node:'')
}
