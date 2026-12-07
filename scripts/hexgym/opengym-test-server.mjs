#!/usr/bin/env node
// O servidor do openGym de verdade, para os testes do HexSync e para abrir o app pareado (Task 5 do
// plano da fase 5A): o api/server.js deste repositório numa pasta temporária, numa porta livre, com
// uma conta que tem uma chave de acesso de mentira (o softPasskey de api/test/helpers.mjs).
//
//   node scripts/hexgym/opengym-test-server.mjs          # diz o endereço, a conta e os argumentos do app
//   node scripts/hexgym/opengym-test-server.mjs --json   # uma linha só: {url, control, uid, dataDir}
//
// Precisa das dependências do api/ (npm ci --prefix api), e de nenhuma outra.
//
// O url é o de um proxy fino do node:http na frente do api/server.js, que conta o que passa por ele.
// O control é um endereço local do próprio script, com estas rotas:
//   POST /code {uid?}            um código de pareamento novo, pelo POST /api/pair/create de verdade,
//                                com o cookie de sessão assinado pelo DATA_DIR/secret e a prova de dono
//                                pela chave de mentira, como o api/test/server-pairing.test.js. O
//                                servidor guarda um código vivo por conta: o pedido seguinte apaga o
//                                anterior, então o teste pede um logo antes de cada pareamento. Sem
//                                uid, a conta do começo.
//   POST /user {name?}           outra conta, pelas rotas register/options e register/verify de
//                                verdade, com outra chave de mentira; devolve {uid}.
//   POST /token {uid?, daysLeft} um token de sessão do tipo b (o de um aparelho pareado) que vence em
//                                daysLeft dias, assinado pelo DATA_DIR/secret como o mintSession do
//                                server-pairing.test.js. O GET /api/me só renova um token que passou da
//                                metade da vida (SESSION_DAYS, 90 dias).
//   POST /stop, POST /start      param e sobem o servidor e o proxy, na mesma pasta e na mesma porta. O
//                                proxy fecha junto, para o cliente ver a conexão recusada (o .offline
//                                do HexSync) e não um 502.
//   GET /stats                   {dataGets, puts, gzipPuts}: quantos GET /api/data, quantos PUT
//                                /api/data e, deles, quantos com Content-Encoding: gzip passaram.
//
// O script sai quando o stdin fecha (o processo que o abriu morreu ou fechou o pipe), no Ctrl-C e no
// Ctrl-D, e apaga a pasta ao sair, para não ficar processo nem pasta solta. Por isso, em segundo plano
// num shell, ele precisa de um stdin que fica aberto: com o /dev/null, ele sai na hora.
// Node 22. O log do api/server.js fica guardado e só sai no stderr quando o servidor cai sozinho.

import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SELF = fs.realpathSync(fileURLToPath(import.meta.url))
const ROOT = path.join(path.dirname(SELF), '..', '..')
const API = path.join(ROOT, 'api')
const { boundPort, softPasskey } = await import(pathToFileURL(path.join(API, 'test', 'helpers.mjs')).href)

// O endereço e o RP_ID com que a chave de mentira assina, os padrões do softPasskey.
const ORIGIN = 'http://localhost:8080'
const RP_ID = 'localhost'
const HOST = '127.0.0.1'
const DAY_MS = 86400000
// Quanto do log do api/server.js fica guardado, para o erro de quando ele cai.
const LOG_KEEP = 20000

// A resposta JSON de uma rota do control.
function reply(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) })
  res.end(text)
}

// O corpo JSON de um pedido ao control, ou {} sem corpo.
function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', d => chunks.push(d))
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim()
      if (!text) return resolve({})
      try { resolve(JSON.parse(text)) } catch { reject(new Error('o corpo não é JSON')) }
    })
    req.on('error', reject)
  })
}

// Fecha um servidor do node:http e as conexões abertas nele, e espera o fim.
function closeServer(server) {
  return new Promise(resolve => {
    if (!server.listening) return resolve()
    server.close(() => resolve())
    server.closeAllConnections()
  })
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, HOST, () => {
      server.off('error', reject)
      resolve(server.address().port)
    })
  })
}

// Sobe tudo e devolve {url, control, uid, dataDir, close}. O close para o servidor, fecha o proxy e o
// control e apaga a pasta.
export async function startTestServer() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hexgym-opengym-'))
  const secret = crypto.randomBytes(32).toString('hex')
  fs.writeFileSync(path.join(dataDir, 'secret'), secret, { mode: 0o600 })
  const keys = new Map()   // uid -> a chave de mentira da conta
  const stats = { dataGets: 0, puts: 0, gzipPuts: 0 }
  let child = null, api = null, proxyPort = 0, log = '', stopping = false

  // O api/server.js num processo filho, com PORT=0: ele escolhe a porta e a diz na linha de início,
  // que o boundPort lê (o motivo está no helpers.mjs). O NODE_TEST_CONTEXT de um node --test por
  // fora não vai junto.
  async function startApi() {
    const { NODE_TEST_CONTEXT: _context, ...env } = process.env
    child = spawn(process.execPath, ['server.js'], {
      cwd: API, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...env, PORT: '0', DATA_DIR: dataDir, ORIGIN, RP_ID },
    })
    const keep = d => { log = (log + d).slice(-LOG_KEEP) }
    child.stdout.on('data', keep)
    child.stderr.on('data', keep)
    const me = child
    child.once('exit', code => {
      if (me !== child) return
      api = null
      if (!stopping) process.stderr.write(`o api/server.js saiu sozinho (${code}):\n${log}\n`)
    })
    const port = await boundPort(child, () => log)
    api = `http://${HOST}:${port}`
  }

  async function stopApi() {
    const c = child
    if (!c || c.exitCode !== null || c.signalCode !== null) { api = null; return }
    stopping = true
    const exited = new Promise(resolve => c.once('exit', resolve))
    c.kill('SIGTERM')
    const timer = setTimeout(() => c.kill('SIGKILL'), 3000)
    await exited
    clearTimeout(timer)
    stopping = false
    api = null
  }

  // O proxy: conta e repassa cada pedido, como veio, ao api/server.js.
  const proxy = http.createServer((req, res) => {
    const route = req.url.split('?')[0]
    if (route === '/api/data' && req.method === 'GET') stats.dataGets++
    if (route === '/api/data' && req.method === 'PUT') {
      stats.puts++
      if (String(req.headers['content-encoding'] || '').trim().toLowerCase() === 'gzip') stats.gzipPuts++
    }
    if (!api) { res.writeHead(502); res.end(); return }
    const up = http.request(api + req.url, { method: req.method, headers: req.headers }, answer => {
      res.writeHead(answer.statusCode, answer.headers)
      answer.pipe(res)
    })
    up.on('error', () => {
      if (!res.headersSent) res.writeHead(502)
      res.end()
    })
    req.pipe(up)
  })

  // Uma chamada direta ao api/server.js, sem passar pelo proxy, para não entrar nas contas.
  async function call(route, { body, headers = {} } = {}) {
    if (!api) throw new Error('o servidor está parado (POST /start sobe de novo)')
    const r = await fetch(api + route, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    })
    const answer = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(`${route} respondeu ${r.status}: ${JSON.stringify(answer)}`)
    return answer
  }

  // A versão de sessão da conta (o sv que o POST /api/logout/all aumenta), lida do db.json.
  function sessionVersion(uid) {
    const db = JSON.parse(fs.readFileSync(path.join(dataDir, 'db.json'), 'utf8'))
    return db.users.find(u => u.id === uid)?.sv || 0
  }

  // O makeSession do api/server.js: `uid:exp:sv:kind`, com o HMAC-SHA256 do secret.
  function session(uid, ms, kind) {
    const payload = `${uid}:${Date.now() + ms}:${sessionVersion(uid)}:${kind}`
    return payload + '.' + crypto.createHmac('sha256', secret).update(payload).digest('base64url')
  }

  async function register(name) {
    const key = softPasskey(ORIGIN)
    const { cid, options } = await call('/api/register/options', { body: { name } })
    const { user } = await call('/api/register/verify', { body: { cid, credential: key.attestation(options.challenge) } })
    keys.set(user.id, key)
    return user.id
  }

  async function pairCode(uid) {
    const key = keys.get(uid)
    if (!key) throw new Error(`conta desconhecida: ${uid}`)
    const { cid, options } = await call('/api/login/options')
    const proof = { cid, credential: key.assertion(options.challenge) }
    const { code } = await call('/api/pair/create', { body: proof, headers: { Cookie: `gymsid=${session(uid, DAY_MS, 'c')}` } })
    return code
  }

  await startApi()
  proxyPort = await listen(proxy, 0)
  const uid = await register('Pessoa de teste')
  let accounts = 1

  const routes = {
    'POST /code': async body => ({ code: await pairCode(body.uid ?? uid) }),
    'POST /user': async body => ({ uid: await register(body.name ?? `Outra pessoa ${++accounts}`) }),
    'POST /token': async body => {
      const days = Number(body.daysLeft)
      if (!Number.isFinite(days)) throw new Error('daysLeft precisa ser um número')
      const who = body.uid ?? uid
      if (!keys.has(who)) throw new Error(`conta desconhecida: ${who}`)
      return { token: session(who, days * DAY_MS, 'b') }
    },
    'POST /stop': async () => {
      await closeServer(proxy)
      await stopApi()
      return { ok: true }
    },
    'POST /start': async () => {
      if (!api) await startApi()
      if (!proxy.listening) await listen(proxy, proxyPort)
      return { ok: true }
    },
    'GET /stats': async () => ({ ...stats }),
  }
  const control = http.createServer(async (req, res) => {
    const handler = routes[`${req.method} ${req.url.split('?')[0]}`]
    if (!handler) return reply(res, 404, { error: 'rota desconhecida' })
    try {
      reply(res, 200, await handler(await readJson(req)))
    } catch (err) {
      reply(res, 500, { error: err.message })
    }
  })
  const controlPort = await listen(control, 0)

  let closed = false
  async function close() {
    if (closed) return
    closed = true
    await closeServer(control)
    await closeServer(proxy)
    await stopApi()
    fs.rmSync(dataDir, { recursive: true, force: true })
  }
  // Se o processo sair por outro caminho, o filho e a pasta saem mesmo assim.
  process.once('exit', () => {
    if (closed) return
    if (child && child.exitCode === null) child.kill('SIGKILL')
    fs.rmSync(dataDir, { recursive: true, force: true })
  })

  return { url: `http://${HOST}:${proxyPort}`, control: `http://${HOST}:${controlPort}`, uid, dataDir, close, pairCode: () => pairCode(uid) }
}

async function main(argv) {
  const json = argv.includes('--json')
  const server = await startTestServer()
  let done = false
  const finish = async () => {
    if (done) return
    done = true
    await server.close()
    process.exit(0)
  }
  process.stdin.on('end', finish)
  process.stdin.on('close', finish)
  process.stdin.resume()
  process.on('SIGINT', finish)
  process.on('SIGTERM', finish)
  const { url, control, uid, dataDir } = server
  if (json) {
    console.log(JSON.stringify({ url, control, uid, dataDir }))
    return
  }
  const code = await server.pairCode()
  console.log([
    `O openGym de teste está em ${url}`,
    `  pasta: ${dataDir}`,
    `  conta: ${uid}`,
    `  controle: ${control}`,
    `Para abrir o app pareado (o código vale 5 minutos):`,
    `  -HexGymServer ${url} -HexGymPairCode ${code}`,
    `Um código novo: curl -X POST ${control}/code`,
    'Ctrl-C ou Ctrl-D fecha o servidor e apaga a pasta.',
  ].join('\n'))
}

// Chamado como script, e não importado.
const isMain = () => {
  try { return !!process.argv[1] && fs.realpathSync(process.argv[1]) === SELF } catch { return false }
}
if (isMain()) {
  main(process.argv.slice(2)).catch(err => {
    console.error(`o openGym de teste não subiu: ${err.stack || err.message}`)
    process.exit(1)
  })
}
