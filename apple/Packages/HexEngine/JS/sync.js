// A sincronização do openGym no documento aberto (Task 2 do plano da frente 5A, escolhas 1, 5, 7 e
// 16). As decisões são as do frontend/src/lib/sync-client.js, que reproduz o store/useStore.js do
// openGym 1.4.6; aqui elas recebem o documento aberto do runtime.js, e entra e sai texto JSON, como
// em todo o motor. O transporte é do Swift (Sync.swift no HexEngine, o coordenador da Task 6).
//
// O documento aberto só é trocado quando a decisão traz uma cópia nova, e pelo open do runtime.js,
// que registra os exercícios personalizados e os apelidos dela, como o persist do useStore.js.
//
// A resposta de uma decisão é { changed, base, owed, push, force, confirmed, ask } (o sync-client.js
// explica cada um), mais:
//   kept         a cópia do aparelho para guardar, no texto que o app grava (só na adoção, com
//                "Usar só o do servidor");
//   pre          o que a adoção registrou ao começar, para a próxima tentativa (só na adoção, com a
//                pergunta aberta ou sem resposta do servidor);
//   fingerprint  a impressão digital do documento que ficou aberto, quando a decisão confirma que o
//                aparelho e o servidor têm a mesma cópia (no afterPull e na adoção). Depois de um
//                PUT, a que vale é a da cópia enviada, que o Swift pega junto do corpo (Sync.swift).
// O instante now, em ms, vem do Swift, como nas ações.

import { stateJson } from '../../../../frontend/src/lib/state-json.js'
import { syncFingerprint as fingerprintOf } from '../../../../frontend/src/lib/sync-changes.js'
import { adoptAfterPairing, afterPull, afterPush, needsPull, pushBody, unsynced } from '../../../../frontend/src/lib/sync-client.js'

// O documento aberto, que o runtime.js entrega (bindDocument): opened() devolve ele, ou lança antes
// do primeiro; open(doc) troca ele.
let host = null
export function bindDocument(h) {
  host = h
}
const opened = () => {
  if (!host) throw new Error('HexEngine: o sync.js não recebeu o documento aberto')
  return host.opened()
}

// A impressão digital do último documento pedido, guardada pela identidade dele, como o fpOf do
// confirmed do useStore.js: confirmar de novo a mesma cópia não refaz a conta dos 1.040 treinos.
let fpOf = null
let fpText = null
function fingerprint(S) {
  if (fpOf !== S) {
    fpText = JSON.stringify(fingerprintOf(S))
    fpOf = S
  }
  return fpText
}

// Um texto JSON de uma base, de uma resposta ou das opções, ou null para "null".
const parsed = text => JSON.parse(text)

// Um objeto em texto JSON com os documentos (state, kept) no texto que o app grava (stateJson), que
// reaproveita o JSON do histórico quando ele é o mesmo objeto da última vez.
function withDocuments(meta, docs) {
  const parts = Object.entries(docs).filter(([, v]) => v != null).map(([k, v]) => `${JSON.stringify(k)}:${stateJson(v)}`)
  const rest = JSON.stringify(meta)
  if (rest !== '{}') parts.push(rest.slice(1, -1))
  return `{${parts.join(',')}}`
}

// Aplica a decisão ao documento aberto e devolve o texto da resposta. withFingerprint diz se a
// impressão digital vai junto quando a decisão confirma.
function settle(S, d, withFingerprint) {
  const changed = d.state !== S
  if (changed) host.open(d.state)
  const meta = { changed, base: d.base, owed: d.owed, push: d.push, force: d.force, confirmed: d.confirmed, ask: d.ask }
  if (d.pre) meta.pre = d.pre
  const out = withDocuments(meta, { kept: d.kept })
  if (!(withFingerprint && d.confirmed)) return out
  return `${out.slice(0, -1)},"fingerprint":${fingerprint(opened())}}`
}

// O corpo do PUT /api/data, com a base que o Swift guardou: a cópia sem o treino em andamento.
export function syncPushBody(baseJson) {
  const { state, ...rest } = pushBody(opened(), parsed(baseJson))
  return withDocuments(rest, { state })
}

// Depois do PUT: sentTs é o _ts da cópia enviada (o state._ts do corpo), attempt conta os 409
// seguidos, de 0 a 2.
export function syncAfterPush(sentTs, baseJson, replyJson, attempt, now) {
  const S = opened()
  return settle(S, afterPush(S, { _ts: sentTs }, parsed(baseJson), parsed(replyJson), attempt, now), false)
}

// Depois do GET /api/data.
export function syncAfterPull(baseJson, owed, replyJson, now) {
  const S = opened()
  return settle(S, afterPull(S, parsed(baseJson), owed, parsed(replyJson), now), true)
}

// Depois do GET /api/data/rev: true quando é preciso o GET /api/data. Uma mudança do documento
// aberto depois da base conta como devida.
export function syncNeedsPull(baseJson, owed, revReplyJson) {
  return JSON.stringify(needsPull(parsed(baseJson), owed, parsed(revReplyJson), opened()))
}

// A adoção depois do pareamento, com as opções { sameAccount, pre, choice }.
export function syncAdopt(baseJson, owed, replyJson, optionsJson, now) {
  const S = opened()
  const options = parsed(optionsJson) || {}
  return settle(S, adoptAfterPairing(S, parsed(baseJson), owed, parsed(replyJson), { ...options, now }), true)
}

// O que o documento aberto tem que o servidor não viu, contra a impressão digital guardada (ou
// null), com o devido e a base: { owed, count }.
export function syncUnsynced(fingerprintJson, owed, baseJson) {
  return JSON.stringify(unsynced(opened(), parsed(fingerprintJson), owed, parsed(baseJson ?? 'null')))
}

// A impressão digital do documento aberto, para guardar quando o aparelho e o servidor concordam.
export function syncFingerprint() {
  return fingerprint(opened())
}
