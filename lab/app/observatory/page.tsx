import {headers} from 'next/headers'
import {chatGPTSignInPath} from '../chatgpt-auth'
import {isOwner} from '../../lib/access'
import {lawSources} from '../../lib/laws.mjs'
import {levelSources} from '../../lib/levels.mjs'
import App from '../interface'

export const dynamic='force-dynamic'
export const metadata={title:'MATRIX Φ · Observatoř Ω-A',robots:{index:false,follow:false}}
export default async function Observatory(){
 const h=await headers()
 if(!isOwner(new Request('https://localhost/',{headers:h}))){
  const loggedIn=h.has('oai-authenticated-user-id')
  return <main className="shell" style={{paddingTop:'12vh',maxWidth:620}}>
    <a href="/">MATRIX Φ</a><h1 style={{margin:'1.5rem 0'}}>Soukromá observatoř</h1>
    <p style={{lineHeight:1.55,marginBottom:24}}>{loggedIn?'Uložený svět je dostupný jen vlastníkovi.':'Pro vstup do uloženého světa se přihlas účtem vlastníka.'} Veřejné pokusy můžeš spustit bez přihlášení.</p>
    {!loggedIn&&<a href={chatGPTSignInPath('/observatory')} target="_top" className="primary" style={{display:'inline-flex',alignItems:'center',marginRight:20}}>Přihlásit přes ChatGPT</a>}
    <a href="/">Zkusit pokus</a>
  </main>
 }
 return <App lawSources={lawSources} levelSources={levelSources}/>
}
