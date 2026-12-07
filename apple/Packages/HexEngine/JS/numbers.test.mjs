// Testes do numbers.js e das ações dos números no actions.js (Task 3 do plano da frente B da fase 5),
// pelo que o Swift chama no runtime.js (entra e sai texto JSON), rodando direto no Node, sem o build,
// com o documento do freshState e o pacote pt-BR guardado em Sources/HexEngine/Resources/langs.
//
//   node --test apple/Packages/HexEngine/JS/numbers.test.mjs
//
// Os treinos e os dias são montados no relógio local, como o openGym os lê (o workoutDay e o
// workoutAt), então os testes valem em qualquer fuso. Os 14 testes seguem a ordem do Step 1 da Task 3.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import zlib from 'node:zlib'
import * as R from './runtime.js'
import { isoOf, weekKey } from '../../../../frontend/src/lib/format.js'
import { countedS } from '../../../../frontend/src/lib/counted-log.js'
import { lifetimeVolume, workoutAt, workoutDay } from '../../../../frontend/src/lib/history.js'
import { lifetimeTotals } from '../../../../frontend/src/lib/lifetime.js'
import { streakInfo } from '../../../../frontend/src/lib/streak.js'
import { cardioWeekTotals } from '../../../../frontend/src/lib/cardio-goals.js'
import { estimate1RM } from '../../../../frontend/src/lib/onerm.js'
import { effortHistogram, effortSummary, effortWeeks, readsRatingsOnly, rirOf } from '../../../../frontend/src/lib/effort.js'
import { exerciseTimeRows } from '../../../../frontend/src/lib/exercise-time.js'
import { computeBalance } from '../../../../frontend/src/lib/structuralBalance.js'
import { TEMPLATES } from '../../../../frontend/src/lib/structuralBalanceTemplates.js'
import { buildDemoState } from '../../../../frontend/src/lib/demoSeed.js'
import { reportData } from '../../../../frontend/src/lib/report.js'

const pack = lang => zlib.inflateRawSync(fs.readFileSync(new URL(`../Sources/HexEngine/Resources/langs/${lang}.json.deflate`, import.meta.url))).toString('utf8')
R.setLanguage(pack('en'), pack('pt-BR'))

const DAY = 86400000
const MIN = 60000
// Segunda-feira, 7 de dezembro de 2026, meio-dia no relógio local.
const NOW = new Date(2026, 11, 7, 12, 0).getTime()
// O instante de n dias atrás, na hora h do relógio local.
const at = (n, h = 18, m = 0) => new Date(2026, 11, 7 - n, h, m).getTime()
const ago = n => isoOf(new Date(at(n, 12)))

// Um treino de `min` minutos começando n dias atrás às 18:00, com as entradas como o fim do treino
// grava (id, séries feitas).
function workout(id, n, entries, { h = 18, m = 0, min = 60, ...extra } = {}) {
  const start = at(n, h, m)
  return { id, d: isoOf(new Date(start)), start, end: start + min * MIN, name: 'Treino', entries, ...extra }
}
const sets = (w, r, k = 3, extra = {}) => Array.from({ length: k }, () => ({ w, r, done: true, ...extra }))
const entry = (id, rows, extra = {}) => ({ id, sets: rows, ...extra })

// Abre o documento do primeiro uso com as chaves de extra por cima, como o app abre uma cópia salva.
function open(extra = {}) {
  const doc = JSON.parse(R.freshDocument())
  R.restore(JSON.stringify({ ...doc, ...structuredClone(extra) }))
}
const act = (action, now = NOW) => JSON.parse(R.apply(JSON.stringify(action), now))
const doc = () => JSON.parse(R.document())
const summary = (now = NOW) => JSON.parse(R.progressSummary(now))
const activity = (metric, now = NOW) => JSON.parse(R.activity(metric, now))
const progress = (exId, metric = null, range = 0, now = NOW) => JSON.parse(R.exerciseProgress(exId, metric, range, now))
// Uma ação inválida lança TypeError, e o documento fica como estava.
function rejects(action) {
  const before = R.document()
  assert.throws(() => R.apply(JSON.stringify(action), NOW), TypeError, JSON.stringify(action))
  assert.equal(R.document(), before)
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} não é ${b}`)
const cell = (grid, d) => grid.weeks.flat().find(c => c.d === d)

test('progressSummary with no workout: zeros, no weight30, no lifetime, no streak, no effort', () => {
  open()
  const s = summary()
  assert.deepEqual(s.tiles, { workouts: 0, thisMonth: 0, weight30: null })
  assert.equal(s.lifetime, null)
  assert.equal(s.streak, null)
  assert.equal(s.hasEffort, false)
  assert.equal(s.hasTime, false)
  assert.equal(s.readiness, null)
  assert.equal(s.lastMeasurement, null)
  assert.equal(s.cardioWeek.show, false)
  assert.deepEqual(s.parts, ['overview', 'body', 'lifts'])
  assert.deepEqual(s.weightCard, { latest: null, points: [], goal: null })
})

test('progressSummary on the demo document matches the lib, and This month counts only the month of now', () => {
  open(buildDemoState())
  const D = doc()
  const C = countedS(D)
  const last = Math.max(...D.workouts.map(workoutAt))
  const now = last + 2 * 3600000
  const s = summary(now)
  assert.equal(s.tiles.workouts, C.workouts.length)
  const month = isoOf(new Date(now)).slice(0, 7)
  assert.equal(s.tiles.thisMonth, C.workouts.filter(w => workoutDay(w).slice(0, 7) === month).length)
  assert.ok(s.tiles.thisMonth > 0)
  const totals = lifetimeTotals(C)
  near(s.lifetime.volume, lifetimeVolume(C))
  assert.equal(s.lifetime.workouts, totals.workouts)
  assert.equal(s.lifetime.sets, totals.sets)
  near(s.lifetime.hours, totals.hours)
  const info = streakInfo(D, isoOf(new Date(now)))
  assert.equal(s.streak.weeks, info.current)
  assert.equal(s.streak.best, info.best)
  assert.equal(s.streak.freezes, info.freezes)
  assert.equal(s.streak.rule, info.rule)
  // Dois meses depois do último treino, o mês de now não tem nenhum, e o total continua.
  const later = summary(now + 62 * DAY)
  assert.equal(later.tiles.thisMonth, 0)
  assert.equal(later.tiles.workouts, C.workouts.length)
})

test('an exercise kept out of progression counts neither in the numbers nor in the lifetime total', () => {
  open({
    workouts: [
      workout('w1', 3, [entry('0025', sets(100, 5))]),
      workout('w2', 2, [entry('0043', sets(100, 5), { noProg: true })]),
      workout('w3', 1, [entry('0025', sets(100, 5)), entry('0043', sets(120, 5), { noProg: true })]),
    ],
  })
  const s = summary()
  assert.equal(s.tiles.workouts, 2)
  near(s.lifetime.volume, 2 * 1500)
  assert.equal(s.lifetime.sets, 6)
  assert.deepEqual(JSON.parse(R.exercisesWithHistory('')).map(e => e.id), ['0025'])
  // O mapa por tempo lê o documento inteiro: o dia do treino fora da progressão continua marcado;
  // por volume, não.
  assert.ok(cell(activity('time'), ago(2)).level > 0)
  assert.equal(cell(activity('vol'), ago(2)).level, 0)
})

test('modules: body off takes the body part and the weight tile; motivation off takes the streak', () => {
  const bodyweight = [{ d: ago(20), w: 82 }, { d: ago(1), w: 80.5 }]
  const workouts = [workout('w1', 1, [entry('0025', sets(100, 5))])]
  open({ workouts, bodyweight })
  let s = summary()
  assert.ok(s.parts.includes('body'))
  assert.equal(s.tiles.weight30.delta, -1.5)
  assert.equal(s.tiles.weight30.tone, 'plain')
  assert.ok(s.streak)
  open({ workouts, bodyweight, targetW: 78 })
  assert.equal(summary().tiles.weight30.tone, 'good')
  open({ workouts, bodyweight, modules: { body: false } })
  s = summary()
  // O supino com carga tem esforço estimável, e a parte do esforço fica.
  assert.deepEqual(s.parts, ['overview', 'lifts', 'effort'])
  assert.equal(s.tiles.weight30, null)
  open({ workouts, bodyweight, modules: { motivation: false } })
  s = summary()
  assert.equal(s.streak, null)
  assert.ok(s.parts.includes('body'))
})

test('streakRule.set changes the rule from the week of today on and keeps the past weeks; an unknown rule throws', () => {
  // Seis semanas treinadas, uma sem treino (coberta por um congelamento) e três treinadas, até esta.
  const weeks = [9, 8, 7, 6, 5, 4, 2, 1, 0]
  open({ weekStart: 1, workouts: weeks.map(k => workout(`w${k}`, k * 7, [entry('0025', sets(100, 5))])) })
  const before = summary().streak
  assert.ok(before.weeks > 3, `a sequência ${before.weeks} não passou pela semana sem treino`)
  const out = act({ type: 'streakRule.set', rule: 'off', today: ago(0) })
  assert.equal(out.changed, true)
  const D = doc()
  assert.equal(D.streakRule.rule, 'off')
  assert.equal(D.streakRule.since, weekKey(ago(0), 1))
  const after = summary().streak
  assert.equal(after.weeks, before.weeks)
  assert.equal(after.rule, 'off')
  assert.equal(after.weeks, streakInfo(D, ago(0)).current)
  assert.equal(JSON.parse(R.streakRules()).rule, 'off')
  assert.deepEqual(JSON.parse(R.streakRules()).rules.map(r => r.id), ['off', 'gentle', 'generous'])
  rejects({ type: 'streakRule.set', rule: 'xyz', today: ago(0) })
  rejects({ type: 'streakRule.set', rule: 'gentle', today: '2026-02-30' })
})

test('cardioGoals.set saves two goals and cardioWeek brings what was done this week; bad units and too many goals throw', () => {
  open({ workouts: [workout('r1', 0, [entry('2197', [{ min: 30, km: 5, done: true }])], { h: 7 })] })
  const out = act({ type: 'cardioGoals.set', goals: [{ kind: 'any', unit: 'min', v: 150 }, { kind: 'run', unit: 'km', v: 10 }] })
  assert.equal(out.changed, true)
  const D = doc()
  assert.deepEqual(D.cardioGoals, [{ kind: 'any', unit: 'min', v: 150 }, { kind: 'run', unit: 'km', v: 10 }])
  const c = summary().cardioWeek
  assert.equal(c.show, true)
  const week = cardioWeekTotals(countedS(D), { today: ago(0) }).at(-1)
  assert.deepEqual(c.goals.map(g => [g.kind, g.unit, g.goal]), [['any', 'min', 150], ['run', 'km', 10]])
  assert.equal(c.goals[0].have, week.by.any.min)
  assert.equal(c.goals[1].have, week.by.run.km)
  assert.equal(c.main.kind, 'any')
  assert.equal(c.weeks.length, 8)
  rejects({ type: 'cardioGoals.set', goals: [{ kind: 'any', unit: 'km', v: 5 }] })
  rejects({ type: 'cardioGoals.set', goals: [{ kind: 'run', unit: 'mi', v: 5 }] })
  rejects({ type: 'cardioGoals.set', goals: [{ kind: 'run', unit: 'min', v: 0 }] })
  // Um valor que o arredondamento do openGym leva a 0 também lança, em vez de apagar as metas.
  rejects({ type: 'cardioGoals.set', goals: [{ kind: 'run', unit: 'min', v: 0.3 }] })
  rejects({ type: 'cardioGoals.set', goals: [{ kind: 'run', unit: 'km', v: 0.0004 }] })
  rejects({ type: 'cardioGoals.set', goals: [{ kind: 'run', unit: 'min', v: 30 }, { kind: 'run', unit: 'min', v: 40 }] })
  const kinds = ['any', 'run', 'ride', 'swim', 'walk', 'hike', 'row']
  rejects({ type: 'cardioGoals.set', goals: kinds.flatMap(kind => [{ kind, unit: 'min', v: 30 }, { kind, unit: 'n', v: 2 }]) })
  // Sem metas, o cartão continua com o cardio da semana.
  act({ type: 'cardioGoals.set', goals: [] })
  assert.deepEqual(doc().cardioGoals, [])
  assert.equal(summary().cardioWeek.show, true)
})

test('activity has 53 columns of 7 days, ends with the week of today, starts on the profile weekStart, levels by quartiles', () => {
  // 10, 20, 30, 40 e 50 minutos em dias diferentes, e um treino sem fim (0 minuto).
  const workouts = [10, 20, 30, 40, 50].map((min, i) => workout(`w${i}`, 3 + i, [entry('0025', sets(60 + i * 10, 5))], { min }))
  workouts.push({ id: 'open', d: ago(10), start: at(10), entries: [entry('0025', sets(50, 5))] })
  for (const weekStart of [0, 1]) {
    open({ weekStart, workouts })
    const g = activity('time')
    assert.equal(g.metric, 'time')
    assert.equal(g.weeks.length, 53)
    assert.ok(g.weeks.every(col => col.length === 7))
    assert.ok(g.weeks.every(col => new Date(col[0].d + 'T12:00:00').getDay() === weekStart))
    assert.ok(g.weeks[52].some(c => c.d === ago(0)))
    assert.equal(g.to, g.weeks[52][6].d)
    assert.equal(g.from, g.weeks[0][0].d)
    // Os quartis de [10, 20, 30, 40, 50]: 20, 30 e 40.
    assert.deepEqual([3, 4, 5, 6, 7, 10].map(n => cell(g, ago(n)).level), [1, 2, 3, 4, 4, 1])
    assert.deepEqual(cell(g, ago(3)).keys, ['w0'])
    assert.equal(cell(g, ago(1)).level, 0)
    // Por volume, os quartis dos volumes de cada dia.
    const v = activity('vol')
    assert.equal(v.metric, 'vol')
    const vols = [3, 4, 5, 6, 7, 10].map(n => cell(v, ago(n)).value)
    const sorted = vols.filter(x => x > 0).sort((a, b) => a - b)
    const q = p => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]
    const lv = x => (!x ? 1 : x >= q(0.75) ? 4 : x >= q(0.5) ? 3 : x >= q(0.25) ? 2 : 1)
    assert.deepEqual([3, 4, 5, 6, 7, 10].map(n => cell(v, ago(n)).level), vols.map(lv))
  }
  // O ajuste do mapa vai para o documento.
  act({ type: 'settings.set', key: 'heatmapMetric', value: 'vol' })
  assert.equal(JSON.parse(R.settings()).heatmapMetric, 'vol')
  rejects({ type: 'settings.set', key: 'heatmapMetric', value: 'sets' })
})

test('a workout past midnight counts on the day it started', () => {
  // Domingo às 23:30 até segunda às 00:40.
  const night = { id: 'noite', d: ago(1), start: at(1, 23, 30), end: at(0, 0, 40), name: 'Noite', entries: [entry('0025', sets(100, 5))] }
  open({ workouts: [night] })
  const g = activity('time')
  // O único dia registrado é o maior dos quartis.
  assert.equal(cell(g, ago(1)).level, 4)
  assert.equal(cell(g, ago(1)).value, 70)
  assert.deepEqual(cell(g, ago(1)).keys, ['noite'])
  assert.equal(cell(g, ago(0)).level, 0)
  assert.equal(JSON.parse(R.exercisesWithHistory('')).find(e => e.id === '0025').last, ago(1))
  assert.equal(summary().tiles.thisMonth, 1)
})

test('exercisesWithHistory goes from the most recent to the oldest and finds by the pt-BR name', () => {
  open({
    workouts: [
      workout('a', 10, [entry('0047', sets(80, 5))]),
      workout('b', 5, [entry('0043', sets(120, 5)), entry('0047', sets(80, 5))]),
      workout('c', 2, [entry('0025', sets(100, 5))]),
    ],
  })
  const all = JSON.parse(R.exercisesWithHistory(''))
  assert.deepEqual(all.map(e => e.id), ['0025', '0043', '0047'])
  assert.deepEqual(all.map(e => e.sessions), [1, 1, 2])
  assert.deepEqual(all.map(e => e.last), [ago(2), ago(5), ago(5)])
  assert.equal(all[0].name, 'supino com barra')
  assert.deepEqual(JSON.parse(R.exercisesWithHistory('supino')).map(e => e.id), ['0025', '0047'])
  assert.deepEqual(JSON.parse(R.exercisesWithHistory('agachamento')).map(e => e.id), ['0043'])
})

test('exerciseProgress: one point per session, the best looks at the whole period, rangeTooShort only outside All, assisted lighter is better', () => {
  open({
    workouts: [
      workout('a', 40, [entry('0025', sets(105, 5))]),
      workout('b', 20, [entry('0025', sets(100, 5))]),
      workout('c', 5, [entry('0025', sets(102.5, 5))]),
    ],
  })
  const top = progress('0025', 'top')
  assert.equal(top.metric, 'top')
  assert.deepEqual(top.points.map(p => p.y), [105, 100, 102.5])
  assert.deepEqual(top.best, { y: 105, d: ago(40), text: top.best.text })
  assert.deepEqual(top.metrics.map(m => m.key).slice(0, 3), ['top', 'perSet', 'e1rm'])
  assert.equal(top.sessions.length, 3)
  assert.deepEqual(top.sessions.map(s => s.key), ['c', 'b', 'a'])
  assert.equal(top.sessions.at(-1).record, true)
  assert.equal(top.sessions[0].lines.length, 3)
  const e1 = progress('0025', 'e1rm')
  assert.equal(e1.points.length, 3)
  near(e1.best.y, estimate1RM(105, 5))
  // No intervalo de 30 dias, o gráfico tem dois treinos, e o melhor continua o de 40 dias atrás.
  const month = progress('0025', 'top', 30)
  assert.deepEqual(month.points.map(p => p.y), [100, 102.5])
  assert.equal(month.best.y, 105)
  assert.equal(month.rangeTooShort, false)
  // Uma métrica que não existe lança; uma que o exercício não tem cai na série mais pesada.
  assert.throws(() => R.exerciseProgress('0025', 'xyz', 0, NOW), TypeError)
  assert.equal(progress('0025', 'maxReps').metric, 'top')

  open({ workouts: [workout('a', 5, [entry('0025', sets(100, 5))])] })
  assert.equal(progress('0025', 'top', 30).rangeTooShort, true)
  assert.equal(progress('0025', 'top', 0).rangeTooShort, false)

  open({
    workouts: [
      workout('a', 30, [entry('1432', sets(40, 8))]),
      workout('b', 20, [entry('1432', sets(30, 8))]),
      workout('c', 10, [entry('1432', sets(35, 8))]),
    ],
  })
  const helped = progress('1432', 'top')
  assert.equal(helped.best.y, 30)
  assert.equal(helped.best.d, ago(20))
  assert.ok(!helped.metrics.some(m => m.key === 'e1rm'))
})

test('oneRepMax gives the profile formula and the list; settings.set takes oneRmFormula weighted and refuses xyz', () => {
  open()
  let o = JSON.parse(R.oneRepMax(100, 5, null, null))
  assert.equal(o.formula, 'epley')
  near(o.estimate, estimate1RM(100, 5, 'epley'))
  assert.deepEqual(o.formulas.map(f => f.key), ['epley', 'brzycki', 'lombardi', 'oconner', 'mayhew', 'wathan', 'lander', 'weighted'])
  near(o.formulas.find(f => f.key === 'brzycki').estimate, estimate1RM(100, 5, 'brzycki'))
  assert.equal(o.formulas.at(-1).name, 'Mistura de todas')
  near(JSON.parse(R.oneRepMax(100, 5, null, 'lander')).estimate, estimate1RM(100, 5, 'lander'))
  near(JSON.parse(R.oneRepMax(100, 5, 2, 'weighted')).estimate, estimate1RM(100, 5, 'weighted', 2))
  assert.equal(JSON.parse(R.oneRepMax(100, 20, null, 'epley')).estimate, null)
  assert.throws(() => R.oneRepMax(100, 5, null, 'xyz'), TypeError)
  act({ type: 'settings.set', key: 'oneRmFormula', value: 'weighted' })
  assert.equal(JSON.parse(R.settings()).oneRmFormula, 'weighted')
  o = JSON.parse(R.oneRepMax(100, 5, null, null))
  assert.equal(o.formula, 'weighted')
  near(o.estimate, estimate1RM(100, 5, 'weighted'))
  rejects({ type: 'settings.set', key: 'oneRmFormula', value: 'xyz' })
  rejects({ type: 'settings.set', key: 'oneRmFormula', value: 'constructor' })
})

test('effort: hidden with nothing rated or estimable; with RIR the weeks and the histogram match effort.js; estimated as Stats reads it', () => {
  open({ workouts: [workout('c', 3, [entry('2197', [{ min: 30, done: true }])])] })
  assert.equal(JSON.parse(R.effort(90, NOW)).show, false)

  // Seis treinos com RIR nas três últimas semanas: as notas bastam, e nada é estimado.
  const rated = [20, 17, 13, 10, 6, 3].map((n, i) => workout(`r${i}`, n, [entry('0025', sets(100, 5, 3, { rir: i % 4 }))]))
  open({ effort: 'rir', workouts: rated })
  const D = countedS(doc())
  const e = JSON.parse(R.effort(0, NOW))
  assert.equal(e.show, true)
  assert.equal(e.scale, 'rir')
  assert.equal(readsRatingsOnly(D, 0), true)
  assert.deepEqual(e.weeks.map(w => [w.t, w.rir, w.n, w.sets]), effortWeeks(D, 0, rirOf).map(w => [w.t, w.rir, w.n, w.sets]))
  assert.deepEqual(e.histogram.map(b => [b.rir, b.n, b.pct]), effortHistogram(D, 0, rirOf).map(b => [b.rir, b.n, b.pct]))
  assert.equal(e.summary.rated, effortSummary(D, 0, rirOf).rated)
  assert.equal(e.estimated, false)

  // Sem nota nenhuma, as séries com carga são estimadas; num intervalo sem treino, não há estimativa.
  open({ workouts: [120, 110, 100].map((n, i) => workout(`u${i}`, n, [entry('0025', sets(100 + i * 2.5, 5))])) })
  const all = JSON.parse(R.effort(0, NOW))
  assert.equal(all.show, true)
  assert.ok(all.summary.est > 0)
  assert.equal(all.estimated, true)
  const recent = JSON.parse(R.effort(90, NOW))
  assert.equal(recent.summary.est, 0)
  assert.equal(recent.estimated, false)
  assert.equal(recent.empty, true)
})

test('exerciseTime: [] with no ticked sets; the exerciseTimeRows lines, with 120 days ago outside 90 days and inside all', () => {
  open({ workouts: [workout('a', 3, [entry('0025', sets(100, 5))])] })
  assert.deepEqual(JSON.parse(R.exerciseTime(90, NOW)), [])
  const ticked = (id, n, exId) => {
    const w = workout(id, n, [entry(exId, sets(100, 5))])
    w.entries[0].sets.forEach((s, i) => { s.at = w.start + (i + 1) * 3 * MIN })
    return w
  }
  open({ workouts: [ticked('old', 120, '0043'), ticked('new', 3, '0025')] })
  const D = countedS(doc())
  const recent = JSON.parse(R.exerciseTime(90, NOW))
  assert.deepEqual(recent.map(r => [r.id, r.sessions, r.avg]), exerciseTimeRows(D.workouts, NOW - 90 * DAY).map(r => [r.id, r.sessions, r.avg]))
  assert.deepEqual(recent.map(r => r.id), ['0025'])
  assert.equal(recent[0].name, 'supino com barra')
  assert.deepEqual(JSON.parse(R.exerciseTime(0, NOW)).map(r => r.id).sort(), ['0025', '0043'])
})

test('structuralBalance gives each role its status, balance.override swaps a role and null brings it back; an empty report is zero', () => {
  open({ workouts: [workout('a', 5, [entry('0030', sets(100, 5)), entry('0047', sets(80, 5))])] })
  const b = JSON.parse(R.structuralBalance(null))
  assert.equal(b.template, 'poliquin')
  assert.deepEqual(b.templates.map(x => x.key), Object.keys(TEMPLATES))
  const lib = computeBalance(countedS(doc()), TEMPLATES.poliquin)
  assert.deepEqual(b.roles.map(r => [r.roleId, r.status]), lib.map(r => [r.roleId, r.status]))
  const incline = b.roles.find(r => r.roleId === 'inclineBench')
  assert.notEqual(incline.status, 'no-data')
  assert.equal(incline.exerciseId, '0047')
  assert.equal(incline.isOverridden, false)

  act({ type: 'balance.override', roleId: 'inclineBench', exerciseId: '0025' }, NOW)
  assert.deepEqual(doc().balanceOverrides['poliquin:inclineBench'], { id: '0025', _ts: NOW })
  const swapped = JSON.parse(R.structuralBalance(null)).roles.find(r => r.roleId === 'inclineBench')
  assert.equal(swapped.isOverridden, true)
  assert.equal(swapped.exerciseId, '0025')
  assert.equal(swapped.status, 'no-data')
  act({ type: 'balance.override', roleId: 'inclineBench', exerciseId: null }, NOW + 1)
  const back = JSON.parse(R.structuralBalance(null)).roles.find(r => r.roleId === 'inclineBench')
  assert.equal(back.isOverridden, false)
  assert.equal(back.exerciseId, '0047')
  rejects({ type: 'balance.override', roleId: 'nope', exerciseId: '0025' })
  rejects({ type: 'balance.override', roleId: 'inclineBench', exerciseId: 'nao-existe' })
  // O modelo do perfil muda a leitura sem o argumento.
  act({ type: 'settings.set', key: 'balanceTemplate', value: 'atg' })
  assert.equal(JSON.parse(R.structuralBalance(null)).template, 'atg')
  assert.equal(JSON.parse(R.structuralBalance('poliquin')).template, 'poliquin')
  rejects({ type: 'settings.set', key: 'balanceTemplate', value: 'constructor' })

  // O relatório dos últimos 7 dias de um documento com o treino de 30 dias atrás.
  open({ workouts: [workout('a', 30, [entry('0025', sets(100, 5))])] })
  const r = JSON.parse(R.report('7d', null, null, NOW))
  assert.equal(r.totals.workouts, 0)
  assert.equal(r.totals.volume, 0)
  assert.equal(r.totals.sets, 0)
  assert.deepEqual(r.workouts, [])
  assert.equal(r.range.to, ago(0))
  assert.equal(r.range.days, 7)
  assert.ok(!/[–—]/.test(r.summary))
  assert.throws(() => R.report('1y', null, null, NOW), TypeError)

  // O relatório é o reportData do report.js copiado (o report.js não entra no motor): nos 3 meses, os
  // números batem com o dele, com o dia de now.
  open({ weekStart: 0, bodyweight: [{ d: ago(40), w: 81 }, { d: ago(2), w: 80 }], workouts: [
    workout('a', 60, [entry('0025', sets(100, 5))], { prs: ['0025'] }),
    workout('b', 30, [entry('0025', sets(105, 5)), entry('0043', sets(140, 5))]),
    workout('c', 3, [entry('0043', sets(145, 5))], { prs: ['0043'] }),
  ] })
  // Cada ramo do reportData: as barras por semana (3m e 4w), por dia (7d) e por mês (um custom de
  // mais de 124 dias), o custom com o começo depois do fim, e as duas semanas (domingo e segunda).
  const same = (ours, want, label) => {
    for (const k of ['range', 'totals', 'prev', 'perWeek', 'buckets', 'calendar', 'bodyweight', 'weekStart', 'activities']) assert.deepEqual(ours[k], want[k], `${label}: ${k}`)
    assert.deepEqual(ours.lifts.map(({ name, ...l }) => l), want.lifts, `${label}: lifts`)
    assert.deepEqual(ours.prs.map(p => [p.id, p.d, p.best]), want.prs.map(p => [p.id, p.d, p.best]), `${label}: prs`)
    assert.deepEqual(ours.muscles.worked.map(m => [m.slug, m.sets]), want.muscles.worked.map(m => [m.slug, m.sets]), `${label}: worked`)
    assert.deepEqual(ours.muscles.missed.map(m => m.slug), want.muscles.missed.map(m => m.slug), `${label}: missed`)
  }
  const ranges = [['3m'], ['4w'], ['7d'], ['custom', ago(200), ago(0)], ['custom', ago(10), ago(70)]]
  for (const weekStart of [0, 1]) {
    open({ ...doc(), weekStart })
    for (const [range, from = null, to = null] of ranges) {
      same(JSON.parse(R.report(range, from, to, NOW)), reportData(doc(), { range, from, to, today: ago(0) }), `${range} ${from} ${to} ws${weekStart}`)
    }
  }
  open({ ...doc(), weekStart: 0 })
  const D = doc()
  const want = reportData(D, { range: '3m', today: ago(0) })
  const ours = JSON.parse(R.report('3m', null, null, NOW))
  same(ours, want, '3m')
  assert.deepEqual(ours.workouts.map(w => w.key), ['a', 'b', 'c'])
  const { weeks, ...streak } = ours.streak
  const { weeks: wantWeeks, ...wantStreak } = want.streak
  assert.deepEqual(streak, wantStreak)
  assert.equal(weeks, streakInfo(D, ago(0)).current)
  // Um período de antes de hoje não tem a sequência de agora.
  assert.equal(JSON.parse(R.report('custom', ago(70), ago(20), NOW)).streak.weeks, null)
})
