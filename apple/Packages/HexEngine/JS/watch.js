// O resumo que o iPhone manda ao Apple Watch, no motor (Task 2 do plano da fase 4). É o protocolo 2
// do openGym 1.4.6, sem mudar um campo (escolha 2): o Snapshot versão 1 com o now, o acked, o restAt e
// o activeAt, cada série com o sid dela. No openGym, esse resumo sai do frontend/src/lib/watch-sync.js,
// dentro da página; o watch-sync.js importa módulos do navegador (o localStorage, o Capacitor, o i18n.js
// com o React) que o motor não leva, então as funções dele que o resumo usa vêm copiadas aqui, cada uma
// com a linha de lá, para o PR de sync com o openGym comparar (seção 8.11). O teste
// frontend/src/lib/watch-snapshot.parity.test.js confere que fazem o mesmo que o buildSnapshot de lá.
//
// O que vem do frontend/src/lib/watch-sync.js (as linhas do openGym 1.4.6, 97f0c91):
//   sidOk, newSid, needsSetIds, ensureSetIds   :200-230 (o id de cada série, #1162)
//   setStamp                                   :236
//   SNAPSHOT_VERSION                           :263
//   num                                        :278
//   bestCache e bestFor                        :302-313
//   stepOf                                     :317-320 (o passo cortado em 1,25 kg ou 2,5 lb)
//   sideRow e watchSet                         :322-339
//   watchEntry                                 :346-385 (o distance vai como cardio, track: distance)
//   buildReady                                 :392-424, sem os músculos e sem o folder (escolha 16)
//   buildSnapshot                              :442-485, sem o note, o pausedAt, o restPaused, o
//                                              restLeft e os músculos (escolha 16; o HexGym não pausa)
//   readyFor (a chave do ready guardado)       :1254-1261, com o dia e o idioma no lugar do todayISO()
//   o resumo vazio e o que vai junto           :1306-1308 e :1319-1339, sem o routinesHash, o streak, o
//                                              forgotten e o leftGymAt (escolha 16)
//   watchExtras                                :1170-1192, só o lang, o effort e o weighIn: false
//   SNAPSHOT_MAX_BYTES e fitSnapshot           :1053-1086, sem os três passos dos músculos
//   escapeAscii, asciiJson e iosBytes          :1088-1101
//   HEALTH_GONE_MAX e healthGoneFor            :1104-1118, com o prefixo hexgym-w- (seção 8.7)
// E do frontend/src/lib/watch-settings.js, que não importa nada do navegador e entra como está: o
// SHOW_DEFAULTS e o WATCH_DEFAULTS (:25-26) e o settingsForWatch (:117).
//
// Cada função é pura e não lê o relógio: o agora vem do Swift, em ms. As preferências do Watch e o
// estado da conversa (o acked, os descartados, o restAt e o activeAt) são do aparelho e chegam no
// extras, nunca no documento (Restrições globais, "O documento").
import { draftOf } from '../../../../frontend/src/lib/state-core.js'
import { stripBidi } from '../../../../frontend/src/lib/bidi.js'
import { groupRoutines, folderOf, isArchive } from '../../../../frontend/src/lib/routine-folders.js'
import { setBandsOf, bandText } from '../../../../frontend/src/lib/bands.js'
import { EXIDX, isAssisted } from '../../../../frontend/src/lib/exercises.js'
import { baseLang, getLang } from '../../../../frontend/src/lib/i18n-core.js'
import { modeOf, setLabel, lastEntryFor, effectiveRoutineIds, isBw, isPerSide, EFFORT, effortOf } from '../../../../frontend/src/lib/history.js'
import { isWarmupRow, isSideSet } from '../../../../frontend/src/lib/workout-model.js'
import { bestSetFor } from '../../../../frontend/src/lib/exercise-history.js'
import { weightIncrement } from '../../../../frontend/src/lib/progression.js'
import { sessionHistory } from '../../../../frontend/src/lib/backfill.js'
import { buildCombinedEntries, deriveSessionName } from '../../../../frontend/src/lib/session-merge.js'
import { isoOf, exerciseNameText } from '../../../../frontend/src/lib/format.js'
import { SHOW_DEFAULTS, WATCH_DEFAULTS, settingsForWatch } from '../../../../frontend/src/lib/watch-settings.js'
import { plannedType } from '../../../../frontend/src/lib/health-connect.js'
import { exView, exConverted, exUnitOf, viewEntry, viewRow, shownWeight } from '../../../../frontend/src/lib/ex-unit.js'
import { restNow } from '../../../../frontend/src/lib/session-controller.js'

// A versão do Snapshot (watch-sync.js:263).
export const SNAPSHOT_VERSION = 1
// O tamanho máximo do resumo, em bytes contados como o iOS conta (SNAPSHOT_MAX_BYTES, :1053): o
// contexto do WatchConnectivity recusa um resumo acima de uns 65 KB.
export const WATCH_SNAPSHOT_MAX = 48 * 1024
// Quantos treinos apagados o Watch fica sabendo, no máximo (HEALTH_GONE_MAX, :1104).
export const HEALTH_GONE_MAX = 60
// O prefixo do id do treino no app Saúde: o HexGym usa o dele (seção 8.7), o openGym usa opengym-w-.
export const HEALTH_PREFIX = 'hexgym-w-'

const isMap = v => v !== null && typeof v === 'object' && !Array.isArray(v)
// :278
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const strings = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string') : [])

/* ---------- o id de cada série (watch-sync.js:193-236) ---------- */

const SID_RE = /^[A-Za-z0-9_-]{1,40}$/
export const sidOk = v => typeof v === 'string' && SID_RE.test(v)
let sidN = 0
// Curto, como lá: só precisa ser único dentro do treino.
const newSid = () => 's' + Math.floor(Math.random() * 2176782336).toString(36).padStart(6, '0') + (++sidN).toString(36)

/** Se alguma série do treino A não tem id, ou tem o de outra (needsSetIds, :206-215). */
export function needsSetIds(A) {
  if (!A || !Array.isArray(A.entries) || A.editingWorkoutId || A.backfill) return false
  const seen = new Set()
  for (const e of A.entries) for (const s of e?.sets || []) {
    if (!s || typeof s !== 'object') continue
    if (!sidOk(s.sid) || seen.has(s.sid)) return true
    seen.add(s.sid)
  }
  return false
}

// Dá um id a cada série do treino A (um rascunho) e um novo à cópia de uma série: de duas com o mesmo
// id, a primeira fica com ele (ensureSetIds, :221-230).
function ensureSetIds(A) {
  if (!needsSetIds(A)) return false
  const seen = new Set()
  for (const e of A.entries) for (const s of e?.sets || []) {
    if (!s || typeof s !== 'object') continue
    if (!sidOk(s.sid) || seen.has(s.sid)) s.sid = newSid()
    seen.add(s.sid)
  }
  return true
}

/**
 * O documento com um sid em cada série do treino em andamento que não tem, e um novo na cópia de uma
 * série com o mesmo sid; sem nada a mudar, o mesmo S. A mudança vai pelo draftOf, como o update() do
 * runLink de lá (:1429-1431): só o active muda, e o resto do documento é o mesmo objeto.
 */
export function watchSetIds(S) {
  if (!needsSetIds(S?.active)) return S
  const draft = draftOf(S)
  ensureSetIds(draft.S.active)
  return draft.done()
}

// Quando a série foi marcada ou mudada à mão por último (setStamp, :236).
const setStamp = s => Math.max(num(s?.at) || 0, num(s?.eat) || 0)

/* ---------- as entradas e as séries (watch-sync.js:298-385) ---------- */

// A melhor série antes de hoje, por exercício e modo, para os recordes do Watch no fim. Feita uma vez
// por histórico (S.workouts), não a cada série do treino (bestCache e bestFor, :302-313).
let bestCache = { workouts: null, map: new Map() }
function bestFor(S, id, mode) {
  if (mode !== 'reps' && mode !== 'time') return null
  if (bestCache.workouts !== S?.workouts) bestCache = { workouts: S?.workouts, map: new Map() }
  const key = id + '|' + mode
  if (!bestCache.map.has(key)) {
    let b = null
    try { b = bestSetFor(S, id, mode)?.set || null } catch { b = null }
    bestCache.map.set(key, b ? (mode === 'time' ? { sec: num(b.sec), w: num(b.w) } : { w: num(b.w), r: num(b.r) }) : null)
  }
  return bestCache.map.get(key)
}

// A roda da carga do Watch anda no máximo 1,25 kg (2,5 lb); um passo menor do exercício fica (stepOf,
// :317-320).
const stepOf = (cfg, S) => {
  const unit = S?.unit === 'lb' ? 'lb' : 'kg'
  try { const s = num(weightIncrement(cfg, unit)); return s ? Math.min(s, unit === 'lb' ? 2.5 : 1.25) : s } catch { return null }
}

const sideRow = v => ({ w: num(v?.w), r: num(v?.r), done: v?.done === true })

// Uma série como o Watch mostra (watchSet, :326-339). A série por lado leva os dois lados, cada um
// marcado à parte; o done é o dos dois.
function watchSet(s) {
  return {
    w: num(s.w), r: num(s.r), sec: num(s.sec), done: !!s.done, warmup: !!isWarmupRow(s),
    ...(sidOk(s.sid) ? { sid: s.sid } : {}),
    ...(setStamp(s) ? { at: setStamp(s) } : {}),
    ...(isSideSet(s) ? { sides: { L: sideRow(s.sides.L), R: sideRow(s.sides.R) } } : {}),
    ...(setBandsOf(s).length ? { band: bandText(setBandsOf(s)) } : {}),
    ...(num(s.m) > 0 ? { m: num(s.m) } : {}),
  }
}

// A linha "da última vez" de um exercício (o last do watchEntry, :353-357), ou null.
function lastLine(S, H, e, own) {
  try {
    const l = H ? lastEntryFor(H, e.id, e.rid) : null
    if (l && Array.isArray(l.sets) && l.sets.length) return l.sets.map(s => stripBidi(setLabel(e.id, own ? viewRow(S, e.id, s) : s, l.target))).join(', ')
  } catch { /* sem a linha */ }
  return null
}

// O last e o best das entradas do treino em andamento, guardados pela identidade do S.workouts, como
// o bestCache: uma série marcada não muda o histórico, e o resumo seguinte reusa os dois (a meta
// SNAPSHOT_TICK_MS do engine-load.mjs). A chave leva também o que muda o texto da linha (a unidade do
// perfil, as unidades por exercício, o lastFrom e o idioma). Com um treino de antes sendo editado ou
// lançado depois (o sessionHistory que não é o próprio S), nada é guardado.
let entryMemo = { key: null, map: new Map() }
function lastAndBest(S, H, e, mode, own) {
  const compute = () => {
    const stBest = bestFor(S, e.id, mode)
    return { last: lastLine(S, H, e, own), best: stBest && own && stBest.w != null ? { ...stBest, w: shownWeight(S, e.id, stBest.w) } : stBest }
  }
  if (H !== S) return compute()
  const key = [S.workouts, S.unit, S.exUnit, S.lastFrom, getLang()]
  if (!entryMemo.key || key.some((v, i) => v !== entryMemo.key[i])) entryMemo = { key, map: new Map() }
  const k = `${e.id}|${e.rid ?? ''}|${mode}`
  if (!entryMemo.map.has(k)) entryMemo.map.set(k, compute())
  return entryMemo.map.get(k)
}

// Um exercício como o Watch mostra (watchEntry, :346-385), sem os campos de músculo (escolha 16). O
// exercício numa unidade própria (#657) vai nela, com o unit dizendo qual. O memo diz se o last e o
// best vêm do lastAndBest (o treino em andamento) ou são feitos na hora (o ready, guardado inteiro).
function watchEntry(stored, H, S, memo = false) {
  const e = S ? viewEntry(S, stored) : stored
  const ex = EXIDX[e.id]
  const target = e.target || {}
  const cfg = { ...target, id: e.id }
  const mode = modeOf(cfg)
  const own = S && exConverted(S, e.id) ? exUnitOf(S, e.id) : null
  const { last, best } = memo ? lastAndBest(S, H, e, mode, own) : (() => {
    const stBest = S ? bestFor(S, e.id, mode) : null
    return { last: lastLine(S, H, e, own), best: stBest && own && stBest.w != null ? { ...stBest, w: shownWeight(S, e.id, stBest.w) } : stBest }
  })()
  const V = own ? exView(S, e.id) : S
  const step = stepOf(cfg, V)
  return {
    id: String(e.id),
    name: ex ? exerciseNameText(ex) : String(target.name || e.name || e.id),
    mode: mode === 'distance' ? 'cardio' : mode,
    ...(mode === 'distance' ? { track: 'distance' } : {}),
    restSec: num(target.restSec),
    last,
    sets: (e.sets || []).map(watchSet),
    ...(isBw(cfg) ? { bodyweight: true } : {}),
    ...(isPerSide(cfg) ? { perSide: true } : {}),
    ...(e.sg ? { group: String(e.sg) } : {}),
    ...(best ? { best } : {}),
    ...(mode === 'reps' && isAssisted(e.id) ? { assisted: true } : {}),
    ...(step ? { step } : {}),
    ...(own ? { unit: own } : {}),
  }
}

/* ---------- o que o Watch começa sozinho (watch-sync.js:392-424) ---------- */

/**
 * O treino de hoje e as outras rotinas, cada um com os exercícios montados como começar o treino no
 * iPhone monta (buildCombinedEntries): o buildReady da 1.4.6, com todas as rotinas que não estão
 * arquivadas, na ordem das pastas do openGym (as sem pasta primeiro), numa lista só, sem o folder e
 * sem os campos de músculo (escolha 16). O today é o dia em ISO (AAAA-MM-DD).
 */
export function watchReady(S, today) {
  let H = null
  try { H = sessionHistory(S) } catch { H = null }
  // Uma rotina que não monta fica de fora, e não a lista inteira com ela.
  const session = ids => {
    try {
      const { entries, routineIds, routines } = buildCombinedEntries(S, ids)
      if (!routines.length) return null
      const healthType = plannedType(entries)
      return {
        routineIds: routineIds.map(String),
        name: String(deriveSessionName(routines.map(r => r.name)) || ''),
        entries: entries.filter(e => e && e.id != null).map(e => watchEntry(e, H, S)),
        ...(healthType ? { healthType } : {}),
      }
    } catch { return null }
  }
  // As rotinas arquivadas ficam no iPhone, mesmo a que a semana ainda cita.
  const archived = new Set((S.routines || []).filter(r => r && (r.archived === true || isArchive(folderOf(r)))).map(r => r.id))
  let todayIds = []
  try { todayIds = (effectiveRoutineIds({ ...S, routines: S.routines || [], week: S.week || {}, dayPlan: S.dayPlan || {} }, today, today) || []).filter(id => !archived.has(id)) } catch { todayIds = [] }
  const planned = todayIds.length ? session(todayIds) : null
  const shown = (S.routines || []).filter(r => r && !archived.has(r.id) && !todayIds.includes(r.id))
  const others = groupRoutines(shown).flatMap(g => g.routines.map(r => session([r.id]))).filter(Boolean)
  return { today: planned, others }
}

// O ready guardado: só muda com o plano, o histórico, a unidade, o dia ou o idioma (o readyFor do
// runLink, :1254-1261, com o dia que veio e o idioma do motor). O mesmo objeto volta enquanto a chave
// não muda, e o draftOf mantém a identidade de cada parte do documento que uma ação não mexe.
let readyMemo = { key: null, value: null }
function readyFor(S, today) {
  const key = [S.routines, S.workouts, S.week, S.dayPlan, S.exWeights, S.unit, today, getLang()]
  if (!readyMemo.key || key.some((v, i) => v !== readyMemo.key[i])) {
    let value = null
    try { value = watchReady(S, today) } catch { value = null }
    readyMemo = { key, value }
  }
  return readyMemo.value
}

/* ---------- o resumo (watch-sync.js:442-485 e :1300-1339) ---------- */

// O descanso do treino, como o timer do openGym o daria ao buildSnapshot: o que conta agora, com o
// fim e o total, ou null. O descanso do openGym mora no useUI, o do HexGym no active.rest (escolha 13
// da fase 3); a pausa de trocar de lado vai também, como o timer de lá. Acabado, é o "Pronto" de lá,
// que não vai.
export function watchTimer(A, now) {
  const r = restNow(A?.rest, now)
  return r && now < r.endsAt ? { endsAt: r.endsAt, ...(num(r.total) != null ? { total: r.total } : {}) } : null
}

// O buildSnapshot da 1.4.6 (:442-485), sem o note, o pausedAt, o restPaused, o restLeft e os campos de
// músculo. O timer é o descanso que conta, ou null.
function buildSnapshot(S, { timer = null, ready = null, activeAt = null, restAt = 0 } = {}) {
  const A = S && S.active
  const unit = S && S.unit === 'lb' ? 'lb' : 'kg'
  const restSec = num(S && S.restSec) || 0
  if (!A || !Array.isArray(A.entries)) return { v: SNAPSHOT_VERSION, unit, restSec, active: null, ready }
  let H = null
  try { H = sessionHistory(S) } catch { H = null }
  const healthType = plannedType(A.entries)
  return {
    v: SNAPSHOT_VERSION,
    unit,
    restSec,
    ready,
    active: {
      id: A.id || null,
      name: A.name || '',
      ...(num(A.start) ? { start: num(A.start) } : {}),
      unit,
      cur: Math.max(0, Math.min(A.entries.length - 1, A.cur || 0)),
      restSec: num(S.restSec) || 0,
      rest: timer && !timer.paused && !timer.ready && num(timer.endsAt) ? { endsAt: timer.endsAt, ...(num(timer.total) > 0 ? { total: num(timer.total) } : {}) } : null,
      ...(num(restAt) > 0 ? { restAt: num(restAt) } : {}),
      entries: A.entries.filter(e => e && e.id != null).map(e => watchEntry(e, H, S, true)),
      ...(healthType ? { healthType } : {}),
      ...(num(activeAt) ? { activeAt: num(activeAt) } : {}),
    },
  }
}

// As preferências do Watch que vieram do Swift, no formato do readWatchPrefs de lá, com os padrões do
// WATCH_DEFAULTS e do SHOW_DEFAULTS (escolha 13). A animação e as zonas vão sempre desligadas: o
// Watch do HexGym não tem nenhuma das duas (escolhas 13 e 16).
function prefsOf(x) {
  const show = isMap(x.show) ? x.show : {}
  const out = { ...SHOW_DEFAULTS }
  for (const k of ['hr', 'last', 'kcal', 'next']) if (typeof show[k] === 'boolean') out[k] = show[k]
  out.rest = show.rest === 'plain' ? 'plain' : 'ring'
  return {
    enabled: typeof x.enabled === 'boolean' ? x.enabled : WATCH_DEFAULTS.enabled,
    restHaptics: typeof x.restHaptics === 'boolean' ? x.restHaptics : WATCH_DEFAULTS.restHaptics,
    crown: x.crown === 'weight' ? 'weight' : WATCH_DEFAULTS.crown,
    show: { ...out, clip: false, zones: false },
  }
}

// O settings do resumo: o settingsForWatch de lá (watch-settings.js:117) e, do watchExtras
// (:1170-1192), o que o HexGym usa: o idioma do motor, o esforço do perfil e a pesagem desligada (a
// pesagem é da fase 5). Sem o workoutNote, o checkin, o autoHolds, o birthYear, o lastBw, o accent e
// o forgotten (escolha 16).
function settingsOf(S, prefs, health) {
  let lang = 'en'
  try { lang = baseLang(getLang()) || 'en' } catch { lang = 'en' }
  return {
    ...settingsForWatch(prefs, health),
    lang,
    weighIn: false,
    ...(EFFORT[effortOf(S)] ? { effort: effortOf(S) } : {}),
  }
}

/**
 * Os ids do app Saúde dos treinos apagados (S.deleted.workouts, do mais novo para o mais antigo),
 * para o Watch tirar do Saúde as cópias que ele gravou (healthGoneFor, :1112-1118), com o prefixo do
 * HexGym.
 */
export function healthGoneFor(S, max = HEALTH_GONE_MAX) {
  const del = S?.deleted && typeof S.deleted === 'object' && S.deleted.workouts && typeof S.deleted.workouts === 'object' ? S.deleted.workouts : {}
  return Object.entries(del)
    .filter(([, at]) => Number(at) > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, max)
    .map(([id]) => HEALTH_PREFIX + id)
}

/**
 * O resumo do documento S para o Watch, no instante now em ms, campo a campo o Snapshot do openGym:
 * { v: 1, unit, restSec, ready, active, now, settings, discarded?, acked?, healthGone? }. O extras é o
 * que o iPhone guarda fora do documento (Task 5): { enabled, health, restHaptics, crown, show,
 * discarded, acked, restAt, activeAt }. Com o enabled desligado, é o resumo vazio de lá
 * ({ v, unit, active: null, ready: null }, :1306-1308), com o now e o settings; o discarded, o acked e
 * o healthGone vão com ou sem ele, como lá (:1327-1339), para a fila do Watch esvaziar mesmo com o
 * Watch desligado no iPhone. O healthGone só vai com o health ligado. Não corta: o fitSnapshot corta.
 */
export function watchSnapshot(S, extras, now) {
  const x = isMap(extras) ? extras : {}
  const prefs = prefsOf(x)
  const health = x.health === true
  const snap = prefs.enabled
    ? buildSnapshot(S, { timer: watchTimer(S?.active, now), ready: readyFor(S, isoOf(new Date(now))), activeAt: x.activeAt, restAt: x.restAt })
    : { v: SNAPSHOT_VERSION, unit: S?.unit === 'lb' ? 'lb' : 'kg', active: null, ready: null }
  snap.now = now
  snap.settings = settingsOf(S, prefs, health)
  const discarded = strings(x.discarded)
  if (discarded.length) snap.discarded = discarded
  const acked = strings(x.acked)
  if (acked.length) snap.acked = acked
  if (health) {
    const gone = [...healthGoneFor(S), ...discarded.map(id => HEALTH_PREFIX + id).reverse()]
    if (gone.length) snap.healthGone = [...new Set(gone)]
  }
  return snap
}

/* ---------- o tamanho (watch-sync.js:1053-1101) ---------- */

const escapeAscii = json => json.replace(/[\u0080-￿]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))

/**
 * O JSON do resumo como o iPhone manda (asciiJson, :1096): o WatchConnectivity guarda um texto com
 * qualquer caractere fora do ASCII em UTF-16, dois bytes por letra, e escrito como \uXXXX ele fica com
 * um byte por letra. Fica como está quando escapar custa mais que o UTF-16.
 */
export function asciiJson(json) {
  const esc = escapeAscii(json)
  return esc.length < 2 * json.length ? esc : json
}
/** O que o texto do asciiJson custa no iPhone, para o fitSnapshot medir (iosBytes, :1101). */
export const iosBytes = v => { const json = JSON.stringify(v); return Math.min(escapeAscii(json).length, 2 * json.length) }

/**
 * O resumo pequeno o bastante para ir, na ordem do fitSnapshot da 1.4.6 (:1062-1086), contando como o
 * iOS conta: o last e o best das outras rotinas, depois essas rotinas da última para cima, depois o last
 * e o best do treino de hoje, depois o last do treino em andamento, depois o ready inteiro, por fim o
 * best do treino em andamento. As séries do treino em andamento nunca são cortadas. Os três passos dos
 * músculos de lá não cortam nada aqui, porque o resumo não os leva. O snap que entra não muda.
 */
export function fitSnapshot(snap, max = WATCH_SNAPSHOT_MAX, size = iosBytes) {
  if (size(snap) <= max) return snap
  const out = JSON.parse(JSON.stringify(snap))
  const strip = (entries, ...keys) => { for (const e of entries || []) for (const k of keys) delete e[k] }
  const steps = [
    () => { for (const r of out.ready?.others || []) strip(r.entries, 'last', 'best') },
    () => { const o = out.ready?.others || []; let over = size(out) - max; while (o.length && over > 0) over -= size(o.pop()) + (o.length ? 1 : 0) },
    () => { if (out.ready?.today) strip(out.ready.today.entries, 'last', 'best') },
    () => { if (out.active) strip(out.active.entries, 'last') },
    () => { out.ready = null },
    () => { if (out.active) strip(out.active.entries, 'best') },
  ]
  for (const step of steps) {
    step()
    if (size(out) <= max) return out
  }
  return out
}
