// O que o Swift chama no motor (seção 8.2 do design doc). O script do motor põe o que este módulo
// exporta no global HexEngine, junto com call = makeCall(__modules) e os __modules
// (scripts/build-hexgym-engine.mjs). Entra e sai sempre texto JSON. O documento de dados fica
// aqui dentro, aberto uma vez, e não vai e volta a cada chamada.
import { CATALOGUE, healCustomEx, registerCustom } from '../../../../frontend/src/lib/exercises.js'
import { aliasSnapshot, registerExerciseAliases } from '../../../../frontend/src/lib/exercise-aliases.js'
import { freshState, stateFromSaved } from '../../../../frontend/src/lib/state-core.js'
import { stateJson } from '../../../../frontend/src/lib/state-json.js'
import * as actions from './actions.js'
import * as library from './library.js'
import * as numbers from './numbers.js'
import * as measure from './measure.js'
import * as motivation from './motivation.js'
import * as plans from './plans.js'
import * as session from './session.js'
import * as weight from './weight.js'
import * as workouts from './workouts.js'
import { decodeValue, encodeValue } from './values.js'

// O idioma das telas, dos nomes e dos passos (language.js), que o load() do Swift chama com os
// pacotes de Resources/langs. Não muda o documento.
export { setLanguage } from './language.js'

// A resposta de um fetch do motor, que o Swift entrega pelo id do pedido (host-web.js, issue #26).
// Fora do JavaScriptCore, sem a ponte, não há pedido esperando, e ela não faz nada.
export { settleFetch as __settleFetch } from './host-web.js'

// O documento aberto; null antes do primeiro.
let current = null

// O tamanho do catálogo e a versão do openGym de que o script saiu ("dev" fora do build, que
// define o __APP_VERSION__ como o vite.config.js do app).
export function info() {
  return JSON.stringify({ exercises: CATALOGUE.length, openGymVersion: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev' })
}

// Os apelidos como o registerExerciseAliases guarda: o mapa, ou {} no lugar do que não é um.
const aliasMap = map => (map && typeof map === 'object' && !Array.isArray(map) ? map : {})

// Cada troca de documento faz o que o boot do app web faz depois de ler a cópia salva
// (store/useStore.js): cura os exercícios personalizados e registra eles e os apelidos, que
// ficam no módulo e não no documento. Sem isso, valeriam os do documento anterior. Os apelidos só
// são registrados quando mudaram de conteúdo: o índice da busca do openGym (corpusOf,
// lib/exercises.js) compara o mapa registrado pela identidade e se refaz inteiro quando ele é
// outro objeto, e todo restore traz um objeto novo, mesmo com os mesmos apelidos. Refazer custava
// mais de 100 ms na primeira busca depois de um restore, no jsc sem JIT (engine-load.mjs).
function open(doc) {
  doc.customEx = healCustomEx(doc.customEx)
  registerCustom(doc.customEx)
  if (JSON.stringify(aliasMap(doc.exAliases)) !== JSON.stringify(aliasSnapshot())) registerExerciseAliases(doc.exAliases)
  current = doc
}

// O primeiro uso, como o do app web (freshState), sem o lang: o HexGym segue o idioma do aparelho
// e nunca grava o lang no documento compartilhado (escolha 4 do plano da fase 2), para não mudar o
// idioma do openGym de quem usa os dois. O langAuto fica: no openGym, ele quer dizer que ninguém
// escolheu o idioma, e o openGym então usa o do navegador (lib/default-lang.js) em vez de gravar um.
export function freshDocument() {
  const doc = freshState()
  delete doc.lang
  open(doc)
  return document()
}

// Uma cópia salva, lida como o app web lê a do aparelho: as chaves dela por cima do DEF, e as
// que esta versão não conhece ficam como estão. O lang fica como veio: o stateFromSaved põe o do
// DEF, ou o detectado, numa cópia sem ele, e o HexGym não grava nenhum (escolha 4). Texto que não é
// JSON lança o SyntaxError do JSON.parse; o documento aberto continua o mesmo.
export function restore(json) {
  const saved = JSON.parse(json)
  if (saved === null || typeof saved !== 'object' || Array.isArray(saved)) throw new TypeError('HexEngine: o documento não é um objeto JSON')
  const doc = stateFromSaved(saved)
  if (Object.hasOwn(saved, 'lang')) doc.lang = saved.lang
  else delete doc.lang
  open(doc)
}

// O documento aberto, no mesmo texto que o app web grava (lib/state-json.js).
export function document() {
  return stateJson(opened())
}

// O documento aberto, ou o erro de antes do primeiro.
function opened() {
  if (!current) throw new Error('HexEngine: nenhum documento aberto')
  return current
}

// A biblioteca (library.js) sobre o documento aberto, para as telas do app: o catálogo, a busca, o
// detalhe de um exercício e as opções dos filtros. A busca recebe o texto JSON da LibraryQuery do
// Swift.
export function catalogue() {
  return JSON.stringify(library.catalogue(opened()))
}

export function search(queryJson) {
  return JSON.stringify(library.search(opened(), JSON.parse(queryJson)))
}

export function exercise(id) {
  return JSON.stringify(library.exercise(opened(), id))
}

export function facets() {
  return JSON.stringify(library.facets(opened()))
}

// As ações sobre o documento aberto (actions.js), com o carimbo do openGym. Recebe o texto JSON da
// EngineAction do Swift e o instante em ms, troca o documento aberto quando a ação mudou alguma
// coisa e devolve { changed, result }. Uma ação inválida lança TypeError, e o documento aberto fica
// o mesmo. Nenhuma ação mexe nos personalizados nem nos apelidos, então não há o que registrar de
// novo (open).
export function apply(actionJson, now) {
  const { doc, changed, result } = actions.apply(opened(), JSON.parse(actionJson), now)
  current = doc
  return JSON.stringify({ changed, result })
}

// As leituras das telas, sem mudar nada: as rotinas, a semana, os ajustes, os planos prontos e os
// dias que um plano pronto troca (uma lista de dias, ou null para um plano que não existe).
export function routines() {
  return JSON.stringify(actions.routines(opened()))
}

export function week() {
  return JSON.stringify(actions.week(opened()))
}

export function settings() {
  return JSON.stringify(actions.settings(opened()))
}

export function starterPlans() {
  return JSON.stringify(actions.starterPlans())
}

export function starterPlanChanges(planId) {
  return JSON.stringify(actions.starterPlanChanges(opened(), planId))
}

// Os programas e o rodízio (plans.js), sem mudar nada, no instante now em ms: a lista dos programas
// (o que está andando, os do perfil e os prontos), um programa pelo id (ou null) e o rodízio. As ações
// deles são as programme.*, schedule.mode e rotation.* do apply.
export function programmes(now) {
  return JSON.stringify(plans.programmes(opened(), now))
}

export function programme(id, now) {
  return JSON.stringify(plans.programme(opened(), id, now))
}

export function rotation(now) {
  return JSON.stringify(plans.rotation(opened(), now))
}

// Os desafios do mês, as medalhas, os módulos, o lembrete e o empurrão, e o status da academia
// (motivation.js), sem mudar nada: os desafios do mês local do now (ms), a estante das medalhas, os
// módulos, as notificações dos próximos days dias a partir do now, e o que o lembrete de academia precisa
// saber no now, com as duas preferências do aparelho (leaveGym, true, false ou null, e graceMin, em
// minutos). As ações deles são as challenges.*, module.* e reminder.set do apply.
export function challenges(now) {
  return JSON.stringify(motivation.challenges(opened(), now))
}

export function medals() {
  return JSON.stringify(motivation.medals(opened()))
}

export function modules() {
  return JSON.stringify(motivation.modules(opened()))
}

export function reminderPlan(now, days) {
  return JSON.stringify(motivation.reminderPlan(opened(), now, days))
}

export function gymStatus(now, leaveGym, graceMin) {
  return JSON.stringify(motivation.gymStatus(opened(), now, leaveGym, graceMin))
}

// O treino em andamento (session.js), com o controlador do openGym e o carimbo do update(). Recebe o
// texto JSON da SessionAction do Swift e o instante em ms, troca o documento aberto quando a ação
// mudou alguma coisa e devolve { changed, effects, result }. Uma ação inválida lança TypeError, e o
// documento aberto fica o mesmo. Nenhuma ação do treino mexe nos personalizados nem nos apelidos.
export function sessionApply(actionJson, now) {
  const { doc, changed, effects, result } = session.apply(opened(), JSON.parse(actionJson), now)
  current = doc
  return JSON.stringify({ changed, effects, result })
}

// As leituras das telas do treino, sem mudar nada, no instante em ms: o treino em andamento (ou
// null), a tela inicial e a Live Activity (ou null).
export function activeWorkout(now) {
  return JSON.stringify(session.activeWorkout(opened(), now))
}

export function home(now) {
  return JSON.stringify(session.home(opened(), now))
}

export function liveActivity(now) {
  return JSON.stringify(session.liveActivity(opened(), now))
}

// Os eventos dos botões da Live Activity, em texto JSON, escoados no instante now em ms. Devolve
// { applied, effects } e troca o documento aberto quando algum evento mudou o treino.
export function liveEvents(eventsJson, now) {
  const { doc, applied, effects } = session.liveEvents(opened(), JSON.parse(eventsJson), now)
  current = doc
  return JSON.stringify({ applied, effects })
}

// O histórico (workouts.js), sem mudar nada: uma página da lista, pelo texto JSON da consulta
// { before?, limit } do Swift, e o detalhe de um treino pela chave (ou null). Apagar um treino é a
// ação workout.delete do apply.
export function history(queryJson) {
  return JSON.stringify(workouts.history(opened(), JSON.parse(queryJson)))
}

export function workoutDetail(key) {
  return JSON.stringify(workouts.workoutDetail(opened(), key))
}

// O peso do corpo (weight.js), sem mudar nada: o resumo do Progresso e do Início, com o intervalo em
// dias (0 para tudo) e o instante em ms; o começo da folha de pesar num dia; se o "Começar treino"
// abre a folha; e se um peso digitado está longe da última pesagem. As pesagens, a meta e o ritmo
// mudam pelas ações do apply (actions.js).
export function bodyweight(range, now) {
  return JSON.stringify(weight.bodyweight(opened(), { range, now }))
}

export function weighInForm(d, now) {
  return JSON.stringify(weight.weighInForm(opened(), { d, now }))
}

export function weighInBeforeWorkout() {
  return JSON.stringify(weight.weighInBeforeWorkout(opened()))
}

export function weighInCheck(w) {
  return JSON.stringify(weight.weighInCheck(opened(), { w }))
}

// Os números do Progresso (numbers.js), sem mudar nada: o resumo da visão geral, a atividade do ano
// ('time' ou 'vol'), os exercícios com histórico, o progresso de um exercício (a métrica ou null, o
// intervalo em dias, 0 para tudo), a calculadora de 1RM (o RIR e a fórmula podem ser null), o esforço
// e o tempo por exercício nos últimos dias (0 para tudo), o equilíbrio estrutural (o modelo ou null),
// o relatório ('7d', '4w', '3m' ou 'custom', com o começo e o fim ou null) e as regras da sequência. O
// instante é em ms. A regra da sequência, as metas de cardio e o exercício de um papel mudam pelas
// ações do apply (actions.js).
export function progressSummary(now) {
  return JSON.stringify(numbers.progressSummary(opened(), { now }))
}

export function activity(metric, now) {
  return JSON.stringify(numbers.activity(opened(), { metric, now }))
}

export function exercisesWithHistory(query) {
  return JSON.stringify(numbers.exercisesWithHistory(opened(), { query }))
}

export function exerciseProgress(exId, metric, range, now) {
  return JSON.stringify(numbers.exerciseProgress(opened(), { exId, metric, range, now }))
}

export function oneRepMax(w, r, rir, formula) {
  return JSON.stringify(numbers.oneRepMax(opened(), { w, r, rir, formula }))
}

export function effort(days, now) {
  return JSON.stringify(numbers.effort(opened(), { days, now }))
}

export function exerciseTime(days, now) {
  return JSON.stringify(numbers.exerciseTime(opened(), { days, now }))
}

export function structuralBalance(template) {
  return JSON.stringify(numbers.structuralBalance(opened(), { template }))
}

export function report(range, from, to, now) {
  return JSON.stringify(numbers.report(opened(), { range, from, to, now }))
}

export function streakRules() {
  return JSON.stringify(numbers.streakRules(opened()))
}

// As medidas do corpo (measure.js), sem mudar nada: a tela de medidas, com a medida escolhida (a
// chave, ou null para a do openGym), o intervalo em dias (0 para tudo) e o instante em ms; e a folha
// de editar a medição de um dia (ou null). As medições, os campos e o measureUnit mudam pelas ações
// do apply (actions.js).
export function measurements(key, range, now) {
  return JSON.stringify(measure.measurements(opened(), { key, range, now }))
}

export function measurementEntry(d) {
  return JSON.stringify(measure.measurementEntry(opened(), d))
}

// O nome de uma função é "<caminho do módulo>#<export>", como "frontend/src/lib/onerm.js#estimate1RM".
function lookup(modules, name) {
  const at = typeof name === 'string' ? name.lastIndexOf('#') : -1
  const file = at < 0 ? '' : name.slice(0, at)
  const key = at < 0 ? '' : name.slice(at + 1)
  const mod = Object.hasOwn(modules, file) ? modules[file] : null
  const fn = mod && Object.hasOwn(mod, key) ? mod[key] : undefined
  if (fn === undefined) throw new Error(`HexEngine: não existe ${name}`)
  if (typeof fn !== 'function') throw new TypeError(`HexEngine: ${name} não é uma função`)
  return fn
}

// call(name, argsJson) roda uma função dos módulos. argsJson é a lista dos argumentos, na troca
// de values.js; a resposta traz o que a função devolveu e os argumentos depois da chamada, para
// mostrar o que ela mudou neles.
export function makeCall(modules) {
  return function call(name, argsJson) {
    const fn = lookup(modules, name)
    const args = decodeValue(JSON.parse(argsJson))
    if (!Array.isArray(args)) throw new TypeError(`HexEngine: os argumentos de ${name} não são uma lista JSON`)
    const returned = fn(...args)
    return JSON.stringify(encodeValue({ returned, args }))
  }
}
