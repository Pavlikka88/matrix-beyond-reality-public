import {createRoot} from 'react-dom/client'
import './app/globals.css'
import './app/lab-nav.css'

async function page() {
  const path = location.pathname.replace(/\/+$/, '')
  if (path === '/observatory') {
    document.title = 'MATRIX Φ · Lokální observatoř'
    document.documentElement.lang = 'cs'
    const {default: Observatory} = await import('./app/interface.jsx')
    const {lawSources} = await import('./lib/laws.mjs')
    const {levelSources} = await import('./lib/levels.mjs')
    return <>
      <aside style={{textAlign: 'center', padding: '0.8rem', color: 'var(--mint)'}}>
        Lokální kopie · Bez připojení k uloženému světu. Obnovením stránky začneš znovu.
      </aside>
      <Observatory lawSources={lawSources} levelSources={levelSources}/>
    </>
  }

  await import('./app/playground.css')
  if (path === '/benchmark') {
    document.title = 'MATRIX Φ · AI benchmark'
    await import('./app/benchmark/bench.css')
    const {default: Benchmark} = await import('./app/benchmark/bench.jsx')
    return <Benchmark/>
  }
  if (path === '/experiments') {
    document.title = 'MATRIX Φ · Hypothesis lab'
    await import('./app/experiments/trials.css')
    await import('./app/experiments/paired.css')
    const {default: Experiments} = await import('./app/experiments/experiments.jsx')
    return <Experiments/>
  }
  const {default: Playground} = await import('./app/playground.jsx')
  return <Playground/>
}

const root = createRoot(document.getElementById('root'))
page().then(view => root.render(view)).catch(error => {
  console.error(error)
  root.render(<p role="alert">Could not load MATRIX Φ. Reload the page or restart the local server.</p>)
})
