'use client'
import {useState,useRef,useEffect} from 'react'
import {Dices,Link2,Download,Upload,ChevronDown,Play,Square,Check,FlaskConical,RefreshCcw,FileText,Brain,Radio,ScanEye,CircleDot} from 'lucide-react'
import {trial,summarize} from '../../lib/trials.mjs'
import {defaults,presets,parseInput,fromURL,linkFor,asCsv,validateFile,matches} from '../../lib/trial-protocol.mjs'
import Trace,{fmt} from './trace'
const nodes=Array.from({length:24},(_,i)=>i+1)
const kinds=['bit','memory','noise','sigma']
const icons=[CircleDot,Brain,Radio,ScanEye]
function download(content,extension,seed){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([content],{type:extension==='json'?'application/json':'text/csv;charset=utf-8'}))
 a.download='MATRIX-Phi-H1-'+seed+'.'+extension
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)
}
function Select({title,value,onChange,options}){
 return <label><span>{title}</span><div className="ht-select"><select value={value} onChange={e=>onChange(e.target.value)}>{options.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><ChevronDown size={16}/></div></label>
}
function Split({kind,node,lang}){
 const cs=lang==='cs'
 return <div className="ht-split" aria-hidden="true">
  <svg viewBox="0 0 345 112" fill="none">
   <path d="M56 56H89C112 56 107 23 137 23H276M89 56C112 56 107 89 137 89H276" stroke="#48718a" strokeWidth="1.5"/>
   <path d="M143 23H273M143 89H273" stroke="#8acfde" strokeDasharray="1 9" strokeWidth="4" strokeLinecap="round"/>
   {[[36,56,'#9cc8ff'],[297,23,'#94f4d5'],[297,89,'#ffc586']].map(([x,y,c],k)=><g key={k} transform={'translate('+x+' '+y+')'}>
    <circle r="21" fill={c+'0f'} stroke={c} strokeOpacity=".3"/>
    <path d="M-11 0L-3 -12L12 -3L8 10L-7 11Z M-11 0L12 -3M-3 -12L8 10" stroke={c} strokeOpacity=".55"/>
    {[[-11,0],[-3,-12],[12,-3],[8,10],[-7,11]].map(([a,b],i)=><circle cx={a} cy={b} key={i} r="2.8" fill={c}/>)}
    {k>0&&<text x="27" y="5" fill={c} fontSize="16">{k===1?'A':'B'}</text>}
   </g>)}
   <text x="180" y="61" fill="#bdd2e5" fontSize="14" textAnchor="middle">{kind==='bit'?(cs?'Uzel ':'Node ')+node:cs?'Zásah v B':'Intervention in B'}</text>
  </svg>
 </div>
}
export default function Series({lang,block}){
 const [p,set]=useState(defaults),[note,write]=useState(''),[run,progress]=useState(null),[report,result]=useState(null)
 const [error,warn]=useState(''),[notice,tell]=useState(''),[fallback,show]=useState('')
 const upload=useRef(),counter=useRef(0),out=useRef(),busy=run!==null
 const cs=lang==='cs',t=(a,b)=>cs?a:b
 useEffect(()=>{
  try{set(fromURL(location.search))}catch{warn('url')}
  return ()=>{counter.current++}
 },[])
 const labels=[t('Otočit bit','Flip a bit'),t('Bez paměti','Memory off'),t('Náhodný šum','Random noise'),t('Kontrola','Control')]
 const desc=[t('V kopii B jednou otočíme poslední bit uzlu ','Flip the latest bit once in B at node ')+p.node+'.',t('B dál zapisuje paměť M, ale její hodnota už neovlivní rozhodování.','B keeps updating memory M but no longer uses it to make decisions.'),t('B volí v každém kroku nové náhodné bity místo původního pravidla.','B chooses fresh random bits at each step instead of using the original rule.'),t('V B se změní pouze diagnostické veličiny Σ, L a Ι. Očekáváme stejný výstup.','Only the diagnostics Σ, L and Ι change in B. We expect identical outputs.')]
 const hints={
  seed:t('Zadej celé počáteční číslo od 1 do 2 147 483 647.','Enter an integer seed between 1 and 2,147,483,647.'),
  threshold:p.metric==='bits'?t('Mez musí být číslo od 0 do 100.','Enter a threshold from 0 to 100.'):t('Pro ΔΦ použij mez mezi −1 a 1.','Use a threshold from −1 to 1 for ΔΦ.'),
  impossible:t('Tento směr za zadanou mezí není možný. Změň mez nebo směr.','This direction is impossible at that threshold. Adjust the threshold or direction.'),
  url:t('Odkaz nemá platný plán H1.0. Zobrazuji základní nastavení.','This link has no valid H1.0 plan. Default settings shown.'),
  verify:t('Přepočet nesouhlasí s uloženými čísly. Výsledek souboru nebyl převzat.','The recomputed values do not match. The file result was not accepted.'),
  file:t('Vyber platný export JSON z pokusu H1.0 o velikosti do 2 MB.','Select a valid H1.0 JSON export of at most 2 MB.'),
  failed:t('Pokus se nedokončil. Zkontroluj parametry a spusť ho znovu.','The run did not finish. Check settings and retry.')
 }
 function clear(){warn('');show('');tell('')}
 function patch(change){set(s=>({...s,...change}));clear()}
 function check(){try{return parseInput(p)}catch(e){warn(hints[e.message]?e.message:'failed');return null}}
 function focus(el){setTimeout(()=>{el.current?.focus({preventScroll:true});el.current?.scrollIntoView({block:'nearest'})},50)}
 function unlock(){progress(null);block(false)}
 function stop(){counter.current++;unlock();tell('cancel')}
 async function begin(plan,source=null){
  if(!plan||busy)return
  const id=++counter.current
  block(true);clear();progress({i:0,n:plan.n});const rows=[]
  const lockedNote=source?source.hypothesis:note.trim()
  const at=new Date().toISOString()
  try{
   for(let i=0;i<plan.n;i++){
    await new Promise(resolve=>setTimeout(resolve,12))
    if(counter.current!==id)return
    rows.push(trial(plan,i));progress({i:i+1,n:plan.n})
   }
   const answer=summarize(plan,rows)
   if(source&&!matches(answer,source))throw Error('verify')
   set(plan);write(lockedNote)
   result({...answer,hypothesis:lockedNote,startedAt:at,completedAt:new Date().toISOString()})
   if(source)tell('verified')
   focus(out)
  }catch(e){warn(e.message==='verify'?'verify':'failed')}
  finally{if(id===counter.current)unlock()}
 }
 async function file(e){
  const f=e.target.files?.[0];e.target.value=''
  if(!f||busy)return
  const turn=counter.current
  try{
   if(f.size>2e6)throw Error()
   const submitted=JSON.parse(await f.text()),q=validateFile(submitted)
   if(turn!==counter.current||note.trim()&&!confirm(t('Nahradit aktuální poznámku poznámkou ze souboru?','Replace your current note with the file note?')))return
   await begin(q,submitted)
  }catch{warn('file')}
 }
 async function share(){
  const q=check();if(!q)return
  const url=location.origin+linkFor(q,lang)
  try{await navigator.clipboard.writeText(url);tell('link')}catch{show(url)}
 }
 const bits=p.metric==='bits',kind=kinds.indexOf(p.kind)
 let valid
 try{valid=parseInput(p)}catch{}
 const format=v=>fmt(v,lang,bits?3:7)+(bits?' %':'')
 const prediction=valid?(bits?t('Průměrný podíl rozdílných bitů','The mean fraction of different bits'):t('Průměrný rozdíl Φ (B − A)','The mean difference in Φ (B − A)'))+(p.direction==='gt'?t(' bude větší než ',' will be greater than '):t(' bude menší než ',' will be less than '))+format(valid.threshold)+'.':t('Zkontroluj mez, směr a počáteční číslo.','Check the threshold, direction and seed.')
 const dec={supported:t('Výsledek podporuje předpověď','Supports the prediction'),opposite:t('Výsledek ukazuje opačný směr','Points in the opposite direction'),uncertain:t('Výsledek je neprůkazný','Inconclusive')}
 const sharing=<><button className="ht-action" type="button" disabled={busy} onClick={share}>{notice==='link'?<Check/>:<Link2/>}{notice==='link'?t('Odkaz zkopírován','Link copied'):t('Sdílet plán','Share plan')}</button>
  {fallback&&<input aria-label={t('Odkaz na plán','Plan link')} readOnly onFocus={e=>e.target.select()} value={fallback}/>}</>
 return <section className="ht-series" aria-label="Ω-A H1.0">
  {!report?<div className="ht-layout">
   <form onSubmit={e=>{e.preventDefault();begin(check())}} noValidate>
    <fieldset disabled={busy}>
     <legend>{t('Co změníš v kopii B?','What changes in copy B?')}</legend>
     <div className="ht-kinds">{kinds.map((k,i)=>{const Icon=icons[i];return <button key={k} type="button" aria-pressed={p.kind===k} onClick={()=>{if(k!==p.kind)patch(presets[k])}}><Icon/>{labels[i]}</button>})}</div>
     <p className="ht-desc">{desc[kind]}</p>
     <div className="ht-controls">
      {kind===0&&<Select title={t('Uzel','Node')} value={p.node} options={nodes.map(i=>[i,i])} onChange={v=>patch({node:+v})}/>}
      <Select title={t('Kroky po zásahu','Steps after change')} value={p.steps} options={[12,24,48].map(i=>[i,i])} onChange={v=>patch({steps:+v})}/>
      <Select title={t('Dvojice sítí','Network pairs')} value={p.n} options={[8,16,32].map(i=>[i,i])} onChange={v=>patch({n:+v})}/>
     </div>
     <div className="ht-controls ht-grid-metric">
      <Select title={t('Měřená veličina','Measure')} value={p.metric} options={[['bits',t('Odlišné bity (%)','Different bits (%)')],['phi','ΔΦ (B − A)']]} onChange={v=>patch({metric:v,threshold:v==='bits'?10:0})}/>
      <Select title={t('Očekávání','Prediction')} value={p.direction} options={[['gt',t('Více než','Above')],['lt',t('Méně než','Below')]]} onChange={v=>patch({direction:v})}/>
      <label><span>{bits?t('Mez (%)','Limit (%)'):t('Mez ΔΦ','ΔΦ limit')}</span><input inputMode="text" autoComplete="off" maxLength={18} value={p.threshold} onChange={e=>patch({threshold:e.target.value})}/></label>
     </div>
     <label><span>{t('Vlastní hypotéza nebo zdůvodnění','Your hypothesis or reasoning')} <small>{t(' • nepovinné',' • optional')}</small></span><textarea rows={2} maxLength={400} value={note} onChange={e=>{write(e.target.value);clear()}} placeholder={t('Proč očekáváš právě tento výsledek?','What led to your prediction?')}/></label>
     <div className="ht-seed"><label><span>{t('Počáteční číslo','Starting seed')}</span><input type="text" inputMode="numeric" maxLength={10} value={p.seed} onChange={e=>patch({seed:e.target.value})}/></label>
      <button type="button" className="ht-action" onClick={()=>patch({seed:1+crypto.getRandomValues(new Uint32Array(1))[0]%2147483647})}><Dices/>{t('Nový vzorek','New sample')}</button></div>
    </fieldset>
   </form>
   <aside>
    <div className="ht-label"><FlaskConical/>Ω-A &nbsp; / &nbsp; H1.0</div>
    <h2>{t('Předpověď','Prediction')}</h2>
    <p className="ht-pred">{prediction}</p>
    <Split lang={lang} kind={p.kind} node={p.node}/>
    <p>{t('Každá síť má 24 uzlů. Po 12 krocích vytvoříme dvě kopie se stejnou řadou náhodných čísel. A běží beze změny.','Each network has 24 nodes. After 12 steps we make two copies with the same random draws. A runs without changes.')}</p>
    <div className="ht-scope">{p.n} {t('dvojic','pairs')} · {p.steps} {t('kroků','steps')} · {fmt(p.n*p.steps*24,lang)} {t('porovnání bitů','bit comparisons')}</div>
    {busy?<div className="ht-progress" role="status"><progress value={run.i} max={run.n}/><button type="button" className="ht-action" onClick={stop}><Square/>{t('Zastavit','Stop')} · {run.i}/{run.n}</button></div>:<button type="button" className="ht-go" onClick={()=>begin(check())}><Play fill="currentColor"/>{t('Spustit sérii','Run series')}</button>}
    {error&&<p role="alert">{hints[error]}</p>}
    {notice==='cancel'&&<p role="status">{t('Série zastavena. Neúplný vzorek se nehodnotí.','Series stopped. Incomplete samples are not scored.')}</p>}
    <div className="ht-actions">{sharing}<button type="button" className="ht-action" disabled={busy} onClick={()=>upload.current.click()}><Upload/>{t('Ověřit JSON','Verify JSON')}</button><input type="file" ref={upload} hidden accept=".json,application/json" onChange={file}/></div>
    <small>{t('Odkaz obsahuje pouze nastavení. Poznámku najdeš až ve staženém JSON.','The link contains settings only. Your note is included in the downloaded JSON.')}</small>
   </aside>
  </div>:<div className="ht-layout ht-results">
    <article tabIndex={-1} ref={out}>
     <div className="ht-label">{labels[kind]} {kind===0&&' · '+t('uzel ','node ')+p.node} · H1.0</div>
     <h2>{report.controlPassed===true?t('Kontrola bez rozdílu','Control matched'):report.controlPassed===false?t('Kontrola selhala','Control failed'):dec[report.decision]}</h2>
     {notice==='verified'&&<p role="status" className="ht-good">{t('Přepočet se shoduje s daty v souboru.','Recalculation matches the file data.')}</p>}
     <div className="ht-numbers"><div><span>{t('Průměr','Mean')}</span><b>{format(report.mean)}</b></div><div><span>{t('Přibližný 95% interval','Approx. 95% interval')}</span><b>{report.ci95?report.ci95.map(format).join(' – '):t('Bez rozptylu','No variation')}</b></div></div>
     <Trace lang={lang} report={report}/>
    </article>
    <aside><div className="ht-label">{t('Zadaný plán','Original plan')}</div><h2>{prediction}</h2>
     <p>{desc[kind]}</p>
     <div className="ht-scope">{p.n} {t('dvojic','pairs')} · {p.steps} {t('kroků','steps')} · Seed {p.seed}</div>
     {report.hypothesis&&<blockquote>{report.hypothesis}</blockquote>}
     <p>{report.ci95?report.decision==='uncertain'?t('Interval zahrnuje zadanou mez. Tato série směr nerozlišila.','The interval includes your threshold. The series did not resolve the direction.'):t('Celý interval leží na jedné straně meze. Výsledek platí pro tuto simulaci a vybraný vzorek.','The entire interval lies on one side of your threshold. This result is limited to this model and sample.'):t('Všechny dvojice daly stejnou hodnotu. Rozsah nejistoty zde nelze odhadnout.','All pairs gave the same value. Uncertainty cannot be estimated here.')}</p>
     {report.allIdentical&&<p>{t('Ve všech sledovaných krocích se shodují bity i Φ.','The observed bits and Φ matched at every measured step.')}</p>}
     <button type="button" className="ht-go" onClick={()=>download(JSON.stringify(report,null,2),'json',p.seed)}><Download/>{t('Stáhnout výsledek JSON','Download result JSON')}</button>
     <div className="ht-actions"><button type="button" className="ht-action" onClick={()=>download(asCsv(report),'csv',p.seed)}><FileText/>{t('Měření CSV','Data CSV')}</button>{sharing}</div>
     <small>{t('Odkaz sdílí jen nastavení. Výsledek lze znovu vypočítat z JSON.','Links share settings only. Recompute the result using its JSON.')}</small>
     <button type="button" className="ht-action ht-back" onClick={()=>{result(null);clear();window.scrollTo(0,0)}}><RefreshCcw/>{t('Upravit plán','Edit plan')}</button>
    </aside>
   </div>}
  <details className="ht-method"><summary>{t('Co vyhodnocujeme a kde jsou meze testu','How we evaluate the prediction and its limits')}</summary>
   <p>{t('Hodnotí se číselná předpověď. Volný text je poznámka. Neshoda je procento rozdílných bitů z 24 uzlů ve všech krocích po zásahu. Φ je průměr vzájemné informace z 276 dvojic uzlů podle jejich posledních 48 bitů. ΔΦ měří časový průměr Φ v B minus Φ v A.','The numeric prediction is scored. Free text is a note. Disagreement is the percentage of differing bits across 24 nodes and all post-intervention steps. Φ is the mean mutual information over 276 node pairs using their last 48 bits. ΔΦ is the time mean of Φ in B minus Φ in A.')}</p>
   <p>{t('Jedním pozorováním je celá dvojice sítí. Z průměrů pro různé počátky počítáme přibližný oboustranný 95% Studentův interval. Předpověď podpoří jen tehdy, když leží celý za mezí v očekávaném směru. Na opačné straně ukazuje proti ní. Při překryvu nebo nulovém rozptylu zůstává závěr neprůkazný. Kontrola se navíc vyhodnotí přímou shodou všech bitů a hodnot Φ.','One pair of networks is one observation. Across starts, we use an approximate two-sided 95% Student t interval for the mean. It supports the prediction only if it lies entirely beyond the threshold in the stated direction. The opposite side points against it. Overlap or zero variance is inconclusive. The control also checks exact agreement of all bits and Φ.')}</p>
   <p>{t('Výchozí číslo určuje celou sérii. Pro nový test zvol nový vzorek před spuštěním. Série sdílejí pravidla a vzor počátečních změn. Interval předpokládá přibližně nezávislé dvojice a u malých nebo zešikmených výběrů může být nepřesný. Opakované zkoušení mezí není zohledněno. Jde o průzkum modelu inspirovaného Teorií Φ. Sám o sobě neověří fyzikální zákon.','A seed determines the full series. Choose a new sample before a fresh test. The rules and starting perturbation pattern are shared. Intervals assume approximately independent pairs and may be unreliable in small or skewed samples. No adjustment for repeated threshold choices. This simulation explores a model inspired by Φ Theory. It cannot establish a physical law.')}</p>
  </details>
 </section>
}
