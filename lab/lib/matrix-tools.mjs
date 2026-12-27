import {kinds,replay,replayQuery} from './replay.mjs'
const kind={type:'string',enum:kinds,description:'bit flips the latest bit at one node. memory removes feedback from memory M. noise substitutes random bits. sigma shifts diagnostics only as a control.'}
const node={type:'integer',minimum:1,maximum:24,description:'Node number, 1 through 24, for the bit experiment only.'}
export const tools=[
 ['omega_a_replay','Try a 48-step experiment','Explore MATRIX Φ with a reproducible 24-node simulation. Compare two copies after one bit changes, memory feedback is disabled, or a control is applied. Use for a first experiment or a shareable replay, independent of any saved world.',{kind:{...kind,default:'bit'},node:{...node,default:11}}],
 ['omega_a_benchmark','Compare AI forecasts','Get the MATRIX Φ blind forecasting protocol and open the interactive pilot for 2–6 models or configurations. Each chat receives the same challenge from a single browser tab. No saved world or provider keys are needed.',{mode:{type:'string',enum:['models','configs'],default:'models',description:'Compare models at fixed settings or settings of the same model.'},lang:{type:'string',enum:['cs','en'],default:'en',description:'Interface language. The shared prompt is always in English.'}}],
 ['omega_a_state','Read observatory status','Read the owner’s latest saved MATRIX Φ (Ω-A) snapshot, step, consistency check and measurements. Use for current values, not the public example or a forecast.',{}],
 ['omega_a_laws','Explain the model','Look up the 14 MATRIX Φ model rules, R0–R12 meanings and assumptions. Use for definitions and limitations, not evidence about the physical universe.',{}],
 ['omega_a_history','Inspect recent changes','Read up to 240 recent model samples and 40 saved batches from the owner’s observatory. Use when comparing changes over time, not for new experiments.',{until:{type:'integer',minimum:1,description:'Last revision to include in the batch log only. Samples always cover the latest window.'}}],
 ['omega_a_network','Inspect connections','Read the owner’s current 24 simulated nodes, their 48-bit histories and nonzero links. Internal indices start at zero. Use for specific relationships in the saved network.',{}],
 ['omega_a_compare','Compare two saved-world copies','Test an intervention on two temporary copies of the owner’s latest MATRIX Φ state for 48 steps. Use for a saved-world comparison, not the fixed example. No change to the original.',{kind:{...kind,default:'memory'},node:{...node,default:1}}]
].map(([name,title,description,properties])=>({name,title,description,inputSchema:{type:'object',properties,additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}}))

export function validInput(tool,args){
 if(!args||typeof args!=='object'||Array.isArray(args))return false
 return Object.entries(args).every(([key,v])=>{
  const props=tool.inputSchema.properties
  if(!Object.hasOwn(props,key))return false
  const p=props[key]
  return p.enum?p.enum.includes(v):Number.isSafeInteger(v)&&v>=p.minimum&&v<=(p.maximum??Number.MAX_SAFE_INTEGER)
 })
}
export function publicResult(args){
 const result=replay(args.kind,args.node)
 return {...result, replayUrl:'https://matrix-omega-a.slopedgate6.chatgpt.site/'+replayQuery(result.kind,result.node)}
}
export function benchmarkResult({mode='models',lang='en'}={}){
 const tool=tools.find(t=>t.name==='omega_a_benchmark')
 if(!validInput(tool,{mode,lang}))throw RangeError('Check the mode and language.')
 return {
   protocol:'MATRIX Φ · P1.0', mode,
   url:'https://matrix-omega-a.slopedgate6.chatgpt.site/benchmark?lang='+lang+'&mode='+mode,
   setup:mode==='models'?'Hold settings fixed, vary model and version.':'Hold model and version fixed, vary one configuration setting.',
   task:'Copy one English prompt from a single tab to 2–6 fresh chats. Predict 48 probabilities across 12 new 24-node simulations. Only the intervention copy flips the source bit. Outcomes are differences exactly three steps later.',
   rules:'Name A and B before testing. One reply per entry, 1024 output tokens, no tools. Paste the replies into the original tab and lock to reveal outcomes. No API credentials, automatic routing or saved worlds.',
   scoring:'Brier score, lower is better. Compare with p=0 and p=0.5. A/B is inconclusive for a gap under 0.01, a paired 95% t interval covering zero, or zero differences. Other entries are descriptive only. Download the private JSON from the tab.'
 }
}
