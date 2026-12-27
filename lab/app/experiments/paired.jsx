'use client'

import {useId,useRef,useState} from 'react'
import {Download,FileUp,FlaskConical,Check,LockKeyhole} from 'lucide-react'
import {parsePairs,signTest,textLimit} from '../../lib/paired.mjs'

const sample='A;B\n280;252\n307;290\n315;318\n334;314\n259;235\n340;324\n278;251\n315;315\n299;277\n327;302\n321;308\n293;279'
const empty={hypothesis:'',unit:'',direction:'gt',raw:'',header:false}
const example={raw:sample,unit:'ms',direction:'lt',header:false}

function save(data){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  a.download='matrix-phi-pairs-'+(data.example?'example-':'')+data.createdUTC.slice(0,10)+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),8000)
}

function Findings({report,cs,target}){
  const t=(cz,en)=>cs?cz:en
  const {result:r,unit,direction,pairs}=report
  const format=n=>Intl.NumberFormat(cs?'cs-CZ':'en-US',{maximumSignificantDigits:6,notation:Math.abs(n)>=1e7||n!==0&&Math.abs(n)<.0001?'scientific':'standard'}).format(n)
  const pText=r.p===null?'—':format(r.p)
  const verdict={
    supported:t('Výsledek podporuje zvolený směr','The result supports your predicted direction'),
    opposite:t('Výsledek podporuje opačný směr','The result supports the opposite direction'),
    uncertain:t('Směr není průkazný','No clear direction'),
    tied:t('Všechny páry se shodují','All pairs are tied')
  }[r.decision]
  const groups=[
    ['higher',t('B vyšší','B higher'),r.higher],
    ['tied',t('Shoda','Tied'),r.tied],
    ['lower',t('B nižší','B lower'),r.lower]
  ]
  return <section className="ps-results" tabIndex={-1} ref={target} aria-label={t('Výsledky testu','Test results')}>
    <div className="ps-line">
      <span className="ps-tag">{report.example?t('Fiktivní příklad','Fictional example'):t('Vlastní měření','Your measurements')}</span>
      <button type="button" className="ps-link" onClick={()=>save(report)}><Download/>{t('Stáhnout JSON','Export JSON')}</button>
    </div>
    <h2>{verdict}</h2>
    <p>{r.n===0?t('Po vyloučení shod nezbyly žádné páry pro test.','There are no pairs left to test after excluding ties.'):
      t('Z '+r.n+' dvojic bez shody vyšlo B vyšší v '+r.higher+' a nižší v '+r.lower+' případech.','Among '+r.n+' non-tied pairs, B was higher in '+r.higher+' and lower in '+r.lower+'.')}
      {' '}{r.n>0&&(direction==='gt'?t('Očekáváš častěji vyšší B.','You predicted B would be higher more often.'):t('Očekáváš častěji nižší B.','You predicted B would be lower more often.'))}</p>
    <div className="ps-breakdown">
      <div>
        <div className="ps-meter" aria-hidden="true">{groups.map(([k,,v])=><i key={k} className={'ps-'+k} style={{width:100*v/r.count+'%'}}/>)}</div>
        <div className="ps-key">{groups.map(([k,label,v])=><span key={k}><i className={'ps-'+k}/>{label} <b>{v}</b></span>)}</div>
      </div>
      <div><small>{t('Medián B − A se shodami','Median B − A with ties')}</small><strong>{format(r.median)} {unit}</strong></div>
      <div><small>{t('Oboustranné p','Two-sided p')}</small><strong>{pText}</strong></div>
    </div>
    <p className="ps-help">{t('Test hodnotí četnost kladných a záporných rozdílů. Velikost změny popisuje medián.','The test uses the counts of positive and negative differences. The median describes the size of the change.')}</p>
    <details><summary>{t('Zobrazit jednotlivé páry','View all pairs')} ({r.count})</summary>
      <div className="ps-table" tabIndex={0} role="region" aria-label={t('Tabulka hodnot','Measurements')}>
        <table><thead><tr>{[t('Pár','Pair'),'A','B','B − A'].map(k=><th key={k} scope="col">{k}</th>)}</tr></thead>
          <tbody>{pairs.map(([a,b],i)=><tr key={i}><th scope="row">{i+1}</th><td>{String(a)}</td><td>{String(b)}</td><td>{format(r.diffs[i])}</td></tr>)}</tbody>
        </table>
      </div>
    </details>
  </section>
}

export default function Paired({lang}){
  const [draft,setDraft]=useState(empty),[demo,showDemo]=useState(false),[report,setReport]=useState(null)
  const [fileError,fileFail]=useState(''),[loading,load]=useState(false)
  const target=useRef(null),input=useRef(null),help=useId()
  const cs=lang==='cs',t=(cz,en)=>cs?cz:en
  const exHyp=t('Po zapnutí mezipaměti (B) se stránky častěji načtou rychleji než bez ní (A).','Pages will load faster more often with caching enabled (B) than without it (A).')
  const current=demo?{...example,hypothesis:exHyp}:draft
  const {direction,header,raw,hypothesis,unit}=current
  const messages={
    limit:t('Vlož nejvýš 500 párů a 100 kB dat.','Use up to 500 pairs and 100 kB of data.'),
    empty:t('Vlož alespoň jeden úplný pár.','Add at least one complete pair.'),
    number:t('Obě hodnoty musí být platná čísla.','Both values must be valid numbers.'),
    format:t('Zkontroluj uvozovky na řádku.','Check the quotation marks in this row.'),
    columns:t('Zadej dvě hodnoty na řádek a používej stejný oddělovač.','Use two values per row and a consistent separator.'),
    header:t('První řádek musí obsahovat dva názvy. U čísel zruš volbu záhlaví.','Use two column names in the header. For numbers, uncheck the header option.'),
    file:t('Soubor nelze načíst. Použij CSV nebo text v UTF-8.','Unable to open the file. Use UTF-8 CSV or text.')
  }
  let parsed=null,error=null
  try{parsed=parsePairs(raw,header)}catch(err){error=err}
  function edit(changes){setReport(null);fileFail('');setDraft(prev=>({...prev,...changes}))}
  function toggle(){setReport(null);fileFail('');showDemo(!demo)}
  async function upload(e){
    const file=e.target.files?.[0]
    if(!file)return
    e.target.value=''
    if(file.size>textLimit){fileFail('limit');return}
    load(true)
    try{
      const data=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
      if(!data.trim()||data.includes('\0'))throw Error()
      edit({raw:data,header:false})
    }catch{fileFail('file')}finally{load(false)}
  }
  function evaluate(e){
    e.preventDefault()
    if(!parsed||loading||fileError)return
    const result=signTest(parsed.pairs,direction)
    setReport({
      protocol:'MATRIX Φ · Paired sign test v1',createdUTC:new Date().toISOString(),
      example:demo,hypothesis:hypothesis.trim(),direction,unit:unit.trim(),
      method:'Exact two-sided sign test, equal probabilities conditional on non-ties. Double the smaller inclusive binomial tail, capped at 1. Independent pairs required. Ties omitted from the test, included in the median B minus A. Direction gt predicts B > A more often, lt predicts B < A more often.',
      alpha:0.05,criterion:'p < alpha and observed direction matches the prediction. Exploratory analysis.',
      ...parsed,result
    })
    requestAnimationFrame(()=>target.current?.focus())
  }
  return <div className="ps-box">
    <form className="ps-layout" onSubmit={evaluate}>
      <section className="ps-plan">
        <div className="ps-line"><span className="ps-tag">{demo?t('Fiktivní příklad','Fictional example'):t('Párový test','Paired test')}</span>
          <button type="button" className="ps-link" disabled={loading} onClick={toggle}><FlaskConical/>{demo?t('Zpět k mým datům','Back to my data'):t('Vyzkoušet ukázku','Try example')}</button>
        </div>
        <h2>{t('Co očekáváš?','What do you expect?')}</h2>
        <p>{t('V každém řádku porovnej stejnou věc za podmínek A a B. Jednotlivé páry musí být navzájem nezávislé.','Compare the same item under conditions A and B in each row. Each pair must be independent of all the others.')}</p>
        <label className="ps-field">{t('Hypotéza','Hypothesis')}
          <textarea rows={3} value={hypothesis} placeholder={exHyp} maxLength={600} readOnly={demo} onChange={e=>edit({hypothesis:e.target.value})}/>
        </label>
        <div className="ps-options">
          <fieldset><legend>{t('Častější výsledek','Expected more often')}</legend>
            <div className="ps-choice">{['gt','lt'].map((k,i)=><button type="button" disabled={demo} key={k} aria-pressed={direction===k} onClick={()=>edit({direction:k})}>{i?t('B nižší','B lower'):t('B vyšší','B higher')}</button>)}</div>
          </fieldset>
          <label className="ps-field">{t('Jednotka','Unit')}<input type="text" maxLength={24} value={unit} placeholder={t('např. ms','e.g. ms')} readOnly={demo} onChange={e=>edit({unit:e.target.value})}/></label>
        </div>
        <p className="ps-help">{t('Testuje se zvolený směr. Text hypotézy a jednotka slouží jako poznámka v exportu.','The test evaluates the selected direction. Your hypothesis text and unit are notes for the export.')}</p>
      </section>
      <section className="ps-data">
        <div className="ps-line"><h2>{t('Měření A a B','Measurements A and B')}</h2>
          {!demo&&<><input hidden type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" ref={input} onChange={upload}/>
          <button type="button" className="ps-link" disabled={loading} onClick={()=>input.current?.click()}><FileUp/>{loading?t('Načítám…','Loading…'):t('Načíst CSV','Open CSV')}</button></>}
        </div>
        <p id={help}>{demo?t('Ukázková doba načtení 12 různých stránek v milisekundách. Hodnoty jsou vymyšlené.','Example load times for 12 different pages in milliseconds. These values are fictional.'):t('Vlož dva sloupce z tabulky nebo soubor s až 500 páry. Odděl je tabulátorem, středníkem nebo čárkou. Pro desetinnou čárku použij tabulátor či středník.','Paste two spreadsheet columns or load up to 500 pairs. Separate fields with tabs, semicolons or commas. Use tabs or semicolons for decimal commas.')}</p>
        <textarea className="ps-raw" spellCheck={false} aria-label={t('Páry hodnot A a B','Paired A and B values')} aria-describedby={help} readOnly={demo||loading} rows={7} placeholder={'A;B\n280;252\n307;290\n315;318'} value={raw} onChange={e=>edit({raw:e.target.value})}/>
        {!demo&&<label className="ps-check"><input type="checkbox" checked={header} disabled={loading} onChange={e=>edit({header:e.target.checked})}/>{t('První řádek obsahuje názvy sloupců','First row contains column names')}</label>}
        <div aria-live="polite" className="ps-feedback">
          {fileError?<div className="ps-warning">{messages[fileError]} <button type="button" onClick={()=>fileFail('')}>{t('Zavřít','Dismiss')}</button></div>:parsed?<div className="ps-ok"><Check size={16}/>{t('Počet párů','Pairs')} {parsed.pairs.length}{parsed.labels?' · '+parsed.labels.join(' / '):''}</div>:raw&&error?<div className="ps-warning">{error.line>0?t('Řádek ','Row ')+error.line+'. ':''}{messages[error.message]||messages.format}</div>:null}
        </div>
        <button className="ps-run" type="submit" disabled={!parsed||loading||!!fileError}>{demo?t('Vyhodnotit ukázku','Test the example'):t('Vyhodnotit měření','Test the data')}</button>
        <p className="ps-privacy"><LockKeyhole size={15}/>{t('Výpočet probíhá jen v tomto prohlížeči.','Calculations stay in this browser.')}</p>
      </section>
    </form>
    {report&&<Findings report={report} cs={cs} target={target}/>}
    <details className="ps-method"><summary>{t('Jak funguje přesný znaménkový test','How the exact sign test works')}</summary>
      <p>{t('Předem zvol, zda má v párech častěji vycházet vyšší nebo nižší B. U každé dvojice počítáme znaménko B − A. Shody v testu vynecháváme. Nulová hypotéza předpokládá, že mezi neshodnými páry mají obě znaménka stejnou šanci.','Choose whether B should more often be higher or lower before testing. We count the sign of B − A for each pair and omit ties. The null hypothesis gives both signs equal probability among non-tied pairs.')}</p>
      <p>{t('Hodnota p je za tohoto předpokladu pravděpodobnost alespoň tak výrazné převahy kteréhokoli směru. Počítáme ji z binomického rozdělení. Výsledek podporuje očekávání, pokud p < 0,05 a převládá zvolený směr. Bez neshodných párů nelze test vyhodnotit.','Under this assumption, p is the probability of at least as much imbalance in either direction. We compute it from the binomial distribution. The result supports your expectation when p < 0.05 and the chosen direction dominates. If all observations tie, the test cannot be evaluated.')}</p>
      <p>{t('Při opakovaném zkoušení stejných dat roste riziko náhodného nálezu. Výsledek sám neurčuje příčinu změny. JSON obsahuje i původní čísla, před sdílením jej zkontroluj.','Repeated tests on the same data raise the risk of a chance finding. The result alone cannot establish causation. The JSON includes your original numbers, so check it before sharing.')}</p>
    </details>
  </div>
}
