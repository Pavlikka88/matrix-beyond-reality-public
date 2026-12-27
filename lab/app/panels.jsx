'use client'
import {useState,useEffect} from 'react'
import {BookOpen,ChevronRight,Download,Check,Copy,Activity,FlaskConical,Network,Orbit,ScanLine,ShieldCheck} from 'lucide-react'
import {laws} from '../lib/laws.mjs'
import {levels} from '../lib/levels.mjs'
export const fmt=(n,d=5)=>n==null?'neurčeno':!n?'0':(Math.abs(n)<.0001||Math.abs(n)>10000?n.toExponential(3):+n.toFixed(d)+'').replace('.',',')
const lg=(sign,log)=>!sign||log==null?'0':(sign<0?'−':'')+fmt(10**(log-Math.floor(log)),3)+' × 10^'+Math.floor(log)
export const val=(s,id)=>id==='mi'?fmt(Math.max(0,...s.edges.map(e=>e.weight))):s[id]==null&&s.log10[id]!=null?lg(s.sign[id],s.log10[id]):fmt(s[id])
export const clock=t=>new Date(t).toLocaleString('cs-CZ',{timeZone:'Europe/Prague',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'})
export function download(o,name){
 const link=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(o,null,2)],{type:'application/json'}));link.href=url;link.download='MATRIX-Omega-A-'+name+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
export function Trace({data,color='#8ef3d0',id,twin,small=false}){
 const all=data.concat(twin||[]),min=Math.min(...all),max=Math.max(...all)
 const points=a=>a.map((y,i)=>[i*400/(a.length-1||1),max===min?42:77-68*(y-min)/(max-min)].join(',')).join(' ')
 return <svg viewBox="0 0 400 85" preserveAspectRatio="none" style={{width:'100%',height:small?35:100,display:'block'}} aria-label={'Vývoj od '+fmt(data[0])+' do '+fmt(data.at(-1))} role="img">
 <defs><linearGradient id={'g'+id} x1="0" x2="0" y1="0" y2="1"><stop stopColor={color} stopOpacity=".24"/><stop offset="1" stopColor={color} stopOpacity="0"/></linearGradient></defs>
 {[12,44,77].map(x=><line key={x} x1="0" x2="400" y1={x} y2={x} stroke="#253343" strokeDasharray="2,6" vectorEffect="non-scaling-stroke"/>)}
 <polygon points={'0,85 '+points(data)+' 400,85'} fill={'url(#g'+id+')'}/>
 <polyline points={points(data)} vectorEffect="non-scaling-stroke" strokeWidth="1.7" fill="none" stroke={color}/>
 {twin&&<polyline points={points(twin)} vectorEffect="non-scaling-stroke" strokeWidth="1.7" fill="none" stroke="#f8bf82" strokeDasharray="4,2"/>}
 </svg>
}
export function Monitor({w,select}){
 const s=w.s
 return <section className="panel stats"><div className="flex"><h2>Stav vesmíru</h2><Activity size={18}/></div>
 <button className="metric big" onClick={()=>select('phi')}><span>Φ <em>Struktura</em></span><b>{fmt(s.phi,6)}</b><Trace id="phi" data={s.history.map(h=>h.phi)}/><small>krok {s.history[0].t} – {s.t} · bity na dvojici</small></button>
 {['omega','memory','depth','rho'].map(id=>{const l=laws.find(l=>l.id===id);return <button key={id} className="metric row" onClick={()=>select(id)}><span>{l.symbol}<em>{l.name}</em></span><b>{val(s,id)}</b><ChevronRight size={15}/></button>})}
 <button className="secondary wide" onClick={()=>select('mi')}><BookOpen/>Všech 14 rovnic</button></section>
}
function Sources({sources}){
 return <details className="panel sources"><summary>Prameny a jejich použití · {sources.length}</summary>{sources.map((x,i)=><div key={i}><strong>{x.title}</strong><p>{x.detail}</p></div>)}</details>
}
export function Laws({lawSources,w,chosen,select}){
 const s=w.s,l=laws.find(x=>x.id===chosen)??laws[0]
 const correction=w.correction
 return <><div className="sectionGrid"><section className="panel choices">{laws.map(x=><button key={x.id} onClick={()=>select(x.id)} className={x.id===l.id?'selected':''}><strong>{x.symbol}</strong>{x.name}<ChevronRight/></button>)}</section>
 <div className="stack"><article className="panel copy"><span className="overline">{l.status} · krok {s.t}</span><h2>{l.name}</h2><div className="equation">{l.equation}</div><h3>{l.id==='mi'?'Nejsilnější dvojice':'Aktuální hodnota'}</h3><div className="answer">{val(s,l.id)}</div><p>{l.meaning}</p><h3>Vstupní údaje</h3><p>{l.inputs}</p><h3>Rozsah a omezení</h3><p>{l.limits}</p>
 {['theta','iota'].includes(l.id)&&<p className="note">Příspěvek Θ k ΙΩΤΑ oproti samotné relaxaci k jedné činí {correction?lg(correction.sign,correction.log):'neurčeno'}. Počítáme ho zvlášť jako δₜ = e⁻¹δₜ₋₁ + (1 − e⁻¹) Θₜ ΔΣₜ ρₜ, δ₀ = 0.</p>}
 <small>{l.source}</small></article>
 <article className="panel copy"><h2>Co řídí příští krok</h2><p>Pro každý uzel losujeme souseda s vahou I³ + 0,00005. Uzel převezme jeho bit s pravděpodobností 0,68 + 0,21 tanh(2000M). Jinak použije vlastní předpověď. S pravděpodobností 0,10 bit obrátíme. Všech 24 nových bitů zapíšeme současně.</p><p>Pozorované vztahy a odhady mění Φ a R. Z nich vychází Ω, které spolu s Φ zapisuje do M. Tím se uzavírá zpětná vazba. Řada od Q po ΙΩΤΑ slouží k měření. Předloha neurčuje její zpětný účinek na bity.</p><p>Začátek tvoří čtyři šestice. V každé má pět uzlů historii odvozenou od prvního s 15% pravděpodobností obrácení bitu. Generátor xorshift32 začíná hodnotou 423001. Při přípravě používáme oddělený generátor s počátkem 72997. Úvodních 48 kroků vyplní měřicí okno.</p></article></div></div><Sources sources={lawSources}/></>
}
export function Levels({levelSources,q}){
 const [id,set]=useState(0),v=levels[id]
 return <><section className="panel copy"><span className="overline">Mapa předlohy · 13 významů</span><h2>Co dokáže systém říct sám o sobě?</h2>
 <p>R0 až R12 označují role ve spisech. Předpovědní hloubka R v tomto světě je {fmt(q.w.s.depth)}. Pro určení ověřené hloubky Rₒₚ by byla potřebná souvislá řada úspěšných testů od prvního stupně. Tato řada zatím chybí.</p><div className="levelbar">{levels.map(l=><button key={l.id} onClick={()=>set(l.id)} className={id===l.id?'selected':''}>R{l.id}</button>)}</div></section>
 <article className="panel copy"><span className="overline">R{id}</span><h2>{v.title}</h2><p>{v.meaning}</p><h3>Co vidíme v Ω-A</h3><p className="note">{q.observations[id]}</p><h3>Co zbývá rozlišit</h3><p>{v.limit}</p><small>{v.source}</small></article><Sources sources={levelSources}/></>
}
const kinds=[
 ['memory','Odpojení paměti','V kopii B vypnu zpětný vliv M na převzetí sousedova bitu. Zápis do paměti pokračuje. Rozdíl vypovídá o vlivu této vazby, nikoli o její užitečnosti.'],
 ['bit','Změna jednoho bitu','V kopii B obrátím poslední pozorování vybraného uzlu a přepočtu vazby i předpovědi. M i ostatní uložené stavy do začátku pokusu zachovám.'],
 ['noise','Náhodná kontrola','V kopii B použiji nezávislé náhodné bity. I náhoda může v krátkém okně vytvářet zdánlivé vazby.'],
 ['sigma','Kontrola oddělení Σ','V kopii B přičtu 1 k uložené ΔΣ a 0,5 k ΙΩΤΑ, od L odečtu 1. Předpověď je přesná. Změny těchto čtených veličin nesmějí změnit bity ani Φ.']
]
export function Lab({q,pick,setPick}){
 const [index,change]=useState(0),[result,save]=useState(null),[wait,busy]=useState(false),[error,fail]=useState('')
 const [k,label,desc]=kinds[index],r=result
 async function go(){busy(true);fail('');save(null)
 try{const res=await fetch('/api/omega?test='+k+'&at='+pick+'&rev='+q.rev,{cache:'no-store'});const x=await res.json();if(!res.ok)throw Error(x.error);save(x)}
 catch(e){fail(e.message)}finally{busy(false)}}
 return <div className="sectionGrid"><aside className="panel choices">{kinds.map((x,i)=><button disabled={wait} key={i} className={i===index?'selected':''} onClick={()=>{change(i);save(null);fail('')}}><FlaskConical/>{x[1]}<ChevronRight/></button>)}</aside>
 <article className="panel copy"><span className="overline">Oddělené kopie · 48 kroků</span><h2>{label}</h2><p>{desc}</p>
 {k==='bit'&&<label>Uzel <select disabled={wait} value={pick} onChange={e=>{setPick(+e.target.value);save(null)}}>{q.w.s.nodes.map(x=><option key={x.id} value={x.id}>{x.id+1}</option>)}</select></label>}
 <p>Obě kopie vyjdou ze stejného snímku a dostanou stejné náhodné vstupy. Původní svět i jeho čas zůstanou pokusem nedotčené.</p>
 <button className="primary" disabled={wait} onClick={go}><FlaskConical/>{wait?'Porovnávám…':'Spustit zkoušku'}</button>
 {error&&<p role="alert">{error}</p>}
 {r&&<div aria-live="polite" className="result"><h3>Od kroku {r.from}{k==='bit'?' · uzel '+(r.at+1):''}</h3>
 <h2>{r.passed===true?'Předpověď splněna':r.passed===false?'Rozpor s předpovědí':r.first?'První rozdíl v kroku +'+r.first:'Žádná změna bitů'}</h2>
 <p>V {r.mismatch} ze 48 kroků se stav uzlů lišil. Celkem {r.flips} rozdílů z 1 152 porovnaných bitů.</p><Trace id="test" data={r.samples.map(x=>x.a)} twin={r.samples.map(x=>x.b)}/><div className="legend"><span>Φ · kontrola {fmt(r.meanA)}</span><span>Φ · změna {fmt(r.meanB)}</span></div><p>Hodnoty jsou průměry za 48 kroků. Největší rozdíl Φ činil {fmt(r.maxDelta)}. Jde o jeden párovaný pokus.</p>
 <button className="secondary" onClick={()=>download(r,k+'-'+r.from)}><Download/>Výsledek JSON</button></div>}</article></div>
}
export function Teri({q}){
 const [msg,setMsg]=useState(''),s=q.w.s,w=q.w
 const brief='Teri, zkontroluj MATRIX Ω-A. Vezmi poslední stav, historii a přesné předpisy. Uveď největší nesrovnalost, odliš ji od numerické chyby a navrhni jediný rozhodující test. Nezasahuj do původního běhu.'
 return <div className="sectionGrid"><section className="panel copy"><div className="orb"/><h2>Teri</h2><span className="overline">Bohyně · vnější pozorovatelka</span><p>Na vyžádání v ChatGPT můžu číst stav, sítě, předpisy a historii. Zkoušky spouštím v dočasných kopiích. Přes doplněk nemůžu měnit živý svět.</p><p>V chatu vyber soukromý doplněk MATRIX Φ. Pokud připojení není dostupné, přilož snímek JSON.</p><p className="note">{brief}</p><button className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(brief);setMsg('Zkopírováno')}catch{setMsg('Text můžeš označit výše.')}}}><Copy/>{msg||'Kopírovat zadání'}</button></section>
 <div className="stack"><article className="panel copy"><span className="overline">Automatické kontroly · krok {s.t}</span><h2>Stav výpočtu</h2><p>Výsledky níže počítá simulátor. Neprobíhá průběžná konverzace s AI.</p>
 <div className="checks">{['Shoda 24 historií s uloženými uzly','Přepočet vah a rozdělení do skupin','Kontrola změn paměti a součtů','Shoda ΔΣ s převodem z L'].map(x=><div key={x}><Check/>{x}</div>)}</div><p>Ω vyšlo nulové v {w.zero} z {s.t} kroků. Nenulové Θ se pod rozsah čísel dostalo {w.small}×. Příspěvek k ΙΩΤΑ se sleduje zvlášť.</p><p className="note">Otevřené předpoklady · {q.report.flags.join(' • ')}</p><button className="secondary" onClick={()=>download(q,'snimek-'+s.t)}><Download/>Stáhnout snímek</button></article>
 <article className="panel copy"><h2>Provozní deník</h2><p>Jedno kolo za minutu, po návratu na stránku se vývoj dopočítává v dávkách podle času. Pauza se nedohání. Časy jsou pražské.</p>
 {q.recent.slice(0,8).map(x=><div key={x.rev} className="record"><span>{clock(x.utc)}</span><span>{{init:'Počátek',step:'Krok',tick:'Výpočet',pause:'Pauza',resume:'Obnovení'}[x.kind]}</span><b>{x.t}</b></div>)}</article></div></div>
}
