// As medidas do corpo no documento aberto (Task 2 do plano da frente B da fase 5, escolha 5): a tela
// de medidas, o histórico e a folha de registrar. As regras são as do lib do openGym 1.4.6
// (measurements.js): as unidades de cada medida (lengthUnitOf, measurementUnit), a conversão para a
// unidade de mostrar (toMeasurementDisplay), as séries do gráfico (measurementSeries, bpSeries) e a
// pressão arterial (bpOf, bpText). O que o openGym ainda conta dentro da tela (views/Measurements.jsx:
// as medidas para escolher, a diferença para a anterior, a contagem e a prévia do histórico e os
// campos da folha) vai copiado aqui, com a fonte no comentário. As ações que mudam as medidas ficam no
// actions.js; aqui só ficam as leituras, e o runtime.js passa o documento aberto e troca o JSON com o
// Swift.
import {
  BP_KEY, MEASUREMENT_FIELDS, MEASUREMENT_KEYS, bpOf, bpSeries, bpText, customMeasurementUnits, enabledMeasurementFields,
  latestMeasurement, lengthUnitOf, measurementSeries, measurementUnit, measurementUnitLabel, measurementValue,
  normalizeMeasurementsState, toMeasurementDisplay,
} from '../../../../frontend/src/lib/measurements.js'
import { fmtNum } from '../../../../frontend/src/lib/format.js'
import { t } from '../../../../frontend/src/lib/i18n-core.js'

// As medidas do documento como o openGym as deixa depois de cada gravação (o update da tela,
// views/Measurements.jsx, linha 25): uma por dia, na ordem dos dias, cada uma com todas as chaves, e
// os campos próprios limpos. O openGym não normaliza ao abrir, então um documento de outro aparelho
// ou de um backup pode chegar fora desse formato; a leitura passa por uma cópia rasa normalizada, sem
// mudar o documento (o normalizeMeasurementsState troca as listas do objeto que recebe, e este é um
// objeto novo).
export function measureView(S) {
  return normalizeMeasurementsState({
    unit: S?.unit, measureUnit: S?.measureUnit,
    measurements: S?.measurements, customMeasurements: S?.customMeasurements, measurementEnabled: S?.measurementEnabled,
  })
}

// O nome de uma medida: o do openGym no idioma do motor, ou o que a pessoa deu ao campo próprio.
const nameOf = f => (f.custom ? f.label : t(f.label))

// A unidade de mostrar de uma medida e o rótulo dela (vazio num campo sem unidade), como o fieldUnit
// da tela (views/Measurements.jsx, linha 29). A pressão arterial é sempre mmHg.
function unitInfo(lengthUnit, f) {
  const unit = f.key === BP_KEY ? 'mmHg' : measurementUnit(lengthUnit, f)
  return { unit, unitLabel: measurementUnitLabel(unit) }
}

// Um valor guardado na unidade de mostrar, ou null: o shownValue de views/Measurements.jsx (linhas
// 32 a 36).
function shownValue(entry, f, lengthUnit) {
  const value = measurementValue(entry, f.key)
  return value == null ? null : toMeasurementDisplay(value, lengthUnit, f)
}

// O número com a unidade, como o withUnit da tela (views/Measurements.jsx, linha 31).
const withUnit = (value, unitLabel) => (unitLabel ? fmtNum(value) + ' ' + unitLabel : fmtNum(value))

// Um campo próprio como o enabledMeasurementFields o descreve.
const customField = c => ({ key: 'other:' + c.id, label: c.name, group: 'Other', custom: true, ...(c.unit ? { unit: c.unit } : {}) })

// As medidas para escolher na tela: as ligadas, mais as do openGym e as próprias que têm dado, com a
// sistólica e a diastólica juntas na pressão arterial (o pulso fica sozinho). É o available de
// views/Measurements.jsx (linhas 266 a 280).
function availableOf(view) {
  const out = enabledMeasurementFields(view)
  for (const field of MEASUREMENT_FIELDS) {
    if (latestMeasurement(view, field.key) && !out.some(f => f.key === field.key)) out.push(field)
  }
  const sys = out.findIndex(f => f.key === 'bpSys' || f.key === 'bpDia')
  if (sys >= 0) out.splice(sys, 0, { key: BP_KEY, label: 'Blood pressure', group: 'Health', kind: 'mmHg' })
  for (let i = out.length - 1; i >= 0; i--) if (out[i].key === 'bpSys' || out[i].key === 'bpDia') out.splice(i, 1)
  for (const custom of view.customMeasurements) {
    const key = 'other:' + custom.id
    if (latestMeasurement(view, key) && !out.some(f => f.key === key)) out.push(customField(custom))
  }
  return out
}

// Os campos da folha de registrar: os ligados e, na edição, também os que têm valor naquele dia
// mesmo desligados depois, com o nome de agora do campo próprio. É o fields do MeasurementLog de
// views/Measurements.jsx (linhas 41 a 55).
export function formFields(view, source) {
  const fields = [...enabledMeasurementFields(view)]
  if (source) {
    for (const f of MEASUREMENT_FIELDS) {
      if (source[f.key] != null && !fields.some(x => x.key === f.key)) fields.push(f)
    }
    for (const o of source.other || []) {
      if (o.value != null && !fields.some(x => x.key === 'other:' + o.id)) {
        const def = view.customMeasurements.find(c => c.id === o.id)
        fields.push({ key: 'other:' + o.id, label: def?.name || o.name, unit: o.unit, custom: true, group: 'Other' })
      }
    }
  }
  return fields
}

// Um campo para o Swift: a chave, o nome, a unidade e se é próprio.
const fieldOut = (f, lengthUnit) => ({ key: f.key, name: nameOf(f), ...unitInfo(lengthUnit, f), custom: !!f.custom })

// Os pontos do gráfico: um por dia com valor, no meio-dia local do dia (measurementSeries). Na
// pressão arterial, a sistólica em y e a diastólica em y2, as duas linhas do gráfico do openGym
// (bpSeries); um dia que só tem uma das duas fica com a outra em null.
function pointsOf(view, key, range, now) {
  if (!key) return []
  if (key !== BP_KEY) return measurementSeries(view, key, range, now).map(p => ({ t: p.t, d: p.d, y: p.y, y2: null }))
  const { sys, dia } = bpSeries(view, range, now)
  const byDay = new Map()
  for (const p of sys) byDay.set(p.d, { t: p.t, d: p.d, y: p.y, y2: null })
  for (const p of dia) byDay.set(p.d, { ...(byDay.get(p.d) ?? { t: p.t, d: p.d, y: null }), y2: p.y })
  return [...byDay.values()].sort((a, b) => a.t - b.t || (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))
}

// Uma medição do histórico: o dia, quantas medidas tem (a pressão conta uma), a nota e a prévia, a
// pressão e o pulso primeiro e depois até três medidas ligadas (duas com a pressão). É o histórico
// de views/Measurements.jsx (linhas 350 a 367).
function entryOut(view, entry, lengthUnit) {
  const count = MEASUREMENT_KEYS.filter(k => k !== 'bpDia' && entry[k] != null).length + (entry.other || []).filter(o => o.value != null).length
  const bp = bpOf(entry)
  const preview = []
  if (bp && bpText(bp)) preview.push({ key: BP_KEY, name: t('Blood pressure'), text: bpText(bp) })
  if (bp?.pulse != null) preview.push({ key: 'pulse', name: t('Pulse'), text: String(bp.pulse) })
  const fields = enabledMeasurementFields(view).filter(f => !f.pair)
    .map(f => ({ f, value: shownValue(entry, f, lengthUnit) })).filter(x => x.value != null).slice(0, bp ? 2 : 3)
  for (const { f, value } of fields) preview.push({ key: f.key, name: nameOf(f), text: withUnit(value, unitInfo(lengthUnit, f).unitLabel) })
  return { d: entry.d, count, note: entry.note ?? null, preview }
}

/**
 * A tela de medidas. `key` é a medida escolhida (a chave do openGym, "other:<id>" num campo próprio
 * ou o BP_KEY da pressão), `range` em dias (0 para tudo) e `now` em ms.
 */
export function measurements(S, { key = null, range = 0, now } = {}) {
  const view = measureView(S)
  const lengthUnit = lengthUnitOf(view)
  const enabled = new Set(view.measurementEnabled)

  // Todas as medidas, para "Gerenciar medidas": as do openGym na ordem dele, com o par da pressão, e
  // as próprias, cada uma com as unidades que ela ainda pode escolher (customMeasurementUnits).
  const fields = [
    ...MEASUREMENT_FIELDS.map(f => ({
      key: f.key, id: null, name: t(f.label), group: t(f.group), ...unitInfo(lengthUnit, f), custom: false,
      enabled: enabled.has(f.key), hasData: latestMeasurement(view, f.key) != null, pair: f.pair ?? null, units: null,
    })),
    ...view.customMeasurements.map(c => {
      const f = customField(c)
      return {
        key: f.key, id: c.id, name: c.name, group: t('Other'), ...unitInfo(lengthUnit, f), custom: true,
        enabled: c.enabled !== false, hasData: latestMeasurement(view, f.key) != null, pair: null,
        units: customMeasurementUnits(c, view.measurements),
      }
    }),
  ]

  // A medida escolhida: a pedida, se dá para escolher; senão a cintura, ou a primeira
  // (views/Measurements.jsx, linhas 281 a 283).
  const available = availableOf(view)
  const fallback = available.find(f => f.key === 'waist')?.key || available[0]?.key || null
  const chosen = available.some(f => f.key === key) ? key : fallback
  const isBp = chosen === BP_KEY

  // O último valor, o anterior e a diferença, de todo o período (views/Measurements.jsx, linhas 289
  // a 293). Na pressão, o texto é "150/95", com o pulso do mesmo dia, e não há diferença.
  const all = chosen ? measurementSeries(view, isBp ? 'bpSys' : chosen, 0, now) : []
  const last = all.at(-1), prior = all.at(-2)
  const lastBp = isBp && last ? bpOf(view.measurements.find(e => e.d === last.d)) : null

  return {
    lengthUnit,
    fields,
    available: available.map(f => fieldOut(f, lengthUnit)),
    key: chosen,
    latest: last ? { d: last.d, y: last.y, text: lastBp ? bpText(lastBp) : fmtNum(last.y), pulse: lastBp?.pulse ?? null } : null,
    previous: prior ? { d: prior.d, y: prior.y } : null,
    delta: !isBp && last && prior ? Math.round((last.y - prior.y) * 10) / 10 : null,
    points: pointsOf(view, chosen, range, now),
    entries: [...view.measurements].reverse().map(e => entryOut(view, e, lengthUnit)),
  }
}

/**
 * A folha de editar a medição do dia `d`, ou null quando o dia não tem: os campos da folha e os
 * valores na unidade de mostrar de cada um, como o MeasurementLog de views/Measurements.jsx (linhas
 * 38 a 58) começa. Uma medição nova usa os campos ligados do `measurements`.
 */
export function measurementEntry(S, d) {
  const view = measureView(S)
  const source = view.measurements.find(e => e.d === d)
  if (!source) return null
  const lengthUnit = lengthUnitOf(view)
  const fields = formFields(view, source)
  return {
    d,
    fields: fields.map(f => fieldOut(f, lengthUnit)),
    values: Object.fromEntries(fields.map(f => [f.key, shownValue(source, f, lengthUnit)])),
    note: source.note ?? null,
  }
}
