// Testes do scripts/hexgym/xcode.mjs, que diz qual Xcode os comandos do HexGym usam e quais
// argumentos o swift test leva com ele. Nenhum deles olha o disco nem chama o xcode-select de
// verdade: o exists e o selected vêm de cada teste. Os sete primeiros são os da issue #19; depois
// vêm o do xcode-select que aponta para o beta e os quatro do swiftTestFlags. O do pickSimulator, da
// issue #22, vem no fim, com um JSON no formato do xcrun simctl list devices available --json, e
// depois dele os três do simulador pedido no HEXGYM_SIMULATOR, da issue #168. Os dois do simulador do
// Watch, da issue #245, vêm por último.
//
//   node --test scripts/hexgym/xcode.test.mjs

import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as xcode from './xcode.mjs'
import { CLT, developerDir, swiftTestFlags } from './xcode.mjs'

test('DEVELOPER_DIR wins', () => assert.equal(developerDir({ env: { DEVELOPER_DIR: '/x' }, exists: () => true }), '/x'))
test('Xcode.app comes first', () =>
  assert.equal(developerDir({ env: {}, exists: () => true }), '/Applications/Xcode.app/Contents/Developer'))
test('the beta is never chosen', () => assert.throws(
  () => developerDir({ env: {}, exists: p => p.includes('Xcode-beta'), selected: () => '/Library/Developer/CommandLineTools\n' }), /nenhum Xcode encontrado/))
test('xcode-select when it points to a full Xcode', () => assert.equal(
  developerDir({ env: {}, exists: () => false, selected: () => '/Applications/Xcode_27.2.app/Contents/Developer\n' }), '/Applications/Xcode_27.2.app/Contents/Developer'))
test('no Xcode says what to do', () => assert.throws(
  () => developerDir({ env: {}, exists: () => false, selected: () => '/Library/Developer/CommandLineTools\n' }), /nenhum Xcode encontrado: instale o Xcode 27\.2 ou defina DEVELOPER_DIR/))
test('swift packages fall back to the Command Line Tools, never the beta', () => assert.equal(
  developerDir({ env: {}, swiftOnly: true, exists: p => p.includes('Xcode-beta') || p.startsWith('/Library/Developer/CommandLineTools'), selected: () => '/Library/Developer/CommandLineTools\n' }), '/Library/Developer/CommandLineTools'))
test('swift packages still prefer Xcode.app', () => assert.equal(
  developerDir({ env: {}, swiftOnly: true, exists: () => true }), '/Applications/Xcode.app/Contents/Developer'))
test('the beta is refused when xcode-select points to it', () => assert.throws(
  () => developerDir({ env: {}, exists: p => p.includes('Xcode-beta'), selected: () => '/Applications/Xcode-beta.app/Contents/Developer\n' }), /nenhum Xcode encontrado/))

const PLUGIN = '/Library/Developer/CommandLineTools/usr/lib/swift/host/plugins/testing/libTestingMacros.dylib'
const FLAGS = ['-Xswiftc', '-load-plugin-library', '-Xswiftc', PLUGIN]
test('the Command Line Tools with the TestingMacros plugin get the four flags', () => {
  assert.equal(CLT, '/Library/Developer/CommandLineTools')
  assert.deepEqual(swiftTestFlags(CLT, { exists: p => p === PLUGIN }), FLAGS)
})
test('the Command Line Tools without the plugin get none', () =>
  assert.deepEqual(swiftTestFlags(CLT, { exists: () => false }), []))
test('Xcode.app, or a DEVELOPER_DIR somewhere else, gets none', () => {
  assert.deepEqual(swiftTestFlags('/Applications/Xcode.app/Contents/Developer', { exists: () => true }), [])
  assert.deepEqual(swiftTestFlags(developerDir({ env: { DEVELOPER_DIR: '/x' }, swiftOnly: true }), { exists: () => true }), [])
})
test('a DEVELOPER_DIR that points to the Command Line Tools gets the four flags', () => assert.deepEqual(
  swiftTestFlags(developerDir({ env: { DEVELOPER_DIR: '/Library/Developer/CommandLineTools/' }, swiftOnly: true }), { exists: p => p === PLUGIN }), FLAGS))

// Um iPhone 17 no iOS 26.4, e um iPad e um iPhone 17 Pro no iOS 27.0, o iPad antes: o iOS mais novo
// ganha, e nele, o primeiro aparelho com o nome começando por iPhone. Sem nenhum iPhone no iOS 26 ou
// acima (um no 18.6, e só o iPad no 27.0), o erro diz o que falta.
// Pelo namespace, e não por um import com nome: sem o pickSimulator, só este teste falha, e os outros
// rodam.
const { pickSimulator } = xcode
const runtime = version => `com.apple.CoreSimulator.SimRuntime.iOS-${version}`
const device = (udid, name) => ({ udid, name, isAvailable: true, state: 'Shutdown', deviceTypeIdentifier: `com.apple.CoreSimulator.SimDeviceType.${name.replaceAll(' ', '-')}` })
const IPAD = device('0E263758-BDC6-4924-930C-6D2FC92A545D', 'iPad (A16)')
test('pickSimulator picks the first iPhone of the newest iOS that is 26 or later', () => {
  const json = JSON.stringify({ devices: {
    [runtime('26-4')]: [device('A0C4D3F2-C323-4966-8241-83A9FDADD60E', 'iPhone 17')],
    [runtime('27-0')]: [IPAD, device('C7976575-8AEE-427B-AB22-EB5C92AE5817', 'iPhone 17 Pro')],
  } })
  assert.equal(pickSimulator(json), 'C7976575-8AEE-427B-AB22-EB5C92AE5817')
  const none = JSON.stringify({ devices: { [runtime('18-6')]: [device('B8C9992E-9C57-458D-A14C-11DAB1126D70', 'iPhone 16')], [runtime('27-0')]: [IPAD] } })
  assert.throws(() => pickSimulator(none), { name: 'Error', message: /nenhum simulador de iPhone com iOS 26 ou mais novo/ })
})

// O simulador pedido no HEXGYM_SIMULATOR (issue #168), que o check.mjs passa como terceiro argumento.
// Um iPhone criado com outro nome, como o HexGym-141 de uma sessão, é iPhone pelo
// deviceTypeIdentifier, e volta mesmo no iOS 26.4, que não é o mais novo da lista.
const named = (udid, name, type, extra = {}) =>
  ({ udid, name, isAvailable: true, state: 'Shutdown', deviceTypeIdentifier: `com.apple.CoreSimulator.SimDeviceType.${type}`, ...extra })
const OWN = named('E58B8EC6-613D-433B-895E-958478630AE5', 'HexGym-141', 'iPhone-17-Pro')
const OFF = named('5D1E2F3A-4B5C-4D6E-8F70-1A2B3C4D5E6F', 'iPhone 17', 'iPhone-17', { isAvailable: false })
const OLD = named('B8C9992E-9C57-458D-A14C-11DAB1126D70', 'iPhone 16', 'iPhone-16')
const NEWEST = 'C7976575-8AEE-427B-AB22-EB5C92AE5817'
const LIST = JSON.stringify({ devices: {
  [runtime('18-6')]: [OLD],
  [runtime('26-4')]: [OWN, OFF],
  [runtime('27-0')]: [IPAD, device(NEWEST, 'iPhone 17 Pro')],
} })

test('pickSimulator returns the requested iPhone, by its device type and not its name', () => {
  assert.equal(pickSimulator(LIST, 'iPhone', OWN.udid), OWN.udid)
  assert.equal(pickSimulator(LIST, 'iPhone', `  ${OWN.udid}\n`), OWN.udid)
})

test('pickSimulator stops on a requested udid that does not fit, with the udid and how to list the simulators', () => {
  const cases = [
    ['3F0A9B1C-0000-4000-8000-000000000000', /não existe ou não está disponível/],
    [OFF.udid, /não está disponível/],
    [IPAD.udid, /não é iPhone/],
    [OLD.udid, /está no iOS 18\.6, abaixo do 26/],
  ]
  for (const [udid, why] of cases) {
    assert.throws(() => pickSimulator(LIST, 'iPhone', udid), err => {
      assert.equal(err.name, 'Error')
      assert.ok(err.message.includes(udid), err.message)
      assert.match(err.message, why)
      assert.ok(err.message.includes('xcrun simctl list devices available'), err.message)
      return true
    })
  }
})

test('pickSimulator without a requested udid, or with an empty one, picks as before', () => {
  for (const requested of [undefined, '', '   ']) assert.equal(pickSimulator(LIST, 'iPhone', requested), NEWEST)
  assert.equal(pickSimulator(LIST), NEWEST)
})

// O simulador do Watch (Task 4 do plano da fase 4, issue #245), com a family Apple Watch: os runtimes
// do watchOS, o Apple Watch de maior tela no watchOS mais novo que for 26 ou acima, e o udid pedido no
// HEXGYM_WATCH_SIMULATOR conferido como o do iPhone.
const watchRuntime = version => `com.apple.CoreSimulator.SimRuntime.watchOS-${version}`
const S11_42 = named('6A1B2C3D-0001-4000-8000-00000000A042', 'Apple Watch Series 11 (42mm)', 'Apple-Watch-Series-11-42mm')
const ULTRA = named('6A1B2C3D-0002-4000-8000-00000000A049', 'Apple Watch Ultra 3 (49mm)', 'Apple-Watch-Ultra-3-49mm')
const S11_46 = named('6A1B2C3D-0003-4000-8000-00000000A046', 'Apple Watch Series 11 (46mm)', 'Apple-Watch-Series-11-46mm')
const WATCH_OLD = named('6A1B2C3D-0004-4000-8000-00000000B011', 'Apple Watch Series 10 (46mm)', 'Apple-Watch-Series-10-46mm')
const WATCH_OWN = named('6A1B2C3D-0005-4000-8000-00000000C245', 'HexGym-245-Watch', 'Apple-Watch-Series-11-46mm')
const WATCHES = JSON.stringify({ devices: {
  [runtime('27-0')]: [device(NEWEST, 'iPhone 17 Pro')],
  [watchRuntime('11-5')]: [WATCH_OLD, named('6A1B2C3D-0006-4000-8000-00000000B049', 'Apple Watch Ultra 2 (49mm)', 'Apple-Watch-Ultra-2-49mm')],
  [watchRuntime('26-0')]: [ULTRA],
  [watchRuntime('26-1')]: [S11_42, S11_46, WATCH_OWN],
} })

test('pickSimulator picks the Apple Watch with the largest screen on the newest watchOS that is 26 or later, never watchOS 11', () => {
  assert.equal(pickSimulator(WATCHES, 'Apple Watch'), S11_46.udid)
  const old = JSON.stringify({ devices: { [watchRuntime('11-5')]: [WATCH_OLD], [runtime('27-0')]: [device(NEWEST, 'iPhone 17 Pro')] } })
  assert.throws(() => pickSimulator(old, 'Apple Watch'), { name: 'Error', message: /nenhum simulador de Apple Watch com watchOS 26 ou mais novo/ })
  // O iPhone continua no iOS: um Watch nunca é escolhido para os testes do app.
  assert.equal(pickSimulator(WATCHES, 'iPhone'), NEWEST)
})

test('pickSimulator returns the Apple Watch in HEXGYM_WATCH_SIMULATOR, and refuses an iPhone, an unknown udid or a watchOS 11 Watch', () => {
  assert.equal(pickSimulator(WATCHES, 'Apple Watch', WATCH_OWN.udid), WATCH_OWN.udid)
  assert.equal(pickSimulator(WATCHES, 'Apple Watch', ` ${ULTRA.udid}\n`), ULTRA.udid)
  const cases = [
    [NEWEST, /não é Apple Watch/],
    ['3F0A9B1C-0000-4000-8000-000000000000', /não existe ou não está disponível/],
    [WATCH_OLD.udid, /está no watchOS 11\.5, abaixo do 26/],
  ]
  for (const [udid, why] of cases) {
    assert.throws(() => pickSimulator(WATCHES, 'Apple Watch', udid), err => {
      assert.equal(err.name, 'Error')
      assert.ok(err.message.includes(udid), err.message)
      assert.match(err.message, why)
      assert.ok(err.message.includes('HEXGYM_WATCH_SIMULATOR'), err.message)
      assert.ok(err.message.includes('xcrun simctl list devices available'), err.message)
      return true
    })
  }
})
