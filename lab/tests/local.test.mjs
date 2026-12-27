import test from 'node:test'
import assert from 'node:assert/strict'
import {localRequest} from '../local-adapter.mjs'
import {replay} from '../lib/replay.mjs'
import {lawSources} from '../lib/laws.mjs'
import {levelSources} from '../lib/levels.mjs'

const route = '/api/omega'
const read = async () => (await localRequest(route)).json()
const act = (op, expected) => localRequest(route, {method:'POST', body:JSON.stringify({op,expected})})

test('Local observatory uses one transient world and never forwards requests', async () => {
  assert.deepEqual(await read(), {rev:0})
  assert.equal((await localRequest('https://example.test/api/omega')).status, 404)
  const start = await (await act('init',0)).json()
  assert.equal(start.rev, 1)
  assert.equal(start.w.s.t, 48)
  assert.equal((await act('pause',0)).status,409)
  const paused = await (await act('pause',1)).json()
  assert.equal(paused.w.running,false)
  const fork = await (await localRequest(route+'?test=bit&at=10&rev=2')).json()
  assert.equal(fork.flips,replay('bit',11).differentBits)
  assert.deepEqual((await read()).w, paused.w)
  assert.equal((await act('step',2)).status,200)
  assert.equal((await read()).w.s.t,49)
  assert.equal((await localRequest(route+'?test=bit&at=10&rev=2')).status,409)
  assert.equal((await (await act('resume',3)).json()).w.running,true)
})

test('Source notes contain bibliographic detail without personal links', () => {
  for (const item of [...lawSources, ...levelSources]) {
    assert.ok(item.title && item.detail)
    assert.equal('url' in item,false)
  }
})
