'use client'
import {useEffect,useRef,useState} from 'react'
import {Check, Copy, Download, FileCheck2, FolderOpen, LockKeyhole, Plus, RotateCcw, Trash2} from 'lucide-react'
import LabNav from '../lab-nav'
import {question,assess,fresh,parseReply,protocol} from '../../lib/benchmark.mjs'
import {readBenchmark,maxBytes} from '../../lib/benchmark-import.mjs'

const key='matrix-pilot-p1'
const letters='ABCDEF'
const blank=()=>({name:'',reply:''})
const pair=()=>[blank(),blank()]
const makeEntries=(list,shared,type)=>list.map(r=>({model:type==='models'?r.name:shared,config:type==='models'?shared:r.name,reply:r.reply}))

function save(data){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
 link.download=data.id+'.json'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),8000)
}

function Method({t}){
 return <details>
  <summary>{t('Jak test hodnotíme','How scoring works')}</summary>
  <p>{t('Každá z 12 sítí Ω-A se vyvíjí 12 kroků. Vybereme čtyři nejsilnější vazby zdrojového uzlu podle vzájemné informace. Shody rozhodne nižší číslo uzlu. V jedné ze dvou kopií obrátíme poslední bit zdroje. Obě dál dostávají stejný šum.','Each of 12 Ω-A networks evolves for 12 steps. We select the four neighbors with the highest mutual information, breaking ties by lower node ID. We flip the last source bit in just one copy. Both copies receive identical noise.')}</p>
  <p>{t('Za každý cíl počítáme (p − y)². Hodnota y je 1, pokud se bity obou kopií v kroku +3 liší, jinak 0. Průměr 48 chyb je Brierovo skóre. Nižší hodnota je lepší. Srovnáváme s pevnými tipy 0 a 0,5.','Each target scores (p − y)². The outcome y is 1 if the two bits differ at +3, otherwise 0. The mean over 48 targets is the Brier score. Lower is better. Constant forecasts of 0 and 0.5 are references.')}</p>
  <p>{t('Hlavní dvojici A a B zvol předem. Porovnáváme 12 párových rozdílů chyb po sítích. Při rozdílu pod 0,01, přibližném 95% t-intervalu zahrnujícím nulu nebo nulovém počtu změn je výsledek nerozhodný. Ostatní varianty hodnotíme pouze popisně.','Choose A and B in advance. We use 12 paired differences in network-level errors. A gap below 0.01, an approximate 95% t interval including zero or no changes means an inconclusive result. Further entries are descriptive only.')}</p>
 </details>
}

function Scores({result,t,lang}){
 const {results,baselines,primary,changes,cases}=result
 const number=n=>n.toFixed(5).replace('.',lang==='cs'?',':'.')
 const title=r=>result.mode==='models'?r.model:r.config
 const refs=[...results,...baselines]
 const ceiling=Math.ceil(Math.max(...refs.map(r=>r.brier))*10)/10
 const tie=primary.decision==='tie'
 const explanation=!changes?t('Ani jeden ze 48 cílů se mezi kopiemi nelišil.','None of the 48 targets differed between copies.'):
  Math.abs(primary.diff)<.01?t('Rozdíl je menší než předem zvolená hranice 0,01.','The gap is below the preset threshold of 0.01.'):
  tie?t('Interval rozdílu zahrnuje nulu. Tato série varianty spolehlivě nerozlišila.','The interval includes zero. This series did not reliably separate the two entries.'):
  t('Rozdíl dosáhl alespoň 0,01 a interval nezahrnuje nulu. Závěr platí pro tuto sérii.','The gap reached 0.01 and the interval excludes zero. This conclusion applies to this series.')
 return <>
   <div className="btKicker">{t('Hlavní dvojice A a B','Primary pair A and B')} · {changes}/48 {t('změn','differences')}</div>
   <h2>{tie?t('Výsledek je nerozhodný','Inconclusive result'):t('Nižší chybu má ','Lower error for ')+primary.decision+' · '+title(results[primary.decision==='A'?0:1])}</h2>
   <p>{explanation}</p>
   <div className="btDiff">
    <div>{t('Rozdíl A − B','A − B gap')}<b>{number(primary.diff)}</b></div>
    <div>{t('Přibližný 95% interval','Approximate 95% interval')}<b>{primary.ci95.map(number).join(' … ')}</b></div>
   </div>
   <figure className="btChart">
    <figcaption>{t('Brierovo skóre','Brier score')} <span>{t('Nižší je lepší','Lower is better')}</span></figcaption>
    {refs.map((r,i)=>{
      const isRef=r.constant!==undefined
      return <div key={i} className={isRef?'btRef':i<2?'btPair':'btOther'}>
       <div><span>{isRef?t('Stálý tip ','Always ')+(r.constant?t('0,5','0.5'):'0'):letters[i]+' · '+title(r)}</span><b>{number(r.brier)}</b></div>
       <div aria-hidden="true" className="btTrack"><div style={{width:100*r.brier/ceiling+'%'}}/></div>
      </div>
    })}
    <div className="btAxis"><span>0</span><span>{String(ceiling).replace('.',lang==='cs'?',':'.')}</span></div>
   </figure>
   {results.length>2&&<p className="btSmall">{t('O vítězi rozhodujeme jen u A a B. Ostatní varianty slouží pro orientaci.','Only the A/B pair is tested. The remaining entries are descriptive.')}</p>}
   <details>
    <summary>{t('Rozdíly a chyby po sítích','Outcomes and errors by network')}</summary>
    <div className="btScroll" tabIndex={0} role="region" aria-label={t('Data sítí','Network data')}><table>
     <thead><tr><th>#</th><th>{t('Zdroj','Source')}</th><th>{t('Cíle','Targets')}</th><th>{t('Změny','Differences')}</th>{results.map((r,j)=><th key={j} title={title(r)}>{letters[j]}</th>)}</tr></thead>
     <tbody>{cases.map((c,i)=><tr key={i}><th scope="row">{i+1}</th><td>{c.observation.source}</td><td>{c.observation.targets.map(v=>v.id).join(' · ')}</td><td>{c.y.join(' ')}</td>{results.map((r,j)=><td key={j}>{number(r.byCase[i])}</td>)}</tr>)}</tbody>
    </table></div>
    <p className="btSmall">{t('1 znamená rozdíl mezi kopiemi, 0 shodu. Sloupce s písmeny ukazují průměrnou chybu za síť.','1 indicates a difference between the copies, 0 a match. Lettered columns show mean error per network.')}</p>
   </details>
   <Method t={t}/>
   <button type="button" className="btPrimary" onClick={()=>save(result)}><Download/>{t('Stáhnout výsledek JSON','Download result JSON')}</button>
 </>
}

export default function Bench(){
 const [lang,language]=useState('en'),[mode,choose]=useState('models'),[common,commonSet]=useState(''),
 [rows,fill]=useState(pair),[batch,select]=useState(null),[prompt,display]=useState(''),[result,release]=useState(null),
 [warn,notify]=useState(''),[copied,copy]=useState(false),[busy,wait]=useState(''),[local,storage]=useState(true),
 [fileError,fileWarn]=useState(''),[imported,mark]=useState(false)
 const summary=useRef(null),source=useRef(null),file=useRef(null),copyTimer=useRef(null)
 const cs=lang==='cs',t=(a,b)=>cs?a:b,models=mode==='models'
 const model=t('Model a verze','Model & version'), cfg=t('Konfigurace','Configuration')
 const errors={format:t('Vlož celý JSON s poli id a p.','Paste a JSON object with id and p.'),length:t('Je potřeba přesně 48 hodnot.','Exactly 48 values required.'),id:t('Odpověď je z jiné série.','Wrong series ID.'),range:t('Použij pouze čísla od 0 do 1.','Use numbers from 0 to 1 only.'),
 labels:t('Každá varianta musí mít vlastní název.','Give each entry a distinct name.'),label:t('Doplň společné nastavení a názvy variant.','Fill in the shared setting and entry names.'),
 size:t('Soubor je příliš velký. Limit je 256 KiB.','File too large. The limit is 256 KiB.'),
 file:t('Nelze načíst výsledek. Zvol úplný export JSON z tohoto testu.','Cannot read the result. Choose a full JSON export from this benchmark.'),
 version:t('Vyber výsledek benchmarku MATRIX Φ P1.0 z této verze simulace.','Select a MATRIX Φ P1.0 benchmark result from this simulation version.'),
 mismatch:t('Údaje nesouhlasí s přepočtem. Soubor jsem nenačetla.','The report does not match the recalculated results. It was not loaded.')}
 const dirty=!!(common||rows.some(r=>r.name||r.reply))
 useEffect(()=>{
  const q=new URLSearchParams(location.search)
  language(q.get('lang')==='cs'||(!q.has('lang')&&/^(cs|sk)/.test(navigator.language))?'cs':'en')
  choose(q.get('mode')==='configs'?'configs':'models')
  let d
  try{d=JSON.parse(sessionStorage.getItem(key))}catch{storage(false)}
  if(d?.batch){
   try{
    const preview=question(d.batch)
    if(!['models','configs'].includes(d.mode)||!Array.isArray(d.rows)||d.rows.length<2||d.rows.length>6||!d.rows.every(r=>typeof r.name==='string'&&typeof r.reply==='string')||typeof d.common!=='string')throw Error()
    if(d.done){
      const restored=assess(d.batch,makeEntries(d.rows,d.common,d.mode),d.mode)
      if(typeof d.note==='string'&&d.note.length<=4000)restored.note=d.note
      release(restored)
    }
    select(d.batch);display(preview.prompt);fill(d.rows);commonSet(d.common);choose(d.mode);return
   }catch{}
  }
  const b=fresh();select(b);display(question(b).prompt)
 },[])
 useEffect(()=>()=>clearTimeout(copyTimer.current),[])
 useEffect(()=>{document.documentElement.lang=lang},[lang])
 useEffect(()=>{
  if(!batch)return
  try{sessionStorage.setItem(key,JSON.stringify({batch,mode,common,rows,note:result?.note,done:!!result}))}catch{storage(false)}
 },[batch,mode,common,rows,result])
 function change(i,k,v){
  fill(rows.map((r,j)=>i===j?{...r,[k]:v}:r));notify('')
 }
 function reset(){
  if(dirty&&!confirm(result?t('Nahradit výsledek novou sérií? Ujisti se, že máš stažený JSON.','Replace the result with a new series? Make sure you saved the JSON.'):t('Smazat tuto sérii i odpovědi?','Discard this series and answers?')))return
  const b=fresh();select(b);display(question(b).prompt);release(null);fill(pair());commonSet('');copy(false);notify('');mark(false);fileWarn('');window.scrollTo(0,0)
 }
 async function clip(){
  try{await navigator.clipboard.writeText(prompt);copy(true);clearTimeout(copyTimer.current);copyTimer.current=setTimeout(()=>copy(false),2400)}
  catch{if(source.current){source.current.open=true;const el=source.current.querySelector('textarea');el.focus();el.select()}}
 }
 function show(result,fromFile=false){
  release(result);mark(fromFile);notify('');fileWarn('');copy(false)
  setTimeout(()=>{summary.current?.focus({preventScroll:true});summary.current?.scrollIntoView({block:'start'})},60)
 }
 async function openFile(e){
  const item=e.target.files?.[0]
  e.target.value=''
  if(!item||busy)return
  fileWarn('');wait('file')
  try{
   if(item.size>maxBytes)throw Error('size')
   const saved=readBenchmark(await item.text())
   if(dirty&&!confirm(t('Nahradit aktuální sérii ověřeným souborem '+saved.batch.id+'? Neuložená data z této karty zmizí.','Replace the current series with checked file '+saved.batch.id+'? Unsaved data in this tab will be lost.')))return
   select(saved.batch);display(saved.result.prompt);choose(saved.mode);fill(saved.rows);commonSet(saved.common)
   show(saved.result,true)
  }catch(err){fileWarn(['size','file','mismatch','version'].includes(err.message)?err.message:'file')}
  finally{wait('')}
 }
 function evaluate(e){
  e.preventDefault()
  if(!ready||busy)return
  wait('score')
  setTimeout(()=>{
   try{show(assess(batch,makeEntries(rows,common,mode),mode))}
   catch(err){notify(err.message)}finally{wait('')}
  },40)
 }
 const replies=rows.map(r=>parseReply(r.reply,batch?.id))
 const names=rows.map(r=>r.name.trim().toLowerCase()).filter(Boolean)
 const duplicate=new Set(names).size!==names.length
 const ready=batch&&common.trim()&&names.length===rows.length&&!duplicate&&replies.every(r=>r.p)
 const copiedText=copied?t('Zkopírováno','Copied'):t('Kopírovat zadání','Copy prompt')
 const formatHint=t('Použij nový chat pro každou variantu. Pošli všem totožné anglické zadání a vlož zpět celou odpověď.','Start a fresh chat for each entry. Send the same English prompt to each and paste back the complete reply.')
 return <div className="lab phiBench" lang={lang}>
  <LabNav lang={lang} onLanguage={language} active="benchmark"/>
  <main>
   <div className="btTop"><div>
    <div className="btKicker">Ω-A &nbsp; / &nbsp; {protocol}</div>
    <h1>AI <em>benchmark</em></h1>
    <p>{t('Kdo přesněji předpoví, kam se rozšíří změna jediného bitu? Sledujeme rozdíl mezi dvěma kopiemi sítě přesně po třech krocích.','Who can better predict where a one-bit change will spread? We compare two copies of each network exactly three steps later.')}</p>
   </div><div className="btStats">{[[12,t('sítí','networks')],[48,t('odhadů','forecasts')],['2–6',t('variant','entries')]].map(([n,k])=><div key={n}><b>{n}</b>{k}</div>)}</div></div>
   <div className="btTools">
    <span className="btCode">{batch?.id||'Ω-A'}</span>
    <input ref={file} type="file" accept=".json,application/json" hidden onChange={openFile}/>
    <button type="button" disabled={!!busy||!batch} onClick={()=>file.current?.click()}><FolderOpen/>{busy==='file'?t('Ověřuji…','Checking…'):t('Načíst výsledek JSON','Open result JSON')}</button>
    <button type="button" disabled={!!busy||!batch} onClick={reset}><RotateCcw/>{t('Nová série','New series')}</button>
   </div>
   {fileError&&<p role="alert" className="btAlert">{errors[fileError]}</p>}
   {!local&&<p role="alert" className="btAlert">{t('Úložiště není dostupné. Kartu nezavírej ani neobnovuj.','Storage unavailable. Keep this tab open and do not reload.')}</p>}
   {!result?<form className="btGrid" onSubmit={evaluate} aria-busy={!!busy}>
    <aside>
     <h2><span>1</span>{t('Zvol porovnání','Choose a comparison')}</h2>
     <div className="btSwitch">{[['models',t('Modely','Models')],['configs',t('Konfigurace','Settings')]].map(([k,title])=><button type="button" key={k} aria-pressed={mode===k} disabled={!!busy} onClick={()=>{
       if(k!==mode){
        if(dirty&&!confirm(t('Změna režimu vymaže názvy a odpovědi. Pokračovat?','Changing mode will clear labels and replies. Continue?')))return
        choose(k);commonSet('');fill(pair());notify('')
       }
      }}>{title}</button>)}</div>
     <p>{models?t('Porovnej více modelů ve stejném režimu.','Compare different models using identical settings.'):t('Změň nastavení jednoho modelu.','Compare settings on a single model.')}</p>
     <label>{models?t('Společné nastavení','Shared settings'):model}<input disabled={!!busy} value={common} maxLength={300} onChange={e=>{commonSet(e.target.value);notify('')}} placeholder={models?t('Výchozí režim, bez nástrojů','Default mode, no tools'):t('Název a konkrétní verze','Model name and exact version')}/></label>
     <h2 className="btSplit"><span>2</span>{t('Pošli zadání','Send the prompt')}</h2>
     <p>{formatHint}</p>
     <button type="button" className="btPrimary" disabled={!prompt||!!busy} onClick={clip}>{copied?<Check/>:<Copy/>}{copiedText}</button>
     <details ref={source}><summary>{t('Zobrazit zadání','View prompt')}</summary><textarea value={prompt} aria-label={t('Zadání','Prompt')} rows={10} readOnly onFocus={e=>e.target.select()}/></details>
     <Method t={t}/>
     <p className="btSmall"><LockKeyhole/>{t('Výpočet i uložení probíhají v této kartě. Zadání posíláš vybraným modelům ručně. Nezadávej klíče ani osobní údaje.','Scoring and storage stay in this tab. You send the prompt manually. Never enter keys or personal data.')}</p>
    </aside>
    <section>
     <h2><span>3</span>{t('Vlož odpovědi','Enter responses')}</h2>
     <p>{t('Hlavní dvojici A a B zvol předem. Každá varianta má jeden pokus bez nástrojů a limit 1 024 výstupních tokenů. Dodržení limitu kontroluješ ty.','Choose the primary pair A and B in advance. Each entry gets one attempt without tools and a 1,024 output token limit. You control adherence.')}</p>
     <div className="btRows">{rows.map((r,i)=>{
      const check=replies[i]
      return <fieldset key={i} disabled={!!busy}>
       <legend>{letters[i]}</legend>
       <label>{models?model:cfg}<input value={r.name} maxLength={300} placeholder={models?t('Název a verze','Name and version'):i===0?t('Výchozí režim','Default mode'):t('Popis změny nastavení','Describe the setting')} onChange={e=>change(i,'name',e.target.value)}/></label>
       <label>{t('Odpověď','Response')} · JSON<textarea value={r.reply} rows="4" maxLength={12000} spellCheck="false" aria-invalid={!!r.reply&&!check.p} aria-describedby={r.reply?'report-'+i:undefined} placeholder={'{"id":"'+(batch?.id||'PHI-…')+'", "p":[…]}'} onChange={e=>change(i,'reply',e.target.value)}/></label>
       {r.reply&&<div role="status" id={'report-'+i} className={check.p?'btOk':'btError'}>{check.p?'✓ 48 / 48':errors[check.error]}</div>}
      </fieldset>
     })}</div>
     <div className="btActions">
      {rows.length<6&&<button type="button" disabled={!!busy} onClick={()=>fill([...rows,blank()])}><Plus/>{t('Další varianta','Add entry')}</button>}
      {rows.length>2&&<button type="button" disabled={!!busy} onClick={()=>{
       const last=rows.at(-1)
       if(!last.name&&!last.reply||confirm(t('Odebrat poslední variantu i s odpovědí?','Remove the last entry and its response?')))fill(rows.slice(0,-1))
      }}><Trash2/>{t('Odebrat','Remove')} {letters[rows.length-1]}</button>}
     </div>
     {(duplicate||warn)&&<p role="alert" className="btError">{errors[duplicate?'labels':warn]||t('Zkontroluj odpovědi.','Check your entries.')}</p>}
     <div className="btSeal">
      <span aria-live="polite">{replies.filter(r=>r.p).length} / {rows.length} {t('odpovědí','responses')}</span>
      <button className="btPrimary" type="submit" disabled={!ready||!!busy}><LockKeyhole/>{busy==='score'?t('Počítám…','Scoring…'):t('Uzavřít a vyhodnotit','Lock & score')}</button>
     </div>
     <p className="btSmall">{replies.every(r=>r.p)&&!ready&&!duplicate?errors.label:t('Po uzavření už odpovědi nezměníš. Identitu modelů ani průběh chatů stránka neověřuje.','Entries lock on scoring. The page cannot verify the models or chat history.')}</p>
    </section>
   </form>:<div className="btGrid btResults" ref={summary} tabIndex={-1}>
    <section>
     {imported&&<div className="btVerified" role="status"><FileCheck2/>{t('Přepočet souhlasí se souborem','Recalculation matches the file')}</div>}
     <Scores result={result} lang={lang} t={t}/>
    </section>
    <aside>
     <div className="btKicker">{batch.id}</div>
     <h2>{models?t('Společné nastavení','Shared settings'):model}</h2>
     <p>{common}</p>
     {result.note&&<details><summary>{t('Poznámka autora souboru','File author’s note')}</summary><p>{result.note}</p></details>}
     <details><summary>{t('Původní zadání','Original prompt')}</summary><textarea rows={9} aria-label={t('Zadání','Prompt')} readOnly value={prompt} onFocus={e=>e.target.select()}/></details>
     <h2 className="btSplit">{t('Uchovej výsledek','Keep the result')}</h2>
     <p>{t('JSON uchovává zadání, sítě, předpovědi i skóre. Při načtení znovu spočítáme všechny výsledky. Shoda ověřuje výpočet. Původ odpovědí určit neumíme.','The JSON stores the prompt, networks, forecasts and scores. Opening it reruns the calculations. A match checks consistency. It cannot verify who supplied the forecasts.')}</p>
     <button type="button" className="btPrimary" onClick={()=>save(result)}><Download/>{t('Stáhnout JSON','Download JSON')}</button>
     <p className="btSmall">{t('Pro další porovnání použij novou sérii s čerstvými sítěmi.','Use a fresh series with new networks for the next comparison.')}</p>
    </aside>
   </div>}
   <footer>{t('Pilot inspirovaný Teorií Φ měří přesnost předpovědi v simulaci. Nevypovídá o vědomí modelů ani o fyzikální platnosti teorie.','Inspired by Φ Theory, this pilot measures forecast accuracy in a simulation. It cannot establish model consciousness or physical validity of the theory.')}</footer>
  </main>
 </div>
}
