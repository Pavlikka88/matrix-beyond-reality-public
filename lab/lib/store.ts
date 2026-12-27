import {env} from 'cloudflare:workers'
import {origin,transition,advance,verify,audit,summary,summaryLevels,version} from './omega.mjs'

const db=()=>env.DB!
type World=ReturnType<typeof origin>
export const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'cache-control':'private, no-store'}})
export async function read(){
 const row=await db().prepare('SELECT rev,body FROM universe WHERE id=1').first<{body:string,rev:number}>()
 if(!row)return null
 const w=JSON.parse(row.body) as World
 verify(w)
 return {w,rev:row.rev}
}
export async function events(until:number,count=15){
 const r=await db().prepare('SELECT rev,kind,t,utc,body FROM timeline WHERE rev<=? ORDER BY rev DESC LIMIT ?').bind(until,count).all<{rev:number,kind:string,t:number,utc:number,body:string}>()
 return r.results.map(({body,...x})=>({...x,...JSON.parse(body)}))
}
export async function render(q:{w:World,rev:number}|null){
 if(!q)return {rev:0}
 const {w,rev}=q
 return {rev,w,report:audit(w),observations:summaryLevels(w),recent:await events(rev),more:w.running&&Date.now()>=w.next,serverTime:Date.now()}
}
export async function update(op:string,expected?:number){
 const saved=await read(),now=Date.now(),rev=saved?.rev??0
 if(expected!==undefined&&expected!==rev)return json({error:'Proběhl souběžný zápis. Načítám aktuální stav.'},409)
 if(op!=='tick'&&expected!==rev)return json({error:'Chybí revize.'},409)
 if(!saved&&op!=='init')return json({error:'Svět nemá uložený počátek.'},409)
 if(saved&&op==='init')return json({error:'Počátek už existuje.'},409)
 const w=saved?.w??origin(now)
 let n=0
 if(!saved){
  for(let i=0;i<48;i++)advance(w)
  n=48;verify(w)
 }else{
  n=transition(w,op,now)
  if(op==='tick'&&!n)return json(await render(saved))
 }
 const stamp=crypto.randomUUID()
 const body=JSON.stringify({...w,stamp}),record=JSON.stringify({n,summary:summary(w)}),next=rev+1
 const first=rev?db().prepare('UPDATE universe SET rev=?,body=? WHERE id=1 AND rev=?').bind(next,body,rev):
 db().prepare('INSERT OR IGNORE INTO universe(id,rev,body) VALUES(1,?,?)').bind(next,body)
 const log=db().prepare('INSERT OR IGNORE INTO timeline(rev,kind,t,utc,body) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM universe WHERE id=1 AND rev=? AND json_extract(body,\'$.stamp\')=?)').bind(next,op,w.s.t,now,record,next,stamp)
 const result=await db().batch([first,log])
 if(!result[0].meta.changes)return json({error:'Souběžná změna.'},409)
 if(!result[1].meta.changes)throw Error('Chybí zápis deníku')
 return json(await render({w,rev:next}))
}
export function info(q:NonNullable<Awaited<ReturnType<typeof read>>>){
 const {w,rev}=q,{nodes,edges,history,buffer,...values}=w.s
 return {version,rev,running:w.running,next:w.running?w.next:null,periodSeconds:60,
  values,report:audit(w),score:w.score,zero:w.zero,small:w.small,correction:w.correction,observations:summaryLevels(w)}
}