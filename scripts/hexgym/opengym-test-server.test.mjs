// Testes do scripts/hexgym/opengym-test-server.mjs, o openGym de verdade dos testes do HexSync (Task 5
// do plano da fase 5A). Cada teste sobe o script como o HexSync sobe, com --json e o stdin num pipe, e
// o fecha no fim. Precisam das dependências do api/ (npm ci --prefix api).
//
//   node --test scripts/hexgym/opengym-test-server.test.mjs

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'opengym-test-server.mjs')
const CODE = /^[A-HJ-NP-Z2-9]{8}$/

// O script com --json, a linha que ele imprime e o processo. O t.after fecha o stdin, se o teste não
// fechou, e espera o processo sair.
async function launch(t) {
  const child = spawn(process.execPath, [SCRIPT, '--json'], { stdio: ['pipe', 'pipe', 'pipe'] })
  let out = '', err = ''
  child.stderr.on('data', d => { err += d })
  const exited = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })))
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.stdin.end()
    await exited
  })
  const info = await new Promise((resolve, reject) => {
    child.stdout.on('data', d => {
      out += d
      const i = out.indexOf('\n')
      if (i >= 0) resolve(JSON.parse(out.slice(0, i)))
    })
    child.once('exit', code => reject(new Error(`o script saiu (${code}) antes de imprimir:\n${err}`)))
  })
  return { child, info, exited, stderr: () => err }
}

const post = (url, body, headers = {}) => fetch(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) })
const json = async r => {
  assert.equal(r.status, 200, `${r.url}: ${r.status}`)
  return r.json()
}
const bearer = token => ({ Authorization: `Bearer ${token}` })

test('starts, prints and cleans up', async t => {
  const { child, info, exited, stderr } = await launch(t)
  assert.deepEqual(Object.keys(info).sort(), ['control', 'dataDir', 'uid', 'url'])
  assert.match(info.url, /^http:\/\/127\.0\.0\.1:\d+$/)
  assert.match(info.control, /^http:\/\/127\.0\.0\.1:\d+$/)
  assert.ok(fs.existsSync(path.join(info.dataDir, 'secret')), 'a pasta tem o secret')
  const health = await json(await fetch(`${info.url}/api/health`))
  assert.deepEqual(health, { ok: true, users: 1, writable: true })
  assert.deepEqual(await json(await fetch(`${info.control}/stats`)), { dataGets: 0, puts: 0, gzipPuts: 0 })

  // Parado, o endereço recusa a conexão; de novo de pé, responde na mesma porta, com a mesma pasta.
  await json(await post(`${info.control}/stop`))
  await assert.rejects(fetch(`${info.url}/api/health`), /fetch failed/)
  await json(await post(`${info.control}/start`))
  assert.deepEqual(await json(await fetch(`${info.url}/api/health`)), health)

  // O stdin fechado faz o script sair sozinho, com 0, e levar a pasta.
  child.stdin.end()
  assert.deepEqual(await exited, { code: 0, signal: null }, stderr())
  assert.ok(!fs.existsSync(info.dataDir), 'a pasta sai junto')
})

test('each code request gives a code that redeems', async t => {
  const { info } = await launch(t)
  const redeem = async code => json(await post(`${info.url}/api/pair/redeem`, { code }))

  // Pedir e parear, duas vezes seguidas, na conta do começo.
  for (let i = 0; i < 2; i++) {
    const { code } = await json(await post(`${info.control}/code`))
    assert.match(code, CODE)
    const pairing = await redeem(code)
    assert.equal(pairing.user.id, info.uid)
    assert.match(pairing.token.split('.')[0], new RegExp(`^${info.uid}:\\d+:0:b$`))
  }

  // Outra conta, e um código dela.
  const { uid } = await json(await post(`${info.control}/user`))
  assert.notEqual(uid, info.uid)
  const { code } = await json(await post(`${info.control}/code`, { uid }))
  const other = await redeem(code)
  assert.equal(other.user.id, uid)

  // Um token com 1 dia de vida é renovado pelo GET /api/me; um com 80, não.
  const short = await json(await post(`${info.control}/token`, { uid, daysLeft: 1 }))
  const renewed = await json(await fetch(`${info.url}/api/me`, { headers: bearer(short.token) }))
  assert.equal(renewed.user.id, uid)
  assert.match(renewed.token, new RegExp(`^${uid}:\\d+:0:b\\.`))
  const long = await json(await post(`${info.control}/token`, { uid, daysLeft: 80 }))
  assert.equal((await json(await fetch(`${info.url}/api/me`, { headers: bearer(long.token) }))).token, undefined)

  // O GET /stats conta o GET /api/data que passou pelo proxy.
  await json(await fetch(`${info.url}/api/data`, { headers: bearer(other.token) }))
  assert.deepEqual(await json(await fetch(`${info.control}/stats`)), { dataGets: 1, puts: 0, gzipPuts: 0 })
})
