// Task 1 do plano da fase 4 (issue #242): a cópia do WatchCore do openGym 1.4.6 em
// apple/Packages/WatchCore é o original de frontend/ios/App/WatchCore com só as mudanças que a
// escolha 1 permite: `public` nas declarações e o init público de cada struct, num bloco no fim do
// corpo dela, entre as linhas `// HexGym: inits públicos` e `// HexGym: fim` (dentro da struct, e
// não numa extension no fim do arquivo, porque o Swift recusa um init numa extension com os mesmos
// parâmetros do memberwise: "invalid redeclaration of synthesized initializer"). O Package.swift e
// o README.md são do HexGym e não entram na conta. O PR de sync com o openGym (seção 8.11) roda
// este teste e acha aqui o arquivo e a primeira linha que mudou de um lado e não do outro.
//
//   node --test scripts/hexgym/watchcore-copy.test.mjs

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const ORIGINAL = path.join(ROOT, 'frontend', 'ios', 'App', 'WatchCore')
const COPY = path.join(ROOT, 'apple', 'Packages', 'WatchCore')

// Os dois arquivos que ficam no openGym (escolha 1) e os testes deles: o ClipCodec converte mídia,
// o que a seção 8.5 não quer, e o HealthReadCore é a leitura do Saúde no iPhone, da fase 5.
const LEFT_OUT = {
  'Sources/WatchCore': ['ClipCodec.swift', 'HealthReadCore.swift'],
  'Tests/WatchCoreTests': ['ClipCodecTests.swift', 'HealthReadCoreTests.swift'],
}
const SOURCES = 15
const TESTS = 24

const INITS_START = '// HexGym: inits públicos'
const INITS_END = '// HexGym: fim'

// O arquivo sem os blocos dos inits públicos (só na cópia; cada um com a linha em branco antes
// dele) e sem o `public ` de cada linha.
function normalize(text, { copy }) {
  let lines = text.split('\n')
  if (copy) {
    const out = []
    let inside = false
    for (const line of lines) {
      if (line.trim() === INITS_START) {
        assert.ok(!inside, 'um bloco de inits dentro do outro')
        inside = true
        if (out.at(-1) === '') out.pop()
        continue
      }
      if (line.trim() === INITS_END) {
        assert.ok(inside, `"${INITS_END}" sem "${INITS_START}" antes`)
        inside = false
        continue
      }
      if (!inside) out.push(line)
    }
    assert.ok(!inside, `"${INITS_START}" sem "${INITS_END}" depois`)
    lines = out
  }
  return lines.map(line => line.replaceAll('public ', ''))
}

function firstDifference(a, b) {
  const n = Math.max(a.length, b.length)
  for (let i = 0; i < n; i++) {
    if (a[i] !== b[i]) return { line: i + 1, original: a[i], copy: b[i] }
  }
  return null
}

const swiftFiles = dir => fs.readdirSync(dir).filter(name => name.endsWith('.swift')).sort()

test('a cópia do WatchCore é o original com o public e os inits', () => {
  const problems = []
  for (const [dir, leftOut] of Object.entries(LEFT_OUT)) {
    const originals = swiftFiles(path.join(ORIGINAL, dir))
    for (const name of leftOut) assert.ok(originals.includes(name), `${dir}/${name} existe no original`)
    const expected = originals.filter(name => !leftOut.includes(name))
    assert.equal(expected.length, dir.startsWith('Sources') ? SOURCES : TESTS, `os arquivos de ${dir}`)

    const copyDir = path.join(COPY, dir)
    assert.ok(fs.existsSync(copyDir), `${path.relative(ROOT, copyDir)} existe`)
    const copies = swiftFiles(copyDir)
    for (const name of expected) {
      if (!copies.includes(name)) problems.push(`${dir}/${name}: falta na cópia`)
    }
    for (const name of copies) {
      if (!expected.includes(name)) problems.push(`${dir}/${name}: está na cópia e não no original (ou é um dos que ficam no openGym)`)
    }
    for (const name of expected.filter(name => copies.includes(name))) {
      const original = normalize(fs.readFileSync(path.join(ORIGINAL, dir, name), 'utf8'), { copy: false })
      const copy = normalize(fs.readFileSync(path.join(copyDir, name), 'utf8'), { copy: true })
      const diff = firstDifference(original, copy)
      if (diff) {
        problems.push(`${dir}/${name}, linha ${diff.line}:\n  original: ${JSON.stringify(diff.original)}\n  cópia:    ${JSON.stringify(diff.copy)}`)
      }
    }
  }
  assert.deepEqual(problems, [], `a cópia difere do original:\n${problems.join('\n')}`)
})
