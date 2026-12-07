// Testes do watch.js, o resumo que o iPhone manda ao Apple Watch (Task 2 do plano da fase 4), pelo que
// o Swift chama no runtime.js (entra e sai texto JSON) e pelas funções do watch.js direto, rodando no
// Node, sem o build, com o pacote pt-BR guardado em Sources/HexEngine/Resources/langs. A paridade com o
// buildSnapshot do openGym 1.4.6 tem o teste dela em frontend/src/lib/watch-snapshot.parity.test.js,
// que roda no Vitest do frontend.
//
//   node --test apple/Packages/HexEngine/JS/watch.test.mjs
//
// Os testes dividem o documento aberto, como o JSContext do app: cada um abre o que quer antes.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import zlib from 'node:zlib'
import * as R from './runtime.js'
import * as session from './session.js'
import * as actions from './actions.js'
import { WATCH_SNAPSHOT_MAX, fitSnapshot, iosBytes, sidOk, watchSetIds, watchSnapshot } from './watch.js'
import { buildDemoState } from '../../../../frontend/src/lib/demoSeed.js'
import { padHistory } from '../../../../scripts/hexgym/engine-load.mjs'
import { bestSetFor } from '../../../../frontend/src/lib/exercise-history.js'

const pack = lang => zlib.inflateRawSync(fs.readFileSync(new URL(`../Sources/HexEngine/Resources/langs/${lang}.json.deflate`, import.meta.url))).toString('utf8')
R.setLanguage(pack('en'), pack('pt-BR'))

const SEC = 1000
const MIN = 60 * SEC
const DAY = 24 * 60 * MIN
// Segunda-feira, 9 de novembro de 2026, 10 h no relógio da máquina.
const NOW = new Date(2026, 10, 9, 10, 0).getTime()
const BENCH = '0025'   // supino com barra
const INCLINE = '0047' // supino inclinado com barra
const CURL = '0294'    // rosca com halteres
const ROW = '0027'     // remada curvada com barra
const SQUAT = '0043'   // agachamento com barra
const PLANK = '0464'   // prancha, isométrico
const CARRY = '2914'   // carregar a barra acima da cabeça, em metros
const HOP = '4918'     // saltos, cardio

const slot = (id, extra = {}) => ({ id, sets: 3, reps: 8, weight: 60, mode: 'reps', ...extra })
// A semana de PPL: Push na segunda (com um superset de rosca e supino inclinado), Pull na quarta e
// Legs na sexta.
const PUSH = { id: 'r-push', name: 'Push', emoji: 'barbell', _ts: 11, ex: [slot(BENCH), slot(CURL, { sets: 2, reps: 10, weight: 12, sg: 'g1' }), slot(INCLINE, { sets: 2, reps: 10, weight: 40, sg: 'g1' })] }
const PULL = { id: 'r-pull', name: 'Pull', emoji: 'pullup', _ts: 12, ex: [slot(ROW)] }
const LEGS = { id: 'r-legs', name: 'Legs', emoji: 'figureStrength', _ts: 13, ex: [slot(SQUAT, { reps: 5, weight: 100 })] }
// Mais nove rotinas soltas (uma numa pasta) e duas arquivadas: uma pelo archived, outra pela pasta.
const EXTRA = Array.from({ length: 9 }, (_, i) => ({ id: `r-x${i}`, name: `Extra ${i}`, _ts: 20 + i, ex: [slot(i % 2 ? ROW : SQUAT)], ...(i === 4 ? { folder: 'Casa' } : {}) }))
const ARCHIVED = [
  { id: 'r-old', name: 'Velha', _ts: 40, archived: true, ex: [slot(BENCH)] },
  { id: 'r-arq', name: 'Arquivada', _ts: 41, folder: 'Archive', ex: [slot(BENCH)] },
]
const PPL = { routines: [PUSH, PULL, LEGS, ...EXTRA, ...ARCHIVED], week: { 1: ['r-push'], 3: ['r-pull'], 5: ['r-legs'] } }
// Um supino da semana passada, para o last e o best.
const PAST = {
  id: 'h-1', d: '2026-11-02', start: NOW - 7 * DAY, end: NOW - 7 * DAY + 50 * MIN, name: 'Push', routineId: 'r-push', routineIds: ['r-push'],
  entries: [{ id: BENCH, rid: 'r-push', target: { sets: 2, reps: 8, weight: 57.5 }, sets: [{ w: 57.5, r: 8, done: true }, { w: 57.5, r: 7, done: true }] }],
}
// As preferências do Watch como o Swift manda (WatchExtras), com os padrões do openGym.
const EXTRAS = {
  enabled: true, health: false, restHaptics: true, crown: 'reps', show: { hr: true, last: true, kcal: true, next: true, rest: 'ring' },
  discarded: [], acked: [], restAt: 0,
}

// Abre o documento do primeiro uso com as chaves de extra por cima, como o app abre uma cópia salva.
function open(extra = {}) {
  const doc = JSON.parse(R.freshDocument())
  R.restore(JSON.stringify({ ...doc, restSec: 120, ...structuredClone(extra) }))
}
const act = (action, now = NOW) => JSON.parse(R.sessionApply(JSON.stringify(action), now))
const doc = () => JSON.parse(R.document())
const snapOf = (extras = EXTRAS, now = NOW) => JSON.parse(R.watchSnapshot(JSON.stringify(extras), now))
// O documento aberto trocado pelo que fix faz numa cópia dele.
function edit(fix) {
  const d = doc()
  fix(d)
  R.restore(JSON.stringify(d))
}
// Os nomes de campo que o resumo não leva nas rotinas e no treino: os de músculo, de clipe e de pasta,
// e os do que o HexGym não tem (escolha 16).
const FORBIDDEN = /"(muscles|muscleNames|clip|clips|gif|folder|note|pausedAt|restPaused|restLeft|leftGymAt)"/
const plain = snap => JSON.stringify({ ready: snap.ready, active: snap.active })

test('without a workout: no active, the profile unit and rest, the now, and every routine that is not archived', () => {
  open(PPL)
  const snap = snapOf()
  assert.equal(snap.v, 1); assert.equal(snap.unit, 'kg'); assert.equal(snap.restSec, 120); assert.equal(snap.now, NOW)
  assert.equal(snap.active, null)
  assert.deepEqual(snap.ready.today.routineIds, ['r-push']); assert.equal(snap.ready.today.name, 'Push')
  assert.deepEqual(snap.ready.today.entries.map(e => e.id), [BENCH, CURL, INCLINE])
  assert.equal(snap.ready.today.entries[0].name, 'Supino Com Barra')
  // Doze rotinas fora as arquivadas: a de hoje e as onze outras, as sem pasta primeiro, como o Plan.
  assert.equal(snap.ready.others.length, 11)
  assert.deepEqual(snap.ready.others.map(o => o.routineIds[0]), ['r-pull', 'r-legs', 'r-x0', 'r-x1', 'r-x2', 'r-x3', 'r-x5', 'r-x6', 'r-x7', 'r-x8', 'r-x4'])
  assert.ok(snap.ready.others.every(o => !('folder' in o) && o.entries.length === 1))
  assert.doesNotMatch(plain(snap), FORBIDDEN)
  assert.equal('streak' in snap, false); assert.equal('routinesHash' in snap, false)
})

test('with a workout: each entry has the name, the mode, the sets with their sid, the group, last, best and step', () => {
  open({ ...PPL, workouts: [PAST], exUnit: { [CURL]: { unit: 'lb', _ts: 1 } } })
  act({ type: 'start', routineIds: ['r-push'], id: 'w-1' })
  act({ type: 'set.mark', entry: 0, set: 0, done: true }, NOW + MIN)
  edit(d => d.active.entries.push(
    { id: CARRY, target: { mode: 'distance', sets: 1, m: 40, weight: 20 }, sets: [{ w: 20, m: 40, done: false }] },
    { id: ROW, target: { sets: 1, reps: 10, weight: 0 }, sets: [{ w: 0, r: 10, done: false, bands: ['red'] }] },
  ))
  assert.equal(JSON.parse(R.watchSetIds(NOW + MIN)), true)
  const snap = snapOf({ ...EXTRAS, restAt: NOW + MIN, activeAt: NOW + MIN }, NOW + MIN + 5 * SEC)
  const A = snap.active
  assert.equal(A.id, 'w-1'); assert.equal(A.name, 'Push'); assert.equal(A.unit, 'kg'); assert.equal(A.cur, 0); assert.equal(A.restSec, 120)
  assert.equal(A.start, NOW); assert.equal(A.restAt, NOW + MIN); assert.equal(A.activeAt, NOW + MIN)
  const [bench, curl, incline, carry, row] = A.entries
  assert.deepEqual(A.entries.map(e => e.name), ['Supino Com Barra', 'Rosca Bíceps Com Halteres', 'Supino Inclinado Com Barra', 'Transporte Acima Da Cabeça Com Barra', 'Remada Curvada Com Barra'])
  assert.equal(bench.mode, 'reps'); assert.equal(bench.step, 1.25)
  assert.match(bench.last, /57/); assert.deepEqual(bench.best, { w: 57.5, r: 8 })
  assert.deepEqual(Object.keys(bench.sets[0]).sort(), ['at', 'done', 'r', 'sec', 'sid', 'w', 'warmup'])
  assert.equal(bench.sets[0].done, true); assert.equal(bench.sets[0].at, NOW + MIN); assert.equal(bench.sets[1].done, false)
  // A carga de começo é a da última vez (57,5 kg), pela regra de progressão do openGym.
  assert.equal(bench.sets[0].w, 57.5); assert.equal(bench.sets[0].r, 8); assert.equal(bench.sets[0].warmup, false)
  // O sid de cada série, um diferente do outro.
  const sids = A.entries.flatMap(e => e.sets.map(s => s.sid))
  assert.ok(sids.every(sidOk)); assert.equal(new Set(sids).size, sids.length)
  // O superset vai pelo group; a rosca na unidade própria, em lb, com o passo de lá.
  assert.equal(curl.group, 'g1'); assert.equal(incline.group, 'g1'); assert.equal(bench.group, undefined)
  assert.equal(curl.unit, 'lb'); assert.ok(curl.step > 0 && curl.step <= 2.5); assert.equal(bench.unit, undefined)
  assert.ok(Math.abs(curl.sets[0].w - 26.46) < 0.1)
  // O cardio de distância vai como cardio, com o track; a série com elástico leva o band.
  assert.equal(carry.mode, 'cardio'); assert.equal(carry.track, 'distance'); assert.equal(carry.sets[0].m, 40)
  assert.equal(typeof row.sets[0].band, 'string'); assert.ok(row.sets[0].band.length > 0)
  assert.doesNotMatch(plain(snap), FORBIDDEN)

  // Num perfil em lb, o passo do supino é 2,5 lb.
  open({ ...PPL, unit: 'lb' })
  act({ type: 'start', routineIds: ['r-push'], id: 'w-2' })
  assert.equal(snapOf().active.entries[0].step, 2.5)
})

test('the rest counting in active.rest goes as rest with endsAt and total, the side switch too, and none once over', () => {
  open(PPL)
  act({ type: 'start', routineIds: ['r-push'], id: 'w-1' })
  act({ type: 'set.mark', entry: 0, set: 0, done: true }, NOW + MIN)
  const ends = doc().active.rest.endsAt
  assert.deepEqual(snapOf(EXTRAS, NOW + MIN + 10 * SEC).active.rest, { endsAt: ends, total: 120 })
  // Acabado é o "Pronto" do openGym, que não vai ao Watch.
  assert.equal(snapOf(EXTRAS, ends).active.rest, null)
  assert.equal(snapOf(EXTRAS, ends + 30 * SEC).active.rest, null)
  // A pausa de trocar de lado.
  edit(d => { d.active.rest = { endsAt: NOW + 2 * MIN, total: 10, forIdx: 0, forSet: 1, kind: 'switch' } })
  assert.deepEqual(snapOf(EXTRAS, NOW + 2 * MIN - 5 * SEC).active.rest, { endsAt: NOW + 2 * MIN, total: 10 })
  assert.equal(snapOf(EXTRAS, NOW + 2 * MIN).active.rest, null)
})

test('an active from openGym with warm-up, drop set, sides, a timed set, cardio and noProg becomes an active the watch runs', () => {
  open(PPL)
  edit(d => {
    d.active = {
      id: 'og-1', name: 'Do openGym', start: NOW - 20 * MIN, d: '2026-11-09', cur: 1, noProg: true, rest: null,
      entries: [
        { id: BENCH, noProg: true, target: { sets: 2, reps: 8, weight: 60 }, sets: [
          { w: 30, r: 10, done: true, phase: 'warmup', at: NOW - 18 * MIN },
          { w: 60, r: 8, done: false, type: 'dropset', drops: [{ w: 45, r: 6 }] },
        ] },
        { id: CURL, noProg: true, target: { sets: 1, reps: 10, weight: 12, side: true }, sets: [
          { w: 12, r: 20, done: false, sides: { L: { w: 12, r: 10, done: true }, R: { w: 12, r: 10, done: false } } },
        ] },
        { id: PLANK, noProg: true, target: { mode: 'time', sets: 1, sec: 45 }, sets: [{ sec: 45, w: 0, done: false }] },
        { id: HOP, noProg: true, target: { mode: 'cardio', sets: 1, min: 20, speed: 8 }, sets: [{ min: 20, speed: 8, done: false }] },
      ],
    }
  })
  assert.equal(JSON.parse(R.watchSetIds(NOW)), true)
  const A = snapOf().active
  assert.equal(A.id, 'og-1'); assert.equal(A.cur, 1)
  const [bench, curl, plank, hop] = A.entries
  assert.equal(bench.sets[0].warmup, true); assert.equal(bench.sets[0].at, NOW - 18 * MIN); assert.equal(bench.sets[1].warmup, false)
  assert.equal(bench.sets[1].w, 60); assert.equal(bench.sets[1].r, 8)
  // A série por lado: os dois lados, cada um marcado à parte; o Watch tira dali o sideUp (o R).
  assert.deepEqual(curl.sets[0].sides, { L: { w: 12, r: 10, done: true }, R: { w: 12, r: 10, done: false } })
  assert.equal(curl.sets[0].done, false); assert.equal(curl.perSide, true)
  assert.equal(plank.mode, 'time'); assert.equal(plank.sets[0].sec, 45)
  assert.equal(hop.mode, 'cardio'); assert.equal(hop.track, undefined)
  assert.ok(A.entries.every(e => e.sets.every(s => sidOk(s.sid))))
})

test('the settings carry the extras, zones and clip off, the effort, the language and no weigh-in; healthGone only with health', () => {
  open({ ...PPL, effort: 'rpe', workouts: [PAST, { ...PAST, id: 'h-2', d: '2026-11-04', start: NOW - 5 * DAY, end: NOW - 5 * DAY + 40 * MIN }] })
  const deleted = JSON.parse(R.apply(JSON.stringify({ type: 'workout.delete', key: 'h-2' }), NOW - MIN))
  assert.equal(deleted.changed, true)
  const extras = {
    ...EXTRAS, health: true, restHaptics: false, crown: 'weight', show: { hr: false, last: true, kcal: false, next: true, rest: 'plain' },
    discarded: ['w-a', 'h-2'], acked: ['e1', 'e2'],
  }
  const snap = snapOf(extras)
  assert.deepEqual(snap.settings, {
    health: true, restHaptics: false, crown: 'weight',
    show: { clip: false, hr: false, last: true, kcal: false, next: true, zones: false, rest: 'plain' },
    lang: 'pt-BR', weighIn: false, effort: 'rpe',
  })
  assert.deepEqual(snap.discarded, ['w-a', 'h-2']); assert.deepEqual(snap.acked, ['e1', 'e2'])
  // O apagado e os descartados, do mais novo para o mais antigo, sem repetir.
  assert.deepEqual(snap.healthGone, ['hexgym-w-h-2', 'hexgym-w-w-a'])
  assert.equal('healthGone' in snapOf({ ...extras, health: false }), false)
  // Desligado no iPhone: o resumo vazio do openGym, com o settings, o acked e o discarded.
  const off = snapOf({ ...extras, enabled: false })
  assert.deepEqual(Object.keys(off), ['v', 'unit', 'active', 'ready', 'now', 'settings', 'discarded', 'acked', 'healthGone'])
  assert.equal(off.active, null); assert.equal(off.ready, null); assert.deepEqual(off.acked, ['e1', 'e2']); assert.equal(off.settings.crown, 'weight')
  // Sem o perfil de esforço, o effort não vai.
  open(PPL)
  assert.equal('effort' in snapOf().settings, false)
})

test('with 1,040 workouts, 30 routines and 70-letter names, the JSON fits 48 KB, keeps every set, cuts in openGym order and is ASCII', () => {
  const long = i => `Rotina de treino número ${String(i).padStart(2, '0')} com um nome bem comprido para o relógio`.padEnd(70, 'ç').slice(0, 70)
  const ids = [BENCH, INCLINE, CURL, ROW, SQUAT, PLANK]
  const routines = Array.from({ length: 30 }, (_, i) => ({ id: `r-${i}`, name: long(i), _ts: i + 1, ex: ids.map(id => slot(id)) }))
  const S0 = padHistory(buildDemoState(), 1040)
  open({ ...S0, active: null, routines, week: { 1: ['r-0'] }, dayPlan: {} })
  act({ type: 'start', routineIds: ['r-0', 'r-1'], id: 'w-big' })
  R.watchSetIds(NOW)
  const sets = doc().active.entries.reduce((n, e) => n + e.sets.length, 0)
  const text = R.watchSnapshot(JSON.stringify(EXTRAS), NOW)
  assert.ok(text.length <= WATCH_SNAPSHOT_MAX, `${text.length} bytes`)
  assert.doesNotMatch(text, /[^\x00-\x7f]/)
  const snap = JSON.parse(text)
  assert.equal(snap.active.entries.reduce((n, e) => n + e.sets.length, 0), sets)

  // A ordem do corte, sobre o resumo inteiro: primeiro o last e o best das outras rotinas, depois essas
  // rotinas do fim para o começo, e só então o treino de hoje e o treino em andamento.
  const full = watchSnapshot(JSON.parse(R.document()), EXTRAS, NOW)
  assert.ok(iosBytes(full) > WATCH_SNAPSHOT_MAX)
  assert.ok(full.ready.others.length === 29 && full.ready.others.some(o => o.entries.some(e => e.last)))
  const stripped = structuredClone(full)
  for (const o of stripped.ready.others) for (const e of o.entries) { delete e.last; delete e.best }
  assert.deepEqual(fitSnapshot(full, iosBytes(stripped)), stripped)
  const fewer = fitSnapshot(full, iosBytes(stripped) - 1)
  assert.ok(fewer.ready.others.length < 29); assert.deepEqual(fewer.ready.today, full.ready.today); assert.deepEqual(fewer.active, full.active)
  const tiny = fitSnapshot(full, 4000)
  assert.equal(tiny.ready, null)
  assert.ok(tiny.active.entries.every(e => !('last' in e) && !('best' in e)))
  assert.equal(tiny.active.entries.reduce((n, e) => n + e.sets.length, 0), sets)
  // O resumo que entra não muda.
  assert.ok(full.ready.others.length === 29)
  // O best de cada exercício do treino é o do bestSetFor do openGym sobre o histórico inteiro.
  const D = JSON.parse(R.document())
  for (const e of full.active.entries) {
    const b = bestSetFor(D, e.id, e.mode)?.set
    assert.deepEqual(e.best, b ? (e.mode === 'time' ? { sec: b.sec ?? null, w: b.w ?? null } : { w: b.w ?? null, r: b.r ?? null }) : undefined, e.id)
  }
  assert.ok(full.active.entries.some(e => e.best))
})

test('a snapshot after set.mark reuses ready, last and best; a routine change makes a new ready, a saved workout a new best', () => {
  const fresh = JSON.parse(R.freshDocument())
  const step = (S, action, now) => session.apply(S, action, now).doc
  let S = { ...fresh, ...structuredClone(PPL), workouts: [structuredClone(PAST)] }
  S = step(S, { type: 'start', routineIds: ['r-push'], id: 'w-1' }, NOW)
  const first = watchSnapshot(S, EXTRAS, NOW)
  S = step(S, { type: 'set.mark', entry: 0, set: 0, done: true }, NOW + MIN)
  const second = watchSnapshot(S, EXTRAS, NOW + MIN)
  assert.equal(second.ready, first.ready)
  assert.equal(second.active.entries[0].best, first.active.entries[0].best); assert.equal(second.active.entries[0].last, first.active.entries[0].last)
  assert.ok(second.active.entries[0].sets[0].done)
  // Uma rotina mudada faz outro ready.
  S = actions.apply(S, { type: 'routine.rename', id: 'r-pull', name: 'Costas' }, NOW + 2 * MIN).doc
  const renamed = watchSnapshot(S, EXTRAS, NOW + 2 * MIN)
  assert.notEqual(renamed.ready, first.ready); assert.equal(renamed.ready.others[0].name, 'Costas')
  // Um treino gravado muda o histórico: o best sai de novo, com o recorde do treino de agora.
  S = step(S, { type: 'set.update', entry: 0, set: 1, fields: { w: 62.5, r: 8 } }, NOW + 3 * MIN)
  for (let set = 1; set < 3; set++) S = step(S, { type: 'set.mark', entry: 0, set, done: true }, NOW + (3 + set) * MIN)
  S = step(S, { type: 'finish' }, NOW + 10 * MIN)
  S = step(S, { type: 'start', routineIds: ['r-push'], id: 'w-2' }, NOW + 20 * MIN)
  const after = watchSnapshot(S, EXTRAS, NOW + 20 * MIN)
  assert.notEqual(after.active.entries[0].best, first.active.entries[0].best)
  assert.deepEqual(after.active.entries[0].best, { w: 62.5, r: 8 })
})

test('watchSnapshot and watchSetIds never read the clock', () => {
  const real = Date.now
  Date.now = () => { throw new Error('o resumo leu o relógio') }
  try {
    open({ ...PPL, workouts: [PAST], restSec: 95 })
    act({ type: 'start', routineIds: ['r-push'], id: 'w-1' })
    act({ type: 'set.mark', entry: 0, set: 0, done: true }, NOW + MIN)
    assert.equal(JSON.parse(R.watchSetIds(NOW + MIN)), true)
    const snap = snapOf({ ...EXTRAS, health: true }, NOW + MIN + SEC)
    assert.equal(snap.active.entries.length, 3); assert.equal(snap.ready.others.length, 11)
  } finally {
    Date.now = real
  }
})

test('watchSetIds gives a sid to each set without one, a new one to the copy, keeps the rest, and returns the same document when done', () => {
  const S = {
    unit: 'kg', routines: [], workouts: [], keep: { a: 1 },
    active: { id: 'w-1', entries: [
      { id: BENCH, sets: [{ w: 60, r: 8, sid: 'sKeep01' }, { w: 60, r: 8 }, { w: 60, r: 8, sid: 'sKeep01' }] },
      { id: ROW, sets: [{ w: 50, r: 10, sid: 'not a sid!' }, null] },
    ] },
  }
  const before = JSON.stringify(S)
  const out = watchSetIds(S)
  assert.notEqual(out, S); assert.equal(JSON.stringify(S), before)
  assert.equal(out.keep, S.keep); assert.equal(out.routines, S.routines)
  const rows = out.active.entries.flatMap(e => e.sets.filter(Boolean))
  assert.equal(rows[0].sid, 'sKeep01')
  assert.ok(rows.every(s => sidOk(s.sid))); assert.equal(new Set(rows.map(s => s.sid)).size, 4)
  assert.notEqual(rows[2].sid, 'sKeep01')
  assert.equal(watchSetIds(out), out)
  // O treino de antes sendo editado não ganha id, como lá.
  const editing = { ...S, active: { ...S.active, editingWorkoutId: 'h-1' } }
  assert.equal(watchSetIds(editing), editing)
})
