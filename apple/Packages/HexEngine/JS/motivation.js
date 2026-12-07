// Os desafios do mês, os módulos, o lembrete do treino, o empurrão e o status da academia no documento
// aberto (Task 2 do plano da fase 5C), e as leituras que o Início e os Ajustes pedem (escolhas 4, 6 e 7
// do plano). As regras são as do openGym 1.4.6, como estão: lib/challenges.js (os três desafios do mês,
// o que conta, o que fica guardado e a estante), lib/modules.js (as partes do app que a pessoa liga e
// desliga, e os presets), lib/nudge.js (o empurrão: o dia perdido, a hora e o silêncio depois de três
// dias perdidos seguidos) e lib/day-notes.js (o dia com nota, que fica de fora). Aqui ficam a
// conferência do que o Swift mandou, o caminho até elas e o que cada tela lê. As ações entram no mapa
// ACTIONS do actions.js (MOTIVATION_ACTIONS) e passam pelo mesmo apply: o rascunho do draftOf, a mudança
// e o carimbo do stampChange, como o update() do store/useStore.js; nada mudou, o mesmo documento e
// changed: false.
//
// O agora vem do Swift, em ms, e nada aqui lê o relógio. As funções do openGym que leem o relógio quando
// falta o argumento recebem o now sempre: o monthKeyOf (o mês de new Date() por padrão), o savePicks e o
// markDone (o at dos desafios guardados, Date.now() por padrão) e o statusOf copiado abaixo (o hoje de
// new Date() por padrão). O nudgeFor não lê o relógio: ele pergunta cada dia "como se fosse hoje", com o
// effectiveRoutineIds(S, iso, iso). O que se lê do ambiente, e não do relógio, é o fuso do aparelho: as
// datas locais, como em todo o motor, e o tz que o reminder.set grava (o localTZ do openGym).
//
// Três arquivos do openGym não entram no motor, porque importam o React ou o Capacitor, e as partes
// deles que as leituras usam estão copiadas aqui, com as linhas citadas em cada cópia:
//   - lib/challenge-copy.js:7-49 (o título, a conta e o mês dos desafios), que importa o i18n.js e, por
//     ele, o React; aqui com o t, o tn e o dateLocale do i18n-core.js, que o i18n.js só reexporta;
//   - lib/mobile.js:159-192 e 201-231 (buildReminderNotifications e buildNudgeNotifications, as
//     notificações do lembrete e do empurrão), que lê o import.meta.env do Vite e chama o Capacitor;
//   - lib/gym-reminder.js:102-134 (statusOf e leftCopy, o que o lembrete de academia precisa saber do
//     perfil), que importa o mobile.js e o api.js; as duas preferências que o leftCopy lê do
//     localStorage (o "aviso ao sair" e os minutos de tolerância, lib/forgotten-workout.js) chegam do
//     Swift, que as guarda no aparelho.
// O motivation.test.mjs carrega os três arquivos do openGym no Node e compara as saídas com as daqui.
// Duas partes do lib/challenges.js estão copiadas também, mas pelo tempo: o levelOf e o monthChallenges
// (levelFrom e monthOf, abaixo), para contar os fatos dos meses numa passada só.
//
// Cada ação reproduz uma linha das telas do openGym (frontend/src):
//   challenges.sync   components/Challenges.jsx:61-80 (o efeito do ChallengesCard: guarda os três do
//                     mês na primeira vez que aparecem, pelo savePicks, e marca os feitos novos, pelo
//                     markDone com o newlyDone; os do mês passado feitos na última noite contam também,
//                     quietos). Só onde o cartão aparece (Challenges.jsx:55): com os desafios ligados
//                     (challengesOn), o mês não escondido (hiddenFor) e algum treino no histórico. O mês
//                     vem do Swift, o da leitura, e não pode passar do mês do now.
//   challenges.hide   components/Challenges.jsx:95 (o ×, "Ocultar até o próximo mês": challengesHidden)
//   module.set        views/Modules.jsx:90-93 (o flip de um módulo, pelo setModule; a pergunta antes de
//                     desligar um módulo conectado é da tela); um id fora do MODULES é TypeError
//   module.preset     views/Modules.jsx:84-89 (o pickPreset, pelo applyPreset; o "custom" e o preset que
//                     já vale não mudam nada); um preset fora do PRESETS é TypeError
//   reminder.set      views/Settings.jsx:1753 (o setReminder do MobileReminderCard: o reminder de antes,
//                     ou o do DEF, com a mudança por cima e o tz do aparelho), com os campos das linhas
//                     1754-1760 (a chave), 1770-1771 (a hora) e 1806-1813 (o empurrão e o tom). Aqui os
//                     quatro vão juntos; a permissão de notificação que a chave pede é do Swift.
import {
  monthKeyOf, shiftMonth, pickChallenges, savePicks, markDone, progressOf, newlyDone, isGold, LOOKBACK,
  shelfOf, challengesOn, hiddenFor, cleanChallenges, storedMonth, factsFor, challengeOf, isMonthKey,
} from '../../../../frontend/src/lib/challenges.js'
import { MODULES, MODULE, GROUPS, PRESETS, PRESET, isOn, presetOf, applyPreset, setModule } from '../../../../frontend/src/lib/modules.js'
import { nudgeFor, nudgeMinute, toneOf, lineIndex, NUDGE_TONES, NUDGE_COPY } from '../../../../frontend/src/lib/nudge.js'
import { excusedOn } from '../../../../frontend/src/lib/day-notes.js'
import { effectiveRoutineIds, workoutDay } from '../../../../frontend/src/lib/history.js'
import { queueOf } from '../../../../frontend/src/lib/queue.js'
import { fmtNum, isoOf, localTZ } from '../../../../frontend/src/lib/format.js'
import { DEF } from '../../../../frontend/src/lib/state-core.js'
import { LB_KG } from '../../../../frontend/src/lib/units.js'
import { t, tn, dateLocale } from '../../../../frontend/src/lib/i18n-core.js'

const isMap = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const list = v => (Array.isArray(v) ? v : [])

// O erro de uma ação ou de uma leitura inválida, sempre um TypeError com o tipo, como no actions.js.
function fail(type, why) {
  throw new TypeError(`HexEngine: ${type}: ${why}`)
}
function need(ok, type, why) {
  if (!ok) fail(type, why)
}
const bool = (a, key) => {
  need(typeof a[key] === 'boolean', a.type, `${key} precisa ser true ou false`)
  return a[key]
}
const text = (a, key) => {
  need(typeof a[key] === 'string', a.type, `${key} precisa ser texto`)
  return a[key]
}

// O mês local do instante now ('2026-11'), o key que as funções do challenges.js recebem.
const monthOfNow = now => monthKeyOf(new Date(now))

// O mês de uma ação dos desafios: um 'AAAA-MM' de verdade, até o mês do now.
function monthIn(a, now) {
  const key = text(a, 'month')
  need(isMonthKey(key), a.type, `month ${JSON.stringify(key)} não é um mês AAAA-MM`)
  need(key <= monthOfNow(now), a.type, `month ${key} é depois do mês de agora`)
  return key
}

// A hora do lembrete, 'HH:MM' de 00:00 a 23:59, como o <input type="time"> do openGym entrega.
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/* ---------- as palavras dos desafios, do challenge-copy.js do openGym ---------- */

// Cópia de lib/challenge-copy.js:7-12: o volume na unidade do perfil, em toneladas no kg e em libras
// no lb, e uma meta escolhida na outra unidade convertida para a tela.
const volIn = (n, from, unit) => (from === unit ? n : unit === 'lb' ? n / LB_KG : n * LB_KG)
const tonnes = kg => fmtNum(Math.round(kg / 100) / 10) + ' t'
const pounds = lb => (lb >= 10000 ? fmtNum(Math.round(lb / 100) / 10) + 'k' : fmtNum(Math.round(lb))) + ' lb'
const volText = (n, from, unit) => (unit === 'lb' ? pounds(volIn(n, from || 'kg', 'lb')) : tonnes(volIn(n, from || 'kg', 'kg')))

/** Cópia de lib/challenge-copy.js:14-30: o desafio como meta, "14 treinos neste mês". */
export function challengeTitle(p, unit = 'kg') {
  const n = p.n
  switch (p.id) {
    case 'workouts': return tn('{0} workout this month', '{0} workouts this month', n)
    case 'weeks': return t('Train every week this month')
    case 'volume': return t('Lift {0} this month', volText(n, p.u, unit))
    case 'prs': return tn('Hit {0} new PR', 'Hit {0} new PRs', n)
    case 'pullups': return tn('{0} pull-up this month', '{0} pull-ups this month', n)
    case 'pushups': return tn('{0} push-up this month', '{0} push-ups this month', n)
    case 'cardio': return tn('{0} minute of cardio', '{0} minutes of cardio', n)
    case 'newex': return tn('Try {0} exercise you have never done', 'Try {0} exercises you have never done', n)
    case 'muscles': return t('Every muscle group at least once')
    case 'weighins': return tn('Log your weight on {0} day', 'Log your weight on {0} days', n)
    default: return t('Challenges')
  }
}

/** Cópia de lib/challenge-copy.js:32-43: quanto falta, "7 / 14", ou "32,4 / 50 t" no volume. */
export function challengeCount(p, unit = 'kg') {
  if (p.id === 'volume') {
    const have = unit === 'lb' ? (p.u === 'lb' ? p.have : p.have / LB_KG) : (p.u === 'lb' ? p.have * LB_KG : p.have)
    const goal = volIn(p.n, p.u || 'kg', unit)
    const num = unit === 'lb'
      ? (goal >= 10000 ? fmtNum(Math.floor(have / 100) / 10) + 'k' : fmtNum(Math.floor(have)))
      : fmtNum(Math.floor(have / 100) / 10)
    return `${num} / ${volText(p.n, p.u, unit)}`
  }
  return `${fmtNum(Math.min(Math.floor(p.have), 99999))} / ${fmtNum(p.n)}`
}

/** Cópia de lib/challenge-copy.js:45-49: "novembro de 2026", no idioma do motor. */
export function monthLabel(key, { short = false } = {}) {
  const [y, m] = key.split('-').map(Number)
  try { return new Date(y, m - 1, 15).toLocaleDateString(dateLocale(), short ? { month: 'short', year: 'numeric' } : { month: 'long', year: 'numeric' }) } catch { return key }
}

/* ---------- as ações ---------- */

// Se o cartão dos desafios aparece no mês key, como o on do ChallengesCard (Challenges.jsx:55).
const cardShown = (S, key) => challengesOn(S) && !hiddenFor(S, key) && list(S.workouts).length > 0

// Os fatos de cada mês (factsFor) custam uma passada pela lista inteira dos treinos, por causa do
// primeiro dia de cada exercício (o firstSeen do desafio newex), e o openGym os conta duas vezes para os
// desafios de um mês ainda não guardado: o levelOf, dentro do pickChallenges, conta os LOOKBACK meses
// de antes, e o progressOf conta o mês. Com o histórico grande, cada passada é perto de metade da
// leitura (engine-load.mjs). Aqui a passada é uma só, com o mês e os LOOKBACK de antes juntos: o fato de
// um mês não depende dos outros meses pedidos (factsFor, challenges.js:171-192), e o progressOf recebe
// o dele pelo terceiro argumento, que o openGym deixa aberto para isso (challenges.js:405-407).

// challenges.js:45, a média de semanas de um mês (365,25 / 12 / 7), que o levelOf usa e não exporta.
const WEEKS_PER_MONTH = 4.348

/**
 * Cópia de lib/challenges.js:201-231 (levelOf), com os fatos já contados (facts, com os LOOKBACK meses
 * antes de key) no lugar do factsFor que ela chama: como a pessoa costuma treinar, a média dos meses de
 * antes contados a partir do primeiro mês com treino. O motivation.test.mjs confere que dá o mesmo que o
 * levelOf.
 */
export function levelFrom(S, key, facts) {
  let first = null
  for (const w of Array.isArray(S?.workouts) ? S.workouts : []) {
    const day = w && workoutDay(w)
    if (day && (!first || day < first)) first = day
  }
  const firstMonth = first ? first.slice(0, 7) : null
  const keys = []
  for (let i = 1; i <= LOOKBACK; i++) {
    const k = shiftMonth(key, -i)
    if (firstMonth && k >= firstMonth) keys.push(k)
  }
  const base = { fresh: !keys.length, months: keys.length, workouts: 0, perWeek: 0, weekRate: 0, volumeKg: 0, prs: 0, pullups: 0, pushups: 0, cardioMin: 0, weighDays: 0, groups: 0 }
  if (!keys.length) return base
  const avg = f => keys.reduce((n, k) => n + f(facts[k]), 0) / keys.length
  const workouts = avg(f => f.workouts)
  return {
    ...base,
    workouts,
    perWeek: workouts / WEEKS_PER_MONTH,
    weekRate: avg(f => (f.weeks ? f.weeksTrained / f.weeks : 0)),
    volumeKg: avg(f => f.volumeKg),
    prs: avg(f => f.prs),
    pullups: avg(f => f.pullups),
    pushups: avg(f => f.pushups),
    cardioMin: avg(f => f.cardioMin),
    weighDays: avg(f => f.weighDays),
    groups: avg(f => f.groups),
  }
}

// Os desafios do mês key, como o monthChallenges (challenges.js:373-377: os guardados, ou os do
// pickChallenges ainda não guardados), e os fatos do mês e dos LOOKBACK meses antes dele, contados numa
// passada só. O pickChallenges recebe o nível pelo terceiro argumento, o L.
function monthOf(S, key) {
  const keys = [key]
  for (let i = 1; i <= LOOKBACK; i++) keys.push(shiftMonth(key, -i))
  const facts = factsFor(S, keys)
  const m = storedMonth(S, key)
  const month = m && m.picked.length
    ? { key, picked: m.picked, done: m.done, stored: true }
    : { key, picked: pickChallenges(S, key, levelFrom(S, key, facts)), done: m ? m.done : [], stored: false }
  return { month, facts }
}

// Cada ação: o run muda o rascunho s e devolve o result; o prev é o documento de antes, que só se lê,
// e o now é o instante da ação em ms.
export const MOTIVATION_ACTIONS = {
  'challenges.sync': {
    run(s, a, prev, now) {
      const key = monthIn(a, now)
      if (!cardShown(prev, key)) return
      const { month, facts } = monthOf(prev, key)
      const fresh = newlyDone(month, progressOf(prev, month, facts[key]))
      if (fresh.length) markDone(s, key, fresh, month.picked, now)
      else if (!month.stored) savePicks(s, key, month.picked, now)
      const before = shiftMonth(key, -1)
      const pm = storedMonth(prev, before)
      if (pm && pm.picked.length && !isGold(pm)) {
        const m = { key: before, picked: pm.picked, done: pm.done }
        const late = newlyDone(m, progressOf(prev, m, facts[before]))
        if (late.length) markDone(s, before, late, pm.picked, now)
      }
    },
  },
  'challenges.hide': {
    run(s, a, prev, now) {
      s.challengesHidden = monthIn(a, now)
    },
  },
  'module.set': {
    run(s, a) {
      const id = text(a, 'id')
      need(Object.hasOwn(MODULE, id), a.type, `não existe o módulo ${id}`)
      setModule(s, id, bool(a, 'on'))
    },
  },
  'module.preset': {
    run(s, a, prev) {
      const id = text(a, 'preset')
      if (id === 'custom' || id === presetOf(prev)) return
      need(Object.hasOwn(PRESET, id), a.type, `não existe o preset ${id}`)
      applyPreset(s, id)
    },
  },
  'reminder.set': {
    run(s, a) {
      const on = bool(a, 'on')
      const time = text(a, 'time')
      need(TIME.test(time), a.type, `time ${JSON.stringify(time)} não é uma hora HH:MM`)
      const nudge = bool(a, 'nudge')
      const tone = text(a, 'tone')
      need(NUDGE_TONES.includes(tone), a.type, `tone precisa ser ${NUDGE_TONES.join(', ')}, e veio ${tone}`)
      s.reminder = { ...(s.reminder || DEF.reminder), on, time, nudge, tone, tz: localTZ() }
    },
  },
}

/* ---------- as leituras ---------- */

/**
 * Os desafios do mês local do instante now: o mês, se os desafios estão ligados (challengesOn: o ajuste
 * e o módulo Motivação), se o mês está escondido (hiddenFor), se o cartão aparece (shown: os dois e
 * algum treino no histórico, como o ChallengesCard), os três desafios, se o mês é de ouro (os três
 * feitos) e os que acabaram de ser feitos e ainda não estão guardados (newlyDone).
 *
 * Cada desafio: o id, o ícone e o tipo do CHALLENGES (habit, effort ou explore; null num desafio que
 * este openGym não conhece, de uma versão mais nova), o título e a conta do challenge-copy.js na
 * unidade do perfil, a meta (n), quanto já foi (have), a fração (pct, 1 num feito), se está feito (a
 * meta alcançada, ou guardado como feito) e se é conhecido. É leitura: um mês sem os desafios guardados
 * devolve os do pickChallenges, sem gravar; o challenges.sync grava.
 */
export function challenges(S, now) {
  const key = monthOfNow(now)
  const { month, facts } = monthOf(S, key)
  const progress = progressOf(S, month, facts[key])
  const unit = S.unit === 'lb' ? 'lb' : 'kg'
  const on = challengesOn(S)
  const hidden = hiddenFor(S, key)
  return {
    month: key, on, hidden, shown: on && !hidden && list(S.workouts).length > 0,
    items: progress.map(p => ({
      id: p.id, icon: p.icon, kind: challengeOf(p.id)?.kind ?? null,
      title: challengeTitle(p, unit), count: challengeCount(p, unit),
      n: p.n, have: p.have, pct: p.pct, done: p.done, known: p.known,
    })),
    gold: progress.length > 0 && progress.every(p => p.done),
    newlyDone: newlyDone(month, progress),
  }
}

/**
 * A estante das medalhas (shelfOf): cada mês com algum desafio feito, do mais novo para o mais velho,
 * com o mês por extenso no idioma do motor (monthLabel), os ids dos feitos, quantos desafios o mês teve
 * e se foi de ouro.
 */
export function medals(S) {
  const all = cleanChallenges(S.challenges) || {}
  return shelfOf(S).map(m => ({ month: m.key, label: monthLabel(m.key), done: all[m.key].done, total: m.total, gold: m.gold }))
}

/**
 * Os módulos como a tela do openGym os mostra (views/Modules.jsx): o preset de agora (training, body,
 * all, ou custom numa mistura), os três grupos com os módulos de cada um na ordem do MODULES, cada um
 * com o título, a frase e se está ligado (isOn: um módulo sem escolha está ligado), e os três presets.
 * Os textos são os do modules.js pelo t, as mesmas chaves do modules-copy.js do openGym.
 */
export function modules(S) {
  return {
    preset: presetOf(S),
    groups: GROUPS.map(g => ({
      id: g.id, title: t(g.title),
      modules: MODULES.filter(m => m.group === g.id).map(m => ({ id: m.id, title: t(m.title), desc: t(m.desc), on: isOn(S, m.id) })),
    })),
    presets: PRESETS.map(p => ({ id: p.id, title: t(p.title), desc: t(p.desc) })),
  }
}

// O documento que o effectiveRoutineIds e o nudgeFor leem numa agenda que começa no dia first, só com os
// treinos que podem mudar a resposta deles. Os dois varrem a lista inteira dos treinos várias vezes por
// dia perguntado (o nudgeFor volta até 14 dias, e cada dia pergunta ao effectiveRoutineIds), e com o
// histórico grande a agenda de 14 dias passava de 100 ms no jsc sem JIT (engine-load.mjs). Os treinos
// que eles leem, no openGym 1.4.6, para um dia iso da agenda (iso a partir do first):
//   - lib/nudge.js:102-113: a volta para trás, do dia antes do iso até 14 dias antes dele
//     (NUDGE_LOOKBACK_DAYS), e o dia mais velho da volta do first é o first menos 14; o last, o d mais
//     recente antes do iso, só encurta a volta;
//   - lib/nudge.js:79 e 89-95 (missed, de cada dia d da volta): o treino no d, e no dia da passada
//     (queueLiveOn) o treino no dia antes do d, até o first menos 15;
//   - lib/queue.js:158-166 (pinState, pelo effectiveRoutineIds do d, com o dayPlan do d numa sessão da
//     passada já feita): os treinos com o d a partir do começo da semana do d, até 6 dias antes dele, e
//     para o first menos 14 isso vai até o first menos 20 (o d num sábado, com a semana começando no
//     domingo);
//   - lib/queue.js:95-98 (countsFor, pelo isDone do queueRemaining e do pinState): os treinos com o start
//     a partir do since da passada, ou com o d a partir do startsOn dela.
// O mínimo é então de 20 dias antes do first: 14 da volta e até 6 da semana. Ficam os treinos com o d a
// partir de 22 dias antes do first, 2 de folga (ou a partir do startsOn da passada, o que vier antes), e
// os com o start a partir do since dela. Um treino mais velho que o corte só mudaria o last, para um dia
// antes da volta, que então anda os 14 dias do mesmo jeito. O motivation.test.mjs confere a agenda
// inteira contra a do mobile.js do openGym com o documento inteiro: o histórico grande do
// engine-load.mjs (teste 11) e dois casos na fronteira, o treino no first menos 15 (teste 12) e o do
// pinState no first menos 20 (teste 13), que um corte de 19 dias ou menos derruba.
function recentFor(S, first) {
  const at = new Date(first + 'T12:00:00')
  at.setDate(at.getDate() - 22)
  const q = queueOf(S)
  const cut = q && q.startsOn < isoOf(at) ? q.startsOn : isoOf(at)
  const since = q && q.since > 0 ? q.since : Infinity
  const workouts = list(S.workouts).filter(w => w && (String(w.d || '') >= cut || (w.start ?? 0) >= since))
  return { ...S, workouts }
}

// O nome do que um dia tem, como as duas notificações do mobile.js montam: as rotinas, até duas, com
// " + ", ou "3 rotinas".
const labelOf = (names, count) => (names.length && names.length <= 2 ? names.join(' + ') : tn('{0} routine', '{0} routines', count))

/**
 * As notificações do lembrete e do empurrão dos próximos days dias (de 1 a 31), a partir do dia local
 * do instante now, do S.reminder: o lembrete, o empurrão e o tom como estão, e cada notificação com o
 * dia, o tipo, o instante em ms no fuso do aparelho, o título, o texto e as rotinas do dia. Em ordem de
 * dia, e num dia o lembrete antes do empurrão (o nudgeMinute é pelo menos duas horas depois dele).
 *
 * As duas são as do lib/mobile.js do openGym, copiadas com o now (o new Date() do padrão de lá):
 *   - o lembrete (buildReminderNotifications, mobile.js:159-192): com o lembrete ligado, na hora dele,
 *     em cada dia com rotina planejada (o effectiveRoutineIds com o dia como hoje), menos o dia já
 *     treinado, o dia com nota (excusedOn) e a hora que já passou;
 *   - o empurrão (buildNudgeNotifications, mobile.js:201-231): com o lembrete e o empurrão ligados e um
 *     nudgeMinute (até 21:30), no dia que o nudgeFor dá como perdido (sem o dia com nota, e calado depois
 *     de três dias perdidos seguidos), com o título e a frase do tom (lineIndex), menos o hoje com um
 *     treino em andamento e a hora que já passou.
 * O openGym agenda o lembrete por 60 dias e o empurrão por 7; aqui os dois vão pelos mesmos days dias,
 * os 14 da escolha 7 do plano, que o app refaz a cada mudança do documento. Os dias andam pelo meio-dia
 * local, como no mobile.js: a troca de horário de verão não pula nem repete dia.
 */
export function reminderPlan(S, now, days) {
  need(Number.isInteger(days) && days >= 1 && days <= 31, 'reminderPlan', `days ${days} fora de 1 a 31`)
  const r = isMap(S.reminder) ? S.reminder : {}
  const reminder = { on: !!r.on, time: r.time || '08:00', nudge: !!r.nudge, tone: toneOf(r) }
  const slots = []
  if (!r.on) return { reminder, slots }
  const at = new Date(now)
  const routines = list(S.routines)
  const nameOf = id => routines.find(x => x?.id === id)?.name
  // mobile.js:162-164: o documento com as listas que o effectiveRoutineIds lê.
  const completed = new Set(list(S.workouts).map(w => w?.d))
  const state = { ...S, routines, week: S.week || {}, dayPlan: S.dayPlan || {} }
  const [hour, minute] = (r.time || '08:00').split(':').map(Number)
  const remind = Number.isInteger(hour) && Number.isInteger(minute)
  const nudgeAt = r.nudge ? nudgeMinute(r.time || '08:00') : null
  const copy = NUDGE_COPY[toneOf(r)]
  const date = new Date(at.getFullYear(), at.getMonth(), at.getDate(), 12)
  const recent = recentFor(state, isoOf(date))
  for (let offset = 0; offset < days; offset++) {
    const day = new Date(date)
    day.setDate(date.getDate() + offset)
    const iso = isoOf(day)
    // mobile.js:173-190, o lembrete.
    if (remind && !completed.has(iso) && !excusedOn(S, iso)) {
      const ids = effectiveRoutineIds(recent, iso, iso).filter(id => routines.some(x => x?.id === id))
      const when = new Date(day)
      when.setHours(hour, minute, 0, 0)
      if (ids.length && when > at) {
        slots.push({
          day: iso, kind: 'reminder', at: when.getTime(),
          title: t('Workout day'), body: t('{0} is on the plan today. Let’s go!', labelOf(ids.map(nameOf), ids.length)),
          routineIds: ids,
        })
      }
    }
    // mobile.js:214-229, o empurrão: um treino na tela agora é o de hoje sendo feito, não um dia perdido.
    if (nudgeAt == null || (offset === 0 && S.active)) continue
    const ids = nudgeFor(recent, iso)
    if (!ids) continue
    const when = new Date(day)
    when.setHours(Math.floor(nudgeAt / 60), nudgeAt % 60, 0, 0)
    if (when <= at) continue
    slots.push({
      day: iso, kind: 'nudge', at: when.getTime(),
      title: t(copy.title), body: t(copy.lines[lineIndex(iso, copy.lines.length)], labelOf(ids.map(nameOf).filter(Boolean), ids.length)),
      routineIds: ids,
    })
  }
  return { reminder, slots }
}

/**
 * O que o lembrete de academia precisa saber do perfil no instante now, o statusOf do openGym
 * (lib/gym-reminder.js:102-122) com o leftCopy (124-134), copiados: o último dia treinado, o hoje com
 * nota (o dia em que o lembrete fica quieto), o começo do treino em andamento (0 sem um, ou num treino
 * que edita outro ou registra um passado) e os textos das duas notificações, no idioma do motor. O
 * leaveGym (o "aviso ao sair") e o graceMin (os minutos até o treino terminar sozinho) são preferências
 * do aparelho, que o Swift guarda e passa; sem o leaveGym escolhido, o openGym o liga (prefs.leaveGym !==
 * false). Ficam de fora o channel e o scan do statusOf, que são do Android.
 */
export function gymStatus(S, now, leaveGym, graceMin) {
  need(leaveGym === null || typeof leaveGym === 'boolean', 'gymStatus', 'leaveGym precisa ser true, false ou null')
  need(Number.isInteger(graceMin) && graceMin > 0, 'gymStatus', `graceMin ${graceMin} precisa ser um número inteiro maior que zero`)
  let trainedOn = ''
  for (const w of S?.workouts || []) if (typeof w?.d === 'string' && w.d > trainedOn) trainedOn = w.d
  const today = isoOf(new Date(now))
  const a = S?.active
  const activeSince = a && !a.editingWorkoutId && !a.backfill && Number(a.start) > 0 ? Number(a.start) : 0
  return {
    trainedOn,
    quietOn: S && excusedOn(S, today) ? today : '',
    activeSince,
    title: t('Gym spotted'),
    body: t('Ready for your workout? 💪'),
    leaveGym: leaveGym !== false,
    leftTitle: t('Looks like you left the gym'),
    leftBody: t('Finish the workout now? Otherwise it ends by itself in {0} minutes.', graceMin),
    leftFinish: t('Finish now'),
    leftKeep: t('Keep going'),
  }
}

