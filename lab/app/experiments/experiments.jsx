'use client'
import {useEffect,useRef,useState} from 'react'
import {Network,Table2} from 'lucide-react'
import LabNav from '../lab-nav'
import Series from './series'
import Paired from './paired'
export default function Experiments(){
 const [lang,setLang]=useState('en'),[mode,setMode]=useState('model')
 const cs=lang==='cs',t=(a,b)=>cs?a:b
 const [running,block]=useState(false)
 const start=useRef(false)
 useEffect(()=>{
  const q=new URLSearchParams(location.search)
  setLang(q.get('lang')==='cs'||(!q.has('lang')&&/^(cs|sk)/.test(navigator.language))?'cs':'en')
  if(q.get('mode')==='data')setMode('data')
  start.current=true
 },[])
 useEffect(()=>{
  document.documentElement.lang=lang
  document.title='MATRIX Φ · '+(cs?'Test hypotézy':'Hypothesis lab')
 },[lang,cs])
 function select(m){
  if(!start.current||running)return
  setMode(m)
  const u=new URL(location.href)
  if(m==='data')u.searchParams.set('mode','data')
  else u.searchParams.delete('mode')
  history.replaceState(history.state,'',u)
 }
 return <div className="lab phiTrials" lang={lang}>
  <LabNav lang={lang} onLanguage={setLang} active="experiments"/>
  <main>
   <div className="ht-head">
    <div><h1>{t('Test ','Hypothesis ')}<em>{t('hypotézy','lab')}</em></h1>
     <p>{mode==='model'?t('Co se změní, když do jedné ze dvou shodných sítí zasáhneš? Urči předpověď a ověř ji na více dvojicích.','What changes if you intervene in one of two identical networks? Set a prediction and test it across multiple pairs.'):t('Porovnej dvě měření stejné věci za podmínek A a B. Zjisti, jestli se změny napříč páry opakují ve stejném směru.','Measured the same thing under two conditions? Compare A and B within each pair.')}</p>
    </div>
    <div className="ht-switch" role="group" aria-label={t('Zdroj dat','Data source')}>
     <button type="button" disabled={running} aria-pressed={mode==='model'} onClick={()=>select('model')}><Network/>{t('Simulace Φ','Φ simulation')}</button>
     <button type="button" disabled={running} aria-pressed={mode==='data'} onClick={()=>select('data')}><Table2/>{t('Vlastní data','Your data')}</button>
    </div>
   </div>
   <div hidden={mode!=='model'}><Series lang={lang} block={block}/></div>
   <div hidden={mode!=='data'}><Paired lang={lang}/></div>
   <footer>{t('Výpočet běží v tomto prohlížeči. Výsledky si před odchodem stáhni.','Calculations run in this browser. Download your results before leaving.')}<a href={'/benchmark?lang='+lang}>AI benchmark</a></footer>
  </main>
 </div>
}
