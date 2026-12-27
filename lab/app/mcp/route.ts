import {json,read,events,info} from '../../lib/store'
import {laws,lawSources} from '../../lib/laws.mjs'
import {levels,levelSources} from '../../lib/levels.mjs'
import {experiment} from '../../lib/omega.mjs'
import {tools,validInput,publicResult,benchmarkResult} from '../../lib/matrix-tools.mjs'
import {isOwner} from '../../lib/access'
export const dynamic='force-dynamic'

export async function POST(req:Request){
 let id:unknown=null
 const send=(result:unknown)=>json({jsonrpc:'2.0',id,result})
 const fail=(code:number,message:string)=>json({jsonrpc:'2.0',id,error:{code,message}})
 const output=(data:unknown)=>send({content:[{type:'text',text:JSON.stringify(data)}]})
 const error=(text:string)=>send({isError:true,content:[{type:'text',text}]})
 try{
  const m=await req.json() as any
  id=m.id??null
  if(m.method==='server/discover')return send({supportedVersions:['2026-07-28'],capabilities:{tools:{}}})
  if(m.method==='initialize')return send({protocolVersion:m.params?.protocolVersion||'2025-11-25',serverInfo:{name:'MATRIX Φ',version:'1.3.0'},capabilities:{tools:{}}})
  if(m.method==='ping')return send({})
  if(m.method==='notifications/initialized')return new Response(null,{status:202})
  if(m.method==='tools/list')return send({tools})
  if(m.method!=='tools/call')return fail(-32601,'Unknown method')
  const name=m.params?.name,args=m.params?.arguments??{}
  const tool=tools.find(t=>t.name===name)
  if(!tool)return fail(-32602,'Unknown tool')
  if(!validInput(tool,args))return error('Check the experiment name, node (1–24) or revision. Extra parameters are not accepted.')
  if(name==='omega_a_replay')return output(publicResult(args))
  if(name==='omega_a_benchmark')return output(benchmarkResult(args))
  const owner=isOwner(req)
  if(name==='omega_a_laws')return output(owner?{laws,levels,lawSources,levelSources}:{laws,levels})
  if(!owner)return error('This saved world is restricted to its owner. The fixed example is available through omega_a_replay.')
  const q=await read()
  if(!q)return error('No saved world is available.')
  const {s}=q.w
  if(name==='omega_a_state')return output(info(q))
  if(name==='omega_a_history')return output({rev:q.rev,last:s.t,history:s.history,events:await events(Math.min(q.rev,args.until??q.rev),40)})
  if(name==='omega_a_network')return output({t:s.t,indexBase:0,nodes:s.nodes,buffer:s.buffer,edges:s.edges})
  return output(experiment(q.w,args.kind??'memory',(args.node??1)-1))
 }catch{return error('Unable to verify this request or snapshot. No data was changed.')}
}
