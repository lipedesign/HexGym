// Os testes do lib/sync-client.js, as decisões da sincronização do openGym tiradas do
// store/useStore.js da 1.4.6 (Task 2 do plano da frente 5A do HexGym). Cada teste tem o nome da
// linha do useStore.js que ele prova. Só importa módulos do lib que o motor do HexGym tem, então o
// frontend/vitest.hexengine.config.js roda os mesmos testes contra o script do motor.
//
//   cd frontend && npx vitest run src/lib/sync-client.test.js
import { test, expect } from 'vitest'
import { adoptAfterPairing, afterPull, afterPush, carryActive, needsPull, preOf, pushBody, unsynced } from './sync-client.js'
import { DEF, clone } from './state-core.js'
import { localExtras } from './sync-merge.js'
import { syncFingerprint } from './sync-changes.js'

// Segunda-feira, 7 de dezembro de 2026, meio-dia em UTC; a base é de um dia antes.
const NOW = Date.UTC(2026, 11, 7, 12)
const T0 = NOW - 86400000

// Um treino terminado num dia, com uma série de supino de 100 kg.
const workout = (id, d, extra = {}) => {
  const start = Date.parse(`${d}T10:00:00Z`)
  return { id, d, start, end: start + 3600000, entries: [{ id: '0025', sets: [{ w: 100, r: 5, done: true }] }], ...extra }
}
// O treino em andamento, com 100 kg na série feita e na que falta.
const running = () => ({ id: 'agora', start: NOW - 600000, entries: [{ id: '0025', sets: [{ w: 100, r: 5, done: true }, { w: 100, r: 5 }] }] })
// Uma cópia do perfil como o app guarda: as chaves por cima do DEF, com o _ts da base.
const copy = (extra = {}) => Object.assign(clone(DEF), { _ts: T0 }, extra)
const ids = S => S.workouts.map(w => w.id).sort()
// O texto de um valor, para conferir que a decisão não mudou o que recebeu.
const text = v => JSON.stringify(v)

test('push body never carries active', () => {
  const S = copy({ active: running(), workouts: [workout('w1', '2026-12-01')] })
  const before = text(S)
  const body = pushBody(S, { rev: 7, ts: T0, wid: 'w7' })
  expect(Object.hasOwn(body.state, 'active')).toBe(false)
  expect(body).toMatchObject({ stamped: true, baseRev: 7, baseWid: 'w7' })
  expect(body.state.workouts).toEqual(S.workouts)
  // O treino segue no aparelho: o corpo é outra cópia, e o S fica como veio.
  expect(text(S)).toBe(before)
  expect(S.active.id).toBe('agora')
})

test('push without base goes without baseRev', () => {
  const S = copy({ workouts: [workout('w1', '2026-12-01')] })
  const forced = pushBody(S, null)
  expect(Object.hasOwn(forced, 'baseRev')).toBe(false)
  expect(Object.hasOwn(forced, 'baseWid')).toBe(false)
  expect(forced.stamped).toBe(true)
  // Uma base sem wid (de um servidor de antes do wid) leva só a revisão.
  const old = pushBody(S, { rev: 3, ts: T0 })
  expect(old.baseRev).toBe(3)
  expect(Object.hasOwn(old, 'baseWid')).toBe(false)
})

test('200 writes rev ts and wid', () => {
  const S = copy({ _ts: T0 + 5, workouts: [workout('w1', '2026-12-01')] })
  const base = { rev: 7, ts: T0, wid: 'w7' }
  const r = afterPush(S, { _ts: S._ts }, base, { status: 200, rev: 8, wid: 'w8' }, 0, NOW)
  expect(r.state).toBe(S)
  expect(r.base).toEqual({ rev: 8, ts: T0 + 5, wid: 'w8' })
  expect(r).toMatchObject({ owed: false, push: false, force: false, confirmed: true, ask: null })
  // Uma mudança feita durante o envio fica depois da base: o ts é o da cópia enviada.
  const later = copy({ _ts: T0 + 9 })
  expect(afterPush(later, { _ts: T0 + 5 }, base, { status: 200, rev: 8, wid: 'w8' }, 0, NOW).base.ts).toBe(T0 + 5)
  // Um servidor de antes das revisões responde sem rev: a base sai (o dropSync).
  expect(afterPush(S, { _ts: S._ts }, base, { status: 200 }, 0, NOW).base).toBe(null)
  // Sem wid na resposta, a base fica sem wid, como o writeSync.
  expect(afterPush(S, { _ts: S._ts }, base, { status: 200, rev: 8 }, 0, NOW).base).toEqual({ rev: 8, ts: T0 + 5 })
})

test('409 merges both workouts and pushes against the conflict rev', () => {
  const S = copy({ _ts: T0 + 50, active: running(), workouts: [workout('w1', '2026-12-01'), workout('w2', '2026-12-05')] })
  const server = copy({ _ts: T0 + 40, _wid: 'w9', workouts: [workout('w1', '2026-12-01'), workout('w3', '2026-12-06')] })
  const base = { rev: 7, ts: T0, wid: 'w7' }
  const [s0, v0] = [text(S), text(server)]
  const r = afterPush(S, { _ts: S._ts }, base, { status: 409, rev: 9, state: server }, 0, NOW)
  expect(ids(r.state)).toEqual(['w1', 'w2', 'w3'])
  // A base fica com o ts de antes, para a cópia juntada contar como não enviada (o mergeInto).
  expect(r.base).toEqual({ rev: 9, ts: T0, wid: 'w9' })
  expect(r).toMatchObject({ owed: true, push: true, force: false, confirmed: false })
  // A cópia juntada é carimbada (o persist com carimbo), depois de tudo o que as duas tinham.
  expect(r.state._ts).toBe(NOW)
  expect(r.state.active).toEqual(S.active)
  // O PUT seguinte vai contra a revisão do 409.
  expect(pushBody(r.state, r.base)).toMatchObject({ baseRev: 9, baseWid: 'w9' })
  expect([text(S), text(server)]).toEqual([s0, v0])
  // O segundo 409 seguido ainda junta.
  expect(afterPush(r.state, { _ts: r.state._ts }, r.base, { status: 409, rev: 10, state: server }, 1, NOW + 1).push).toBe(true)
})

test('third 409 in a row leaves the copy owed and unchanged', () => {
  const S = copy({ _ts: T0 + 50, workouts: [workout('w1', '2026-12-01')] })
  const server = copy({ _wid: 'w9', workouts: [workout('w3', '2026-12-06')] })
  const base = { rev: 7, ts: T0, wid: 'w7' }
  const r = afterPush(S, { _ts: S._ts }, base, { status: 409, rev: 9, state: server }, 2, NOW)
  expect(r.state).toBe(S)
  expect(r.base).toBe(base)
  expect(r).toMatchObject({ owed: true, push: false, confirmed: false })
  // Todo erro também: sem rede, um 500, um 413 do proxy, um token recusado.
  for (const reply of [{ status: 'error', code: 'network' }, { status: 500 }, { status: 413 }, { status: 401 }]) {
    const e = afterPush(S, { _ts: S._ts }, base, reply, 0, NOW)
    expect(e.state).toBe(S)
    expect(e).toMatchObject({ base, owed: true, push: false })
  }
})

test('pull adopts the server when nothing changed here, keeping the running workout in the server unit', () => {
  const base = { rev: 5, ts: T0, wid: 'a' }
  const S = copy({ active: running(), workouts: [workout('w1', '2026-12-01')] })
  delete S.lang
  const server = copy({ _ts: T0 + 100, _wid: 'b', _wids: ['a'], unit: 'lb', unitSet: { at: T0 + 90 }, workouts: [workout('w1', '2026-12-01'), workout('w4', '2026-12-06')] })
  delete server.lang
  const r = afterPull(S, base, false, { status: 200, rev: 6, state: server }, NOW)
  expect(ids(r.state)).toEqual(['w1', 'w4'])
  expect(r.state.unit).toBe('lb')
  // Os 100 kg do treino em andamento viram 220,5 lb, como o carryActive do useStore.js.
  expect(r.state.active.entries[0].sets.map(s => s.w)).toEqual([220.5, 220.5])
  expect(r.base).toEqual({ rev: 6, ts: T0 + 100, wid: 'b' })
  expect(r).toMatchObject({ owed: false, push: false, confirmed: true })
  // O HexGym não escreve o lang: uma cópia sem ele não ganha o do DEF.
  expect(Object.hasOwn(r.state, 'lang')).toBe(false)
  // O mesmo carryActive, exportado: na mesma unidade, o treino vai como está.
  expect(carryActive(S, copy())).toBe(S.active)
  expect(carryActive(copy(), server)).toBe(null)
})

test('pull merges when the server does not descend from the base', () => {
  // O servidor voltou de um backup: a mesma revisão com outro documento, que não descende da base.
  const base = { rev: 5, ts: T0, wid: 'a' }
  const S = copy({ workouts: [workout('w1', '2026-12-01'), workout('w2', '2026-12-05')] })
  const server = copy({ _ts: T0 - 1000, _wid: 'z', _wids: ['x'], workouts: [workout('w1', '2026-12-01')] })
  const r = afterPull(S, base, false, { status: 200, rev: 5, state: server }, NOW)
  expect(ids(r.state)).toEqual(['w1', 'w2'])
  expect(r.base).toEqual({ rev: 5, ts: T0, wid: 'z' })
  expect(r).toMatchObject({ owed: true, push: true, confirmed: false })
  // O que descende pelo _wids, sem mudança aqui, é adotado.
  const after = copy({ _ts: T0 + 10, _wid: 'c', _wids: ['x', 'a'], workouts: [workout('w1', '2026-12-01')] })
  expect(afterPull(S, base, false, { status: 200, rev: 6, state: after }, NOW)).toMatchObject({ push: false, confirmed: true, base: { rev: 6, wid: 'c' } })
  // Os dois mudaram: junta e envia.
  const changed = copy({ _ts: T0 + 20, workouts: [workout('w5', '2026-12-06')] })
  const both = afterPull(changed, base, false, { status: 200, rev: 6, state: after }, NOW)
  expect(ids(both.state)).toEqual(['w1', 'w5'])
  expect(both).toMatchObject({ push: true, base: { rev: 6, ts: T0, wid: 'c' } })
  // A revisão não andou: só envia o que mudou aqui, ou confirma.
  expect(afterPull(changed, base, false, { status: 200, rev: 5, state: { ...after, _wid: 'a' } }, NOW)).toMatchObject({ push: true, base })
  expect(afterPull(S, base, false, { status: 200, rev: 5, state: { ...after, _wid: 'a' } }, NOW)).toMatchObject({ push: false, confirmed: true, base })
  // Sem estado no servidor: a base vai para a revisão dele, e o que há aqui sobe.
  expect(afterPull(S, base, false, { status: 200, rev: 6, state: null }, NOW)).toMatchObject({ push: true, base: { rev: 6, ts: 0 } })
  // Sem resposta, fica tudo como estava.
  const off = afterPull(S, base, true, { status: 'error', code: 'network' }, NOW)
  expect(off.state).toBe(S)
  expect(off).toMatchObject({ base, owed: true, push: false })
})

test('pull with old server takes the newer _ts', () => {
  const S = copy({ _ts: T0, active: running(), workouts: [workout('w1', '2026-12-01')] })
  const newer = copy({ _ts: T0 + 100, workouts: [workout('w9', '2026-12-06')], accent: 'Nada disso!' })
  delete newer.lang
  const r = afterPull(S, { rev: 5, ts: T0 }, false, { status: 200, state: newer }, NOW)
  expect(ids(r.state)).toEqual(['w9'])
  expect(r.state.active).toEqual(S.active)
  expect(r.state.accent).toBe('lime')
  expect(Object.hasOwn(r.state, 'lang')).toBe(false)
  expect(r).toMatchObject({ base: null, push: false, confirmed: true })
  // A cópia daqui é a mais nova: ela sobe, sem base.
  const older = copy({ _ts: T0 - 100, workouts: [workout('w9', '2026-12-06')] })
  const up = afterPull(S, null, false, { status: 200, state: older }, NOW)
  expect(up.state).toBe(S)
  expect(up).toMatchObject({ base: null, owed: true, push: true })
  // Devida, a cópia daqui também sobe, mesmo com a do servidor mais nova.
  expect(afterPull(S, null, true, { status: 200, state: newer }, NOW)).toMatchObject({ base: null, push: true })
})

test('needsPull is false when rev and wid match', () => {
  const base = { rev: 5, ts: T0, wid: 'a' }
  expect(needsPull(base, false, { status: 200, rev: 5, wid: 'a' })).toBe(false)
  expect(needsPull(base, false, { status: 200, rev: 5 })).toBe(false)
  expect(needsPull({ rev: 5, ts: T0 }, false, { status: 200, rev: 5, wid: 'b' })).toBe(false)
  expect(needsPull(base, false, { status: 200, rev: 6, wid: 'a' })).toBe(true)
  expect(needsPull(base, false, { status: 200, rev: 5, wid: 'b' })).toBe(true)
  expect(needsPull(null, false, { status: 200, rev: 5, wid: 'a' })).toBe(true)
  expect(needsPull(base, true, { status: 200, rev: 5, wid: 'a' })).toBe(true)
  // Uma mudança daqui depois da base também é devida (o localChanged).
  expect(needsPull(base, false, { status: 200, rev: 5, wid: 'a' }, copy({ _ts: T0 + 1 }))).toBe(true)
  expect(needsPull(base, false, { status: 200, rev: 5, wid: 'a' }, copy())).toBe(false)
  // Sem rede ou com o token recusado, não há o que buscar; um servidor sem a rota busca tudo.
  expect(needsPull(base, false, { status: 'error', code: 'network' })).toBe(false)
  expect(needsPull(base, false, { status: 401 })).toBe(false)
  expect(needsPull(base, false, { status: 'error', code: 'not-paired' })).toBe(false)
  expect(needsPull(base, false, { status: 404 })).toBe(true)
  expect(needsPull(base, false, { status: 401, code: 'cf-access' })).toBe(true)
})

test('adopt asks with the counts and changes nothing', () => {
  const S = copy({ workouts: [workout('w1', '2026-12-01')], routines: [{ id: 'r1', name: 'A', ex: [] }] })
  const server = copy({ _ts: T0 + 100, _wid: 'b', workouts: [workout('w9', '2026-12-06')] })
  const before = text(S)
  const r = adoptAfterPairing(S, null, false, { status: 200, rev: 6, state: server }, { sameAccount: false, now: NOW })
  expect(r.ask).toEqual(localExtras(S, server))
  expect(r.ask).toMatchObject({ workouts: 1, routines: 1 })
  expect(r.state).toBe(S)
  expect(r).toMatchObject({ base: null, owed: false, push: false, confirmed: false })
  // O que a adoção registrou ao começar, para quando a pergunta voltar depois.
  expect(r.pre).toEqual(preOf(S))
  expect(r.pre.workouts).toEqual(['w1'])
  expect(text(S)).toBe(before)
  // Sem nada só daqui, não há pergunta: fica a cópia do servidor.
  const empty = copy()
  const taken = adoptAfterPairing(empty, null, false, { status: 200, rev: 6, state: server }, { sameAccount: false, now: NOW })
  expect(taken.ask).toBe(null)
  expect(ids(taken.state)).toEqual(['w9'])
  expect(taken).toMatchObject({ base: { rev: 6, ts: T0 + 100, wid: 'b' }, owed: false, push: false, confirmed: true })
  // Sem resposta, nada muda, e o pre vem para a próxima tentativa.
  const off = adoptAfterPairing(S, null, false, { status: 'error', code: 'network' }, { sameAccount: false, now: NOW })
  expect(off.state).toBe(S)
  expect(off).toMatchObject({ ask: null, push: false, pre: preOf(S) })
})

test('adopt server keeps the device copy aside and the running workout', () => {
  const S = copy({ active: running(), workouts: [workout('w1', '2026-12-01')] })
  const server = copy({ _ts: T0 + 100, _wid: 'b', unit: 'lb', unitSet: { at: T0 + 90 }, workouts: [workout('w9', '2026-12-06')], week: { 1: ['r9'] } })
  const reply = { status: 200, rev: 6, state: server }
  const r = adoptAfterPairing(S, null, false, reply, { sameAccount: false, choice: 'server', now: NOW })
  expect(r.kept).toBe(S)
  expect(ids(r.state)).toEqual(['w9'])
  expect(r.state.active.entries[0].sets.map(s => s.w)).toEqual([220.5, 220.5])
  expect(r.base).toEqual({ rev: 6, ts: T0 + 100, wid: 'b' })
  expect(r).toMatchObject({ owed: false, push: false, confirmed: true, ask: null })
  // Juntar: os treinos dos dois, o plano do servidor por cima do daqui, e o envio contra a revisão dele.
  const mine = { ...S, week: { 1: ['r1'], 3: ['r3'] } }
  const m = adoptAfterPairing(mine, null, false, reply, { sameAccount: false, choice: 'merge', now: NOW })
  expect(ids(m.state)).toEqual(['w1', 'w9'])
  expect(m.state.unit).toBe('lb')
  expect(m.state.week).toEqual({ 1: ['r9'], 3: ['r3'] })
  expect(m.state.active.entries[0].sets.map(s => s.w)).toEqual([220.5, 220.5])
  expect(m.kept).toBeUndefined()
  expect(m).toMatchObject({ base: { rev: 6, ts: 0, wid: 'b' }, owed: true, push: true })
  // O registrado depois do pre, numa adoção que não chegou ao servidor, é da conta: entra mesmo com "só o do servidor".
  const pre = preOf(S)
  const later = { ...S, workouts: [...S.workouts, workout('w2', '2026-12-07')] }
  const split = adoptAfterPairing(later, null, false, reply, { sameAccount: false, pre, choice: 'server', now: NOW })
  expect(split.kept).toBe(later)
  expect(ids(split.state)).toEqual(['w2', 'w9'])
  expect(split).toMatchObject({ push: true, base: { rev: 6, ts: 0, wid: 'b' } })
  // A pergunta conta só o que havia no pre.
  expect(adoptAfterPairing(later, null, false, reply, { sameAccount: false, pre, now: NOW }).ask.workouts).toBe(1)
})

test('adopt same account merges unless nothing changed since base', () => {
  const base = { rev: 5, ts: T0, wid: 'a' }
  const S = copy({ active: running(), workouts: [workout('w1', '2026-12-01')] })
  const server = copy({ _ts: T0 + 100, _wid: 'b', workouts: [workout('w1', '2026-12-01'), workout('w9', '2026-12-06')] })
  const reply = { status: 200, rev: 6, state: server }
  const same = { sameAccount: true, now: NOW }
  const taken = adoptAfterPairing(S, base, false, reply, same)
  expect(ids(taken.state)).toEqual(['w1', 'w9'])
  expect(taken.state.active).toEqual(S.active)
  expect(taken).toMatchObject({ base: { rev: 6, ts: T0 + 100, wid: 'b' }, owed: false, push: false, confirmed: true, ask: null })
  // Uma mudança daqui desde a base, ou uma devida, junta e envia, sem pergunta.
  const changed = { ...S, _ts: T0 + 1, workouts: [...S.workouts, workout('w2', '2026-12-05')] }
  const merged = adoptAfterPairing(changed, base, false, reply, same)
  expect(ids(merged.state)).toEqual(['w1', 'w2', 'w9'])
  expect(merged).toMatchObject({ base: { rev: 6, ts: T0, wid: 'b' }, push: true, ask: null })
  expect(adoptAfterPairing(S, base, true, reply, same)).toMatchObject({ push: true })
  expect(adoptAfterPairing(S, null, false, reply, same)).toMatchObject({ push: true })
  // O servidor sem nada: a cópia daqui sobe por cima, sem baseRev (o forceNext).
  const blank = adoptAfterPairing(S, null, false, { status: 200, rev: 0, state: null }, { sameAccount: false, now: NOW })
  expect(blank.state).toBe(S)
  expect(blank).toMatchObject({ base: { rev: 0, ts: 0 }, owed: true, push: true, force: true, ask: null })
  // Nada daqui e nada lá: só a base.
  expect(adoptAfterPairing(copy(), null, false, { status: 200, rev: 0, state: null }, same)).toMatchObject({ push: false, confirmed: true, base: { rev: 0, ts: 0 } })
})

test('deleted workout stays deleted after merge', () => {
  // Apagado aqui depois da última edição dele; o outro lado ainda tem a cópia velha e um treino novo.
  const old = workout('w2', '2026-12-02')
  const S = copy({ _ts: T0 + 50, workouts: [workout('w1', '2026-12-01')], deleted: { workouts: { w2: old.end + 1 } } })
  const server = copy({ _ts: T0 + 40, _wid: 'w9', workouts: [workout('w1', '2026-12-01'), old, workout('w3', '2026-12-06')] })
  const pushed = afterPush(S, { _ts: S._ts }, { rev: 7, ts: T0, wid: 'w7' }, { status: 409, rev: 9, state: server }, 0, NOW)
  expect(ids(pushed.state)).toEqual(['w1', 'w3'])
  // O mesmo numa busca em que os dois lados mudaram.
  const pulled = afterPull(S, { rev: 7, ts: T0, wid: 'w7' }, false, { status: 200, rev: 9, state: { ...server, _wids: ['w7'] } }, NOW)
  expect(ids(pulled.state)).toEqual(['w1', 'w3'])
  expect(pulled.push).toBe(true)
  // Apagado lá, e nada mudou aqui: a cópia do servidor vem sem ele.
  const there = copy({ _ts: T0 + 60, _wid: 'w8', _wids: ['w7'], workouts: [workout('w1', '2026-12-01')], deleted: { workouts: { w2: old.end + 1 } } })
  const mine = copy({ workouts: [workout('w1', '2026-12-01'), old] })
  expect(ids(afterPull(mine, { rev: 7, ts: T0, wid: 'w7' }, false, { status: 200, rev: 8, state: there }, NOW).state)).toEqual(['w1'])
  // E um 409 com o apagado de lá também não traz ele de volta.
  const back = afterPush({ ...mine, _ts: T0 + 5 }, { _ts: T0 + 5 }, { rev: 7, ts: T0, wid: 'w7' }, { status: 409, rev: 8, state: there }, 0, NOW)
  expect(ids(back.state)).toEqual(['w1'])
})

test('unsynced counts changes against the fingerprint', () => {
  const base = { rev: 5, ts: T0, wid: 'a' }
  const S0 = copy({ workouts: [workout('w1', '2026-12-01')], routines: [{ id: 'r1', name: 'A', ex: [] }] })
  const fp = syncFingerprint(S0)
  expect(unsynced(S0, fp, false, base)).toEqual({ owed: false, count: 0 })
  // Um treino novo e uma rotina mudada: duas mudanças.
  const S1 = { ...S0, _ts: T0 + 10, workouts: [...S0.workouts, workout('w2', '2026-12-05')], routines: [{ id: 'r1', name: 'B', ex: [] }] }
  expect(unsynced(S1, fp, true)).toEqual({ owed: true, count: 2 })
  // Sem o owed, a mudança depois da base conta do mesmo jeito.
  expect(unsynced(S1, fp, false, base)).toEqual({ owed: true, count: 2 })
  // Devida, mas igual à impressão digital: nada a perder.
  expect(unsynced(S0, fp, true, base)).toEqual({ owed: false, count: 0 })
  // Sem impressão digital, não dá para contar, e a cópia conta como devida.
  expect(unsynced(S1, null, true)).toEqual({ owed: true, count: null })
  // O treino em andamento nunca sincroniza: não conta.
  expect(unsynced({ ...S0, active: running() }, fp, true)).toEqual({ owed: false, count: 0 })
})
