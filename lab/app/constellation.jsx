'use client'
const pts=[[91,260],[142,149],[237,104],[359,77],[472,114],[555,206],[519,338],[475,437],[349,473],[237,445],[138,375],[212,241],[253,168],[369,174],[458,219],[378,280],[421,365],[314,391],[233,330],[171,288],[323,243],[291,293],[460,302],[349,343]]
// Decorative orbital grid is independent from measured links and bit differences.
function dust(){
 let seed=127
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const points=[]
 for(let i=0;i<1150;i++){
   const angle=rnd()*2*Math.PI,r=235*(1-rnd()**2),x=323+r*Math.cos(angle),y=274+.93*r*Math.sin(angle)
   points.push(<circle key={i} cx={x.toFixed(2)} cy={y.toFixed(2)} r={(rnd()**3*1.1+.2).toFixed(2)} fill={i%4?'#b8e4ff':'#8cfff3'} opacity={(rnd()*.59+.05).toFixed(2)}/>)
 }
 return points
}
const stars=dust()
export default function Constellation({frame,t,node,pick,enabled}){
 const diff=frame?.different||[]
 return <div className="cosmos">
 <svg viewBox="0 0 640 540" role="img" aria-label={t.label+(diff.length?'. '+t.changed+' '+diff.join(', '):'')}>
  <defs>
   <radialGradient id="sphere" cx="47%" cy="47%" r="54%"><stop stopColor="#0d5661" stopOpacity=".4"/><stop offset=".76" stopColor="#0d3866" stopOpacity=".09"/><stop offset=".99" stopColor="#47b7c7" stopOpacity=".12"/></radialGradient>
   <radialGradient id="halo"><stop stopColor="#85fdee" stopOpacity=".8"/><stop offset="1" stopColor="#3ce8d7" stopOpacity="0"/></radialGradient>
  </defs>
  <g stroke="#98cee4" fill="none" strokeWidth=".7">
   <circle cx="320" cy="270" r="235" fill="url(#sphere)" strokeOpacity=".28"/>
   <circle cx="320" cy="270" r="246" strokeDasharray="1 6" strokeWidth="2" strokeOpacity=".37"/>
   <circle cx="320" cy="270" r="255" strokeDasharray="1 39" strokeWidth="6" strokeOpacity=".3"/>
   {[0,1,2,3,4,5].map(i=><ellipse key={i} cx="320" cy="270" rx={i===5?340:235} ry={60+i*20} transform={'rotate('+[-15,45,95,115,3,-24][i]+' 320 270)'} strokeOpacity={i===5?.42:.14}/>)}
  </g>
  {stars}
  {frame?.edges.map(({i,j,weight})=>{
    const focus=node===i+1||node===j+1
    const [x,y]=pts[i],[u,v]=pts[j]
    return <path key={i*24+j} d={'M'+x+' '+y+' Q'+((x+u)/2+(v-y)*.06)+' '+((y+v)/2-(u-x)*.06)+' '+u+' '+v} fill="none" stroke={focus?'#9cffee':'#8fcef8'} strokeOpacity={focus?.45+Math.min(weight*2,.55):Math.min(.73,.085+weight*3.1)} strokeWidth={(focus?1.25:.6)+Math.min(1.7,weight*7)}/>
  })}
 </svg>
 {pts.map(([x,y],i)=>{
    const chosen=node===i+1, mismatch=diff.includes(i+1)
    const desc=t.node+' '+(i+1)+(frame?' · A '+frame.bits[i]+' · B '+frame.other[i]:'')
    return <button key={i} style={{left:x/6.4+'%',top:y/5.4+'%'}} aria-label={desc} title={desc} aria-pressed={chosen} disabled={!enabled}
     className={'star'+(mismatch?' different':'')+(chosen?' selectedNode':'')} onClick={()=>pick(i+1)}><b>{String(i+1).padStart(2,'0')}</b></button>
 })}
 </div>
}
