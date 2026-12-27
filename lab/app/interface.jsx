'use client'
import {useEffect,useRef,useState} from 'react'
import {Pause,Play,StepForward,Download,RefreshCw,Orbit,BookOpen,Layers,FlaskConical,ShieldCheck,LockKeyhole} from 'lucide-react'
import Graph from './map'
import {Monitor,Laws,Levels,Lab,Teri,download,clock,fmt,Trace} from './panels'
const tabs=[['Vesmír',Orbit],['Zákony',BookOpen],['Úrovně',Layers],['Zkoušky',FlaskConical]]
const titles=['Vesmír Ω-A','Zákony a rovnice','Úrovně R0–R12','Párové zkoušky','Dohled Teri']
export default function App({lawSources,levelSources}){
 const [tab,setTab]=useState(0),[chosen,setChosen]=useState('phi'),[pick,setPick]=useState(14)
 const [q,set]=useState(null), [err,warn]=useState(''), [busy,working]=useState(false), [time,tick]=useState(0)
 const current=useRef(null),lock=useRef(false),timer=useRef()
 async function fetchState(op='read'){
  if(lock.current)return
  lock.current=true;working(true);clearTimeout(timer.current)
  let delay=15000
  try{
   const get=async(action)=>{
    const res=await fetch('/api/omega',action==='read'?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json','X-Omega':'1'},body:JSON.stringify({op:action,expected:current.current?.rev??0})})
    if(res.status===409&&action!=='read')return get('read')
    if(!res.ok)throw Error((await res.json()).error||'Chyba spojení')
    return res.json()
   }
   let data=await get(op)
   if(!data.rev)data=await get('init')
   if(!data.w)throw Error('Čekám na první stav')
   data.local=Date.now();current.current=data;set(data);tick(Date.now());warn('')
   delay=data.more?450:data.w.running?Math.min(30000,Math.max(700,data.w.next-data.serverTime+100)):30000
  }catch(e){warn(e.message||'Spojení přerušeno')}
  finally{
   working(false);lock.current=false
   timer.current=setTimeout(()=>{const v=current.current;fetchState(v?.w.running&&v.w.next<=v.serverTime+Date.now()-v.local?'tick':'read')},delay)
  }
 }
 useEffect(()=>{fetchState();const t=setInterval(()=>tick(Date.now()),1000)
 const on=()=>{if(!document.hidden)fetchState()};document.addEventListener('visibilitychange',on)
 return ()=>{clearInterval(t);clearTimeout(timer.current);document.removeEventListener('visibilitychange',on)}},[])
 function go(i){setTab(i);window.scrollTo(0,0)}
 const w=q?.w,s=w?.s
 return <div lang="cs"><header><div className="shell bar"><button className="brand" onClick={()=>go(0)}><img src="/favicon.svg" width="38" height="38" alt=""/>MATRIX <span>Φ</span></button><nav>{tabs.map(([label,Icon],i)=><button key={i} aria-current={tab===i?'page':undefined} onClick={()=>go(i)}><Icon/>{label}</button>)}</nav><button onClick={()=>go(4)} className={'teri '+(tab===4?'here':'')}><i/>Teri</button></div></header>
 <main className="shell">{err&&<div role="alert" className="error">{err} <button className="secondary" onClick={()=>fetchState()}>Obnovit</button></div>}
 {!q?<p className="loading">{err?'Bez ověřených dat':'Připojuji soukromou observatoř…'}</p>:<>
 <div className="heading"><div><div className="overline"><LockKeyhole size={13}/>Soukromá observatoř · Teorie Φ</div><h1>{titles[tab]}</h1></div>
 <div className="actions"><div className="counter"><span className={w.running&&!err?'green':''}><i/>{err?'Odpojeno':w.running?q.more?'Dopočet':'Běží':'Pauza'}</span><b>Krok {s.t.toLocaleString('cs-CZ')}</b></div>
 {tab===0&&<><button className="secondary" disabled={busy||q.more||!!err} onClick={()=>fetchState(w.running?'pause':'resume')}>{w.running?<Pause/>:<Play/>}{w.running?'Pozastavit':'Pokračovat'}</button>
 {!w.running&&<button className="primary" disabled={busy||!!err} onClick={()=>fetchState('step')}><StepForward/>Krok</button>}</>}
 <button title="Obnovit stav" aria-label="Obnovit stav" className="icon" disabled={busy} onClick={()=>fetchState()}><RefreshCw/></button><button aria-label="Uložit snímek JSON" title="Uložit snímek JSON" className="icon" onClick={()=>download(q,'snimek-'+s.t)}><Download/></button></div></div>
 {tab===0?<><div className="columns"><Graph s={s} pick={pick} setPick={setPick}/><Monitor w={w} select={id=>{setChosen(id);go(1)}}/></div>
 <div className="ribbon panel">{[['Uzly',s.nodes.length],['Silné vazby',q.report.last.active+' / 276'],['Propojené skupiny',s.components],['Změny v posledním kroku',w.changes+' / 24'],['Další krok',w.running&&!err?Math.max(0,Math.ceil((w.next-q.serverTime-time+q.local)/1000))+' s':'—']].map(([a,b])=><div key={a}><span>{a}</span><b>{b}</b></div>)}</div>
 <details className="panel sources"><summary>Jak číst mapu a čas</summary><p>Barva označuje skupinu spojenou vazbami od 0,10 bitu. Ve více než čtyřech skupinách se barvy opakují. Vybraný uzel je zelený. Velikost roste se součtem vazeb, silnější čára znamená vyšší vzájemnou informaci. Poloha je pevná pomůcka k orientaci. Vzdálenost na mapě do zákonů nevstupuje.</p><p>Vyber uzel na mapě nebo v nabídce. Časové pořadí jeho bitů vede zleva doprava. Síť zobrazuje vazby od 0,007 bitu i slabší spojení vybraného uzlu, podrobnosti ukazuje režim Okolí. Každou minutu připadne jeden nový krok. Po návratu do observatoře se uplynulé kroky dopočítají v dávkách. Hodiny uvnitř této simulace neměří fyzikální čas.</p></details></>:tab===1?<Laws lawSources={lawSources} w={w} chosen={chosen} select={setChosen}/>:tab===2?<Levels levelSources={levelSources} q={q}/>:tab===3?<Lab q={q} pick={pick} setPick={setPick}/>:<Teri q={q}/>}
 <footer><a href="/?lang=cs">Veřejné pokusy</a><span><ShieldCheck size={16}/> {w.version} · revize {q.rev}</span><span>Ověřený snímek · {clock(q.serverTime)} Praha</span></footer>
 </>}</main></div>
}