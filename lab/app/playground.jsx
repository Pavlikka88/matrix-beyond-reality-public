'use client'
import {useEffect,useRef,useState} from 'react'
import {Play, Pause, Link2, Check, ChevronDown, Download, RotateCcw, LockKeyhole, X, BookOpen, Dices, CircleDot, Brain, SlidersHorizontal} from 'lucide-react'
import {kinds,replay,replayQuery} from '../lib/replay.mjs'
import LabNav from './lab-nav'
import {FlaskConical,ChartNoAxesColumn,Table2} from 'lucide-react'
import Constellation from './constellation'

const labels={
 en:{
  title:['Can one bit change','a universe?'],
  sub:'Take two copies of a network. Change one rule or flip one bit in one copy. Where will the two differ over the next 48 steps?',
  options:['Flip one bit','Memory off','Random noise','Control'],
  detail:['Flip the selected node’s most recent bit in copy B.','Disconnect memory from decisions in B. It keeps recording.','Replace the next bits in B with random draws.','Shift three diagnostic readings in B. They have no path back to the bits.'],
  node:'Node', guide:'How it works', private:'Owner access',start:'Run experiment',again:'Replay',run:'Play',pause:'Pause',reset:'Start over',copy:'Copy link',copied:'Copied',step:'Step',diff:'Different',same:'Identical',select:'Select a node on the map',sample:'Network simulation',hold:'Before the change',count:'differences',total:'bit comparisons',first:'First difference',peak:'Most at once',none:'None',through:'of',export:'Data',close:'Close',title2:'How to read this experiment',
  method:['Each of the 24 nodes holds a zero or a one. Its last 48 bits help predict the next one. Nodes can also copy a neighbour. Lines show how much information two histories share in the original network.','Both copies start at step 48 of the same model with the same sequence of random draws. Only copy B receives the change. The map highlights where its bits disagree with A. The initial intervention is excluded from the count.','Each bar counts the nodes that differ on that step. The total counts all 24 × 48 comparisons. A node can differ more than once. Try nodes 1 and 11 to see how timing changes.','MATRIX Φ is a computer simulation inspired by Φ Theory. Each run shows one possible trajectory. It cannot establish a law of nature or show that memory is beneficial.'],
  hint:'Try another node or switch off memory.',hint2:'Try flipping one bit instead.',scroll:'Explore each step',line:'Original links',ready:'Select an experiment',at:'at step',zero:'No subsequent bits differed.',foot:'A model inspired by Φ Theory',before:'The original network',changed:'Different nodes',feedback:'Copy A keeps the original rules.',label:'Network of 24 nodes',waiting:'Preparing the network…',lang:'Language',fallback:'Copy this link',counts:'Differences per step',help:'The shared link contains only the experiment settings.',error:'The simulation could not start. Reload the page to retry.'
 },
 cs:{
  title:['Co změní','jediný bit?'],
  sub:'Dvě kopie stejné sítě. V jedné změň pravidlo nebo otoč jediný bit a sleduj, kde se během dalších 48 kroků objeví rozdíly.',
  options:['Otočit bit','Bez paměti','Náhodný šum','Kontrola'],
  detail:['V kopii B obrátíš poslední bit vybraného uzlu.','V kopii B odpojíš vliv paměti na rozhodování. Zápis do paměti pokračuje.','V kopii B nahradíš příští bity náhodnými hodnotami.','V kopii B posuneš tři měřené veličiny. Podle pravidel nemají na bity žádný vliv.'],
  node:'Uzel',guide:'Jak to funguje',private:'Vstup vlastníka',start:'Spustit pokus',again:'Přehrát znovu',run:'Přehrát',pause:'Pauza',reset:'Od začátku',copy:'Kopírovat odkaz',copied:'Zkopírováno',step:'Krok',diff:'Rozdíl',same:'Shoda',select:'Vyber uzel na mapě',sample:'Simulace sítě',hold:'Před změnou',count:'rozdílů',total:'porovnání bitů',first:'První rozdíl',peak:'Nejvíc současně',none:'Žádný',through:'z',export:'Data',close:'Zavřít',title2:'Jak číst výsledky',
  method:['Každý z 24 uzlů má hodnotu nula nebo jedna. Ze svých posledních 48 bitů odhaduje další hodnotu. Může ji také převzít od souseda. Čáry ukazují, kolik informace sdílejí historie dvojic v původní síti.','Obě kopie začínají v kroku 48 stejného modelu a využívají stejnou řadu náhodných čísel. Zasáhneš jen do kopie B. Mapa zvýrazní uzly, jejichž bity se liší od kopie A. Samotný zásah se do výsledku nepočítá.','Každý sloupec ukazuje počet odlišných uzlů v daném kroku. Za 48 kroků porovnáš 24 × 48 bitů. Stejný uzel se může lišit opakovaně. Zkus porovnat uzly 1 a 11.','MATRIX Φ je počítačová simulace inspirovaná Teorií Φ. Pokus ukazuje jeden konkrétní průběh. Nedokazuje fyzikální zákon ani užitečnost paměti.'],
  hint:'Zkus jiný uzel nebo odpoj vliv paměti.',hint2:'Zkus teď otočit jeden bit.',scroll:'Procházej jednotlivé kroky',line:'Původní vazby',ready:'Vyber pokus',at:'v kroku',zero:'Žádný další bit se nelišil.',foot:'Model inspirovaný Teorií Φ',before:'Původní síť',changed:'Odlišné uzly',feedback:'Kopie A se stále řídí původními pravidly.',label:'Síť 24 uzlů',waiting:'Připravuji síť…',lang:'Jazyk',fallback:'Zkopíruj tento odkaz',counts:'Počet rozdílů v každém kroku',help:'Odkaz obsahuje pouze nastavení tohoto pokusu.',error:'Simulace se nespustila. Zkus stránku načíst znovu.'
 }}
const icons=[CircleDot,Brain,Dices,SlidersHorizontal]
const two=n=>String(n).padStart(2,'0')
function link(lang,kind,node,done){
 return (done?replayQuery(kind,node)+'&':'?')+'lang='+lang
}
export default function Playground(){
 const [lang,changeLang]=useState('en'), [kind,choose]=useState('bit'),[node,select]=useState(11)
 const [data,setData]=useState(null), [step,seek]=useState(0), [running,play]=useState(false),[copied,setCopy]=useState(false),[fallback,showUrl]=useState(''),[error,fail]=useState(false)
 const dialog=useRef(null),copyTimer=useRef(null)
 const t=labels[lang],idx=kinds.indexOf(kind),result=data?.report,frame=data?.frames[step],done=step>0
 const reset=(k,n,immediate=false)=>{
   play(false);setCopy(false);showUrl('');choose(k);select(n)
   try{setData(replay(k,n,true));seek(immediate?48:0);fail(false)}catch{fail(true);setData(null);seek(0)}
 }
 useEffect(()=>{
  const p=new URLSearchParams(location.search), k=p.get('experiment'), n=Number(p.get('node'))
  const l=p.get('lang')
  changeLang(l==='cs'||(l!=='en'&&/^cs|^sk/.test(navigator.language))?'cs':'en')
  reset(kinds.includes(k)?k:'bit',Number.isInteger(n)&&n>=1&&n<=24?n:11,kinds.includes(k))
  return ()=>clearTimeout(copyTimer.current)
 },[])
 useEffect(()=>{
   document.documentElement.lang=lang
   document.title='MATRIX Φ · '+t.title.join(' ')
   if(data)window.history.replaceState(null,'',link(lang,kind,node,done))
 },[lang,data,kind,node,done,t])
 useEffect(()=>{
   if(!running)return
   if(step===48){play(false);return}
   const timer=setTimeout(()=>seek(step+1),135)
   return ()=>clearTimeout(timer)
 },[running,step])
 const toggle=()=>{
   if(running){play(false);return}
   if(matchMedia('(prefers-reduced-motion: reduce)').matches){seek(48);return}
   if(step===48||step===0)seek(1)
   play(true)
 }
 const share=async()=>{
   const url=location.origin+'/'+link(lang,kind,node,true)
   try{await navigator.clipboard.writeText(url);setCopy(true);clearTimeout(copyTimer.current);copyTimer.current=setTimeout(()=>setCopy(false),2500)}
   catch{showUrl(url)}
 }
 const save=()=>{
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}))
   a.download='matrix-phi-'+kind+(kind==='bit'?'-'+node:'')+'.json'
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1200)
 }
 const pick=n=>reset('bit',n)
 const name=t.options[idx]+(kind==='bit'?' · '+t.node+' '+two(node):'')
 return <div className="lab" lang={lang}>
   <LabNav lang={lang} active="simulation" onLanguage={l=>{changeLang(l);setCopy(false);showUrl('')}}/>
   <main className="labbody">
    <section className="intro">
     <div className="mx-eye"><span>Ω-A</span> {lang==='cs'?'Interaktivní laboratoř':'Interactive lab'}</div>
     <h1>{t.title[0]}<br/><em>{t.title[1]}</em></h1>
     <p className="lede">{t.sub}</p>
     <div className="experiments" role="group" aria-label={t.ready}>
      {kinds.map((k,i)=>{const Icon=icons[i];return <button key={k} aria-pressed={kind===k} onClick={()=>{if(kind!==k)reset(k,node)}}><Icon/>{t.options[i]}</button>})}
     </div>
     <p className="explain">{t.detail[idx]}</p>
     <div className="startline">
      {kind==='bit'&&<label className="nodeSelect"><select aria-label={t.node} value={node} onChange={e=>pick(+e.target.value)}>{Array.from({length:24},(_,i)=><option key={i} value={i+1}>{t.node} {two(i+1)}</option>)}</select><ChevronDown size={16}/></label>}
      <button className="run" disabled={!data} onClick={toggle}>{running?<Pause fill="currentColor"/>:step===48?<RotateCcw/>:<Play fill="currentColor"/>}{running?t.pause:step===48?t.again:done?t.run:t.start}</button>
     </div>
     <button className="how mx-method" onClick={()=>{play(false);dialog.current.showModal()}}><BookOpen/>{t.guide}</button>
     {error&&<p role="alert">{t.error}</p>}
    </section>
    <section className="field" aria-label={t.label}>
     <div className="fieldcap"><span>{done?name:kind==='bit'?t.select:t.before}</span><b>{done?t.step+' '+two(step)+' / 48':t.hold}</b></div>
     <Constellation frame={frame} t={t} node={kind==='bit'?node:0} pick={pick} enabled={kind==='bit'} />
     {frame&&<div className="fieldkey"><span><i/>{done?t.same+' '+(24-frame.different.length):'24 '+(lang==='cs'?'uzlů':'nodes')}</span>{done?<span className="amber"><i/>{t.diff+' '+frame.different.length}</span>:<span className="edgekey">{t.line}</span>}</div>}
    </section>
    {done&&result&&<section className="outcome">
     <div className="numbers" role="status">
      <div><b>{result.differentBits} <small>/ 1{lang==='cs'?' ':','}152</small></b><span>{t.count} · 48 {lang==='cs'?'kroků':'steps'}</span></div>
      <div><b>{result.firstDifference?'+'+result.firstDifference:'—'}</b><span>{t.first}</span></div>
      <div><b>{result.peakDifferences} <small>/ 24</small></b><span>{t.peak}</span></div>
     </div>
     <div className="timeline">
      <div className="plot" role="group" aria-label={t.counts}>{result.differencesByStep.map((v,i)=><button key={i} title={t.step+' '+(i+1)+' · '+v+' / 24'} aria-label={t.step+' '+(i+1)+' · '+v+' / 24'} aria-pressed={step===i+1} onClick={()=>{play(false);seek(i+1)}}><i style={{height:Math.max(4,v/24*100)+'%'}}/></button>)}</div>
      <input type="range" min="1" max="48" value={step} onChange={e=>{play(false);seek(+e.target.value)}} aria-label={t.scroll}/>
      <div><span>+1</span><strong>{t.step} +{step} · {frame.different.length} / 24</strong><span>+48</span></div>
     </div>
     <div className="shareline">
      <span>{result.firstDifference===null?t.zero:kind==='bit'?t.hint:t.hint2}</span>
      <button onClick={share} title={t.help}>{copied?<Check/>:<Link2/>}{copied?t.copied:t.copy}</button>
      <button onClick={save}><Download/>{t.export}</button>
      <button onClick={()=>reset(kind,node)} aria-label={t.reset} title={t.reset}><RotateCcw/></button>
     </div>
     {fallback&&<input className="fallback" aria-label={t.fallback} value={fallback} readOnly onFocus={e=>e.target.select()}/>}
    </section>}
    <section className="mx-paths" aria-label={lang==='cs'?'Další možnosti':'More ways to experiment'}>
     <a href={'/benchmark?lang='+lang}><ChartNoAxesColumn/><div><strong>AI benchmark</strong><p>{lang==='cs'?'Porovnej předpovědi dvou až šesti modelů na stejných 12 sítích.':'Compare forecasts from two to six models on the same 12 networks.'}</p></div></a>
     <a href={'/experiments?lang='+lang+'&kind='+kind+'&node='+node}><FlaskConical/><div><strong>{lang==='cs'?'Otestovat hypotézu':'Test a hypothesis'}</strong><p>{lang==='cs'?'Přenes vybraný zásah do série pokusů a předem urči, co očekáváš.':'Take this intervention into a series of trials and define your prediction.'}</p></div></a>
     <a href={'/experiments?mode=data&lang='+lang}><Table2/><div><strong>{lang==='cs'?'Vlastní měření':'Your measurements'}</strong><p>{lang==='cs'?'Porovnej dvojice hodnot A a B z tabulky nebo CSV. Data zůstanou v prohlížeči.':'Compare paired observations from a spreadsheet or CSV. Data stays in your browser.'}</p></div></a>
    </section>
   </main>
   <div className="base"><span>{t.foot} · Ω-A</span><a href="/observatory"><LockKeyhole size={15}/>{t.private}</a></div>
   <dialog ref={dialog} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}} aria-labelledby="howtitle">
    <article><button className="close" onClick={()=>dialog.current.close()} aria-label={t.close}><X/></button><h2 id="howtitle">{t.title2}</h2>
    {t.method.map((s,i)=><p key={i}>{s}</p>)}</article>
   </dialog>
 </div>
}
