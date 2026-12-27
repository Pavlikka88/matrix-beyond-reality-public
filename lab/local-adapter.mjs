// One transient Ω-A world per page. No network, accounts, timers or persistent
// storage. The UI requests updates, the original engine decides how far to step.
import {
  origin, advance, transition, verify, audit, summary, summaryLevels, experiment
} from './lib/omega.mjs'

let world
let rev = 0
const recent = []
const error = (message, status = 422) => Response.json({error: message}, {status})
const conflict = () => error('Stav se posunul. Opakuj pokus.', 409)

function render(now) {
  if (!world) return Response.json({rev})
  return Response.json({
    rev, w: world, report: audit(world), observations: summaryLevels(world),
    recent, more: world.running && now >= world.next, serverTime: now
  })
}

export async function localRequest(path, options = {}) {
  const url = new URL(path, 'https://local.invalid')
  if (url.origin !== 'https://local.invalid' || url.pathname !== '/api/omega')
    return error('Tato cesta není v lokální kopii dostupná.', 404)
  const now = Date.now()
  try {
    if (!options.method || options.method === 'GET') {
      const params = url.searchParams
      if (!params.has('test')) return render(now)
      if (!world || Number(params.get('rev')) !== rev) return conflict()
      return Response.json(experiment(world, params.get('test'), Number(params.get('at') || 0)))
    }
    if (options.method !== 'POST') return error('Nepodporovaná metoda.', 405)
    const {op, expected} = JSON.parse(options.body)
    if (!['init','tick','pause','resume','step'].includes(op)) return error('Neznámý příkaz.', 400)
    if (expected !== rev || (op === 'init') !== !world) return conflict()

    const next = world ? structuredClone(world) : origin(now)
    let n = 0
    if (!world) {
      for (; n < 48; n++) advance(next)
    } else {
      n = transition(next, op, now)
      if (op === 'tick' && !n) return render(now)
    }
    verify(next)
    world = next
    recent.unshift({rev: ++rev, kind: op, t: world.s.t, utc: now, n, summary: summary(world)})
    recent.length = Math.min(recent.length, 15)
    return render(now)
  } catch (reason) {
    return error(reason.message)
  }
}
