// O que o JavaScriptCore não tem da web e o motor usa (issue #26): o URL e o URLSearchParams (o
// cleanUrl do media-refs.js, o import-hevy.js, o coach), o TextEncoder, o TextDecoder e o Blob (o
// zip.js e o fit-export.js), o AbortController e o AbortSignal (o coach), o btoa e o atob (o
// mintHandle do coach-local.js) e o fetch, pela ponte do URLSession do Swift. Cada global entra só quando falta: o Node e o navegador ficam com os deles. O
// polyfills.js importa este arquivo antes de tudo, para os globais existirem quando o lib roda.
//
// Sem dependência e sem nada do Node ou do navegador: só a linguagem, para rodar igual no
// JavaScriptCore e num vm.createContext do Node (host-web.test.mjs). As regras, de onde vêm:
//   - URL e URLSearchParams: o URL Standard do WHATWG (url.spec.whatwg.org), o "basic URL parser"
//     com os estados dele, o "host parser" (IPv4, IPv6, domínio e host opaco), os conjuntos de
//     percent-encode, o serializador e o application/x-www-form-urlencoded. O "domain to ASCII" faz
//     do UTS 46 só o que um endereço comum pede: o NFKC, as minúsculas, os pontos de outras escritas
//     e o Punycode do RFC 3492 (com a leitura dos rótulos xn--); a tabela inteira do UTS 46 (os
//     caracteres proibidos, o Bidi e os juntores) não vem. Dos setters, só href, pathname, search e
//     hash; os outros campos só se leem.
//   - TextEncoder e TextDecoder: o Encoding Standard do WHATWG, só UTF-8, com o decodificador de
//     estados dele, que troca cada sequência inválida por U+FFFD (ou lança TypeError com fatal), e
//     o BOM e o stream.
//   - Blob: o File API do W3C, com as partes de texto (em UTF-8), ArrayBuffer, TypedArray,
//     DataView e outro Blob, o type em minúsculas, o slice com índices negativos, e o arrayBuffer,
//     o bytes e o text, que copiam os bytes.
//   - AbortController e AbortSignal: o DOM Standard do WHATWG, com o addEventListener e o once, o
//     reason, o throwIfAborted, o AbortSignal.abort, o AbortSignal.timeout e o AbortSignal.any. O
//     erro do abort sem reason tem name AbortError, como o DOMException do navegador.
//   - fetch: o Fetch Standard do WHATWG, do jeito que o motor usa. O init aceita method, headers
//     (objeto simples, lista de pares ou algo com entries), body (texto, URLSearchParams, Blob,
//     ArrayBuffer ou TypedArray) e signal. A resposta tem ok, status, statusText, url, redirected,
//     headers.get, text, json, arrayBuffer, bytes e blob, e não tem body: o coach do openGym só lê
//     o body.getReader quando existe, e cai no res.text(), como no fetch nativo dos celulares.
//     O pedido sai pela ponte do Swift (HexEngine.swift):
//       __hexgymFetch(id, pedido)   o pedido em texto JSON, {url, method, headers, body | body64,
//                                   signal}, com o corpo em texto ou em base64; o signal diz se o
//                                   pedido tem um, porque sem signal o Swift dá 30 s de prazo;
//       __hexgymFetchAbort(id)      cancela a task do URLSession;
//     e a resposta volta pelo HexEngine.__settleFetch(id, resposta) (runtime.js), em texto JSON,
//     {status, statusText, url, redirected, headers, body64} ou {error, code}. Sem a ponte (o Node, o
//     jsc da linha de comando), o fetch não entra.
//
// Só os export da frente das funções fazem deste arquivo um módulo, e o teste os tira para rodar o
// texto como script.

const g = globalThis
const fetchBridge = g.__hexgymFetch
const abortBridge = g.__hexgymFetchAbort
delete g.__hexgymFetch
delete g.__hexgymFetchAbort

// Um global novo, como os da web: gravável, configurável e fora do for...in.
function define(name, value) {
  if (typeof g[name] === 'undefined') Object.defineProperty(g, name, { value, writable: true, configurable: true })
}

// Um tipo da web, com o nome da web no name da classe e no Object.prototype.toString. As classes
// daqui têm outro nome (WebURL, WebBlob...), para não esconder o global de mesmo nome.
function webClass(cls, tag) {
  Object.defineProperty(cls, 'name', { value: tag, configurable: true })
  Object.defineProperty(cls.prototype, Symbol.toStringTag, { value: tag, configurable: true })
}

/* ---------------------------------------------------------------------------- UTF-8 -- */

// O texto como USVString: cada metade de emoji sozinha vira U+FFFD.
function usv(text) {
  const s = String(text)
  let out = ''
  let from = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c < 0xd800 || c > 0xdfff) continue
    if (c <= 0xdbff && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1)
      if (d >= 0xdc00 && d <= 0xdfff) { i++; continue }
    }
    out += s.slice(from, i) + '�'
    from = i + 1
  }
  return from === 0 ? s : out + s.slice(from)
}

// Os bytes UTF-8 de um texto, com a metade de emoji como U+FFFD (EF BF BD).
export function utf8Encode(text) {
  const s = String(text)
  const out = new Uint8Array(s.length * 3)
  let n = 0
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i)
    if (c >= 0xd800 && c <= 0xdfff) {
      const d = c <= 0xdbff && i + 1 < s.length ? s.charCodeAt(i + 1) : 0
      if (d >= 0xdc00 && d <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00)
        i++
      } else c = 0xfffd
    }
    if (c < 0x80) out[n++] = c
    else if (c < 0x800) { out[n++] = 0xc0 | (c >> 6); out[n++] = 0x80 | (c & 63) }
    else if (c < 0x10000) { out[n++] = 0xe0 | (c >> 12); out[n++] = 0x80 | ((c >> 6) & 63); out[n++] = 0x80 | (c & 63) }
    else { out[n++] = 0xf0 | (c >> 18); out[n++] = 0x80 | ((c >> 12) & 63); out[n++] = 0x80 | ((c >> 6) & 63); out[n++] = 0x80 | (c & 63) }
  }
  return out.slice(0, n)
}

// O decodificador UTF-8 do Encoding Standard. O state guarda a sequência pela metade entre duas
// chamadas com stream. Cada erro vira U+FFFD ou, com fatal, um TypeError.
function freshDecoderState() {
  return { needed: 0, seen: 0, point: 0, lower: 0x80, upper: 0xbf }
}
function utf8Decode(bytes, state, fatal, flush) {
  const units = []
  let text = ''
  const push = cp => {
    if (cp < 0x10000) units.push(cp)
    else { cp -= 0x10000; units.push(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff)) }
    if (units.length > 8192) { text += String.fromCharCode.apply(null, units); units.length = 0 }
  }
  const error = () => {
    if (fatal) throw new TypeError('TextDecoder: os bytes não são UTF-8 válido')
    push(0xfffd)
  }
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    if (state.needed === 0) {
      if (b <= 0x7f) push(b)
      else if (b >= 0xc2 && b <= 0xdf) { state.needed = 1; state.point = b & 0x1f }
      else if (b >= 0xe0 && b <= 0xef) {
        if (b === 0xe0) state.lower = 0xa0
        if (b === 0xed) state.upper = 0x9f
        state.needed = 2; state.point = b & 0xf
      } else if (b >= 0xf0 && b <= 0xf4) {
        if (b === 0xf0) state.lower = 0x90
        if (b === 0xf4) state.upper = 0x8f
        state.needed = 3; state.point = b & 0x7
      } else error()
      continue
    }
    if (b < state.lower || b > state.upper) {
      Object.assign(state, freshDecoderState())
      error()
      i--
      continue
    }
    state.lower = 0x80; state.upper = 0xbf
    state.point = (state.point << 6) | (b & 0x3f)
    if (++state.seen === state.needed) {
      const cp = state.point
      Object.assign(state, freshDecoderState())
      push(cp)
    }
  }
  if (flush && state.needed !== 0) {
    Object.assign(state, freshDecoderState())
    error()
  }
  return text + String.fromCharCode.apply(null, units)
}

// Os bytes de um BufferSource (ArrayBuffer, TypedArray ou DataView), sem copiar. Pelo
// Object.prototype.toString, e não pelo instanceof, para aceitar os de outro contexto.
function isArrayBuffer(v) {
  const tag = Object.prototype.toString.call(v)
  return tag === '[object ArrayBuffer]' || tag === '[object SharedArrayBuffer]'
}
function bytesOf(source) {
  if (isArrayBuffer(source)) return new Uint8Array(source)
  if (ArrayBuffer.isView(source)) return new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
  return null
}

/* ---------------------------------------------------------------------------- base64 -- */

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const B64_INDEX = new Map(Array.from(B64, (c, i) => [c, i]))

export function base64Encode(bytes) {
  let out = ''
  let i = 0
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]
    out += B64[n >> 18] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63]
  }
  if (i < bytes.length) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8)
    out += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=') + '='
  }
  return out
}

export function base64Decode(text) {
  const s = String(text).replace(/[=\s]/g, '')
  const out = new Uint8Array(Math.floor((s.length * 3) / 4))
  let n = 0, acc = 0, bits = 0
  for (const c of s) {
    const v = B64_INDEX.get(c)
    if (v === undefined) throw new TypeError('base64 inválido')
    acc = (acc << 6) | v
    bits += 6
    if (bits >= 8) { bits -= 8; out[n++] = (acc >> bits) & 0xff }
  }
  return out.slice(0, n)
}

// O btoa e o atob do HTML Standard, sobre um texto binário (um caractere por byte), com o
// forgiving-base64 do Infra Standard na volta. As recusas e as mensagens são as do Node 22, um
// InvalidCharacterError como o DOMException do navegador.
const invalidCharacter = message => new WebError(message, 'InvalidCharacterError')

function webBtoa(data) {
  if (arguments.length === 0) throw new TypeError('btoa: falta o texto')
  const s = String(data)
  const bytes = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c > 0xff) throw invalidCharacter('Invalid character')
    bytes[i] = c
  }
  return base64Encode(bytes)
}

const BASE64_SPACE = new Set([0x09, 0x0a, 0x0c, 0x0d, 0x20])

function webAtob(data) {
  if (arguments.length === 0) throw new TypeError('atob: falta o texto')
  const s = String(data)
  let count = 0, equals = 0, clean = ''
  for (const ch of s) {
    const c = ch.codePointAt(0)
    if (BASE64_SPACE.has(c)) continue
    count++
    if (ch === '=') equals++
    else if (!B64_INDEX.has(ch) || equals) throw invalidCharacter('Invalid character')
    else clean += ch
    if (equals > 2) throw invalidCharacter('Invalid character')
  }
  let rest = count % 4
  if (!rest) rest = (count - equals) % 4
  else if (equals) throw invalidCharacter('Invalid character')
  if (rest === 1) throw invalidCharacter('The string to be decoded is not correctly encoded.')
  let out = '', acc = 0, bits = 0
  for (const ch of clean) {
    acc = ((acc << 6) | B64_INDEX.get(ch)) & 0xffffff
    bits += 6
    if (bits >= 8) { bits -= 8; out += String.fromCharCode((acc >> bits) & 0xff) }
  }
  return out
}

/* --------------------------------------------------------------- TextEncoder e TextDecoder -- */

class WebTextEncoder {
  get encoding() { return 'utf-8' }
  encode(input = '') {
    return utf8Encode(input)
  }
  // Escreve no destino só caracteres inteiros; read conta as unidades UTF-16 lidas.
  encodeInto(source, destination) {
    const s = String(source)
    let read = 0, written = 0
    for (const ch of s) {
      const bytes = utf8Encode(ch)
      if (written + bytes.length > destination.length) break
      destination.set(bytes, written)
      written += bytes.length
      read += ch.length
    }
    return { read, written }
  }
}
webClass(WebTextEncoder, 'TextEncoder')

const UTF8_LABELS = new Set(['unicode-1-1-utf-8', 'unicode11utf8', 'unicode20utf8', 'utf-8', 'utf8', 'x-unicode20utf8'])

class WebTextDecoder {
  #fatal
  #ignoreBOM
  #state = freshDecoderState()
  #started = false
  constructor(label = 'utf-8', options = {}) {
    if (!UTF8_LABELS.has(String(label).trim().toLowerCase())) throw new RangeError(`TextDecoder: o motor só lê UTF-8, e não ${label}`)
    this.#fatal = Boolean(options?.fatal)
    this.#ignoreBOM = Boolean(options?.ignoreBOM)
  }
  get encoding() { return 'utf-8' }
  get fatal() { return this.#fatal }
  get ignoreBOM() { return this.#ignoreBOM }
  decode(input, options = {}) {
    const stream = Boolean(options?.stream)
    const bytes = input === undefined ? new Uint8Array(0) : bytesOf(input)
    if (!bytes) throw new TypeError('TextDecoder: decode recebe um ArrayBuffer, um TypedArray ou um DataView')
    let text
    try {
      text = utf8Decode(bytes, this.#state, this.#fatal, !stream)
    } catch (e) {
      this.#state = freshDecoderState()
      this.#started = false
      throw e
    }
    if (!this.#started && text.length) {
      if (!this.#ignoreBOM && text.charCodeAt(0) === 0xfeff) text = text.slice(1)
      this.#started = true
    }
    if (!stream) {
      this.#state = freshDecoderState()
      this.#started = false
    }
    return text
  }
}
webClass(WebTextDecoder, 'TextDecoder')

// O texto UTF-8 de bytes, com U+FFFD no inválido e sem o BOM do começo, como o text() da web.
const utf8Text = bytes => new WebTextDecoder().decode(bytes)

/* ------------------------------------------------------------------------------------ Blob -- */

const blobBytes = new WeakMap()

// O type de um Blob: em minúsculas, ou vazio quando tem um caractere fora de U+0020 a U+007E.
const blobType = type => (/^[ -~]*$/.test(type) ? type.toLowerCase() : '')

// O índice relativo do slice: negativo conta do fim, e tudo fica entre 0 e o tamanho.
function relative(index, size, fallback) {
  if (index === undefined) return fallback
  const n = Math.trunc(Number(index)) || 0
  return n < 0 ? Math.max(size + n, 0) : Math.min(n, size)
}

class WebBlob {
  #type
  constructor(parts = [], options = {}) {
    if (parts === null || typeof parts !== 'object' || typeof parts[Symbol.iterator] !== 'function') {
      throw new TypeError('Blob: as partes têm que ser uma lista')
    }
    const chunks = []
    let size = 0
    for (const part of parts) {
      const own = part !== null && typeof part === 'object' ? blobBytes.get(part) : undefined
      const bytes = own ?? bytesOf(part) ?? utf8Encode(part)
      chunks.push(bytes)
      size += bytes.length
    }
    const all = new Uint8Array(size)
    let at = 0
    for (const bytes of chunks) { all.set(bytes, at); at += bytes.length }
    blobBytes.set(this, all)
    this.#type = blobType(options?.type === undefined ? '' : String(options.type))
  }
  get size() { return blobBytes.get(this).length }
  get type() { return this.#type }
  // O slice divide os bytes, sem copiar: eles nunca mudam.
  slice(start, end, contentType) {
    const bytes = blobBytes.get(this)
    const from = relative(start, bytes.length, 0)
    const to = relative(end, bytes.length, bytes.length)
    const out = new WebBlob([], { type: contentType === undefined ? '' : String(contentType) })
    blobBytes.set(out, bytes.subarray(from, Math.max(from, to)))
    return out
  }
  async arrayBuffer() { return blobBytes.get(this).slice().buffer }
  async bytes() { return blobBytes.get(this).slice() }
  async text() { return utf8Text(blobBytes.get(this)) }
}
webClass(WebBlob, 'Blob')

/* ---------------------------------------------------------------- AbortController e AbortSignal -- */

// O erro de um abort ou de um prazo, com o name e o code do DOMException do navegador.
const ERROR_CODES = { InvalidCharacterError: 5, AbortError: 20, TimeoutError: 23 }
class WebError extends Error {
  constructor(message, name) {
    super(message)
    Object.defineProperty(this, 'name', { value: name, writable: true, configurable: true })
    Object.defineProperty(this, 'code', { value: ERROR_CODES[name] ?? 0, configurable: true })
  }
}
const abortError = () => new WebError('This operation was aborted', 'AbortError')

const SIGNAL_TOKEN = Symbol('AbortSignal')
const signals = new WeakMap()

class WebAbortSignal {
  constructor(token) {
    if (token !== SIGNAL_TOKEN) throw new TypeError('Illegal constructor')
    signals.set(this, { aborted: false, reason: undefined, listeners: [], onabort: null })
  }
  get aborted() { return signals.get(this).aborted }
  get reason() { return signals.get(this).reason }
  get onabort() { return signals.get(this).onabort }
  set onabort(fn) { signals.get(this).onabort = typeof fn === 'function' ? fn : null }
  throwIfAborted() {
    const s = signals.get(this)
    if (s.aborted) throw s.reason
  }
  // O ouvinte é uma função ou um objeto com handleEvent; o mesmo ouvinte, com o mesmo capture,
  // entra uma vez só.
  addEventListener(type, listener, options) {
    if (listener == null) return
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture)
    const once = typeof options === 'object' && options !== null && Boolean(options.once)
    const list = signals.get(this).listeners
    if (list.some(l => l.type === String(type) && l.listener === listener && l.capture === capture)) return
    list.push({ type: String(type), listener, capture, once })
  }
  removeEventListener(type, listener, options) {
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture)
    const s = signals.get(this)
    s.listeners = s.listeners.filter(l => !(l.type === String(type) && l.listener === listener && l.capture === capture))
  }
  dispatchEvent(event) {
    const s = signals.get(this)
    const type = String(event?.type)
    const ev = event ?? { type }
    if (type === 'abort' && s.onabort) callListener(s.onabort, ev, this)
    for (const l of [...s.listeners]) {
      if (l.type !== type || !s.listeners.includes(l)) continue
      if (l.once) s.listeners = s.listeners.filter(x => x !== l)
      callListener(l.listener, ev, this)
    }
    return true
  }
  static abort(reason) {
    const signal = new WebAbortSignal(SIGNAL_TOKEN)
    const s = signals.get(signal)
    s.aborted = true
    s.reason = reason === undefined ? abortError() : reason
    return signal
  }
  static timeout(ms) {
    const signal = new WebAbortSignal(SIGNAL_TOKEN)
    setTimeout(() => signalAbort(signal, new WebError('The operation was aborted due to timeout', 'TimeoutError')), ms)
    return signal
  }
  static any(list) {
    const signal = new WebAbortSignal(SIGNAL_TOKEN)
    for (const other of list) {
      if (other.aborted) {
        const s = signals.get(signal)
        s.aborted = true
        s.reason = other.reason
        return signal
      }
    }
    for (const other of list) other.addEventListener('abort', () => signalAbort(signal, other.reason), { once: true })
    return signal
  }
}
webClass(WebAbortSignal, 'AbortSignal')

// Um ouvinte que lança não impede os outros, como no navegador: o erro vai para o console.
function callListener(listener, event, target) {
  try {
    if (typeof listener === 'function') listener.call(target, event)
    else if (typeof listener?.handleEvent === 'function') listener.handleEvent(event)
  } catch (e) {
    if (typeof console !== 'undefined') console.error(e)
  }
}

function signalAbort(signal, reason) {
  const s = signals.get(signal)
  if (s.aborted) return
  s.aborted = true
  s.reason = reason === undefined ? abortError() : reason
  signal.dispatchEvent({ type: 'abort', target: signal, currentTarget: signal })
}

class WebAbortController {
  #signal = new WebAbortSignal(SIGNAL_TOKEN)
  get signal() { return this.#signal }
  abort(reason) {
    signalAbort(this.#signal, reason)
  }
}
webClass(WebAbortController, 'AbortController')

/* ------------------------------------------------------------------------- URLSearchParams -- */

// Os conjuntos de percent-encode do URL Standard, como testes de um código de caractere ASCII; todo
// caractere acima de U+007E é codificado em todos. O do path fica sem o ^, que o padrão pôs nele
// depois: o URL do Node 22 ainda o deixa como está, e o motor responde como o Node.
const C0_SET = c => c < 0x20 || c > 0x7e
const FRAGMENT_SET = c => C0_SET(c) || c === 0x20 || c === 0x22 || c === 0x3c || c === 0x3e || c === 0x60
const QUERY_SET = c => C0_SET(c) || c === 0x20 || c === 0x22 || c === 0x23 || c === 0x3c || c === 0x3e
const SPECIAL_QUERY_SET = c => QUERY_SET(c) || c === 0x27
const PATH_SET = c => QUERY_SET(c) || c === 0x3f || c === 0x60 || c === 0x7b || c === 0x7d
const USERINFO_SET = c => PATH_SET(c) || c === 0x2f || c === 0x3a || c === 0x3b || c === 0x3d || c === 0x40 || (c >= 0x5b && c <= 0x5d) || c === 0x7c
const COMPONENT_SET = c => USERINFO_SET(c) || (c >= 0x24 && c <= 0x26) || c === 0x2b || c === 0x2c
const FORM_SET = c => COMPONENT_SET(c) || c === 0x21 || (c >= 0x27 && c <= 0x29) || c === 0x7e

const HEX = '0123456789ABCDEF'
const pct = b => '%' + HEX[b >> 4] + HEX[b & 15]

// Um texto com cada caractere do conjunto em %XX dos bytes UTF-8 dele. No form, o espaço vira +.
function percentEncode(text, inSet, spaceAsPlus = false) {
  let out = ''
  for (const ch of text) {
    const c = ch.codePointAt(0)
    if (spaceAsPlus && c === 0x20) out += '+'
    else if (c < 0x80 && !inSet(c)) out += ch
    else for (const b of utf8Encode(ch)) out += inSet(b) || b >= 0x80 ? pct(b) : String.fromCharCode(b)
  }
  return out
}

const isHex = c => (c >= 0x30 && c <= 0x39) || (c >= 0x41 && c <= 0x46) || (c >= 0x61 && c <= 0x66)

// Os bytes de um texto com os %XX válidos trocados pelo byte.
function percentDecode(text) {
  const bytes = utf8Encode(text)
  const out = new Uint8Array(bytes.length)
  let n = 0
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    if (b === 0x25 && i + 2 < bytes.length && isHex(bytes[i + 1]) && isHex(bytes[i + 2])) {
      out[n++] = parseInt(String.fromCharCode(bytes[i + 1], bytes[i + 2]), 16)
      i += 2
    } else out[n++] = b
  }
  return out.slice(0, n)
}

// O application/x-www-form-urlencoded: o parser e o serializador.
function parseForm(text) {
  const list = []
  for (const piece of String(text).split('&')) {
    if (!piece) continue
    const at = piece.indexOf('=')
    const name = at < 0 ? piece : piece.slice(0, at)
    const value = at < 0 ? '' : piece.slice(at + 1)
    list.push([utf8Text(percentDecode(name.replace(/\+/g, ' '))), utf8Text(percentDecode(value.replace(/\+/g, ' ')))])
  }
  return list
}
const serializeForm = list => list.map(([k, v]) => `${percentEncode(k, FORM_SET, true)}=${percentEncode(v, FORM_SET, true)}`).join('&')

const paramsState = new WeakMap()

class WebURLSearchParams {
  constructor(init = '') {
    const state = { list: [], url: null }
    paramsState.set(this, state)
    if (init !== null && typeof init === 'object' && paramsState.has(init)) {
      state.list = paramsState.get(init).list.map(p => [...p])
    } else if (init !== null && (typeof init === 'object' || typeof init === 'function')) {
      if (typeof init[Symbol.iterator] === 'function') {
        for (const pair of init) {
          const items = pair !== null && typeof pair === 'object' && typeof pair[Symbol.iterator] === 'function' ? [...pair] : null
          if (!items || items.length !== 2) throw new TypeError('URLSearchParams: cada par tem que ter um nome e um valor')
          state.list.push([usv(items[0]), usv(items[1])])
        }
      } else {
        for (const key of Object.keys(init)) state.list.push([usv(key), usv(init[key])])
      }
    } else {
      const text = usv(init)
      state.list = parseForm(text.startsWith('?') ? text.slice(1) : text)
    }
  }
  get size() { return paramsState.get(this).list.length }
  append(name, value) {
    paramsState.get(this).list.push([usv(name), usv(value)])
    updateUrl(this)
  }
  delete(name, value) {
    const state = paramsState.get(this)
    const n = usv(name), v = value === undefined ? undefined : usv(value)
    state.list = state.list.filter(([k, x]) => !(k === n && (v === undefined || x === v)))
    updateUrl(this)
  }
  get(name) {
    const n = usv(name)
    return paramsState.get(this).list.find(([k]) => k === n)?.[1] ?? null
  }
  getAll(name) {
    const n = usv(name)
    return paramsState.get(this).list.filter(([k]) => k === n).map(([, v]) => v)
  }
  has(name, value) {
    const n = usv(name), v = value === undefined ? undefined : usv(value)
    return paramsState.get(this).list.some(([k, x]) => k === n && (v === undefined || x === v))
  }
  set(name, value) {
    const state = paramsState.get(this)
    const n = usv(name), v = usv(value)
    const first = state.list.findIndex(([k]) => k === n)
    if (first < 0) state.list.push([n, v])
    else state.list = state.list.filter(([k], i) => i === first || k !== n).map((p, i) => (i === first ? [n, v] : p))
    updateUrl(this)
  }
  // Pelos nomes em unidades UTF-16, estável, como pede o padrão.
  sort() {
    const state = paramsState.get(this)
    state.list = state.list.map((p, i) => [p, i]).sort((a, b) => (a[0][0] < b[0][0] ? -1 : a[0][0] > b[0][0] ? 1 : a[1] - b[1])).map(([p]) => p)
    updateUrl(this)
  }
  forEach(fn, thisArg) {
    for (const [k, v] of paramsState.get(this).list) fn.call(thisArg, v, k, this)
  }
  *entries() { for (const [k, v] of paramsState.get(this).list) yield [k, v] }
  *keys() { for (const [k] of paramsState.get(this).list) yield k }
  *values() { for (const [, v] of paramsState.get(this).list) yield v }
  [Symbol.iterator]() { return this.entries() }
  toString() { return serializeForm(paramsState.get(this).list) }
}
webClass(WebURLSearchParams, 'URLSearchParams')

// O que muda no searchParams volta ao query do URL dele.
function updateUrl(params) {
  const { list, url } = paramsState.get(params)
  if (!url) return
  const text = serializeForm(list)
  urlRecords.get(url).query = text === '' ? null : text
}

/* ------------------------------------------------------------------------------- Punycode -- */

// O Punycode do RFC 3492, seção 6, com os parâmetros da seção 5.
const BASE = 36, T_MIN = 1, T_MAX = 26, SKEW = 38, DAMP = 700, INITIAL_BIAS = 72, INITIAL_N = 128

function adapt(delta, points, first) {
  delta = first ? Math.floor(delta / DAMP) : delta >> 1
  delta += Math.floor(delta / points)
  let k = 0
  while (delta > ((BASE - T_MIN) * T_MAX) >> 1) { delta = Math.floor(delta / (BASE - T_MIN)); k += BASE }
  return k + Math.floor(((BASE - T_MIN + 1) * delta) / (delta + SKEW))
}
const digit = d => String.fromCharCode(d < 26 ? d + 97 : d + 22)

export function punycodeEncode(label) {
  const points = Array.from(label, ch => ch.codePointAt(0))
  let out = points.filter(c => c < 0x80).map(c => String.fromCharCode(c)).join('')
  const basic = out.length
  let handled = basic
  if (basic) out += '-'
  let n = INITIAL_N, delta = 0, bias = INITIAL_BIAS
  while (handled < points.length) {
    const m = Math.min(...points.filter(c => c >= n))
    delta += (m - n) * (handled + 1)
    n = m
    for (const c of points) {
      if (c < n) delta++
      if (c !== n) continue
      let q = delta
      for (let k = BASE; ; k += BASE) {
        const t = k <= bias ? T_MIN : k >= bias + T_MAX ? T_MAX : k - bias
        if (q < t) break
        out += digit(t + ((q - t) % (BASE - t)))
        q = Math.floor((q - t) / (BASE - t))
      }
      out += digit(q)
      bias = adapt(delta, handled + 1, handled === basic)
      delta = 0
      handled++
    }
    delta++
    n++
  }
  return out
}

// O rótulo decodificado, ou null quando o Punycode é inválido.
export function punycodeDecode(text) {
  const at = text.lastIndexOf('-')
  const points = []
  for (let i = 0; i < Math.max(at, 0); i++) {
    const c = text.charCodeAt(i)
    if (c >= 0x80) return null
    points.push(c)
  }
  let n = INITIAL_N, i = 0, bias = INITIAL_BIAS
  for (let p = at > 0 ? at + 1 : 0; p < text.length;) {
    const old = i
    let w = 1
    for (let k = BASE; ; k += BASE) {
      if (p >= text.length) return null
      const c = text.charCodeAt(p++)
      const d = c >= 0x30 && c <= 0x39 ? c - 22 : c >= 0x41 && c <= 0x5a ? c - 65 : c >= 0x61 && c <= 0x7a ? c - 97 : BASE
      if (d >= BASE) return null
      i += d * w
      const t = k <= bias ? T_MIN : k >= bias + T_MAX ? T_MAX : k - bias
      if (d < t) break
      w *= BASE - t
      if (i > 0x10ffff * 64) return null
    }
    bias = adapt(i - old, points.length + 1, old === 0)
    n += Math.floor(i / (points.length + 1))
    i %= points.length + 1
    if (n > 0x10ffff) return null
    points.splice(i++, 0, n)
  }
  return String.fromCodePoint(...points)
}

/* ----------------------------------------------------------------------------------- Host -- */

const FAILURE = Symbol('falha')

// Os caracteres proibidos num host, e num domínio (estes, mais os de controle, o % e o DEL).
const FORBIDDEN_HOST = /[\u0000\t\n\r #/:<>?@[\\\]^|]/
const FORBIDDEN_DOMAIN = /[\u0000-\u001f #%/:<>?@[\\\]^|\u007f]/

// O IPv4 do URL Standard: até quatro partes, em decimal, octal (0...) ou hexadecimal (0x...).
function ipv4Number(part) {
  if (part === '') return FAILURE
  let radix = 10
  if (/^0x/i.test(part)) { radix = 16; part = part.slice(2) }
  else if (part.length > 1 && part[0] === '0') { radix = 8; part = part.slice(1) }
  if (part === '') return 0
  const ok = radix === 16 ? /^[0-9a-f]+$/i : radix === 8 ? /^[0-7]+$/ : /^[0-9]+$/
  return ok.test(part) ? parseInt(part, radix) : FAILURE
}
function endsInNumber(text) {
  const parts = text.split('.')
  if (parts.at(-1) === '') {
    if (parts.length === 1) return false
    parts.pop()
  }
  const last = parts.at(-1)
  return /^[0-9]+$/.test(last) || ipv4Number(last) !== FAILURE
}
function parseIPv4(text) {
  const parts = text.split('.')
  if (parts.at(-1) === '' && parts.length > 1) parts.pop()
  if (parts.length > 4) return FAILURE
  const numbers = []
  for (const part of parts) {
    const n = ipv4Number(part)
    if (n === FAILURE) return FAILURE
    numbers.push(n)
  }
  if (numbers.slice(0, -1).some(n => n > 255)) return FAILURE
  if (numbers.at(-1) >= 256 ** (5 - numbers.length)) return FAILURE
  let address = numbers.at(-1)
  for (let i = 0; i < numbers.length - 1; i++) address += numbers[i] * 256 ** (3 - i)
  return [address >>> 24, (address >>> 16) & 255, (address >>> 8) & 255, address & 255].join('.')
}

// O IPv6 do URL Standard: oito partes de 16 bits, com o :: e um IPv4 no fim.
function parseIPv6(text) {
  const address = [0, 0, 0, 0, 0, 0, 0, 0]
  const cps = Array.from(text)
  let piece = 0, compress = null, p = 0
  const c = () => cps[p]
  const hex = ch => ch !== undefined && /^[0-9a-f]$/i.test(ch)
  if (c() === ':') {
    if (cps[p + 1] !== ':') return FAILURE
    p += 2
    compress = ++piece
  }
  while (c() !== undefined) {
    if (piece === 8) return FAILURE
    if (c() === ':') {
      if (compress !== null) return FAILURE
      p++
      compress = ++piece
      continue
    }
    let value = 0, length = 0
    while (length < 4 && hex(c())) { value = value * 16 + parseInt(c(), 16); p++; length++ }
    if (c() === '.') {
      if (length === 0) return FAILURE
      p -= length
      if (piece > 6) return FAILURE
      let seen = 0
      while (c() !== undefined) {
        let v4 = null
        if (seen > 0) {
          if (c() === '.' && seen < 4) p++
          else return FAILURE
        }
        if (!/^[0-9]$/.test(c() ?? '')) return FAILURE
        while (/^[0-9]$/.test(c() ?? '')) {
          const n = Number(c())
          if (v4 === null) v4 = n
          else if (v4 === 0) return FAILURE
          else v4 = v4 * 10 + n
          if (v4 > 255) return FAILURE
          p++
        }
        address[piece] = address[piece] * 0x100 + v4
        seen++
        if (seen === 2 || seen === 4) piece++
      }
      if (seen !== 4) return FAILURE
      break
    } else if (c() === ':') {
      p++
      if (c() === undefined) return FAILURE
    } else if (c() !== undefined) return FAILURE
    address[piece++] = value
  }
  if (compress !== null) {
    let swaps = piece - compress
    piece = 7
    while (piece !== 0 && swaps > 0) {
      const from = compress + swaps - 1
      ;[address[piece], address[from]] = [address[from], address[piece]]
      piece--
      swaps--
    }
  } else if (piece !== 8) return FAILURE
  return address
}
function serializeIPv6(address) {
  // A primeira sequência mais longa de duas ou mais partes zero vira ::.
  let best = -1, bestLength = 1
  for (let i = 0; i < 8;) {
    if (address[i] !== 0) { i++; continue }
    let j = i
    while (j < 8 && address[j] === 0) j++
    if (j - i > bestLength) { best = i; bestLength = j - i }
    i = j
  }
  let out = ''
  let ignore0 = false
  for (let i = 0; i < 8; i++) {
    if (ignore0 && address[i] === 0) continue
    ignore0 = false
    if (best === i) {
      out += i === 0 ? '::' : ':'
      ignore0 = true
      continue
    }
    out += address[i].toString(16)
    if (i !== 7) out += ':'
  }
  return `[${out}]`
}

// O domain to ASCII, com o que dá do UTS 46 (no cabeçalho): o NFKC, as minúsculas, os pontos de
// outras escritas e o Punycode de cada rótulo.
function domainToASCII(domain) {
  let ascii
  const labels = domain.split('.')
  if (/^[\u0000-\u007f]*$/.test(domain) && !labels.some(l => /^xn--/i.test(l))) ascii = domain.toLowerCase()
  else {
    const mapped = domain.normalize('NFKC').toLowerCase().normalize('NFC').replace(/[。．｡]/g, '.')
    const out = []
    for (const label of mapped.split('.')) {
      if (label.startsWith('xn--')) {
        const decoded = punycodeDecode(label.slice(4))
        if (decoded === null || decoded === '' || /^[\u0000-\u007f]*$/.test(decoded) || decoded.normalize('NFC') !== decoded) return FAILURE
        out.push(label)
      } else if (/[^\u0000-\u007f]/.test(label)) out.push('xn--' + punycodeEncode(label))
      else out.push(label)
    }
    ascii = out.join('.')
  }
  if (ascii === '' || FORBIDDEN_DOMAIN.test(ascii)) return FAILURE
  return ascii
}

// O host parser: o IPv6 entre colchetes, o host opaco de um esquema que não é especial, e o domínio,
// que vira IPv4 quando termina num número.
function parseHost(input, opaque) {
  if (input.startsWith('[')) {
    if (!input.endsWith(']')) return FAILURE
    const address = parseIPv6(input.slice(1, -1))
    return address === FAILURE ? FAILURE : serializeIPv6(address)
  }
  if (opaque) return FORBIDDEN_HOST.test(input) ? FAILURE : percentEncode(input, C0_SET)
  const ascii = domainToASCII(utf8Text(percentDecode(input)))
  if (ascii === FAILURE) return FAILURE
  return endsInNumber(ascii) ? parseIPv4(ascii) : ascii
}

/* ------------------------------------------------------------------------------------ URL -- */

const SPECIAL = { 'ftp:': 21, 'file:': null, 'http:': 80, 'https:': 443, 'ws:': 80, 'wss:': 443 }
const isSpecial = record => Object.hasOwn(SPECIAL, record.scheme + ':')
const defaultPort = scheme => SPECIAL[scheme + ':'] ?? null

const isAlpha = ch => ch !== undefined && /^[a-z]$/i.test(ch)
const isWindowsDriveLetter = (text, normalized = false) => text.length === 2 && isAlpha(text[0]) && (text[1] === ':' || (!normalized && text[1] === '|'))
const startsWithDriveLetter = (cps, p) =>
  cps.length - p >= 2 && isAlpha(cps[p]) && (cps[p + 1] === ':' || cps[p + 1] === '|') &&
  (cps.length - p === 2 || ['/', '\\', '?', '#'].includes(cps[p + 2]))
const isSingleDot = s => s === '.' || s.toLowerCase() === '%2e'
const isDoubleDot = s => ['..', '.%2e', '%2e.', '%2e%2e'].includes(s.toLowerCase())

function shorten(record) {
  if (record.scheme === 'file' && record.path.length === 1 && isWindowsDriveLetter(record.path[0], true)) return
  record.path.pop()
}

// O fim de um segmento no path state: o .. tira o anterior, o . some, e o resto entra. Sem a barra
// depois, o .. e o . deixam o caminho terminando em /.
function endSegment(url, buffer, slash) {
  if (isDoubleDot(buffer)) {
    shorten(url)
    if (!slash) url.path.push('')
  } else if (isSingleDot(buffer)) {
    if (!slash) url.path.push('')
  } else {
    if (url.scheme === 'file' && url.path.length === 0 && isWindowsDriveLetter(buffer)) buffer = buffer[0] + ':'
    url.path.push(buffer)
  }
}

// O setter do pathname: o path start state e o path state com o state override, em que o ? e o #
// entram no caminho como %3F e %23.
function setPath(url, value) {
  const cps = Array.from(String(value).replace(/[\t\n\r]/g, ''))
  url.path = []
  let p = 0
  if (isSpecial(url)) {
    if (cps[0] === '/' || cps[0] === '\\') p = 1
  } else if (cps.length === 0) {
    if (url.host === null) url.path.push('')
    return
  } else if (cps[0] === '/') p = 1
  let buffer = ''
  for (; p <= cps.length; p++) {
    const c = cps[p]
    const slash = c === '/' || (isSpecial(url) && c === '\\')
    if (c === undefined || slash) {
      endSegment(url, buffer, slash)
      buffer = ''
    } else buffer += percentEncode(c, PATH_SET)
  }
}

const newRecord = () => ({ scheme: '', username: '', password: '', host: null, port: null, path: [], opaque: false, query: null, fragment: null })
const copyRecord = r => ({ ...r, path: r.opaque ? r.path : [...r.path] })

// O basic URL parser do URL Standard, sem o state override (os setters de baixo fazem o deles). O
// record é { scheme, username, password, host, port, path, opaque, query, fragment }, com o host já
// serializado; devolve FAILURE quando o endereço não é um endereço.
function basicParse(input, base = null) {
  const text = usv(input).replace(/^[\u0000- ]+|[\u0000- ]+$/g, '').replace(/[\t\n\r]/g, '')
  const cps = Array.from(text)
  const url = newRecord()
  let state = 'scheme start', buffer = ''
  let atSignSeen = false, insideBrackets = false, passwordTokenSeen = false
  for (let p = 0; p <= cps.length; p++) {
    const c = cps[p]
    switch (state) {
      case 'scheme start':
        if (isAlpha(c)) { buffer += c.toLowerCase(); state = 'scheme' }
        else { state = 'no scheme'; p-- }
        break
      case 'scheme':
        if (c !== undefined && /^[a-z0-9+\-.]$/i.test(c)) buffer += c.toLowerCase()
        else if (c === ':') {
          url.scheme = buffer
          buffer = ''
          if (url.scheme === 'file') state = 'file'
          else if (isSpecial(url) && base && base.scheme === url.scheme) state = 'special relative or authority'
          else if (isSpecial(url)) state = 'special authority slashes'
          else if (cps[p + 1] === '/') { state = 'path or authority'; p++ }
          else { url.opaque = true; url.path = ''; state = 'opaque path' }
        } else { buffer = ''; state = 'no scheme'; p = -1 }
        break
      case 'no scheme':
        if (!base || (base.opaque && c !== '#')) return FAILURE
        if (base.opaque) {
          Object.assign(url, { scheme: base.scheme, path: base.path, opaque: true, query: base.query, fragment: '' })
          state = 'fragment'
        } else { state = base.scheme === 'file' ? 'file' : 'relative'; p-- }
        break
      case 'special relative or authority':
        if (c === '/' && cps[p + 1] === '/') { state = 'special authority ignore slashes'; p++ }
        else { state = 'relative'; p-- }
        break
      case 'path or authority':
        if (c === '/') state = 'authority'
        else { state = 'path'; p-- }
        break
      case 'relative':
        url.scheme = base.scheme
        if (c === '/' || (isSpecial(url) && c === '\\')) state = 'relative slash'
        else {
          Object.assign(url, { username: base.username, password: base.password, host: base.host, port: base.port, path: [...base.path], query: base.query })
          if (c === '?') { url.query = ''; state = 'query' }
          else if (c === '#') { url.fragment = ''; state = 'fragment' }
          else if (c !== undefined) { url.query = null; shorten(url); state = 'path'; p-- }
        }
        break
      case 'relative slash':
        if (isSpecial(url) && (c === '/' || c === '\\')) state = 'special authority ignore slashes'
        else if (c === '/') state = 'authority'
        else {
          Object.assign(url, { username: base.username, password: base.password, host: base.host, port: base.port })
          state = 'path'
          p--
        }
        break
      case 'special authority slashes':
        state = 'special authority ignore slashes'
        if (c === '/' && cps[p + 1] === '/') p++
        else p--
        break
      case 'special authority ignore slashes':
        if (c !== '/' && c !== '\\') { state = 'authority'; p-- }
        break
      case 'authority':
        if (c === '@') {
          if (atSignSeen) buffer = '%40' + buffer
          atSignSeen = true
          for (const ch of buffer) {
            if (ch === ':' && !passwordTokenSeen) { passwordTokenSeen = true; continue }
            const encoded = percentEncode(ch, USERINFO_SET)
            if (passwordTokenSeen) url.password += encoded
            else url.username += encoded
          }
          buffer = ''
        } else if (c === undefined || c === '/' || c === '?' || c === '#' || (isSpecial(url) && c === '\\')) {
          if (atSignSeen && buffer === '') return FAILURE
          p -= Array.from(buffer).length + 1
          buffer = ''
          state = 'host'
        } else buffer += c
        break
      case 'host':
        if (c === ':' && !insideBrackets) {
          if (buffer === '') return FAILURE
          const host = parseHost(buffer, !isSpecial(url))
          if (host === FAILURE) return FAILURE
          url.host = host
          buffer = ''
          state = 'port'
        } else if (c === undefined || c === '/' || c === '?' || c === '#' || (isSpecial(url) && c === '\\')) {
          p--
          if (isSpecial(url) && buffer === '') return FAILURE
          const host = parseHost(buffer, !isSpecial(url))
          if (host === FAILURE) return FAILURE
          url.host = host
          buffer = ''
          state = 'path start'
        } else {
          if (c === '[') insideBrackets = true
          if (c === ']') insideBrackets = false
          buffer += c
        }
        break
      case 'port':
        if (c !== undefined && /^[0-9]$/.test(c)) buffer += c
        else if (c === undefined || c === '/' || c === '?' || c === '#' || (isSpecial(url) && c === '\\')) {
          if (buffer !== '') {
            const port = parseInt(buffer, 10)
            if (port > 65535) return FAILURE
            url.port = port === defaultPort(url.scheme) ? null : port
            buffer = ''
          }
          state = 'path start'
          p--
        } else return FAILURE
        break
      case 'file':
        url.scheme = 'file'
        url.host = ''
        if (c === '/' || c === '\\') state = 'file slash'
        else if (base && base.scheme === 'file') {
          Object.assign(url, { host: base.host, path: [...base.path], query: base.query })
          if (c === '?') { url.query = ''; state = 'query' }
          else if (c === '#') { url.fragment = ''; state = 'fragment' }
          else if (c !== undefined) {
            url.query = null
            if (!startsWithDriveLetter(cps, p)) shorten(url)
            else url.path = []
            state = 'path'
            p--
          }
        } else { state = 'path'; p-- }
        break
      case 'file slash':
        if (c === '/' || c === '\\') state = 'file host'
        else {
          if (base && base.scheme === 'file') {
            url.host = base.host
            if (!startsWithDriveLetter(cps, p) && base.path[0] !== undefined && isWindowsDriveLetter(base.path[0], true)) url.path.push(base.path[0])
          }
          state = 'path'
          p--
        }
        break
      case 'file host':
        if (c === undefined || c === '/' || c === '\\' || c === '?' || c === '#') {
          p--
          if (isWindowsDriveLetter(buffer)) state = 'path'
          else if (buffer === '') { url.host = ''; state = 'path start' }
          else {
            let host = parseHost(buffer, !isSpecial(url))
            if (host === FAILURE) return FAILURE
            if (host === 'localhost') host = ''
            url.host = host
            buffer = ''
            state = 'path start'
          }
        } else buffer += c
        break
      case 'path start':
        if (isSpecial(url)) { state = 'path'; if (c !== '/' && c !== '\\') p-- }
        else if (c === '?') { url.query = ''; state = 'query' }
        else if (c === '#') { url.fragment = ''; state = 'fragment' }
        else if (c !== undefined) { state = 'path'; if (c !== '/') p-- }
        break
      case 'path': {
        const slash = c === '/' || (isSpecial(url) && c === '\\')
        if (c === undefined || slash || c === '?' || c === '#') {
          endSegment(url, buffer, slash)
          buffer = ''
          if (c === '?') { url.query = ''; state = 'query' }
          if (c === '#') { url.fragment = ''; state = 'fragment' }
        } else buffer += percentEncode(c, PATH_SET)
        break
      }
      case 'opaque path':
        if (c === '?') { url.query = ''; state = 'query' }
        else if (c === '#') { url.fragment = ''; state = 'fragment' }
        else if (c !== undefined) url.path += percentEncode(c, C0_SET)
        break
      case 'query':
        if (c === undefined || c === '#') {
          url.query += percentEncode(buffer, isSpecial(url) ? SPECIAL_QUERY_SET : QUERY_SET)
          buffer = ''
          if (c === '#') { url.fragment = ''; state = 'fragment' }
        } else buffer += c
        break
      case 'fragment':
        if (c !== undefined) url.fragment += percentEncode(c, FRAGMENT_SET)
        break
    }
  }
  return url
}

const pathText = r => (r.opaque ? r.path : r.path.map(s => '/' + s).join(''))

function serialize(r, withFragment = true) {
  let out = r.scheme + ':'
  if (r.host !== null) {
    out += '//'
    if (r.username || r.password) out += r.username + (r.password ? ':' + r.password : '') + '@'
    out += r.host
    if (r.port !== null) out += ':' + r.port
  } else if (!r.opaque && r.path.length > 1 && r.path[0] === '') out += '/.'
  out += pathText(r)
  if (r.query !== null) out += '?' + r.query
  if (withFragment && r.fragment !== null) out += '#' + r.fragment
  return out
}

function origin(r) {
  if (r.scheme === 'blob') {
    const inner = basicParse(pathText(r))
    return inner !== FAILURE && (inner.scheme === 'http' || inner.scheme === 'https') ? origin(inner) : 'null'
  }
  if (!isSpecial(r) || r.scheme === 'file') return 'null'
  return `${r.scheme}://${r.host}${r.port === null ? '' : ':' + r.port}`
}

const urlRecords = new WeakMap()
const urlParams = new WeakMap()

// O record de um endereço com uma base opcional, ou FAILURE.
function parseWithBase(input, base) {
  let baseRecord = null
  if (base !== undefined) {
    baseRecord = basicParse(String(base))
    if (baseRecord === FAILURE) return FAILURE
  }
  return basicParse(String(input), baseRecord)
}

class WebURL {
  constructor(input, base) {
    const record = parseWithBase(input, base)
    if (record === FAILURE) throw new TypeError(`URL inválido: ${String(input)}`)
    urlRecords.set(this, record)
    const params = new WebURLSearchParams(record.query ?? '')
    paramsState.get(params).url = this
    urlParams.set(this, params)
  }
  static canParse(input, base) {
    return parseWithBase(input, base) !== FAILURE
  }
  static parse(input, base) {
    try {
      return new WebURL(input, base)
    } catch {
      return null
    }
  }
  get href() { return serialize(urlRecords.get(this)) }
  set href(value) {
    const record = basicParse(String(value))
    if (record === FAILURE) throw new TypeError(`URL inválido: ${String(value)}`)
    urlRecords.set(this, record)
    paramsState.get(urlParams.get(this)).list = parseForm(record.query ?? '')
  }
  get origin() { return origin(urlRecords.get(this)) }
  get protocol() { return urlRecords.get(this).scheme + ':' }
  get username() { return urlRecords.get(this).username }
  get password() { return urlRecords.get(this).password }
  get host() {
    const r = urlRecords.get(this)
    if (r.host === null) return ''
    return r.port === null ? r.host : `${r.host}:${r.port}`
  }
  get hostname() { return urlRecords.get(this).host ?? '' }
  get port() {
    const { port } = urlRecords.get(this)
    return port === null ? '' : String(port)
  }
  get pathname() { return pathText(urlRecords.get(this)) }
  set pathname(value) {
    const r = urlRecords.get(this)
    if (!r.opaque) setPath(r, value)
  }
  get search() {
    const { query } = urlRecords.get(this)
    return query === null || query === '' ? '' : '?' + query
  }
  set search(value) {
    const r = urlRecords.get(this)
    const text = String(value).replace(/[\t\n\r]/g, '')
    if (text === '') {
      r.query = null
      paramsState.get(urlParams.get(this)).list = []
      return
    }
    r.query = percentEncode(text.startsWith('?') ? text.slice(1) : text, isSpecial(r) ? SPECIAL_QUERY_SET : QUERY_SET)
    paramsState.get(urlParams.get(this)).list = parseForm(r.query)
  }
  get searchParams() { return urlParams.get(this) }
  get hash() {
    const { fragment } = urlRecords.get(this)
    return fragment === null || fragment === '' ? '' : '#' + fragment
  }
  set hash(value) {
    const r = urlRecords.get(this)
    const text = String(value).replace(/[\t\n\r]/g, '')
    r.fragment = text === '' ? null : percentEncode(text.startsWith('#') ? text.slice(1) : text, FRAGMENT_SET)
  }
  toString() { return this.href }
  toJSON() { return this.href }
}
webClass(WebURL, 'URL')

/* ---------------------------------------------------------------------------------- fetch -- */

const NORMAL_METHODS = ['DELETE', 'GET', 'HEAD', 'OPTIONS', 'POST', 'PUT']
const TOKEN = /^[!#$%&'*+\-.^_`|~0-9a-z]+$/i

// Os cabeçalhos de um init: nome em minúsculas, valor sem os espaços das pontas, e o repetido
// junto com ", ".
function headerList(init) {
  const out = {}
  const add = (name, value) => {
    const n = String(name).toLowerCase()
    if (!TOKEN.test(n)) throw new TypeError(`fetch: o cabeçalho ${name} tem um nome inválido`)
    const v = String(value).replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, '')
    if (/[\0\n\r]/.test(v)) throw new TypeError(`fetch: o cabeçalho ${name} tem um valor inválido`)
    out[n] = Object.hasOwn(out, n) ? `${out[n]}, ${v}` : v
  }
  if (init == null) return out
  if (typeof init !== 'object') throw new TypeError('fetch: os cabeçalhos têm que ser um objeto')
  if (typeof init.entries === 'function') for (const [k, v] of init.entries()) add(k, v)
  else if (typeof init[Symbol.iterator] === 'function') {
    for (const pair of init) {
      const items = [...pair]
      if (items.length !== 2) throw new TypeError('fetch: cada cabeçalho tem que ter um nome e um valor')
      add(items[0], items[1])
    }
  } else for (const key of Object.keys(init)) add(key, init[key])
  return out
}

// O corpo como texto ou bytes, e o Content-Type que ele pede quando o pedido não diz um.
function bodyOf(body) {
  if (body === undefined || body === null) return null
  if (typeof body === 'string') return { text: body, type: 'text/plain;charset=UTF-8' }
  if (typeof body === 'object' && paramsState.has(body)) return { text: body.toString(), type: 'application/x-www-form-urlencoded;charset=UTF-8' }
  if (typeof body === 'object' && blobBytes.has(body)) return { bytes: blobBytes.get(body), type: body.type || null }
  const bytes = bytesOf(body)
  if (bytes) return { bytes, type: null }
  return { text: String(body), type: 'text/plain;charset=UTF-8' }
}

// O pedido em texto JSON para a ponte, a partir do input e do init do fetch. Lança TypeError no que
// o fetch da web também recusa.
function requestOf(input, init) {
  const raw = input !== null && typeof input === 'object' && !urlRecords.has(input) && typeof input.url === 'string' ? input.url : String(input)
  let url
  try {
    url = new g.URL(raw)
  } catch {
    throw new TypeError(`fetch: o endereço não é um URL: ${raw}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new TypeError(`fetch failed: o motor só busca http e https, e não ${url.protocol}`)
  if (url.username || url.password) throw new TypeError('fetch: o endereço não pode ter usuário e senha')
  let method = init?.method === undefined ? 'GET' : String(init.method)
  if (!TOKEN.test(method)) throw new TypeError(`fetch: o método ${method} é inválido`)
  if (NORMAL_METHODS.includes(method.toUpperCase())) method = method.toUpperCase()
  if (['CONNECT', 'TRACE', 'TRACK'].includes(method.toUpperCase())) throw new TypeError(`fetch: o método ${method} é proibido`)
  const headers = headerList(init?.headers)
  const body = bodyOf(init?.body)
  if (body && (method === 'GET' || method === 'HEAD')) throw new TypeError('fetch: um pedido GET ou HEAD não tem corpo')
  if (body?.type && !Object.hasOwn(headers, 'content-type')) headers['content-type'] = body.type
  const signal = init?.signal ?? null
  const request = { url: url.href.replace(/#.*$/, ''), method, headers, signal: signal !== null }
  if (body?.text !== undefined) request.body = body.text
  else if (body) request.body64 = base64Encode(body.bytes)
  return { request, signal }
}

// Os cabeçalhos de uma resposta: get, has, forEach e os iteradores, sem mudar.
class WebHeaders {
  #map
  constructor(object) {
    this.#map = new Map(Object.entries(object ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
  }
  get(name) { return this.#map.get(String(name).toLowerCase()) ?? null }
  has(name) { return this.#map.has(String(name).toLowerCase()) }
  forEach(fn, thisArg) { for (const [k, v] of this.#map) fn.call(thisArg, v, k, this) }
  *entries() { yield* this.#map.entries() }
  *keys() { yield* this.#map.keys() }
  *values() { yield* this.#map.values() }
  [Symbol.iterator]() { return this.entries() }
}
webClass(WebHeaders, 'Headers')

// A resposta, sem body: o corpo se lê uma vez, por text, json, arrayBuffer, bytes ou blob.
class WebResponse {
  #bytes
  #used = false
  constructor(reply) {
    this.status = reply.status
    this.statusText = reply.statusText ?? ''
    this.ok = reply.status >= 200 && reply.status <= 299
    this.url = reply.url ?? ''
    this.redirected = Boolean(reply.redirected)
    this.type = 'basic'
    this.headers = new WebHeaders(reply.headers)
    this.#bytes = reply.body64 ? base64Decode(reply.body64) : new Uint8Array(0)
  }
  get bodyUsed() { return this.#used }
  #take() {
    if (this.#used) throw new TypeError('Body is unusable: Body has already been read')
    this.#used = true
    return this.#bytes
  }
  async arrayBuffer() { return this.#take().slice().buffer }
  async bytes() { return this.#take().slice() }
  async text() { return utf8Text(this.#take()) }
  async json() { return JSON.parse(utf8Text(this.#take())) }
  async blob() { return new g.Blob([this.#take()], { type: this.headers.get('content-type') ?? '' }) }
}
webClass(WebResponse, 'Response')

// Os pedidos esperando a resposta do Swift, pelo número.
const pending = new Map()
let lastFetch = 0

function webFetch(input, init) {
  return new Promise((resolve, reject) => {
    const { request, signal } = requestOf(input, init)
    if (signal?.aborted) {
      reject(signal.reason)
      return
    }
    const id = ++lastFetch
    const entry = { resolve, reject, signal, onAbort: null }
    if (signal) {
      entry.onAbort = () => {
        if (!pending.delete(id)) return
        abortBridge(id)
        reject(signal.reason)
      }
      signal.addEventListener('abort', entry.onAbort, { once: true })
    }
    pending.set(id, entry)
    fetchBridge(id, JSON.stringify(request))
  })
}

// A resposta do Swift a um pedido. A de um pedido que não espera mais (abortado, ou de outro
// contexto) não faz nada.
export function settleFetch(id, replyJson) {
  const entry = pending.get(id)
  if (!entry) return
  pending.delete(id)
  if (entry.signal) entry.signal.removeEventListener('abort', entry.onAbort, { once: true })
  let reply
  try {
    reply = JSON.parse(replyJson)
  } catch (e) {
    entry.reject(new TypeError('fetch failed: a resposta da ponte não é JSON', { cause: e }))
    return
  }
  if (reply.error !== undefined) {
    const cause = new Error(String(reply.error))
    if (reply.code !== undefined) cause.code = reply.code
    entry.reject(new TypeError(`fetch failed: ${reply.error}`, { cause }))
  } else entry.resolve(new WebResponse(reply))
}

/* --------------------------------------------------------------------------------- globais -- */

define('URL', WebURL)
define('URLSearchParams', WebURLSearchParams)
define('TextEncoder', WebTextEncoder)
define('TextDecoder', WebTextDecoder)
define('Blob', WebBlob)
define('AbortSignal', WebAbortSignal)
define('AbortController', WebAbortController)
Object.defineProperty(webBtoa, 'name', { value: 'btoa', configurable: true })
Object.defineProperty(webAtob, 'name', { value: 'atob', configurable: true })
define('btoa', webBtoa)
define('atob', webAtob)
if (typeof fetchBridge === 'function' && typeof abortBridge === 'function') {
  Object.defineProperty(webFetch, 'name', { value: 'fetch', configurable: true })
  define('fetch', webFetch)
}
