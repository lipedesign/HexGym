// Os programas e o rodízio no documento aberto (Task 1 do plano da fase 5C), e as leituras que as telas
// da aba Rotinas e do Início pedem (escolhas 1 a 5 do plano). As regras são as do openGym 1.4.6, como
// estão: lib/programmes.js (o programa de semanas, a semana do calendário, a pausa, o fim e a
// repetição), lib/starter.js (os programas prontos), lib/rotation.js (o rodízio e as passadas) e
// lib/queue.js (o que a passada já fez e o que vem). Aqui ficam a conferência do que o Swift mandou, o
// caminho até elas e o que cada tela lê. As ações entram no mapa ACTIONS do actions.js (PLAN_ACTIONS) e
// passam pelo mesmo apply: o rascunho do draftOf, a mudança e o carimbo do stampChange, como o
// update() do store/useStore.js; nada mudou, o mesmo documento e changed: false.
//
// O agora vem do Swift, em ms. Cada ação chama a função do openGym com o today, o dia local do now
// (isoOf), e com o now: nenhuma regra daqui lê o relógio, nem as do openGym que leem por padrão
// (todayISO e Date.now). O único relógio que sobra é o do uid() dos ids novos, como no routine.create.
//
// Cada ação reproduz uma linha das telas do openGym (frontend/src/views):
//   programme.new            Programmes.jsx:113-117 (create: newProgramme e saveProgramme; o nome vazio
//                            vira t('My programme'), o nome que o botão dá)
//   programme.rename         Programmes.jsx:253-254 (o nome aparado; vazio vira t('Programme'))
//   programme.weeks          Programmes.jsx:261-262 (o Stepper das semanas, pelo resizeWeeks)
//   programme.useCurrentPlan Programmes.jsx:266-267 ("Usar meu plano atual", o currentSchedule)
//   programme.week           Programmes.jsx:172-195 (a folha da semana: setWeek, setPct, a descarga e o
//                            esforço da semana; aqui a semana inteira vai de uma vez, limpa pelo
//                            cleanWeek, e um %1RM ou RPE fora da faixa é TypeError em vez de sumir)
//   programme.copyWeek       Programmes.jsx:212 ("Como na semana passada, um pouco mais pesado", stepWeek)
//   programme.delete         Programmes.jsx:242-247 (deleteProgramme; o que está andando acaba antes)
//   programme.starter        Programmes.jsx:118-127 (addStarter: as rotinas do pronto e o programa, com o
//                            nome do STARTER_COPY, Programmes.jsx:26-30)
//   programme.start          Programmes.jsx:52-61 (confirmStart, o startProgramme; o botão fica desligado
//                            sem calendário, Programmes.jsx:275, e aqui isso é TypeError)
//   programme.pause          Programmes.jsx:99
//   programme.resume         Programmes.jsx:98
//   programme.end            Programmes.jsx:63-70 e 93 ("Encerrar programa" e "Voltar ao meu plano")
//   programme.repeat         Programmes.jsx:91-92 ("Outra vez, um pouco mais pesado" com o REPEAT_BUMP, e
//                            "Repetir" com 0)
//   schedule.mode            Plan.jsx:242-252 (setMode: chooseRotation e chooseFixedWeek; o mesmo modo
//                            não muda nada)
//   rotation.save            Plan.jsx:254-264 (setSeq: o saveRotation com o rótulo da passada; a lista
//                            vazia para a passada e fica no rodízio) e Plan.jsx:268-278 (addToSeq: rotinas,
//                            repetidas ou não, e dias de descanso)
//   rotation.start           Plan.jsx:411-413 ("Começar o rodízio", startPass, só sem passada andando)
//   rotation.stop            Plan.jsx:260 (o stopPass do setSeq)
//   rotation.restart         Plan.jsx:407-410 ("Recomeçar o rodízio", startNewPass)
import {
  programmesOf, programmeById, programmeRoutineIds, currentSchedule, newProgramme, saveProgramme, deleteProgramme,
  resizeWeeks, stepWeek, programmeStatus, startProgramme, pauseProgramme, resumeProgramme, endProgramme,
  repeatProgramme, programmeChip, pctWeight, rpeAs, cleanPct, cleanRpe, cleanWeek, MAX_WEEKS, REPEAT_BUMP,
} from '../../../../frontend/src/lib/programmes.js'
import { starterProgrammeOptions, buildStarterProgramme } from '../../../../frontend/src/lib/starter.js'
import {
  scheduleModeOf, sequenceOf, isSimpleSequence, rotationIds, queueRecovery, REST, saveRotation, startPass, stopPass,
  chooseRotation, chooseFixedWeek, startNewPass,
} from '../../../../frontend/src/lib/rotation.js'
import { queueOf, queueView } from '../../../../frontend/src/lib/queue.js'
import { effortOf, isBw, modeOf } from '../../../../frontend/src/lib/history.js'
import { fmtNum, isoOf, weekOrder, weekStartOf } from '../../../../frontend/src/lib/format.js'
import { weightIncrement } from '../../../../frontend/src/lib/progression.js'
import { t, tn } from '../../../../frontend/src/lib/i18n-core.js'
import { knownEx, nameOf } from './session.js'

const isMap = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const list = v => (Array.isArray(v) ? v : [])
const has = (map, key) => isMap(map) && Object.hasOwn(map, key)

// O erro de uma ação inválida, sempre um TypeError com o tipo da ação, como no actions.js.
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

// O dia local do instante now (AAAA-MM-DD), o today que as funções do openGym recebem.
const todayOf = now => isoOf(new Date(now))

// Uma passada de fora, como o external do Plan.jsx:232-235: uma passada andando que não é a do rodízio do
// app (sem rotationId, ou com o de outro rodízio). O app não a escreve.
function externalPass(S) {
  const q = queueOf(S)
  return !!q && !(isMap(S.rotation) && q.rotationId === S.rotation.id)
}

// O programa do documento com o id pedido, já normalizado (programmeById), ou o erro.
function programmeIn(S, a) {
  const id = text(a, 'id')
  const p = programmeById(S, id)
  if (!p) fail(a.type, `não existe o programa ${id}`)
  return p
}
// O número de semanas de um programa novo ou mudado: de 1 a MAX_WEEKS (16).
function weekCount(a, key = 'weeks') {
  const n = integer(a, key)
  need(n >= 1 && n <= MAX_WEEKS, a.type, `${key} ${n} fora de 1 a ${MAX_WEEKS}`)
  return n
}
// A semana n (de 1 ao número de semanas do programa).
function weekIndex(p, a) {
  const n = integer(a, 'n')
  need(n >= 1 && n <= p.weeks.length, a.type, `n ${n} fora do programa, que tem ${p.weeks.length} semanas`)
  return n - 1
}
// Um %1RM (de 30 a 110) ou um RPE (de 6 a 10) que veio do Swift: null apaga; fora da faixa é TypeError.
function cleaned(type, what, v, clean) {
  if (v === null || v === undefined) return null
  const c = clean(v)
  need(c != null, type, `${what} fora da faixa: ${JSON.stringify(v)}`)
  return c
}
// Os alvos da semana, { [exId | 'rid:exId']: { pct?, rpe? } }, conferidos e limpos.
function targetsOf(a) {
  need(isMap(a.targets), a.type, 'targets precisa ser um objeto')
  const out = {}
  for (const [key, v] of Object.entries(a.targets)) {
    need(key !== '' && key !== '__proto__', a.type, `a chave ${JSON.stringify(key)} não é um exercício`)
    need(isMap(v), a.type, `o alvo de ${key} precisa ser um objeto`)
    for (const k of Object.keys(v)) need(k === 'pct' || k === 'rpe', a.type, `o alvo de ${key} não tem o campo ${k}`)
    const pct = cleaned(a.type, `o %1RM de ${key}`, v.pct, cleanPct)
    const rpe = cleaned(a.type, `o RPE de ${key}`, v.rpe, cleanRpe)
    if (pct != null || rpe != null) out[key] = { ...(pct != null ? { pct } : {}), ...(rpe != null ? { rpe } : {}) }
  }
  return out
}
// Grava o programa mudado no rascunho, como o edit() do Programmes.jsx: saveProgramme normaliza.
const edit = (s, p, change) => {
  saveProgramme(s, change({ ...p }))
}

// O nome que o openGym mostra para um programa sem nome.
const programmeName = p => p?.name || t('Programme')
const routineNameIn = (S, id) => list(S.routines).find(r => r?.id === id)?.name

// O rótulo e o texto dos programas prontos, como o STARTER_COPY do Programmes.jsx:26-30, que fica nas
// telas do openGym (lá, os textos ficam em chamadas t() literais para o check-source-strings).
const STARTER_COPY = {
  'strength-4': () => ({ name: t('Strength block, 4 weeks'), about: t('Three days on the 5×5 routines, a little heavier every week, then a light week to bounce back.') }),
  'hypertrophy-6': () => ({ name: t('Upper / lower by effort, 6 weeks'), about: t('Four days. Your progression picks the weights, the effort climbs to RPE 9, then a deload.') }),
  'linear-12': () => ({ name: t('Linear 5×5 style, 12 weeks'), about: t('Three days of plain linear progression, with a deload every fourth week.') }),
}
const starterCopy = id => STARTER_COPY[id]?.() ?? { name: id, about: '' }

// Cada ação: o run muda o rascunho s e devolve o result; o prev é o documento de antes, que só se lê,
// e o now é o instante da ação em ms.
export const PLAN_ACTIONS = {
  'programme.new': {
    run(s, a, prev, now) {
      const name = text(a, 'name').trim() || t('My programme')
      const p = newProgramme(prev, name, weekCount(a), now)
      saveProgramme(s, p)
      return { id: p.id }
    },
  },
  'programme.rename': {
    run(s, a) {
      const name = text(a, 'name').trim() || t('Programme')
      edit(s, programmeIn(s, a), p => ({ ...p, name }))
    },
  },
  'programme.weeks': {
    run(s, a) {
      const n = weekCount(a)
      edit(s, programmeIn(s, a), p => ({ ...p, weeks: resizeWeeks(p.weeks, n) }))
    },
  },
  'programme.useCurrentPlan': {
    run(s, a, prev) {
      edit(s, programmeIn(s, a), ({ days, sequence, ...rest }) => ({ ...rest, ...currentSchedule(prev) }))
    },
  },
  'programme.week': {
    run(s, a) {
      const p = programmeIn(s, a)
      const i = weekIndex(p, a)
      need(typeof a.deload === 'boolean', a.type, 'deload precisa ser true ou false')
      const rpe = cleaned(a.type, 'o RPE da semana', a.rpe, cleanRpe)
      const targets = targetsOf(a)
      const weeks = p.weeks.slice()
      weeks[i] = cleanWeek({ deload: a.deload, rpe, t: targets })
      edit(s, p, x => ({ ...x, weeks }))
    },
  },
  'programme.copyWeek': {
    run(s, a) {
      const p = programmeIn(s, a)
      const i = weekIndex(p, a)
      need(i > 0, a.type, 'a primeira semana não tem semana passada')
      const weeks = p.weeks.slice()
      weeks[i] = cleanWeek(stepWeek(p.weeks[i - 1], REPEAT_BUMP))
      edit(s, p, x => ({ ...x, weeks }))
    },
  },
  // O deleteProgramme encerra o programa que está andando com o relógio dele (endProgramme sem o now);
  // aqui ele acaba antes, com o now da ação.
  'programme.delete': {
    run(s, a, prev, now) {
      const id = text(a, 'id')
      need(has(prev.programmes, id), a.type, `não existe o programa ${id}`)
      const today = todayOf(now)
      if (isMap(s.programme) && s.programme.id === id) endProgramme(s, today, now)
      deleteProgramme(s, id, today)
    },
  },
  'programme.starter': {
    run(s, a, prev, now) {
      const id = text(a, 'starterId')
      need(Object.hasOwn(STARTER_COPY, id), a.type, `não existe o programa pronto ${id}`)
      const built = buildStarterProgramme(id, starterCopy(id).name, now)
      if (!built) fail(a.type, `não existe o programa pronto ${id}`)
      s.routines = [...list(s.routines), ...built.routines]
      saveProgramme(s, built.programme)
      return { id: built.programme.id, routines: built.routines.length }
    },
  },
  'programme.start': {
    run(s, a, prev, now) {
      const p = programmeIn(prev, a)
      need(programmeRoutineIds(prev, p).length > 0, a.type, `o programa ${p.id} não tem calendário`)
      // O startProgramme encerra o que está andando com o relógio dele (endProgramme sem o now, que o
      // startPass do plano de antes lê); aqui ele acaba antes, com o now da ação.
      const today = todayOf(now)
      if (prev.programme != null) endProgramme(s, today, now)
      startProgramme(s, p.id, today, now)
    },
  },
  'programme.pause': {
    run(s, a, prev, now) {
      if (isMap(prev.programme)) pauseProgramme(s, todayOf(now))
    },
  },
  'programme.resume': {
    run(s, a, prev, now) {
      if (isMap(prev.programme)) resumeProgramme(s, todayOf(now))
    },
  },
  'programme.end': {
    run(s, a, prev, now) {
      if (prev.programme != null) endProgramme(s, todayOf(now), now)
    },
  },
  'programme.repeat': {
    run(s, a, prev, now) {
      need(a.bump === 0 || a.bump === REPEAT_BUMP, a.type, `bump precisa ser 0 ou ${REPEAT_BUMP}`)
      if (isMap(prev.programme)) repeatProgramme(s, todayOf(now), a.bump, now)
    },
  },
  'schedule.mode': {
    run(s, a, prev, now) {
      const mode = text(a, 'mode')
      need(mode === 'week' || mode === 'rotation', a.type, `mode precisa ser week ou rotation, e veio ${mode}`)
      if (mode === scheduleModeOf(prev)) return
      if (mode === 'rotation') chooseRotation(s, todayOf(now), now)
      else chooseFixedWeek(s, todayOf(now))
    },
  },
  'rotation.save': {
    run(s, a, prev, now) {
      need(Array.isArray(a.sequence), a.type, 'sequence precisa ser uma lista')
      const known = new Set(list(prev.routines).map(r => r?.id))
      for (const id of a.sequence) need(id === REST || (typeof id === 'string' && known.has(id)), a.type, `não existe a rotina ${String(id)}`)
      const ids = [...a.sequence]
      need(!ids.length || ids.some(id => id !== REST), a.type, 'o rodízio precisa de alguma rotina')
      const today = todayOf(now)
      if (ids.length) saveRotation(s, ids, queueOf(prev)?.label || prev.rotation?.label || '', today, now)
      else {
        stopPass(s, today)
        if (s.rotation) s.rotation = { ...s.rotation, sequence: [] }
        s.scheduleMode = 'rotation'
      }
    },
  },
  // Os três botões do rodízio só valem onde o Plan.jsx:404-413 os mostra: nenhum mexe numa passada de
  // fora (a de um coach ou de um planner, sem o rotationId do S.rotation), e o "Começar o rodízio" fica
  // escondido também com uma passada que não dá para ler (queueRecovery). Ali, nada muda.
  'rotation.start': {
    run(s, a, prev, now) {
      if (!queueOf(prev) && !queueRecovery(prev) && isMap(prev.rotation)) startPass(s, todayOf(now), now)
    },
  },
  'rotation.stop': {
    run(s, a, prev, now) {
      if (prev.queue != null && !externalPass(prev)) stopPass(s, todayOf(now))
    },
  },
  'rotation.restart': {
    run(s, a, prev, now) {
      if (queueOf(prev) && !externalPass(prev) && isMap(prev.rotation)) startNewPass(s, todayOf(now), now)
    },
  },
}

/* ---------- as leituras ---------- */

// O RPE na escala do perfil (rpeAs): o número e o rótulo, "RPE 8" ou "RIR 2", como o rpeText do
// Programmes.jsx:33.
function effortView(rpe, effort) {
  if (rpe == null) return { value: null, label: null }
  const r = rpeAs(rpe, effort)
  return { value: r.v, label: `${r.k} ${fmtNum(r.v)}` }
}

// O programa que está andando no today, ou null: a semana de agora, se ela é de descarga, e o chip.
function runningOf(S, today) {
  const st = programmeStatus(S, today)
  if (!st) return null
  const p = st.programme
  return {
    id: p.id, name: programmeName(p), week: st.week, weeks: st.weeks, done: st.done, paused: st.paused, cycle: st.cycle,
    deload: !st.done && p.weeks[st.week - 1]?.deload === true,
    chip: programmeChip(S, today),
  }
}

// O calendário de um programa: os dias (na ordem da semana do perfil, uma rotina por vez, como o
// scheduleSummary do Programmes.jsx:45-50) ou o rodízio (na ordem dele, com os dias de descanso). Uma
// rotina que não existe mais fica de fora.
function scheduleOf(S, p) {
  if (p.sequence) {
    return { kind: 'sequence', routineNames: p.sequence.map(id => (id === REST ? t('Rest day') : routineNameIn(S, id))).filter(n => typeof n === 'string') }
  }
  const names = weekOrder(weekStartOf(S)).flatMap(d => list(p.days?.[d]).map(id => routineNameIn(S, id)))
  return { kind: 'days', routineNames: names.filter(n => typeof n === 'string') }
}

/**
 * A lista dos programas, no instante now: o que está andando (ou null), os do perfil, do mais novo ao
 * mais velho (programmesOf), e os prontos do openGym, com o nome, as semanas e o resumo do
 * Programmes.jsx:145-150.
 */
export function programmes(S, now) {
  const today = todayOf(now)
  return {
    running: runningOf(S, today),
    mine: programmesOf(S).map(p => ({ id: p.id, name: programmeName(p), weeks: p.weeks.length, schedule: scheduleOf(S, p) })),
    starters: starterProgrammeOptions().map(o => {
      const c = starterCopy(o.id)
      return { id: o.id, name: c.name, weeks: o.weeks, summary: `${c.about} ${tn('{0} day a week', '{0} days a week', o.days)}`.trim() }
    }),
  }
}

// Os exercícios a que o programa pode dar um %1RM, como o liftsOf do Programmes.jsx:156-164: os de
// repetições com carga das rotinas dele, um de cada, na ordem das rotinas do perfil. Cada um com o
// item da rotina, que dá o passo da carga.
function liftsOf(S, p) {
  const ids = programmeRoutineIds(S, p)
  const out = new Map()
  for (const r of list(S.routines)) {
    if (!ids.includes(r?.id)) continue
    for (const cfg of list(r.ex)) if (isMap(cfg) && !out.has(cfg.id) && modeOf(cfg) === 'reps' && !isBw(cfg)) out.set(cfg.id, cfg)
  }
  return out
}


/**
 * Um programa, no instante now, ou null para um id que não existe: as semanas, cada uma com a
 * descarga, o esforço na escala do perfil (rpe e effortLabel, pelo rpeAs) e os alvos; o calendário; e o
 * programa andando, quando é este.
 *
 * Os alvos de uma semana: primeiro um por exercício do liftsOf (a chave exId, a que a folha da semana
 * do openGym grava), mesmo sem alvo; depois os outros que a semana tem, na ordem dela (uma chave
 * 'rid:exId', só daquela rotina, ou um exercício que saiu das rotinas). O routineId só vem na chave
 * 'rid:exId', e assim a chave sai do alvo: routineId ? `${routineId}:${exId}` : exId. O aboutWeight é o
 * pctWeight do %1RM na unidade do perfil, com o passo do exercício, ou null sem %1RM ou sem 1RM
 * estimado.
 */
export function programme(S, id, now) {
  const p = programmeById(S, id)
  if (!p) return null
  const effort = effortOf(S)
  const unit = S.unit === 'lb' ? 'lb' : 'kg'
  const lifts = liftsOf(S, p)
  const target = (routineId, exId, own) => {
    const pct = own?.pct ?? null
    const cfg = lifts.get(exId) ?? { id: exId }
    return {
      routineId, routineName: routineId == null ? null : (routineNameIn(S, routineId) ?? null), exId,
      name: nameOf(exId), known: knownEx(exId),
      pct, rpe: effortView(own?.rpe ?? null, effort).value,
      aboutWeight: pct == null ? null : pctWeight(S, exId, pct, { step: weightIncrement(cfg, unit) }),
    }
  }
  const weeks = p.weeks.map((w, i) => {
    const set = w.t || {}
    const targets = [...lifts.keys()].map(exId => target(null, exId, set[exId]))
    for (const [key, own] of Object.entries(set)) {
      if (lifts.has(key)) continue
      const at = key.indexOf(':')
      targets.push(at < 0 ? target(null, key, own) : target(key.slice(0, at), key.slice(at + 1), own))
    }
    const e = effortView(w.rpe ?? null, effort)
    return { n: i + 1, deload: w.deload === true, rpe: e.value, effortLabel: e.label, targets }
  })
  const running = runningOf(S, todayOf(now))
  return { id: p.id, name: programmeName(p), weeks, schedule: scheduleOf(S, p), running: running?.id === p.id ? running : null }
}

/**
 * O rodízio, no instante now: o modo (scheduleModeOf), a sequência como o editor do Plan.jsx:221-227 a
 * mostra (o rodízio inteiro, com os descansos e as repetições, num rodízio com dias de descanso ou
 * rotina repetida, pelo sequenceOf; a passada andando, ou o rodízio guardado, num rodízio simples), se
 * há uma passada andando (queueOf), se ela é de fora (external, de um coach ou de um planner, que o app
 * não escreve), a próxima sessão dela, quantas já foram feitas de quantas (queueView, o "{0} de {1}
 * feitos nesta volta" do Plan.jsx:402), e se ela ainda espera o dia de começar (waiting e startsOn, o
 * "Dia de descanso. O rodízio volta em {0}." do Plan.jsx:402). Sem passada, external e waiting são
 * false e startsOn é null.
 */
export function rotation(S, now) {
  const today = todayOf(now)
  const liveQ = queueOf(S)
  const full = sequenceOf(S)
  const own = !liveQ || (isMap(S.rotation) && liveQ.rotationId === S.rotation.id)
  const looped = own && full.length > 0 && !isSimpleSequence(full)
  const ids = looped ? full : liveQ?.ids ?? rotationIds(S)
  const view = liveQ ? queueView(S, today) : null
  const next = view?.items.find(x => x.state === 'next') ?? null
  return {
    mode: scheduleModeOf(S),
    sequence: ids.map(id => (id === REST
      ? { kind: 'rest', id: REST, name: t('Rest day') }
      : { kind: 'routine', id, name: routineNameIn(S, id) ?? id })),
    running: !!liveQ,
    external: !own,
    next: next ? { id: next.id, name: next.name } : null,
    done: view ? view.items.filter(x => x.state === 'done').length : 0,
    total: view ? view.items.length : 0,
    waiting: view?.waiting === true,
    startsOn: view ? view.startsOn : null,
  }
}
