#!/usr/bin/env node
// O teste de carga do motor do HexGym (seções 8.2 e 8.13 do design doc): o script do motor no
// JavaScriptCore do macOS, sem JIT, como o iPhone o roda, com um histórico grande, de 1.040 treinos
// (cinco anos de quatro treinos por semana).
//
//   node scripts/hexgym/engine-load.mjs                    # 1.040 treinos, quatro por semana
//   node scripts/hexgym/engine-load.mjs --workouts 2000    # outro tamanho
//   node scripts/hexgym/engine-load.mjs --lang de-CH       # com o pacote de outro idioma (pt-BR sem ele)
//   HEXGYM_LOAD_SLACK=2 node scripts/hexgym/engine-load.mjs   # as duas metas vezes 2, como na CI
//
// O histórico é montado no Node, com padHistory(buildDemoState(), total), um programa andando por
// cima (withProgramme) e o lembrete ligado, com o empurrão (LOAD_REMINDER). Depois vêm cinco rodadas do jsc --useJIT=false, um processo novo em cada, com o
// script do motor descomprimido (o jsc não descomprime) num arquivo temporário, que sai no fim, e os
// dois pacotes de idioma que o load() do Swift carrega (o en e o do idioma, de Resources/langs), também
// descomprimidos. Cada rodada mede com o preciseTime() do jsc:
//   evaluate         avaliar o script, pelo load() do jsc;
//   idioma           ler os dois pacotes e o HexEngine.setLanguage deles;
//   restore          o HexEngine.restore do documento;
//   catalogue        o HexEngine.catalogue(), a lista inteira da biblioteca, no texto JSON que o Swift
//                    decodifica, com o índice da busca que ele monta (library.js);
//   search           o HexEngine.search de "supino", a primeira busca do contexto, logo depois do
//                    catálogo, como a primeira letra que a pessoa digita na lista aberta;
//   restore+search   o HexEngine.search de "supino" logo depois do restore de outro documento (o
//                    mesmo histórico com outro descanso padrão, como a cópia que chega de outro
//                    aparelho), sem o catálogo antes: o índice da busca tem que sobreviver à troca;
//   reabrir          o HexEngine.catalogue() e o HexEngine.search de "supino" logo depois do restore
//                    de um documento com outros apelidos (o exAliases de uma cópia de outro aparelho),
//                    que obrigam o openGym a refazer o índice da busca: como a lista do app, que pede o
//                    catálogo antes da busca quando aparece (LibraryModel, Task 9; achado do QA do PR
//                    #108);
//   tick             a mediana de 20 séries marcadas, cada uma pelo set.mark do controlador do treino
//                    (HexEngine.sessionApply, com o carimbo do update() do app web) e o texto que o
//                    app grava (HexEngine.document), num treino começado pelo start do controlador;
//   leituras         a mediana do HexEngine.activeWorkout e do HexEngine.liveActivity depois de cada
//                    uma dessas séries, o que a tela lê em seguida, só para registro;
//   fatigue          o fatigueOf do histórico, só para registro;
//   programas        o HexEngine.programmes(now), a lista dos programas com o que está andando
//                    (plans.js, Task 1 do plano da fase 5C), no documento com o histórico grande e um
//                    programa andando (withProgramme);
//   rodízio          o HexEngine.rotation(now), o rodízio que o programa escreveu, com a passada dele
//                    andando, que confere os treinos do histórico (queueView);
//   desafios         o HexEngine.challenges(now), os três desafios do mês (motivation.js, Task 2 do
//                    plano da fase 5C), que leem o histórico inteiro (o nível dos três meses de antes e
//                    o primeiro dia de cada exercício);
//   lembrete         o HexEngine.reminderPlan(now, 14), as notificações do lembrete e do empurrão dos
//                    próximos 14 dias, com o rodízio do programa decidindo cada dia;
//   progresso        o HexEngine.progressSummary(now) e o HexEngine.activity('time', now), a visão
//                    geral do Progresso (numbers.js, Task 3 do plano da frente B da fase 5);
//   exercício        o HexEngine.exerciseProgress do exercício com mais sessões, na métrica e1rm, no
//                    intervalo "Tudo";
//   structuredClone  se a cópia de um objeto com Date, Map, Set e referência circular é igual ao
//                    original e não é o mesmo objeto.
// A tabela usa a mediana das cinco rodadas em cada tempo, e o structuredClone precisa dar certo nas
// cinco. As metas são do tech lead, a partir da seção 8.13 (o app abre em menos de 1 s e a série
// aparece em menos de 100 ms), com folga de três vezes para um iPhone mais lento que este Mac:
// evaluate + idioma + restore até 300 ms e tick até 30 ms. As da biblioteca (Task 4 do plano da fase
// 2, escolha recomendada, com a delegação do Lipe de 03/11/2026, tiradas do toque de 100 ms): o
// catálogo até 400 ms e a busca até 100 ms, a primeira e a de depois do restore (Task 5), e as duas
// também ao reabrir com outros apelidos (Task 9). As das leituras dos programas e do rodízio (Task 1 do
// plano da fase 5C, seção 8.13) e as dos desafios e do lembrete (Task 2): até 30 ms cada uma. As do
// Progresso (Task 3 do plano da frente B da fase 5): o resumo com a atividade até 150 ms, e o progresso
// de um exercício até 100 ms, o toque. Fora delas, o script sai com 1. A descompressão
// dos pacotes, que no app é do Swift, fica fora da medida do jsc.
//
// Chamado pelo scripts/hexgym/check.mjs, na parte load, ele grava no arquivo que o check.mjs passa
// em HEXGYM_CHECK_COUNT_FILE quantas metas conferiu e quantas passaram, para a parte contar os
// testes dela.
//
// Node 22, sem dependências. Importar este arquivo não roda nada.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'
import { buildDemoState } from '../../frontend/src/lib/demoSeed.js'
import { saveProgramme, startProgramme } from '../../frontend/src/lib/programmes.js'
import { isoOf } from '../../frontend/src/lib/format.js'
import { readEngine } from '../build-hexgym-engine.mjs'
import { LANGS_DIR } from '../build-hexgym-langs.mjs'

// O caminho de verdade deste arquivo, sem links, como no check.mjs.
const SELF = fs.realpathSync(fileURLToPath(import.meta.url))
const ROOT = path.join(path.dirname(SELF), '..', '..')

export const JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'
const RUNS = 5
const TICKS = 20
// Cinco anos de quatro treinos por semana.
const WORKOUTS = 1040
// O idioma da medida, sem o --lang: o do founder.
const LANG = 'pt-BR'
// As metas, em ms, e o que o teste confere, na ordem da tabela.
const OPEN_MS = 300
const TICK_MS = 30
const CATALOGUE_MS = 400
const SEARCH_MS = 100
const PLANS_MS = 30
const PROGRESS_MS = 150
const EXERCISE_MS = 100
// A busca da medida: o nome do supino em pt-BR, que o founder procura.
const QUERY = 'supino'
const METAS = ['evaluate + idioma + restore', 'tick', 'catálogo', 'busca', 'busca depois do restore', 'reabrir com outros apelidos', 'programas', 'rodízio',
  'desafios', 'lembrete', 'progresso', 'exercício', 'structuredClone']
// Os dias da agenda do lembrete medida, os 14 que o app agenda (escolha 7 do plano da fase 5C).
const REMINDER_DAYS = 14
// A variável em que o check.mjs passa o arquivo da conta (o COUNT_FILE de lá).
const COUNT_FILE = 'HEXGYM_CHECK_COUNT_FILE'

const DAY = 86400000
// Um dia em ISO (AAAA-MM-DD) como o número de dias desde 1970, sem fuso, e de volta.
const dayNumber = iso => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / DAY
const isoOfDay = n => new Date(n * DAY).toISOString().slice(0, 10)
// O mesmo instante n dias antes, na mesma hora do relógio daqui, como o app vê a hora de um treino.
const daysBefore = (ms, n) => {
  const t = new Date(ms)
  t.setDate(t.getDate() - n)
  return t.getTime()
}
const byTime = (a, b) => (a.d === b.d ? (a.start || 0) - (b.start || 0) : a.d < b.d ? -1 : 1)

// Um treino copiado n dias para trás, com outro id: d, start e end recuam, e o resto fica igual.
function copied(w, days, id) {
  const c = { ...structuredClone(w), id, d: isoOfDay(dayNumber(w.d) - days) }
  if (Number.isFinite(w.start)) c.start = daysBefore(w.start, days)
  if (Number.isFinite(w.end)) c.end = daysBefore(w.end, days)
  return c
}

// O estado com total treinos: os de S e, antes deles, cópias deles para trás, uma semana por vez. O
// histórico de S é tomado como um bloco de semanas (de segunda a domingo), e o bloco se repete para
// trás: a semana antes da mais antiga leva a cópia da mais nova do bloco, a semana antes dessa leva
// a da penúltima, e assim por diante, até o total, voltando ao fim do bloco quando ele acaba. Numa
// semana que não cabe inteira, entram os treinos mais novos dela. Cada cópia leva o id do treino com
// as semanas que recuou. Com total menor que o histórico, ficam os treinos mais novos. A ordem é a
// do app, do mais antigo ao mais novo, e o S que entra não muda. No ritmo do demo, de uns três
// treinos por semana, os 1.040 cobrem mais de cinco anos; o que o teste de carga mede é o total.
export function padHistory(S, total) {
  if (!Number.isInteger(total) || total < 1) throw new RangeError(`padHistory: o total precisa ser um inteiro maior que zero (veio ${total})`)
  const own = Array.isArray(S?.workouts) ? S.workouts : []
  if (!own.length) throw new Error('padHistory: o estado não tem nenhum treino para copiar')
  if (total <= own.length) return { ...S, workouts: own.slice(own.length - total) }
  const first = Math.min(...own.map(w => dayNumber(w.d)))
  const monday = first - ((new Date(first * DAY).getUTCDay() + 6) % 7)
  const weekOf = w => Math.floor((dayNumber(w.d) - monday) / 7)
  const span = Math.max(...own.map(weekOf)) + 1
  const weeks = Array.from({ length: span }, (_, i) => own.filter(w => weekOf(w) === i).sort(byTime))
  const copies = []
  for (let back = 1; own.length + copies.length < total; back++) {
    const weeksBack = span * Math.ceil(back / span)
    const week = weeks[span - 1 - ((back - 1) % span)]
    for (const w of [...week].reverse()) {
      if (own.length + copies.length === total) break
      copies.push(copied(w, weeksBack * 7, `${w.id}-${weeksBack}`))
    }
  }
  return { ...S, workouts: [...copies.sort(byTime), ...own] }
}

// O id do programa que o withProgramme põe para andar.
export const LOAD_PROGRAMME = 'programa-da-carga'

// O lembrete do documento medido: ligado às 18:00, com o empurrão, para o reminderPlan montar as duas
// notificações de cada dia.
export const LOAD_REMINDER = { on: true, time: '18:00', tz: null, nudge: true, tone: 'friendly' }

// O estado com um programa andando, para as leituras dos programas e do rodízio: oito semanas sobre
// todas as rotinas num rodízio com um dia de descanso, cada semana com um RPE e um %1RM para cada
// exercício delas, a última de descarga, começado duas semanas antes de now, pelo saveProgramme e o
// startProgramme do openGym (o que o "Começar programa" grava). O S que entra não muda.
export function withProgramme(S, now = Date.now()) {
  const s = structuredClone(S)
  const routines = Array.isArray(s.routines) ? s.routines : []
  const lifts = [...new Set(routines.flatMap(r => (Array.isArray(r.ex) ? r.ex.map(e => e.id) : [])))]
  const weeks = Array.from({ length: 8 }, (_, i) => (i === 7
    ? { deload: true, rpe: 6 }
    : { rpe: 7 + i * 0.5, t: Object.fromEntries(lifts.map(id => [id, { pct: 70 + i * 2.5 }])) }))
  const started = now - 14 * DAY
  saveProgramme(s, { id: LOAD_PROGRAMME, name: 'Programa da carga', at: started, weeks, sequence: [...routines.map(r => r.id), 'rest'] })
  if (!startProgramme(s, LOAD_PROGRAMME, isoOf(new Date(started)), started)) throw new Error('withProgramme: o programa não começou')
  return s
}

// Com uma casa decimal, sem zero sobrando: 350, 31, 300.4.
const round = v => Math.round(v * 10) / 10

// O que passou das metas, uma linha por meta, vazio quando tudo cabe. O slack multiplica as duas
// metas de tempo. Um tempo que não é número conta como fora.
export function overBudget(results, slack = 1) {
  const over = []
  const open = results.evaluate + results.language + results.restore
  if (!(open <= OPEN_MS * slack)) over.push(`evaluate + idioma + restore: ${round(open)} ms (meta ${round(OPEN_MS * slack)})`)
  if (!(results.tick <= TICK_MS * slack)) over.push(`tick: ${round(results.tick)} ms (meta ${round(TICK_MS * slack)})`)
  if (!(results.catalogue <= CATALOGUE_MS * slack)) over.push(`catálogo: ${round(results.catalogue)} ms (meta ${round(CATALOGUE_MS * slack)})`)
  if (!(results.search <= SEARCH_MS * slack)) over.push(`busca: ${round(results.search)} ms (meta ${round(SEARCH_MS * slack)})`)
  if (!(results.searchAfterRestore <= SEARCH_MS * slack)) {
    over.push(`busca depois do restore: ${round(results.searchAfterRestore)} ms (meta ${round(SEARCH_MS * slack)})`)
  }
  // Uma meta só, com os dois tempos: a lista só responde depois dos dois.
  if (!(results.catalogueAfterAliases <= CATALOGUE_MS * slack && results.searchAfterAliases <= SEARCH_MS * slack)) {
    over.push(`reabrir com outros apelidos: catálogo ${round(results.catalogueAfterAliases)} ms (meta ${round(CATALOGUE_MS * slack)}), `
      + `busca ${round(results.searchAfterAliases)} ms (meta ${round(SEARCH_MS * slack)})`)
  }
  if (!(results.programmes <= PLANS_MS * slack)) over.push(`programas: ${round(results.programmes)} ms (meta ${round(PLANS_MS * slack)})`)
  if (!(results.rotation <= PLANS_MS * slack)) over.push(`rodízio: ${round(results.rotation)} ms (meta ${round(PLANS_MS * slack)})`)
  if (!(results.challenges <= PLANS_MS * slack)) over.push(`desafios: ${round(results.challenges)} ms (meta ${round(PLANS_MS * slack)})`)
  if (!(results.reminderPlan <= PLANS_MS * slack)) over.push(`lembrete: ${round(results.reminderPlan)} ms (meta ${round(PLANS_MS * slack)})`)
  if (!(results.progress <= PROGRESS_MS * slack)) over.push(`progresso: ${round(results.progress)} ms (meta ${round(PROGRESS_MS * slack)})`)
  if (!(results.exercise <= EXERCISE_MS * slack)) over.push(`exercício: ${round(results.exercise)} ms (meta ${round(EXERCISE_MS * slack)})`)
  if (results.structuredClone !== true) over.push('structuredClone diferente no JavaScriptCore')
  return over
}

const median = xs => {
  const s = [...xs].sort((a, b) => a - b)
  const h = s.length >> 1
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2
}

// O que cada rodada do jsc roda. Esta função não roda no Node: o texto dela vai para o jsc, que a
// chama com os caminhos do script e do documento, o número de séries, os caminhos dos dois pacotes de
// idioma (o do idioma vazio para o inglês), o idioma e o texto da busca. Por isso ela só usa o que tem dentro dela e o
// que o jsc oferece (load, readFile, preciseTime, print e printErr).
function measure(enginePath, docPath, ticks, enPath, langPath, tag, query, programmeId, reminderDays) {
  // O jsc não tem console; o app terá o do Swift (Task 7). Aqui ele vai para o stderr, e a saída
  // fica só com o JSON do fim.
  const say = (...a) => printErr(a.map(String).join(' '))
  globalThis.console = { log: say, info: say, warn: say, error: say, debug: say }
  // O jsc não tem clearTimeout, que o _setDetails do i18n-core.js chama ao receber os pacotes; no
  // app, ele vem do host.js. Aqui não há timer para cancelar.
  if (typeof globalThis.clearTimeout !== 'function') globalThis.clearTimeout = () => {}
  const ms = (from, to) => (to - from) * 1000
  const median = xs => {
    const s = [...xs].sort((a, b) => a - b)
    const h = s.length >> 1
    return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2
  }

  let t = preciseTime()
  load(enginePath)
  const evaluate = ms(t, preciseTime())
  t = preciseTime()
  const chosen = HexEngine.setLanguage(readFile(enPath), langPath ? readFile(langPath) : null, tag)
  const language = ms(t, preciseTime())
  if (chosen !== tag) throw new Error(`o setLanguage deixou ${chosen}, e o pedido era ${tag}`)
  const json = readFile(docPath)
  t = preciseTime()
  HexEngine.restore(json)
  const restore = ms(t, preciseTime())

  // A biblioteca, antes do treino, no documento aberto: o catálogo e a primeira busca.
  t = preciseTime()
  const listed = JSON.parse(HexEngine.catalogue()).length
  const catalogue = ms(t, preciseTime())
  t = preciseTime()
  const found = JSON.parse(HexEngine.search(JSON.stringify({ query }))).ids.length
  const search = ms(t, preciseTime())
  if (!found) throw new Error(`a busca de ${query} não achou nada`)

  // Outro documento, aberto por cima, e a primeira busca nele, sem o catálogo antes. O openGym
  // refaz o índice da busca quando os apelidos mudam (corpusOf, lib/exercises.js); com os mesmos
  // apelidos, o índice de antes vale, e a busca não pode passar da meta.
  const other = JSON.parse(json)
  other.restSec = (Number(other.restSec) || 90) + 30
  HexEngine.restore(JSON.stringify(other))
  t = preciseTime()
  const foundAgain = JSON.parse(HexEngine.search(JSON.stringify({ query }))).ids.length
  const searchAfterRestore = ms(t, preciseTime())
  if (foundAgain !== found) throw new Error(`a busca de ${query} depois do restore achou ${foundAgain}, e a de antes, ${found}`)

  // Outro documento com um apelido a mais, como a cópia de outro aparelho: o openGym refaz o índice da
  // busca com ele (corpusOf, lib/exercises.js). A lista do app pede o catálogo antes da busca quando
  // aparece, e o catálogo monta o índice (library.js); a busca de depois não pode passar da meta.
  const aliased = JSON.parse(json)
  aliased.exAliases = { ...(aliased.exAliases || {}), '0025': ['supino do hexgym'] }
  HexEngine.restore(JSON.stringify(aliased))
  t = preciseTime()
  JSON.parse(HexEngine.catalogue())
  const catalogueAfterAliases = ms(t, preciseTime())
  t = preciseTime()
  const foundAliased = JSON.parse(HexEngine.search(JSON.stringify({ query }))).ids.length
  const searchAfterAliases = ms(t, preciseTime())
  if (foundAliased < found) throw new Error(`a busca de ${query} com outros apelidos achou ${foundAliased}, e a de antes, ${found}`)

  const M = HexEngine.__modules
  const { buildCombinedEntries } = M['frontend/src/lib/session-merge.js']
  const { fatigueOf } = M['frontend/src/lib/recovery.js']

  // O documento como o motor o tem depois do restore. O treino começa pelo controlador do openGym
  // (HexEngine.sessionApply, o start), com a rotina de mais séries, para caberem as séries marcadas.
  // Um treino em andamento que o documento já traga sai antes, pelo discard.
  let S = JSON.parse(HexEngine.document())
  const setsIn = s => s.entries.reduce((n, e) => n + e.sets.length, 0)
  const longest = S.routines.map(r => ({ id: r.id, ...buildCombinedEntries(S, [r.id]) })).reduce((a, b) => (setsIn(b) > setsIn(a) ? b : a))
  if (setsIn(longest) < ticks) throw new Error(`a rotina com mais séries tem ${setsIn(longest)}, e o tick marca ${ticks}`)
  if (S.active) HexEngine.sessionApply(JSON.stringify({ type: 'discard' }), Date.now())
  HexEngine.sessionApply(JSON.stringify({ type: 'start', routineIds: [longest.id], id: 'treino-da-carga' }), Date.now())

  // As séries, na ordem do treino, uma marcada por vez pelo set.mark do controlador, como o toque em
  // "Série feita": a ação, o carimbo e o texto que o app grava (HexEngine.document). Depois de cada
  // uma, só para registro, as duas leituras que a tela faz em seguida: o treino em andamento e a
  // Live Activity.
  S = JSON.parse(HexEngine.document())
  const order = []
  S.active.entries.forEach((e, i) => e.sets.forEach((_, j) => order.push([i, j])))
  const times = []
  const reads = []
  for (const [i, j] of order.slice(0, ticks)) {
    t = preciseTime()
    HexEngine.sessionApply(JSON.stringify({ type: 'set.mark', entry: i, set: j, done: true }), Date.now())
    HexEngine.document()
    times.push(ms(t, preciseTime()))
    t = preciseTime()
    HexEngine.activeWorkout(Date.now())
    HexEngine.liveActivity(Date.now())
    reads.push(ms(t, preciseTime()))
  }
  S = JSON.parse(HexEngine.document())
  const marked = S.active.entries.reduce((n, e) => n + e.sets.filter(x => x.done).length, 0)
  if (marked !== ticks) throw new Error(`o tick devia deixar ${ticks} séries feitas, e deixou ${marked}`)

  t = preciseTime()
  fatigueOf(S.workouts, Date.now())
  const fatigue = ms(t, preciseTime())

  // As leituras dos programas e do rodízio, a primeira de cada uma no contexto, com o programa andando
  // e a passada do rodízio dele (withProgramme).
  t = preciseTime()
  const running = JSON.parse(HexEngine.programmes(Date.now())).running
  const programmes = ms(t, preciseTime())
  if (running?.id !== programmeId) throw new Error(`o programa andando devia ser ${programmeId}, e é ${running?.id}`)
  t = preciseTime()
  const loop = JSON.parse(HexEngine.rotation(Date.now()))
  const rotation = ms(t, preciseTime())
  if (loop.mode !== 'rotation' || !loop.running) throw new Error(`o rodízio do programa devia estar andando: ${JSON.stringify(loop)}`)

  // As leituras dos desafios do mês e da agenda do lembrete, a primeira de cada uma no contexto.
  t = preciseTime()
  const month = JSON.parse(HexEngine.challenges(Date.now()))
  const challenges = ms(t, preciseTime())
  if (month.items.length !== 3) throw new Error(`os desafios do mês deviam ser três: ${JSON.stringify(month)}`)
  t = preciseTime()
  const plan = JSON.parse(HexEngine.reminderPlan(Date.now(), reminderDays))
  const reminderPlan = ms(t, preciseTime())
  if (!plan.reminder.on || !plan.slots.length) throw new Error(`a agenda do lembrete devia ter notificações: ${JSON.stringify(plan.reminder)}`)
  // O Progresso, a primeira leitura de cada uma no contexto: a visão geral com o mapa de atividade, e
  // o progresso do exercício com mais sessões (a lista dele fica fora da medida), no 1RM estimado e em
  // "Tudo".
  t = preciseTime()
  const overview = JSON.parse(HexEngine.progressSummary(Date.now()))
  const weeks = JSON.parse(HexEngine.activity('time', Date.now())).weeks.length
  const progress = ms(t, preciseTime())
  if (overview.tiles.workouts < 1 || weeks !== 53) throw new Error(`o Progresso veio vazio: ${overview.tiles.workouts} treinos, ${weeks} semanas`)
  const top = JSON.parse(HexEngine.exercisesWithHistory('')).reduce((a, b) => (b.sessions > a.sessions ? b : a))
  t = preciseTime()
  const curve = JSON.parse(HexEngine.exerciseProgress(top.id, 'e1rm', 0, Date.now()))
  const exercise = ms(t, preciseTime())
  if (!curve.points.length) throw new Error(`o progresso de ${top.id} veio sem pontos`)

  // Igual peça por peça, sem dividir nenhum objeto com o original e com a volta no lugar: cada
  // objeto do original corresponde a um só da cópia.
  const original = { n: 1, d: new Date(5), m: new Map([[1, { y: 2 }]]), s: new Set([1, 'dois']), list: [1, [2]] }
  original.self = original
  const copy = structuredClone(original)
  const pairs = new Map()
  const same = (a, b) => {
    if (a === null || typeof a !== 'object') return Object.is(a, b)
    if (b === null || typeof b !== 'object' || a === b) return false
    if (pairs.has(a)) return pairs.get(a) === b
    pairs.set(a, b)
    if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false
    if (a instanceof Date) return a.getTime() === b.getTime()
    if (a instanceof Map || a instanceof Set) {
      const x = [...a], y = [...b]
      return x.length === y.length && x.every((v, i) => same(v, y[i]))
    }
    const ka = Object.keys(a), kb = Object.keys(b)
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && same(a[k], b[k]))
  }

  print(JSON.stringify({
    evaluate, language, restore, tick: median(times), reads: median(reads), fatigue, catalogue, search, searchAfterRestore, catalogueAfterAliases, searchAfterAliases,
    programmes, rotation, challenges, reminderPlan, progress, exercise, structuredClone: same(original, copy),
    workouts: S.workouts.length, ticks: times.length, listed, found,
  }))
}

// Uma rodada: um processo novo do jsc, sem JIT. Devolve o que ela mediu; um jsc que falha, ou uma
// medição que não veio inteira, lança o erro.
function runJsc(jsc, files) {
  const r = spawnSync(jsc, ['--useJIT=false', files.measure, '--', files.engine, files.doc, String(TICKS), files.en, files.lang, files.tag, QUERY, LOAD_PROGRAMME, String(REMINDER_DAYS)], {
    encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 120000,
  })
  if (r.error) throw new Error(`não deu para rodar o jsc: ${r.error.message}`)
  const said = [r.stdout, r.stderr].map(s => s.trim()).filter(Boolean).join('\n')
  if (r.status !== 0) throw new Error(`o jsc saiu com ${r.status ?? r.signal}:\n${said}`)
  if (r.stderr.trim()) process.stderr.write(r.stderr)
  const line = r.stdout.trim().split('\n').at(-1)
  let out
  try {
    out = JSON.parse(line)
  } catch {
    throw new Error(`o jsc não deu o JSON da medição:\n${said}`)
  }
  for (const k of ['evaluate', 'language', 'restore', 'tick', 'reads', 'fatigue', 'catalogue', 'search', 'searchAfterRestore', 'catalogueAfterAliases', 'searchAfterAliases', 'programmes', 'rotation', 'challenges', 'reminderPlan', 'progress', 'exercise']) {
    if (!Number.isFinite(out[k])) throw new Error(`a medição do jsc veio sem ${k}: ${line}`)
  }
  if (typeof out.structuredClone !== 'boolean' || out.ticks !== TICKS) throw new Error(`a medição do jsc veio incompleta: ${line}`)
  return out
}

// A tabela, em Markdown, para ir ao PR como está.
function table(results, runs, { total, slack, tag }) {
  const ms = v => `${v.toFixed(1)} ms`
  const each = key => runs.map(r => r[key].toFixed(1)).join(', ')
  const meta = v => `${round(v * slack)} ms`
  const rows = [
    ['evaluate (avaliar o script)', ms(results.evaluate), each('evaluate'), ''],
    [`idioma (ler ${tag === 'en' ? 'o pacote en' : `os pacotes en e ${tag}`} e o setLanguage)`, ms(results.language), each('language'), ''],
    ['restore (abrir o documento)', ms(results.restore), each('restore'), ''],
    ['evaluate + idioma + restore', ms(results.evaluate + results.language + results.restore), '', meta(OPEN_MS)],
    [`tick (mediana de ${TICKS} séries marcadas)`, ms(results.tick), each('tick'), meta(TICK_MS)],
    ['leituras da tela depois de cada série (só para registro)', ms(results.reads), each('reads'), ''],
    ['fatigue (só para registro)', ms(results.fatigue), each('fatigue'), ''],
    [`catálogo (${results.listed} exercícios)`, ms(results.catalogue), each('catalogue'), meta(CATALOGUE_MS)],
    [`busca ("${QUERY}", a primeira do contexto)`, ms(results.search), each('search'), meta(SEARCH_MS)],
    [`busca ("${QUERY}", a primeira depois do restore de outro documento)`, ms(results.searchAfterRestore), each('searchAfterRestore'), meta(SEARCH_MS)],
    ['catálogo ao reabrir com outros apelidos', ms(results.catalogueAfterAliases), each('catalogueAfterAliases'), meta(CATALOGUE_MS)],
    [`busca ("${QUERY}", logo depois desse catálogo)`, ms(results.searchAfterAliases), each('searchAfterAliases'), meta(SEARCH_MS)],
    ['programas (a lista, com um programa andando)', ms(results.programmes), each('programmes'), meta(PLANS_MS)],
    ['rodízio (o do programa, com a passada andando)', ms(results.rotation), each('rotation'), meta(PLANS_MS)],
    ['desafios (os três do mês, sobre o histórico inteiro)', ms(results.challenges), each('challenges'), meta(PLANS_MS)],
    [`lembrete (a agenda de ${REMINDER_DAYS} dias, com o empurrão)`, ms(results.reminderPlan), each('reminderPlan'), meta(PLANS_MS)],
    ['progresso (o resumo e a atividade por tempo)', ms(results.progress), each('progress'), meta(PROGRESS_MS)],
    ['exercício (o 1RM estimado do de mais sessões, em "Tudo")', ms(results.exercise), each('exercise'), meta(EXERCISE_MS)],
    ['structuredClone', results.structuredClone ? 'igual nas 5' : 'diferente', runs.map(r => (r.structuredClone ? 'igual' : 'diferente')).join(', '), 'igual'],
  ]
  return [
    `O motor no jsc do macOS sem JIT (--useJIT=false), com ${total} treinos no histórico e o idioma ${tag}, neste Mac (${os.cpus()[0]?.model ?? 'processador desconhecido'}):`,
    `a mediana de ${RUNS} rodadas, um processo novo em cada${slack === 1 ? '' : `, com as metas vezes ${slack} (HEXGYM_LOAD_SLACK)`}.`,
    '',
    '| medida | mediana | as 5 rodadas | meta |',
    '| --- | ---: | --- | ---: |',
    ...rows.map(r => `| ${r.join(' | ')} |`),
  ].join('\n')
}

// O slack do HEXGYM_LOAD_SLACK, 1 sem ele. Um valor que não é número maior que zero é erro, e não
// uma meta que nunca falha.
function slackOf(env) {
  const raw = env.HEXGYM_LOAD_SLACK
  if (raw === undefined || raw === '') return 1
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0) throw new Error(`HEXGYM_LOAD_SLACK precisa ser um número maior que zero (veio ${JSON.stringify(raw)})`)
  return n
}

// A CLI. O jsc e o ambiente podem vir de fora, para quem a chama de um teste. Devolve o código de
// saída: 0 dentro das metas, 1 fora delas ou quando a medição não sai, 2 com argumentos errados.
export async function main(argv = [], { jsc = JSC, env = process.env } = {}) {
  let total = WORKOUTS
  let tag = LANG
  const usage = () => {
    console.error('uso: node scripts/hexgym/engine-load.mjs [--workouts N] [--lang IDIOMA]')
    return 2
  }
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, v] = [argv[i], argv[i + 1]]
    if (flag === '--workouts' && /^[1-9]\d*$/.test(v ?? '')) total = Number(v)
    else if (flag === '--lang' && v) tag = v
    else return usage()
  }
  let packs
  try {
    packs = JSON.parse(fs.readFileSync(path.join(ROOT, LANGS_DIR, 'index.json'), 'utf8'))
  } catch (e) {
    console.error(`não deu para ler os pacotes de idioma (${LANGS_DIR}/index.json): ${e.message}`)
    return 1
  }
  if (!packs[tag]) {
    console.error(`não há pacote para o idioma ${tag} (idiomas: ${Object.keys(packs).join(', ')})`)
    return 2
  }
  let slack
  try {
    slack = slackOf(env)
  } catch (e) {
    console.error(e.message)
    return 1
  }
  if (!fs.existsSync(jsc)) {
    console.error(`o teste de carga precisa do jsc do macOS (${jsc})`)
    return 1
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hexgym-load-'))
  try {
    const files = {
      engine: path.join(tmp, 'hexengine.js'), doc: path.join(tmp, 'state.json'), measure: path.join(tmp, 'measure.js'),
      en: path.join(tmp, 'en.json'), lang: tag === 'en' ? '' : path.join(tmp, 'lang.json'), tag,
    }
    fs.writeFileSync(files.engine, readEngine(ROOT))
    // Os pacotes descomprimidos, como o Swift os passa ao motor (o jsc não descomprime).
    const unpacked = lang => zlib.inflateRawSync(fs.readFileSync(path.join(ROOT, LANGS_DIR, packs[lang].file)))
    fs.writeFileSync(files.en, unpacked('en'))
    if (files.lang) fs.writeFileSync(files.lang, unpacked(tag))
    fs.writeFileSync(files.doc, JSON.stringify({ ...withProgramme(padHistory(buildDemoState(), total)), reminder: LOAD_REMINDER }))
    fs.writeFileSync(files.measure, `${measure.toString()}\nmeasure(arguments[0], arguments[1], Number(arguments[2]), arguments[3], arguments[4], arguments[5], arguments[6], arguments[7], Number(arguments[8]))\n`)
    const runs = []
    for (let i = 0; i < RUNS; i++) runs.push(runJsc(jsc, files))
    const bad = runs.find(r => r.workouts !== total)
    if (bad) throw new Error(`o jsc abriu ${bad.workouts} treinos, e o histórico tem ${total}`)
    const results = {
      evaluate: median(runs.map(r => r.evaluate)),
      language: median(runs.map(r => r.language)),
      restore: median(runs.map(r => r.restore)),
      tick: median(runs.map(r => r.tick)),
      reads: median(runs.map(r => r.reads)),
      fatigue: median(runs.map(r => r.fatigue)),
      catalogue: median(runs.map(r => r.catalogue)),
      search: median(runs.map(r => r.search)),
      searchAfterRestore: median(runs.map(r => r.searchAfterRestore)),
      catalogueAfterAliases: median(runs.map(r => r.catalogueAfterAliases)),
      searchAfterAliases: median(runs.map(r => r.searchAfterAliases)),
      programmes: median(runs.map(r => r.programmes)),
      rotation: median(runs.map(r => r.rotation)),
      challenges: median(runs.map(r => r.challenges)),
      reminderPlan: median(runs.map(r => r.reminderPlan)),
      progress: median(runs.map(r => r.progress)),
      exercise: median(runs.map(r => r.exercise)),
      listed: runs[0].listed,
      structuredClone: runs.every(r => r.structuredClone),
    }
    const over = overBudget(results, slack)
    console.log(table(results, runs, { total, slack, tag }))
    console.log('')
    if (over.length) console.log(`Fora das metas:\n${over.map(o => `- ${o}`).join('\n')}`)
    else console.log('Dentro das metas.')
    if (env[COUNT_FILE]) {
      const passed = METAS.length - over.length
      fs.writeFileSync(env[COUNT_FILE], `# tests ${METAS.length}\n# pass ${passed}\n# fail ${over.length}\n`)
    }
    return over.length ? 1 : 0
  } catch (e) {
    console.error(`o teste de carga não saiu: ${e.message}`)
    return 1
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

// Chamado como script, e não importado: as duas pontas passam pelo realpath. Um argv[1] que não
// existe (node -e, por exemplo) quer dizer que não é este arquivo.
function isMain() {
  try {
    return Boolean(process.argv[1]) && fs.realpathSync(process.argv[1]) === SELF
  } catch {
    return false
  }
}

if (isMain()) process.exitCode = await main(process.argv.slice(2))
