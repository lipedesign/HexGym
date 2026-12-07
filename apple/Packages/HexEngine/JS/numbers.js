// Os números do Progresso no documento aberto (Task 3 do plano da frente B da fase 5): o resumo da
// visão geral, a atividade do ano, o progresso de um exercício, a calculadora de 1RM, o esforço, o
// tempo por exercício, o equilíbrio estrutural, o relatório e as regras da sequência. As contas são as
// do lib do openGym 1.4.6 (counted-log.js, history.js, streak.js, lifetime.js, cardio-goals.js,
// onerm.js, per-set.js, relative-strength.js, pyramid.js, exercise-history.js, effort.js,
// recovery.js, exercise-time.js, structuralBalance.js e report.js). O que o openGym ainda monta dentro
// das telas (views/Stats.jsx, components/Heatmap.jsx, components/CardioWeek.jsx,
// views/StructuralBalance.jsx, components/ReportSheet.jsx, lib/streak-explain.js e a calculadora do
// sheets.jsx) vai copiado aqui, com a fonte no comentário. As ações ficam no actions.js; aqui só ficam
// as leituras, e o runtime.js passa o documento aberto e troca o JSON com o Swift.
//
// Toda leitura que conta treinos, séries ou volume lê o countedS(S), como o views/Stats.jsx (linhas
// 594 e 595): um exercício fora da progressão fica fora dos números. Só a sequência, a atividade por
// tempo e o relatório leem o documento inteiro, como lá (Stats.jsx, linhas 635 e 979, e o
// components/ReportSheet.jsx, que lê o S da store). O agora vem de fora (`now`, em ms), e nenhuma
// leitura usa o relógio do aparelho.
import { countedS } from '../../../../frontend/src/lib/counted-log.js'
import {
  bestWeightForEntry, completedRepsOf, doneUnits, effortOf, entriesForExercise, lifetimeVolume, metricEntriesForExercise,
  metricModeForEntry, modeOf, sessionVolume, streakWeeks, workoutAt, workoutDay, workoutDuration,
} from '../../../../frontend/src/lib/history.js'
import { streakInfo } from '../../../../frontend/src/lib/streak.js'
import { RULE_IDS, currentRule } from '../../../../frontend/src/lib/streak-rule.js'
import { lifetimeTotals, likenessOf } from '../../../../frontend/src/lib/lifetime.js'
import { LB_KG } from '../../../../frontend/src/lib/units.js'
import { KIND_LABEL, cardioGoalsOf, cardioWeekTotals, goalValue, shownUnit, toShown } from '../../../../frontend/src/lib/cardio-goals.js'
import { entryTimes, exerciseTimeRows } from '../../../../frontend/src/lib/exercise-time.js'
import { EXIDX, betterWeight, exOr, isAssisted, matchExercise } from '../../../../frontend/src/lib/exercises.js'
import { currentDbLoad, workoutAs } from '../../../../frontend/src/lib/dumbbells.js'
import { fmtDate, fmtDur, fmtNum, fmtVol, isoOf, weekDayOffset, weekKey, weekStartOf } from '../../../../frontend/src/lib/format.js'
import { FORMULAS, FORMULA_NAMES, REP_CAP, best1RM, bestSetOf, e1rmSeries, estimate1RM, formulaOf } from '../../../../frontend/src/lib/onerm.js'
import { dropOffSet, perSetLines, perSetSessions } from '../../../../frontend/src/lib/per-set.js'
import { maxRepsSeries } from '../../../../frontend/src/lib/pyramid.js'
import { relativeSeries } from '../../../../frontend/src/lib/relative-strength.js'
import { exerciseHistory } from '../../../../frontend/src/lib/exercise-history.js'
import {
  HARD_RIR, avgRir, displayScale, effortHistogram, effortSummary, effortWeeks, hasEffort, hasEstimableEffort,
  readsRatingsOnly, rirOf, scaleName, toScale,
} from '../../../../frontend/src/lib/effort.js'
import { LB_TO_KG, anchorsByWorkout, resolveSetRir } from '../../../../frontend/src/lib/recovery.js'
import { computeBalance } from '../../../../frontend/src/lib/structuralBalance.js'
import { balanceStatusView } from '../../../../frontend/src/lib/structuralBalance-view.js'
import { DEFAULT_TEMPLATE_ID, EVALUATION_MODES, TEMPLATES, TEMPLATE_LIST } from '../../../../frontend/src/lib/structuralBalanceTemplates.js'
import { isWarmupRow } from '../../../../frontend/src/lib/workout-model.js'
import { MUSCLE_NAME, loadOfWorkouts, rankOf } from '../../../../frontend/src/lib/muscles.js'
import { weighInAt } from '../../../../frontend/src/lib/bodyweight.js'
import { activityTotals } from '../../../../frontend/src/lib/activities.js'
import { MEASUREMENT_KEYS } from '../../../../frontend/src/lib/measurements.js'
import { isOn } from '../../../../frontend/src/lib/modules.js'
import { speedLabel, speedUnitOf, toSpeed } from '../../../../frontend/src/lib/speed.js'
import { exView } from '../../../../frontend/src/lib/ex-unit.js'
import { isoRun } from '../../../../frontend/src/lib/bidi.js'
import { exerciseNameFor, t, tn } from '../../../../frontend/src/lib/i18n-core.js'
import { bodyweight, dayOfMs, unitOf } from './weight.js'
import { keyText } from './session.js'
import { plain, setText } from './texts.js'

const DAY = 86400000
const isMap = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const list = v => (Array.isArray(v) ? v : [])
const fail = (fn, why) => { throw new TypeError(`HexEngine: ${fn}: ${why}`) }
const needNow = (fn, now) => { if (!(typeof now === 'number' && Number.isFinite(now))) fail(fn, 'now precisa ser um número') }
const needDays = (fn, key, v) => { if (!(Number.isInteger(v) && v >= 0)) fail(fn, `${key} ${JSON.stringify(v)} precisa ser um número inteiro de 0 para cima`) }

// O começo de um intervalo de `days` dias até `now`, ou 0 para tudo: o rangeStart do views/Stats.jsx
// (linha 69), com o agora de fora.
const rangeStart = (days, now) => (days ? now - days * DAY : 0)

// A entrada mais antiga de um exercício no histórico, para o nome e a busca de um que não existe
// neste aparelho (o entryOf do views/Stats.jsx, linha 650).
const entryOf = (S, id) => list(S.workouts).flatMap(w => list(w?.entries)).find(e => e?.id === id)

// O nome de um exercício nas telas do Progresso: o nameOf do views/Stats.jsx (linhas 654 a 658), que
// cai no nome guardado na entrada quando o exercício não existe neste aparelho.
function nameOf(S, id) {
  if (EXIDX[id]) return exerciseNameFor(EXIDX[id])
  const entry = entryOf(S, id)
  return entry?.muscleSnapshot?.n || entry?.n || String(id)
}

// O que a busca de exercícios do Progresso compara: o matcherOf do views/Stats.jsx (linhas 659 a 676).
function matcherOf(S, id) {
  if (EXIDX[id]) return EXIDX[id]
  const entry = entryOf(S, id)
  const snapshot = entry?.muscleSnapshot || {}
  const listOf = value => (Array.isArray(value) ? value : value == null || value === '' ? [] : [value])
  const firstAvailable = (...values) => {
    for (const value of values) {
      const l = listOf(value)
      if (l.length) return l
    }
    return []
  }
  const primaries = firstAvailable(snapshot.primaries, entry?.primaries)
  const secondaries = firstAvailable(snapshot.sm, snapshot.secondaries, snapshot.muscleGroups, entry?.sm, entry?.secondaries, entry?.muscleGroups)
  return {
    n: snapshot.n || entry?.n || id,
    bp: snapshot.bp || entry?.bp || '',
    tg: primaries[0] || snapshot.tg || entry?.tg || '',
    sm: secondaries,
    eq: snapshot.eq || entry?.eq || '',
    desc: snapshot.desc || entry?.desc || '',
  }
}

/* ------------------------------------------------------------------ o resumo ---- */

// A cor da diferença de 30 dias do peso: o bwDeltaColor do sheets.jsx (linhas 962 a 967), em palavras.
// Sem diferença, neutra; sem meta, comum; na direção da meta, boa; na contrária, ruim.
function deltaTone(delta, currentW, targetW) {
  if (!delta) return 'neutral'
  if (!targetW) return 'plain'
  const up = targetW > currentW
  return (delta > 0) === up ? 'good' : 'bad'
}

// "45 min", "3 sessões", "5 km": o amountText do components/CardioWeek.jsx (linhas 14 a 18).
function amountText(v, u) {
  if (u === 'min') return t('{0} min', fmtNum(v))
  if (u === 'n') return t('{0} sessions', fmtNum(v))
  return `${fmtNum(v)} ${u}`
}
// "45 de 150 min": o progressText do components/CardioWeek.jsx (linha 20).
const progressText = (have, goal, u) => (u === 'min' ? t('{0} of {1} min', fmtNum(have), fmtNum(goal)) : t('{0} of {1}', fmtNum(have), amountText(goal, u)))

/**
 * O cartão "Cardio desta semana" do components/CardioWeek.jsx (linhas 99 a 145), sobre o countedS, com
 * as 8 semanas até a de `today`. O cartão some sem cardio nelas e sem meta (linha 102), e o Stats.jsx
 * só o mostra com algum treino (linha 974). A meta principal é a primeira, ou "qualquer cardio" em
 * minutos sem valor; `goals` são as metas guardadas, e a unidade delas é a guardada (km), com a da
 * tela ao lado (shownUnit, que pode ser mi).
 */
function cardioWeek(C, today) {
  const goals = cardioGoalsOf(C)
  const weeks = cardioWeekTotals(C, { today })
  const any = weeks.some(w => (w.by.any?.min || 0) > 0 || (w.by.any?.n || 0) > 0)
  const cur = weeks[weeks.length - 1]
  const row = g => {
    const u = shownUnit(g, C)
    const have = toShown(goalValue(cur, g), u)
    const goal = g.v ? toShown(g.v, u) : 0
    return {
      kind: g.kind, unit: g.unit, v: g.v, shownUnit: u, label: t(KIND_LABEL[g.kind]), have, goal,
      text: goal ? progressText(have, goal, u) : amountText(have, u), met: goal > 0 && have >= goal,
    }
  }
  const main = goals[0] || { kind: 'any', unit: 'min', v: 0 }
  const mu = shownUnit(main, C)
  return {
    show: list(C.workouts).length > 0 && (any || goals.length > 0),
    main: row(main),
    goals: goals.map(row),
    weeks: weeks.map(w => ({ week: w.week, value: toShown(goalValue(w, main), mu) })),
  }
}

/**
 * O resumo da visão geral do Progresso, como o views/Stats.jsx do 1.4.6 monta a página. As partes são
 * as do sections (linhas 896 a 904), sem as escolhas do "Personalizar" (o groupHidden), que o HexGym
 * não tem.
 */
export function progressSummary(S, { now } = {}) {
  needNow('progressSummary', now)
  const C = countedS(S)
  const unit = unitOf(C)
  const today = dayOfMs(now)
  // Os módulos dos Ajustes (Stats.jsx, linhas 620 e 621).
  const on = id => isOn(C, id)
  const effortOn = on('effort'), bodyOn = on('body'), motivationOn = on('motivation')
  const workouts = list(C.workouts)
  const logged = list(S.workouts)

  // Os três números de cima (Stats.jsx, linhas 625 a 630 e 951 a 955): os treinos, os do mês de
  // `now` e a diferença de 30 dias do peso, com a cor do bwDeltaColor (pelo lastBW, a última pesagem).
  const thisMonth = workouts.filter(w => workoutDay(w)?.slice(0, 7) === today.slice(0, 7)).length
  const bw = bodyweight(C, { range: 90, now })
  const lastW = Number(list(C.bodyweight).at(-1)?.w) || 0
  const weight30 = bodyOn && bw.delta30 !== null
    ? { delta: bw.delta30, tone: deltaTone(bw.delta30, lastW, C.targetW), text: (bw.delta30 > 0 ? '+' : '') + fmtNum(bw.delta30) + ' ' + unit }
    : null

  // "Levantado no total" (Stats.jsx, linhas 631 a 633 e 959 a 963), só com algum volume. O likeness
  // conta em kg.
  const volume = lifetimeVolume(C)
  let lifetime = null
  if (volume > 0) {
    const totals = lifetimeTotals(C)
    const parts = [tn('{0} workout', '{0} workouts', totals.workouts), tn('{0} set', '{0} sets', totals.sets)]
    if (totals.hours >= 1) parts.push(t('{0} h', fmtNum(Math.round(totals.hours))))
    lifetime = {
      volume, workouts: totals.workouts, sets: totals.sets, hours: totals.hours,
      volumeText: fmtVol(Math.round(volume), unit),
      text: parts.join(' · '),
      likeness: likenessOf(unit === 'lb' ? volume * LB_KG : volume) || null,
    }
  }

  // A sequência (Stats.jsx, linhas 635 e 968): o documento inteiro, com o módulo Motivação ligado e
  // algum treino registrado.
  let streak = null
  if (logged.length > 0 && motivationOn) {
    const info = streakInfo(S, today)
    streak = {
      weeks: info.current, best: info.best, freezes: info.freezes, max: info.max, rule: info.rule,
      ruleName: ruleLabel(info.rule), thisWeekDone: info.thisWeekDone, next: info.next, toNextFreeze: info.toNextFreeze,
    }
  }

  // O cartão de esforço e o de tempo por exercício (Stats.jsx, linhas 892 a 897).
  const effortCard = effortOn && (hasEffort(C) || hasEstimableEffort(C))
  const timeCard = workouts.some(w => entryTimes(w).length > 0)
  const parts = ['overview']
  if (bodyOn) parts.push('body')
  parts.push('lifts')
  if (effortCard || (effortOn && timeCard)) parts.push('effort')

  // A linha "Medidas do corpo" com a data da última (Stats.jsx, linhas 917 a 919), e quantas medidas
  // ela tem, como a lista do views/Measurements.jsx (linha 352): a pressão é uma medida só.
  const measures = list(C.measurements).filter(isMap)
  const lastM = measures[measures.length - 1]
  const lastMeasurement = bodyOn && lastM
    ? {
        d: lastM.d,
        count: MEASUREMENT_KEYS.filter(k => k !== 'bpDia' && lastM[k] != null).length + list(lastM.other).filter(o => o?.value != null).length,
      }
    : null

  return {
    unit,
    parts,
    tiles: { workouts: workouts.length, thisMonth, weight30 },
    lifetime,
    streak,
    cardioWeek: cardioWeek(C, today),
    // A Task 4 preenche com a recuperação.
    readiness: null,
    hasEffort: effortCard,
    hasTime: timeCard,
    lastMeasurement,
    // O cartão "Peso do corpo" (Stats.jsx, linhas 625 e 990), no intervalo padrão de 90 dias.
    weightCard: { latest: bw.latest, points: bw.points, goal: bw.goal },
  }
}

/* --------------------------------------------------------------- a atividade ---- */

/**
 * As 53 semanas do mapa de atividade, como o components/Heatmap.jsx (linhas 45 a 53 e 62 a 72): a
 * última coluna é a semana de hoje, do primeiro dia da semana do perfil até o fim dela, e cada coluna
 * tem 7 dias. `values` é { 'AAAA-MM-DD': número }, e um dia que está nele foi registrado: o nível é 1
 * com o número 0, e de 1 a 4 pelos quartis dos números acima de zero (linhas 45 a 48). A Task 6 usa
 * nas fotos, com a contagem de fotos de cada dia.
 */
export function heatWeeks(values, { now, weekStart = 1 } = {}) {
  needNow('heatWeeks', now)
  const has = d => Object.hasOwn(values, d)
  const sorted = Object.values(values).filter(v => v > 0).sort((a, b) => a - b)
  const q = p => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0)
  const t1 = q(0.25), t2 = q(0.5), t3 = q(0.75)
  const level = d => (!has(d) ? 0 : !values[d] ? 1 : values[d] >= t3 ? 4 : values[d] >= t2 ? 3 : values[d] >= t1 ? 2 : 1)

  const today = new Date(now); today.setHours(12, 0, 0, 0)
  const end = new Date(today); end.setDate(today.getDate() - weekDayOffset(today.getDay(), weekStart))
  const start = new Date(end); start.setDate(end.getDate() - 52 * 7)
  const weeks = []
  for (let wk = 0; wk <= 52; wk++) {
    const col = []
    for (let i = 0; i < 7; i++) {
      const day = new Date(start); day.setDate(start.getDate() + wk * 7 + i)
      const d = dayOfMs(day.getTime())
      col.push({ d, level: level(d), value: has(d) ? Number(values[d]) || 0 : 0 })
    }
    weeks.push(col)
  }
  return { from: weeks[0][0].d, to: weeks[52][6].d, weeks }
}

/**
 * O mapa "Atividade (últimos 12 meses)" do views/Stats.jsx (linhas 975 a 982): por tempo, o documento
 * inteiro; por volume, o countedS. Cada dia soma os treinos que começaram nele (o workoutDay), com os
 * minutos e o volume do components/Heatmap.jsx (linhas 36 a 43). As chaves dos treinos do dia vêm do
 * documento inteiro, como o toque num dia do Stats.jsx (linha 981).
 */
export function activity(S, { metric, now } = {}) {
  needNow('activity', now)
  const m = metric === 'vol' ? 'vol' : 'time'
  const src = m === 'vol' ? countedS(S) : S
  const values = {}
  for (const w of list(src.workouts)) {
    const day = workoutDay(w)
    if (!day) continue
    const add = m === 'vol' ? sessionVolume(w, src) : Math.max(0, Math.round(workoutDuration(w) / 60000))
    values[day] = (values[day] || 0) + add
  }
  const keys = {}
  for (const w of list(S.workouts)) {
    const day = workoutDay(w)
    if (day) (keys[day] ||= []).push(keyText(w))
  }
  const grid = heatWeeks(values, { now, weekStart: weekStartOf(S) })
  return {
    metric: m,
    from: grid.from,
    to: grid.to,
    weeks: grid.weeks.map(col => col.map(c => ({ ...c, keys: keys[c.d] || [] }))),
  }
}

/* ------------------------------------------------------- o progresso de um exercício ---- */

/**
 * Os exercícios com histórico, do treinado mais recentemente para o mais antigo: os do exHist do
 * views/Stats.jsx (linha 706), sobre o countedS, com a busca do seletor (o matchExercise sobre o
 * matcherOf, linha 1018) no idioma do motor. `sessions` conta os treinos com o exercício, e `last` é
 * o dia do mais recente.
 */
export function exercisesWithHistory(S, { query } = {}) {
  const C = countedS(S)
  const by = new Map()
  for (const w of list(C.workouts)) {
    const at = workoutAt(w) || 0
    const seen = new Set()
    for (const e of list(w?.entries)) {
      const id = e?.id
      if (id == null || seen.has(id)) continue
      seen.add(id)
      const row = by.get(id) || by.set(id, { id, sessions: 0, last: null, at: -Infinity }).get(id)
      row.sessions++
      if (at >= row.at) { row.at = at; row.last = workoutDay(w) }
    }
  }
  const q = typeof query === 'string' ? query.trim() : ''
  return [...by.values()]
    .filter(r => EXIDX[r.id] || nameOf(C, r.id) !== r.id)
    .filter(r => !q || matchExercise(matcherOf(C, r.id), q))
    .map(r => ({ ...r, name: nameOf(C, r.id) }))
    .sort((a, b) => b.at - a.at || a.name.localeCompare(b.name))
    .map(({ id, name, sessions, last }) => ({ id, name, sessions, last }))
}

// As métricas do gráfico do progresso de um exercício: as do exOpts do views/Stats.jsx (linhas 860 a
// 866), com os nomes do plano (top, sets, e1rm, effort, max e bodyweight lá). O "Peso do corpo" com
// as duas bases é relative (pelo 1RM estimado) e relativeTop (pela série mais pesada).
const METRICS = ['top', 'perSet', 'e1rm', 'effort', 'maxReps', 'relative', 'relativeTop']

// As cores das linhas de cada série, na ordem do SET_COLORS do views/Stats.jsx (linha 62), em nomes.
const SET_COLORS = ['blue', 'green', 'orange', 'purple', 'pink']

/**
 * O cartão "Progresso do exercício" do views/Stats.jsx do 1.4.6 (linhas 637 a 1093), sobre o
 * countedS, para `exId`, no intervalo `range` em dias (0 é "Tudo"). O gráfico segue o intervalo; o
 * melhor e as sessões olham o histórico todo, como lá (o comentário da linha 613).
 */
export function exerciseProgress(S, { exId, metric = null, range = 0, now } = {}) {
  needNow('exerciseProgress', now)
  if (typeof exId !== 'string' || !exId) fail('exerciseProgress', 'exId precisa ser um texto')
  needDays('exerciseProgress', 'range', range)
  if (metric != null && !METRICS.includes(metric)) fail('exerciseProgress', `a métrica ${JSON.stringify(metric)} não existe`)
  const C = countedS(S)
  const exFrom = rangeStart(range, now)
  const inExRange = p => p.t >= exFrom
  const effortOn = isOn(C, 'effort')
  const kind = displayScale(C)
  const hd = scaleName(kind)
  const speedUnit = speedUnitOf(C)

  // As cargas de halter lidas no sentido de agora do exercício (Stats.jsx, linhas 637 a 649).
  const meantIn = {}
  const metricDataOf = (workout, id) => {
    const entries = metricEntriesForExercise(workoutAs(workout, id, meantIn[id] ??= currentDbLoad(C, id)), id)
    const mode = entries.at(-1)?.mode || null
    const sameMode = entries.filter(item => item.mode === mode)
    const best = mode === 'reps' ? sameMode.reduce((value, item) => {
      const candidate = bestWeightForEntry(item.entry)
      if (!(candidate > 0)) return value
      return value > 0 ? betterWeight(id, value, candidate) : candidate
    }, 0) : 0
    return { mode, entries: sameMode, rows: sameMode.flatMap(item => item.rows), best }
  }

  // O histórico na unidade do exercício (Stats.jsx, linhas 714 e 715), e o modo dele (716 a 727).
  const XS = exView(C, exId)
  const xw = list(XS.workouts)
  const curMode = (() => {
    for (let i = xw.length - 1; i >= 0; i--) {
      const data = metricDataOf(xw[i], exId)
      if (data.mode) return data.mode
      const entries = entriesForExercise(xw[i], exId)
      for (let j = entries.length - 1; j >= 0; j--) {
        const mode = metricModeForEntry(entries[j])
        if (mode) return mode
      }
    }
    return modeOf({ id: exId })
  })()
  const curCardio = curMode === 'cardio'
  const curTimed = curMode === 'time'
  const reps = curMode === 'reps'
  // Sem carga em nenhum treino, o progresso é o número de repetições (Stats.jsx, linhas 735 e 736).
  const repsOnly = reps && !xw.some(w => entriesForExercise(w, exId).some(en => bestWeightForEntry(en) > 0))
  const metricOf = s => (curCardio ? toSpeed(s.speed || 0, speedUnit) : curTimed ? (s.sec || 0) : (s.w || 0))
  const exUnit = curCardio ? speedLabel(speedUnit) : curTimed ? 's' : repsOnly ? t('reps') : XS.unit

  // A série mais pesada de cada treino e o melhor do histórico (Stats.jsx, linhas 740 a 758): num
  // aparelho assistido, a menor carga é a melhor (betterWeight).
  const exPts = []
  let exBest = 0
  for (const w of xw) {
    const data = metricDataOf(w, exId)
    if (data.mode !== curMode) continue
    const rows = data.rows
    const mx = reps ? (repsOnly ? Math.max(0, ...rows.map(completedRepsOf)) : data.best) : Math.max(0, ...rows.map(metricOf))
    if (!(mx > 0)) continue
    exPts.push({ t: workoutAt(w), y: mx, d: w.d, sets: rows })
    const better = reps && !repsOnly ? betterWeight(exId, exBest || mx, mx) : Math.max(exBest, mx)
    exBest = exBest > 0 ? better : mx
  }

  // O 1RM estimado (Stats.jsx, linhas 766 a 772), só no modo de repetições.
  const formula = formulaOf(C)
  const e1Pts = reps ? e1rmSeries(XS, exId) : []
  const e1Best = reps ? best1RM(XS, exId) : null
  const showE1 = e1Pts.length > 0

  // O esforço de cada treino (Stats.jsx, linhas 776 a 778): com o módulo ligado e três treinos com nota.
  const exRir = exPts.map(p => avgRir(p.sets))
  const showEff = effortOn && exRir.filter(v => v != null).length >= 3
  const effAll = exPts.map((p, i) => (exRir[i] == null ? null : { t: p.t, d: p.d, y: toScale(kind, exRir[i]) })).filter(Boolean)

  // As séries Max da pirâmide (Stats.jsx, linhas 781 a 787).
  const maxPts = reps ? maxRepsSeries(xw, exId).map(p => ({ t: p.t, d: p.d, y: p.y, ...(p.w > 0 ? { note: fmtNum(p.w) + ' ' + XS.unit } : {}) })) : []
  const showMax = maxPts.length > 0
  const maxBest = showMax ? Math.max(...maxPts.map(p => p.y)) : 0

  // Por série (Stats.jsx, linhas 794 a 825): o 1RM de cada série, ou as repetições sem carga, num
  // assistido ou quando o 1RM não dá; só com duas sessões e alguma com duas séries.
  let perSet = null
  if (reps) {
    const usable = l => l.length >= 2 && l.some(s => s.sets.length >= 2)
    let m = repsOnly || isAssisted(exId) ? 'reps' : 'e1rm'
    let sessions = perSetSessions(xw, exId, { metric: m, formula })
    if (m === 'e1rm' && !usable(sessions)) sessions = perSetSessions(xw, exId, { metric: m = 'reps' })
    if (usable(sessions)) {
      const { lines, hidden } = perSetLines(sessions)
      const shown = new Set(lines.map(l => l.n))
      perSet = {
        series: lines.map(l => ({ n: l.n, label: t('Set {0}', l.n), color: SET_COLORS[l.n - 1], points: l.points })),
        anchors: sessions.map(s => ({
          t: s.t, d: s.d, y: Math.max(...s.sets.map(x => x.y)),
          note: s.sets.filter(x => shown.has(x.n)).map(x => x.n + ': ' + (repsOnly ? x.r : fmtNum(x.w) + '×' + x.r)).join(' · '),
        })),
        hidden, metric: m, drop: dropOffSet(sessions),
      }
    }
  }

  // Em relação ao peso do corpo (Stats.jsx, linhas 831 a 842).
  const relE1 = reps ? relativeSeries(XS, exId, { basis: 'e1rm' }) : []
  const relTop = reps ? relativeSeries(XS, exId, { basis: 'top' }) : []
  const canRelE1 = relE1.length >= 2 && !relE1.some(p => p.assisted)
  const canRelTop = relTop.length >= 2 && relTop.some(p => Math.abs(p.y - relTop[0].y) > 1e-9)
  const showRel = canRelE1 || canRelTop
  const relBoth = canRelE1 && canRelTop

  // As métricas que o exercício tem para mostrar, na ordem do exOpts (linhas 860 a 866).
  const metrics = [{ key: 'top', name: t('Top set') }]
  if (perSet) metrics.push({ key: 'perSet', name: t('Per set') })
  if (showE1) metrics.push({ key: 'e1rm', name: t('Est. 1RM') })
  if (showEff) metrics.push({ key: 'effort', name: t('Effort') })
  if (showMax) metrics.push({ key: 'maxReps', name: t('Max reps') })
  if (relBoth) metrics.push({ key: 'relative', name: t('Bodyweight') + ' · ' + t('Est. 1RM') }, { key: 'relativeTop', name: t('Bodyweight') + ' · ' + t('Top set') })
  else if (showRel) metrics.push({ key: 'relative', name: t('Bodyweight') })
  // Uma métrica que o exercício não tem cai na série mais pesada, como o exMetricValue (linha 867).
  const cur = metrics.some(x => x.key === metric) ? metric : 'top'
  const rel = cur === 'relative' || cur === 'relativeTop'

  // A base do peso do corpo (linha 838): a pedida, quando dá, senão a outra.
  const relUsed = cur === 'relativeTop' ? (canRelTop ? 'top' : 'e1rm') : (canRelE1 ? 'e1rm' : 'top')
  const relPts = relUsed === 'top' ? relTop : relE1

  // A curva no histórico todo, o melhor, a unidade e a legenda da métrica (linhas 1022 a 1059).
  let all, series = [], unit, best = null, caption
  if (cur === 'perSet') {
    all = perSet.anchors
    series = perSet.series.map(s => ({ ...s, points: s.points.filter(inExRange) })).filter(s => s.points.length)
    unit = perSet.metric === 'reps' ? t('reps') : XS.unit
    caption = perSet.metric === 'reps' ? t('Reps in each working set, one line per set number') : t('Estimated 1RM of each working set, one line per set number')
  } else if (rel) {
    all = relPts.map(p => ({
      t: p.t, d: p.d, y: p.y * 100,
      note: (relUsed === 'e1rm' ? t('Est. 1RM') + ' ' : '') + fmtNum(p.load) + ' ' + XS.unit + ' @ ' + fmtNum(p.bw) + ' ' + XS.unit,
    }))
    unit = '% BW'
    const top = all.reduce((b, p) => (!b || p.y > b.y ? p : b), null)
    best = { y: top.y, d: top.d, text: fmtNum(top.y) + ' % BW' }
    caption = relUsed === 'top' ? t('Heaviest set as a share of body weight, per workout') : t('Estimated 1RM as a share of body weight, per workout')
  } else if (cur === 'maxReps') {
    all = maxPts
    unit = t('reps')
    best = { y: maxBest, d: maxPts.find(p => p.y === maxBest).d, text: maxBest + ' ' + t('reps') }
    caption = t('Most reps in a Max set per workout')
  } else if (cur === 'effort') {
    all = effAll
    unit = hd
    caption = t('Average effort per workout')
  } else if (cur === 'e1rm') {
    all = e1Pts.map(p => ({ t: p.t, d: p.d, y: p.y }))
    unit = XS.unit
    best = { y: e1Best.est, d: e1Best.d, text: fmtNum(e1Best.est) + ' ' + XS.unit }
    caption = t('Estimated 1RM per workout')
  } else {
    // A série mais pesada, com o ponto mais cheio quanto menos sobrou (linhas 847 a 852).
    all = exPts.map((p, i) => ({
      t: p.t, d: p.d, y: p.y,
      m: exRir[i] == null ? null : 1 - Math.min(4, Math.max(0, exRir[i])) / 4,
      ...(exRir[i] == null ? {} : { note: hd + ' ' + fmtNum(toScale(kind, exRir[i])) }),
    }))
    unit = exUnit
    if (exBest > 0) best = { y: exBest, d: exPts.find(p => p.y === exBest).d, text: fmtNum(exBest) + ' ' + exUnit }
    caption = curCardio ? t('Top speed per workout') : curTimed ? t('Longest hold per workout') : repsOnly ? t('Most reps in a set per workout') : t('Best set weight per workout')
  }
  const points = all.filter(inExRange)
  // Com menos de dois treinos no intervalo, o gráfico diz isso, fora de "Tudo" (linha 855).
  const rangeTooShort = range !== 0 && points.length < 2

  // A nota sob o gráfico (linhas 1060 a 1077).
  let note = null
  if (rel && !rangeTooShort) {
    const inRangeRel = relPts.filter(inExRange)
    const first = inRangeRel[0], last = inRangeRel[inRangeRel.length - 1]
    note = t('Body weight over this period: {0} → {1}. Bodyweight and assisted exercises count your body weight as part of the load.', fmtNum(first.bw) + ' ' + XS.unit, fmtNum(last.bw) + ' ' + XS.unit)
  } else if (cur === 'perSet' && (perSet.drop || perSet.hidden > 0)) {
    note = (perSet.drop ? t('Where you most often drop off: set {0} ({1} of {2} workouts)', perSet.drop.n, perSet.drop.count, perSet.drop.of) : '')
      + (perSet.drop && perSet.hidden > 0 ? ' · ' : '')
      + (perSet.hidden > 0 ? t('Only the first {0} sets are drawn.', perSet.series.length) : '')
  } else if (cur === 'e1rm') {
    note = t('Best estimate from {0} on {1}. An estimate, not a tested max.', isoRun(fmtNum(e1Best.w) + ' ' + XS.unit + ' × ' + e1Best.r), fmtDate(e1Best.d, true))
  } else if (cur === 'top' && showEff) {
    note = t('A fuller dot means less left in the tank. The same weight at a lower {0} is progress the line alone doesn’t show.', hd)
  }

  // As cinco últimas sessões (exerciseHistory), com as séries em texto e o recorde. A chave é a do
  // treino no documento, achada pelo id, ou pelo instante e o dia num treino antigo sem id.
  const sessions = exerciseHistory(XS, exId, { limit: 5 }).sessions.map(s => {
    const w = list(S.workouts).find(x => (s.id != null ? x?.id === s.id : workoutAt(x) === s.t && x?.d === s.d))
    return {
      key: w ? keyText(w) : null,
      d: s.d,
      lines: list(s.sets).map(set => {
        try {
          return setText(exId, set, s.target, speedUnit)
        } catch {
          return ''
        }
      }),
      record: s.pr === true,
    }
  })

  const lastPoint = all[all.length - 1]
  return {
    exId,
    name: nameOf(C, exId),
    mode: curMode,
    metrics,
    metric: cur,
    unit,
    points,
    series,
    best,
    // O número de agora: o último ponto da métrica no histórico todo.
    current: lastPoint ? { y: lastPoint.y, d: lastPoint.d } : null,
    rangeTooShort,
    caption: plain(caption),
    note: note ? plain(note) : null,
    sessions,
  }
}

/* ----------------------------------------------------------- a calculadora de 1RM ---- */

/**
 * A calculadora de 1RM do sheets.jsx (o OneRM, linhas 1458 a 1484): a estimativa pela fórmula do
 * perfil (o formulaOf), ou pela pedida, e a lista das sete fórmulas e da média delas ("Média de
 * todas", o 'weighted' dos Ajustes, views/Settings.jsx linha 1064).
 */
export function oneRepMax(S, { w, r, rir = null, formula = null } = {}) {
  const f = formula == null ? formulaOf(S) : formula
  if (!(f === 'weighted' || Object.hasOwn(FORMULAS, f))) fail('oneRepMax', `a fórmula ${JSON.stringify(f)} não existe`)
  const estimate = estimate1RM(w, r, f, rir)
  const formulas = [
    ...Object.keys(FORMULAS).map(key => ({ key, name: FORMULA_NAMES[key], estimate: estimate1RM(w, r, key, rir) })),
    { key: 'weighted', name: t('Blend of all'), estimate: estimate1RM(w, r, 'weighted', rir) },
  ]
  const note = estimate === null
    ? t('Enter a weight and 1–{0} reps. Beyond that it’s basically guesswork.', REP_CAP)
    : f === 'weighted'
      ? t('A blend of seven formulas: calculated from one set, not a tested max.')
      : t('{0} formula: calculated from one set, not a tested max.', FORMULA_NAMES[f])
  return { unit: unitOf(S), formula: f, estimate, formulas, note: plain(note) }
}

/* ----------------------------------------------------------------- o esforço ---- */

// O peso do corpo do perfil em kg, a última pesagem: o profileBodyweightKg do views/Stats.jsx (linhas
// 183 a 189).
function profileBodyweightKg(S) {
  const entries = list(S.bodyweight)
  if (!entries.length) return null
  const last = entries.slice().sort((a, b) => String(a.d).localeCompare(String(b.d))).at(-1)
  if (!last || !(last.w > 0)) return null
  return S.unit === 'lb' ? last.w * LB_TO_KG : last.w
}

/**
 * O cartão "Esforço" do views/Stats.jsx (o EffortCard, linhas 421 a 500), sobre o countedS, nos
 * últimos `days` dias até `now` (0 é tudo). O effort.js corta a janela pelo relógio do aparelho (o
 * inWindow); aqui a janela é cortada antes, com o `now` de fora, e o lib lê tudo dela. As âncoras da
 * estimativa olham o histórico inteiro, como lá (linhas 430 a 433).
 */
export function effort(S, { days = 90, now } = {}) {
  needNow('effort', now)
  needDays('effort', 'days', days)
  const C = countedS(S)
  const all = list(C.workouts)
  const W = { ...C, workouts: days ? all.filter(w => workoutAt(w) > now - days * DAY) : all }
  const kind = displayScale(C)
  const hd = scaleName(kind)
  const opts = { unit: C.unit, bodyweightKg: profileBodyweightKg(C) }
  const anchors = anchorsByWorkout(all, opts)
  const seen = new WeakMap()
  const resolve = (s, w, e) => {
    if (seen.has(s)) return seen.get(s)
    const r = resolveSetRir(s, s, e, w, anchors.get(w), opts)
    seen.set(s, r)
    return r
  }
  // Com notas que bastam, o cartão é só delas; senão, a estimativa entra e diz o que é (linhas 446 a
  // 452).
  const enoughRated = readsRatingsOnly(W, 0)
  const read = enoughRated ? rirOf : resolve
  const sum = effortSummary(W, 0, read)
  const weeks = effortWeeks(W, 0, read)
  const hist = effortHistogram(W, 0, read)
  const estimated = !enoughRated && sum.est > 0
  // As faixas, da mais dura para a mais leve nas duas escalas (linha 457).
  const binLabel = b => (kind === 'rpe' ? (b.tail ? '≤ 6' : String(10 - b.rir)) : (b.tail ? b.rir + '+' : String(b.rir)))
  return {
    scale: kind,
    scaleName: hd,
    // O cartão aparece com o módulo ligado e algum esforço registrado ou estimável (linha 892).
    show: isOn(C, 'effort') && (hasEffort(C) || hasEstimableEffort(C)),
    estimated,
    empty: sum.rated === 0 && sum.est === 0,
    // O aviso de esforço desligado nos Ajustes (linha 476).
    off: effortOf(C) === 'none',
    summary: {
      ...sum,
      avgShown: sum.avg == null ? null : toScale(kind, sum.avg),
      hardText: sum.hardPct == null ? null : plain(t('at {0} {1} or harder', hd, fmtNum(toScale(kind, HARD_RIR)))),
      ratedText: plain(estimated ? t('{0} rated · {1} estimated of {2} sets', sum.rated, sum.est, sum.done) : t('{0} of {1} finished sets rated', sum.rated, sum.done)),
    },
    weeks: weeks.map(w => ({ t: w.t, y: toScale(kind, w.rir), rir: w.rir, n: w.n, est: w.est, sets: w.sets })),
    histogram: hist.map(b => ({ ...b, label: hd + ' ' + binLabel(b), hard: b.rir <= HARD_RIR })),
  }
}

/**
 * O cartão "Tempo por exercício" do views/Stats.jsx (o ExerciseTimeCard, linhas 506 a 523), sobre o
 * countedS: as linhas do exerciseTimeRows desde o rangeStart(days), com o nome e o tempo médio em
 * texto (no mínimo um minuto, linha 517).
 */
export function exerciseTime(S, { days = 90, now } = {}) {
  needNow('exerciseTime', now)
  needDays('exerciseTime', 'days', days)
  const C = countedS(S)
  return exerciseTimeRows(list(C.workouts), rangeStart(days, now)).map(r => ({
    id: String(r.id), name: EXIDX[r.id] ? exerciseNameFor(EXIDX[r.id]) : String(r.id),
    sessions: r.sessions, total: r.total, avg: r.avg, text: fmtDur(Math.max(r.avg, 60000)),
  }))
}

/* -------------------------------------------------------- o equilíbrio estrutural ---- */

// O modelo do perfil: o balanceTemplate quando é uma chave própria do TEMPLATES, senão o padrão
// (views/StructuralBalance.jsx, linha 34).
export const templateIdOf = S => (Object.hasOwn(TEMPLATES, S?.balanceTemplate) ? S.balanceTemplate : DEFAULT_TEMPLATE_ID)

/**
 * A tela "Equilíbrio estrutural" do views/StructuralBalance.jsx, sobre o countedS (linha 30). Sem
 * `template`, o do perfil; um modelo que não existe também cai no do perfil.
 */
export function structuralBalance(S, { template = null } = {}) {
  const C = countedS(S)
  const id = typeof template === 'string' && Object.hasOwn(TEMPLATES, template) ? template : templateIdOf(C)
  const tpl = TEMPLATES[id]
  const roles = computeBalance(C, tpl).map(r => {
    const role = tpl.roles.find(x => x.id === r.roleId)
    const view = balanceStatusView(r.status, r.needsAnchor)
    // O exercício de onde veio o número, senão o do papel (linhas 62 e 63); um apagado ainda tem nome.
    const exId = r.mappedExerciseId || r.configuredExerciseId || null
    const reps = role.evaluationMode === EVALUATION_MODES.REP_COUNT
    // "85% / 90%", ou as repetições no modo de contagem (linhas 66 e 67), com o hífen no lugar da
    // meia-risca do sem dados.
    const actual = r.status === 'no-data' ? '-' : reps ? r.current.r : `${Math.round(r.actualPct)}%`
    return {
      roleId: r.roleId,
      name: t(role.label),
      exerciseId: exId,
      exerciseName: exId ? exerciseNameFor(exOr(exId)) : null,
      isOverridden: r.isOverridden === true,
      current: r.current ? { w: r.current.w ?? null, r: r.current.r ?? null, d: r.current.d ?? null } : null,
      actualPct: Number.isFinite(r.actualPct) ? r.actualPct : null,
      targetPct: r.targetPct,
      reps,
      status: r.status,
      statusText: t(view.label),
      severity: view.severity,
      valueText: `${actual} / ${r.targetPct}${reps ? '' : '%'}`,
      needsBodyweight: r.needsBodyweight === true,
      needsAnchor: r.needsAnchor === true,
    }
  })
  return { template: id, templates: TEMPLATE_LIST.map(x => ({ key: x.id, name: t(x.label) })), roles }
}

/* ------------------------------------------------------------------ o relatório ---- */

// O relatório de desempenho é o reportData do lib/report.js do 1.4.6, copiado aqui porque o report.js
// não entra no motor: ele importa o sister-nutrition.js (a nutrição do openNutrition), que puxa o
// Capacitor (capacitor-fetch.js e coach-secrets.js). A nutrição fica de fora, como o reportData faz
// sem um aparelho ligado ao openNutrition (nutrition: null). O resto é o mesmo código, com as linhas
// do report.js em cada parte.

// As datas do relatório, ao meio-dia local (report.js, linhas 25 a 28).
const dateOf = iso => new Date(iso + 'T12:00:00')
const addDays = (iso, n) => { const d = dateOf(iso); d.setDate(d.getDate() + n); return isoOf(d) }
const daysBetween = (a, b) => Math.round((dateOf(b) - dateOf(a)) / DAY)
const validIso = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && isoOf(dateOf(s)) === s

// Os dias do relatório, as duas pontas incluídas (o reportRange, report.js linhas 36 a 53).
function reportRange(range, { from, to, today }) {
  let start, end = today
  if (range === '7d') start = addDays(today, -6)
  else if (range === '4w') start = addDays(today, -27)
  else if (range === '3m') {
    const d = dateOf(today); const day = d.getDate()
    d.setDate(1); d.setMonth(d.getMonth() - 3)
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
    start = addDays(isoOf(d), 1)
  } else {
    start = validIso(from) ? from : addDays(today, -27)
    end = validIso(to) ? to : today
    if (start > end) [start, end] = [end, start]
    if (end > today) end = today
    if (start > end) start = end
  }
  return { from: start, to: end, days: daysBetween(start, end) + 1 }
}

// As séries de trabalho feitas, a série com lados contando uma por lado (o workSetsOf, linha 56).
const workSetsOf = w => list(w.entries).reduce((n, e) => n + list(e.sets).reduce((m, s) => m + (isWarmupRow(s) ? 0 : doneUnits(s)), 0), 0)

// Os treinos dos dias do relatório, na ordem do começo (o inRange, linhas 61 a 63).
const inRange = (S, { from, to }) => list(S.workouts)
  .filter(w => { const d = workoutDay(w); return d && d >= from && d <= to })
  .sort((a, b) => (workoutAt(a) || 0) - (workoutAt(b) || 0))

// Os números de cima, com as pesagens dos mesmos dias (o totalsOf, linhas 66 a 83).
function totalsOf(workouts, bw, S) {
  const out = { workouts: workouts.length, volume: 0, sets: 0, ms: 0, prs: 0, days: 0 }
  const days = new Set()
  for (const w of workouts) {
    out.volume += sessionVolume(w, S)
    out.sets += workSetsOf(w)
    out.ms += workoutDuration(w)
    out.prs += new Set(w.prs || []).size
    days.add(workoutDay(w))
  }
  out.days = days.size
  out.volume = Math.round(out.volume * 10) / 10
  const ok = bw.filter(b => b && b.w > 0)
  out.bwStart = ok.length ? ok[0].w : null
  out.bwEnd = ok.length ? ok[ok.length - 1].w : null
  out.bwChange = ok.length > 1 ? Math.round((ok[ok.length - 1].w - ok[0].w) * 10) / 10 : null
  return out
}

// As pesagens dos dias do relatório (o weighInsIn, linhas 85 a 87).
const weighInsIn = (S, { from, to }) => list(S.bodyweight)
  .filter(b => b && validIso(b.d) && b.d >= from && b.d <= to && b.w > 0)
  .sort((a, b) => weighInAt(a) - weighInAt(b))

// O volume, as séries e os treinos de cada barra: por dia até duas semanas, por semana até uns quatro
// meses, por mês depois (o bucketsOf, linhas 94 a 110).
function bucketsOf(workouts, { from, to, days }, ws, S) {
  const unit = days <= 14 ? 'day' : days <= 124 ? 'week' : 'month'
  const keyOf = iso => (unit === 'day' ? iso : unit === 'week' ? weekKey(iso, ws) : iso.slice(0, 7) + '-01')
  const buckets = []
  const byKey = {}
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const k = keyOf(d)
    if (!byKey[k]) { byKey[k] = { key: k, from: d, volume: 0, sets: 0, workouts: 0 }; buckets.push(byKey[k]) }
  }
  for (const w of workouts) {
    const b = byKey[keyOf(workoutDay(w))]
    if (!b) continue
    b.volume += sessionVolume(w, S); b.sets += workSetsOf(w); b.workouts++
  }
  buckets.forEach(b => { b.volume = Math.round(b.volume * 10) / 10 })
  return { unit, buckets }
}

// Cada dia do período, de 0 a 4 pelo volume, como o mapa de atividade (o calendarOf, linhas 113 a 130).
function calendarOf(workouts, { from, to }, S) {
  const agg = {}
  for (const w of workouts) {
    const d = workoutDay(w)
    const a = agg[d] = agg[d] || { n: 0, volume: 0 }
    a.n++; a.volume += sessionVolume(w, S)
  }
  const values = Object.values(agg).map(a => a.volume).filter(v => v > 0).sort((a, b) => a - b)
  const q = p => (values.length ? values[Math.min(values.length - 1, Math.floor(p * values.length))] : 0)
  const t1 = q(0.25), t2 = q(0.5), t3 = q(0.75)
  const out = []
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const a = agg[d]
    const level = !a ? 0 : !a.volume ? 1 : a.volume >= t3 ? 4 : a.volume >= t2 ? 3 : a.volume >= t1 ? 2 : 1
    out.push({ d, n: a ? a.n : 0, volume: a ? Math.round(a.volume * 10) / 10 : 0, level })
  }
  return out
}

// Os exercícios com mais sessões e 1RM estimado no período, no máximo quatro, com a curva, o melhor e a
// mudança do primeiro para o último (o topLiftsOf, linhas 137 a 158).
function topLiftsOf(S, workouts, { from, to }, max = 4) {
  const formula = formulaOf(S)
  const seen = {}
  for (const w of workouts) {
    for (const e of list(w.entries)) {
      if (!e?.id || isAssisted({ id: e.id })) continue
      const best = bestSetOf(e, formula)
      if (!best) continue
      const s = seen[e.id] = seen[e.id] || { id: e.id, sessions: new Set(), top: 0 }
      s.sessions.add(w.id || workoutAt(w))
      s.top = Math.max(s.top, best.est)
    }
  }
  return Object.values(seen)
    .sort((a, b) => b.sessions.size - a.sessions.size || b.top - a.top)
    .slice(0, max)
    .map(({ id }) => {
      const points = e1rmSeries(S, id, formula).filter(p => p.d >= from && p.d <= to).map(p => ({ d: p.d, t: p.t, y: p.y, w: p.w, r: p.r }))
      const first = points[0], last = points[points.length - 1]
      const best = points.reduce((b, p) => (!b || p.y > b.y ? p : b), null)
      return { id, points, best, change: points.length > 1 ? Math.round((last.y - first.y) * 10) / 10 : null }
    })
}

// Os recordes que cada treino do período gravou, do mais novo para o mais antigo (o prsOf, linhas 161
// a 172), sem a entrada inteira.
function prsOf(S, workouts) {
  const formula = formulaOf(S)
  const out = []
  for (const w of workouts) {
    for (const id of [...new Set(w.prs || [])]) {
      const e = list(w.entries).find(x => x?.id === id)
      out.push({ id, d: workoutDay(w), workout: w.name || '', best: e ? bestSetOf(e, formula) : null })
    }
  }
  return out.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0))
}

// Os músculos pelas séries efetivas do período, e os que ele não alcançou (o musclesOfRange, linhas 175
// a 182), com o nome no idioma do motor.
function musclesOfRange(workouts) {
  const load = loadOfWorkouts(workouts)
  const { worked, missed } = rankOf(load)
  return {
    worked: worked.map(slug => ({ slug, name: t(MUSCLE_NAME[slug] || slug), sets: Math.round(load[slug] * 10) / 10 })),
    missed: missed.map(slug => ({ slug, name: t(MUSCLE_NAME[slug] || slug) })),
  }
}

// A maior série de semanas seguidas com treino no período, e a de dias (linhas 185 a 206).
function longestWeekRun(workouts, ws) {
  const weeks = [...new Set(workouts.map(w => weekKey(workoutDay(w), ws)))].sort()
  let best = 0, run = 0, prev = null
  for (const k of weeks) {
    run = prev && daysBetween(prev, k) === 7 ? run + 1 : 1
    best = Math.max(best, run)
    prev = k
  }
  return best
}
function longestDayRun(workouts) {
  const days = [...new Set(workouts.map(workoutDay))].sort()
  let best = 0, run = 0, prev = null
  for (const d of days) {
    run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

const REPORT_RANGES = ['7d', '4w', '3m', 'custom']

/**
 * O relatório de desempenho (o reportData, report.js linhas 218 a 249), sobre o documento inteiro,
 * como o components/ReportSheet.jsx (linha 16). Os treinos saem só com a chave, o dia e o nome; os
 * exercícios com o nome no idioma do motor; e o resumo da folha (linha 50) em texto, com o hífen no
 * lugar da meia-risca. A sequência do fim do período é a do dia de `now` (o reportData a conta pelo
 * relógio do aparelho, linha 239).
 */
export function report(S, { range = '4w', from = null, to = null, now } = {}) {
  needNow('report', now)
  if (!REPORT_RANGES.includes(range)) fail('report', `o período ${JSON.stringify(range)} não é 7d, 4w, 3m nem custom`)
  const today = dayOfMs(now)
  const r = reportRange(range, { from, to, today })
  const ws = weekStartOf(S)
  const workouts = inRange(S, r)
  const weighIns = weighInsIn(S, r)
  const before = { from: addDays(r.from, -r.days), to: addDays(r.from, -1), days: r.days }
  const totals = totalsOf(workouts, weighIns, S)
  const span = r.from === r.to ? fmtDate(r.from, true, true) : fmtDate(r.from, false, true) + ' - ' + fmtDate(r.to, false, true)
  return {
    unit: unitOf(S),
    range: { ...r, kind: range },
    summary: plain(span + ' · ' + tn('{0} workout', '{0} workouts', workouts.length)),
    workouts: workouts.map(w => ({ key: keyText(w), d: workoutDay(w), name: w.name || '' })),
    totals,
    prev: totalsOf(inRange(S, before), weighInsIn(S, before), S),
    perWeek: Math.round(workouts.length / (r.days / 7) * 10) / 10,
    buckets: bucketsOf(workouts, r, ws, S),
    calendar: calendarOf(workouts, r, S),
    muscles: musclesOfRange(workouts),
    lifts: topLiftsOf(S, workouts, r).map(l => ({ ...l, name: nameOf(S, l.id) })),
    prs: prsOf(S, workouts).map(p => ({ ...p, name: nameOf(S, p.id) })),
    bodyweight: weighIns.map(b => ({ d: b.d, t: weighInAt(b), w: b.w })),
    streak: {
      weeks: r.to === today ? streakWeeks(S, today) : null,
      longestWeeks: longestWeekRun(workouts, ws),
      longestDays: longestDayRun(workouts),
      activeDays: totals.days,
      restDays: r.days - totals.days,
    },
    weekStart: ws,
    activities: activityTotals(S, r.from, r.to),
  }
}

/* ---------------------------------------------------------- as regras da sequência ---- */

// O nome e o texto de cada regra: o ruleLabel e o ruleDesc do lib/streak-explain.js (linhas 11 a 16),
// copiados porque ele importa o i18n.js, que puxa o React.
export const ruleLabel = r => ({ off: t('No freezes'), gentle: t('Gentle'), generous: t('Generous') }[r] || t('Generous'))
const ruleDesc = r => ({
  off: t('Every week counts. Miss one and the streak starts over.'),
  gentle: t('Bank 1 freeze, earned every 4 trained weeks. Two missed weeks in a row end the streak.'),
  generous: t('Bank up to 2 freezes, one every 4 trained weeks. Even two missed weeks in a row can be covered.'),
}[r] || '')

/**
 * A folha da regra da sequência: a regra de agora e as três, com o nome e o que fazem, e o aviso do
 * fromNowOn do lib/streak-explain.js (linha 19) de que as semanas contadas ficam como estão.
 */
export function streakRules(S) {
  return {
    rule: currentRule(S),
    rules: RULE_IDS.map(id => ({ id, name: ruleLabel(id), text: ruleDesc(id) })),
    note: t('Weeks already counted stay as they are.'),
  }
}
