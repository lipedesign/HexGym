// Testes do weight.js e das ações do peso no actions.js (Task 1 do plano da frente B da fase 5), pelo
// que o Swift chama no runtime.js (entra e sai texto JSON), rodando direto no Node, sem o build, com
// o documento do freshState e o pacote pt-BR guardado em Sources/HexEngine/Resources/langs.
//
//   node --test apple/Packages/HexEngine/JS/weight.test.mjs
//
// Os dias são montados no relógio local, como o openGym os lê (o isoOf e o weighInAt), então os
// testes valem em qualquer fuso. Os 13 testes seguem a ordem do Step 1 da Task 1.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import zlib from 'node:zlib'
import * as R from './runtime.js'
import { t } from '../../../../frontend/src/lib/i18n-core.js'
import { fmtNum, isoOf } from '../../../../frontend/src/lib/format.js'
import { addWeighIn, defaultTimeFor, mergeDay, readingAt, settleDay } from '../../../../frontend/src/lib/weigh-ins.js'
import { weighInAt } from '../../../../frontend/src/lib/bodyweight.js'
import { convertStateUnit } from '../../../../frontend/src/lib/units.js'

const pack = lang => zlib.inflateRawSync(fs.readFileSync(new URL(`../Sources/HexEngine/Resources/langs/${lang}.json.deflate`, import.meta.url))).toString('utf8')
R.setLanguage(pack('en'), pack('pt-BR'))

// Segunda-feira, 7 de dezembro de 2026, meio-dia no relógio local.
const NOW = new Date(2026, 11, 7, 12, 0).getTime()
// O dia de n dias atrás, no relógio local (negativo é o futuro).
const ago = n => isoOf(new Date(2026, 11, 7 - n, 12))

// As pesagens [dia, hora, peso, id] como o addWeighIn do openGym grava, cada uma digitada na hora
// dela, no valor do dia `mode`.
function weighIns(rows, mode = 'first') {
  const S = { bodyweight: [] }
  for (const [d, at, w, id] of rows) addWeighIn(S, { d, at, w, id, t: readingAt(d, at) }, mode)
  return S.bodyweight
}

// Abre o documento do primeiro uso com as chaves de extra por cima, como o app abre uma cópia salva.
function open(extra = {}) {
  const doc = JSON.parse(R.freshDocument())
  R.restore(JSON.stringify({ ...doc, ...structuredClone(extra) }))
}
const act = (action, now = NOW) => JSON.parse(R.apply(JSON.stringify(action), now))
const doc = () => JSON.parse(R.document())
const summary = (range = 30, now = NOW) => JSON.parse(R.bodyweight(range, now))
const dayIn = d => doc().bodyweight.find(b => b.d === d)
// Uma ação inválida lança TypeError, e o documento fica como estava.
function rejects(action) {
  const before = R.document()
  assert.throws(() => R.apply(JSON.stringify(action), NOW), TypeError, JSON.stringify(action))
  assert.equal(R.document(), before)
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} não é ${b}`)

test('bodyweight with no weigh-in is empty, and the rate says there are too few', () => {
  open()
  const s = summary()
  assert.equal(s.latest, null)
  assert.deepEqual(s.points, [])
  assert.deepEqual(s.weeks, [])
  assert.equal(s.rate.enough, false)
  assert.equal(s.rate.n, 0)
  assert.equal(s.rate.status, null)
  assert.equal(s.delta30, null)
  assert.equal(s.goalText, null)
  assert.deepEqual([s.unit, s.max, s.daily, s.homeCard], ['kg', 700, 'first', true])
})

test('sixty days of weigh-ins: one point a day in 30 days, weeks on the profile weekStart, the openGym delta30', () => {
  const rows = Array.from({ length: 60 }, (_, i) => [ago(i), '07:10', 80 + (i % 5) * 0.2, `r${i}`])
  for (const weekStart of [0, 1]) {
    open({ weekStart, bodyweight: weighIns(rows) })
    const s = summary(30)
    assert.equal(s.points.length, 30)
    assert.deepEqual(s.points.map(p => p.d), Array.from({ length: 30 }, (_, i) => ago(29 - i)))
    assert.equal(new Set(s.points.map(p => p.d)).size, 30)
    assert.equal(summary(0).points.length, 60)
    // A semana começa no dia do perfil, e a mais nova vem primeiro.
    assert.ok(s.weeks.every(w => new Date(w.key + 'T12:00:00').getDay() === weekStart))
    assert.equal(s.weeks.reduce((n, w) => n + w.n, 0), 60)
    assert.ok(s.weeks[0].key > s.weeks.at(-1).key)
    assert.equal(s.weeks.at(-1).delta, null)
    // O bwDelta30 do views/Stats.jsx: a última menos a primeira pesagem dos últimos 30 dias.
    const bw30 = doc().bodyweight.filter(b => weighInAt(b) > NOW - 30 * 86400000)
    near(s.delta30, bw30.at(-1).w - bw30[0].w)
    near(s.delta30, 80 - 80.8)
    assert.deepEqual(s.latest, { d: ago(0), w: 80, t: readingAt(ago(0), '07:10') })
  }
})

test('two weigh-ins on one day give the day value by first, average and last, and both readings show', () => {
  const d = ago(1)
  open({ bodyweight: weighIns([[d, '07:10', 80, 'manha'], [d, '21:40', 81, 'noite']]) })
  for (const [mode, w] of [['first', 80], ['avg', 80.5], ['last', 81]]) {
    act({ type: 'settings.set', key: 'bwDaily', value: mode })
    const s = summary()
    assert.equal(s.daily, mode)
    assert.equal(s.latest.w, w)
    assert.equal(dayIn(d).w, w)
    const day = s.weeks[0].days[0]
    assert.equal(day.w, w)
    assert.deepEqual(day.readings, [
      { id: 'manha', at: '07:10', w: 80, src: null },
      { id: 'noite', at: '21:40', w: 81, src: null },
    ])
  }
})

test('the weekly rate is in, fast, slow or off against the corridor, and null without a goal', () => {
  const rows = [[13, 80.9], [11, 80.8], [9, 80.6], [6, 80.4], [3, 80.2], [0, 80]].map(([n, w], i) => [ago(n), '07:00', w, `p${i}`])
  open({ bodyweight: weighIns(rows) })
  let s = summary()
  assert.equal(s.rate.enough, true)
  assert.equal(s.rate.n, 6)
  assert.ok(s.rate.perWeek < -0.4 && s.rate.perWeek > -0.6, String(s.rate.perWeek))
  assert.equal(s.rate.status, null)
  assert.equal(s.corridor, null)
  const status = rateGoal => {
    act({ type: 'rateGoal.set', rateGoal })
    return summary().rate.status
  }
  assert.equal(status({ dir: 'lose', by: 'w', lo: 0.25, hi: 0.75 }), 'in')
  s = summary()
  assert.deepEqual(s.corridor, { lo: -0.75, hi: -0.25 })
  assert.deepEqual(s.rateGoal, { dir: 'lose', by: 'w', lo: 0.25, hi: 0.75 })
  assert.equal(status({ dir: 'lose', by: 'w', lo: 0.1, hi: 0.2 }), 'fast')
  assert.equal(status({ dir: 'lose', by: 'w', lo: 1, hi: 2 }), 'slow')
  assert.equal(status({ dir: 'hold', by: 'w', lo: 0, hi: 0.2 }), 'off')
  assert.equal(status(null), null)
})

test('weighIn.add rounds to 0.1, refuses a bad weight or day, and puts a weigh-in without a time on the openGym default', () => {
  open()
  const { changed, result } = act({ type: 'weighIn.add', d: ago(0), at: '07:00', w: 80.04, id: 'a' })
  assert.equal(changed, true)
  assert.equal(result.id, 'a')
  assert.deepEqual([dayIn(ago(0)).w, dayIn(ago(0)).ins[0].w, dayIn(ago(0)).ins[0].at], [80, 80, '07:00'])
  for (const bad of [
    { w: 0 }, { w: 0.04 }, { w: 700.1 }, { w: 'x' }, { w: null },
    { d: '2026-02-30' }, { d: 'ontem' }, { d: ago(-1) },
    { at: '25:00' }, { at: 7 }, { id: '' }, { id: 5 },
  ]) rejects({ type: 'weighIn.add', d: ago(2), at: '07:00', w: 80, id: 'b', ...bad })
  // O máximo do openGym ainda vale.
  assert.equal(act({ type: 'weighIn.add', d: ago(3), at: '07:00', w: 700, id: 'max' }).changed, true)
  // Ontem sem hora fica em ontem, na hora padrão do defaultTimeFor (08:00 num dia sem pesagem).
  const at = defaultTimeFor(doc(), ago(1), ago(0), NOW)
  assert.equal(at, '08:00')
  act({ type: 'weighIn.add', d: ago(1), at: null, w: 79.5, id: 'ontem' })
  assert.deepEqual(dayIn(ago(1)).ins.map(r => [r.id, r.at, r.w]), [['ontem', '08:00', 79.5]])
  // Hoje sem hora fica na hora de agora.
  act({ type: 'weighIn.add', d: ago(0), at: null, w: 80.2, id: 'agora' })
  assert.deepEqual(dayIn(ago(0)).ins.map(r => r.at), ['07:00', '12:00'])
})

test('on a past day with a weigh-in at 07:10 the form starts at 07:10, and a weigh-in at 07:10 corrects it', () => {
  const d = ago(2)
  open({ bodyweight: weighIns([[ago(5), '06:30', 81, 'velha'], [d, '07:10', 80, 'r1']]) })
  const form = JSON.parse(R.weighInForm(d, NOW))
  assert.deepEqual(form, {
    d, at: '07:10', start: 80,
    last3: [{ d, at: '07:10', w: 80 }, { d: ago(5), at: '06:30', w: 81 }],
  })
  assert.equal(JSON.parse(R.weighInForm(ago(0), NOW)).at, '12:00')
  assert.equal(JSON.parse(R.weighInForm(ago(1), NOW)).at, '08:00')
  assert.throws(() => R.weighInForm('2026-13-01', NOW), TypeError)
  const { result } = act({ type: 'weighIn.add', d, at: form.at, w: 81.2, id: 'novo' })
  assert.equal(result.id, 'r1')
  assert.deepEqual(dayIn(d).ins.map(r => [r.id, r.at, r.w]), [['r1', '07:10', 81.2]])
  assert.equal(dayIn(d).w, 81.2)
})

// O documento dos testes de apagar e desfazer: um dia com duas pesagens e um com uma só.
const A = ago(2), B = ago(1)
const twoDays = () => open({ bodyweight: weighIns([[A, '07:10', 80, 'r1'], [A, '21:40', 81, 'r2'], [B, '07:00', 79.8, 'r3']]) })

test('weighIn.remove of one of two weigh-ins marks it gone on the day; of the only one, takes the day into deleted', () => {
  twoDays()
  const one = act({ type: 'weighIn.remove', d: A, id: 'r2' })
  assert.equal(one.changed, true)
  assert.equal(one.result.undo.reading.id, 'r2')
  assert.equal(one.result.undo.day, null)
  assert.deepEqual(dayIn(A).ins.map(r => r.id), ['r1'])
  assert.ok(dayIn(A).gone.r2 > 0)
  assert.equal(doc().deleted?.bodyweight?.[A], undefined)

  const only = act({ type: 'weighIn.remove', d: B, id: 'r3' })
  assert.equal(only.result.undo.day.d, B)
  assert.equal(dayIn(B), undefined)
  assert.ok(doc().deleted.bodyweight[B] > 0)
  rejects({ type: 'weighIn.remove', d: A, id: 'nao-existe' })
  rejects({ type: 'weighIn.remove', d: ago(9), id: 'r1' })
})

test('weighIn.restore puts the same weigh-in back, and settleDay keeps it, in both cases of the removal', () => {
  twoDays()
  const before = { r2: dayIn(A).ins.find(r => r.id === 'r2'), B: dayIn(B) }
  const undoA = act({ type: 'weighIn.remove', d: A, id: 'r2' }).result.undo
  const removedA = structuredClone(dayIn(A))
  const undoB = act({ type: 'weighIn.remove', d: B, id: 'r3' }, NOW + 1000).result.undo

  assert.equal(act({ type: 'weighIn.restore', undo: undoA }, NOW + 2000).changed, true)
  const back = dayIn(A).ins.find(r => r.id === 'r2')
  assert.deepEqual([back.at, back.w], [before.r2.at, before.r2.w])
  assert.ok(back.t >= NOW + 2000)
  assert.ok(settleDay(structuredClone(dayIn(A))).ins.some(r => r.id === 'r2'))
  // Na sincronização com um aparelho que ainda tem o dia com a pesagem apagada, ela fica, nas duas ordens.
  assert.ok(mergeDay(structuredClone(removedA), structuredClone(dayIn(A))).ins.some(r => r.id === 'r2'))
  assert.ok(mergeDay(structuredClone(dayIn(A)), structuredClone(removedA)).ins.some(r => r.id === 'r2'))
  assert.equal(dayIn(A).w, 80)

  assert.equal(act({ type: 'weighIn.restore', undo: undoB }, NOW + 3000).changed, true)
  const dayB = dayIn(B)
  assert.deepEqual(dayB.ins.map(r => [r.id, r.at, r.w]), before.B.ins.map(r => [r.id, r.at, r.w]))
  assert.ok(dayB.t >= NOW + 3000)
  assert.ok(settleDay(structuredClone(dayB)).ins.some(r => r.id === 'r3'))
  // O dia volta como devolvido, não como apagado, na sincronização.
  assert.ok(doc().deleted.bodyweight[B] < 0)
  // Desfazer de novo não muda nada.
  assert.equal(act({ type: 'weighIn.restore', undo: undoA }, NOW + 4000).changed, false)
  rejects({ type: 'weighIn.restore', undo: { d: A } })
  rejects({ type: 'weighIn.restore', undo: null })
})

test('weighIn.edit changes the time and the weight of a weigh-in and works out the day value again', () => {
  open({ bodyweight: weighIns([[A, '07:10', 80, 'r1'], [A, '21:40', 81, 'r2']]) })
  assert.equal(dayIn(A).w, 80)
  const { changed } = act({ type: 'weighIn.edit', d: A, id: 'r1', to: { d: A, at: '22:00', w: 79.04 } })
  assert.equal(changed, true)
  assert.deepEqual(dayIn(A).ins.map(r => [r.id, r.at, r.w]), [['r2', '21:40', 81], ['r1', '22:00', 79]])
  assert.equal(dayIn(A).w, 81)
  // Para outro dia, e sem hora, como o salvar do BwSheet: 08:00 num dia que não é hoje.
  act({ type: 'weighIn.edit', d: A, id: 'r1', to: { d: B, at: null, w: 79 } })
  assert.deepEqual(dayIn(B).ins.map(r => [r.id, r.at, r.w]), [['r1', '08:00', 79]])
  assert.deepEqual(dayIn(A).ins.map(r => r.id), ['r2'])
  rejects({ type: 'weighIn.edit', d: A, id: 'nao-existe', to: { d: A, at: '07:00', w: 80 } })
  rejects({ type: 'weighIn.edit', d: A, id: 'r2', to: { d: A, at: '07:00', w: 0 } })
  rejects({ type: 'weighIn.edit', d: A, id: 'r2', to: { d: ago(-1), at: '07:00', w: 80 } })
  rejects({ type: 'weighIn.edit', d: A, id: 'r2', to: null })
})

test('weighInCheck is off at 20 % above the last weigh-in, with the openGym text, and not at 5 %', () => {
  open()
  assert.deepEqual(JSON.parse(R.weighInCheck(80)), { off: false, last: null, text: null })
  open({ bodyweight: weighIns([[A, '07:10', 80, 'r1']]) })
  const off = JSON.parse(R.weighInCheck(96))
  assert.equal(off.off, true)
  assert.equal(off.last, 80)
  assert.equal(off.text, t('{0} is more than 15% off your last weigh-in, {1}.', fmtNum(96) + ' kg', fmtNum(80) + ' kg'))
  assert.match(off.text, /96 kg/)
  assert.deepEqual(JSON.parse(R.weighInCheck(84)), { off: false, last: 80, text: null })
  // 92,04 grava 92, a exatos 15 %: não pede confirmação, como no openGym.
  assert.deepEqual(JSON.parse(R.weighInCheck(92.04)), { off: false, last: 80, text: null })
})

test('goal.set and rateGoal.set save and refuse what openGym refuses; workoutBw.set needs a running workout', () => {
  open({ bodyweight: weighIns([[A, '07:10', 80, 'r1']]) })
  act({ type: 'goal.set', targetW: 75.04 })
  assert.equal(doc().targetW, 75)
  assert.deepEqual([summary().goal, summary().goalText], [75, { kind: 'lose', by: 5 }])
  act({ type: 'goal.set', targetW: 80.02 })
  assert.equal(summary().goalText.kind, 'reached')
  act({ type: 'goal.set', targetW: 82 })
  assert.equal(summary().goalText.kind, 'gain')
  for (const targetW of [0, 700.1, 'x', undefined]) rejects({ type: 'goal.set', targetW })
  act({ type: 'goal.set', targetW: null })
  assert.equal(doc().targetW, null)
  assert.equal(summary().goalText, null)

  act({ type: 'rateGoal.set', rateGoal: { dir: 'gain', by: '%', lo: 0.5, hi: 0.25 } })
  assert.deepEqual(doc().rateGoal, { dir: 'gain', by: '%', lo: 0.5, hi: 0.25 })
  // A meta de manter grava o lo em 0, como o RateGoalSheet.
  act({ type: 'rateGoal.set', rateGoal: { dir: 'hold', by: 'w', lo: 3, hi: 0.5 } })
  assert.deepEqual(doc().rateGoal, { dir: 'hold', by: 'w', lo: 0, hi: 0.5 })
  for (const rateGoal of [
    { dir: 'meio', by: 'w', lo: 0.25, hi: 0.5 }, { dir: 'lose', by: 'kg', lo: 0.25, hi: 0.5 },
    { dir: 'lose', by: 'w', lo: 0, hi: 0 }, { dir: 'lose', by: 'w', lo: 'x', hi: 0.5 }, 'lose', undefined,
  ]) rejects({ type: 'rateGoal.set', rateGoal })
  act({ type: 'rateGoal.set', rateGoal: null })
  assert.equal(doc().rateGoal, null)

  rejects({ type: 'workoutBw.set', bw: 80 })
  const active = { id: 'treino-1', d: ago(0), start: NOW - 60000, routineIds: [], name: 'Treino', bw: 80, cur: 0, entries: [] }
  open({ active })
  act({ type: 'workoutBw.set', bw: 79.3 })
  assert.equal(doc().active.bw, 79.3)
  act({ type: 'workoutBw.set', bw: null })
  assert.equal(doc().active.bw, null)
  for (const bw of [0, 700.1, 'x', undefined]) rejects({ type: 'workoutBw.set', bw })
  // A edição de um treino salvo não é um treino em andamento (o runningOf do session.js).
  open({ active: { ...active, editingWorkoutId: 'w-velho' } })
  rejects({ type: 'workoutBw.set', bw: 79 })
})

test('switching the profile from kg to lb converts weigh-ins, their readings, the goal and the rate, and leaves measurements', () => {
  const measurements = [{ d: A, t: 1, waist: 80, custom: { gordura: { v: 12.5, u: 'kg' } } }]
  open({
    bodyweight: weighIns([[A, '07:10', 80, 'r1'], [A, '21:40', 81, 'r2']]),
    targetW: 75, rateGoal: { dir: 'lose', by: 'w', lo: 0.25, hi: 0.5 }, measurements,
  })
  const before = doc()
  const expected = convertStateUnit(before, 'lb')
  act({ type: 'settings.set', key: 'unit', value: 'lb' })
  const after = doc()
  assert.deepEqual(after.bodyweight, expected.bodyweight)
  assert.deepEqual(after.bodyweight[0].ins.map(r => r.w), [176.4, 178.6])
  assert.equal(after.bodyweight[0].w, 176.4)
  assert.equal(after.targetW, expected.targetW)
  assert.deepEqual(after.rateGoal, expected.rateGoal)
  assert.deepEqual(after.rateGoal, { dir: 'lose', by: 'w', lo: 0.55, hi: 1.1 })
  assert.deepEqual(after.measurements, before.measurements)
  assert.deepEqual([summary().unit, summary().max], ['lb', 1500])
})

test('settings.set takes weighIn and bwDaily; the modules turn the home card and the weigh-in before a workout off', () => {
  open()
  // O documento do primeiro uso não pesa antes do treino (o freshState do openGym).
  assert.equal(JSON.parse(R.settings()).weighIn, false)
  assert.equal(JSON.parse(R.weighInBeforeWorkout()), false)
  act({ type: 'settings.set', key: 'weighIn', value: true })
  act({ type: 'settings.set', key: 'bwDaily', value: 'avg' })
  assert.deepEqual([doc().weighIn, doc().bwDaily], [true, 'avg'])
  const s = JSON.parse(R.settings())
  assert.deepEqual([s.weighIn, s.bwDaily], [true, 'avg'])
  assert.equal(JSON.parse(R.weighInBeforeWorkout()), true)
  rejects({ type: 'settings.set', key: 'bwDaily', value: 'meio' })
  rejects({ type: 'settings.set', key: 'weighIn', value: 'sim' })

  // Uma cópia sem as chaves: o weighIn do DEF (true) e o valor do dia "first".
  const bare = JSON.parse(R.freshDocument())
  delete bare.weighIn; delete bare.bwDaily
  R.restore(JSON.stringify(bare))
  assert.deepEqual([JSON.parse(R.settings()).weighIn, JSON.parse(R.settings()).bwDaily], [true, 'first'])
  assert.equal(JSON.parse(R.weighInBeforeWorkout()), true)

  open({ weighIn: true, modules: { body: false } })
  assert.equal(summary().homeCard, false)
  assert.equal(JSON.parse(R.weighInBeforeWorkout()), false)
  open({ weighIn: false })
  assert.equal(summary().homeCard, true)
  assert.equal(JSON.parse(R.weighInBeforeWorkout()), false)
})
