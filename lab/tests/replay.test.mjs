import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advance, experiment } from '../lib/omega.mjs'
import { kinds, referenceWorld, replay, replayQuery } from '../lib/replay.mjs'
import { tools, validInput, publicResult } from '../lib/matrix-tools.mjs'

const nodes = Array.from({ length: 24 }, (_, i) => i + 1)
const cases = [...nodes.map(node => ({ kind: 'bit', node })),
  { kind: 'memory' }, { kind: 'noise' }, { kind: 'sigma' }]

test('all 24 bit changes and three controls agree across chat, animation and independent baseline', () => {
  const world = referenceWorld()
  assert.equal(world.s.t, 48)
  const baseline = []
  for (let k = 0; k <= 48; k++) {
    if (k) advance(world)
    baseline.push(world.s.nodes.map(n => n.bit))
  }
  for (const args of cases) {
    const { kind, node } = args
    const { report, frames } = replay(kind, node, true)
    const { replayUrl, ...chat } = publicResult(args)
    assert.deepEqual(chat, report)
    assert.equal(new URL(replayUrl).search, replayQuery(kind, node))
    assert.equal(new URL(replayUrl).searchParams.get('node'), node ? String(node) : null)
    assert.equal(report.kind, kind)
    assert.equal(report.node, node ?? null)
    assert.equal(report.from, 48)
    assert.equal(report.steps, 48)
    assert.equal(frames.length, 49)
    assert.equal(report.finalPhi.baseline, world.s.phi)
    assert.deepEqual(frames[0].bits, frames[0].other)
    const counts = frames.map(({ bits, other, different, edges }, k) => {
      assert.deepEqual(bits, baseline[k])
      assert.equal(other.length, 24)
      assert.ok(other.every(bit => bit === 0 || bit === 1))
      const actual = nodes.filter(i => bits[i - 1] !== other[i - 1])
      assert.deepEqual(different, actual)
      assert.ok(edges.every(e => e.i >= 0 && e.i < e.j && e.j < 24 && e.weight >= 0.007))
      return actual.length
    }).slice(1) // Only future outputs count, never the setup frame.
    const peak = Math.max(...counts)
    assert.deepEqual(report.differencesByStep, counts)
    assert.equal(report.comparedBits, counts.length * nodes.length)
    assert.equal(report.differentBits, counts.reduce((sum, n) => sum + n, 0))
    assert.equal(report.differentSteps, counts.filter(Boolean).length)
    assert.equal(report.firstDifference, peak ? counts.findIndex(Boolean) + 1 : null)
    assert.equal(report.peakDifferences, peak)
    assert.equal(report.firstPeakStep, peak ? counts.indexOf(peak) + 1 : null)
    if (kind === 'sigma') {
      assert.equal(peak, 0)
      assert.equal(report.finalPhi.variant, report.finalPhi.baseline)
    }
  }
})

test('default replay and control examples remain reproducible', () => {
  assert.deepEqual(publicResult({}), publicResult({ kind: 'bit', node: 11 }))
  for (const [kind, first, total] of [
    ['bit', 4, 583], ['memory', 5, 407], ['noise', 1, 593], ['sigma', null, 0],
  ]) {
    const report = replay(kind)
    assert.equal(report.firstDifference, first)
    assert.equal(report.differentBits, total)
  }
})

test('sampling a saved world never alters the source or affects numeric results', () => {
  const saved = referenceWorld()
  for (let i = 0; i < 17; i++) advance(saved)
  const original = structuredClone(saved)
  for (const kind of kinds) {
    const trace = []
    const withTrace = experiment(saved, kind, 23, (a, b) => {
      assert.equal(a.t, original.s.t + trace.length + 1)
      assert.equal(a.t, b.t)
      assert.equal(a.state, b.state)
      trace.push({ k: trace.length + 1, a: a.phi, b: b.phi,
        delta: a.nodes.filter((v, i) => v.bit !== b.nodes[i].bit).length })
    })
    assert.deepEqual(saved, original)
    assert.deepEqual(withTrace.samples, trace)
    assert.deepEqual(withTrace, experiment(saved, kind, 23))
    assert.deepEqual(saved, original)
  }
})

test('tool schemas and runtime validation agree on inputs and bounds', () => {
  assert.equal(new Set(tools.map(t => t.name)).size, 7)
  for (const tool of tools) {
    assert.equal(tool.inputSchema.additionalProperties, false)
    assert.equal(tool.inputSchema.type, 'object')
    assert.equal(validInput(tool, {}), true)
    for (const bad of [null, [], 1, 'bit', { extra: 'x' }, { constructor: true }]) {
      assert.equal(validInput(tool, bad), false)
    }
    if (['omega_a_replay', 'omega_a_compare'].includes(tool.name)) {
      for (const args of cases) assert.equal(validInput(tool, args), true)
      for (const node of [0, -1, 25, 1.5, '11', null, NaN, Infinity]) {
        assert.equal(validInput(tool, { kind: 'bit', node }), false)
        assert.throws(() => replay('bit', node), RangeError)
      }
      for (const kind of ['unknown', true, null, ['bit']]) {
        assert.equal(validInput(tool, { kind }), false)
        assert.throws(() => replay(kind), RangeError)
      }
    } else {
      assert.equal(validInput(tool, { kind: 'bit' }), false)
      assert.equal(validInput(tool, { node: 11 }), false)
    }
    assert.equal(validInput(tool, { until: 1 }), tool.name === 'omega_a_history')
    for (const until of [0, -1, 1.1, '2', Number.MAX_SAFE_INTEGER + 1]) {
      assert.equal(validInput(tool, { until }), false)
    }
  }
})
