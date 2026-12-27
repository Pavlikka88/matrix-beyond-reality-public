'use client'
import {Orbit,ChartNoAxesColumn,FlaskConical} from 'lucide-react'
export default function LabNav({lang,onLanguage,active}){
 const cs=lang==='cs'
 const pages=[
  ['simulation','/',Orbit,cs?'Simulace':'Simulation'],
  ['benchmark','/benchmark',ChartNoAxesColumn,'AI benchmark'],
  ['experiments','/experiments',FlaskConical,cs?'Hypotézy':'Hypotheses']
 ]
 function set(l){
  const u=new URL(location.href)
  u.searchParams.set('lang',l)
  window.history.replaceState(window.history.state,'',u)
  onLanguage(l)
 }
 return <div className="mx-header">
  <a className="mx-logo" href={'/?lang='+lang} aria-label="MATRIX Φ"><img src="/favicon.svg" height="41" width="41" alt=""/>MATRIX <span>Φ</span></a>
  <nav aria-label={cs?'Laboratoř':'Laboratory'}>{pages.map(([id,path,Icon,label])=><a key={id} href={path+'?lang='+lang} aria-current={active===id?'page':undefined}><Icon aria-hidden="true"/>{label}</a>)}</nav>
  <div className="locales" role="group" aria-label={cs?'Jazyk':'Language'}>{['cs','en'].map(l=><button type="button" key={l} aria-pressed={lang===l} onClick={()=>set(l)}>{l.toUpperCase()}</button>)}</div>
 </div>
}
