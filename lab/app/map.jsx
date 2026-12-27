'use client'
import {useEffect,useRef,useState} from 'react'
import {RotateCcw,Plus,Minus,Maximize2,Minimize2,ChevronLeft,ChevronRight} from 'lucide-react'
const pts=[[138,176],[225,98],[340,115],[458,78],[550,137],[674,158],[84,264],[223,219],[328,194],[415,151],[502,214],[612,236],[154,330],[253,298],[355,262],[447,300],[560,321],[718,282],[217,393],[312,352],[395,408],[491,380],[606,411],[669,352]]
const palette=['105,225,209','163,177,255','245,194,118','144,211,255']
function seeded(n){let s=n;return ()=>((s=(Math.imul(1664525,s)+1013904223)>>>0)/4294967296)}
function dust(ctx){
 const r=seeded(457)
 for(let i=0;i<3200;i++){
  const x=r()*800,y=r()*490,q=r()
  ctx.fillStyle='rgba(185,221,255,'+(.07+q**5*.7)+')'
  ctx.beginPath();ctx.arc(x,y,.18+r()**4*.86,0,Math.PI*2);ctx.fill()
 }
 for(let i=0;i<3300;i++){
  const a=r()*Math.PI*2,t=r()**.7, h=90*r()*r()
  const x=400+300*t*Math.cos(a)-h/3,y=236+136*t*Math.sin(a)-.24*(x-400)+h
  ctx.fillStyle='rgba(95,165,233,'+(.05+r()*.21)+')'
  ctx.fillRect(x,y,.65,.65)
 }
}
function draw(ctx,s,pick,filter,hover,wide){
 const path=()=>ctx.beginPath()
 function circle(x,y,r){path();ctx.arc(x,y,r,0,Math.PI*2)}
 function glow(x,y,r,c,a){let g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+c+','+a+')');g.addColorStop(1,'rgba('+c+',0)');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)}
 ctx.fillStyle='#080e18';ctx.fillRect(0,0,800,490)
 glow(410,256,370,'27,61,103',.4);glow(215,230,200,'27,98,105',.18);glow(532,292,245,'65,62,136',.23)
 dust(ctx)
 ctx.save();ctx.translate(400,248);ctx.rotate(-.246)
 for(let j=1;j<=6;j++){
  ctx.setLineDash(j%2?[2,6]:[])
  path();ctx.ellipse(0,0,61*j,31*j,0,0,Math.PI*2)
  ctx.strokeStyle='rgba(143,184,235,.16)';ctx.lineWidth=.68;ctx.stroke()
 }
 ctx.restore()
 for(let n=0;n<100;n++){
  let a=n*Math.PI/50,r=n%5?2.5:7
  ctx.strokeStyle='#68809877';ctx.lineWidth=.72;path();ctx.moveTo(400+364*Math.cos(a),244+212*Math.sin(a));ctx.lineTo(400+(364+r)*Math.cos(a),244+(212+r)*Math.sin(a));ctx.stroke()
 }
 const edges=s.edges.slice().sort((a,b)=>a.weight-b.weight)
 const high=hover??pick
 let sizes=Array(24).fill(0)
 for(const {i,j,weight:v} of edges){
  sizes[i]+=v;sizes[j]+=v
  const on=i===high||j===high
  if(filter==='focus'&&!on||filter==='strong'&&v<.10)continue
  if(!on&&v<.007)continue
  const [x,y]=pts[i],[u,w]=pts[j],c=on?'121,241,221':v>=.1?'160,191,255':'117,164,218'
  ctx.lineWidth=on?.8+Math.min(3,8*v):.45+Math.min(1.7,7*v)
  ctx.strokeStyle='rgba('+c+','+(on?.26+Math.min(.7,4*v):Math.min(.64,.054+2.6*v))+')'
  const f=((i+j)%3-1)*.07;path();ctx.moveTo(x,y);ctx.quadraticCurveTo((x+u)/2+f*(w-y),(y+w)/2-f*(u-x),u,w);ctx.stroke()
 }
 for(const v of s.nodes){
  const [x,y]=pts[v.id],on=v.id===high,c=on?'118,255,225':palette[v.group%4],r=Math.min(13,5+sizes[v.id]*4)+(on?3:0)
  glow(x,y,r*4,c,on?.47:.27);glow(x,y,r*1.65,c,.56)
  circle(x,y,r);ctx.strokeStyle='rgba('+c+',.96)';ctx.lineWidth=1.35
  ctx.fillStyle=v.bit?'rgb('+c+')':'#0a1a2a';ctx.fill();ctx.stroke()
  circle(x,y,r*(v.bit?.6:.28));ctx.fillStyle=v.bit?'#f5fff8':'rgb('+c+')';ctx.fill()
  if(on||v.id===pick){
   circle(x,y,r+6);ctx.strokeStyle='#a5ffeb';ctx.stroke()
   circle(x,y,r+11);ctx.lineWidth=.65;ctx.strokeStyle='#a5ffeb80';ctx.stroke()
  }
  ctx.font=(on?'bold ':'')+(wide?13:18)+'px Consolas, monospace';ctx.textAlign='center'
  ctx.fillStyle=on?'#c1fff4':'#c8d8e6';ctx.fillText(String(v.id+1).padStart(2,'0'),x,y-r-(on||v.id===pick?16:7))
 }
}
export default function Network({s,pick,setPick}){
 const ref=useRef(),[filter,setFilter]=useState('all'),[zoom,setZoom]=useState(1),[hover,over]=useState(null),[full,open]=useState(false)
 const v=s.nodes[pick],links=s.edges.filter(e=>e.i===pick||e.j===pick).sort((a,b)=>b.weight-a.weight)
 useEffect(()=>{
  const can=ref.current
  const paint=()=>{can.width=1600;can.height=980;const ctx=can.getContext('2d');ctx.scale(2,2);draw(ctx,s,pick,filter,hover,can.getBoundingClientRect().width>560)}
  paint();window.addEventListener('resize',paint);return ()=>window.removeEventListener('resize',paint)
 },[s,pick,filter,hover,full,zoom])
 useEffect(()=>{const esc=e=>{if(e.key==='Escape')open(false)};window.addEventListener('keydown',esc);return ()=>window.removeEventListener('keydown',esc)},[])
 function hit(e){let r=e.currentTarget.getBoundingClientRect();const x=(e.clientX-r.left)*800/r.width,y=(e.clientY-r.top)*490/r.height;let k=pts.findIndex(([a,b])=>Math.hypot(x-a,y-b)<24);return k<0?null:k}
 return <section className={'panel network '+(full?'expanded':'')}>
  <div className="maptop"><h2>Mapa vazeb</h2><div className="seg">{[['all','Síť'],['strong','Silné'],['focus','Okolí']].map(([k,t])=><button key={k} className={k===filter?'on':''} onClick={()=>setFilter(k)} aria-pressed={k===filter}>{t}</button>)}</div><button aria-label={full?'Zavřít mapu':'Zvětšit mapu'} onClick={()=>open(!full)} className="icon">{full?<Minimize2/>:<Maximize2/>}</button></div>
  <div className="space"><canvas ref={ref} aria-label="Síť 24 uzlů. Výběr uzlu je dostupný i pod mapou." style={{width:zoom*100+'%'}} onPointerMove={e=>over(hit(e))} onPointerLeave={()=>over(null)} onClick={e=>{let id=hit(e);if(id!==null)setPick(id)}}/>
  </div>
  <div className="key"><span><i/>1</span><span><i className="hollow"/>0</span><span>{filter==='all'?'Vazby od 0,007 bitu a okolí výběru':filter==='strong'?'Vazby od 0,10 bitu':'Vazby vybraného uzlu'}</span><div className="tools"><button aria-label="Oddálit" disabled={zoom<=1} onClick={()=>setZoom(zoom-.25)}><Minus/></button><button aria-label="Výchozí velikost" onClick={()=>setZoom(1)}><RotateCcw/></button><button aria-label="Přiblížit" disabled={zoom>=2} onClick={()=>setZoom(zoom+.25)}><Plus/></button></div></div>
  <div className="nodebar"><div className="choose"><button aria-label="Předchozí uzel" onClick={()=>setPick((pick+23)%24)}><ChevronLeft/></button><select aria-label="Uzel" value={pick} onChange={e=>setPick(+e.target.value)}>{pts.map((_,i)=><option key={i} value={i}>Uzel {String(i+1).padStart(2,'0')}</option>)}</select><button aria-label="Další uzel" onClick={()=>setPick((pick+1)%24)}><ChevronRight/></button></div>
  <div className="tiny"><span>Historie · 48 bitů</span><div className="bits" title={s.buffer[pick].join('')}>{s.buffer[pick].map((b,j)=><b key={j} className={b?'one':''}/>)}</div></div>
  <div className="tiny"><span>Odhad</span><strong>{v.forecast}</strong></div><div className="tiny"><span>Nejsilnější vazba</span>{links[0]?<button onClick={()=>setPick(links[0].i===pick?links[0].j:links[0].i)}>Uzel {1+(links[0].i===pick?links[0].j:links[0].i)} · {links[0].weight.toFixed(3).replace('.',',')}</button>:<strong>žádná</strong>}</div></div>
 </section>
}
