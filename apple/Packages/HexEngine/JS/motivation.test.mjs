// Testes do motivation.js, os desafios do mês, os módulos, o lembrete, o empurrão e o status da
// academia no documento aberto, pelo que o Swift chama no runtime.js (entra e sai texto JSON), rodando
// direto no Node, sem o build, com o documento do freshState, as rotinas e os treinos montados aqui e o
// pacote pt-BR guardado em Sources/HexEngine/Resources/langs. As regras têm os testes delas no
// frontend/src/lib (challenges.test.js, modules.test.js, nudge.test.js, gym-reminder.test.js); aqui
// ficam o caminho até elas, o carimbo, as leituras, o documento que veio de outro aparelho e os fusos,
// um teste por item da Task 2 do plano da fase 5C.
//
//   node --test apple/Packages/HexEngine/JS/motivation.test.mjs
//
// Três arquivos do openGym que o motor copia em parte (o challenge-copy.js, o mobile.js e o
// gym-reminder.js) não carregam no Node como estão: o primeiro importa o i18n.js, que chama o
// import.meta.glob do Vite; o mobile.js lê o import.meta.env do Vite; e o gym-reminder.js importa o
// mobile.js e o api.js. O openGymFile abaixo os carrega pelo texto, com só aquelas linhas trocadas (o
// i18n.js pelo i18n-core.js, de onde ele reexporta o t, o tn e o dateLocale; o VITE_MOBILE por false; o
// MOBILE e o remoteAuth, que o statusOf não usa, por constantes) e os outros imports apontando para os
// mesmos arquivos de frontend/src/lib, que são os mesmos módulos que o motor usa aqui (o mesmo idioma).
// Assim, as cópias do motivation.js são comparadas com o código de verdade do openGym 1.4.6.
//
// As leituras e as ações rodam com o relógio preso (noClock): o Date.now() e o new Date() sem argumento
// lançam um erro, e um relógio lido de forma indireta, por uma função do openGym chamada sem o now,
// derruba o teste. Os testes 3 e 14 rodam cada fuso num processo filho do Node com o TZ posto, porque o
// node --test roda no fuso da máquina.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import zlib from 'node:zlib'
import * as R from './runtime.js'
import { t } from '../../../../frontend/src/lib/i18n-core.js'
import { isoOf, localTZ } from '../../../../frontend/src/lib/format.js'
import { CHALLENGES, KINDS, LOOKBACK, challengeOf, factsFor, levelOf, monthChallenges, pickChallenges, progressOf, shiftMonth } from '../../../../frontend/src/lib/challenges.js'
import { levelFrom } from './motivation.js'
import { GROUPS, MODULES, MODULE_IDS, PRESET } from '../../../../frontend/src/lib/modules.js'
import { TIME_ZONES } from '../../../../scripts/hexgym/engine-cases.mjs'
import { LOAD_REMINDER, padHistory, withProgramme } from '../../../../scripts/hexgym/engine-load.mjs'
import { buildDemoState } from '../../../../frontend/src/lib/demoSeed.js'

const pack = lang => zlib.inflateRawSync(fs.readFileSync(new URL(`../Sources/HexEngine/Resources/langs/${lang}.json.deflate`, import.meta.url))).toString('utf8')
const PT = () => R.setLanguage(pack('en'), pack('pt-BR'))
PT()

// Um arquivo de frontend/src/lib pelo texto, com as trocas pedidas (cada uma precisa aparecer uma vez
// só) e os imports './x.js' apontando para os arquivos de verdade, pela URL inteira. Também vai para o
// processo filho dos testes 3 e 14, pelo toString, e por isso só usa o que recebe e os globais.
async function openGymFile(lib, name, swaps, fsModule) {
  let code = fsModule.readFileSync(new URL(name, lib), 'utf8')
  for (const [from, to] of swaps) {
    if (code.split(from).length !== 2) throw new Error(`o ${name} não tem, uma vez só: ${from}`)
    code = code.replace(from, to)
  }
  code = code.replace(/(\bfrom\s*)'\.\/([\w.-]+\.js)'/g, (m, pre, file) => pre + JSON.stringify(new URL(file, lib).href))
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}
const LIB = new URL('../../../../frontend/src/lib/', import.meta.url)
const copyOf = () => openGymFile(LIB, 'challenge-copy.js', [["from './i18n.js'", "from './i18n-core.js'"]], fs)
const mobileOf = () => openGymFile(LIB, 'mobile.js', [["import.meta.env.VITE_MOBILE === '1'", 'false']], fs)
const gymOf = () => openGymFile(LIB, 'gym-reminder.js', [
  ["import { MOBILE } from './mobile.js'", 'const MOBILE = false'],
  ["import { remoteAuth } from './api.js'", 'const remoteAuth = null'],
], fs)

// O relógio preso enquanto fn roda: Date.now() e new Date() sem argumento lançam.
function noClock(fn) {
  const RealDate = globalThis.Date
  class Stopped extends RealDate {
    constructor(...a) {
      if (!a.length) throw new Error('leu o relógio: new Date()')
      super(...a)
    }
    static now() { throw new Error('leu o relógio: Date.now()') }
  }
  globalThis.Date = Stopped
  try { return fn() } finally { globalThis.Date = RealDate }
}

const DAY = 86400000
// Segunda-feira, 9 de novembro de 2026, 10 h no relógio da máquina, e n dias depois, na mesma hora.
const NOW = new Date(2026, 10, 9, 10).getTime()
const on = (n, h = 10, min = 0) => new Date(2026, 10, 9 + n, h, min).getTime()
const BENCH = '0025'  // supino com barra
const SQUAT = '0043'  // agachamento com barra

const PUSH = { id: 'r-push', name: 'Push', emoji: 'barbell', ex: [{ id: BENCH, sets: 3, reps: 8, weight: 60, mode: 'reps' }] }
const LEGS = { id: 'r-legs', name: 'Legs', emoji: 'figureStrength', ex: [{ id: SQUAT, sets: 3, reps: 5, weight: 100, mode: 'reps' }] }
// Um treino feito no dia (AAAA-MM-DD), às 10 h locais, com três séries de supino de 60 × 8.
function workout(d, routineId = 'r-push', extra = {}) {
  const start = new Date(d + 'T10:00:00').getTime()
  const sets = [0, 1, 2].map(i => ({ w: 60, r: 8, done: true, at: start + (i + 1) * 120000 }))
  return { id: `w-${d}-${routineId}`, d, start, end: start + 3600000, routineIds: [routineId], routineId, name: routineId, entries: [{ id: BENCH, sets }], ...extra }
}

// Abre o documento do primeiro uso com as chaves de extra por cima, como o app abre uma cópia salva.
function open(extra = {}) {
  const doc = JSON.parse(R.freshDocument())
  R.restore(JSON.stringify({ ...doc, ...structuredClone(extra) }))
}
const act = (action, now = NOW) => noClock(() => JSON.parse(R.apply(JSON.stringify(action), now)))
const doc = () => JSON.parse(R.document())
const challenges = (now = NOW) => noClock(() => JSON.parse(R.challenges(now)))
const medals = () => noClock(() => JSON.parse(R.medals()))
const modules = () => noClock(() => JSON.parse(R.modules()))
const reminderPlan = (now = NOW, days = 14) => noClock(() => JSON.parse(R.reminderPlan(now, days)))
// Os empurrões dos 7 dias a partir de now, os do buildNudgeNotifications do openGym com o documento
// inteiro (o motor lê só os treinos recentes, o recentFor). Devolve os dias deles.
function nudgesLikeOpenGym(mobile, now) {
  const mine = reminderPlan(now).slots.filter(s => s.kind === 'nudge' && s.at < now + 7 * DAY)
  const og = mobile.buildNudgeNotifications(doc(), new Date(now))
  assert.deepEqual(mine.map(s => [s.at, s.title, s.body]), og.map(n => [n.schedule.at.getTime(), n.title, n.body]))
  return mine.map(s => s.day)
}
const gymStatus = (now, leaveGym, graceMin) => noClock(() => JSON.parse(R.gymStatus(now, leaveGym, graceMin)))
// Uma ação inválida lança TypeError, e o documento fica como estava.
function rejects(action, now = NOW) {
  const before = R.document()
  assert.throws(() => noClock(() => R.apply(JSON.stringify(action), now)), TypeError, JSON.stringify(action))
  assert.equal(R.document(), before)
}
// Uma ação que não muda nada: o mesmo documento e changed: false.
function same(action, now = NOW) {
  const before = R.document()
  const { changed } = act(action, now)
  assert.equal(changed, false, JSON.stringify(action)); assert.equal(R.document(), before, JSON.stringify(action))
}

// O código de um processo filho do Node no fuso zone: o motor aberto no pt-BR, o local(y, m, d, h, min)
// do instante no relógio do fuso, o isoOf, o mobile.js do openGym pelo openGymFile e o body, que
// devolve o resultado. A saída é o JSON dele.
function inZone(zone, body) {
  const url = file => JSON.stringify(new URL(file, import.meta.url).href)
  const code = `
    import fs from 'node:fs'
    import zlib from 'node:zlib'
    import * as R from ${url('./runtime.js')}
    import { isoOf } from ${url('../../../../frontend/src/lib/format.js')}
    const pack = lang => zlib.inflateRawSync(fs.readFileSync(new URL('../Sources/HexEngine/Resources/langs/' + lang + '.json.deflate', ${url('./runtime.js')}))).toString('utf8')
    R.setLanguage(pack('en'), pack('pt-BR'))
    const local = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime()
    const openGymFile = ${openGymFile.toString()}
    const LIB = new URL(${url('../../../../frontend/src/lib/')})
    const mobileOf = () => openGymFile(LIB, 'mobile.js', [["import.meta.env.VITE_MOBILE === '1'", 'false']], fs)
    const result = await (async () => { ${body} })()
    process.stdout.write(JSON.stringify({ zone: Intl.DateTimeFormat().resolvedOptions().timeZone, result }))
  `
  const env = { ...process.env, TZ: zone }
  delete env.NODE_TEST_CONTEXT
  const out = JSON.parse(execFileSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', code], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }))
  assert.equal(out.zone, zone)
  return out.result
}

test('1. challenges of a profile with no workouts are the three of pickChallenges, read without writing; with past months, one of each kind', () => {
  open()
  const before = R.document()
  const c = challenges()
  assert.equal(R.document(), before)
  assert.equal(doc().challenges, undefined)
  const picked = pickChallenges(doc(), '2026-11')
  assert.equal(c.month, '2026-11'); assert.equal(c.items.length, 3)
  assert.deepEqual(c.items.map(i => [i.id, i.n]), picked.map(p => [p.id, p.n]))
  assert.deepEqual(c.items.map(i => i.kind), picked.map(p => challengeOf(p.id).kind))
  // Sem treino nenhum, nenhum desafio de esforço cabe (o volume, os recordes, as barras e o cardio pedem
  // algum antes), e o pickChallenges completa com os outros tipos, como no openGym.
  assert.deepEqual(c.items.map(i => i.kind), ['habit', 'explore', 'habit'])
  assert.deepEqual([c.on, c.hidden, c.shown, c.gold, c.newlyDone], [true, false, false, false, []])
  assert.ok(c.items.every(i => i.known && i.have === 0 && i.pct === 0 && !i.done))
  // Com treinos nos meses de antes e nenhum neste: um desafio de cada tipo, e o cartão aparece.
  open({ routines: [PUSH], workouts: ['2026-08-10', '2026-09-14', '2026-10-12', '2026-10-19'].map(d => workout(d)) })
  const later = challenges()
  assert.deepEqual(later.items.map(i => i.kind), KINDS)
  assert.deepEqual(later.items.map(i => [i.id, i.n]), pickChallenges(doc(), '2026-11').map(p => [p.id, p.n]))
  assert.equal(later.shown, true); assert.equal(doc().challenges, undefined)
  // O nível que o motor conta com os fatos de uma passada só (levelFrom) é o do levelOf do openGym: com
  // os três meses de antes, com só parte deles depois do primeiro treino e sem treino antes.
  for (const key of ['2026-11', '2026-10', '2026-09', '2026-08']) assert.deepEqual(levelOf_(doc(), key), levelOf(doc(), key), key)
})

// O levelFrom com os fatos do mês e dos LOOKBACK meses antes dele, contados juntos, como o motor conta.
const levelOf_ = (S, key) => levelFrom(S, key, factsFor(S, [key, ...Array.from({ length: LOOKBACK }, (_, i) => shiftMonth(key, -i - 1))]))

test('2. the month picked on another device is read as stored, unknown challenge included, and sync keeps it (review focus 1)', () => {
  const stored = { '2026-11': { picked: [{ id: 'workouts', n: 14 }, { id: 'volume', n: 50000, u: 'kg' }, { id: 'streak', n: 3 }], done: ['streak'], at: NOW - 9 * DAY } }
  open({ routines: [PUSH], workouts: [workout('2026-11-02'), workout('2026-11-04')], challenges: stored })
  const c = challenges()
  assert.notDeepEqual(c.items.map(i => i.id), pickChallenges(doc(), '2026-11').map(p => p.id))
  assert.deepEqual(c.items.map(i => [i.id, i.n, i.kind, i.known]), [['workouts', 14, 'habit', true], ['volume', 50000, 'effort', true], ['streak', 3, null, false]])
  assert.deepEqual(c.items.map(i => [i.have, i.done]), [[2, false], [2 * 3 * 60 * 8, false], [0, true]])
  assert.equal(c.items[0].title, '14 treinos este mês'); assert.equal(c.items[0].count, '2 / 14')
  assert.equal(c.items[2].title, t('Challenges'))
  same({ type: 'challenges.sync', month: '2026-11' })
  assert.deepEqual(doc().challenges, stored)
})

test('3. a workout at 23:30 on the 31st counts for that month in the three time zones, each in its own process (review focus 2)', () => {
  for (const zone of TIME_ZONES) {
    const got = inZone(zone, `
      const late = (y, m, d) => {
        const start = local(y, m, d, 23, 30)
        const sets = [{ w: 60, r: 8, done: true, at: start + 60000 }]
        return { id: 'w-' + y + m + d, d: isoOf(new Date(start)), start, end: start + 1500000, routineIds: ['r-push'], routineId: 'r-push', name: 'Push', entries: [{ id: '0025', sets }] }
      }
      const pick = { picked: [{ id: 'workouts', n: 4 }], done: [], at: 1 }
      const doc = JSON.parse(R.freshDocument())
      doc.workouts = [late(2026, 10, 31), late(2026, 12, 31)]
      // O mesmo treino sem o d, como um treino antigo: o dia sai do start, no relógio do fuso.
      doc.workouts.push({ ...late(2026, 10, 31), id: 'sem-d', d: undefined })
      doc.challenges = { '2026-10': pick, '2026-11': pick, '2026-12': pick, '2027-01': pick }
      R.restore(JSON.stringify(doc))
      const read = now => { const c = JSON.parse(R.challenges(now)); return [c.month, c.items[0].have] }
      return [read(local(2026, 10, 31, 23, 45)), read(local(2026, 11, 1, 0, 15)), read(local(2026, 12, 31, 23, 59)), read(local(2027, 1, 1, 0, 1))]
    `)
    assert.deepEqual(got, [['2026-10', 2], ['2026-11', 0], ['2026-12', 1], ['2027-01', 0]], zone)
  }
})

test('4. challenges.sync stores the month once; the second call gives changed: false', () => {
  open({ routines: [PUSH], workouts: [workout('2026-10-12'), workout('2026-10-19')] })
  const read = challenges()
  const first = act({ type: 'challenges.sync', month: '2026-11' })
  assert.equal(first.changed, true)
  assert.deepEqual(doc().challenges, { '2026-11': { picked: read.items.map(i => (i.id === 'volume' ? { id: i.id, n: i.n, u: 'kg' } : { id: i.id, n: i.n })), done: [], at: NOW } })
  assert.ok(doc()._ts >= NOW)
  same({ type: 'challenges.sync', month: '2026-11' }, NOW + DAY)
  assert.deepEqual(challenges(NOW + DAY).items, read.items)
  // Onde o cartão não aparece, nada é guardado: o módulo Motivação desligado, e um perfil sem treinos.
  open({ routines: [PUSH], workouts: [workout('2026-10-12')], modules: { motivation: false } })
  assert.equal(challenges().on, false)
  same({ type: 'challenges.sync', month: '2026-11' })
  open()
  same({ type: 'challenges.sync', month: '2026-11' })
  // Um mês depois do de agora, ou um texto que não é mês, é TypeError.
  rejects({ type: 'challenges.sync', month: '2026-12' })
  rejects({ type: 'challenges.sync', month: '2026-13' })
  rejects({ type: 'challenges.sync' })
})

test('5. a challenge done goes into done through challenges.sync, and the next read has no newlyDone', () => {
  const picks = { '2026-11': { picked: [{ id: 'workouts', n: 2 }, { id: 'weighins', n: 4 }, { id: 'newex', n: 3 }], done: [], at: NOW - 8 * DAY },
    // O mês passado, com a meta alcançada na última noite e o app aberto só agora: conta, quieto.
    '2026-10': { picked: [{ id: 'workouts', n: 1 }, { id: 'weighins', n: 5 }], done: [], at: NOW - 39 * DAY } }
  open({ routines: [PUSH], workouts: [workout('2026-10-31'), workout('2026-11-02'), workout('2026-11-04')], challenges: picks })
  const c = challenges()
  assert.deepEqual(c.newlyDone, ['workouts'])
  assert.deepEqual(c.items.map(i => [i.id, i.done, i.pct]), [['workouts', true, 1], ['weighins', false, 0], ['newex', false, 0]])
  assert.equal(act({ type: 'challenges.sync', month: '2026-11' }).changed, true)
  assert.deepEqual(doc().challenges['2026-11'], { ...picks['2026-11'], done: ['workouts'] })
  assert.deepEqual(doc().challenges['2026-10'], { ...picks['2026-10'], done: ['workouts'] })
  const next = challenges()
  assert.deepEqual(next.newlyDone, []); assert.equal(next.items[0].done, true)
  same({ type: 'challenges.sync', month: '2026-11' })
})

test('6. the three done give gold: true, and medals has the month with gold', () => {
  const picks = { '2026-11': { picked: [{ id: 'workouts', n: 2 }, { id: 'newex', n: 1 }, { id: 'weighins', n: 1 }], done: [], at: NOW - 8 * DAY },
    '2026-09': { picked: [{ id: 'workouts', n: 4 }, { id: 'weeks', n: 4 }, { id: 'muscles', n: 6 }], done: ['weeks'], at: NOW - 69 * DAY },
    '2026-08': { picked: [{ id: 'workouts', n: 4 }], done: [], at: NOW - 99 * DAY } }
  open({ routines: [PUSH], workouts: [workout('2026-11-02'), workout('2026-11-04')], bodyweight: [{ d: '2026-11-03', w: 80 }], challenges: picks })
  const c = challenges()
  assert.equal(c.gold, true); assert.deepEqual(c.newlyDone, ['workouts', 'newex', 'weighins'])
  assert.deepEqual(medals(), [{ month: '2026-09', label: 'setembro de 2026', done: ['weeks'], total: 3, gold: false }])
  act({ type: 'challenges.sync', month: '2026-11' })
  assert.deepEqual(medals(), [
    { month: '2026-11', label: 'novembro de 2026', done: ['newex', 'weighins', 'workouts'], total: 3, gold: true },
    { month: '2026-09', label: 'setembro de 2026', done: ['weeks'], total: 3, gold: false },
  ])
  assert.equal(challenges().gold, true)
})

test('7. the title and the count of every challenge are those of challenge-copy.js, in Portuguese and in English', async () => {
  const copy = await copyOf()
  // Uma meta e um "já foi" de cada desafio, e o volume também do outro lado (escolhido em libras num
  // perfil em kg, e em kg num em libras), grande e pequeno.
  const cases = CHALLENGES.flatMap(c => {
    if (c.id === 'volume') return [{ id: c.id, n: 50000, u: 'kg' }, { id: c.id, n: 6000, u: 'kg' }, { id: c.id, n: 110000, u: 'lb' }, { id: c.id, n: 8000, u: 'lb' }]
    return [{ id: c.id, n: 1 }, { id: c.id, n: 14 }]
  })
  const workouts = ['2026-11-02', '2026-11-04', '2026-11-06'].map(d => workout(d))
  try {
    for (const lang of ['pt-BR', 'en']) {
      if (lang === 'en') R.setLanguage(pack('en')); else PT()
      for (const unit of ['kg', 'lb']) {
        for (const p of cases) {
          open({ unit, routines: [PUSH], workouts, challenges: { '2026-11': { picked: [p], done: [], at: 1 } } })
          const [item] = challenges().items
          const shown = { ...p, have: item.have }
          assert.deepEqual([item.title, item.count], [copy.challengeTitle(shown, unit), copy.challengeCount(shown, unit)], `${lang} ${unit} ${JSON.stringify(p)}`)
        }
      }
      // E o mês das medalhas, o monthLabel.
      open({ routines: [PUSH], challenges: { '2026-11': { picked: [{ id: 'workouts', n: 1 }], done: ['workouts'], at: 1 } } })
      assert.equal(medals()[0].label, copy.monthLabel('2026-11'), lang)
    }
    assert.equal(medals()[0].label, 'November 2026')
  } finally {
    PT()
  }
})

test('8. challenges.hide hides the card until the next month, and next month hidden is false', () => {
  open({ routines: [PUSH], workouts: [workout('2026-11-02')] })
  assert.equal(act({ type: 'challenges.hide', month: '2026-11' }).changed, true)
  assert.equal(doc().challengesHidden, '2026-11')
  const c = challenges()
  assert.deepEqual([c.hidden, c.shown, c.on], [true, false, true])
  same({ type: 'challenges.hide', month: '2026-11' })
  same({ type: 'challenges.sync', month: '2026-11' })
  const december = challenges(new Date(2026, 11, 1, 0, 5).getTime())
  assert.deepEqual([december.month, december.hidden, december.shown], ['2026-12', false, true])
  rejects({ type: 'challenges.hide', month: '2026-12' })
  rejects({ type: 'challenges.hide', month: 'novembro' })
})

test('9. modules without S.modules are all on with the preset all; an unknown id is refused; a module HexGym does not know stays (review focus 1)', () => {
  open()
  const m = modules()
  assert.equal(m.preset, 'all')
  assert.deepEqual(m.groups.map(g => g.id), GROUPS.map(g => g.id))
  assert.deepEqual(m.groups.flatMap(g => g.modules.map(x => x.id)), MODULES.map(x => x.id))
  assert.ok(m.groups.every(g => g.modules.every(x => x.on)))
  assert.deepEqual([m.groups[2].title, m.groups[2].modules[0].title], [t('Extras'), t('Motivation')])
  assert.equal(m.groups[2].modules[0].title, 'Motivação')
  assert.deepEqual(m.presets.map(p => [p.id, p.title, p.desc]), ['training', 'body', 'all'].map(id => [id, t(PRESET[id].title), t(PRESET[id].desc)]))
  rejects({ type: 'module.set', id: 'futuro-do-opengym', on: false })
  rejects({ type: 'module.set', id: 'coach', on: 'não' })
  open({ modules: { 'futuro-do-opengym': true, seasonal: false, motivation: true } })
  assert.equal(modules().preset, 'custom')
  assert.equal(act({ type: 'module.set', id: 'coach', on: false }).changed, true)
  assert.deepEqual(doc().modules, { 'futuro-do-opengym': true, seasonal: false, motivation: true, coach: false })
  assert.equal(modules().groups[2].modules.find(x => x.id === 'coach').on, false)
  same({ type: 'module.set', id: 'coach', on: false })
})

test('10. module.preset "Just training" turns off the modules outside it, and the preset read back is the same', () => {
  open({ modules: { 'futuro-do-opengym': false } })
  assert.equal(act({ type: 'module.preset', preset: 'training' }).changed, true)
  const on = new Set(PRESET.training.on)
  assert.deepEqual(doc().modules, { 'futuro-do-opengym': false, ...Object.fromEntries(MODULE_IDS.map(id => [id, on.has(id)])) })
  const m = modules()
  assert.equal(m.preset, 'training')
  assert.deepEqual(m.groups.flatMap(g => g.modules.filter(x => x.on).map(x => x.id)), ['effort', 'plates', 'watch'])
  same({ type: 'module.preset', preset: 'training' })
  same({ type: 'module.preset', preset: 'custom' })
  rejects({ type: 'module.preset', preset: 'nada' })
  act({ type: 'module.preset', preset: 'body' })
  assert.equal(modules().preset, 'body')
})

test('11. reminderPlan with the reminder at 18:00 and workouts on Monday and Thursday gives the two reminders of the week, on time', async () => {
  open({ routines: [PUSH, LEGS], week: { 1: ['r-push'], 4: ['r-push', 'r-legs'] } })
  assert.deepEqual(reminderPlan(), { reminder: { on: false, time: '08:00', nudge: false, tone: 'friendly' }, slots: [] })
  assert.equal(act({ type: 'reminder.set', on: true, time: '18:00', nudge: false, tone: 'friendly' }).changed, true)
  assert.deepEqual(doc().reminder, { on: true, time: '18:00', tz: localTZ(), nudge: false, tone: 'friendly' })
  same({ type: 'reminder.set', on: true, time: '18:00', nudge: false, tone: 'friendly' })
  rejects({ type: 'reminder.set', on: true, time: '24:00', nudge: false, tone: 'friendly' })
  rejects({ type: 'reminder.set', on: true, time: '8:00', nudge: false, tone: 'friendly' })
  rejects({ type: 'reminder.set', on: true, time: '18:00', nudge: false, tone: 'gentil' })
  rejects({ type: 'reminder.set', on: 1, time: '18:00', nudge: false, tone: 'friendly' })
  const plan = reminderPlan(NOW, 7)
  assert.deepEqual(plan.reminder, { on: true, time: '18:00', nudge: false, tone: 'friendly' })
  assert.deepEqual(plan.slots, [
    { day: '2026-11-09', kind: 'reminder', at: on(0, 18), title: 'Dia de treino', body: t('{0} is on the plan today. Let’s go!', 'Push'), routineIds: ['r-push'] },
    { day: '2026-11-12', kind: 'reminder', at: on(3, 18), title: 'Dia de treino', body: t('{0} is on the plan today. Let’s go!', 'Push + Legs'), routineIds: ['r-push', 'r-legs'] },
  ])
  // A hora que já passou fica de fora: às 18:30 de segunda, só a de quinta.
  assert.deepEqual(reminderPlan(on(0, 18, 30), 7).slots.map(s => s.day), ['2026-11-12'])
  // O mesmo que o buildReminderNotifications do openGym, nos dias que ele cobre.
  const mobile = await mobileOf()
  const S = doc()
  const og = mobile.buildReminderNotifications(S, new Date(NOW)).filter(n => n.schedule.at.getTime() < NOW + 14 * DAY)
  assert.deepEqual(reminderPlan().slots.map(s => [s.at, s.title, s.body]), og.map(n => [n.schedule.at.getTime(), n.title, n.body]))
  // days fora de 1 a 31 é TypeError.
  assert.throws(() => R.reminderPlan(NOW, 0), TypeError); assert.throws(() => R.reminderPlan(NOW, 32), TypeError)
  // O histórico grande do engine-load.mjs, com o programa andando num rodízio e o lembrete com o
  // empurrão: a agenda (que lê só os treinos recentes, o recentFor) é a mesma que o mobile.js monta com
  // o documento inteiro, de hoje e de daqui a dez dias.
  const big = withProgramme(padHistory(buildDemoState(), 1040))
  R.restore(JSON.stringify({ ...big, reminder: LOAD_REMINDER }))
  const whole = doc()
  for (const from of [Date.now(), Date.now() + 10 * DAY]) {
    const mine = reminderPlan(from, 14).slots
    const og = [...mobile.buildReminderNotifications(whole, new Date(from)).filter(n => n.schedule.at.getTime() < from + 14 * DAY),
      ...mobile.buildNudgeNotifications(whole, new Date(from))].map(n => [n.schedule.at.getTime(), n.title, n.body]).sort((a, b) => a[0] - b[0])
    assert.deepEqual(mine.filter(s => s.kind === 'reminder' || s.at < from + 7 * DAY).map(s => [s.at, s.title, s.body]), og)
    assert.ok(mine.some(s => s.kind === 'reminder'))
    // Os desafios do mesmo histórico, com os fatos contados numa passada só, são os do monthChallenges e
    // do progressOf do openGym, que contam duas vezes.
    const key = isoOf(new Date(from)).slice(0, 7)
    assert.deepEqual(levelOf_(whole, key), levelOf(whole, key))
    assert.deepEqual(challenges(from).items.map(i => [i.id, i.n, i.have, i.pct, i.done]),
      progressOf(whole, monthChallenges(whole, key)).map(p => [p.id, p.n, p.have, p.pct, p.done]))
  }
})

test('12. the nudge goes out on a planned day with no workout, not on a day with a note, and goes quiet after three missed days in a row', async () => {
  const mobile = await mobileOf()
  // Segunda a sexta planejadas; o último treino na sexta, 6. Hoje é segunda, 9, às 10 h.
  const base = { routines: [PUSH], week: { 1: ['r-push'], 2: ['r-push'], 3: ['r-push'], 4: ['r-push'], 5: ['r-push'] }, workouts: [workout('2026-11-06')] }
  open(base)
  act({ type: 'reminder.set', on: true, time: '07:30', nudge: true, tone: 'drill' })
  const nudges = () => reminderPlan().slots.filter(s => s.kind === 'nudge')
  // Segunda, terça e quarta, às 20 h; na quinta, três dias perdidos seguidos, e ele cala.
  assert.deepEqual(nudges().map(s => [s.day, s.at]), [['2026-11-09', on(0, 20)], ['2026-11-10', on(1, 20)], ['2026-11-11', on(2, 20)]])
  assert.equal(nudges()[0].title, t('Attention, recruit!')); assert.deepEqual(nudges()[0].routineIds, ['r-push'])
  const same7 = () => {
    const og = mobile.buildNudgeNotifications(doc(), new Date(NOW))
    assert.deepEqual(nudges().filter(s => s.at < NOW + 7 * DAY).map(s => [s.at, s.title, s.body]), og.map(n => [n.schedule.at.getTime(), n.title, n.body]))
  }
  same7()
  // Uma nota hoje ("Doente"): nem lembrete nem empurrão hoje, e o dia não conta como perdido.
  open({ ...base, reminder: doc().reminder, dayNotes: { '2026-11-09': { tag: 'sick', _ts: NOW - 1000 } } })
  assert.deepEqual(nudges().map(s => s.day), ['2026-11-10', '2026-11-11', '2026-11-12'])
  assert.ok(!reminderPlan().slots.some(s => s.day === '2026-11-09'))
  same7()
  // A fronteira da poda (recentFor), com a passada: no dia em que ela começa, 14 dias antes de hoje
  // (26/10), o treino da véspera (25/10, 15 dias antes) faz o dia não contar como perdido (nudge.js:93).
  // Na volta, os outros dias são de descanso, menos dois perdidos (2/11 e 5/11): com o treino da véspera
  // são dois, e hoje tem empurrão; sem ele seriam três, e hoje calaria. Um corte de 14 dias ou menos
  // deixaria o treino de fora.
  const rest = Object.fromEntries([1, 2, 3, 5, 6, 8, 9, 10, 11, 12, 13].map(n => [isoOf(new Date(2026, 10, 9 - n, 12)), 'rest']))
  const live = { routines: [PUSH, LEGS], week: {}, dayPlan: rest, queue: { ids: ['r-push'], startsOn: '2026-10-26' },
    workouts: [workout('2026-10-25', 'r-legs')], reminder: { on: true, time: '07:30', nudge: true, tone: 'drill', tz: localTZ() } }
  open(live)
  assert.equal(nudgesLikeOpenGym(mobile, NOW)[0], '2026-11-09')
  open({ ...live, workouts: [] })
  assert.ok(!nudgesLikeOpenGym(mobile, NOW).includes('2026-11-09'))
  // O lembrete às 20:30 empurra o empurrão para 22:30, depois de 21:30: nenhum.
  act({ type: 'reminder.set', on: true, time: '20:30', nudge: true, tone: 'drill' })
  assert.deepEqual(nudges(), [])
  // O lembrete desligado leva o empurrão junto.
  act({ type: 'reminder.set', on: false, time: '07:30', nudge: true, tone: 'drill' })
  assert.deepEqual(reminderPlan().slots, [])
})

test('13. a day already trained has no nudge, and a workout saved today takes today\'s away', async () => {
  const base = { routines: [PUSH], week: { 1: ['r-push'], 2: ['r-push'], 3: ['r-push'] }, workouts: [workout('2026-11-06')],
    reminder: { on: true, time: '07:00', nudge: true, tone: 'friendly', tz: 'America/Sao_Paulo' } }
  open(base)
  const before = reminderPlan(NOW - 4 * 3600000).slots
  assert.deepEqual(before.map(s => [s.day, s.kind]), [
    ['2026-11-09', 'reminder'], ['2026-11-09', 'nudge'], ['2026-11-10', 'reminder'], ['2026-11-10', 'nudge'],
    ['2026-11-11', 'reminder'], ['2026-11-11', 'nudge'], ['2026-11-16', 'reminder'], ['2026-11-17', 'reminder'], ['2026-11-18', 'reminder'],
  ])
  // O treino de hoje gravado: o lembrete e o empurrão de hoje saem, e o resto fica. O treino também zera
  // a conta dos dias perdidos, e a segunda seguinte ganha o empurrão que antes estava calado.
  open({ ...base, workouts: [...base.workouts, workout('2026-11-09')] })
  const after = reminderPlan(NOW - 4 * 3600000).slots
  const monday = after.find(s => s.day === '2026-11-16' && s.kind === 'nudge')
  assert.deepEqual(after, [...before.filter(s => s.day !== '2026-11-09'), monday].sort((a, b) => a.at - b.at))
  assert.equal(monday.at, on(7, 20))
  // Um treino em andamento hoje é o de hoje sendo feito: sem empurrão hoje.
  open({ ...base, active: { routineId: 'r-push', start: NOW - 600000, entries: [] } })
  assert.deepEqual(reminderPlan().slots.filter(s => s.day === '2026-11-09').map(s => s.kind), [])
  assert.ok(reminderPlan().slots.some(s => s.day === '2026-11-10' && s.kind === 'nudge'))
  // A fronteira da poda (recentFor), com o pinState: hoje é sábado, 14/11, e a semana começa no domingo.
  // Uma passada estrita (desde 26/10) com o Push já feito, por um treino registrado depois com a data de
  // 20/10; o Push marcado para o sábado 31/10, 14 dias antes de hoje, e feito na semana dele, no domingo
  // 25/10, 20 dias antes, antes da passada. Assim o 31/10 não conta como perdido (queue.js:158-166), e na
  // volta só o 7/11 e o 11/11, com o Legs marcado, são perdidos: dois, e hoje, com o Legs, tem empurrão.
  // Sem o treino de 25/10, o 31/10 seria perdido, três, e hoje calaria. Um corte de 19 dias ou menos
  // deixaria o treino de fora; o mínimo é 20.
  const mobile = await mobileOf()
  const saturday = on(5, 10)
  const since = new Date(2026, 9, 26).getTime()
  const pinned = { routines: [PUSH, LEGS], week: {}, weekStart: 0, reminder: base.reminder,
    queue: { ids: ['r-push'], strict: true, since, startsOn: '2026-10-26' },
    dayPlan: { '2026-10-31': 'r-push', '2026-11-07': 'r-legs', '2026-11-11': 'r-legs', '2026-11-14': 'r-legs' },
    workouts: [workout('2026-10-20', 'r-push', { id: 'w-registrado-depois', start: since + 3600000, end: since + 7200000 }), workout('2026-10-25')] }
  open(pinned)
  assert.deepEqual(nudgesLikeOpenGym(mobile, saturday), ['2026-11-14'])
  open({ ...pinned, workouts: pinned.workouts.slice(0, 1) })
  assert.deepEqual(nudgesLikeOpenGym(mobile, saturday), [])
})

test('14. the 14-day schedule crosses the daylight saving change of Zurich and Auckland without skipping or repeating a day (review focus 2)', () => {
  // Três janelas: Auckland adianta em 27/09/2026, Zurique atrasa em 25/10/2026, e em 2027 Zurique adianta
  // em 28/03 e Auckland atrasa em 04/04. Cada uma começa num dia treinado, com todos os dias planejados,
  // e a troca cai entre dois lembretes.
  const windows = [[2026, 9, 24], [2026, 10, 22], [2027, 3, 26]]
  const crossed = new Set()
  for (const zone of ['Europe/Zurich', 'Pacific/Auckland']) {
    const got = inZone(zone, `
      const mobile = await mobileOf()
      return ${JSON.stringify(windows)}.map(([y, m, d]) => {
        const doc = JSON.parse(R.freshDocument())
        const now = local(y, m, d, 10)
        const start = local(y, m, d, 9)
        doc.routines = [{ id: 'r-push', name: 'Push', emoji: 'barbell', ex: [{ id: '0025', sets: 3, reps: 8, weight: 60, mode: 'reps' }] }]
        doc.week = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(w => [w, ['r-push']]))
        doc.workouts = [{ id: 'w', d: isoOf(new Date(start)), start, end: start + 3000000, routineIds: ['r-push'], routineId: 'r-push', name: 'Push', entries: [] }]
        doc.reminder = { on: true, time: '18:00', nudge: true, tone: 'guilt' }
        R.restore(JSON.stringify(doc))
        const plan = JSON.parse(R.reminderPlan(now, 14))
        const S = JSON.parse(R.document())
        const og = [...mobile.buildReminderNotifications(S, new Date(now)), ...mobile.buildNudgeNotifications(S, new Date(now))]
        return {
          first: isoOf(new Date(now)),
          slots: plan.slots.map(s => { const at = new Date(s.at); return [s.day, s.kind, isoOf(at), at.getHours(), at.getMinutes()] }),
          gaps: plan.slots.filter(s => s.kind === 'reminder').map((s, i, all) => (i ? (s.at - all[i - 1].at) / 3600000 : null)).slice(1),
          og: og.filter(n => n.schedule.at.getTime() < now + 14 * 86400000).map(n => [n.schedule.at.getTime(), n.title, n.body]).sort((a, b) => a[0] - b[0]),
          mine: plan.slots.map(s => [s.at, s.title, s.body]),
        }
      })
    `)
    for (const w of got) {
      const reminders = w.slots.filter(s => s[1] === 'reminder')
      // O dia do treino fica de fora, e os 13 seguintes têm um lembrete cada, às 18:00 do próprio dia.
      const days = Array.from({ length: 13 }, (_, i) => { const d = new Date(w.first + 'T12:00:00'); d.setDate(d.getDate() + i + 1); return isoOf(d) })
      assert.deepEqual(reminders.map(s => s[0]), days, `${zone} ${w.first}`)
      assert.ok(reminders.every(s => s[2] === s[0] && s[3] === 18 && s[4] === 0), `${zone} ${w.first}`)
      // O empurrão: os três dias seguintes ao treino, às 20:00 do próprio dia, e depois cala.
      const nudges = w.slots.filter(s => s[1] === 'nudge')
      assert.deepEqual(nudges.map(s => s[0]), days.slice(0, 3), `${zone} ${w.first}`)
      assert.ok(nudges.every(s => s[2] === s[0] && s[3] === 20 && s[4] === 0), `${zone} ${w.first}`)
      // A mesma agenda do mobile.js do openGym, nos mesmos instantes, com os mesmos textos.
      assert.deepEqual(w.mine.toSorted((a, b) => a[0] - b[0]), w.og, `${zone} ${w.first}`)
      // Um dia com 23 ou 25 horas: a janela atravessou a troca neste fuso.
      if (w.gaps.some(g => g !== 24)) crossed.add(`${zone} ${w.first}`)
      assert.ok(w.gaps.every(g => g === 23 || g === 24 || g === 25), `${zone} ${w.first}`)
    }
  }
  assert.deepEqual([...crossed].sort(), [
    'Europe/Zurich 2026-10-22', 'Europe/Zurich 2027-03-26', 'Pacific/Auckland 2026-09-24', 'Pacific/Auckland 2027-03-26',
  ])
})

test('15. gymStatus gives the last day trained, today with a note and a workout in progress, as statusOf of openGym', async () => {
  const gym = await gymOf()
  const KEY = 'gym_forgotten_v1'
  const cases = [
    {},
    { routines: [PUSH], workouts: [workout('2026-11-02'), workout('2026-11-06'), workout('2026-11-04')] },
    { workouts: [workout('2026-11-06')], dayNotes: { '2026-11-09': { tag: 'sick', _ts: NOW - 1000 }, '2026-11-08': { text: 'viagem', _ts: NOW - 2000 } } },
    { dayNotes: { '2026-11-09': { _ts: NOW - 1000 } } },
    { active: { routineId: 'r-push', start: NOW - 600000, entries: [] } },
    { active: { routineId: 'r-push', start: NOW - 600000, entries: [], editingWorkoutId: 'w-1' } },
    { active: { routineId: 'r-push', start: NOW - 600000, entries: [], backfill: true } },
  ]
  // As preferências do aparelho: nenhuma escolhida (o leaveGym ligado e 5 minutos), e as do Swift.
  const prefs = [[null, 5, null], [false, 10, { graceMin: 10, leaveGym: false }], [true, 2, { graceMin: 2, leaveGym: true }]]
  const saved = globalThis.localStorage
  try {
    for (const extra of cases) {
      open({ routines: [PUSH], ...extra })
      const S = doc()
      for (const [leaveGym, graceMin, stored] of prefs) {
        globalThis.localStorage = { getItem: k => (k === KEY && stored ? JSON.stringify(stored) : null) }
        const { channel, scan, ...og } = gym.statusOf(S, new Date(NOW))
        assert.deepEqual(gymStatus(NOW, leaveGym, graceMin), og, JSON.stringify([extra, stored]))
        assert.equal(typeof channel, 'string'); assert.equal(typeof scan, 'string')
      }
    }
  } finally {
    globalThis.localStorage = saved
  }
  open({ routines: [PUSH], workouts: [workout('2026-11-06')], dayNotes: { '2026-11-09': { tag: 'sick', _ts: NOW - 1000 } }, active: { start: NOW - 600000, entries: [] } })
  const s = gymStatus(NOW, null, 5)
  assert.deepEqual([s.trainedOn, s.quietOn, s.activeSince, s.title, s.leftBody], ['2026-11-06', '2026-11-09', NOW - 600000, 'Academia à vista', t('Finish the workout now? Otherwise it ends by itself in {0} minutes.', 5)])
  // Amanhã, a nota de hoje já não cala o lembrete.
  assert.equal(gymStatus(on(1), null, 5).quietOn, '')
  assert.throws(() => R.gymStatus(NOW, 'sim', 5), TypeError); assert.throws(() => R.gymStatus(NOW, null, 0), TypeError)
})
