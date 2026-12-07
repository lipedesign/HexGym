// O peso do corpo no documento aberto: as pesagens do dia, a meta e o ritmo semanal (Task 1 do plano
// da frente B da fase 5, escolhas 4 e 13). As regras são as do lib do openGym 1.4.6: as várias
// pesagens de um dia e o valor do dia (weigh-ins.js), as semanas, o ritmo e o corredor
// (bodyweight.js), a pesagem longe da última (weigh-in-check.js) e os módulos do perfil (modules.js).
// O que o openGym ainda conta dentro das telas (o card de peso do views/Stats.jsx, o cartão do
// views/Home.jsx e a folha BwSheet do sheets.jsx) vai copiado aqui, com a fonte no comentário. As
// ações que mudam as pesagens ficam no actions.js; aqui só ficam as leituras, e o runtime.js passa o
// documento aberto e troca o JSON com o Swift.
import { DEFAULT_TIME, allReadings, dailyModeOf, defaultTimeFor, readingsOf, timeOf } from '../../../../frontend/src/lib/weigh-ins.js'
import { weighInOff } from '../../../../frontend/src/lib/weigh-in-check.js'
import { rateCorridor, rateStatus, weeklyWeights, weighInAt, weightRate } from '../../../../frontend/src/lib/bodyweight.js'
import { fmtNum, isoOf, weekStartOf } from '../../../../frontend/src/lib/format.js'
import { isOn } from '../../../../frontend/src/lib/modules.js'
import { t } from '../../../../frontend/src/lib/i18n-core.js'

const DAY = 86400000
const isMap = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const list = v => (Array.isArray(v) ? v : [])

export const unitOf = S => (S?.unit === 'lb' ? 'lb' : 'kg')

// O maior peso do corpo que se digita, na unidade do perfil: o bwMax do sheets.jsx (linha 370), que o
// BwSheet e o GoalSheet conferem antes de gravar.
export const bwMax = unit => (unit === 'lb' ? 1500 : 700)

// O dia local de um instante em ms, como o todayISO do openGym lê o de agora.
export const dayOfMs = now => isoOf(new Date(now))

// Uma data "AAAA-MM-DD" que existe no calendário (sem 30 de fevereiro).
export function validDay(d) {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false
  const [y, m, day] = d.split('-').map(Number)
  const x = new Date(y, m - 1, day, 12)
  return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === day
}

// Os dias de pesagem que dão para ler, na ordem dos dias. O documento guarda assim (o sortDays do
// weigh-ins.js), mas um documento de outro aparelho pode chegar fora de ordem ou estragado.
function daysOf(S) {
  return list(S?.bodyweight).filter(b => isMap(b) && typeof b.d === 'string' && Number(b.w) > 0)
    .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))
}

// A última pesagem, o lastBW do lib/history.js sobre os dias que dão para ler.
const lastOf = days => days[days.length - 1] ?? null

// Uma leitura do dia para o Swift: o id, a hora ("HH:MM" ou null), o peso e a origem (null quando foi
// digitada).
const readingOut = r => ({ id: String(r.id), at: r.at ?? null, w: Number(r.w), src: typeof r.src === 'string' ? r.src : null })

const dayOut = b => ({ d: b.d, w: Number(b.w), readings: readingsOf(b).map(readingOut) })

// A meta de ritmo como o RateGoalSheet grava (components/WeightRate.jsx), ou null quando o
// rateCorridor não a aceita.
function rateGoalOf(S) {
  const g = S?.rateGoal
  if (!rateCorridor(g)) return null
  return { dir: g.dir, by: g.by === 'w' ? 'w' : '%', lo: Math.abs(Number(g.lo) || 0), hi: Math.abs(Number(g.hi) || 0) }
}

// A meta de peso guardada, um número maior que zero, ou null.
const goalOf = S => (typeof S?.targetW === 'number' && Number.isFinite(S.targetW) && S.targetW > 0 ? S.targetW : null)

/**
 * O resumo do peso para o Progresso e o Início. `range` em dias, 0 para tudo; `now` em ms.
 */
export function bodyweight(S, { range = 0, now } = {}) {
  const unit = unitOf(S)
  const days = daysOf(S)
  const last = lastOf(days)

  // Os pontos do gráfico e a diferença de 30 dias, como o card de peso do views/Stats.jsx (linhas 625
  // a 628, o bwPts, o bw30 e o bwDelta30): um ponto por dia, no instante do weighInAt.
  const points = days.filter(b => range === 0 || weighInAt(b) > now - range * DAY).map(b => ({ t: weighInAt(b), d: b.d, y: Number(b.w) }))
  const bw30 = days.filter(b => weighInAt(b) > now - 30 * DAY)
  const delta30 = bw30.length > 1 ? Number(bw30[bw30.length - 1].w) - Number(bw30[0].w) : null

  // As semanas da lista "Todas as pesagens" (weeklyWeights), com o weekStart do perfil, e dentro de
  // cada dia as pesagens com a hora (readingsOf).
  const weeks = weeklyWeights(days, weekStartOf(S)).map(w => ({
    key: w.key, avg: w.avg, n: w.n, delta: w.delta, days: w.entries.map(dayOut),
  }))

  // A meta do cartão de peso do views/Home.jsx (linhas 305 a 311): alcançada a menos de 0,05, senão
  // quanto falta ganhar ou perder.
  const goal = goalOf(S)
  let goalText = null
  if (goal != null && last) {
    const by = Math.abs(goal - Number(last.w))
    goalText = { kind: by < 0.05 ? 'reached' : goal > Number(last.w) ? 'gain' : 'lose', by }
  }

  // O ritmo semanal e o lugar dele no corredor da meta (o WeightRate de components/WeightRate.jsx).
  const r = weightRate(days, { now })
  const c = rateCorridor(S?.rateGoal)

  return {
    unit,
    max: bwMax(unit),
    daily: dailyModeOf(S),
    latest: last ? { d: last.d, w: Number(last.w), t: weighInAt(last) } : null,
    delta30,
    points,
    weeks,
    goal,
    goalText,
    rate: {
      enough: r.enough, n: r.n,
      perWeek: r.enough ? r.perWeek : null, pct: r.enough ? r.pct : null,
      status: rateStatus(r, S?.rateGoal),
    },
    rateGoal: rateGoalOf(S),
    corridor: c ? { lo: c.min, hi: c.max } : null,
    // O cartão do peso no Início aparece com o módulo ligado, mesmo sem pesagem (o estado vazio do
    // views/Home.jsx).
    homeCard: isOn(S, 'body'),
  }
}

/**
 * O começo da folha de pesar no dia `d`, como o BwSheet do sheets.jsx (linhas 407 a 420): a hora
 * padrão (defaultTimeFor, que num dia passado com pesagem dá a hora da primeira), as três últimas
 * pesagens (o recent) e o valor inicial, o da última pesagem, ou 70.
 */
export function weighInForm(S, { d, now } = {}) {
  if (!validDay(d)) throw new TypeError(`HexEngine: weighInForm: o dia ${JSON.stringify(d)} não é uma data`)
  const days = daysOf(S)
  const last = lastOf(days)
  return {
    d,
    at: defaultTimeFor(S, d, dayOfMs(now), now),
    last3: allReadings(days).reverse().slice(0, 3).map(r => ({ d: r.d, at: r.at ?? null, w: Number(r.w) })),
    start: last ? Number(last.w) : 70,
  }
}

// Se o "Começar treino" abre a folha da pesagem: a condição do startFlow do sheets.jsx (linha 4092).
export const weighInBeforeWorkout = S => S?.weighIn !== false && isOn(S, 'body')

/**
 * Se o peso `w` está mais de 15 % longe da última pesagem (weighInOff), com o texto que o BwSheet
 * mostra no "Está certo?" (sheets.jsx, linhas 436 a 440). Sem pesagem antes, não há com o que
 * comparar.
 */
export function weighInCheck(S, { w } = {}) {
  const last = lastOf(daysOf(S))
  const lastW = last ? Number(last.w) : null
  // Arredondado a 0,1 antes de comparar, como o BwSheet (sheets.jsx, linha 420): o que se compara é o
  // que o weighIn.add grava.
  const n = Math.round(Number(w) * 10) / 10
  const off = lastW != null && weighInOff(n, lastW)
  const unit = unitOf(S)
  const kg = x => fmtNum(x) + ' ' + unit
  return { off, last: lastW, text: off ? t('{0} is more than 15% off your last weigh-in, {1}.', kg(n), kg(lastW)) : null }
}

// A hora de uma pesagem editada sem hora, como o salvar do BwSheet (sheets.jsx, linha 425): agora
// para hoje, 08:00 para outro dia.
export const editTimeFor = (d, now) => (d === dayOfMs(now) ? timeOf(now) : DEFAULT_TIME)
