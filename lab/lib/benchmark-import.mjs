import {assess, protocol} from './benchmark.mjs'
import {version} from './omega.mjs'

export const maxBytes = 256 * 1024

const validLabel = s => typeof s === 'string' && s.length <= 300 && s.trim().length > 0 && !/[\r\n]/.test(s)

// Only descend along the bounded structure produced by the engine. A re-ordered
// JSON object is fine. A replaced seed, edited score, or incomplete report isn't.
function matches(fresh, stored) {
  if (typeof fresh === 'number') return Number.isFinite(stored) &&
    (Number.isInteger(fresh) ? fresh === stored : Math.abs(fresh - stored) <= 1e-10)
  if (fresh === null || typeof fresh !== 'object') return fresh === stored
  if (stored === null || typeof stored !== 'object' ||
      Array.isArray(fresh) !== Array.isArray(stored)) return false
  const keys = Object.keys(fresh)
  return keys.length === Object.keys(stored).length &&
    keys.every(k => Object.hasOwn(stored, k) && matches(fresh[k], stored[k]))
}

// Recompute with the original protocol. This checks consistency, not authorship.
export function readBenchmark(text) {
  if (typeof text !== 'string' || text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes)
    throw Error('size')
  let file
  try { file = JSON.parse(text.replace(/^\uFEFF/, '')) } catch { throw Error('file') }
  if (file?.protocol !== protocol || file?.engine !== version) throw Error('version')
  const {id, mode, cases, results} = file
  if (typeof id !== 'string' || !/^PHI-[A-F0-9]{8}$/.test(id) || !['models','configs'].includes(mode) ||
      !Array.isArray(cases) || cases.length !== 12 || !Array.isArray(results) ||
      results.length < 2 || results.length > 6) throw Error('file')
  const batch = {id, cases: cases.map(c => ({seed:c?.seed, at:c?.at}))}
  const name = mode === 'models' ? 'model' : 'config'
  const shared = mode === 'models' ? 'config' : 'model'
  const common = results[0]?.[shared]
  if (!validLabel(common)) throw Error('file')
  const rows = results.map(r => {
    if (!validLabel(r?.[name]) || r[shared] !== common ||
        !Array.isArray(r.p) || r.p.length !== 48 ||
        !r.p.every(v => Number.isFinite(v) && v >= 0 && v <= 1)) throw Error('file')
    return {name:r[name], reply:JSON.stringify({id, p:r.p})}
  })
  let result
  try {
    result = assess(batch, rows.map(r => ({[name]:r.name,[shared]:common,reply:r.reply})), mode)
  } catch { throw Error('file') }
  // Some earlier P1 reports carry a free-text annotation outside the scores.
  if(Object.hasOwn(file,'note')){
    if(typeof file.note!=='string'||file.note.length>4000)throw Error('file')
    result.note=file.note
  }
  if (!matches(result, file)) throw Error('mismatch')
  return {batch, mode, rows, common, result}
}
