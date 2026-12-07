// Testes do host-web.js, o URL, o TextEncoder, o TextDecoder e o Blob que o motor dá ao
// JavaScriptCore (issue #26). O fetch e o AbortController vão pela ponte do Swift e são testados no
// HexEngineTests.swift, com o URLSession.
//
//   node --test apple/Packages/HexEngine/JS/host-web.test.mjs
//
// O host-web.js roda aqui num vm.createContext, que só tem o que a linguagem tem, sem o URL, o
// TextEncoder, o TextDecoder e o Blob do Node, como o JavaScriptCore. Assim o teste prova o
// complemento, e não o Node. O arquivo é um módulo só pelos export da frente das funções; o teste
// tira os export e roda o texto como script, no modo estrito de um módulo.
//
// Para comparar com o Node, as funções do lib (cleanUrl, zipStore, readZip, workoutFit) rodam no
// Node com o global trocado pelo complemento durante a chamada, e de novo com o do Node.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { cleanUrl } from '../../../../frontend/src/lib/media-refs.js'
import { readZip, zipStore } from '../../../../frontend/src/lib/zip.js'
import { workoutFit } from '../../../../frontend/src/lib/fit-export.js'

const SOURCE = fs.readFileSync(new URL('./host-web.js', import.meta.url), 'utf8')

// Um contexto sem os globais da web, com o host-web.js rodado nele.
function sandbox() {
  const context = vm.createContext({})
  const missing = vm.runInContext('[typeof URL, typeof URLSearchParams, typeof TextEncoder, typeof TextDecoder, typeof Blob, typeof AbortController, typeof btoa, typeof atob].join()', context)
  assert.equal(missing, 'undefined,undefined,undefined,undefined,undefined,undefined,undefined,undefined', 'o contexto já tinha os globais da web')
  vm.runInContext(`'use strict';${SOURCE.replace(/^export /gm, '')}`, context, { filename: 'host-web.js' })
  return context
}
const web = sandbox()

// Roda fn com os globais do Node trocados pelos do complemento, e põe os do Node de volta no fim.
async function withWeb(names, fn) {
  const saved = names.map(n => [n, globalThis[n]])
  for (const n of names) globalThis[n] = web[n]
  try {
    return await fn()
  } finally {
    for (const [n, v] of saved) globalThis[n] = v
  }
}

// Tudo o que o URL mostra de um endereço, ou o nome do erro.
function parts(URLClass, input, base) {
  try {
    const u = base === undefined ? new URLClass(input) : new URLClass(input, base)
    return {
      href: u.href, origin: u.origin, protocol: u.protocol, username: u.username, password: u.password, host: u.host,
      hostname: u.hostname, port: u.port, pathname: u.pathname, search: u.search, hash: u.hash,
      params: [...u.searchParams].map(([k, v]) => [k, v]), toString: String(u), json: JSON.stringify(u),
    }
  } catch (e) {
    return { error: e.name }
  }
}

// Os endereços que o cleanUrl recebe no media-refs.test.js do openGym (os 12 casos dele), cada um
// tal como o teste o escreve.
const CLEAN_URL_INPUTS = [
  'https://www.youtube.com/watch?v=123', 'http://example.com/guide',
  'youtube.com/watch?v=123', 'www.vimeo.com/456', '  youtu.be/abc  ',
  'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<h1>hi</h1>', 'vbscript:msgbox(1)', 'file:///etc/passwd', 'mailto:a@b.c', 'intent://x#Intent;end', 'blob:https://x/y',
  '', '   ',
  'https://user:secret@example.com/x', 'https://user@example.com/x',
  'https://example.com/' + 'a'.repeat(2020), 'https://example.com/' + 'a'.repeat(2100),
  'https://my-gym.com', 'https://a-b-c.example.org', 'https://x.co', 'https://xn--bcher-kva.ch', `https://${'a'.repeat(63)}.com`,
  'https://x-.com', 'https://-.com', 'https://my-gym-.com', 'https://a.b-', `https://${'a'.repeat(64)}.com`,
  'https://exa mple.com', 'https://',
  'not a url', 'https://not a url', 'hello', 'https://hello', 'http://a..b', 'https://-x.com', 'https://x%20y.com',
  'http://localhost:8080/x', 'http://192.168.1.10/guide', 'http://[::1]:3000/', 'https://müller.de/x', 'example.com./x',
]

// Outros endereços que o motor lê: os do Hevy, do coach e do servidor do openGym, e os cantos do
// WHATWG para http e https (porta padrão, IPv4 e IPv6, ponto e barra invertida no caminho, os
// caracteres que viram %XX em cada parte, maiúsculas no esquema e no nome).
const MORE = [
  ['/v1/workouts?page=1&pageSize=10', 'https://api.hevyapp.com'], ['v1/routines', 'https://api.hevyapp.com/'],
  ['../c/./d?x#y', 'https://a.com/b/e/f'], ['?q=2', 'https://a.com/p?q=1#h'], ['#só', 'https://a.com/p?q=1'],
  ['//outro.com/x', 'https://a.com/p'], ['https://b.com/z', 'https://a.com/p'], ['', 'https://a.com/p?q#h'],
  ['HTTPS://Example.COM:443/A/../B/%7e?Q=1 2&r=ç#F g'], ['http://example.com:80/'], ['http://example.com:8080'],
  ['https://example.com:99999/'], ['http://0x7f.1/'], ['http://127.0.0.1.'], ['http://256.1.1.1/'], ['http://1.2.3.4.5/'],
  ['http://[2001:DB8:0:0:0:0:0:1]/'], ['http://[::ffff:192.168.0.1]/'], ['http://[1:2:3:4:5:6:7:8:9]/'], ['http://[::1'],
  ['http:\\\\example.com\\a\\..\\b'], ['https://ex%41mple.com/'], ['https://a b.com'], ['https://a<b.com'],
  ['https://a.com/p q/"x"/<y>/`z`/{w}/ç/%zz'], ['https://a.com/?a=\'"<>` &b=ç'], ['https://a.com/#a "b" <c> `d`'],
  ['https://u:p@a.com/'], ['https://u%40x:p%3A@a.com/'], ['https://a.com/%2e%2E/b/.%2e/c'], ['https://a.com/a/b/..'],
  ['  https://a.com/\t\nx  '], ['https://ÉXEMPLO.com.br/ação'], ['https://日本語.jp/'], ['https://faß.de/'],
  ['https://a.com./'], ['https://a..com/'], ['ftp://x.com/'], ['opengym://auth/callback?code=abc'], ['mailto:a@b.c'],
  ['nada'], ['https:'], ['http://'], ['https://a.com:/x'], ['wss://chat.a.com/s?x=1'], ['https://a.com?x=1&y=&z&=w&x=2+3%20'],
]

test('url parses like WHATWG', async () => {
  const W = web.URL
  for (const input of CLEAN_URL_INPUTS) {
    const node = cleanUrl(input)
    assert.equal(await withWeb(['URL'], () => cleanUrl(input)), node, `cleanUrl(${JSON.stringify(input.slice(0, 60))})`)
    assert.deepEqual(parts(W, input.trim()), parts(URL, input.trim()), input.slice(0, 60))
  }
  for (const [input, base] of MORE) assert.deepEqual(parts(W, input, base), parts(URL, input, base), `${input} em ${base}`)

  // Um erro de endereço é TypeError, como no navegador, com o TypeError do mesmo contexto.
  assert.throws(() => new W('nada'), e => e instanceof vm.runInContext('TypeError', web))
  assert.throws(() => new W('/x', 'também nada'), e => e.name === 'TypeError')
  assert.equal(W.canParse('https://a.com'), true); assert.equal(W.canParse('nada'), false)

  // As mudanças pelo searchParams voltam ao endereço, e as do search voltam ao searchParams.
  const u = new W('https://a.com/p?x=1#h')
  u.searchParams.append('nome', 'São Paulo & Rio'); u.searchParams.set('x', '2')
  const n = new URL('https://a.com/p?x=1#h')
  n.searchParams.append('nome', 'São Paulo & Rio'); n.searchParams.set('x', '2')
  assert.equal(u.href, n.href)
  u.search = '?a=b c'; n.search = '?a=b c'
  assert.equal(u.href, n.href); assert.deepEqual([...u.searchParams].map(([k, v]) => [k, v]), [...n.searchParams])
  u.hash = 'fim'; u.pathname = '/outro caminho'; n.hash = 'fim'; n.pathname = '/outro caminho'
  assert.equal(u.href, n.href)

  // O URLSearchParams sozinho: de texto, de objeto e de pares, com sort, has, delete e o toString.
  const P = web.URLSearchParams
  for (const init of ['?a=1&b=2&a=3', 'a=%C3%A7+x&b', { z: '1', a: 'ç ã' }, [['b', '2'], ['a', '1'], ['b', '1']]]) {
    const p = new P(init), q = new URLSearchParams(init)
    p.sort(); q.sort()
    assert.equal(p.toString(), q.toString()); assert.deepEqual([...p.getAll('b')], q.getAll('b')); assert.equal(p.get('nada'), q.get('nada'))
    assert.equal(p.has('a'), q.has('a')); p.delete('a'); q.delete('a'); assert.equal(String(p), String(q)); assert.equal(p.size, q.size)
  }
})

test('text codec round-trips', () => {
  const enc = new web.TextEncoder(), dec = new web.TextDecoder()
  const text = 'Remada com ação, coração e 💪🏽 no 中文: ok'
  const bytes = enc.encode(text)
  assert.deepEqual([...bytes], [...new TextEncoder().encode(text)])
  assert.equal(dec.decode(bytes), text)
  assert.equal(enc.encoding, 'utf-8'); assert.equal(dec.encoding, 'utf-8')

  // A metade de um emoji vira U+FFFD na ida, e um byte inválido vira U+FFFD na volta, como no Node.
  assert.deepEqual([...enc.encode('a\ud83db')], [...new TextEncoder().encode('a\ud83db')])
  for (const bad of [[0xff, 0x61, 0xc3], [0xe2, 0x82], [0xf0, 0x9f, 0x92], [0xed, 0xa0, 0x80], [0xc0, 0xaf], [0xf4, 0x90, 0x80, 0x80], [0xef, 0xbb, 0xbf, 0x61]]) {
    const u8 = new Uint8Array(bad)
    assert.equal(dec.decode(u8), new TextDecoder().decode(u8), bad.join(','))
  }
  // O fatal recusa com TypeError, o ignoreBOM deixa o BOM, e o decode aceita ArrayBuffer, outro
  // TypeArray, DataView e nada.
  assert.throws(() => new web.TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array([0xff])), e => e.name === 'TypeError')
  assert.equal(new web.TextDecoder('utf8', { ignoreBOM: true }).decode(new Uint8Array([0xef, 0xbb, 0xbf, 0x61])), '\ufeffa')
  assert.equal(dec.decode(bytes.buffer), text); assert.equal(dec.decode(new DataView(bytes.buffer, 0, 5)), 'Remad')
  assert.equal(dec.decode(new Uint16Array([0x6261])), 'ab'); assert.equal(dec.decode(), '')
  assert.throws(() => new web.TextDecoder('latin1'), e => e.name === 'RangeError')
  const into = new Uint8Array(4), r = enc.encodeInto('açúcar', into)
  assert.deepEqual([r.read, r.written, [...into]], [2, 3, [0x61, 0xc3, 0xa7, 0]])

  // O btoa e o atob, o base64 de um texto binário (o mintHandle do coach-local.js), como no Node: um
  // caractere acima de U+00FF, ou um base64 malformado, lança o InvalidCharacterError.
  const binary = Array.from({ length: 256 }, (_, i) => String.fromCharCode(i)).join('')
  for (const s of ['', 'a', 'ab', 'abc', 'çã', binary, undefined, null, 12]) {
    assert.equal(web.btoa(s), btoa(s), String(s).slice(0, 10)); assert.equal(web.atob(btoa(s)), atob(btoa(s)))
  }
  for (const s of ['YQ', ' Y W\nI =', 'YWJj\t', 'AA==', 'YQ==']) assert.equal(web.atob(s), atob(s), s)
  const refused = (fn, s) => {
    let mine, node
    try { fn(web)(s) } catch (e) { mine = [e.name, e.message] }
    try { fn(globalThis)(s) } catch (e) { node = [e.name, e.message] }
    assert.deepEqual(mine, node, s); assert.ok(node, s)
  }
  for (const s of ['ā', 'a💪']) refused(g => g.btoa, s)
  for (const s of ['Y', 'YQ=', 'YQ==a', 'Y=Q=', 'YQ===', '!!!!', 'é===']) refused(g => g.atob, s)
})

test('blob slices and reads', async () => {
  const B = web.Blob
  assert.equal(await new B(['ab', new Uint8Array([99])]).slice(1).text(), 'bc')
  const blob = new B(['olá ', new B(['mundo']), new Uint8Array([33, 34]).subarray(1), new Uint8Array([10, 35]).buffer, new DataView(new Uint8Array([36, 37]).buffer, 1)], { type: 'Text/Plain' })
  const node = new Blob(['olá ', new Blob(['mundo']), new Uint8Array([33, 34]).subarray(1), new Uint8Array([10, 35]).buffer, new DataView(new Uint8Array([36, 37]).buffer, 1)], { type: 'Text/Plain' })
  assert.equal(blob.size, node.size); assert.equal(blob.type, node.type); assert.equal(await blob.text(), await node.text())
  assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())], [...new Uint8Array(await node.arrayBuffer())])
  for (const [a, b, type] of [[2], [-3], [-3, -1], [5, 2], [0, 100, 'x/y'], [undefined, 4], [1.7, 3.2]]) {
    const mine = blob.slice(a, b, type), theirs = node.slice(a, b, type)
    assert.deepEqual([mine.size, mine.type, await mine.text()], [theirs.size, theirs.type, await theirs.text()], `slice(${a}, ${b})`)
  }
  assert.equal(Object.prototype.toString.call(blob), '[object Blob]')
  assert.equal(new B().size, 0); assert.equal(new B(['x'], { type: 'ç' }).type, '')
  // Mudar os bytes de onde a parte veio não muda o Blob.
  const source = new Uint8Array([1, 2, 3]), copy = new B([source]); source[0] = 9
  assert.deepEqual([...new Uint8Array(await copy.arrayBuffer())], [1, 2, 3])
})

// O treino do documento semana-ppl do app (FixtureDocuments.swift), lido como o texts.test.mjs lê.
function pplWorkout() {
  const swift = fs.readFileSync(new URL('../../../HexGym/Fixtures/FixtureDocuments.swift', import.meta.url), 'utf8')
  const m = swift.match(/static let semanaPPL = #"""\n([\s\S]*?)\n\s*"""#/)
  assert.ok(m, 'não achei o semanaPPL no FixtureDocuments.swift')
  const doc = JSON.parse(m[1])
  assert.ok(doc.workouts.length > 0)
  return { workout: doc.workouts.at(-1), unit: doc.unit || 'kg' }
}

test('zip and fit match node', async () => {
  const names = ['Blob', 'TextEncoder', 'TextDecoder']
  const now = new Date(2026, 11, 7, 18, 45, 12)
  const zipBytes = async () => {
    const zip = await zipStore([
      { name: 'opengym-backup.json', blob: new Blob(['{"treinos":[1,2,3],"nota":"ação"}'], { type: 'application/json' }) },
      { name: 'mídia/foto 1.bin', blob: new Blob([new Uint8Array(300).map((_, i) => (i * 7) & 255)]) },
    ], { now })
    const entries = await readZip(zip)
    const read = await Promise.all(entries.map(async e => [e.name, e.size, [...new Uint8Array(await e.blob.arrayBuffer())]]))
    return { bytes: [...new Uint8Array(await zip.arrayBuffer())], read, type: zip.type }
  }
  const node = await zipBytes()
  const mine = await withWeb(names, zipBytes)
  assert.deepEqual(mine, node)
  assert.equal(mine.read[1][0], 'mídia/foto 1.bin')

  const { workout, unit } = pplWorkout()
  const fit = () => [...workoutFit(workout, { unit, version: '1.4.6' })]
  assert.deepEqual(await withWeb(names, fit), fit())
})
