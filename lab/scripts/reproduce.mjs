// Run with Node.js. The only output on success is a JSON summary on stdout.
// These checks concern the released code and fixed inputs, with no external data.
import assert from 'node:assert/strict'
import { origin, audit, summaryLevels } from '../lib/omega.mjs'
import { laws } from '../lib/laws.mjs'
import { levels } from '../lib/levels.mjs'
import { referenceWorld, replay } from '../lib/replay.mjs'
import { trial, summarize } from '../lib/trials.mjs'
import { defaults, presets } from '../lib/trial-protocol.mjs'
import { assess } from '../lib/benchmark.mjs'
import { readBenchmark } from '../lib/benchmark-import.mjs'
import { parsePairs, signTest } from '../lib/paired.mjs'

const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-12, `${x} vs ${y}`)
const sum = xs => xs.reduce((a, b) => a + b, 0)
const initial = origin(0).s
const world = referenceWorld()
const check = audit(world)
assert.equal(initial.seed, 423001)
assert.equal(initial.nodes.length, 24)
assert.ok(initial.buffer.every(row => row.length === 48))
// Four imposed families, each with a template and five perturbed copies.
// Their membership is distinct from the connected components measured at a cut.
const distances = initial.buffer.map((row, i) =>
  row.filter((bit, j) => bit !== initial.buffer[i - i % 6][j]).length)
assert.deepEqual(distances, [0,6,7,9,4,4, 0,7,5,8,4,6, 0,5,5,4,5,7, 0,9,4,5,6,11])
assert.deepEqual([initial.components, check.round, check.last.components], [1, 48, 4])
assert.equal(check.measurements, 24 * check.round)
assert.equal(new Set(laws.map(x => x.id)).size, 14)
assert.equal(levels.length, 13)
assert.equal(summaryLevels(world).length, levels.length)
const network = {
  engine: check.version, seed: initial.seed, nodes: initial.nodes.length,
  historyBitsPerNode: initial.buffer[0].length, imposedFamilies: 4, membersPerFamily: 6,
  componentsAtCut0_10: { t0: initial.components, t48: check.last.components },
  t48: { phi: check.last.phi, memory: check.last.memory, depth: check.last.depth },
  catalogEntries: laws.length, descriptiveLevelLabels: levels.length
}

// Public replay starts after 48 steps. Count only the following 48 outputs.
const replayResults = {}
for (const [kind, first, total] of [
  ['bit', 4, 583], ['memory', 5, 407], ['noise', 1, 593], ['sigma', null, 0]
]) {
  const { report: r, frames } = replay(kind, 11, true)
  assert.deepEqual([r.from, r.steps, r.comparedBits], [48, 48, 1152])
  assert.deepEqual([r.firstDifference, r.differentBits], [first, total])
  const counts = frames.slice(1).map(f => f.bits.filter((b, i) => b !== f.other[i]).length)
  assert.deepEqual(counts, r.differencesByStep)
  assert.equal(sum(counts), total)
  replayResults[kind] = { node: r.node, firstDifference: r.firstDifference,
    differentBits: r.differentBits, comparedBits: r.comparedBits }
}

// H1.0 uses a shorter warm-up and a distinct unit of analysis, one paired run.
assert.deepEqual([defaults.n, defaults.steps, defaults.seed, defaults.node], [16, 24, 423001, 11])
const experiments = {}
for (const [kind, total, decision] of [
  ['bit', 1928, 'supported'], ['memory', 1013, 'uncertain'],
  ['noise', 4585, 'supported'], ['sigma', 0, 'uncertain']
]) {
  const p = { ...defaults, ...presets[kind] }
  const r = summarize(p, Array.from({ length: p.n }, (_, i) => trial(p, i)))
  const differentBits = sum(r.rows.map(row => row.differentBits))
  const comparedBits = p.n * p.steps * network.nodes
  assert.equal(r.warmup, 12)
  assert.equal(new Set(r.seeds).size, p.n)
  assert.deepEqual([differentBits, comparedBits, r.decision], [total, 9216, decision])
  if (p.metric === 'bits') close(r.mean, 100 * total / comparedBits)
  if (kind === 'bit') {
    close(r.ci95[0], 15.19332739892252)
    close(r.ci95[1], 26.64695037885525)
  }
  if (kind === 'sigma') {
    assert.equal(r.controlPassed, true)
    assert.equal(r.ci95, null)
  }
  experiments[kind] = { metric: p.metric === 'bits' ? 'percent' : 'meanPhiBMinusA',
    direction: p.direction, threshold: p.threshold, differentBits, comparedBits,
    mean: r.mean, ci95: r.ci95, decision: r.decision, controlPassed: r.controlPassed }
}

// Synthetic software checks. No AI was queried and no human data were collected.
const batch = { id: 'PHI-ABC123EF', cases: Array.from({ length: 12 }, (_, i) =>
  ({ seed: 1987463250 + i * 803227, at: i * 7 % 24 })) }
const rows = [0, 0.5].map(x => ({
  model: 'Synthetic constant ' + x, config: 'fixed',
  reply: JSON.stringify({ id: batch.id, p: Array(48).fill(x) })
}))
const scored = assess(batch, rows, 'models')
assert.deepEqual(readBenchmark(JSON.stringify(scored)).result, scored)
assert.equal(scored.changes, 11)
close(scored.results[0].brier, 11 / 48)
close(scored.results[1].brier, 0.25)
assert.equal(scored.primary.decision, 'tie')
const csv = 'A;B\n280;252\n307;290\n315;318\n334;314\n259;235\n340;324\n278;251\n315;315\n299;277\n327;302\n321;308\n293;279'
const paired = signTest(parsePairs(csv).pairs, 'lt')
assert.deepEqual([paired.lower, paired.higher, paired.tied, paired.p], [10, 1, 1, 0.01171875])

console.log(JSON.stringify({
  network,
  fixedReplay: { warmup: 48, steps: 48, results: replayResults },
  H1: { warmup: 12, pairs: defaults.n, steps: defaults.steps, firstSeed: defaults.seed,
    bitNode: defaults.node, results: experiments, scope: 'Exploratory simulation only' },
  syntheticChecks: {
    benchmark: { protocol: scored.protocol, modelsQueried: 0, cases: scored.cases.length,
      changes: scored.changes, brierForConstants: scored.results.map(r => [r.p[0], r.brier]),
      decision: scored.primary.decision },
    pairedExample: { pairs: paired.count, nonTies: paired.n, twoSidedP: paired.p }
  }
}, null, 2))
