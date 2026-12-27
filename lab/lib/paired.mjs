// Parsed locally. A row is one independent pair and the sign refers to B minus A.
export const pairLimit = 500
export const textLimit = 100000

function fail(code,line=0){
  const e=new RangeError(code)
  e.line=line
  throw e
}

// Handle quoted fields, doubled quotes and delimiters inside quotes.
// Cells spanning several lines are deliberately not accepted.
function split(line,number){
  let quoted=false
  const indices={',':[],';':[],'\t':[]}
  for(let i=0;i<line.length;i++){
    const c=line[i]
    if(c==='"'){
      if(quoted&&line[i+1]==='"')i++
      else quoted=!quoted
    }else if(!quoted&&indices[c])indices[c].push(i)
  }
  if(quoted)fail('format',number)
  if(indices[';'].length&&indices['\t'].length)fail('columns',number)
  const separator=indices[';'].length?';':indices['\t'].length?'\t':','
  if(indices[separator].length!==1)fail('columns',number)
  const pivot=indices[separator][0]
  const cells=[line.slice(0,pivot),line.slice(pivot+1)].map(raw=>{
    const v=raw.trim()
    if(!v.includes('"'))return v
    if(!/^"(?:[^"]|"")*"$/.test(v))fail('format',number)
    return v.slice(1,-1).replace(/""/g,'"').trim()
  })
  return {separator,cells}
}

function value(s,line){
  if(!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(s))fail('number',line)
  const n=Number(s.replace(',','.'))
  if(!Number.isFinite(n)||(n===0&&/[1-9]/.test(s.split(/[eE]/)[0]))||(Number.isInteger(n)&&!Number.isSafeInteger(n)))fail('number',line)
  return n
}

export function parsePairs(raw,header=false){
  if(typeof raw!=='string'||raw.length>textLimit)fail('limit')
  const rows=raw.replace(/^\uFEFF/,'').split(/\r\n?|\n/)
  const pairs=[]
  let separator,labels=null
  for(let i=0;i<rows.length;i++){
    if(/^ *$/.test(rows[i]))continue
    const row=split(rows[i],i+1)
    if(separator&&separator!==row.separator)fail('columns',i+1)
    separator=row.separator
    const [a,b]=row.cells
    if(!pairs.length&&!labels&&(header||(/^a$/i.test(a)&&/^b$/i.test(b)))){
      if(![a,b].every(v=>v.length<=120&&/\p{L}/u.test(v)&&!/^[+-]?[.,\d]+e[+-]?\d+$/i.test(v)))fail('header',i+1)
      labels=[a,b];continue
    }
    if(pairs.length>=pairLimit)fail('limit',i+1)
    pairs.push([value(a,i+1),value(b,i+1)])
  }
  if(!pairs.length)fail('empty')
  return {pairs,labels}
}

export function signTest(pairs,direction){
  if(!Array.isArray(pairs)||!pairs.length||pairs.length>pairLimit||!['gt','lt'].includes(direction))fail('input')
  const diffs=pairs.map(pair=>{
    if(!Array.isArray(pair)||pair.length!==2||!pair.every(Number.isFinite))fail('input')
    const d=pair[1]-pair[0]
    if(!Number.isFinite(d))fail('number')
    return d
  })
  const higher=diffs.filter(d=>d>0).length,lower=diffs.filter(d=>d<0).length
  const n=higher+lower,tied=pairs.length-n
  const sorted=[...diffs].sort((a,b)=>a-b)
  const l=sorted[Math.floor((pairs.length-1)/2)],r=sorted[Math.floor(pairs.length/2)]
  const median=Number.isFinite(l+r)?(l+r)/2:l/2+r/2
  // Binomial(n, 1/2), doubled smaller inclusive tail, capped at 1.
  // Compute integer counts before converting to displayable numbers.
  let coefficient=1n,tail=1n
  for(let k=1;k<=Math.min(higher,lower);k++){
    coefficient=coefficient*BigInt(n-k+1)/BigInt(k)
    tail+=coefficient
  }
  const total=2n**BigInt(n),favorable=2n*tail>total?total:2n*tail
  const p=n?Number(favorable)/Number(total):null
  const significant=n>0&&20n*favorable<total
  const matches=direction==='gt'?higher>lower:lower>higher
  const decision=!n?'tied':!significant?'uncertain':matches?'supported':'opposite'
  return {count:pairs.length,higher,lower,tied,n,median,p,decision,diffs}
}
