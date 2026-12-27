import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ownerStatus } from '../lib/owner-check.mjs'

const owner = 'owner@example.test'
const userId = 'oai-authenticated-user-id'
const verifiedEmail = 'oai-authenticated-user-email'
const identity = { [userId]: 'site-user-42', [verifiedEmail]: owner }

test('only the exact configured owner with a complete Sites identity has access', () => {
  assert.equal(ownerStatus(new Headers(identity), owner), 200)
  for (const email of ['guest@example.test', 'Owner@example.test', owner + '.other']) {
    assert.equal(ownerStatus(new Headers({ ...identity, [verifiedEmail]: email }), owner), 403)
  }
})

test('anonymous, partial and ambiguous identities are rejected', () => {
  for (const fields of [
    {}, { [userId]: 'some-id' }, { [verifiedEmail]: owner },
    { ...identity, [userId]: '  ' }, { ...identity, [userId]: 'id1, id2' },
    { ...identity, [verifiedEmail]: owner + ', guest@example.test' },
    { 'x-omega': '1', 'x-owner-email': owner },
  ]) {
    assert.equal(ownerStatus(new Headers(fields), owner), 401)
  }
})

test('missing, empty or incorrectly configured owner fails closed', () => {
  for (const config of [undefined, '', ' ', owner + ' ', owner + ',guest@example.test']) {
    assert.equal(ownerStatus(new Headers(identity), config), 403)
  }
})
