// @vitest-environment happy-dom
// O resumo do Watch que o motor do HexGym monta (apple/Packages/HexEngine/JS/watch.js, Task 2 do plano
// da fase 4) contra o buildSnapshot e o buildReady do openGym (watch-sync.js), que o watch.js copia sem
// mudar um campo do protocolo 2. Os dois rodam aqui sobre o mesmo documento, os mesmos módulos do lib e
// o mesmo idioma (o pacote pt-BR do motor, posto pelo setLanguage dele, que o i18n.js de lá também lê).
// Fica de fora o que o HexGym deixa de lado de propósito (escolha 16): os campos de clipe, de músculo e
// de pasta do openGym; e, do motor, o que o runLink de lá põe fora do buildSnapshot (o now, o settings,
// o acked, o healthGone e o discarded), que o watch.test.mjs do motor confere.
//
// Roda no npm test do frontend, e não na parte engine do check.mjs: importa o watch-sync.js, que puxa
// módulos do navegador e por isso não entra no script do motor (scripts/hexgym/engine-tests.mjs).
// Como o watch-sync.test.js, não precisa de vi.mock: o happy-dom basta para o watch-sync.js carregar.
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'
import { buildReady, buildSnapshot } from './watch-sync.js'
import { isoOf } from './format.js'
import * as R from '../../../apple/Packages/HexEngine/JS/runtime.js'
import * as session from '../../../apple/Packages/HexEngine/JS/session.js'
import { watchSetIds, watchSnapshot, watchTimer } from '../../../apple/Packages/HexEngine/JS/watch.js'

// Pelo caminho, e não por new URL(…, import.meta.url): o Vite troca esse padrão pelo endereço de um
// asset, e o arquivo fica fora da raiz do frontend.
const LANGS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../apple/Packages/HexEngine/Sources/HexEngine/Resources/langs')
const pack = lang => zlib.inflateRawSync(fs.readFileSync(path.join(LANGS, `${lang}.json.deflate`))).toString('utf8')
R.setLanguage(pack('en'), pack('pt-BR'))

const SEC = 1000
const MIN = 60 * SEC
const DAY = 24 * 60 * MIN
// Segunda-feira, 9 de novembro de 2026, 10 h no relógio da máquina.
const NOW = new Date(2026, 10, 9, 10, 0).getTime()
const BENCH = '0025', INCLINE = '0047', CURL = '0294', ROW = '0027', SQUAT = '0043', PLANK = '0464', HOP = '4918'

const slot = (id, extra = {}) => ({ id, sets: 3, reps: 8, weight: 60, mode: 'reps', ...extra })
const PUSH = { id: 'r-push', name: 'Push', emoji: 'barbell', _ts: 11, ex: [slot(BENCH), slot(CURL, { sets: 2, reps: 10, weight: 12, sg: 'g1' }), slot(INCLINE, { sets: 2, reps: 10, weight: 40, sg: 'g1' })] }
const PULL = { id: 'r-pull', name: 'Pull', emoji: 'pullup', _ts: 12, ex: [slot(ROW)] }
const LEGS = { id: 'r-legs', name: 'Legs', emoji: 'figureStrength', _ts: 13, ex: [slot(SQUAT, { reps: 5, weight: 100 })] }
const HOME = { id: 'r-casa', name: 'Em casa', _ts: 14, folder: 'Casa', ex: [slot(PLANK, { mode: 'time', sec: 45 })] }
const OLD = { id: 'r-old', name: 'Velha', _ts: 15, archived: true, ex: [slot(BENCH)] }
const PAST = {
  id: 'h-1', d: '2026-11-02', start: NOW - 7 * DAY, end: NOW - 7 * DAY + 50 * MIN, name: 'Push', routineId: 'r-push', routineIds: ['r-push'],
  entries: [{ id: BENCH, rid: 'r-push', target: { sets: 2, reps: 8, weight: 57.5 }, sets: [{ w: 57.5, r: 8, done: true }, { w: 57.5, r: 7, done: true }] }],
}
const EXTRAS = { enabled: true, health: true, restHaptics: true, crown: 'reps', show: {}, discarded: ['w-x'], acked: ['e1'], restAt: NOW + MIN, activeAt: NOW + MIN }

const base = () => ({
  ...JSON.parse(R.freshDocument()), restSec: 120, workouts: [structuredClone(PAST)], routines: structuredClone([PUSH, PULL, LEGS, HOME, OLD]),
  week: { 1: ['r-push'], 3: ['r-pull'], 5: ['r-legs'] }, exUnit: { [CURL]: { unit: 'lb', _ts: 1 } },
})
const step = (S, action, now) => session.apply(S, action, now).doc

// Tira as chaves do openGym que o HexGym não leva, em qualquer profundidade.
const LEFT_OUT = new Set(['muscles', 'muscleNames', 'folder', 'clip', 'clips'])
function without(v) {
  if (Array.isArray(v)) return v.map(without)
  if (v === null || typeof v !== 'object') return v
  return Object.fromEntries(Object.entries(v).filter(([k]) => !LEFT_OUT.has(k)).map(([k, x]) => [k, without(x)]))
}

// Os dois resumos do mesmo documento S no instante now: o do openGym, com o timer montado do
// active.rest, e o do motor, sem o que o buildSnapshot de lá não põe.
function both(S, now) {
  const og = buildSnapshot(S, { timer: watchTimer(S.active, now), ready: buildReady(S, isoOf(new Date(now))), activeAt: EXTRAS.activeAt, restAt: EXTRAS.restAt })
  const { now: at, settings, acked, healthGone, discarded, ...hg } = watchSnapshot(S, EXTRAS, now)
  expect(at).toBe(now); expect(settings).toBeTruthy(); expect(acked).toEqual(['e1']); expect(discarded).toEqual(['w-x']); expect(healthGone).toBeTruthy()
  return { og: without(JSON.parse(JSON.stringify(og))), hg: JSON.parse(JSON.stringify(hg)) }
}

describe('the watch snapshot of the engine against openGym buildSnapshot', () => {
  it('is the same without a workout, with today and every routine ready', () => {
    const { og, hg } = both(base(), NOW)
    expect(hg.active).toBeNull()
    expect(hg.ready.others.length).toBe(3)
    expect(hg).toEqual(og)
  })

  it('is the same for the PPL workout in progress with a rest counting, the same sid on every set', () => {
    let S = step(base(), { type: 'start', routineIds: ['r-push'], id: 'w-1' }, NOW)
    S = step(S, { type: 'set.mark', entry: 0, set: 0, done: true }, NOW + MIN)
    S = watchSetIds(S)
    const { og, hg } = both(S, NOW + MIN + 10 * SEC)
    expect(hg.active.rest).toEqual({ endsAt: NOW + MIN + 120 * SEC, total: 120 })
    expect(hg.active.entries[1].unit).toBe('lb')
    expect(hg.active.entries.every(e => e.sets.every(s => typeof s.sid === 'string'))).toBe(true)
    expect(hg).toEqual(og)
  })

  it('is the same for an active from openGym with warm-up, drop set, sides, a timed set, cardio and noProg', () => {
    const S = watchSetIds({
      ...base(),
      active: {
        id: 'og-1', name: 'Do openGym', start: NOW - 20 * MIN, d: '2026-11-09', cur: 1, noProg: true,
        rest: { endsAt: NOW + 5 * SEC, total: 10, forIdx: 1, forSet: 0, kind: 'switch' },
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
      },
    })
    const { og, hg } = both(S, NOW)
    expect(hg.active.rest).toEqual({ endsAt: NOW + 5 * SEC, total: 10 })
    expect(hg.active.entries.map(e => e.mode)).toEqual(['reps', 'reps', 'time', 'cardio'])
    expect(hg).toEqual(og)
  })
})
