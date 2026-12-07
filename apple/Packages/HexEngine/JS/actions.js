// As ações sobre o documento e as leituras das telas (seção 8.2 do design doc, Task 5 do plano da
// fase 2). Toda mudança é a do update() do store/useStore.js do openGym: um rascunho do documento
// (draftOf), a mudança nele e, se ela mudou alguma coisa, o carimbo (stampChange), que marca só o que
// mudou, para o documento continuar valendo no openGym e em outro aparelho. As regras são as do lib
// do openGym (routines.js, history.js, starter.js, units.js, favourites.js); aqui só ficam a
// conferência do que o Swift mandou e o caminho até elas. O runtime.js passa o documento aberto e
// troca o JSON com o Swift.
//
// Uma ação inválida lança TypeError antes de qualquer mudança chegar ao documento: o rascunho copia
// cada campo na primeira leitura e nunca escreve no documento de antes, então um erro no meio só
// joga o rascunho fora. O HexGym nunca grava theme, accent nem lang (seção 8.12 e escolha 4 do
// plano): o settings.set recusa as três.
import { clone, draftOf } from '../../../../frontend/src/lib/state-core.js'
import { highestStamp, markUndone, stampChange, undoMarks } from '../../../../frontend/src/lib/sync-merge.js'
import { copyRoutine, deleteRoutine, replaceSlotExercise, restoreRoutine, routineSnapshot } from '../../../../frontend/src/lib/routines.js'
import { NOTE_MAX, cleanupSg, effortOf, modeOf, pairAdjacent, pickedExerciseConfig, repStep, unpairSuperset } from '../../../../frontend/src/lib/history.js'
import { buildStarterPlan, starterPlanDays, starterPlanOptions } from '../../../../frontend/src/lib/starter.js'
import { convertStateUnit } from '../../../../frontend/src/lib/units.js'
import { favIds, toggleFav } from '../../../../frontend/src/lib/favourites.js'
import { loadOfRoutine } from '../../../../frontend/src/lib/muscles.js'
import { EXIDX, defaultIncrement } from '../../../../frontend/src/lib/exercises.js'
import { weightIncrement } from '../../../../frontend/src/lib/progression.js'
import { uid, weekOrder, weekStartOf } from '../../../../frontend/src/lib/format.js'
import { REST_MAX } from '../../../../frontend/src/lib/duration.js'
import { exerciseNameFor, t } from '../../../../frontend/src/lib/i18n-core.js'
import { DEFAULT_GLYPH, ROUTINE_GLYPHS, glyphStr } from '../../../../api/coach/core/glyphs.js'
import { sameWorkout } from '../../../../frontend/src/lib/workout-date.js'
import { keyText } from './workouts.js'
import { setsRepsText, slotText } from './texts.js'
import { speedUnitOf } from '../../../../frontend/src/lib/speed.js'
import { DAILY_MODES, addWeighIn, cleanTime, dailyModeOf, defaultTimeFor, editWeighIn, removeWeighIn, restoreWeighIn, settleAll } from '../../../../frontend/src/lib/weigh-ins.js'
import { rateCorridor } from '../../../../frontend/src/lib/bodyweight.js'
import { bwMax, dayOfMs, editTimeFor, unitOf, validDay } from './weight.js'
import {
  BP_KEY, CUSTOM_MEASUREMENT_UNITS, DEFAULT_MEASUREMENT_KEYS, MEASUREMENT_FIELDS, MEASUREMENT_NOTE_MAX, bpProblem,
  customMeasurementUnits, emptyMeasurement, fromMeasurementDisplay, inMeasurementRange, lengthUnitOf,
  measurementEntryHasValues, measurementUnit, measurementValue, normalizeMeasurementEntry, normalizeMeasurementsState,
  pairKeys, zeroIsReading,
} from '../../../../frontend/src/lib/measurements.js'
import { measureView } from './measure.js'
import { PLAN_ACTIONS } from './plans.js'
import { RULE_IDS, setStreakRule } from '../../../../frontend/src/lib/streak-rule.js'
import { CARDIO_KINDS, GOALS_MAX, GOAL_MAX, readGoal, unitsOf, withCardioGoals } from '../../../../frontend/src/lib/cardio-goals.js'
import { FORMULAS, formulaOf } from '../../../../frontend/src/lib/onerm.js'
import { overrideKey, withOverride } from '../../../../frontend/src/lib/structuralBalance.js'
import { TEMPLATES } from '../../../../frontend/src/lib/structuralBalanceTemplates.js'
import { templateIdOf } from './numbers.js'
import { MOTIVATION_ACTIONS } from './motivation.js'

// Os limites do slot.update. O openGym não tem teto (o salvar da sheet só faz Math.max(1, ...)):
// estes são escolha recomendada, com a delegação do Lipe de 03/11/2026. Só um valor novo é
// conferido; um documento do openGym com um valor acima abre normalmente.
export const SLOT_LIMITS = { sets: [1, 20], reps: [1, 100], sec: [1, 3600], weight: [0, 1000] }

const isMap = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const list = v => (Array.isArray(v) ? v : [])
const isIndex = (i, length) => Number.isInteger(i) && i >= 0 && i < length

// O erro de uma ação inválida, sempre um TypeError com o tipo da ação.
function fail(type, why) {
  throw new TypeError(`HexEngine: ${type}: ${why}`)
}
function need(ok, type, why) {
  if (!ok) fail(type, why)
}

const text = (a, key) => {
  need(typeof a[key] === 'string', a.type, `${key} precisa ser texto`)
  return a[key]
}
const integer = (a, key) => {
  need(Number.isInteger(a[key]), a.type, `${key} precisa ser um número inteiro`)
  return a[key]
}

// A rotina do rascunho com o id pedido, ou o erro. Ler s.routines copia só as rotinas.
function routineIn(s, a, key = 'routineId') {
  const id = text(a, key)
  const r = list(s.routines).find(x => x?.id === id)
  if (!r) fail(a.type, `não existe a rotina ${id}`)
  if (!Array.isArray(r.ex)) r.ex = []
  return r
}
// O índice de um exercício da rotina.
function slotIndex(r, a, key = 'index') {
  const i = integer(a, key)
  need(isIndex(i, r.ex.length), a.type, `${key} ${i} fora da rotina, que tem ${r.ex.length}`)
  return i
}
// Um exercício que existe: do catálogo ou personalizado deste documento (registerCustom, runtime.js).
function exerciseId(type, id) {
  need(typeof id === 'string' && Object.hasOwn(EXIDX, id), type, `não existe o exercício ${String(id)}`)
  return id
}
// Tira um item de uma lista e põe na posição final to, como o reordenar do openGym
// (views/Plan.jsx, Routines).
function moveIn(items, from, to) {
  const [m] = items.splice(from, 1)
  items.splice(to, 0, m)
}

// O nome de uma rotina como o openGym grava: aparado, e o texto padrão quando fica vazio.
const routineName = (a, fallback) => text(a, 'name').trim() || t(fallback)

// O slot.update: cada campo com o tipo e o limite dele. Um campo que não está na lista lança.
const SLOT_FIELDS = {
  sets: v => Number.isInteger(v) && v >= SLOT_LIMITS.sets[0] && v <= SLOT_LIMITS.sets[1],
  reps: v => Number.isInteger(v) && v >= SLOT_LIMITS.reps[0] && v <= SLOT_LIMITS.reps[1],
  // O repsMin vai até o reps do slot, já com o reps novo quando ele vem junto (conferido em update).
  repsMin: v => Number.isInteger(v) && v >= 1,
  sec: v => Number.isInteger(v) && v >= SLOT_LIMITS.sec[0] && v <= SLOT_LIMITS.sec[1],
  weight: v => typeof v === 'number' && Number.isFinite(v) && v >= SLOT_LIMITS.weight[0] && v <= SLOT_LIMITS.weight[1],
  mode: v => v === 'reps' || v === 'time',
  note: v => typeof v === 'string' && v.trim().length <= NOTE_MAX,
}

function updateSlot(slot, a) {
  const fields = a.fields
  need(isMap(fields), a.type, 'fields precisa ser um objeto')
  for (const [k, v] of Object.entries(fields)) {
    need(Object.hasOwn(SLOT_FIELDS, k), a.type, `o campo ${k} não muda por aqui`)
    need(SLOT_FIELDS[k](v), a.type, `${k} fora do limite: ${JSON.stringify(v)}`)
  }
  const reps = fields.reps ?? slot.reps
  if ('repsMin' in fields) need(Number.isInteger(reps) && fields.repsMin <= reps, a.type, `repsMin ${fields.repsMin} acima do reps ${reps}`)
  for (const k of ['sets', 'reps', 'repsMin', 'sec', 'weight', 'mode']) if (k in fields) slot[k] = fields[k]
  // A nota como o salvar da sheet do openGym grava (sheets.jsx): aparada, e sem a chave quando vazia.
  if ('note' in fields) {
    const note = fields.note.trim()
    if (note) slot.note = note
    else delete slot.note
  }
  // Na troca de modo, o número que o modo novo pede, quando o slot não tem: o padrão do salvar da
  // sheet (45 s no tempo, 10 repetições).
  if (fields.mode === 'time' && !(slot.sec > 0)) slot.sec = 45
  if (fields.mode === 'reps' && !(slot.reps > 0)) slot.reps = 10
}

// Um ajuste do settings.set: o que o valor precisa ser.
const SETTINGS = {
  body: v => v === 'male' || v === 'female',
  weekStart: v => v === 0 || v === 1,
  restSec: v => Number.isInteger(v) && v >= 0 && v <= REST_MAX,
  effort: v => v === 'none' || v === 'rir' || v === 'rpe',
  // Pesar antes do treino (o weighIn do openGym, Ajustes, Treino) e o valor do dia quando há várias
  // pesagens nele (o bwDaily, Ajustes, Unidades: 'first', 'avg' ou 'last'). Task 1 da frente B.
  weighIn: v => typeof v === 'boolean',
  bwDaily: v => DAILY_MODES.includes(v),
  // Os ajustes dos números (Task 3 da frente B): a medida do mapa de atividade (o onMetricChange do
  // views/Stats.jsx, linha 980), a fórmula do 1RM (o que o formulaOf do onerm.js aceita, chave própria
  // de FORMULAS ou 'weighted') e o modelo do equilíbrio estrutural (chave própria de TEMPLATES, como o
  // views/StructuralBalance.jsx, linha 34).
  heatmapMetric: v => v === 'time' || v === 'vol',
  oneRmFormula: v => v === 'weighted' || (typeof v === 'string' && Object.hasOwn(FORMULAS, v)),
  balanceTemplate: v => typeof v === 'string' && Object.hasOwn(TEMPLATES, v),
  // A unidade das medidas de comprimento (o measureUnit do openGym, "Comprimentos em" da folha das
  // medidas): 'cm', 'in', ou null para seguir o kg ou lb do peso (lengthUnitOf). Task 2 da frente B.
  measureUnit: v => v === 'cm' || v === 'in' || v === null,
}

// O peso do corpo de uma ação, na unidade do perfil: arredondado a 0,1 e conferido como o salvar do
// BwSheet e do GoalSheet do sheets.jsx (linhas 420 a 422 e 978 a 980): maior que zero e até o bwMax.
function bodyWeight(S, a, v, key) {
  need(typeof v === 'number' && Number.isFinite(v), a.type, `${key} precisa ser um número`)
  const n = Math.round(v * 10) / 10
  const max = bwMax(unitOf(S))
  need(n > 0 && n <= max, a.type, `${key} ${v} fora de 0 a ${max}`)
  return n
}
// O dia de uma pesagem: uma data que existe, até hoje, como o salvar do BwSheet (sheets.jsx, linha 423).
function weighInDay(a, d, now, key = 'd') {
  need(validDay(d), a.type, `${key} ${JSON.stringify(d)} não é uma data`)
  need(d <= dayOfMs(now), a.type, `${key} ${d} é depois de hoje`)
  return d
}
// A hora de uma pesagem: "HH:MM" (o cleanTime do weigh-ins.js) ou null, quando o motor escolhe.
function weighInTime(a, at, key = 'at') {
  if (at === null) return null
  const tm = typeof at === 'string' ? cleanTime(at) : null
  need(tm !== null, a.type, `${key} ${JSON.stringify(at)} não é uma hora HH:MM`)
  return tm
}
// O desfazer que o weighIn.remove devolve (o do removeWeighIn): { d, reading, day }.
function weighInUndo(a) {
  const u = a.undo
  need(isMap(u) && typeof u.d === 'string' && isMap(u.reading) && u.reading.id != null && Number(u.reading.w) > 0 &&
    (u.day === null || u.day === undefined || (isMap(u.day) && u.day.d === u.d)), a.type, 'o undo não é o do weighIn.remove')
  return u
}
// Uma meta de ritmo como o RateGoalSheet (components/WeightRate.jsx, linhas 48 a 51) grava, com o lo
// em 0 na de manter. Não exige lo <= hi, como lá. De propósito, recusa o que o rateCorridor ainda
// aceitaria e o RateGoalSheet nunca manda: um lo ou hi negativo e uma meta sem by.
function rateGoal(a) {
  const g = a.rateGoal
  if (g === null) return null
  need(isMap(g) && ['lose', 'gain', 'hold'].includes(g.dir), a.type, `rateGoal ${JSON.stringify(g)} não tem um dir lose, gain ou hold`)
  need(g.by === '%' || g.by === 'w', a.type, `rateGoal.by ${JSON.stringify(g.by)} não é % nem w`)
  for (const k of ['lo', 'hi']) need(typeof g[k] === 'number' && Number.isFinite(g[k]) && g[k] >= 0, a.type, `rateGoal.${k} precisa ser um número de 0 para cima`)
  const goal = g.dir === 'hold' ? { dir: g.dir, by: g.by, lo: 0, hi: g.hi } : { dir: g.dir, by: g.by, lo: g.lo, hi: g.hi }
  need(rateCorridor(goal) !== null, a.type, `rateGoal ${JSON.stringify(g)} não é um corredor`)
  return goal
}
// O id de uma pesagem, que o Swift manda.
const readingId = (a, key = 'id') => {
  need(typeof a[key] === 'string' && a[key].length > 0, a.type, `${key} precisa ser um texto não vazio`)
  return a[key]
}
// As medidas do corpo (Task 2 da frente B), como a tela de medidas do openGym (views/Measurements.jsx)
// as grava: cada mudança termina no normalizeMeasurementsState, que deixa uma medição por dia, na
// ordem dos dias, e passa o nome de agora de cada campo próprio às leituras dele (o update da tela,
// linha 25). As conferências são lidas da cópia normalizada do documento de antes (measureView).
//
// O texto de cada problema da pressão arterial (bpProblem), o toast do salvar da folha
// (views/Measurements.jsx, linhas 69 a 71).
const BP_PROBLEM = {
  pair: 'Blood pressure takes both numbers, like 120 over 80.',
  order: 'The first number is the higher one, like 120 over 80.',
  pulse: 'That pulse looks off. Check it again?',
  range: 'That blood pressure looks off. Check it again?',
}
// O nome de um campo próprio, como o add e o rename da folha "Gerenciar medidas"
// (views/Measurements.jsx, linhas 183 a 201): sem espaço nas pontas, não vazio, até 60 letras (o
// openGym corta no 60; aqui um nome maior lança), e sem repetir, sem diferença de maiúsculas, outro
// campo próprio ou o nome em inglês de uma medida do openGym, como lá.
const CUSTOM_NAME_MAX = 60
function customName(view, a, id) {
  const clean = text(a, 'name').trim()
  need(clean.length > 0, a.type, 'o nome está vazio')
  need(clean.length <= CUSTOM_NAME_MAX, a.type, `o nome passa de ${CUSTOM_NAME_MAX} letras`)
  const lower = clean.toLowerCase()
  const taken = view.customMeasurements.some(c => c.id !== id && c.name.toLowerCase() === lower) ||
    MEASUREMENT_FIELDS.some(f => f.label.toLowerCase() === lower)
  need(!taken, a.type, t('A custom measurement with that name already exists.'))
  return clean
}
// O campo próprio com o id pedido, na cópia normalizada, ou o erro.
function customIn(view, a) {
  const id = text(a, 'id')
  const c = view.customMeasurements.find(x => x.id === id)
  if (!c) fail(a.type, `não existe o campo próprio ${id}`)
  return c
}
// O campo de uma chave do measurement.save: uma medida do openGym, um campo próprio que existe ou,
// na edição, uma leitura de um campo próprio que não existe mais (a folha do openGym mostra os dois).
function saveField(view, source, a, key) {
  const builtin = MEASUREMENT_FIELDS.find(f => f.key === key)
  if (builtin) return builtin
  const id = key.startsWith('other:') ? key.slice(6) : null
  const def = id !== null && view.customMeasurements.find(c => c.id === id)
  if (def) return { key, label: def.name, group: 'Other', custom: true, ...(def.unit ? { unit: def.unit } : {}) }
  const orphan = id !== null && source?.other.find(o => o.id === id)
  if (orphan) return { key, label: orphan.name, group: 'Other', custom: true, unit: orphan.unit }
  fail(a.type, `não existe a medida ${key}`)
}

// O que o HexGym nunca grava no documento compartilhado: o tema e a cor ficam no aparelho (seção
// 8.12), e o idioma segue o do aparelho (escolha 4 do plano).
const NEVER = new Set(['theme', 'accent', 'lang'])

// Cada ação: o run muda o rascunho s e devolve o result; o prev é o documento de antes, que só se
// lê (ler o rascunho copia o campo, e o histórico inteiro não precisa ser copiado para nada aqui), e
// o now é o instante da ação em ms, que as ações dos programas e do rodízio passam ao openGym
// (plans.js). O after, quando há, completa o result com o documento já carimbado.
const OWN_ACTIONS = {
  // A rotina nova como a do openGym (views/Plan.jsx, addRoutine), no fim da lista.
  'routine.create': {
    run(s, a) {
      const r = { id: uid(), name: routineName(a, 'New routine'), emoji: DEFAULT_GLYPH, ex: [] }
      s.routines = [...list(s.routines), r]
      return { id: r.id }
    },
  },
  // Vazio vira t('Routine'), como no editor do openGym (views/RoutineEdit.jsx).
  'routine.rename': {
    run(s, a) {
      routineIn(s, a, 'id').name = routineName(a, 'Routine')
    },
  },
  'routine.glyph': {
    run(s, a) {
      const glyph = text(a, 'glyph')
      need(ROUTINE_GLYPHS.includes(glyph), a.type, `o ícone ${glyph} não é um dos ROUTINE_GLYPHS`)
      routineIn(s, a, 'id').emoji = glyph
    },
  },
  // A cópia logo depois da original, com o nome do "Copiar rotina" (views/Plan.jsx, duplicate).
  'routine.duplicate': {
    run(s, a) {
      const r = routineIn(s, a, 'id')
      const copy = copyRoutine(r, t('Copy'))
      s.routines.splice(s.routines.indexOf(r) + 1, 0, copy)
      return { id: copy.id }
    },
  },
  'routine.move': {
    run(s, a) {
      const n = list(s.routines).length
      const from = integer(a, 'from'), to = integer(a, 'to')
      need(isIndex(from, n) && isIndex(to, n), a.type, `from ${from} ou to ${to} fora da lista, que tem ${n}`)
      moveIn(s.routines, from, to)
    },
  },
  // O apagar com desfazer do openGym (views/Plan.jsx, deleteRoutineWithUndo): o snapshot de antes, e
  // as marcas do que a remoção mexeu, lidas do documento já carimbado.
  'routine.delete': {
    run(s, a, prev) {
      const id = text(a, 'id')
      const snapshot = routineSnapshot(prev, id)
      if (!snapshot) fail(a.type, `não existe a rotina ${id}`)
      deleteRoutine(s, id)
      return { snapshot }
    },
    after(prev, S, result) {
      result.snapshot.marks = undoMarks(prev, S)
    },
  },
  // O desfazer do openGym (views/Plan.jsx, undoDeleteRoutine). Falso no restoreRoutine quer dizer
  // que a rotina já voltou por outro caminho, e nada muda.
  'routine.restore': {
    run(s, a) {
      const snap = a.snapshot
      need(isMap(snap) && isMap(snap.routine) && typeof snap.routine.id === 'string' && Number.isInteger(snap.index) &&
        isMap(snap.week) && Object.values(snap.week).every(Number.isInteger) && isMap(snap.dayPlan) &&
        Number.isInteger(snap.seqAt) && Number.isInteger(snap.queueAt), a.type, 'o snapshot não é o do routine.delete')
      const marks = snap.marks
      need(marks === undefined || (isMap(marks) && Object.values(marks).every(m => Array.isArray(m) && m.length === 3)),
        a.type, 'as marcas do snapshot não são as do undoMarks')
      if (restoreRoutine(s, snap) && marks) markUndone(s, marks)
    },
  },
  // Como o seletor do editor do openGym adiciona (views/RoutineEdit.jsx, addExercise).
  'slot.add': {
    run(s, a) {
      const r = routineIn(s, a)
      need(Array.isArray(a.exerciseIds) && a.exerciseIds.length > 0, a.type, 'exerciseIds precisa ser uma lista com algum exercício')
      const ids = a.exerciseIds.map(id => exerciseId(a.type, id))
      const at = a.at ?? r.ex.length
      need(Number.isInteger(at) && at >= 0 && at <= r.ex.length, a.type, `at ${at} fora da rotina, que tem ${r.ex.length}`)
      r.ex.splice(at, 0, ...ids.map(id => ({ id, ...pickedExerciseConfig(id) })))
      cleanupSg(r.ex)
    },
  },
  // Como o remover do editor (views/RoutineEdit.jsx, removeRoutineExercise): o par que fica sozinho
  // perde o superset.
  'slot.remove': {
    run(s, a) {
      const r = routineIn(s, a)
      r.ex.splice(slotIndex(r, a), 1)
      cleanupSg(r.ex)
    },
  },
  'slot.move': {
    run(s, a) {
      const r = routineIn(s, a)
      const from = slotIndex(r, a, 'from'), to = slotIndex(r, a, 'to')
      moveIn(r.ex, from, to)
      cleanupSg(r.ex)
    },
  },
  // O trocar exercício do editor (replaceSlotExercise), com o histórico do documento de antes.
  'slot.replace': {
    run(s, a, prev) {
      const r = routineIn(s, a)
      const i = slotIndex(r, a)
      r.ex[i] = replaceSlotExercise(r.ex[i], exerciseId(a.type, a.exerciseId), prev, r.id)
    },
  },
  // Junta o exercício com o seguinte (pairAdjacent); o nome e o descanso do superset seguem os
  // membros (cleanupSg).
  'slot.superset': {
    run(s, a) {
      const r = routineIn(s, a)
      const i = slotIndex(r, a)
      need(i + 1 < r.ex.length, a.type, `o exercício ${i} é o último, e não tem com quem juntar`)
      r.ex = pairAdjacent(r.ex, i, i + 1)
      cleanupSg(r.ex)
    },
  },
  'slot.unsuperset': {
    run(s, a) {
      const r = routineIn(s, a)
      r.ex = unpairSuperset(r.ex, slotIndex(r, a))
      cleanupSg(r.ex)
    },
  },
  'slot.update': {
    run(s, a) {
      const r = routineIn(s, a)
      updateSlot(r.ex[slotIndex(r, a)], a)
    },
  },
  // Um dia da semana fixa, como a folha do dia do openGym (sheets.jsx, DayAssign): uma lista de
  // rotinas, e o dia sai quando ela fica vazia (nunca []).
  'week.set': {
    run(s, a, prev) {
      const day = integer(a, 'day')
      need(day >= 0 && day <= 6, a.type, `day ${day} fora de 0 a 6`)
      need(Array.isArray(a.routineIds), a.type, 'routineIds precisa ser uma lista')
      const known = new Set(list(prev.routines).map(r => r?.id))
      for (const id of a.routineIds) need(typeof id === 'string' && known.has(id), a.type, `não existe a rotina ${String(id)}`)
      need(new Set(a.routineIds).size === a.routineIds.length, a.type, 'routineIds tem uma rotina repetida')
      s.week = isMap(s.week) ? s.week : {}
      if (a.routineIds.length) s.week[day] = [...a.routineIds]
      else delete s.week[day]
    },
  },
  // O loadStarterPlan do sheets.jsx, sem o perfil de equipamento (o sheets.jsx puxa o React e não
  // entra no motor): as rotinas iguais de antes (mesmo nome e mesmos exercícios) são reaproveitadas,
  // e só os dias do plano mudam. Os nomes ficam em inglês, como no openGym (lib/starter.js). O
  // result diz quantas rotinas entraram de novo.
  'plan.starter': {
    run(s, a) {
      const plan = buildStarterPlan(text(a, 'planId'))
      if (!plan) fail(a.type, `não existe o plano ${a.planId}`)
      s.routines = list(s.routines)
      s.week = isMap(s.week) ? s.week : {}
      const idOf = {}
      let added = 0
      const sameLift = (x, y) => list(x.ex).length === y.ex.length && y.ex.every((e, i) => e.id === x.ex[i]?.id)
      for (const r of plan.routines) {
        const have = s.routines.find(x => x?.name === r.name && sameLift(x, r))
        if (have) idOf[r.id] = have.id
        else { s.routines.push(r); idOf[r.id] = r.id; added++ }
      }
      for (const { day, routineId } of plan.schedule) s.week[day] = [idOf[routineId]]
      return { routines: added }
    },
  },
  'settings.set': {
    run(s, a) {
      const key = text(a, 'key')
      need(!NEVER.has(key), a.type, `o HexGym não grava ${key} no documento`)
      need(Object.hasOwn(SETTINGS, key), a.type, `o ajuste ${key} não muda por aqui`)
      need(SETTINGS[key](a.value), a.type, `${key} não aceita ${JSON.stringify(a.value)}`)
      s[key] = a.value
      // Trocar o valor do dia refaz o w de cada dia, como os Ajustes do openGym (views/Settings.jsx,
      // linha 1087: s.bwDaily = v; settleAll(s, v)).
      if (key === 'bwDaily') settleAll(s, a.value)
    },
    // A unidade não passa pelo rascunho: é o setUnit do store/useStore.js do openGym, que converte
    // todo peso guardado (convertStateUnit) e marca a escolha no unitSet, sem o stampChange; a
    // sincronização junta duas cópias em unidades diferentes por ele (lib/sync-merge.js).
    whole(prev, a, now) {
      if (a.key !== 'unit') return null
      need(a.value === 'kg' || a.value === 'lb', a.type, `unit não aceita ${JSON.stringify(a.value)}`)
      if ((prev.unit || 'kg') === a.value) return { doc: prev, changed: false, result: {} }
      const doc = convertStateUnit(prev, a.value)
      doc.unitSet = { at: Math.max(Number(now) || 0, highestStamp(prev) + 1), convert: true }
      return { doc, changed: true, result: {} }
    },
  },
  // O "Apagar treino" do detalhe do openGym (sheets.jsx:2931): o treino sai pelo sameWorkout, e não
  // pelo id, porque um treino antigo não tem id, e comparar o id levava junto todos os outros sem id
  // (o comentário do sheets.jsx:2929). A key é a do workouts.js, o id ou o legacySyncKey. O carimbo do
  // apply registra a remoção no deleted.workouts, para a sincronização não trazer o treino de volta.
  'workout.delete': {
    run(s, a, prev) {
      const key = text(a, 'key')
      const target = list(prev.workouts).find(w => isMap(w) && keyText(w) === key)
      if (!target) fail(a.type, `não existe o treino ${key}`)
      s.workouts = s.workouts.filter(x => !sameWorkout(x, target))
    },
  },
  // As pesagens do dia (Task 1 da frente B), pelas funções do weigh-ins.js do openGym, com o valor do
  // dia do perfil (dailyModeOf). O carimbo do apply (stampChange) dá a hora da mudança ao dia e às
  // leituras que ela mexeu, e o stampDeletions marca em deleted.bodyweight o dia que saiu.
  //
  // A pesagem nova: o addWeighIn, que no mesmo dia e na mesma hora corrige a que existe. Sem hora, a
  // do defaultTimeFor (agora para hoje; num dia passado, a da primeira pesagem dele, ou 08:00), antes
  // do addWeighIn, que guarda a hora como vem. O result traz o id que ficou, o da pesagem corrigida.
  'weighIn.add': {
    run(s, a, prev, now) {
      const w = bodyWeight(prev, a, a.w, 'w')
      const d = weighInDay(a, a.d, now)
      const id = readingId(a)
      const at = weighInTime(a, a.at) ?? defaultTimeFor(prev, d, dayOfMs(now), now)
      const r = addWeighIn(s, { d, at, w, t: now, id }, dailyModeOf(prev))
      return { id: r.id }
    },
  },
  // O editWeighIn: a hora, o peso e o dia de uma pesagem. Sem hora, a do salvar do BwSheet.
  'weighIn.edit': {
    run(s, a, prev, now) {
      const d = text(a, 'd'), id = readingId(a)
      need(isMap(a.to), a.type, 'to precisa ser um objeto { d, at, w }')
      const w = bodyWeight(prev, a, a.to.w, 'to.w')
      const to = weighInDay(a, a.to.d, now, 'to.d')
      const at = weighInTime(a, a.to.at, 'to.at') ?? editTimeFor(to, now)
      const r = editWeighIn(s, d, id, { d: to, at, w }, now, dailyModeOf(prev))
      if (!r) fail(a.type, `não existe a pesagem ${id} em ${d}`)
      return { id: r.id }
    },
  },
  // O removeWeighIn: num dia com outras, a pesagem fica em gone; a última leva o dia. O result traz
  // o undo, o que o restoreWeighIn precisa para devolver.
  'weighIn.remove': {
    run(s, a, prev, now) {
      const d = text(a, 'd'), id = readingId(a)
      const undo = removeWeighIn(s, d, id, now, dailyModeOf(prev))
      if (!undo) fail(a.type, `não existe a pesagem ${id} em ${d}`)
      return { undo }
    },
  },
  // O restoreWeighIn, com o carimbo de agora, para a pesagem não perder para o próprio gone numa
  // sincronização. Falso quer dizer que ela já voltou, e nada muda.
  'weighIn.restore': {
    run(s, a, prev, now) {
      restoreWeighIn(s, weighInUndo(a), now, dailyModeOf(prev))
    },
  },
  // A meta de peso (o GoalSheet do sheets.jsx), ou null para tirar.
  'goal.set': {
    run(s, a, prev) {
      need('targetW' in a, a.type, 'falta o targetW')
      s.targetW = a.targetW === null ? null : bodyWeight(prev, a, a.targetW, 'targetW')
    },
  },
  // O corredor do ritmo semanal (o RateGoalSheet), ou null para tirar.
  'rateGoal.set': {
    run(s, a) {
      need('rateGoal' in a, a.type, 'falta o rateGoal')
      s.rateGoal = rateGoal(a)
    },
  },
  // O peso do corpo do treino em andamento (S.active.bw), o que a pessoa digitou na folha antes do
  // treino, ou null com "Pular", como o startFlow do sheets.jsx (linhas 4085 a 4095). O start do
  // controlador grava o valor do dia, e a tela troca logo depois por este. A edição de um treino salvo
  // (o editingWorkoutId que o runningOf do session.js olha) não é um treino em andamento.
  'workoutBw.set': {
    run(s, a, prev) {
      const A = prev.active
      need(isMap(A) && Array.isArray(A.entries) && !A.editingWorkoutId, a.type, 'não há um treino em andamento')
      need('bw' in a, a.type, 'falta o bw')
      const bw = a.bw === null ? null : bodyWeight(prev, a, a.bw, 'bw')
      s.active.bw = bw
    },
  },
  // O exercício de um papel do equilíbrio estrutural, no modelo do perfil, ou null para voltar ao do
  // modelo: o setOverride do views/StructuralBalance.jsx (linhas 38 a 41), com o withOverride, que
  // guarda a escolha com a hora (o now da ação) para a sincronização.
  'balance.override': {
    run(s, a, prev, now) {
      const tpl = TEMPLATES[templateIdOf(prev)]
      const roleId = text(a, 'roleId')
      const role = tpl.roles.find(r => r.id === roleId)
      need(role, a.type, `o modelo ${tpl.id} não tem o papel ${roleId}`)
      need('exerciseId' in a, a.type, 'falta o exerciseId')
      const exId = a.exerciseId === null ? null : exerciseId(a.type, a.exerciseId)
      s.balanceOverrides = withOverride(prev.balanceOverrides, overrideKey(tpl, role), exId, now)
    },
  },
  // A regra da sequência, da semana de `today` em diante (o setStreakRule do streak-rule.js): as
  // semanas já contadas ficam com a regra de antes. Sem today, o dia de now.
  'streakRule.set': {
    run(s, a, prev, now) {
      need(RULE_IDS.includes(a.rule), a.type, `a regra ${JSON.stringify(a.rule)} não é ${RULE_IDS.join(', ')}`)
      const today = a.today == null ? dayOfMs(now) : a.today
      need(validDay(today), a.type, `today ${JSON.stringify(today)} não é uma data`)
      setStreakRule(s, a.rule, today)
    },
  },
  // As metas semanais de cardio, a primeira em destaque (o GoalSheet do components/CardioWeek.jsx, pelo
  // withCardioGoals do cardio-goals.js). O withCardioGoals descarta uma meta que não lê; aqui ela
  // lança: um tipo do CARDIO_KINDS, uma unidade que o tipo aceita (unitsOf: sem distância no
  // "qualquer cardio", na escada e na corda), um valor acima de zero até o GOAL_MAX depois do
  // arredondamento do readGoal (minutos e sessões inteiros, km a 0,001), sem repetir o tipo com a
  // unidade, e até GOALS_MAX metas. A distância vai em km, como o documento guarda.
  'cardioGoals.set': {
    run(s, a) {
      need(Array.isArray(a.goals), a.type, 'goals precisa ser uma lista')
      need(a.goals.length <= GOALS_MAX, a.type, `são ${a.goals.length} metas, e o máximo é ${GOALS_MAX}`)
      const seen = new Set()
      for (const g of a.goals) {
        need(isMap(g) && CARDIO_KINDS.includes(g.kind), a.type, `a meta ${JSON.stringify(g)} não tem um tipo do CARDIO_KINDS`)
        need(unitsOf(g.kind).includes(g.unit), a.type, `a meta de ${g.kind} não aceita a unidade ${JSON.stringify(g.unit)}`)
        need(typeof g.v === 'number' && readGoal(g) !== null, a.type, `a meta de ${g.kind} em ${g.unit} precisa ser de 0 a ${GOAL_MAX[g.unit]}`)
        const key = g.kind + '|' + g.unit
        need(!seen.has(key), a.type, `a meta de ${g.kind} em ${g.unit} está duas vezes`)
        seen.add(key)
      }
      withCardioGoals(s, a.goals.map(g => ({ kind: g.kind, unit: g.unit, v: g.v })))
    },
  },
  // Salvar uma medição, como o salvar da folha do openGym (o save do MeasurementLog,
  // views/Measurements.jsx, linhas 60 a 106). O d é uma data até hoje; sem from é uma medição nova,
  // e com from edita a daquele dia, podendo mudar a data. Uma data que já tem outra medição lança com
  // o texto do openGym. Os values vêm na unidade de mostrar de cada medida, { chave: número ou null };
  // null tira o campo, e o que não veio fica como estava. A nota null tira a nota, e sem a chave fica a
  // de antes. O t da medição é o instante da gravação, que ganha a sincronização do dia.
  'measurement.save': {
    run(s, a, prev, now) {
      const view = measureView(prev)
      const d = a.d
      need(validDay(d) && d <= dayOfMs(now), a.type, t('Choose a valid date'))
      const from = a.from ?? null
      need(from === null || typeof from === 'string', a.type, 'from precisa ser uma data ou null')
      const source = from === null ? null : view.measurements.find(e => e.d === from)
      if (from !== null && !source) fail(a.type, `não existe medição em ${from}`)
      need(d === from || !view.measurements.some(e => e.d === d), a.type, t('That date already has measurements. Edit it instead.'))
      need(isMap(a.values), a.type, 'values precisa ser um objeto')
      const fields = Object.keys(a.values).map(key => saveField(view, source, a, key))
      for (const [key, v] of Object.entries(a.values)) need(v === null || (typeof v === 'number' && Number.isFinite(v)), a.type, `${key} precisa ser um número ou null`)

      // A pressão arterial é uma leitura de dois números: os dois ou nenhum, o de cima maior, e
      // números que uma pessoa tem (bpProblem). Vale o que fica no dia, o que veio e o que já estava.
      const bpKept = k => (k in a.values ? a.values[k] : source ? measurementValue(source, k) : null)
      const why = bpProblem({ sys: bpKept('bpSys'), dia: bpKept('bpDia'), pulse: bpKept('pulse') })
      if (why) fail(a.type, t(BP_PROBLEM[why]))

      const lengthUnit = lengthUnitOf(prev)
      const base = source ? normalizeMeasurementEntry(source, view.customMeasurements) : emptyMeasurement(d, view.customMeasurements)
      base.d = d
      for (const field of fields) {
        const raw = a.values[field.key]
        const shown = measurementUnit(lengthUnit, field)
        // Zero é campo vazio, menos onde zero é leitura (por cento e sem unidade), e o número fica a
        // 0,1 na unidade de mostrar, como o NumberField da folha.
        const value = raw == null || (raw === 0 && !zeroIsReading(shown)) ? null : Math.round(raw * 10) / 10
        if (shown === '%' && value != null && (value < 0 || value > 100)) {
          fail(a.type, field.key === 'bodyFat' ? t('Body fat must be between 0 and 100%.') : t('{0} must be between 0 and 100%.', field.label))
        }
        const stored = value == null ? null : field.key === 'bodyFat' ? value : fromMeasurementDisplay(value, lengthUnit, field)
        // O openGym guarda null num valor que o valid recusa (um comprimento negativo); aqui ele lança,
        // como todo valor fora do que a ação aceita.
        need(value == null || (stored != null && inMeasurementRange(field.key, stored)), a.type, `${field.key} não aceita ${raw}`)
        if (field.custom) {
          const item = base.other.find(o => o.id === field.key.slice(6))
          item.value = stored
          if (field.unit) item.unit = field.unit
        } else base[field.key] = stored
      }
      if ('note' in a) {
        need(a.note === null || typeof a.note === 'string', a.type, 'note precisa ser texto ou null')
        const note = (a.note ?? '').trim()
        need(note.length <= MEASUREMENT_NOTE_MAX, a.type, `a nota passa de ${MEASUREMENT_NOTE_MAX} letras`)
        if (note) base.note = note
        else delete base.note
      }
      need(measurementEntryHasValues(base) || !!base.note, a.type, t('Enter at least one measurement'))
      base.t = now
      s.measurements = list(s.measurements).filter(e => from === null || e?.d !== from)
      s.measurements.push(base)
      normalizeMeasurementsState(s)
    },
  },
  // Apagar a medição de um dia (o remove de views/Measurements.jsx, linha 300). O carimbo do apply
  // registra a remoção em deleted.measurements, para a sincronização não trazer o dia de volta.
  'measurement.delete': {
    run(s, a, prev) {
      const d = text(a, 'd')
      need(list(prev.measurements).some(e => isMap(e) && e.d === d), a.type, `não existe medição em ${d}`)
      s.measurements = list(s.measurements).filter(e => e?.d !== d)
      normalizeMeasurementsState(s)
    },
  },
  // Ligar e desligar uma medida, como os Switch de "Gerenciar medidas" (views/Measurements.jsx,
  // linhas 167 a 175 e 217 a 221): uma do openGym em measurementEnabled, o BP_KEY nas três chaves do
  // par (bpSys, bpDia e pulse) e um campo próprio ("other:<id>") no enabled dele. Uma chave do par
  // sozinha não muda por aqui, porque o openGym só tem a chave do par. O openGym começa de [] quando o
  // measurementEnabled é null; aqui o null vira a lista padrão antes, que é o que a folha mostra ligado.
  'measurementField.set': {
    run(s, a, prev) {
      const key = text(a, 'key')
      need(typeof a.enabled === 'boolean', a.type, 'enabled precisa ser true ou false')
      const view = measureView(prev)
      normalizeMeasurementsState(s)
      if (key.startsWith('other:')) {
        const id = key.slice(6)
        need(view.customMeasurements.some(c => c.id === id), a.type, `não existe o campo próprio ${id}`)
        s.customMeasurements.find(c => c.id === id).enabled = a.enabled
      } else {
        const field = MEASUREMENT_FIELDS.find(f => f.key === key)
        need(key === BP_KEY || (field && !field.pair), a.type, `a medida ${key} não liga por aqui`)
        const keys = key === BP_KEY ? pairKeys('bp') : [key]
        const set = new Set(Array.isArray(prev.measurementEnabled) ? s.measurementEnabled : DEFAULT_MEASUREMENT_KEYS)
        for (const k of keys) { if (a.enabled) set.add(k); else set.delete(k) }
        s.measurementEnabled = [...set]
      }
      normalizeMeasurementsState(s)
    },
  },
  // Um campo próprio novo, ligado, no fim da lista (o add de views/Measurements.jsx, linha 201). O id
  // vem do Swift, e a unidade é uma das do openGym (CUSTOM_MEASUREMENT_UNITS).
  'customMeasurement.add': {
    run(s, a, prev) {
      const view = measureView(prev)
      const id = text(a, 'id')
      need(id.length > 0, a.type, 'id precisa ser um texto não vazio')
      need(!view.customMeasurements.some(c => c.id === id), a.type, `já existe o campo próprio ${id}`)
      const name = customName(view, a, null)
      need(CUSTOM_MEASUREMENT_UNITS.includes(a.unit), a.type, `unit não aceita ${JSON.stringify(a.unit)}`)
      normalizeMeasurementsState(s)
      s.customMeasurements.push({ id, name, enabled: true, unit: a.unit })
      normalizeMeasurementsState(s)
    },
  },
  // O nome novo de um campo próprio (o rename de views/Measurements.jsx, linhas 185 a 194). As
  // leituras ficam presas ao id, e o normalizeMeasurementsState passa o nome novo a elas. O mesmo nome
  // não muda nada; vazio ou de outro campo lança.
  'customMeasurement.rename': {
    run(s, a, prev) {
      const view = measureView(prev)
      const c = customIn(view, a)
      const name = customName(view, a, c.id)
      if (name === c.name) return
      normalizeMeasurementsState(s)
      s.customMeasurements.find(x => x.id === c.id).name = name
      normalizeMeasurementsState(s)
    },
  },
  // A unidade de um campo próprio (o setCustomUnit de views/Measurements.jsx, linhas 176 a 179): com
  // valores gravados, só dentro do mesmo tipo (cm e in, kg e lb), pelo customMeasurementUnits. Os
  // valores guardados não mudam, e cada leitura guarda a unidade dela.
  'customMeasurement.setUnit': {
    run(s, a, prev) {
      const view = measureView(prev)
      const c = customIn(view, a)
      need(customMeasurementUnits(c, view.measurements).includes(a.unit), a.type, `o campo ${c.id} não troca para ${JSON.stringify(a.unit)}`)
      normalizeMeasurementsState(s)
      s.customMeasurements.find(x => x.id === c.id).unit = a.unit
      normalizeMeasurementsState(s)
    },
  },
  // Apagar um campo próprio e os valores dele em todas as medições, como o removeCustom de
  // views/Measurements.jsx (linhas 157 a 165): sem marca em S.deleted, como lá.
  'customMeasurement.delete': {
    run(s, a, prev) {
      const c = customIn(measureView(prev), a)
      normalizeMeasurementsState(s)
      s.customMeasurements = s.customMeasurements.filter(x => x.id !== c.id)
      for (const e of s.measurements) if (Array.isArray(e.other)) e.other = e.other.filter(o => o.id !== c.id)
      normalizeMeasurementsState(s)
    },
  },
  // O favorito da biblioteca (toggleFav). Um id que não existe mais só pode sair dos favoritos.
  'favourite.toggle': {
    run(s, a, prev) {
      const id = text(a, 'id')
      need(Object.hasOwn(EXIDX, id) || favIds(prev).includes(id), a.type, `não existe o exercício ${id}`)
      toggleFav(s, id)
    },
  },
}

// As ações do documento: as daqui, as dos programas e do rodízio (PLAN_ACTIONS do plans.js, Task 1 do
// plano da fase 5C) e as dos desafios, dos módulos e do lembrete (MOTIVATION_ACTIONS do motivation.js,
// Task 2), com o mesmo rascunho e o mesmo carimbo. Um tipo em dois mapas é erro de quem escreveu, e o
// motor nem carrega.
const ACTIONS = {}
for (const map of [OWN_ACTIONS, PLAN_ACTIONS, MOTIVATION_ACTIONS]) {
  for (const type of Object.keys(map)) {
    if (Object.hasOwn(ACTIONS, type)) throw new Error(`HexEngine: a ação ${type} está duas vezes`)
    ACTIONS[type] = map[type]
  }
}

// Se o rascunho saiu diferente do documento de antes. O campo que a ação nem leu continua o mesmo
// objeto (draftOf), e só os lidos são comparados pelo texto.
function changedFrom(prev, S) {
  for (const k of new Set([...Object.keys(prev), ...Object.keys(S)])) {
    if (prev[k] === S[k]) continue
    if (!(k in prev) || !(k in S) || JSON.stringify(prev[k]) !== JSON.stringify(S[k])) return true
  }
  return false
}

// Roda a ação no documento prev e devolve { doc, changed, result }: o documento novo, carimbado como
// o update() do openGym carimba (S._ts = stampChange(prev, S, now)), ou o mesmo prev quando nada
// mudou. Uma ação inválida lança TypeError, e o prev fica como estava.
export function apply(prev, action, now) {
  need(isMap(action) && typeof action.type === 'string', 'apply', 'a ação precisa ser um objeto com type')
  need(Object.hasOwn(ACTIONS, action.type), 'apply', `não existe a ação ${action.type}`)
  need(typeof now === 'number' && Number.isFinite(now), action.type, 'now precisa ser um número')
  const spec = ACTIONS[action.type]
  const whole = spec.whole?.(prev, action, now)
  if (whole) return whole
  const draft = draftOf(prev)
  const result = spec.run(draft.S, action, prev, now) ?? {}
  const S = draft.done()
  if (!changedFrom(prev, S)) return { doc: prev, changed: false, result }
  // Os carimbos escrevem nesses dois mapas no lugar; um rascunho que não os tocou ainda os divide
  // com o documento de antes (store/useStore.js, update).
  for (const k of ['deleted', 'edited']) if (isMap(S[k]) && S[k] === prev[k]) S[k] = clone(S[k])
  S._ts = stampChange(prev, S, now)
  spec.after?.(prev, S, result)
  return { doc: S, changed: true, result }
}

// Um número inteiro do documento para o Swift, que decodifica Int: arredondado, ou null.
const int = v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null)
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null)

// O passo da carga de um slot na unidade do perfil: o inc do slot no modo de repetições, como a
// sessão do openGym (lib/session-start.js); no de tempo o inc é de segundos, e vale o padrão.
const incrementOf = (slot, unit) => (modeOf(slot) === 'reps' ? weightIncrement(slot, unit) : defaultIncrement(slot.id, unit))

function slotSummary(slot, unit, speedUnit) {
  const known = typeof slot?.id === 'string' && Object.hasOwn(EXIDX, slot.id)
  return {
    id: String(slot?.id ?? ''),
    // Um exercício que não existe mais é o "Exercício desconhecido" do openGym (exOr), e não derruba
    // a tela (Foco da revisão 1).
    name: known ? exerciseNameFor(EXIDX[slot.id]) : t('Unknown exercise'),
    known,
    // O setsRepsOf do openGym, com a faixa "8-12" no hífen comum e sem "undefined" (issue #161).
    setsReps: setsRepsText(slot),
    // O resumo da linha do editor: o alvo inteiro, como o exLine que o editor do openGym mostra e o alvo
    // da tela do treino, com a carga e o "por lado" (issue #163).
    target: slotText(slot, unit, speedUnit),
    increment: incrementOf(slot, unit),
    // O passo das repetições: de 2 em 2 num exercício por lado, como o Stepper da sheet do openGym.
    repStep: repStep(slot),
    sets: int(slot.sets), reps: int(slot.reps), repsMin: int(slot.repsMin), weight: num(slot.weight), sec: int(slot.sec),
    mode: modeOf(slot),
    note: typeof slot.note === 'string' ? slot.note : null,
    superset: typeof slot.sg === 'string' && slot.sg ? slot.sg : null,
  }
}

// Os dias da semana em que uma rotina está, na ordem da semana do perfil.
const daysOf = (S, id) => weekOrder(weekStartOf(S)).filter(d => [].concat(S.week?.[d] ?? []).includes(id))

// As rotinas para as telas: o ícone pelo glyphStr (um emoji antigo passa como está), os exercícios,
// a carga de cada grupo muscular (loadOfRoutine) e os dias da semana.
export function routines(S) {
  const unit = S.unit === 'lb' ? 'lb' : 'kg'
  const speedUnit = speedUnitOf(S)
  return list(S.routines).filter(isMap).map(r => ({
    id: String(r.id),
    name: typeof r.name === 'string' ? r.name : '',
    glyph: glyphStr(r.emoji),
    slots: list(r.ex).filter(isMap).map(slot => slotSummary(slot, unit, speedUnit)),
    muscles: loadOfRoutine({ ...r, ex: list(r.ex).filter(isMap) }),
    days: daysOf(S, r.id),
  }))
}

// A semana fixa, os sete dias na ordem do perfil. Um id que não é mais rotina fica de fora, como o
// openGym mostra o dia dele como descanso.
export function week(S) {
  const weekStart = weekStartOf(S)
  const known = new Set(list(S.routines).map(r => r?.id))
  return {
    weekStart,
    days: weekOrder(weekStart).map(day => ({ day, routineIds: [].concat(S.week?.[day] ?? []).filter(id => known.has(id)) })),
  }
}

// Os ajustes que as telas mostram, como o openGym os lê.
export function settings(S) {
  return {
    unit: S.unit === 'lb' ? 'lb' : 'kg',
    body: S.body === 'female' ? 'female' : 'male',
    weekStart: weekStartOf(S),
    restSec: int(S.restSec) ?? 90,
    effort: effortOf(S),
    // Pesar antes do treino, ligado sem a chave, como o DEF do openGym; e o valor do dia.
    weighIn: S.weighIn !== false,
    bwDaily: dailyModeOf(S),
    // Os ajustes dos números, como o openGym os lê: o mapa por tempo sem a chave (o normalizeMetric do
    // components/Heatmap.jsx), a fórmula do formulaOf e o modelo do templateIdOf.
    heatmapMetric: S.heatmapMetric === 'vol' ? 'vol' : 'time',
    oneRmFormula: formulaOf(S),
    balanceTemplate: templateIdOf(S),
    // A unidade das medidas de comprimento, ou null para seguir o kg ou lb do peso (Task 2 da frente B).
    measureUnit: S.measureUnit === 'cm' || S.measureUnit === 'in' ? S.measureUnit : null,
  }
}

// Os planos prontos, cada um com a contagem dos dias (o days do starterPlanOptions) e os dias da
// semana que ele ocupa (weekdays, o starterPlanDays, na ordem do plano).
export function starterPlans() {
  return starterPlanOptions().map(o => ({ ...o, weekdays: starterPlanDays(o.id) }))
}

const sameIds = (a, b) => a.length === b.length && a.every((id, i) => id === b[i])

// Os dias que o plano troca de fato, na ordem da semana do perfil (issue #120): o plan.starter roda
// num rascunho, que é jogado fora (o documento aberto fica o mesmo), e a semana de antes e a de
// depois são comparadas pela leitura week(). Um dia é trocado quando tinha alguma rotina e fica com
// outra coisa. Um id que não é mais rotina não conta, como o "taken" do StarterPlanChooser do
// openGym, e um dia vazio que o plano preenche não é trocado. Assim, a regra de quando uma rotina é
// reaproveitada é a do próprio plan.starter, inclusive num documento quebrado (um item nulo no ex de
// uma rotina, QA do PR #119). Um plano que não existe dá null.
export function starterPlanChanges(S, planId) {
  if (!starterPlanOptions().some(o => o.id === planId)) return null
  const draft = draftOf(S)
  OWN_ACTIONS['plan.starter'].run(draft.S, { type: 'plan.starter', planId }, S)
  const after = week(draft.done()).days
  return week(S).days.filter((d, i) => d.routineIds.length > 0 && !sameIds(d.routineIds, after[i].routineIds)).map(d => d.day)
}
