// Os casos de contrato do motor (seção 8.2 do design doc e Foco da revisão 5 do plano da fase 0):
// chamadas a funções de frontend/src/lib cuja resposta depende só dos argumentos e do fuso. O
// scripts/hexgym/record-engine-cases.mjs roda cada caso no Node, num processo por fuso de
// TIME_ZONES, e grava o que o código do openGym respondeu; o RecordedCasesTests.swift roda os
// mesmos casos no JavaScriptCore, pelo script do motor, e confere que a resposta é a mesma.
//
// Cada caso é { name, fn, args, ignore? }. O fn é "<caminho do módulo>#<export>", o nome que o call
// do motor recebe (apple/Packages/HexEngine/JS/runtime.js); o args é a lista dos argumentos, com
// datas e undefined, que o gravador passa pelo encodeValue; e o ignore lista os caminhos da
// resposta ({ returned, args }) que a função gera e que ficam fora da comparação, como "returned.id".
//
// As cinco sessões de treino ficam no relógio de cada fuso, então o mesmo horário é um instante
// diferente em cada um. Cada uma cai num ponto difícil: a meia-noite, e a ida e a volta do horário
// de verão em Zurique e em Auckland (São Paulo não tem horário de verão).
//
// Node 22, sem dependências. O buildCases(load) importa os módulos pelo load, que o gravador dá:
// load(caminho) importa um módulo de frontend/src/lib, pelo caminho a partir da raiz.

export const TIME_ZONES = ['America/Sao_Paulo', 'Europe/Zurich', 'Pacific/Auckland']

const LIB = 'frontend/src/lib/'
const HOUR = 3600000

// [ano, mês, dia, hora, minuto], no relógio do fuso do processo.
const SESSIONS = [
  { name: 'que cruza a meia-noite', from: [2026, 10, 24, 23, 30], to: [2026, 10, 25, 0, 40] },
  { name: 'da volta do horário de verão em Zurique', from: [2026, 10, 25, 1, 30], to: [2026, 10, 25, 3, 30] },
  { name: 'da ida do horário de verão em Zurique', from: [2026, 3, 29, 1, 30], to: [2026, 3, 29, 3, 30] },
  { name: 'da volta do horário de verão em Auckland', from: [2026, 4, 5, 1, 30], to: [2026, 4, 5, 3, 30] },
  { name: 'da ida do horário de verão em Auckland', from: [2026, 9, 27, 1, 30], to: [2026, 9, 27, 3, 30] },
]
const instant = ([year, month, day, hour, minute]) => new Date(year, month - 1, day, hour, minute).getTime()

// Um export.xml do Apple Health com três pesagens, como a #27 mostrou: o startDate com o fuso no
// texto, que o new Date do JavaScriptCore não lê.
export const HEALTH_XML = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<HealthData locale="pt_BR">',
  ' <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Balança" unit="kg" creationDate="2024-01-15 07:31:00 +0100" startDate="2024-01-15 07:30:00 +0100" endDate="2024-01-15 07:30:00 +0100" value="80.4"/>',
  ' <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Balança" unit="kg" creationDate="2024-01-16 22:31:00 -0300" startDate="2024-01-16 22:30:00 -0300" endDate="2024-01-16 22:30:00 -0300" value="80.1"/>',
  ' <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Balança" unit="kg" creationDate="2024-01-17 06:11:00 +1300" startDate="2024-01-17 06:10:00 +1300" endDate="2024-01-17 06:10:00 +1300" value="79.8"/>',
  '</HealthData>',
].join('\n')

// A rotina das cinco sessões, com dois exercícios do catálogo, o supino reto e o agachamento. Duas
// séries em cada bastam para os casos, e cada série a mais pesa nos arquivos gravados, que vão
// inteiros no diff do PR.
const ROUTINE = {
  id: 'rotina-1', name: 'Supino e agachamento',
  ex: [{ id: '0025', sets: 2, reps: 8, weight: 60 }, { id: '0043', sets: 2, reps: 5, weight: 100 }],
}

// O PPL dos dois casos do controlador do treino: Push na segunda, Pull na quarta e Legs na sexta,
// com duas séries por exercício, pelo mesmo motivo do ROUTINE.
const PPL = [
  { id: 'ppl-push', name: 'Push', ex: [{ id: '0025', sets: 2, reps: 8, weight: 60, mode: 'reps' }, { id: '0047', sets: 2, reps: 10, weight: 40, mode: 'reps' }] },
  { id: 'ppl-pull', name: 'Pull', ex: [{ id: '0027', sets: 2, reps: 8, weight: 50, mode: 'reps' }] },
  { id: 'ppl-legs', name: 'Legs', ex: [{ id: '0043', sets: 2, reps: 5, weight: 100, mode: 'reps' }] },
]

export async function buildCases(load) {
  const [stateCore, format, sessionMerge, finish, history, syncMerge, onerm, controller, weighIns, measurements] = await Promise.all(
    ['state-core', 'format', 'session-merge', 'finish-workout', 'history', 'sync-merge', 'onerm', 'session-controller', 'weigh-ins', 'measurements'].map(m => load(`${LIB}${m}.js`)))
  const { freshState, clone } = stateCore
  const { isoOf } = format
  const S = { ...freshState('en'), routines: [ROUTINE] }

  // A sessão como o beginWorkout a monta (frontend/src/sheets.jsx:3120-3135), com um id e um começo
  // dados, como os do Apple Watch: as entries de buildCombinedEntries(S, [rotina.id]) e os campos de
  // active. O id é fixo, para o arquivo sair igual a cada gravação. Todas as séries ficam feitas,
  // como o toggle de views/Workout.jsx as marca (done e at), uma a cada intervalo igual da sessão.
  const sessions = SESSIONS.map((session, i) => {
    const start = instant(session.from), end = instant(session.to)
    const { entries, routineIds, routines } = sessionMerge.buildCombinedEntries(S, [ROUTINE.id])
    const sets = entries.flatMap(e => e.sets)
    sets.forEach((set, k) => {
      set.done = true
      set.at = start + Math.round(((end - start) * (k + 1)) / (sets.length + 1))
    })
    const active = {
      id: `treino-${i + 1}`, d: isoOf(new Date(start)), start, routineIds,
      name: sessionMerge.deriveSessionName(routines.map(r => r.name)),
      bw: null, cur: 0, entries, workoutView: S.workoutView || 'cards',
    }
    return { ...session, label: `sessão ${i + 1}, ${session.name}`, start, end, active }
  })
  const finished = sessions.map(s => finish.buildCompletedWorkout(s.active, { end: s.end }))

  const fn = (file, name) => `${LIB}${file}#${name}`
  const cases = []
  const add = (name, file, exported, args, ignore) => cases.push({ name, fn: fn(file, exported), args, ...(ignore ? { ignore } : {}) })

  // O primeiro uso igual ao do app web, e o que a restauração guarda.
  for (const tag of ['pt-BR', 'ar-EG']) add(`documento novo em ${tag}`, 'state-core.js', 'freshState', [tag])
  add('cópia salva com uma chave desconhecida e sem lang', 'state-core.js', 'stateFromSaved',
    [{ chaveDoFuturo: { x: [1, 2] }, unit: 'lb', restSec: 120 }, 'ar-EG'])

  // O dia de cada instante no fuso, a semana que começa no domingo e na segunda, e o texto relativo.
  for (const s of sessions) {
    add(`dia do começo da ${s.label}`, 'format.js', 'isoOf', [new Date(s.start)])
    add(`dia do fim da ${s.label}`, 'format.js', 'isoOf', [new Date(s.end)])
  }
  for (const s of sessions) {
    for (const ws of [0, 1]) add(`semana do dia da ${s.label}, começando ${ws ? 'na segunda' : 'no domingo'}`, 'format.js', 'weekKey', [isoOf(new Date(s.start)), ws])
  }
  for (const s of sessions) add(`tempo da ${s.label}`, 'format.js', 'fmtAgo', [s.start, s.end])

  // As séries e os recordes de cada sessão terminada. O id do treino vem da sessão, que o app gera.
  for (const s of sessions) add(`treino terminado da ${s.label}`, 'finish-workout.js', 'buildCompletedWorkout', [s.active, { end: s.end }], ['returned.id'])

  // O dia local de um começo perto da meia-noite ou da troca de horário, e o meio-dia local de um dia.
  for (const s of sessions) add(`dia do treino só com o começo da ${s.label}`, 'history.js', 'workoutDay', [{ start: s.start }])
  for (const s of sessions) add(`meio-dia do treino só com o dia da ${s.label}`, 'history.js', 'workoutAt', [{ d: isoOf(new Date(s.start)) }])

  // A fadiga dos cinco treinos só com o dia, contada do meio-dia local, 36 h depois do último.
  const byDay = finished.map(({ start, end, ...w }) => w).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))
  add('fadiga dos cinco treinos 36 h depois do último', 'recovery.js', 'fatigueOf', [byDay, history.workoutAt(byDay.at(-1)) + 36 * HOUR])

  // O horário de cada campo numa série mudada, e a junção de duas cópias que mudaram campos diferentes,
  // com o treino da primeira sessão só com o primeiro exercício: o que os dois casos prendem são os
  // carimbos, e o treino aparece várias vezes em cada um.
  const first = sessions[0], logged = { ...finished[0], entries: finished[0].entries.slice(0, 1), _ts: first.end }
  const prev = { _ts: first.end, workouts: [logged] }
  const next = clone(prev)
  next.workouts[0].entries[0].sets[0].r = 6
  syncMerge.stampWorkout(next.workouts[0], first.end + HOUR)
  add('carimbo de uma série mudada', 'sync-merge.js', 'stampChange', [prev, next, first.end + HOUR])

  const change = (from, wall, edit) => {
    const copy = clone(from)
    edit(copy)
    copy._ts = syncMerge.stampChange(from, copy, wall)
    return copy
  }
  const base = { _ts: first.end, restSec: 90, routines: [{ ...ROUTINE, _ts: first.start }], workouts: [logged] }
  const phone = change(base, first.end + HOUR, s => { s.restSec = 120 })
  const web = change(base, first.end + 2 * HOUR, s => {
    s.workouts[0].note = 'ombro doeu'
    syncMerge.stampWorkout(s.workouts[0], first.end + 2 * HOUR)
  })
  add('mesclagem de duas cópias que mudaram campos diferentes', 'sync-merge.js', 'mergeStates', [phone, web])

  // As contas puras do 1RM, e cada fórmula com a mesma série.
  for (const [w, r] of [[100, 5], [60, 12], [140, 1]]) add(`1RM de ${w} x ${r}`, 'onerm.js', 'estimate1RM', [w, r])
  for (const formula of Object.keys(onerm.FORMULAS)) add(`1RM de 80 x 8 pela fórmula ${formula}`, 'onerm.js', 'estimate1RM', [80, 8, formula])

  // O controlador do treino (Task 4 do plano da fase 3, Foco da revisão 2): começar o dia de PPL
  // numa segunda às 23:50, e terminar à 01:00 da terça o treino que passou da meia-noite, com a
  // última série às 00:35. O documento do fim sai do próprio controlador, série por série, como o
  // app marca. O id do treino é fixo, como o que o Swift manda.
  const ppl = { ...freshState('en'), routines: PPL, week: { 1: ['ppl-push'], 3: ['ppl-pull'], 5: ['ppl-legs'] } }
  const monday = instant([2026, 10, 26, 23, 50])
  const todays = history.effectiveRoutineIds(ppl, isoOf(new Date(monday)), isoOf(new Date(monday)))
  const startAction = { type: 'start', routineIds: todays, id: 'treino-ppl' }
  add('começar o dia de PPL numa segunda às 23:50', 'session-controller.js', 'step', [ppl, startAction, monday])
  let night = controller.step(ppl, startAction, monday).state
  const rows = night.active.entries.flatMap((e, entry) => e.sets.map((_, set) => ({ entry, set })))
  const lastSet = instant([2026, 10, 27, 0, 35])
  rows.forEach((row, k) => {
    const at = monday + Math.round(((lastSet - monday) * (k + 1)) / rows.length)
    night = controller.step(night, { type: 'set.mark', ...row, done: true }, at).state
  })
  add('terminar à 01:00 o treino que passou da meia-noite', 'session-controller.js', 'step', [night, { type: 'finish' }, instant([2026, 10, 27, 1, 0])])

  // As pesagens do dia (Task 1 do plano da frente B da fase 5, Foco da revisão 2): duas no domingo da
  // volta do horário de verão em Zurique, às 07:10 e às 21:40, cada uma digitada na hora dela. O t e o
  // id vão nos argumentos, porque sem eles o Date.now() e o newReadingId mudam a cada gravação. O
  // valor do dia nos três modos, e as semanas com a média, começando no domingo e na segunda.
  const weighDay = isoOf(new Date(instant([2026, 10, 25, 12, 0])))
  const morning = { d: weighDay, at: '07:10', w: 80.2, t: instant([2026, 10, 25, 7, 10]), id: 'manha' }
  const evening = { d: weighDay, at: '21:40', w: 81.1, t: instant([2026, 10, 25, 21, 40]), id: 'noite' }
  const weighed = { bodyweight: [] }
  weighIns.addWeighIn(weighed, morning, 'first')
  add('segunda pesagem do dia da volta do horário de verão em Zurique', 'weigh-ins.js', 'addWeighIn', [clone(weighed), evening, 'first'])
  weighIns.addWeighIn(weighed, evening, 'first')
  const readings = weighIns.readingsOf(weighed.bodyweight[0])
  for (const mode of weighIns.DAILY_MODES) add(`valor do dia das duas pesagens pelo modo ${mode}`, 'weigh-ins.js', 'dailyValue', [readings, mode])
  const log = [
    ...[[2026, 10, 19], [2026, 10, 22], [2026, 10, 24]].map(([y, m, d], i) => ({ d: isoOf(new Date(y, m - 1, d, 12)), w: 81 - i * 0.3, t: instant([y, m, d, 7, 0]) })),
    weighed.bodyweight[0],
    { d: isoOf(new Date(2026, 9, 26, 12)), w: 80.4, t: instant([2026, 10, 26, 0, 30]) },
  ]
  for (const ws of [0, 1]) add(`semanas das pesagens em volta da volta do horário de verão, começando ${ws ? 'na segunda' : 'no domingo'}`, 'bodyweight.js', 'weeklyWeights', [log, ws])

  // Os números do Progresso (Task 3 do plano da frente B da fase 5, Foco da revisão 2): a sequência
  // dos cinco treinos terminados no dia seguinte ao mais novo, com a semana começando no domingo e na
  // segunda, e o tempo por exercício pelas séries marcadas, que o numbers.js lê do lib. O treino que
  // cruza a meia-noite conta no dia em que começou (o workoutDay), e a semana dele também. Os treinos
  // vão só com o que as duas funções leem, porque cada campo a mais pesa nos arquivos gravados.
  const done = [...finished].sort((a, b) => a.start - b.start)
  const dayAfter = isoOf(new Date(done.at(-1).start + 24 * HOUR))
  const days = done.map(({ d, start }) => ({ d, start }))
  for (const ws of [0, 1]) add(`sequência dos cinco treinos no dia seguinte ao último, começando ${ws ? 'na segunda' : 'no domingo'}`, 'streak.js', 'streakInfo', [{ weekStart: ws, workouts: days }, dayAfter])
  const ticked = done.map(({ start, end, entries }) => ({ start, end, entries: entries.map(e => ({ id: e.id, sets: e.sets.map(({ done, at, w, r }) => ({ done, at, w, r })) })) }))
  add('tempo por exercício dos cinco treinos', 'exercise-time.js', 'exerciseTimeRows', [ticked, 0])

  // As medidas de 30 dias (Task 2 do plano da frente B da fase 5, Foco da revisão 2): a série da
  // cintura, contada às 23:50 da segunda depois da volta do horário de verão em Zurique, com as medições
  // no meio-dia local de cada dia. O primeiro dia fica um dia antes do corte de 30 dias, o segundo é o
  // da ida do horário de verão em Auckland, e os outros, os dias da volta em Zurique. O perfil em kg
  // com as medidas em in converte cada valor guardado em cm.
  const measured = [[2026, 9, 26, 80.5], [2026, 9, 27, 80.2], [2026, 10, 25, 79.4], [2026, 10, 26, 79.1]]
    .map(([y, m, d, waist]) => measurements.normalizeMeasurementEntry({ d: isoOf(new Date(y, m - 1, d, 12)), t: instant([y, m, d, 8, 0]), waist }))
  add('série de 30 dias da cintura em volta das trocas de horário, em in', 'measurements.js', 'measurementSeries',
    [{ unit: 'kg', measureUnit: 'in', measurements: measured, customMeasurements: [] }, 'waist', 30, instant([2026, 10, 26, 23, 50])])

  // O plano compartilhado (plan-share.js) com dois exercícios personalizados com link (issue #26).
  // Quem prova o link é o caso do buildPlanBundle: ele passa cada link pelo cleanUrl do media-refs.js,
  // que usa o URL, e sem o URL no motor o link se perdia no JavaScriptCore. Um link vem sem esquema;
  // o outro, com um nome de domínio com acento, que vira xn--, e um espaço na busca. O dia do
  // exported é o de quem grava. O parsePlan não chama o cleanUrl (o link só é limpo de novo no
  // mergePlan): o caso dele confere que o arquivo de outra pessoa é lido igual, com os links como vieram.
  const shared = {
    unit: 'kg', week: { 1: ['rotina-link'] },
    customEx: [
      { id: 'custom-remada', n: 'Remada do HexGym', bp: 'back', custom: true, url: 'youtube.com/watch?v=hex123', eq: 'cable', primaries: ['lats'] },
      { id: 'custom-prancha', n: 'Prancha da Müller', bp: 'waist', custom: true, url: 'https://Müller.de/prancha?x=1 2#topo' },
    ],
    routines: [{ id: 'rotina-link', name: 'Costas e core', ex: [{ id: 'custom-remada', sets: 3, reps: 10, weight: 40 }, { id: 'custom-prancha', sets: 2, mode: 'time' }] }],
  }
  add('plan-share: o plano de dois exercícios personalizados com link', 'plan-share.js', 'buildPlanBundle', [shared, 'Plano com link'], ['returned.exported'])
  add('plan-share: o arquivo de plano de outra pessoa com os links como ela digitou', 'plan-share.js', 'parsePlan',
    [{ opengym_plan: 1, name: 'Plano com link', unit: 'kg', week: shared.week, routines: shared.routines, customEx: shared.customEx }])

  // A importação do Apple Health (Task 5 do plano da frente B, issue #27, Foco da revisão 2): três
  // pesagens com o fuso no texto, +0100, -0300 e +1300, cada uma num dia em que o instante UTC cai
  // noutro dia. O parseWhen lê o dia e a hora do texto, sem o Date. O t de cada pesagem fica fora: o
  // Node lê o instante do texto, e o JavaScriptCore não lê esse formato, então o finishBodyweight
  // grava a meia-noite UTC do dia.
  add('importação do Apple Health com três fusos no texto', 'import-csv.js', 'parseBodyweight', [HEALTH_XML, { unit: 'kg' }],
    [0, 1, 2].map(i => `returned.bodyweight.${i}.t`))

  return cases
}
