// Testes do measure.js e das ações das medidas no actions.js (Task 2 do plano da frente B da fase 5),
// pelo que o Swift chama no runtime.js (entra e sai texto JSON), rodando direto no Node, sem o build,
// com o documento do freshState e o pacote pt-BR guardado em Sources/HexEngine/Resources/langs.
//
//   node --test apple/Packages/HexEngine/JS/measure.test.mjs
//
// Os dias são montados no relógio local, como o openGym os lê (o isoOf e o meio-dia do
// measurementSeries). O teste 5 roda a mesma conta num processo por fuso, os três do check.mjs. Os 10
// testes seguem a ordem do Step 1 da Task 2.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import zlib from 'node:zlib'
import * as R from './runtime.js'
import { t } from '../../../../frontend/src/lib/i18n-core.js'
import { fmtNum, isoOf } from '../../../../frontend/src/lib/format.js'
import { BP_KEY, DEFAULT_MEASUREMENT_KEYS, MEASUREMENT_FIELDS } from '../../../../frontend/src/lib/measurements.js'
import { TIME_ZONES } from '../../../../scripts/hexgym/engine-cases.mjs'

const pack = lang => zlib.inflateRawSync(fs.readFileSync(new URL(`../Sources/HexEngine/Resources/langs/${lang}.json.deflate`, import.meta.url))).toString('utf8')
R.setLanguage(pack('en'), pack('pt-BR'))

// Segunda-feira, 7 de dezembro de 2026, meio-dia no relógio local.
const NOW = new Date(2026, 11, 7, 12, 0).getTime()
// O dia de n dias atrás, no relógio local (negativo é o futuro).
const ago = n => isoOf(new Date(2026, 11, 7 - n, 12))
// O meio-dia local de um dia, o instante do ponto no gráfico (measurementSeries).
const noonOf = d => new Date(d + 'T12:00:00').getTime()

// Abre o documento do primeiro uso com as chaves de extra por cima, como o app abre uma cópia salva.
function open(extra = {}) {
  const doc = JSON.parse(R.freshDocument())
  R.restore(JSON.stringify({ ...doc, ...structuredClone(extra) }))
}
const act = (action, now = NOW) => JSON.parse(R.apply(JSON.stringify(action), now))
const doc = () => JSON.parse(R.document())
const summary = (key = null, range = 0, now = NOW) => JSON.parse(R.measurements(key, range, now))
const form = d => JSON.parse(R.measurementEntry(d))
const entryOn = d => doc().measurements.find(e => e.d === d)
const save = (d, values, extra = {}) => act({ type: 'measurement.save', d, from: null, values, note: null, ...extra })
// Uma ação inválida lança TypeError, com o texto pedido quando há, e o documento fica como estava.
function rejects(action, text) {
  const before = R.document()
  assert.throws(() => R.apply(JSON.stringify(action), NOW), e => e instanceof TypeError && (!text || e.message.includes(text)), JSON.stringify(action))
  assert.equal(R.document(), before)
}

test('measurements with nothing: the default measurements, the waist chosen and no points', () => {
  open()
  const s = summary(null, 90)
  assert.equal(s.lengthUnit, 'cm')
  assert.deepEqual(s.fields.map(f => f.key), MEASUREMENT_FIELDS.map(f => f.key))
  assert.deepEqual(s.fields.filter(f => f.enabled).map(f => f.key), DEFAULT_MEASUREMENT_KEYS)
  assert.ok(s.fields.every(f => f.hasData === false && f.custom === false))
  assert.deepEqual(s.fields.filter(f => f.pair).map(f => f.key), ['bpSys', 'bpDia', 'pulse'])
  assert.deepEqual(s.available.map(f => f.key), DEFAULT_MEASUREMENT_KEYS)
  const waist = s.fields.find(f => f.key === 'waist')
  assert.deepEqual([waist.name, waist.unit, waist.unitLabel, waist.group], [t('Waist'), 'cm', 'cm', t('Torso')])
  assert.equal(s.key, 'waist')
  assert.deepEqual([s.latest, s.previous, s.delta, s.points, s.entries], [null, null, null, [], []])
  assert.equal(form(ago(0)), null)
  // Todas as medidas desligadas: nada para escolher, e nenhuma chave (Foco da revisão 3).
  for (const key of DEFAULT_MEASUREMENT_KEYS) act({ type: 'measurementField.set', key, enabled: false })
  const off = summary('waist')
  assert.deepEqual([off.available, off.key, off.latest, off.points], [[], null, null, []])
  assert.deepEqual(doc().measurementEnabled, [])
})

test('the unit switched in the middle: lengths follow lengthUnitOf, a custom field keeps its own unit, nothing stored changes', () => {
  const measurements = [{ d: ago(1), t: noonOf(ago(1)), waist: 80, other: [{ id: 'm', name: 'Muscle', value: 30, unit: 'kg' }] }]
  open({ unit: 'kg', measurements, customMeasurements: [{ id: 'm', name: 'Muscle', enabled: true, unit: 'kg' }] })
  assert.equal(summary().latest.y, 80)
  // Kg para lb pelo settings.set unit (o convertStateUnit), sem measureUnit: a cintura em in.
  act({ type: 'settings.set', key: 'unit', value: 'lb' })
  assert.deepEqual(doc().measurements, measurements)
  let s = summary()
  assert.equal(s.lengthUnit, 'in')
  assert.deepEqual([s.latest.d, s.latest.y, s.latest.text], [ago(1), 31.5, fmtNum(31.5)])
  assert.equal(s.fields.find(f => f.key === 'waist').unit, 'in')
  assert.equal(s.entries[0].preview.find(p => p.key === 'waist').text, fmtNum(31.5) + ' in')
  // O campo próprio continua em kg.
  const muscle = summary('other:m')
  assert.deepEqual([muscle.key, muscle.latest.y], ['other:m', 30])
  assert.deepEqual(muscle.fields.find(f => f.key === 'other:m'), {
    key: 'other:m', id: 'm', name: 'Muscle', group: t('Other'), unit: 'kg', unitLabel: 'kg', custom: true, enabled: true,
    hasData: true, pair: null, units: ['kg', 'lb'],
  })
  assert.equal(form(ago(1)).values.waist, 31.5)
  assert.equal(form(ago(1)).values['other:m'], 30)
  // Com measureUnit cm, as medidas ficam em cm mesmo no perfil em lb.
  act({ type: 'settings.set', key: 'measureUnit', value: 'cm' })
  s = summary()
  assert.deepEqual([s.lengthUnit, s.latest.y], ['cm', 80])
  assert.equal(form(ago(1)).values.waist, 80)
  assert.deepEqual(doc().measurements, measurements)
})

test('measurement.save of 0.1 lb in a lb field comes back as 0.1 lb, stored in kg to 0.001, each custom reading with its unit', () => {
  open({ customMeasurements: [{ id: 'p', name: 'Pump', enabled: true, unit: 'lb' }, { id: 'c', name: 'Calf band', enabled: true, unit: 'cm' }] })
  const out = save(ago(0), { 'other:p': 0.1, 'other:c': 35.04 })
  assert.equal(out.changed, true)
  const e = entryOn(ago(0))
  const pump = e.other.find(o => o.id === 'p'), band = e.other.find(o => o.id === 'c')
  assert.equal(pump.value, 0.045)
  assert.deepEqual([pump.unit, band.unit, band.value], ['lb', 'cm', 35])
  assert.equal(e.t, NOW)
  assert.equal(summary('other:p').latest.y, 0.1)
  assert.equal(form(ago(0)).values['other:p'], 0.1)
  // De novo pela folha, com o mesmo 0,1: nada se perde na volta.
  save(ago(0), form(ago(0)).values, { from: ago(0) })
  assert.equal(entryOn(ago(0)).other.find(o => o.id === 'p').value, 0.045)
})

test('measurement.save: one entry per date, editing can move it, the limits and null clearing a field', () => {
  open()
  save(ago(1), { waist: 80, chest: 100 })
  // Sem from numa data ocupada: o texto do openGym.
  rejects({ type: 'measurement.save', d: ago(1), from: null, values: { waist: 81 }, note: null }, t('That date already has measurements. Edit it instead.'))
  // Com from, edita e muda a data.
  save(ago(2), { waist: 81 }, { from: ago(1) })
  assert.equal(entryOn(ago(1)), undefined)
  assert.deepEqual([entryOn(ago(2)).waist, entryOn(ago(2)).chest], [81, 100])
  // Para uma data com outra medição, o mesmo texto.
  save(ago(5), { waist: 82 })
  rejects({ type: 'measurement.save', d: ago(5), from: ago(2), values: {}, note: null }, t('That date already has measurements. Edit it instead.'))
  // 101 %, um pulso fora do inMeasurementRange, um comprimento negativo e um campo que não existe.
  rejects({ type: 'measurement.save', d: ago(2), from: ago(2), values: { bodyFat: 101 }, note: null }, t('Body fat must be between 0 and 100%.'))
  rejects({ type: 'measurement.save', d: ago(2), from: ago(2), values: { pulse: 240 }, note: null }, t('That pulse looks off. Check it again?'))
  rejects({ type: 'measurement.save', d: ago(2), from: ago(2), values: { waist: -3 }, note: null })
  rejects({ type: 'measurement.save', d: ago(2), from: ago(2), values: { nariz: 3 }, note: null })
  rejects({ type: 'measurement.save', d: ago(2), from: ago(2), values: { waist: '80' }, note: null })
  // A data: inválida, futura, e um from que não existe.
  rejects({ type: 'measurement.save', d: '2026-02-30', from: null, values: { waist: 80 }, note: null }, t('Choose a valid date'))
  rejects({ type: 'measurement.save', d: ago(-1), from: null, values: { waist: 80 }, note: null }, t('Choose a valid date'))
  rejects({ type: 'measurement.save', d: ago(3), from: ago(9), values: { waist: 80 }, note: null })
  // null tira o campo, e o que não veio fica.
  save(ago(2), { waist: null, neck: 40 }, { from: ago(2) })
  assert.deepEqual([entryOn(ago(2)).waist, entryOn(ago(2)).chest, entryOn(ago(2)).neck], [null, 100, 40])
  // Sem nenhum valor e sem nota, lança; só com a nota, grava. A nota passa do limite, lança.
  rejects({ type: 'measurement.save', d: ago(3), from: null, values: {}, note: null }, t('Enter at least one measurement'))
  rejects({ type: 'measurement.save', d: ago(3), from: null, values: { waist: null }, note: '   ' }, t('Enter at least one measurement'))
  rejects({ type: 'measurement.save', d: ago(3), from: null, values: {}, note: 'x'.repeat(501) })
  save(ago(3), {}, { note: '  depois das férias ' })
  assert.equal(entryOn(ago(3)).note, 'depois das férias')
  // Zero num comprimento é campo vazio, como a folha do openGym; zero por cento é leitura.
  save(ago(2), { neck: 0, bodyFat: 0 }, { from: ago(2) })
  assert.deepEqual([entryOn(ago(2)).neck, entryOn(ago(2)).bodyFat], [null, 0])
  // O histórico, da mais nova para a mais antiga, com a contagem e a prévia de três campos.
  const s = summary()
  assert.deepEqual(s.entries.map(e => e.d), [ago(2), ago(3), ago(5)])
  assert.deepEqual(s.entries[0], {
    d: ago(2), count: 2, note: null,
    preview: [{ key: 'chest', name: t('Chest'), text: fmtNum(100) + ' cm' }],
  })
  assert.deepEqual(s.entries[1], { d: ago(3), count: 0, note: 'depois das férias', preview: [] })
  // A diferença para a anterior, da cintura, como a tela do openGym: só entre as que têm cintura.
  assert.deepEqual([s.latest.d, s.previous, s.delta], [ago(5), null, null])
  save(ago(0), { waist: 80.4 })
  const after = summary('waist')
  assert.deepEqual([after.latest.d, after.previous, after.delta], [ago(0), { d: ago(5), y: 82 }, -1.6])
})

test('a measurement saved at 23:50 with today as d stays on today, in the three time zones', () => {
  const script = `
    import * as R from ${JSON.stringify(new URL('./runtime.js', import.meta.url).href)}
    import { isoOf } from ${JSON.stringify(new URL('../../../../frontend/src/lib/format.js', import.meta.url).href)}
    const now = new Date(2026, 11, 7, 23, 50).getTime()
    const today = isoOf(new Date(now))
    R.freshDocument()
    R.apply(JSON.stringify({ type: 'measurement.save', d: today, from: null, values: { waist: 80 }, note: null }), now)
    const s = JSON.parse(R.measurements(null, 30, now))
    const saved = JSON.parse(R.document()).measurements[0]
    console.log(JSON.stringify({ today, saved: saved.d, t: saved.t === now, latest: s.latest.d, points: s.points.map(p => p.d), entries: s.entries.map(e => e.d) }))
  `
  for (const zone of TIME_ZONES) {
    const out = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, TZ: zone }, encoding: 'utf8' }))
    assert.deepEqual(out, { today: '2026-12-07', saved: '2026-12-07', t: true, latest: '2026-12-07', points: ['2026-12-07'], entries: ['2026-12-07'] }, zone)
  }
})

test('measurement.delete removes the entry and leaves the mark in S.deleted.measurements', () => {
  open()
  save(ago(4), { waist: 80 })
  save(ago(1), { waist: 79 })
  const out = act({ type: 'measurement.delete', d: ago(4) }, NOW + 5)
  assert.equal(out.changed, true)
  assert.deepEqual(doc().measurements.map(e => e.d), [ago(1)])
  assert.ok(doc().deleted.measurements[ago(4)] >= NOW + 5)
  rejects({ type: 'measurement.delete', d: ago(4) })
  rejects({ type: 'measurement.delete', d: 4 })
})

test('blood pressure: one switch for the three keys, the bpProblem of each reading, never converted', () => {
  open({ unit: 'lb' })
  act({ type: 'measurementField.set', key: BP_KEY, enabled: true })
  let enabled = doc().measurementEnabled
  assert.ok(['bpSys', 'bpDia', 'pulse'].every(k => enabled.includes(k)))
  // A lista padrão continua: o null virou a padrão antes.
  assert.ok(DEFAULT_MEASUREMENT_KEYS.every(k => enabled.includes(k)))
  assert.deepEqual(summary().fields.filter(f => f.pair).map(f => f.enabled), [true, true, true])
  // Uma chave do par sozinha, ou uma que não existe, não muda por aqui.
  rejects({ type: 'measurementField.set', key: 'bpSys', enabled: false })
  rejects({ type: 'measurementField.set', key: 'nariz', enabled: true })
  rejects({ type: 'measurementField.set', key: 'waist', enabled: 'sim' })

  const bp = values => ({ type: 'measurement.save', d: ago(0), from: null, values, note: null })
  rejects(bp({ bpSys: 150 }), t('Blood pressure takes both numbers, like 120 over 80.'))
  rejects(bp({ bpSys: 80, bpDia: 120 }), t('The first number is the higher one, like 120 over 80.'))
  rejects(bp({ bpSys: 300, bpDia: 95 }), t('That blood pressure looks off. Check it again?'))
  rejects(bp({ pulse: 20 }), t('That pulse looks off. Check it again?'))
  act(bp({ bpSys: 150, bpDia: 95, pulse: 64 }))
  const e = entryOn(ago(0))
  assert.deepEqual([e.bpSys, e.bpDia, e.pulse], [150, 95, 64])
  // A pressão no gráfico: as duas linhas, o texto "150/95" e o pulso ao lado.
  const s = summary(BP_KEY)
  assert.equal(s.key, BP_KEY)
  const pressure = s.available.find(f => f.key === BP_KEY)
  assert.deepEqual([pressure.name, pressure.unit, pressure.unitLabel], [t('Blood pressure'), 'mmHg', 'mmHg'])
  assert.ok(!s.available.some(f => f.key === 'bpSys' || f.key === 'bpDia'))
  assert.ok(s.available.some(f => f.key === 'pulse'))
  assert.deepEqual(s.points, [{ t: noonOf(ago(0)), d: ago(0), y: 150, y2: 95 }])
  assert.deepEqual(s.latest, { d: ago(0), y: 150, text: '150/95', pulse: 64 })
  assert.equal(s.delta, null)
  assert.deepEqual(s.entries[0].preview.slice(0, 2), [
    { key: BP_KEY, name: t('Blood pressure'), text: '150/95' }, { key: 'pulse', name: t('Pulse'), text: '64' },
  ])
  assert.equal(s.entries[0].count, 2)
  // Desligar o par tira as três chaves, e a pressão com dado continua para escolher.
  act({ type: 'measurementField.set', key: BP_KEY, enabled: false })
  enabled = doc().measurementEnabled
  assert.ok(!['bpSys', 'bpDia', 'pulse'].some(k => enabled.includes(k)))
  assert.ok(summary().available.some(f => f.key === BP_KEY))
})

test('customMeasurement.add refuses an empty, a 61-letter, a repeated and a built-in name; rename reaches the readings', () => {
  open()
  const add = (id, name, unit = 'cm') => ({ type: 'customMeasurement.add', id, name, unit })
  rejects(add('a', ''))
  rejects(add('a', '   '))
  rejects(add('a', 'x'.repeat(61)))
  rejects(add('a', 'Pump', 'mm'))
  rejects(add('', 'Pump'))
  act(add('a', '  Pump  ', 'none'))
  assert.deepEqual(doc().customMeasurements, [{ id: 'a', name: 'Pump', enabled: true, unit: 'none' }])
  rejects(add('b', 'pump'), t('A custom measurement with that name already exists.'))
  rejects(add('b', 'waist'), t('A custom measurement with that name already exists.'))
  rejects(add('a', 'Other name'))
  act(add('b', 'x'.repeat(60)))
  // O campo novo entra ligado, no fim das que se escolhem, e o sem unidade não tem rótulo.
  const s = summary()
  assert.deepEqual(s.available.slice(-2).map(f => f.key), ['other:a', 'other:b'])
  assert.deepEqual([s.available.at(-2).unit, s.available.at(-2).unitLabel], ['none', ''])

  save(ago(1), { 'other:a': 3 })
  act({ type: 'customMeasurement.rename', id: 'a', name: ' Bíceps ' })
  assert.equal(doc().customMeasurements[0].name, 'Bíceps')
  assert.equal(entryOn(ago(1)).other.find(o => o.id === 'a').name, 'Bíceps')
  assert.equal(act({ type: 'customMeasurement.rename', id: 'a', name: 'Bíceps' }).changed, false)
  rejects({ type: 'customMeasurement.rename', id: 'a', name: 'x'.repeat(61) })
  rejects({ type: 'customMeasurement.rename', id: 'a', name: '' })
  rejects({ type: 'customMeasurement.rename', id: 'a', name: 'Chest' }, t('A custom measurement with that name already exists.'))
  rejects({ type: 'customMeasurement.rename', id: 'nao-existe', name: 'Outro' })
})

test('customMeasurement.setUnit keeps the kind of the logged values; delete removes the field and its values', () => {
  open({ customMeasurements: [{ id: 'c', name: 'Calf band', enabled: true, unit: 'cm' }, { id: 'e', name: 'Empty', enabled: true, unit: 'cm' }] })
  save(ago(1), { 'other:c': 40, waist: 80 })
  act({ type: 'customMeasurement.setUnit', id: 'c', unit: 'in' })
  assert.equal(doc().customMeasurements[0].unit, 'in')
  const reading = entryOn(ago(1)).other.find(o => o.id === 'c')
  assert.deepEqual([reading.value, reading.unit], [40, 'cm'])
  assert.equal(summary('other:c').latest.y, 15.7)
  assert.deepEqual(summary().fields.find(f => f.key === 'other:c').units, ['cm', 'in'])
  rejects({ type: 'customMeasurement.setUnit', id: 'c', unit: 'kg' })
  rejects({ type: 'customMeasurement.setUnit', id: 'c', unit: 'mm' })
  // Um campo sem valor escolhe qualquer tipo.
  act({ type: 'customMeasurement.setUnit', id: 'e', unit: 'kg' })
  assert.equal(doc().customMeasurements[1].unit, 'kg')

  const before = doc().deleted
  act({ type: 'customMeasurement.delete', id: 'c' })
  assert.deepEqual(doc().customMeasurements.map(c => c.id), ['e'])
  assert.ok(!entryOn(ago(1)).other.some(o => o.id === 'c'))
  assert.equal(entryOn(ago(1)).waist, 80)
  // Sem marca em S.deleted, como o removeCustom do openGym.
  assert.deepEqual(doc().deleted, before)
  rejects({ type: 'customMeasurement.delete', id: 'c' })
  // O ligar e desligar de um campo próprio, como o Switch dele na folha do openGym.
  act({ type: 'measurementField.set', key: 'other:e', enabled: false })
  assert.equal(doc().customMeasurements[0].enabled, false)
  assert.equal(summary().fields.find(f => f.key === 'other:e').enabled, false)
})

test('settings.set takes measureUnit in, cm and null, and refuses mm', () => {
  open()
  assert.equal(JSON.parse(R.settings()).measureUnit, null)
  act({ type: 'settings.set', key: 'measureUnit', value: 'in' })
  assert.equal(doc().measureUnit, 'in')
  assert.equal(JSON.parse(R.settings()).measureUnit, 'in')
  assert.equal(summary().lengthUnit, 'in')
  act({ type: 'settings.set', key: 'measureUnit', value: null })
  assert.equal(doc().measureUnit, null)
  assert.equal(summary().lengthUnit, 'cm')
  rejects({ type: 'settings.set', key: 'measureUnit', value: 'mm' })
  rejects({ type: 'settings.set', key: 'measureUnit', value: 'kg' })
})
