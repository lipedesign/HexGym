// As decisões do cliente de sincronização do openGym, puras (Task 2 do plano da frente 5A do
// HexGym, escolhas 1, 5, 7 e 16). O app web segue com o store/useStore.js; este módulo é do HexGym,
// que roda as mesmas decisões no motor (apple/Packages/HexEngine/JS/sync.js) e deixa o transporte
// para o Swift. Nada aqui lê o relógio, a rede ou o armazenamento, e nada muda o que recebe: o
// instante (now, em ms) vem de fora, e cada decisão devolve uma cópia nova ou a mesma que recebeu.
//
// Reproduz estas linhas do store/useStore.js do openGym 1.4.6 (upstream/main 97f0c91), para o PR de
// sync com o openGym comparar (seção 8.11 do design doc):
//   writeSync, dropSync, localChanged      linhas 207 a 217
//   refused                                linha 250
//   persist, o carimbo do _ts              linha 429
//   checkRev                               linhas 500 a 523 (needsPull)
//   mergeInto                              linhas 542 a 563
//   carryActive                            linhas 568 a 572
//   adopt                                  linha 574
//   doPush                                 linhas 577 a 658 (pushBody e afterPush)
//   runAdopt                               linhas 1055 a 1181 (adoptAfterPairing)
//   splitByPre e preOf                     linhas 1185 a 1205
//   pullState                              linhas 1619 a 1679 (afterPull)
//   unsyncedChanges                        linhas 1701 a 1708 (unsynced, sem a mídia)
//
// A base é { rev, ts, wid } (o wid só quando o servidor deu um), ou null, como o writeSync grava. A
// resposta do servidor chega como { status, ... }: { status: 200, state, rev } do GET /api/data,
// { status: 200, rev, wid } do GET /api/data/rev e do PUT, { status: 409, rev, state } do PUT
// recusado, { status: <código HTTP>, code? } de outro erro e { status: 'error', code } quando não
// houve resposta (sem rede, DNS, tempo).
//
// Cada decisão devolve { state, base, owed, push, force, confirmed, ask }:
//   state      a cópia que fica no aparelho: a mesma que veio, quando nada muda, ou uma nova;
//   base       a base dela;
//   owed       se ela deve alguma coisa ao servidor; toda decisão com push sai com owed, porque a
//              cópia só deixa de ser devida quando o PUT chega (no useStore.js, o localChanged diz o
//              mesmo pelo _ts);
//   push       se um PUT deve sair já, com o pushBody da cópia e da base novas;
//   force      se esse PUT vai sem baseRev, por cima do que o servidor tem (o forceNext): o Swift
//              manda o pushBody com a base null (o pushReplacing(rev: nil, ...) da Task 6);
//   confirmed  se o aparelho e o servidor ficaram com a mesma cópia (o confirmed do useStore.js),
//              quando a impressão digital do syncFingerprint é guardada de novo;
//   ask        a pergunta da adoção (localExtras), ou null.
// A adoção acrescenta kept (a cópia do aparelho para guardar, escolha 5) e pre.
//
// O que fica de fora, de propósito: a cópia legada do app v1.3.9 (liftLegacy e o stamped falso,
// escolha 16: o HexGym nunca teve uma), as abas do navegador (joinSaved, takeSaved), as sessões
// trocadas no meio de um pedido (isCurrent: o coordenador da Task 6 descarta a resposta velha), o
// gzip e os avisos da tela.
//
// Uma regra do HexGym que o useStore.js não tem: o HexGym nunca escreve o lang no documento
// compartilhado (escolha 4 do plano da fase 2). Uma cópia montada sobre o DEF leva o lang só quando
// a de origem tinha um, como o restore do runtime.js; sem isso, o 'en' do DEF subiria para o
// servidor e trocaria o idioma do openGym de quem nunca escolheu um.

import { DEF, clone, hasData, restoredStateFor } from './state-core.js'
import { entryKey, highestStamp, inUnitOf, localExtras, mergeStates, resetIdsOf } from './sync-merge.js'
import { countChanges } from './sync-changes.js'
import { sanitizeAccent } from './accent.js'
import { refillIfComplete } from './rotation.js'
import { isoOf } from './format.js'

const isMap = v => v !== null && typeof v === 'object' && !Array.isArray(v)

// A base como o writeSync grava: o ts 0 quando falta, e o wid só quando é texto.
const baseOf = (rev, ts, wid) => ({ rev, ts: ts || 0, ...(typeof wid === 'string' ? { wid } : {}) })

// Uma decisão: a cópia, a base, o owed e o resto como em nenhuma ação. Um push sempre deixa a cópia
// devida.
function decision(state, base, owed, extra = {}) {
  const out = { state, base, owed: !!owed, push: false, force: false, confirmed: false, ask: null, ...extra }
  if (out.push) out.owed = true
  return out
}

// As chaves de x por cima do DEF, como o Object.assign(clone(DEF), x) do useStore.js, sem o lang do
// DEF quando x não tem um (o cabeçalho).
function overDef(x) {
  const out = Object.assign(clone(DEF), x)
  if (!isMap(x) || !Object.hasOwn(x, 'lang')) delete out.lang
  return out
}

// O carimbo de uma cópia que entra pelo persist com carimbo: depois da base e de agora.
const stamped = (S, base, now) => Math.max(now, (base?.ts || 0) + 1, Number(S._ts) || 0)

// Se a cópia mudou desde a base: o localChanged do useStore.js.
export const localChanged = (S, base) => !!base && (Number(S?._ts) || 0) > (base.ts || 0)

// Um servidor que recusou este aparelho: o token recusado ou o celular sem pareamento. O 401 do
// Cloudflare Access não é recusa (#1529 do openGym).
const refused = r => (r?.status === 401 && r?.code !== 'cf-access') || r?.code === 'not-paired'

/**
 * O treino em andamento de `from`, levado para a cópia `to`, na unidade dela: o carryActive do
 * useStore.js. Uma troca que só mudou o rótulo (unitSet.convert false) só troca o rótulo.
 */
export function carryActive(from, to) {
  const a = from?.active || null
  const fu = from?.unit || 'kg', tu = to?.unit || 'kg'
  return !a || fu === tu ? a : inUnitOf({ unit: fu, active: a }, to).active
}

// As duas cópias mudaram: o mergeInto do useStore.js. Junta as entradas das duas (a cópia mais nova
// decide o resto), leva o treino em andamento, recomeça a passada do rodízio que a junção deixou
// completa e carimba a cópia (o persist com carimbo). A base fica com o ts de antes, para a cópia
// juntada contar como não enviada até o PUT chegar.
function mergeInto(local, remote, rev, base, now) {
  const merged = overDef(mergeStates(local, remote))
  merged.active = carryActive(local, merged)
  if (refillIfComplete(merged, isoOf(new Date(now)), now)) merged.edited = { ...(merged.edited || {}), queue: Math.max(now, highestStamp(merged) + 1) }
  merged._ts = stamped(merged, base, now)
  return { state: merged, base: rev == null ? null : baseOf(rev, base?.ts || 0, remote?._wid) }
}

// A cópia do servidor como a deste aparelho, com o treino daqui: o takeServer do runAdopt e o ramo
// "não mudou aqui" do pullState.
function serverCopy(S, state) {
  const copy = sanitizeAccent(overDef(state))
  copy.active = carryActive(S, copy)
  return copy
}

// O restoredStateFor do state-core.js, sem o lang do DEF (o cabeçalho).
function restored(S, remote, dirty) {
  const next = restoredStateFor(S, remote, dirty)
  if (next && !Object.hasOwn(remote, 'lang')) delete next.lang
  return next
}

/**
 * O corpo do PUT /api/data: a cópia sem o treino em andamento (escolha 7; o servidor apagaria, e
 * assim ele nem viaja), carimbada por este cliente, contra a base. Sem base, vai sem baseRev, por
 * cima do que o servidor tem: é assim que sai um PUT com force.
 */
export function pushBody(S, base) {
  const { active, ...state } = S
  const body = { state, stamped: true }
  if (base) {
    body.baseRev = base.rev
    if (base.wid) body.baseWid = base.wid
  }
  return body
}

/**
 * Depois de um PUT: o fim do doPush. `sent` é a cópia que foi (basta o _ts dela) e `attempt` conta
 * os 409 seguidos, de 0 a 2. No 200, a base vai para a revisão nova, com o _ts do que foi; no 409 com
 * attempt < 2, junta com a cópia do servidor e manda de novo contra a revisão dele; no terceiro 409
 * e em todo erro, a cópia fica como está, devida, e a próxima checagem tenta de novo.
 */
export function afterPush(S, sent, base, reply, attempt, now) {
  const status = reply?.status
  if (status === 200) {
    // Um servidor de antes das revisões responde sem rev: não há base para segurar o próximo PUT.
    const next = reply.rev == null ? null : baseOf(reply.rev, sent?._ts, reply.wid)
    return decision(S, next, false, { confirmed: true })
  }
  if (status === 409 && attempt < 2) {
    const merged = mergeInto(S, reply.state, reply.rev || 0, base, now)
    return decision(merged.state, merged.base, true, { push: true })
  }
  return decision(S, base, true)
}

/**
 * Depois do GET /api/data: as decisões do pullState, na mesma ordem. `owed` é o devido do aparelho
 * (o dirty do useStore.js: um PUT que falhou, ou uma mudança feita enquanto o app abria).
 */
export function afterPull(S, base, owed, reply, now) {
  // Sem resposta, ou com erro: fica o daqui, e a próxima checagem tenta de novo.
  if (reply?.status !== 200) return decision(S, base, owed)
  const { state, rev } = reply
  const dirty = !!owed
  // Um servidor de antes das revisões: a regra antiga, o _ts mais novo vence (escolha 16).
  if (rev == null) {
    const next = restored(S, state, dirty)
    if (next) return decision(next, null, owed, { confirmed: true })
    if (hasData(S)) return decision(S, null, true, { push: true })
    return decision(S, null, owed)
  }
  // Sem base: o primeiro pull deste aparelho. A cópia mais nova vence, menos a devida, que é juntada.
  if (!base) {
    if (dirty && state) {
      const merged = mergeInto(S, state, rev, base, now)
      return decision(merged.state, merged.base, true, { push: true })
    }
    const next = restored(S, state, false)
    if (next) return decision(next, baseOf(rev, next._ts, next._wid), false, { confirmed: true })
    if (hasData(S)) return decision(S, baseOf(rev, 0, state?._wid), true, { push: true })
    return decision(S, baseOf(rev, state?._ts || 0, state?._wid), owed, { confirmed: true })
  }
  // O documento do servidor, e se ele descende do que esta cópia sincronizou por último: um que não
  // descende (um backup restaurado, uma escrita perdida) nunca é tomado como está; é juntado e
  // enviado (Foco 4 da revisão).
  const wid = state?._wid
  const serverMoved = rev !== base.rev || (!!base.wid && !!wid && wid !== base.wid)
  const descends = !base.wid || !wid || wid === base.wid || (Array.isArray(state?._wids) && state._wids.includes(base.wid))
  const changed = dirty || localChanged(S, base)
  if (!serverMoved) return changed ? decision(S, base, true, { push: true }) : decision(S, base, owed, { confirmed: true })
  if (!state) {
    const next = baseOf(rev, 0)
    return hasData(S) ? decision(S, next, true, { push: true }) : decision(S, next, owed)
  }
  if (!descends || changed) {
    const merged = mergeInto(S, state, rev, base, now)
    return decision(merged.state, merged.base, true, { push: true })
  }
  // Nada mudou aqui: a cópia do servidor, com o treino daqui (o adopt).
  const next = serverCopy(S, state)
  return decision(next, baseOf(rev, next._ts, next._wid), false, { confirmed: true })
}

/**
 * Depois do GET /api/data/rev: o checkRev. True quando é preciso o GET /api/data: sem base, com
 * algo devido (o owed, ou a cópia S mudada desde a base), com a revisão ou o wid do servidor
 * mudados, ou num servidor sem a rota. Sem resposta, ou com este aparelho recusado, não há o que
 * buscar.
 */
export function needsPull(base, owed, revReply, S = null) {
  if (!base || owed || (S && localChanged(S, base))) return true
  const status = revReply?.status
  if (status === 200) return revReply.rev !== base.rev || (!!base.wid && !!revReply.wid && revReply.wid !== base.wid)
  if (status === 'error' || refused(revReply)) return false
  // Um servidor que não tem a rota (uma API mais velha): o pull inteiro conhece o protocolo antigo.
  return true
}

// Os campos da adoção que o pre registra, como o ADOPT_FIELDS do useStore.js.
const ADOPT_FIELDS = ['workouts', 'bodyweight', 'customEx']

/** O que uma adoção registra ao começar: os nomes das entradas de cada campo (o preOf). */
export function preOf(S) {
  const ids = resetIdsOf(S)
  return Object.fromEntries(ADOPT_FIELDS.map(f => [f, ids[f] || []]))
}

/**
 * Os treinos, as pesagens e os exercícios personalizados de S separados pelo pre: before tem o que
 * havia quando a adoção começou; later (null quando não há nada) o registrado depois, com os
 * personalizados que os treinos dele usam, na unidade de S. O splitByPre do useStore.js.
 */
export function splitByPre(S, pre) {
  const before = { ...S }
  const later = { _ts: S._ts, unit: S.unit, ...(S.unitSet ? { unitSet: S.unitSet } : {}) }
  let any = false
  for (const f of ADOPT_FIELDS) {
    const had = new Set(Array.isArray(pre?.[f]) ? pre[f] : [])
    const xs = Array.isArray(S[f]) ? S[f].filter(x => x != null) : []
    before[f] = xs.filter(x => had.has(entryKey(f, x)))
    later[f] = xs.filter(x => !had.has(entryKey(f, x)))
    if (later[f].length) any = true
  }
  if (!any) return { before, later: null }
  const used = new Set(later.workouts.flatMap(w => (Array.isArray(w?.entries) ? w.entries : []).map(e => e?.id)))
  later.customEx = [...later.customEx, ...before.customEx.filter(c => used.has(c.id))]
  return { before, later }
}

// Se há o que perguntar: o askAbout do runAdopt.
const anyExtra = x => !!(x.workouts || x.bodyweight || x.customEx || x.routines || x.setup)

/**
 * A adoção depois do pareamento: o runAdopt, sem a tela. `reply` é o GET /api/data; `sameAccount`
 * diz se esta cópia já era da conta (o aparelho pareado de novo); `pre` é o que a adoção registrou
 * ao começar (preOf), quando ela já tentou antes e não chegou ao servidor; `choice` é a resposta da
 * pergunta, 'merge' ("Juntar com o servidor") ou 'server' ("Usar só o do servidor").
 *
 * Com o que perguntar e sem choice, devolve ask (os números do localExtras) e pre, e não muda nada:
 * o Swift mostra a pergunta e chama de novo com a resposta e o GET /api/data lido de novo (o reread
 * do runAdopt). Em 'server', kept é a cópia do aparelho para guardar como "Este iPhone, antes de
 * conectar" (escolha 5). Sem resposta, nada muda, e pre vem para a próxima tentativa.
 */
export function adoptAfterPairing(S, base, owed, reply, { sameAccount = false, pre = null, choice = null, now } = {}) {
  if (reply?.status !== 200) return decision(S, base, owed, { pre: pre || preOf(S) })
  const { state, rev } = reply
  // Nada no servidor: a cópia daqui sobe por cima dele, sem pergunta (escolha 5).
  if (!state) {
    const next = rev != null ? baseOf(rev, 0) : base
    return hasData(S) ? decision(S, next, true, { push: true, force: true }) : decision(S, next, false, { confirmed: true })
  }
  const takeServer = () => {
    const copy = serverCopy(S, state)
    return decision(copy, rev != null ? baseOf(rev, copy._ts, copy._wid) : null, false, { confirmed: true })
  }
  if (sameAccount) {
    // A cópia já era da conta: só a que não tem nada seu desde a base toma a do servidor como está;
    // as outras são juntadas como um conflito entre dois aparelhos, e enviadas.
    if (!hasData(S) || (!owed && base && !localChanged(S, base))) return takeServer()
    const merged = mergeInto(S, state, rev, base, now)
    return decision(merged.state, merged.base, true, { push: true })
  }
  // A pergunta conta só o que esta cópia tinha quando a adoção começou; o registrado depois já é da
  // conta e é juntado de qualquer jeito.
  const extras = localExtras(pre ? splitByPre(S, pre).before : S, state)
  const asked = anyExtra(extras)
  if (asked && choice !== 'merge' && choice !== 'server') return decision(S, base, owed, { ask: extras, pre: pre || preOf(S) })
  const afterBase = (next, stamp) => {
    next._ts = stamp
    return decision(next, rev != null ? baseOf(rev, 0, state._wid) : null, true, { push: true })
  }
  if (asked && choice === 'merge') {
    // Os dois lados, com os ajustes e o plano da conta; um dia sem nada planejado na conta fica com o
    // do aparelho.
    const merged = overDef(mergeStates(state, S, { prefer: 'a' }))
    merged.active = carryActive(S, merged)
    for (const f of ['week', 'dayPlan']) {
      const mine = isMap(S[f]) ? S[f] : {}
      merged[f] = { ...mine, ...(merged[f] || {}) }
    }
    return afterBase(merged, stamped(merged, base, now))
  }
  // Só o do servidor: a cópia do aparelho fica guardada quando houve pergunta, e o registrado
  // depois do pre entra na do servidor.
  const later = pre ? splitByPre(S, pre).later : null
  const kept = asked && hasData(S) ? { kept: S } : {}
  const taken = takeServer()
  if (!later) return { ...taken, ...kept }
  // O carimbo vem depois da base da cópia do servidor, que já está no lugar (o adopt antes do persist).
  const merged = overDef(mergeStates(taken.state, later, { prefer: 'a' }))
  merged.active = taken.state.active || null
  return { ...afterBase(merged, stamped(merged, taken.base, now)), ...kept }
}

/**
 * O que este aparelho tem que o servidor não viu: o unsyncedChanges, sem a mídia. `fingerprint` é a
 * do syncFingerprint da última cópia em que os dois concordaram; `owed`, o devido; `base`, quando
 * vem, faz uma mudança depois dela contar como devida (o localChanged). count é quantas entradas
 * mudaram (mais uma para os ajustes e o plano), ou null sem impressão digital para comparar.
 */
export function unsynced(S, fingerprint, owed, base = null) {
  if (!owed && !localChanged(S, base)) return { owed: false, count: 0 }
  const count = countChanges(S, fingerprint)
  return { owed: count !== 0, count }
}
