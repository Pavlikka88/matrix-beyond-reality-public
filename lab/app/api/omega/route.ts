import {json,read,render,update,events} from '../../../lib/store'
import {experiment} from '../../../lib/omega.mjs'
import {accessStatus} from '../../../lib/access'
export const dynamic='force-dynamic'

function denied(req:Request){
 const status=accessStatus(req)
 if(status===401)return json({error:'Pro přístup k uloženému světu se přihlas.'},401)
 if(status!==200)return json({error:'K uloženému světu má přístup jen vlastník.'},403)
 return null
}

export async function GET(req:Request){
 const rejection=denied(req)
 if(rejection)return rejection
 try{
  const q=await read(),p=new URL(req.url).searchParams
  if(q&&p.has('events')){
   const r=Number(p.get('events'))
   if(!Number.isSafeInteger(r)||r<=0)return json({error:'Neplatná revize.'},400)
   return json(await events(Math.min(q.rev,r),80))
  }
  if(q&&p.has('test')){
   const kind=p.get('test')!,at=Number(p.get('at')||0)
   if(Number(p.get('rev'))!==q.rev)return json({error:'Stav se posunul. Opakuj pokus.'},409)
   return json(experiment(q.w,kind,at))
  }
  return json(await render(q))
 }catch{return json({error:'Snímek nebo zkouška neprošly kontrolou.'},422)}
}
export async function POST(req:Request){
 const rejection=denied(req)
 if(rejection)return rejection
 if(req.headers.get('x-omega')!=='1'||req.headers.get('sec-fetch-site')==='cross-site'||!req.headers.get('content-type')?.includes('application/json'))return json({error:'Přístup odepřen.'},403)
 try{
  const {op,expected}=await req.json() as {op:string,expected?:number}
  if(!['init','tick','pause','resume','step'].includes(op))return json({error:'Neznámý příkaz.'},400)
  return await update(op,expected)
 }catch(e){return json({error:e instanceof Error&&/^(Nesoulad|Tento přechod|Nejdřív)/.test(e.message)?e.message:'Zápis se nepodařilo ověřit. Znovu načti stav.'},422)}
}
