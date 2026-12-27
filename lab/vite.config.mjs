import {defineConfig, normalizePath} from 'vite'
import {fileURLToPath} from 'node:url'

// Only the two hosted observatory components use this transport. Bind it
// lexically at build time, without changing browser globals or the originals.
const clients = new Set(['interface', 'panels'].map(name =>
  normalizePath(fileURLToPath(new URL('./app/' + name + '.jsx', import.meta.url)))
))
export default defineConfig({
  appType: 'spa',
  oxc: {jsx: {runtime: 'automatic'}},
  plugins: [{
    name: 'matrix-local-observatory',
    enforce: 'pre',
    transform(code, id) {
      if (!clients.has(id.split('?')[0])) return
      return "import {localRequest as fetch} from '../local-adapter.mjs'\n" + code
    }
  }]
})
