// Testes do plans.js, os programas e o rodízio no documento aberto, pelo que o Swift chama no
// runtime.js (entra e sai texto JSON), rodando direto no Node, sem o build, com o documento do
// freshState, as rotinas montadas aqui e o pacote pt-BR guardado em Sources/HexEngine/Resources/langs.
// As regras têm os testes delas no frontend/src/lib (programmes.test.js, rotation.test.js,
// queue.test.js, starter.test.js); aqui ficam o caminho até elas, o carimbo, as leituras e o documento
// que veio do openGym 1.4.6, um teste por item da Task 1 do plano da fase 5C.
//
//   node --test apple/Packages/HexEngine/JS/plans.test.mjs
//
// Os testes dividem o documento aberto, como o JSContext do app: cada um abre o que quer antes. As
// datas são do relógio da máquina, como as do app, e os testes passam em qualquer fuso (conferidos em
// São Paulo, Zurique, Auckland e UTC, os fusos do check.mjs).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import zlib from 'node:zlib'
import * as R from './runtime.js'
import { t } from '../../../../frontend/src/lib/i18n-core.js'
import { fmtNum, isoOf } from '../../../../frontend/src/lib/format.js'
import { best1RM } from '../../../../frontend/src/lib/onerm.js'
import { weightIncrement } from '../../../../frontend/src/lib/progression.js'
import { pctWeight, rpeAs, REPEAT_BUMP } from '../../../../frontend/src/lib/programmes.js'
import { buildStarterProgramme } from '../../../../frontend/src/lib/starter.js'

const pack = lang => zlib.inflateRawSync(fs.readFileSync(new URL(`../Sources/HexEngine/Resources/langs/${lang}.json.deflate`, import.meta.url))).toString('utf8')
R.setLanguage(pack('en'), pack('pt-BR'))

const DAY = 86400000
// Segunda-feira, 9 de novembro de 2026, 10 h no relógio da máquina, e n dias depois, na mesma hora.
const NOW = new Date(2026, 10, 9, 10).getTime()
const on = n => new Date(2026, 10, 9 + n, 10).getTime()
const BENCH = '0025'  // supino com barra
const SQUAT = '0043'  // agachamento com barra
const ROW = '0027'    // remada curvada com barra
const GONE = 'exercicio-de-outro-aparelho'

const slot = (id, extra = {}) => ({ id, sets: 3, reps: 5, weight: 60, mode: 'reps', ...extra })
const PUSH = { id: 'r-push', name: 'Push', emoji: 'barbell', ex: [slot(BENCH)] }
const PULL = { id: 'r-pull', name: 'Pull', emoji: 'pullup', ex: [slot(ROW)] }
const LEGS = { id: 'r-legs', name: 'Legs', emoji: 'figureStrength', ex: [slot(SQUAT)] }
const PPL = { routines: [PUSH, PULL, LEGS], week: { 1: ['r-push'], 3: ['r-pull'], 5: ['r-legs'] } }

// Abre o documento do primeiro uso com as chaves de extra por cima, como o app abre uma cópia salva.
function open(extra = {}) {
  const doc = JSON.parse(R.freshDocument())
  R.restore(JSON.stringify({ ...doc, ...structuredClone(extra) }))
}
const act = (action, now = NOW) => JSON.parse(R.apply(JSON.stringify(action), now))
const doc = () => JSON.parse(R.document())
const programmes = (now = NOW) => JSON.parse(R.programmes(now))
const programme = (id, now = NOW) => JSON.parse(R.programme(id, now))
const rotation = (now = NOW) => JSON.parse(R.rotation(now))
// Uma ação inválida lança TypeError, e o documento fica como estava.
function rejects(action, now = NOW) {
  const before = R.document()
  assert.throws(() => R.apply(JSON.stringify(action), now), TypeError, JSON.stringify(action))
  assert.equal(R.document(), before)
}
// Um programa novo sobre o plano de agora, com n semanas; devolve o id.
const created = (weeks = 4, name = 'Bloco') => act({ type: 'programme.new', name, weeks }).result.id

// O documento preparado do app, como texto JSON, pelo nome da constante no FixtureDocuments.swift.
const SWIFT = fs.readFileSync(new URL('../../../HexGym/Fixtures/FixtureDocuments.swift', import.meta.url), 'utf8')
function fixture(name) {
  const m = SWIFT.match(new RegExp(`static let ${name} = #"""\\n([\\s\\S]*?)\\n\\s*"""#`))
  assert.ok(m, `não achei o documento ${name} no FixtureDocuments.swift`)
  const doc = JSON.parse(m[1])
  const now = doc._fixtureNow
  delete doc._fixtureNow
  return { doc, now }
}

test('1. with nothing yet, no programme runs, none is mine, and the three starters of openGym are offered', () => {
  open()
  const p = programmes()
  assert.equal(p.running, null); assert.deepEqual(p.mine, [])
  assert.deepEqual(p.starters.map(s => [s.id, s.weeks]), [['strength-4', 4], ['hypertrophy-6', 6], ['linear-12', 12]])
  assert.equal(p.starters[0].name, t('Strength block, 4 weeks')); assert.equal(p.starters[0].name, 'Bloco de força, 4 semanas')
  assert.ok(p.starters.every(s => s.summary.endsWith('dias por semana')), JSON.stringify(p.starters))
})

test('2. programme.new makes a programme of empty weeks over the current plan; 0 or 17 weeks are refused', () => {
  open(PPL)
  const { changed, result } = act({ type: 'programme.new', name: '  Força  ', weeks: 4 })
  assert.equal(changed, true)
  const p = doc().programmes[result.id]
  assert.deepEqual([p.id, p.name, p.at, p.weeks], [result.id, 'Força', NOW, [{}, {}, {}, {}]])
  assert.deepEqual(p.days, PPL.week)
  assert.deepEqual(programmes().mine, [{ id: result.id, name: 'Força', weeks: 4, schedule: { kind: 'days', routineNames: ['Push', 'Pull', 'Legs'] } }])
  // O mais novo vem primeiro (programmesOf), e o nome vazio é o do botão do openGym.
  act({ type: 'programme.new', name: ' ', weeks: 1 }, NOW + 1)
  assert.deepEqual(programmes().mine.map(p => p.name), [t('My programme'), 'Força']); assert.equal(t('My programme'), 'Meu programa')
  rejects({ type: 'programme.new', name: 'X', weeks: 0 })
  rejects({ type: 'programme.new', name: 'X', weeks: 17 })
  rejects({ type: 'programme.new', name: 'X', weeks: 2.5 })
})

test('3. programme.useCurrentPlan takes the fixed week, and in a rotation profile the sequence', () => {
  open(PPL)
  const id = created()
  act({ type: 'week.set', day: 6, routineIds: ['r-legs'] })
  act({ type: 'programme.useCurrentPlan', id })
  assert.deepEqual(doc().programmes[id].days, { ...PPL.week, 6: ['r-legs'] }); assert.equal(doc().programmes[id].sequence, undefined)
  act({ type: 'schedule.mode', mode: 'rotation' })
  act({ type: 'rotation.save', sequence: ['r-push', 'r-pull', 'rest'] })
  act({ type: 'programme.useCurrentPlan', id })
  const p = doc().programmes[id]
  assert.deepEqual(p.sequence, ['r-push', 'r-pull', 'rest']); assert.equal(p.days, undefined)
  assert.deepEqual(programme(id).schedule, { kind: 'sequence', routineNames: ['Push', 'Pull', t('Rest day')] })
  rejects({ type: 'programme.useCurrentPlan', id: 'nao-existe' })
})

test('4. programme.week keeps the %1RM of a lift and the effort of the week; a %1RM of 25 is refused', () => {
  open(PPL)
  const id = created()
  act({ type: 'programme.week', id, n: 2, deload: false, rpe: 8, targets: { [BENCH]: { pct: 80 }, [`r-legs:${SQUAT}`]: { pct: 75, rpe: 7.5 } } })
  assert.deepEqual(doc().programmes[id].weeks[1], { rpe: 8, t: { [BENCH]: { pct: 80 }, [`r-legs:${SQUAT}`]: { pct: 75, rpe: 7.5 } } })
  act({ type: 'programme.week', id, n: 4, deload: true, rpe: null, targets: {} })
  assert.deepEqual(doc().programmes[id].weeks[3], { deload: true })
  rejects({ type: 'programme.week', id, n: 1, deload: false, rpe: 8, targets: { [BENCH]: { pct: 25 } } })
  rejects({ type: 'programme.week', id, n: 1, deload: false, rpe: 11, targets: {} })
  rejects({ type: 'programme.week', id, n: 5, deload: false, rpe: null, targets: {} })
  rejects({ type: 'programme.week', id, n: 1, deload: 'sim', rpe: null, targets: {} })
  // A semana 3 como a 2, um pouco mais pesada: o %1RM sobe o REPEAT_BUMP, e o RPE fica.
  act({ type: 'programme.copyWeek', id, n: 3 })
  assert.deepEqual(doc().programmes[id].weeks[2], { rpe: 8, t: { [BENCH]: { pct: 80 + REPEAT_BUMP }, [`r-legs:${SQUAT}`]: { pct: 75 + REPEAT_BUMP, rpe: 7.5 } } })
  rejects({ type: 'programme.copyWeek', id, n: 1 })
})

test('5. programme(id) works the %1RM out with pctWeight, and gives null without a logged lift', () => {
  // Um supino de 100 kg × 1, o 1RM estimado de 100 kg.
  const workout = { id: 'w1', d: '2026-11-02', start: on(-7), end: on(-7) + 3600000, routineIds: ['r-push'], name: 'Push', entries: [{ id: BENCH, sets: [{ w: 100, r: 1, done: true }] }] }
  open({ ...PPL, workouts: [workout] })
  const id = created()
  act({ type: 'programme.week', id, n: 1, deload: false, rpe: null, targets: { [BENCH]: { pct: 80 }, [ROW]: { pct: 80 }, [GONE]: { pct: 70 } } })
  const w = programme(id).weeks[0]
  const by = Object.fromEntries(w.targets.map(x => [x.exId, x]))
  assert.equal(Math.round(best1RM(doc(), BENCH).est), 100)
  const expected = pctWeight(doc(), BENCH, 80, { step: weightIncrement(PUSH.ex[0], 'kg') })
  assert.equal(by[BENCH].aboutWeight, expected); assert.equal(expected, 80)
  assert.equal(by[ROW].aboutWeight, null)     // sem treino da remada
  assert.equal(by[SQUAT].pct, null); assert.equal(by[SQUAT].aboutWeight, null)   // sem %1RM
  assert.deepEqual([by[GONE].known, by[GONE].name, by[GONE].routineId], [false, t('Unknown exercise'), null])
  assert.deepEqual(w.targets.map(x => x.exId), [BENCH, ROW, SQUAT, GONE])
  assert.equal(programme('nao-existe'), null)
})

test('6. with effort logged as RIR, the effort label of an RPE 8 is the one of rpeAs', () => {
  open({ ...PPL, effort: 'rir' })
  const id = created()
  act({ type: 'programme.week', id, n: 1, deload: false, rpe: 8, targets: { [BENCH]: { pct: 75, rpe: 8.5 } } })
  const w = programme(id).weeks[0]
  const r = rpeAs(8, 'rir')
  assert.equal(w.effortLabel, `${r.k} ${fmtNum(r.v)}`); assert.equal(w.effortLabel, 'RIR 2'); assert.equal(w.rpe, 2)
  assert.equal(w.targets.find(x => x.exId === BENCH).rpe, rpeAs(8.5, 'rir').v)
  assert.equal(programme(id).weeks[1].effortLabel, null)
})

test('7. programme.start writes S.programme and the programme week, keeping the old one in saved; end puts it back', () => {
  open(PPL)
  const id = created()
  act({ type: 'week.set', day: 6, routineIds: ['r-push'] })
  const before = doc().week
  act({ type: 'programme.start', id })
  const S = doc()
  assert.deepEqual([S.programme.id, S.programme.startedOn, S.programme.cycle, S.programme.bump], [id, '2026-11-09', 1, 0])
  assert.deepEqual(S.week, PPL.week); assert.deepEqual(S.programme.saved.week, before)
  assert.deepEqual(programmes().running, { id, name: 'Bloco', week: 1, weeks: 4, done: false, paused: false, cycle: 1, deload: false, chip: 'Semana 1 de 4' })
  assert.equal(programme(id).running.id, id)
  act({ type: 'programme.end' })
  assert.equal(doc().programme, null); assert.deepEqual(doc().week, before)
  assert.equal(programmes().running, null)
  rejects({ type: 'programme.start', id: 'nao-existe' })
  // Sem calendário, como o botão desligado do openGym.
  open({ routines: PPL.routines })
  rejects({ type: 'programme.start', id: created() })
})

test('8. the programme week is the calendar week of the profile: weekStart 1, 0 and 6', () => {
  const wednesday = on(2)  // quarta, 11 de novembro
  const weekAt = (ws, n) => {
    open({ ...PPL, weekStart: ws })
    const id = created(6)
    act({ type: 'programme.start', id }, wednesday)
    return programmes(on(n)).running.week
  }
  // Segunda: a segunda seguinte (16) já é a semana 2, e o domingo (15) ainda é a 1.
  assert.equal(weekAt(1, 6), 1); assert.equal(weekAt(1, 7), 2)
  // Domingo: o domingo (15) já é a semana 2, e o sábado (14) ainda é a 1.
  assert.equal(weekAt(0, 5), 1); assert.equal(weekAt(0, 6), 2)
  // Sábado: o sábado (14) já é a semana 2, e a sexta (13) ainda é a 1.
  assert.equal(weekAt(6, 4), 1); assert.equal(weekAt(6, 5), 2)
})

test('9. a pause of two weeks pushes the week of now on by two, and the chip says the week it had', () => {
  open(PPL)
  const id = created(6, 'Força')
  act({ type: 'programme.start', id }, NOW)
  assert.equal(programmes(on(7)).running.chip, 'Semana 2 de 6')
  act({ type: 'programme.pause' }, on(7))
  const paused = programmes(on(14)).running
  assert.deepEqual([paused.week, paused.paused, paused.chip], [2, true, 'Força, em pausa'])
  act({ type: 'programme.resume' }, on(21))
  assert.equal(doc().programme.startedOn, '2026-11-23'); assert.equal(doc().programme.pausedOn, undefined)
  const back = programmes(on(21)).running
  assert.deepEqual([back.week, back.paused, back.chip], [2, false, 'Semana 2 de 6'])
})

test('10. past the last week the programme is done, and its schedule stays in S.week, as in openGym', () => {
  open({ ...PPL, week: { 2: ['r-legs'] } })
  act({ type: 'week.set', day: 2, routineIds: ['r-legs'] })
  const id = created(2)
  act({ type: 'week.set', day: 4, routineIds: ['r-push'] })
  act({ type: 'programme.start', id })
  const done = programmes(on(14)).running
  assert.deepEqual([done.done, done.week, done.weeks, done.chip, done.deload], [true, 2, 2, t('Programme done'), false])
  assert.deepEqual(doc().week, { 2: ['r-legs'] })
})

test('11. programme.repeat with a bump of 2.5 starts over at cycle 2', () => {
  open(PPL)
  const id = created(2)
  act({ type: 'programme.start', id })
  act({ type: 'programme.repeat', bump: REPEAT_BUMP }, on(14))
  const run = doc().programme
  assert.deepEqual([run.cycle, run.bump, run.startedOn], [2, 2.5, '2026-11-23'])
  assert.deepEqual([programmes(on(14)).running.cycle, programmes(on(14)).running.week], [2, 1])
  rejects({ type: 'programme.repeat', bump: 5 })
})

test('12. programme.starter adds the starter programme and its routines, as buildStarterProgramme builds them', () => {
  open(PPL)
  const { result } = act({ type: 'programme.starter', starterId: 'strength-4' })
  const S = doc()
  const built = buildStarterProgramme('strength-4', t('Strength block, 4 weeks'), NOW)
  const added = S.routines.slice(PPL.routines.length)
  assert.deepEqual(added.map(r => [r.name, r.ex]), built.routines.map(r => [r.name, r.ex]))
  const p = S.programmes[result.id]
  assert.deepEqual([p.name, p.src, p.at, p.weeks], [built.programme.name, 'strength-4', NOW, built.programme.weeks])
  // Os dias apontam para as rotinas novas, pelo nome.
  const nameOf = (list, id) => list.find(r => r.id === id).name
  const days = ps => Object.fromEntries(Object.entries(ps.days).map(([d, ids]) => [d, ids.map(i => nameOf(ps === p ? added : built.routines, i))]))
  assert.deepEqual(days(p), days(built.programme))
  assert.equal(result.routines, built.routines.length)
  assert.deepEqual(S.week, PPL.week)
  rejects({ type: 'programme.starter', starterId: 'nao-existe' })
})

test('13. schedule.mode to rotation and back to week keeps the fixed week', () => {
  open(PPL)
  act({ type: 'rotation.save', sequence: ['r-push', 'r-pull'] })
  act({ type: 'schedule.mode', mode: 'week' })
  assert.equal(rotation().mode, 'week'); assert.deepEqual(doc().week, PPL.week)
  act({ type: 'schedule.mode', mode: 'rotation' })
  const r = rotation()
  assert.deepEqual([r.mode, r.running, r.next?.id], ['rotation', true, 'r-push'])
  assert.deepEqual(doc().week, PPL.week)
  act({ type: 'schedule.mode', mode: 'week' })
  assert.deepEqual([rotation().mode, rotation().running], ['week', false])
  assert.deepEqual(doc().week, PPL.week); assert.deepEqual(doc().rotation.sequence, ['r-push', 'r-pull'])
  rejects({ type: 'schedule.mode', mode: 'mes' })
})

test('14. rotation.save keeps two routines and a rest day; rotation.start gives the first as next; an id that is no routine is refused', () => {
  open(PPL)
  act({ type: 'schedule.mode', mode: 'rotation' })
  act({ type: 'rotation.save', sequence: ['r-push', 'rest', 'r-legs'] })
  assert.deepEqual(doc().rotation.sequence, ['r-push', 'rest', 'r-legs'])
  assert.deepEqual(rotation().sequence, [
    { kind: 'routine', id: 'r-push', name: 'Push' }, { kind: 'rest', id: 'rest', name: t('Rest day') }, { kind: 'routine', id: 'r-legs', name: 'Legs' },
  ])
  act({ type: 'rotation.stop' })
  assert.deepEqual([rotation().running, rotation().next], [false, null])
  act({ type: 'rotation.start' })
  assert.deepEqual([rotation().running, rotation().next, rotation().done, rotation().total], [true, { id: 'r-push', name: 'Push' }, 0, 1])
  assert.deepEqual([rotation().external, rotation().waiting, rotation().startsOn], [false, false, '2026-11-09'])
  act({ type: 'rotation.restart' }, on(1))
  assert.equal(doc().queue.strict, true); assert.equal(doc().queue.startsOn, '2026-11-10')
  rejects({ type: 'rotation.save', sequence: ['r-push', 'nao-existe'] })
  rejects({ type: 'rotation.save', sequence: ['rest'] })
  // A lista vazia para a passada e fica no rodízio, como o setSeq do openGym.
  act({ type: 'rotation.save', sequence: [] })
  assert.deepEqual([rotation().mode, rotation().running, doc().rotation.sequence], ['rotation', false, []])
  assert.deepEqual([rotation().external, rotation().waiting, rotation().startsOn], [false, false, null])
  // O Push feito fecha o primeiro pedaço do rodízio; o descanso empurra o Legs para depois de amanhã, e
  // a passada espera o dia dela (o "Dia de descanso. O rodízio volta em {0}." do Plan.jsx:402).
  const push = { id: 'w-push', d: '2026-11-09', start: NOW + 3600000, end: NOW + 7200000, routineIds: ['r-push'], routineId: 'r-push', name: 'Push', entries: [] }
  open({ ...PPL, workouts: [push] })
  act({ type: 'rotation.save', sequence: ['r-push', 'rest', 'r-legs'] })
  act({ type: 'rotation.save', sequence: ['r-push', 'rest', 'r-legs'] }, NOW + 3 * 3600000)
  const later = rotation()
  assert.deepEqual([later.waiting, later.startsOn, later.next, later.total], [true, '2026-11-11', { id: 'r-legs', name: 'Legs' }, 1])
})

test('15. a document of openGym 1.4.6 with a programme, a pass midway and keys HexGym does not know reads right and saves back whole', () => {
  const { doc: saved, now } = fixture('veioDoOpenGym146')
  R.restore(JSON.stringify(saved))
  const running = programmes(now).running
  assert.deepEqual([running.id, running.name, running.week, running.weeks, running.chip], ['og-prog-1', 'Empurrar e puxar', 2, 4, 'Semana 2 de 4'])
  const r = rotation(now)
  assert.deepEqual([r.mode, r.running, r.next, r.done, r.total], ['rotation', true, { id: 'r-push', name: 'Push' }, 2, 3])
  const p = programme('og-prog-1', now)
  assert.deepEqual(p.schedule, { kind: 'sequence', routineNames: ['Push', 'Pull', 'Legs'] })
  // Um alvo por exercício com carga das três rotinas (11), e o alvo só da rotina Legs no fim.
  const targets = p.weeks[0].targets
  assert.equal(targets.length, 12)
  assert.deepEqual(targets.filter(x => x.pct != null).map(x => [x.routineId, x.routineName, x.exId, x.pct]), [[null, null, '0025', 72.5], ['r-legs', 'Legs', '0043', 75]])
  assert.deepEqual([p.weeks[0].effortLabel, p.weeks[3].deload], ['RPE 7', true])
  // Uma ação qualquer: nenhuma chave se perde, e as que ela não mexe ficam iguais.
  act({ type: 'programme.pause' }, now)
  const back = doc()
  for (const k of Object.keys(saved)) assert.ok(Object.hasOwn(back, k), `perdeu ${k}`)
  for (const k of ['challenges', 'modules', 'reminder', 'coach', 'lang', 'chaveDoFuturo', 'rotation', 'queue', 'programmes', 'workouts', 'routines']) {
    assert.deepEqual(back[k], saved[k], k)
  }
  // O dia local do instante do documento: 9 de novembro em São Paulo e em Zurique, 10 em Auckland.
  assert.equal(back.programme.pausedOn, isoOf(new Date(now))); assert.ok(back._ts > saved._ts)
})

test('16. an action that changes nothing gives back the same document and changed: false', () => {
  open(PPL)
  const id = created(3, 'Força')
  act({ type: 'programme.week', id, n: 2, deload: false, rpe: 8, targets: { [BENCH]: { pct: 80 } } })
  act({ type: 'programme.copyWeek', id, n: 3 })
  act({ type: 'rotation.save', sequence: ['r-push', 'r-pull'] })
  act({ type: 'schedule.mode', mode: 'week' })
  const none = [
    { type: 'programme.rename', id, name: ' Força ' },
    { type: 'programme.weeks', id, weeks: 3 },
    { type: 'programme.useCurrentPlan', id },
    { type: 'programme.week', id, n: 2, deload: false, rpe: 8, targets: { [BENCH]: { pct: 80 } } },
    { type: 'programme.copyWeek', id, n: 3 },
    { type: 'programme.pause' }, { type: 'programme.resume' }, { type: 'programme.end' }, { type: 'programme.repeat', bump: 0 },
    { type: 'schedule.mode', mode: 'week' }, { type: 'rotation.stop' },
  ]
  const same = action => {
    const before = R.document()
    const { changed } = act(action)
    assert.equal(changed, false, JSON.stringify(action)); assert.equal(R.document(), before, JSON.stringify(action))
  }
  none.forEach(same)
  // Com o programa andando, pausar de novo e começar o rodízio que já anda também não mudam nada.
  act({ type: 'programme.start', id }); act({ type: 'programme.pause' })
  same({ type: 'programme.pause' })
  act({ type: 'schedule.mode', mode: 'rotation' })
  same({ type: 'rotation.start' }); same({ type: 'rotation.save', sequence: ['r-push', 'r-pull'] }); same({ type: 'schedule.mode', mode: 'rotation' })
  // Sem rodízio guardado, recomeçar não tem o que recomeçar.
  open(PPL)
  same({ type: 'rotation.restart' }); same({ type: 'rotation.start' })
  // A passada de fora (de um coach ou de um planner, sem o rotationId do rodízio do app): os botões do
  // rodízio não mexem nela, como no Plan.jsx:404-413, e a leitura diz que ela é de fora.
  const coach = { ids: ['r-push', 'r-pull'], since: NOW - 1000, startsOn: '2026-11-09', label: 'US W1' }
  open({ ...PPL, queue: coach, rotation: { id: 'rot-app', sequence: ['r-legs'], label: '' } })
  assert.deepEqual([rotation().running, rotation().external, rotation().next?.id], [true, true, 'r-push'])
  same({ type: 'rotation.restart' }); same({ type: 'rotation.stop' }); same({ type: 'rotation.start' })
  // Uma passada que não dá para ler (o recovery do openGym): o "Começar o rodízio" fica escondido.
  open({ ...PPL, queue: { ids: ['nao-existe'], since: NOW - 1000, startsOn: '2026-11-09' }, rotation: { id: 'rot-app', sequence: ['r-push'], label: '' } })
  same({ type: 'rotation.start' })
})
