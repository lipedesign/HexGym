// Testes do scripts/hexgym/check.mjs, o comando de teste do HexGym.
//
//   node --test scripts/hexgym/check.test.mjs
//
// A mensagem do teste "unknown part" lista as partes do PARTS: quem acrescenta
// uma parte atualiza a mensagem esperada aqui.
// Os dois testes do link simbólico (issue #39) chamam o check.mjs por links num diretório
// temporário, que cada um apaga no fim.
// Os quatro testes da issue #44 (uma parte que não roda nenhum teste falha) vêm depois deles: a
// regra sem processo; os dois que rodam uma cópia do check.mjs numa pasta temporária, com ou sem
// o NODE_TEST_CONTEXT no ambiente; e o do aviso do isMain(), com uma pasta temporária vazia. Cada
// um apaga a sua pasta no fim. Os dois da issue #12 vêm logo depois dos dois que rodam a cópia: a
// conta e a falha das rodadas do gerador de regiões, com scripts Python de mentira na pasta dela, e o
// run_tests.py de verdade sozinho numa pasta sem testes. Eles rodam o python3 da máquina, mas nunca
// o gerador.
// Os três da issue #18 (a conta do Vitest e a do engine-load.mjs) vêm depois, também com pastas
// temporárias, e nenhum roda o Vitest de verdade nem o jsc.
// Os cinco da issue #19 (a parte packages, a conta do swift test e a parte sem o swift) vêm no fim,
// com um swift e um xcode.mjs de mentira em pastas temporárias, e nenhum roda o swift de verdade. A
// issue #20 pôs o HexStore no fim da parte packages, e os dois deles que prendem as rodadas da parte
// esperam também a dele. A issue #62 pôs o HexDesign logo depois do HexStore: o teste dela vem no
// fim, e os mesmos dois esperam também a rodada do HexDesign. A issue #95 pôs o HexBody logo depois
// do HexDesign: os mesmos dois esperam também a rodada dele, e o teste da #62 prende as duas. A issue
// #199 pôs o HexSync logo depois do HexBody, e os mesmos dois esperam também a rodada dele. A issue
// #242 pôs o WatchCore por último, logo depois do HexSync, e os mesmos dois esperam também a dele.
// Os quatro da issue #22 (a parte app e a conta do xcodebuild test) vêm depois, com um xcodebuild e um
// xcrun de mentira numa pasta temporária, e nenhum roda o Xcode nem um simulador de verdade. A issue
// #245 pôs a rodada "testes do Watch" no fim da parte app: os três deles que prendem a parte esperam
// também a dela, e o do HEXGYM_SIMULATOR confere também o HEXGYM_WATCH_SIMULATOR.
// A issue #90 pôs a rodada "idiomas em dia" no começo da parte engine, antes do script do motor: o
// teste da parte packages prende também as rodadas da parte engine que não são teste, na ordem. A
// issue #116 pôs "casos do editor de rotina em dia" logo depois dos casos gravados do motor, e o mesmo
// teste a prende.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { PARTS, planChecks, runChecks, runParts, spawnCheck } from './check.mjs'

test('the scripts part runs the node tests of scripts/hexgym, then the regions --check and the regions tests', () => {
  assert.deepEqual(planChecks(['scripts']).map(c => [c.name, c.cmd, ...c.args]), [
    ['testes dos scripts', 'node', '--test', 'scripts/hexgym/*.test.mjs'],
    ['regiões em dia', 'python3', '-I', 'scripts/hexbody/regions/build_exercise_regions.py', '--check'],
    ['testes do gerador de regiões', 'python3', '-I', 'scripts/hexbody/regions/run_tests.py'],
  ])
})
test('no part means every part, in PARTS order', () => {
  assert.deepEqual(planChecks([]), Object.values(PARTS).flat())
})
test('an unknown part fails with the list of parts', () => {
  assert.throws(() => planChecks(['x']), /parte desconhecida: x \(partes: scripts, engine, load, packages, app\)/)
})
test('runChecks stops at the first failure', async () => {
  const ran = []
  const r = await runChecks([{ name: 'a' }, { name: 'b' }, { name: 'c' }], async c => { ran.push(c.name); return c.name === 'b' ? 1 : 0 })
  assert.deepEqual(r, { ok: false, failed: 'b' }); assert.deepEqual(ran, ['a', 'b'])
})

const HERE = fs.realpathSync(import.meta.dirname)
const REPO = path.join(HERE, '..', '..')

// Um link para esta pasta, o caso da issue #39, e um para o próprio check.mjs, num diretório
// temporário que sai no fim do teste. O rmSync apaga os links, não o que eles apontam.
function linkedScripts(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hexgym-check-'))
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
  fs.symlinkSync(HERE, path.join(tmp, 'hexgym'))
  fs.symlinkSync(path.join(HERE, 'check.mjs'), path.join(tmp, 'check.mjs'))
  return [path.join(tmp, 'hexgym', 'check.mjs'), path.join(tmp, 'check.mjs')]
}

test('through a symlink, check.mjs runs as a script, with or without --preserve-symlinks-main', t => {
  for (const script of linkedScripts(t)) {
    for (const flags of [[], ['--preserve-symlinks-main']]) {
      const args = [...flags, script, '--list']
      const r = spawnSync(process.execPath, args, { encoding: 'utf8' })
      assert.equal(r.status, 0, `node ${args.join(' ')}: ${r.stderr}`)
      assert.match(r.stdout, /^scripts\n/, `node ${args.join(' ')}`)
    }
  }
})

// Rodar a parte scripts pelo link chamaria este arquivo de novo, e o node --test aninhado num
// teste pula os arquivos e sai com 0: por isso a checagem aqui só mostra a pasta em que rodou,
// e a saída é só essa pasta, porque importado o check.mjs não roda nada. O --preserve-symlinks
// deixa o import.meta.url com o caminho do link, como o --preserve-symlinks-main faz com o
// script chamado direto.
test('through a symlink, the checks still run at the root of the repository', t => {
  for (const script of linkedScripts(t)) {
    const code = `const { spawnCheck } = await import(${JSON.stringify(pathToFileURL(script).href)})
process.exitCode = await spawnCheck({ name: 'pasta', cmd: process.execPath, args: ['-p', 'process.cwd()'] })`
    const r = spawnSync(process.execPath, ['--preserve-symlinks', '--input-type=module', '-e', code], { encoding: 'utf8' })
    assert.equal(r.status, 0, `${script}: ${r.stderr}`)
    assert.equal(r.stdout, `${REPO}\n`, script)
  }
})

// A regra da issue #44 sem processo: o run de mentira conta os testes de cada checagem e devolve
// o código dela. A parte engine tem a forma da Task 5, uma checagem que não é teste e uma que é.
test('a part passes when its checks pass and, together, ran at least one test', async () => {
  const ran = []
  const run = async (check, count) => { ran.push(check.name); count(check.tests ?? 0); return check.code ?? 0 }
  const engine = [{ name: 'script do motor em dia' }, { name: 'testes do script do motor', tests: 3 }]
  assert.deepEqual(await runParts({ engine }, run), { ok: true })
  assert.deepEqual(await runParts({ load: [{ name: 'carga' }], engine }, run), { ok: false, part: 'load', tests: 0 })
  assert.deepEqual(await runParts({ engine: [{ name: 'quebrado', code: 1 }, ...engine] }, run), { ok: false, failed: 'quebrado', part: 'engine' })
  assert.deepEqual(ran, ['script do motor em dia', 'testes do script do motor', 'carga', 'quebrado'])
})

// Uma cópia do check.mjs numa pasta temporária, que sai no fim do teste, com os arquivos pedidos
// ao lado dela. A raiz da cópia é essa pasta: a parte scripts só acha os testes que estiverem
// ali, e nunca este arquivo, que se chamaria de novo. A cópia roda a parte scripts e, com um
// engine-load.mjs de mentira ao lado dela, a parte load; os arquivos da parte engine não estão
// na pasta. Os dois módulos que o check.mjs importa (xcode.mjs e engine-cases.mjs, desde a issue
// #19) vão junto, porque sem eles a cópia nem abre; nenhum dos dois é teste. Desde a issue #12, a
// parte scripts roda também os dois scripts do gerador de regiões: na cópia, eles são os de mentira
// do REGIONS, que saem com 0 sem contar nada, ou os do regions pedido.
const REGIONS = { 'build_exercise_regions.py': '', 'run_tests.py': '' }
function copiedCheck(t, files = {}, regions = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hexgym-check-'))
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
  const dir = path.join(tmp, 'scripts', 'hexgym')
  fs.mkdirSync(dir, { recursive: true })
  for (const name of ['check.mjs', 'xcode.mjs', 'engine-cases.mjs']) fs.copyFileSync(path.join(HERE, name), path.join(dir, name))
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text)
  const regionsDir = path.join(tmp, 'scripts', 'hexbody', 'regions')
  fs.mkdirSync(regionsDir, { recursive: true })
  for (const [name, text] of Object.entries({ ...REGIONS, ...regions })) fs.writeFileSync(path.join(regionsDir, name), text)
  return path.join(dir, 'check.mjs')
}

// Todo processo aberto por um node --test herda o NODE_TEST_CONTEXT=child dele. Cada caso diz o
// ambiente que quer: sem a variável, ou com ela.
const { NODE_TEST_CONTEXT: _, ...WITHOUT_CONTEXT } = process.env
const ONE_TEST = "import { test } from 'node:test'\ntest('um', () => {})\n"
const runScripts = (script, env) => spawnSync(process.execPath, [script, 'scripts'], { encoding: 'utf8', env })

test('check.mjs fails when a part finds no test file', t => {
  const r = runScripts(copiedCheck(t), WITHOUT_CONTEXT)
  assert.equal(r.status, 1, r.stdout)
  assert.match(r.stderr, /a parte scripts não rodou nenhum teste/)
  assert.match(r.stdout, /\nfalhou: scripts \(nenhum teste\)\n$/)
})
test('check.mjs counts the tests that node --test ran, and fails when NODE_TEST_CONTEXT makes it skip them', t => {
  const script = copiedCheck(t, { 'um.test.mjs': ONE_TEST })
  const ran = runScripts(script, WITHOUT_CONTEXT)
  assert.equal(ran.status, 0, ran.stderr)
  assert.match(ran.stdout, /\nok\n$/)
  const skipped = runScripts(script, { ...WITHOUT_CONTEXT, NODE_TEST_CONTEXT: 'child' })
  assert.equal(skipped.status, 1, skipped.stdout)
  assert.match(skipped.stderr, /a parte scripts não rodou nenhum teste/)
  assert.match(skipped.stdout, /\nfalhou: scripts \(nenhum teste\)\n$/)
})

// As duas rodadas do gerador de regiões da issue #12, com os scripts de mentira da cópia: o
// run_tests.py conta pelo arquivo de HEXGYM_CHECK_COUNT_FILE, como o de verdade, e um --check que sai
// com 1 derruba a parte antes dos testes dele.
const PY_COUNTED = "import os\nopen(os.environ['HEXGYM_CHECK_COUNT_FILE'], 'w').write('# tests 4\\n# pass 4\\n# fail 0\\n')\n"
test('the scripts part counts what the regions tests write in HEXGYM_CHECK_COUNT_FILE, and fails when the regions are stale', t => {
  const counted = runScripts(copiedCheck(t, {}, { 'run_tests.py': PY_COUNTED }), WITHOUT_CONTEXT)
  assert.equal(counted.status, 0, counted.stderr)
  assert.match(counted.stdout, /\n▶ regiões em dia\n▶ testes do gerador de regiões\ntestes contados: scripts 4\nok\n$/)
  const stale = runScripts(copiedCheck(t, {}, { 'build_exercise_regions.py': 'raise SystemExit(1)\n', 'run_tests.py': PY_COUNTED }), WITHOUT_CONTEXT)
  assert.equal(stale.status, 1, stale.stdout)
  assert.match(stale.stdout, /\n▶ regiões em dia\ntestes contados: scripts 0\nfalhou: regiões em dia\n$/)
})

// O run_tests.py de verdade, copiado sozinho para uma pasta temporária, que sai no fim do teste: ele
// procura os testes na própria pasta, não acha nenhum, grava # pass 0 e sai com 1, como uma parte
// vazia do check.mjs.
test('the regions run_tests.py fails and counts zero when it finds no test', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hexgym-check-'))
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
  fs.copyFileSync(path.join(REPO, 'scripts', 'hexbody', 'regions', 'run_tests.py'), path.join(tmp, 'run_tests.py'))
  const count = path.join(tmp, 'count')
  const r = spawnSync('python3', ['-I', path.join(tmp, 'run_tests.py')], { encoding: 'utf8', env: { ...WITHOUT_CONTEXT, HEXGYM_CHECK_COUNT_FILE: count } })
  assert.equal(r.status, 1, r.stderr)
  assert.match(r.stderr, /nenhum teste rodou/)
  assert.match(fs.readFileSync(count, 'utf8'), /^# pass 0$/m)
})

// O isMain() que não lê o argv[1] não sai calado. Com o -e, o argv[1] é o primeiro argumento
// depois do código: aqui, um caminho que não existe, dentro de uma pasta temporária vazia.
test('check.mjs says on stderr that nothing ran when it cannot tell whether it is the script', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hexgym-check-'))
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
  const code = `await import(${JSON.stringify(pathToFileURL(path.join(HERE, 'check.mjs')).href)})`
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code, path.join(tmp, 'nao-existe')], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.stdout, '')
  assert.match(r.stderr, /check\.mjs: nenhuma checagem rodou/)
})

// A conta da issue #18. A parte load roda numa cópia do check.mjs com um engine-load.mjs de mentira,
// que grava a conta no arquivo de HEXGYM_CHECK_COUNT_FILE como o de verdade grava, ou não grava
// nada. O Vitest é um npx de mentira (fakeVitest).
const COUNTED = "import fs from 'node:fs'\nfs.writeFileSync(process.env.HEXGYM_CHECK_COUNT_FILE, '# tests 3\\n# pass 3\\n# fail 0\\n')\n"
const runPart = (script, part, env) => spawnSync(process.execPath, [script, part], { encoding: 'utf8', env })

test('the load part counts what engine-load.mjs writes in the file of HEXGYM_CHECK_COUNT_FILE, and fails without the file', t => {
  const counted = runPart(copiedCheck(t, { 'engine-load.mjs': COUNTED }), 'load', WITHOUT_CONTEXT)
  assert.equal(counted.status, 0, counted.stderr)
  assert.match(counted.stdout, /\ntestes contados: load 3\nok\n$/)
  const silent = runPart(copiedCheck(t, { 'engine-load.mjs': '' }), 'load', WITHOUT_CONTEXT)
  assert.equal(silent.status, 1, silent.stdout)
  assert.match(silent.stderr, /a parte load não rodou nenhum teste/)
  assert.match(silent.stdout, /\ntestes contados: load 0\nfalhou: load \(nenhum teste\)\n$/)
})

// Um Vitest de mentira, numa pasta que sai no fim do teste: o vitest e o std-env que o spawnCheck lê
// para escolher os reporters da tela (com o isAgent pedido) e um npx que guarda os argumentos que
// recebeu e, com report, grava no arquivo do --outputFile.json um relatório com 7 testes que
// passaram. O npx é um sh que chama o Node, para o caminho dele acabar em npx.
function fakeVitest(t, { isAgent, report = true }) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hexgym-check-'))
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
  const files = {
    'node_modules/vitest/package.json': '{"name":"vitest","version":"0.0.0"}\n',
    'node_modules/std-env/package.json': '{"name":"std-env","type":"module","exports":"./index.mjs"}\n',
    'node_modules/std-env/index.mjs': `export const isAgent = ${isAgent}\n`,
    'npx.cjs': [
      "const fs = require('node:fs')",
      'const argv = process.argv.slice(2)',
      `fs.writeFileSync(${JSON.stringify(path.join(tmp, 'args.json'))}, JSON.stringify(argv))`,
      ...(report ? [
        "const out = argv.find(a => a.startsWith('--outputFile.json='))",
        "fs.writeFileSync(out.slice('--outputFile.json='.length), JSON.stringify({ numPassedTests: 7, numTotalTests: 8 }))",
      ] : []),
    ].join('\n') + '\n',
    npx: `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(path.join(tmp, 'npx.cjs'))} "$@"\n`,
  }
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(tmp, name)), { recursive: true })
    fs.writeFileSync(path.join(tmp, name), text)
  }
  fs.chmodSync(path.join(tmp, 'npx'), 0o755)
  return { cwd: tmp, cmd: path.join(tmp, 'npx'), args: () => JSON.parse(fs.readFileSync(path.join(tmp, 'args.json'), 'utf8')) }
}

test('a Vitest check counts the passed tests of its json report, with the screen reporters Vitest would pick', async t => {
  for (const [isAgent, actions, screen] of [[false, 'false', ['default']], [true, 'true', ['agent', 'github-actions']]]) {
    const vitest = fakeVitest(t, { isAgent })
    let tests
    const check = { name: 'vitest', cmd: vitest.cmd, args: ['vitest', 'run', '--config', 'x.config.js'], cwd: vitest.cwd, env: { GITHUB_ACTIONS: actions } }
    assert.equal(await spawnCheck(check, n => { tests = n }), 0)
    assert.equal(tests, 7)
    const argv = vitest.args(), json = argv.find(a => a.startsWith('--outputFile.json='))
    assert.deepEqual(argv, ['vitest', 'run', ...screen.map(r => `--reporter=${r}`), '--reporter=json', json, '--config', 'x.config.js'])
    assert.ok(!fs.existsSync(path.dirname(json.slice('--outputFile.json='.length))), 'a pasta da checagem sai no fim')
  }
})
test('a Vitest that writes no report counts zero, and its part fails', async t => {
  const vitest = fakeVitest(t, { isAgent: false, report: false })
  const engine = [{ name: 'vitest', cmd: vitest.cmd, args: ['vitest', 'run'], cwd: vitest.cwd, env: { GITHUB_ACTIONS: 'false' } }]
  assert.deepEqual(await runParts({ engine }), { ok: false, part: 'engine', tests: 0 })
})

// A parte packages da issue #19, sem rodar nada: o swift test de todos os testes do HexEngine no
// primeiro fuso, e o dos casos gravados em cada um dos outros dois, com o que o primeiro compilou; e,
// desde a issue #20, o de todos os testes do HexStore, sem fuso, e, desde a issue #62 e a #95, o de
// todos os do HexDesign e o de todos os do HexBody, também sem fuso, e, desde a issue #199, o de todos
// os do HexSync, do mesmo jeito, e, desde a issue #242, o de todos os do WatchCore, por último, com
// --parallel, para o XUnit do XCTest sair. O DEVELOPER_DIR do ambiente
// ganha do resto no developerDir, então o args e o env saem iguais em qualquer máquina: com /x, o
// swiftTestFlags não dá nenhum argumento.
test('the packages part runs every HexEngine test in the first zone, the recorded cases in each other zone, and every HexStore, HexDesign, HexBody, HexSync and WatchCore test', t => {
  const before = process.env.DEVELOPER_DIR
  t.after(() => { if (before === undefined) delete process.env.DEVELOPER_DIR; else process.env.DEVELOPER_DIR = before })
  process.env.DEVELOPER_DIR = '/x'
  const hexengine = ['swift', 'test', '--package-path', 'apple/Packages/HexEngine']
  const recorded = [...hexengine, '--skip-build', '--filter', 'RecordedCasesTests']
  const hexstore = ['swift', 'test', '--package-path', 'apple/Packages/HexStore']
  const hexdesign = ['swift', 'test', '--package-path', 'apple/Packages/HexDesign']
  const hexbody = ['swift', 'test', '--package-path', 'apple/Packages/HexBody']
  const hexsync = ['swift', 'test', '--package-path', 'apple/Packages/HexSync']
  const watchcore = ['swift', 'test', '--package-path', 'apple/Packages/WatchCore', '--parallel']
  assert.deepEqual(PARTS.packages.map(c => [c.cmd, ...c.args()]), [hexengine, recorded, recorded, hexstore, hexdesign, hexbody, hexsync, watchcore])
  assert.deepEqual(PARTS.packages.map(c => c.env()), [
    ...['America/Sao_Paulo', 'Europe/Zurich', 'Pacific/Auckland'].map(zone => ({ DEVELOPER_DIR: '/x', TZ: zone, HEXGYM_CASES: zone })),
    { DEVELOPER_DIR: '/x' },
    { DEVELOPER_DIR: '/x' },
    { DEVELOPER_DIR: '/x' },
    { DEVELOPER_DIR: '/x' },
    { DEVELOPER_DIR: '/x' },
  ])
  assert.deepEqual(PARTS.engine.slice(0, 4).map(c => [c.name, c.cmd, ...c.args]), [
    ['idiomas em dia', 'node', 'scripts/build-hexgym-langs.mjs', '--check'],
    ['script do motor em dia', 'node', 'scripts/build-hexgym-engine.mjs', '--check'],
    ['casos gravados em dia', 'node', 'scripts/hexgym/record-engine-cases.mjs', '--check'],
    ['casos do editor de rotina em dia', 'node', 'scripts/hexgym/record-routine-cases.mjs', '--check'],
  ])
})

// Um swift de mentira, numa pasta que sai no fim do teste: um sh que chama o Node, para o caminho
// dele acabar em swift, e guarda, de cada chamada, os argumentos que recebeu e o
// HEXGYM_CHECK_COUNT_FILE, o TZ, o HEXGYM_CASES e o DEVELOPER_DIR que herdou.
// Com report, ele grava no arquivo do --xunit-output um XUnit como o do Swift Testing, com dois
// testes que passaram, um pulado, um que falhou e um com erro, e ao lado dele o arquivo com
// -swift-testing no nome, que o Xcode completo grava, com mais um que passou.
const XUNIT = `<?xml version="1.0" encoding="UTF-8"?>
<testsuites>
<testsuite name="TestResults" errors="1" tests="5" failures="1" skipped="1" time="0.01">
<testcase classname="HexEngineTests" name="passa()" time="0.001" />
<testcase classname="HexEngineTests" name="1 > 0()" time="0.001">
<system-out>um texto com a palavra skipped</system-out>
</testcase>
<testcase classname="HexEngineTests" name="pulado()" time="0">
<skipped />
</testcase>
<testcase classname="HexEngineTests" name="falha()" time="0.001">
<failure message="esperava 1" />
</testcase>
<testcase classname="HexEngineTests" name="erro()" time="0.001">
<error message="lançou" />
</testcase>
</testsuite>
</testsuites>
`
const XUNIT_SWIFT_TESTING = `<?xml version="1.0" encoding="UTF-8"?>
<testsuites>
<testsuite name="TestResults" errors="0" tests="1" failures="0" skipped="0" time="0.01">
<testcase classname="RecordedCasesTests" name="casos()" time="0.001" />
</testsuite>
</testsuites>
`
function fakeSwift(t, { report }) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hexgym-check-'))
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
  const seen = path.join(tmp, 'seen.jsonl')
  const files = {
    'swift.cjs': [
      "const fs = require('node:fs')",
      'const argv = process.argv.slice(2)',
      "const { HEXGYM_CHECK_COUNT_FILE: countFile = null, TZ: tz = null, HEXGYM_CASES: cases = null, DEVELOPER_DIR: dev = null } = process.env",
      `fs.appendFileSync(${JSON.stringify(seen)}, JSON.stringify({ argv, countFile, tz, cases, dev }) + '\\n')`,
      ...(report ? [
        "const out = argv[argv.indexOf('--xunit-output') + 1]",
        `fs.writeFileSync(out, ${JSON.stringify(XUNIT)})`,
        `fs.writeFileSync(out.replace(/\\.xml$/, '-swift-testing.xml'), ${JSON.stringify(XUNIT_SWIFT_TESTING)})`,
      ] : []),
    ].join('\n') + '\n',
    swift: `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(path.join(tmp, 'swift.cjs'))} "$@"\n`,
  }
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(tmp, name), text)
  fs.chmodSync(path.join(tmp, 'swift'), 0o755)
  return { cwd: tmp, cmd: path.join(tmp, 'swift'), seen: () => fs.readFileSync(seen, 'utf8').trim().split('\n').map(l => JSON.parse(l)) }
}

test('a swift test check counts the passed test cases of its XUnit files, and does not get HEXGYM_CHECK_COUNT_FILE', async t => {
  const swift = fakeSwift(t, { report: true })
  let tests
  const check = { name: 'swift', cmd: swift.cmd, args: ['test', '--package-path', 'x', '--filter', 'Casos'], cwd: swift.cwd }
  assert.equal(await spawnCheck(check, n => { tests = n }), 0)
  assert.equal(tests, 3)
  const [{ argv, countFile }] = swift.seen(), xunit = argv[2]
  assert.deepEqual(argv, ['test', '--xunit-output', xunit, '--package-path', 'x', '--filter', 'Casos'])
  assert.equal(countFile, null)
  assert.ok(!fs.existsSync(path.dirname(xunit)), 'a pasta da checagem sai no fim')
})
test('a swift test that writes no XUnit counts zero, and its part fails', async t => {
  const swift = fakeSwift(t, { report: false })
  const packages = [{ name: 'swift', cmd: swift.cmd, args: ['test'], cwd: swift.cwd }]
  assert.deepEqual(await runParts({ packages }), { ok: false, part: 'packages', tests: 0 })
})

// A parte packages de ponta a ponta, numa cópia do check.mjs: um xcode.mjs de mentira, que dá um
// DEVELOPER_DIR e dois argumentos marcados para ele, e o swift de mentira no começo do PATH. As oito
// rodadas levam os mesmos argumentos, inclusive as duas com --skip-build; cada uma do HexEngine leva o
// seu fuso, e a do HexStore, a do HexDesign, a do HexBody, a do HexSync e a do WatchCore, nenhum; a do
// WatchCore leva também o --parallel. Para isso se ver, o
// ambiente da cópia vai sem TZ e sem HEXGYM_CASES.
const MARKED = [
  "export function developerDir() { return '/caminho/de/mentira' }",
  "export function swiftTestFlags(dir) { return dir === '/caminho/de/mentira' ? ['-Xswiftc', '-marca'] : [] }",
].join('\n') + '\n'
test('every swift test of the packages part gets the same swiftTestFlags, each HexEngine run its own zone, and the HexStore, HexDesign, HexBody, HexSync and WatchCore runs none', t => {
  const swift = fakeSwift(t, { report: true })
  const { TZ: _tz, HEXGYM_CASES: _cases, ...env } = { ...WITHOUT_CONTEXT, PATH: `${swift.cwd}${path.delimiter}${process.env.PATH}` }
  const r = runPart(copiedCheck(t, { 'xcode.mjs': MARKED }), 'packages', env)
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /\ntestes contados: packages 24\nok\n$/)
  const calls = swift.seen()
  assert.deepEqual(calls.map(c => c.argv.slice(0, 2)), Array(8).fill(['test', '--xunit-output']))
  const flags = ['-Xswiftc', '-marca', '--package-path', 'apple/Packages/HexEngine']
  assert.deepEqual(calls.map(({ argv, tz, cases, dev }) => ({ rest: argv.slice(3), tz, cases, dev })), [
    { rest: flags, tz: 'America/Sao_Paulo', cases: 'America/Sao_Paulo', dev: '/caminho/de/mentira' },
    { rest: [...flags, '--skip-build', '--filter', 'RecordedCasesTests'], tz: 'Europe/Zurich', cases: 'Europe/Zurich', dev: '/caminho/de/mentira' },
    { rest: [...flags, '--skip-build', '--filter', 'RecordedCasesTests'], tz: 'Pacific/Auckland', cases: 'Pacific/Auckland', dev: '/caminho/de/mentira' },
    { rest: ['-Xswiftc', '-marca', '--package-path', 'apple/Packages/HexStore'], tz: null, cases: null, dev: '/caminho/de/mentira' },
    { rest: ['-Xswiftc', '-marca', '--package-path', 'apple/Packages/HexDesign'], tz: null, cases: null, dev: '/caminho/de/mentira' },
    { rest: ['-Xswiftc', '-marca', '--package-path', 'apple/Packages/HexBody'], tz: null, cases: null, dev: '/caminho/de/mentira' },
    { rest: ['-Xswiftc', '-marca', '--package-path', 'apple/Packages/HexSync'], tz: null, cases: null, dev: '/caminho/de/mentira' },
    { rest: ['-Xswiftc', '-marca', '--package-path', 'apple/Packages/WatchCore', '--parallel'], tz: null, cases: null, dev: '/caminho/de/mentira' },
  ])
})

// Sem o swift: o developerDir do xcode.mjs de mentira lança como o de verdade numa máquina sem Xcode
// nem Command Line Tools. A cópia abre, o --list e a parte scripts seguem, e só a packages falha, ao
// preparar a primeira checagem dela.
const NO_SWIFT = [
  "export function developerDir() { throw new Error('nenhum Xcode encontrado: instale o Xcode 27.2 ou defina DEVELOPER_DIR') }",
  'export function swiftTestFlags() { return [] }',
].join('\n') + '\n'
test('without swift, only the packages part fails', t => {
  const script = copiedCheck(t, { 'um.test.mjs': ONE_TEST, 'xcode.mjs': NO_SWIFT })
  const list = runPart(script, '--list', WITHOUT_CONTEXT)
  assert.equal(list.status, 0, list.stderr)
  assert.match(list.stdout, /\npackages\n {2}HexEngine, com os casos gravados em America\/Sao_Paulo: swift \(calculado ao rodar\) \[env: \(calculado ao rodar\)\]\n/)
  const r = spawnSync(process.execPath, [script, 'scripts', 'packages'], { encoding: 'utf8', env: WITHOUT_CONTEXT })
  assert.equal(r.status, 1, r.stdout)
  assert.match(r.stderr, /não deu para preparar "HexEngine, com os casos gravados em America\/Sao_Paulo": nenhum Xcode encontrado/)
  assert.match(r.stdout, /\ntestes contados: scripts 1, packages 0\nfalhou: HexEngine, com os casos gravados em America\/Sao_Paulo\n$/)
})

// A rodada do HexDesign da issue #62, a do HexBody da issue #95, a do HexSync da issue #199 e a do
// WatchCore da issue #242, sem rodar nada, no formato do teste da #19 e da #20: a do HexDesign vem logo
// depois da do HexStore, a do HexBody logo depois da do HexDesign, a do HexSync logo depois da do
// HexBody, a do WatchCore logo depois da do HexSync, por último, e cada uma é a mesma rodada do
// HexStore com o pacote trocado, o mesmo comando, os mesmos argumentos com apple/Packages/<pacote> no
// lugar de apple/Packages/HexStore (e, no WatchCore, o --parallel no fim) e o mesmo env. Com o
// DEVELOPER_DIR /x, o args e o env saem iguais em qualquer máquina.
test('the packages part runs HexDesign after HexStore, HexBody after HexDesign, HexSync after HexBody and WatchCore last, after HexSync, with the same flags and env', t => {
  const before = process.env.DEVELOPER_DIR
  t.after(() => { if (before === undefined) delete process.env.DEVELOPER_DIR; else process.env.DEVELOPER_DIR = before })
  process.env.DEVELOPER_DIR = '/x'
  const names = PARTS.packages.map(c => c.name)
  const store = names.indexOf('HexStore')
  assert.ok(store >= 0, `a parte packages não tem a rodada do HexStore: ${names.join(', ')}`)
  const hexstore = PARTS.packages[store]
  for (const [i, name, after] of [[1, 'HexDesign', 'HexStore'], [2, 'HexBody', 'HexDesign'], [3, 'HexSync', 'HexBody'], [4, 'WatchCore', 'HexSync']]) {
    assert.equal(names[store + i], name, `depois do ${after} vem ${names[store + i] ?? 'nada'}`)
    const check = PARTS.packages[store + i], folder = `apple/Packages/${name}`
    assert.equal(check.cmd, hexstore.cmd)
    assert.equal(check.cwd, hexstore.cwd)
    // O WatchCore leva --parallel no fim, para o swift test gravar o XUnit do XCTest.
    const extra = name === 'WatchCore' ? ['--parallel'] : []
    assert.deepEqual(check.args(), [...hexstore.args().map(a => (a === 'apple/Packages/HexStore' ? folder : a)), ...extra])
    assert.ok(check.args().includes(folder))
    assert.deepEqual(check.env(), hexstore.env())
  }
  assert.equal(names.at(-1), 'WatchCore', 'o WatchCore é a última rodada da parte packages')
})

// A parte app da issue #22, sem rodar nada: os dois builds da Task 9, sem assinatura, a rodada de
// testes do esquema HexGym e a do esquema HexGymWatch (issue #245), nesta ordem, as quatro com o
// DEVELOPER_DIR do Xcode completo. O args das rodadas de testes é uma função, porque o udid do
// simulador só sai na hora de rodar; o teste de ponta a ponta, mais abaixo, prende o que ela devolve.
// Com o DEVELOPER_DIR /x, o env sai igual em qualquer máquina.
test('the app part builds the app and the Watch without signing, then runs the HexGym and the HexGymWatch tests, each with the full Xcode', t => {
  const before = process.env.DEVELOPER_DIR
  t.after(() => { if (before === undefined) delete process.env.DEVELOPER_DIR; else process.env.DEVELOPER_DIR = before })
  process.env.DEVELOPER_DIR = '/x'
  const build = (scheme, platform) => ['xcodebuild', '-project', 'apple/HexGym.xcodeproj', '-scheme', scheme, '-destination', `generic/platform=${platform}`,
    '-derivedDataPath', 'apple/DerivedData', 'CODE_SIGNING_ALLOWED=NO', 'build']
  assert.deepEqual(PARTS.app.map(c => c.name), ['build do app', 'build do Watch', 'testes do app', 'testes do Watch'])
  assert.deepEqual(PARTS.app.slice(0, 2).map(c => [c.cmd, ...c.args]), [build('HexGym', 'iOS Simulator'), build('HexGymWatch', 'watchOS Simulator')])
  for (const tests of PARTS.app.slice(2)) {
    assert.equal(tests.cmd, 'xcodebuild')
    assert.equal(typeof tests.args, 'function')
  }
  assert.deepEqual(PARTS.app.map(c => c.env()), Array(4).fill({ DEVELOPER_DIR: '/x' }))
  assert.equal(Object.keys(PARTS).at(-1), 'app')
})

// Um xcodebuild e um xcrun de mentira, numa pasta que sai no fim do teste: dois sh que chamam o Node,
// para os caminhos acabarem em xcodebuild e xcrun. Cada um guarda, de cada chamada, os argumentos que
// recebeu e o HEXGYM_CHECK_COUNT_FILE e o DEVELOPER_DIR que herdou.
// O xcodebuild, com report e a ação test no fim, cria a pasta do -resultBundlePath e grava nela o
// resumo, com 6 testes que passaram, 1 que falhou e 1 pulado. O xcrun responde a dois comandos: ao
// simctl list devices available --json, com o SIMCTL; e ao xcresulttool get test-results summary, com
// o resumo gravado na pasta do --path, ou com erro, sem ele.
const PICKED = 'C7976575-8AEE-427B-AB22-EB5C92AE5817'
// O OWN é o simulador que uma sessão pede no HEXGYM_SIMULATOR (issue #168): um iPhone pelo
// deviceTypeIdentifier, com outro nome e num iOS que não é o mais novo. O WATCH é o Apple Watch de
// maior tela no watchOS mais novo, o que o pickSimulator escolhe, e o OWN_WATCH o que uma sessão pede
// no HEXGYM_WATCH_SIMULATOR (issue #245), com outro nome e num watchOS que não é o mais novo.
const OWN = 'E58B8EC6-613D-433B-895E-958478630AE5'
const WATCH = '2B7C1D9E-46AA-4F0B-9C3D-5E6F7A8B9C46'
const OWN_WATCH = '9D8C7B6A-0245-4A1B-8C2D-3E4F5A6B7C8D'
const type = name => `com.apple.CoreSimulator.SimDeviceType.${name}`
const SIMCTL = JSON.stringify({ devices: {
  'com.apple.CoreSimulator.SimRuntime.iOS-26-4': [
    { udid: 'A0C4D3F2-C323-4966-8241-83A9FDADD60E', name: 'iPhone 17', isAvailable: true, deviceTypeIdentifier: type('iPhone-17') },
    { udid: OWN, name: 'HexGym-141', isAvailable: true, deviceTypeIdentifier: type('iPhone-17-Pro') },
  ],
  'com.apple.CoreSimulator.SimRuntime.iOS-27-0': [
    { udid: '0E263758-BDC6-4924-930C-6D2FC92A545D', name: 'iPad (A16)', isAvailable: true, deviceTypeIdentifier: type('iPad-A16') },
    { udid: PICKED, name: 'iPhone 17 Pro', isAvailable: true, deviceTypeIdentifier: type('iPhone-17-Pro') },
  ],
  'com.apple.CoreSimulator.SimRuntime.watchOS-26-0': [
    { udid: OWN_WATCH, name: 'HexGym-245-Watch', isAvailable: true, deviceTypeIdentifier: type('Apple-Watch-Series-11-42mm') },
  ],
  'com.apple.CoreSimulator.SimRuntime.watchOS-26-1': [
    { udid: '1A2B3C4D-5E6F-4A7B-8C9D-0E1F2A3B4C42', name: 'Apple Watch Series 11 (42mm)', isAvailable: true, deviceTypeIdentifier: type('Apple-Watch-Series-11-42mm') },
    { udid: WATCH, name: 'Apple Watch Series 11 (46mm)', isAvailable: true, deviceTypeIdentifier: type('Apple-Watch-Series-11-46mm') },
  ],
} })
const SUMMARY = JSON.stringify({ result: 'Failed', totalTestCount: 8, passedTests: 6, failedTests: 1, skippedTests: 1, expectedFailures: 0 })
function fakeXcode(t, { report }) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hexgym-check-'))
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
  const seen = path.join(tmp, 'seen.jsonl')
  const record = tool => [
    "const fs = require('node:fs')",
    "const path = require('node:path')",
    'const argv = process.argv.slice(2)',
    "const { HEXGYM_CHECK_COUNT_FILE: countFile = null, DEVELOPER_DIR: dev = null } = process.env",
    `fs.appendFileSync(${JSON.stringify(seen)}, JSON.stringify({ tool: ${JSON.stringify(tool)}, argv, countFile, dev }) + '\\n')`,
  ]
  const files = {
    'xcodebuild.cjs': [
      ...record('xcodebuild'),
      ...(report ? [
        "if (argv.at(-1) === 'test') {",
        "  const bundle = argv[argv.indexOf('-resultBundlePath') + 1]",
        '  fs.mkdirSync(bundle)',
        `  fs.writeFileSync(path.join(bundle, 'summary.json'), ${JSON.stringify(SUMMARY)})`,
        '}',
      ] : []),
    ].join('\n') + '\n',
    'xcrun.cjs': [
      ...record('xcrun'),
      `if (argv[0] === 'simctl') process.stdout.write(${JSON.stringify(SIMCTL)})`,
      "else if (argv[0] === 'xcresulttool') process.stdout.write(fs.readFileSync(path.join(argv[argv.indexOf('--path') + 1], 'summary.json'), 'utf8'))",
      'else process.exitCode = 64',
    ].join('\n') + '\n',
  }
  for (const tool of ['xcodebuild', 'xcrun']) files[tool] = `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(path.join(tmp, `${tool}.cjs`))} "$@"\n`
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(tmp, name), text)
  for (const tool of ['xcodebuild', 'xcrun']) fs.chmodSync(path.join(tmp, tool), 0o755)
  return {
    cwd: tmp, cmd: path.join(tmp, 'xcodebuild'), env: { DEVELOPER_DIR: '/caminho/de/mentira', PATH: `${tmp}${path.delimiter}${process.env.PATH}` },
    seen: () => (fs.existsSync(seen) ? fs.readFileSync(seen, 'utf8').trim().split('\n').map(l => JSON.parse(l)) : []),
  }
}

test('an xcodebuild test check counts the passed tests of its result bundle, read with the same DEVELOPER_DIR, and does not get HEXGYM_CHECK_COUNT_FILE', async t => {
  const xcode = fakeXcode(t, { report: true })
  let tests
  const check = { name: 'xcodebuild', cmd: xcode.cmd, args: ['-scheme', 'X', 'test'], cwd: xcode.cwd, env: xcode.env }
  assert.equal(await spawnCheck(check, n => { tests = n }), 0)
  assert.equal(tests, 6)
  const [build, summary, ...rest] = xcode.seen(), bundle = build.argv[3]
  assert.deepEqual(rest, [])
  assert.deepEqual(build, { tool: 'xcodebuild', argv: ['-scheme', 'X', '-resultBundlePath', bundle, 'test'], countFile: null, dev: '/caminho/de/mentira' })
  assert.deepEqual(summary, { tool: 'xcrun', argv: ['xcresulttool', 'get', 'test-results', 'summary', '--path', bundle, '--compact'], countFile: null, dev: '/caminho/de/mentira' })
  assert.ok(!fs.existsSync(path.dirname(bundle)), 'a pasta da checagem sai no fim')
})
test('an xcodebuild test that writes no result bundle counts zero, and its part fails', async t => {
  const xcode = fakeXcode(t, { report: false })
  const app = [{ name: 'xcodebuild', cmd: xcode.cmd, args: ['test'], cwd: xcode.cwd, env: xcode.env }]
  assert.deepEqual(await runParts({ app }), { ok: false, part: 'app', tests: 0 })
  assert.deepEqual(xcode.seen().map(c => c.tool), ['xcodebuild'])
})

// A parte app de ponta a ponta, numa cópia do check.mjs com o xcode.mjs de verdade, que devolve o
// DEVELOPER_DIR do ambiente, e o xcodebuild e o xcrun de mentira no começo do PATH. Os dois builds
// não levam -resultBundlePath e contam zero; a rodada de testes do app vai para o iPhone que o
// pickSimulator escolhe na lista do xcrun simctl, e a do Watch (issue #245) para o Apple Watch que ele
// escolhe, as duas com -parallel-testing-enabled NO, e só elas contam: 6 cada uma. Todas as chamadas
// levam o mesmo DEVELOPER_DIR. O HEXGYM_SIMULATOR e o HEXGYM_WATCH_SIMULATOR de quem roda os testes
// não entram: sem eles, a escolha é a de sempre.
const { HEXGYM_SIMULATOR: __, HEXGYM_WATCH_SIMULATOR: ___, ...WITHOUT_SIMULATOR } = WITHOUT_CONTEXT
test('the app part runs the two builds and the test runs on the picked iPhone and Apple Watch, and only the test runs count', t => {
  const xcode = fakeXcode(t, { report: true })
  const env = { ...WITHOUT_SIMULATOR, ...xcode.env }
  const r = runPart(copiedCheck(t), 'app', env)
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /\ntestes contados: app 12\nok\n$/)
  const calls = xcode.seen()
  assert.deepEqual(calls.map(c => [c.tool, c.argv[0], c.dev]), [
    ['xcodebuild', '-project', '/caminho/de/mentira'],
    ['xcodebuild', '-project', '/caminho/de/mentira'],
    ['xcrun', 'simctl', '/caminho/de/mentira'],
    ['xcodebuild', '-project', '/caminho/de/mentira'],
    ['xcrun', 'xcresulttool', '/caminho/de/mentira'],
    ['xcrun', 'simctl', '/caminho/de/mentira'],
    ['xcodebuild', '-project', '/caminho/de/mentira'],
    ['xcrun', 'xcresulttool', '/caminho/de/mentira'],
  ])
  const [app, watch, simctl, tests, , watchSimctl, watchTests] = calls
  const project = ['-project', 'apple/HexGym.xcodeproj'], derived = ['-derivedDataPath', 'apple/DerivedData']
  assert.deepEqual(app.argv, [...project, '-scheme', 'HexGym', '-destination', 'generic/platform=iOS Simulator', ...derived, 'CODE_SIGNING_ALLOWED=NO', 'build'])
  assert.deepEqual(watch.argv, [...project, '-scheme', 'HexGymWatch', '-destination', 'generic/platform=watchOS Simulator', ...derived, 'CODE_SIGNING_ALLOWED=NO', 'build'])
  assert.deepEqual(simctl.argv, ['simctl', 'list', 'devices', 'available', '--json'])
  const bundle = tests.argv.at(-2)
  assert.deepEqual(tests.argv, [...project, '-scheme', 'HexGym', '-destination', `id=${PICKED}`, ...derived, '-parallel-testing-enabled', 'NO', '-resultBundlePath', bundle, 'test'])
  assert.equal(tests.countFile, null)
  assert.deepEqual(watchSimctl.argv, ['simctl', 'list', 'devices', 'available', '--json'])
  const watchBundle = watchTests.argv.at(-2)
  assert.deepEqual(watchTests.argv, [...project, '-scheme', 'HexGymWatch', '-destination', `id=${WATCH}`, ...derived, '-parallel-testing-enabled', 'NO', '-resultBundlePath', watchBundle, 'test'])
  assert.equal(watchTests.countFile, null)
  assert.ok(app.countFile && watch.countFile, 'os builds são outro comando e recebem o arquivo da conta, em que nada grava')
})

// A parte app com o HEXGYM_SIMULATOR (issue #168) e o HEXGYM_WATCH_SIMULATOR (issue #245): cada rodada
// de testes vai para o simulador pedido, e não para o aparelho do sistema mais novo. Um udid que não
// serve faz a parte falhar antes da rodada de testes dele, com o udid e o comando que lista os
// simuladores, sem cair em outro aparelho.
test('the app part runs the tests on the simulators in HEXGYM_SIMULATOR and HEXGYM_WATCH_SIMULATOR, and stops on one that does not fit', t => {
  const xcode = fakeXcode(t, { report: true })
  const own = runPart(copiedCheck(t), 'app', { ...WITHOUT_SIMULATOR, ...xcode.env, HEXGYM_SIMULATOR: OWN, HEXGYM_WATCH_SIMULATOR: OWN_WATCH })
  assert.equal(own.status, 0, own.stderr)
  const runs = xcode.seen().filter(c => c.tool === 'xcodebuild' && c.argv.at(-1) === 'test')
  assert.deepEqual(runs.map(c => c.argv[c.argv.indexOf('-destination') + 1]), [`id=${OWN}`, `id=${OWN_WATCH}`])

  const other = fakeXcode(t, { report: true })
  const missing = '3F0A9B1C-0000-4000-8000-000000000000'
  const r = runPart(copiedCheck(t), 'app', { ...WITHOUT_SIMULATOR, ...other.env, HEXGYM_SIMULATOR: missing })
  assert.notEqual(r.status, 0)
  assert.ok(r.stderr.includes(missing), r.stderr)
  assert.ok(r.stderr.includes('xcrun simctl list devices available'), r.stderr)
  assert.ok(!other.seen().some(c => c.tool === 'xcodebuild' && c.argv.at(-1) === 'test'), 'a rodada de testes não roda')

  // Um iPhone no HEXGYM_WATCH_SIMULATOR: os testes do app rodam, e os do Watch não.
  const phone = fakeXcode(t, { report: true })
  const w = runPart(copiedCheck(t), 'app', { ...WITHOUT_SIMULATOR, ...phone.env, HEXGYM_WATCH_SIMULATOR: OWN })
  assert.notEqual(w.status, 0)
  assert.ok(w.stderr.includes(OWN) && w.stderr.includes('HEXGYM_WATCH_SIMULATOR'), w.stderr)
  assert.match(w.stderr, /não é Apple Watch/)
  const schemes = phone.seen().filter(c => c.tool === 'xcodebuild' && c.argv.at(-1) === 'test').map(c => c.argv[c.argv.indexOf('-scheme') + 1])
  assert.deepEqual(schemes, ['HexGym'])
})
