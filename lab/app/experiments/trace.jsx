'use client'
import {useState} from 'react'
export function fmt(v,lang,d=3){
 if(v!==0&&Math.abs(v)<10**(-d))return v.toExponential(2).replace('.',lang==='cs'?',':'.')
 return v.toLocaleString(lang==='cs'?'cs-CZ':'en-US',{maximumFractionDigits:d})
}
export default function Trace({report:r,lang}){
 const t=(a,b)=>lang==='cs'?a:b
 const [view,setView]=useState('steps'),[at,seek]=useState(0)
 const steps=view==='steps',bits=r.plan.metric==='bits'
 const format=v=>fmt(v,lang,bits?2:6)+(bits?' %':'')
 const d=steps?r.series:r.rows,values=d.map(x=>x.value)
 const ref=r.plan.threshold
 const lo=Math.min(...values,ref,0),hi=Math.max(...values,ref,0)
 const span=hi-lo||(bits?1:.001)
 const top=hi+span*.10,bot=lo-span*.06
 const ticks=hi===lo?[0]:[lo,(hi+lo)/2,hi]
 const scale=v=>v===0?'0':Math.abs(v)<.001?v.toExponential(1).replace('.',lang==='cs'?',':'.'):fmt(v,lang,bits?1:4)
 const X=i=>9+(i+.5)*(582/d.length),Y=v=>16+(top-v)/(top-bot)*154
 const line=values.map((v,i)=>[X(i),Y(v)].join(',')).join(' ')
 const field=steps?t('Krok','Step'):t('Dvojice','Pair')
 const focus=Math.min(d.length-1,at)
 return <div className="ht-chart">
  <div className="ht-chart-bar">
   <h3>{bits?t('Podíl rozdílných bitů','Bit disagreement'):t('Rozdíl Φ mezi B a A','Difference in Φ, B − A')}</h3>
   <div role="group" aria-label={t('Zobrazit podle','Group by')}>{[['steps',t('Kroky','Steps')],['runs',t('Dvojice','Pairs')]].map(([k,l])=><button type="button" key={k} aria-pressed={view===k} onClick={()=>{seek(0);setView(k)}}>{l}</button>)}</div>
  </div>
  <div className="ht-legend"><span>{steps?t('Průměr všech dvojic v kroku','Mean per step across pairs'):t('Průměr všech kroků ve dvojici','Mean per pair across steps')}</span><span>{t('Mez','Threshold')} {format(ref)}</span></div>
  <div className="ht-scaled">
  <div className="ht-axis" aria-hidden="true">{ticks.map((v,i)=><span key={i} style={{top:(100*Y(v)/184)+'%'}}>{scale(v)}{bits?' %':''}</span>)}</div>
  <div className="ht-plot" onPointerMove={e=>{if(e.pointerType==='touch')return;const b=e.currentTarget.getBoundingClientRect();seek(Math.min(d.length-1,Math.max(0,Math.floor(((e.clientX-b.left)/b.width*600-9)/582*d.length))))}}>
   <svg viewBox="0 0 600 184" preserveAspectRatio="none" aria-hidden="true">
    {ticks.map((v,i)=><path key={i} d={'M0 '+Y(v)+'H600'} stroke="#253749" strokeDasharray="3 5"/>)}
    <path d={'M0 '+Y(0)+'H600'} stroke="#475d73"/>
    {steps?<><polygon points={X(0)+','+Y(0)+' '+line+' '+X(d.length-1)+','+Y(0)} fill="#7cf9ca14"/><polyline fill="none" stroke="#90eed5" strokeWidth="2.3" vectorEffect="non-scaling-stroke" points={line}/></>:values.map((v,i)=><rect key={i} x={X(i)-180/d.length} y={Math.min(Y(0),Y(v))} width={360/d.length} height={Math.max(1.5,Math.abs(Y(0)-Y(v)))} rx="2" fill={i===focus?'#c3ffed':'#68cdb6'}/>)}
    <path d={'M0 '+Y(ref)+'H600'} stroke="#ffbf78" strokeDasharray="6 4" strokeWidth="1.7"/>
    <path d={'M'+X(focus)+' 4V180'} stroke="#bad7eb" opacity=".7"/>
    <circle cx={X(focus)} cy={Y(values[focus])} r="5" fill="#d3fff2" stroke="#142237" strokeWidth="1.5"/>
   </svg>
   <input type="range" min="1" max={d.length} aria-label={field} aria-valuetext={field+' '+(focus+1)+' · '+format(values[focus])} value={focus+1} onChange={e=>seek(+e.target.value-1)}/>
   <div><span>1</span><strong>{field} {focus+1} · {format(values[focus])}</strong><span>{d.length}</span></div>
  </div>
  </div>
  <div className="ht-extent"><span>{t('Minimum','Min')} {format(Math.min(...values))}</span><span>{t('Maximum','Max')} {format(Math.max(...values))}</span></div>
  <details><summary>{t('Tabulka hodnot','Data table')}</summary>
   <div className="ht-table"><table><thead><tr><th>{field}</th>{!steps&&<th>Seed</th>}<th>{t('Neshoda','Different')}</th><th>Φ A</th><th>Φ B</th><th>ΔΦ</th></tr></thead>
    <tbody>{d.map((v,i)=><tr key={i}><th>{i+1}</th>{!steps&&<td>{v.seed}</td>}<td>{fmt(v.bits,lang,2)} %</td><td>{fmt(steps?v.a:v.meanA,lang,6)}</td><td>{fmt(steps?v.b:v.meanB,lang,6)}</td><td>{fmt(v.phi,lang,6)}</td></tr>)}</tbody>
   </table></div>
  </details>
 </div>
}
