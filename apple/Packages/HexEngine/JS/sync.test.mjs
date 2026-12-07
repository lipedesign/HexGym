// Testes do sync.js, a sincronização do openGym ligada ao documento aberto (Task 2 do plano da frente
// 5A), contra o script do motor guardado em Sources/HexEngine/Resources, o mesmo que o iPhone carrega,
// e não contra o código de src/lib. Um teste por export, pelo global HexEngine que o Swift chama
// (entra e sai texto JSON), conferindo que o documento aberto só muda quando a decisão traz uma cópia
// nova. As regras de cada decisão têm os testes em frontend/src/lib/sync-client.test.js.
//
//   node --test apple/Packages/HexEngine/JS/sync.test.mjs
//
// O script vem do readEngine: rode node scripts/build-hexgym-engine.mjs depois de mudar o lib ou o
// JS do motor.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readEngine } from '../../../../scripts/build-hexgym-engine.mjs'

const E = new Function(readEngine() + '\nreturn HexEngine')()
const M = E.__modules
const { syncFingerprint } = M['frontend/src/lib/sync-changes.js']
const { exerciseOf } = M['frontend/src/lib/exercises.js']

const NOW = Date.UTC(2026, 11, 7, 12)
const T0 = NOW - 86400000
const BASE = { rev: 5, ts: T0, wid: 'a' }

const workout = (id, d) => {
  const start = Date.parse(`${d}T10:00:00Z`)
  return { id, d, start, end: start + 3600000, entries: [{ id: '0025', sets: [{ w: 100, r: 5, done: true }] }] }
}
const running = () => ({ id: 'agora', start: NOW - 600000, entries: [{ id: '0025', sets: [{ w: 100, r: 5, done: true }, { w: 100, r: 5 }] }] })

// O documento do primeiro uso, tirado uma vez: o freshDocument abre o documento que cria, e chamado
// no meio de um teste trocaria o documento aberto.
const FRESH = JSON.parse(E.freshDocument())

// Abre o documento do primeiro uso com as chaves de extra por cima e o _ts da base.
function open(extra = {}) {
  E.restore(JSON.stringify({ ...structuredClone(FRESH), _ts: T0, ...structuredClone(extra) }))
  return E.document()
}
const doc = () => JSON.parse(E.document())
const ids = S => S.workouts.map(w => w.id).sort()
const json = v => JSON.stringify(v)
// A cópia do servidor: um documento do openGym inteiro, com o _wid e o _wids que o servidor põe.
const server = extra => ({ ...structuredClone(FRESH), lang: 'pt', _ts: T0 + 100, _wid: 'b', _wids: ['a'], ...extra })

test('syncPushBody gives the PUT body without active and leaves the document as it is', () => {
  const before = open({ active: running(), workouts: [workout('w1', '2026-12-01')] })
  const text = E.syncPushBody(json(BASE))
  const body = JSON.parse(text)
  assert.equal(Object.hasOwn(body.state, 'active'), false)
  assert.deepEqual([body.stamped, body.baseRev, body.baseWid], [true, 5, 'a'])
  assert.deepEqual(body.state.workouts, doc().workouts)
  assert.equal(E.document(), before)
  // Sem base, vai sem baseRev; e é o mesmo pushBody do lib, pelo call.
  const forced = JSON.parse(E.syncPushBody('null'))
  assert.equal(Object.hasOwn(forced, 'baseRev'), false)
  const viaCall = JSON.parse(E.call('frontend/src/lib/sync-client.js#pushBody', json([doc(), BASE]))).returned
  assert.deepEqual(viaCall, body)
})

test('syncAfterPush changes only the base on 200 and swaps the merged copy in on 409', () => {
  const before = open({ _ts: T0 + 5, active: running(), workouts: [workout('w1', '2026-12-01')] })
  const ok = JSON.parse(E.syncAfterPush(T0 + 5, json(BASE), json({ status: 200, rev: 6, wid: 'c' }), 0, NOW))
  assert.deepEqual(ok, { changed: false, base: { rev: 6, ts: T0 + 5, wid: 'c' }, owed: false, push: false, force: false, confirmed: true, ask: null })
  assert.equal(E.document(), before)
  const failed = JSON.parse(E.syncAfterPush(T0 + 5, json(BASE), json({ status: 'error', code: 'network' }), 0, NOW))
  assert.deepEqual([failed.changed, failed.owed, failed.base], [false, true, BASE])
  assert.equal(E.document(), before)
  const reply = { status: 409, rev: 9, state: server({ _wid: 'w9', workouts: [workout('w3', '2026-12-06')] }) }
  const merged = JSON.parse(E.syncAfterPush(T0 + 5, json(BASE), json(reply), 0, NOW))
  assert.deepEqual([merged.changed, merged.push, merged.owed, merged.base], [true, true, true, { rev: 9, ts: T0, wid: 'w9' }])
  assert.deepEqual(ids(doc()), ['w1', 'w3'])
  assert.equal(doc().active.id, 'agora')
  assert.equal(JSON.parse(E.syncPushBody(json(merged.base))).baseRev, 9)
})

test('syncAfterPull adopts the server copy into the open document, custom exercises and all', () => {
  const before = open({ active: running(), workouts: [workout('w1', '2026-12-01')] })
  const custom = { id: 'c-sync', n: 'Remada do servidor', bp: 'back', custom: true }
  const reply = { status: 200, rev: 6, state: server({ customEx: [custom], workouts: [workout('w9', '2026-12-06')] }) }
  const out = JSON.parse(E.syncAfterPull(json(BASE), false, json(reply), NOW))
  assert.deepEqual([out.changed, out.confirmed, out.push, out.base], [true, true, false, { rev: 6, ts: T0 + 100, wid: 'b' }])
  assert.deepEqual(ids(doc()), ['w9'])
  assert.equal(doc().active.id, 'agora')
  // O documento novo passa pelo open do runtime.js: o exercício personalizado dele fica registrado.
  assert.equal(exerciseOf('c-sync')?.n, 'Remada do servidor')
  // A impressão digital vem com a decisão confirmada, a do documento que ficou aberto.
  assert.deepEqual(out.fingerprint, syncFingerprint(doc()))
  // Sem resposta, nada muda.
  const after = E.document()
  assert.notEqual(after, before)
  const off = JSON.parse(E.syncAfterPull(json(out.base), true, json({ status: 'error', code: 'network' }), NOW))
  assert.deepEqual([off.changed, off.owed, Object.hasOwn(off, 'fingerprint')], [false, true, false])
  assert.equal(E.document(), after)
})

test('syncNeedsPull reads the open document for a change since the base', () => {
  const before = open({ workouts: [workout('w1', '2026-12-01')] })
  const same = json({ status: 200, rev: 5, wid: 'a' })
  assert.equal(JSON.parse(E.syncNeedsPull(json(BASE), false, same)), false)
  assert.equal(JSON.parse(E.syncNeedsPull(json(BASE), false, json({ status: 200, rev: 6, wid: 'a' }))), true)
  assert.equal(JSON.parse(E.syncNeedsPull('null', false, same)), true)
  assert.equal(JSON.parse(E.syncNeedsPull(json(BASE), true, same)), true)
  assert.equal(JSON.parse(E.syncNeedsPull(json(BASE), false, json({ status: 'error', code: 'network' }))), false)
  assert.equal(E.document(), before)
  // Uma mudança no documento aberto depois da base conta como devida.
  open({ _ts: T0 + 1 })
  assert.equal(JSON.parse(E.syncNeedsPull(json(BASE), false, same)), true)
})

test('syncAdopt asks without touching the document, and the server choice hands back the kept copy', () => {
  const before = open({ active: running(), workouts: [workout('w1', '2026-12-01')] })
  const reply = json({ status: 200, rev: 6, state: server({ workouts: [workout('w9', '2026-12-06')] }) })
  const asked = JSON.parse(E.syncAdopt('null', false, reply, json({ sameAccount: false }), NOW))
  assert.deepEqual([asked.changed, asked.push], [false, false])
  assert.deepEqual(asked.ask, { workouts: 1, bodyweight: 0, customEx: 0 })
  assert.deepEqual(asked.pre.workouts, ['w1'])
  assert.equal(E.document(), before)
  const taken = JSON.parse(E.syncAdopt('null', false, reply, json({ sameAccount: false, pre: asked.pre, choice: 'server' }), NOW))
  assert.deepEqual([taken.changed, taken.confirmed, taken.ask], [true, true, null])
  // A cópia guardada é o documento de antes, como o app grava; o aberto é o do servidor, com o treino.
  assert.deepEqual(taken.kept, JSON.parse(before))
  assert.deepEqual(ids(doc()), ['w9'])
  assert.equal(doc().active.id, 'agora')
})

test('syncUnsynced counts the open document against the fingerprint', () => {
  open({ workouts: [workout('w1', '2026-12-01')] })
  const fp = E.syncFingerprint()
  assert.deepEqual(JSON.parse(E.syncUnsynced(fp, false, json(BASE))), { owed: false, count: 0 })
  const before = open({ _ts: T0 + 10, workouts: [workout('w1', '2026-12-01'), workout('w2', '2026-12-05')] })
  assert.deepEqual(JSON.parse(E.syncUnsynced(fp, false, json(BASE))), { owed: true, count: 1 })
  assert.deepEqual(JSON.parse(E.syncUnsynced('null', true, 'null')), { owed: true, count: null })
  assert.equal(E.document(), before)
})

test('syncFingerprint is the lib fingerprint of the open document', () => {
  const before = open({ workouts: [workout('w1', '2026-12-01')], routines: [{ id: 'r1', name: 'A', ex: [] }] })
  const fp = JSON.parse(E.syncFingerprint())
  assert.deepEqual(fp, syncFingerprint(doc()))
  assert.deepEqual(Object.keys(fp.w), ['w1'])
  assert.deepEqual(Object.keys(fp.r), ['r1'])
  assert.equal(E.document(), before)
})
