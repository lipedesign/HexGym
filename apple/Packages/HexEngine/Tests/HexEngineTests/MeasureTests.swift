// Os testes das medidas (measure.js e as ações das medidas no actions.js) do lado do Swift: a tela de
// medidas e a folha decodificadas no JavaScriptCore com o Codable dos modelos de Measure.swift, e as
// ações que mudam as medições. As regras têm os testes em JS/measure.test.mjs.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) \
//     --package-path apple/Packages/HexEngine --filter MeasureTests

import Foundation
import Testing
@testable import HexEngine

// Segunda-feira, 7 de dezembro de 2026, meio-dia no relógio local, como os testes em JS.
private let calendar = Calendar(identifier: .gregorian)
private let noon = calendar.date(from: DateComponents(year: 2026, month: 12, day: 7, hour: 12))!

// O dia local de n dias atrás, "2026-12-05".
private func ago(_ n: Int) -> String {
  let d = calendar.date(byAdding: .day, value: -n, to: noon)!
  let c = calendar.dateComponents([.year, .month, .day], from: d)
  return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
}

// O meio-dia local de um dia, o instante de um ponto do gráfico.
private func noonOf(_ day: String) -> Date {
  let p = day.split(separator: "-").map { Int($0)! }
  return calendar.date(from: DateComponents(year: p[0], month: p[1], day: p[2], hour: 12))!
}

// Um motor em pt-BR com o documento do primeiro uso e as chaves por cima.
private func withDocument(_ extra: [String: Any]) async throws -> HexEngine {
  let engine = try await loaded("pt-BR")
  var doc = try object(try await engine.freshDocument())
  for (k, v) in extra { doc[k] = v }
  try await engine.restore(JSONSerialization.data(withJSONObject: doc))
  return engine
}

@Test func measurementsSummaryAndFormDecodeInJavaScriptCore() async throws {
  let engine = try await withDocument([
    "unit": "lb",
    "measurementEnabled": ["waist", "chest", "bpSys", "bpDia", "pulse"],
    "customMeasurements": [["id": "m", "name": "Músculo", "enabled": true, "unit": "kg"]],
    "measurements": [
      ["d": ago(3), "t": 1, "waist": 81.28, "other": [["id": "m", "name": "Músculo", "value": 30, "unit": "kg"]]],
      ["d": ago(1), "t": 2, "waist": 80.01, "bpSys": 150, "bpDia": 95, "pulse": 64, "note": "depois das férias"],
    ],
  ])
  let summary = try await engine.measurements(key: nil, range: 30, now: noon)
  #expect(summary.lengthUnit == "in")
  #expect(summary.key == "waist")
  #expect(summary.latest == MeasurementsSummary.Latest(d: ago(1), y: 31.5, text: "31,5", pulse: nil))
  #expect(summary.previous == MeasurementsSummary.Previous(d: ago(3), y: 32))
  #expect(summary.delta == -0.5)
  #expect(summary.points.map(\.d) == [ago(3), ago(1)]); #expect(summary.points.last?.t == noonOf(ago(1)))
  #expect(summary.points.allSatisfy { $0.y2 == nil })
  #expect(summary.available.map(\.key) == ["chest", "waist", "pair:bp", "pulse", "other:m"])
  #expect(summary.available.first { $0.key == "pair:bp" }?.name == "Pressão arterial")
  let custom = try #require(summary.fields.first { $0.custom })
  #expect(custom.key == "other:m"); #expect(custom.id == "m"); #expect(custom.unit == "kg"); #expect(custom.units == ["kg", "lb"])
  #expect(summary.fields.filter { $0.pair == "bp" }.map(\.enabled) == [true, true, true])
  #expect(summary.entries.map(\.d) == [ago(1), ago(3)])
  #expect(summary.entries.first?.note == "depois das férias"); #expect(summary.entries.first?.count == 3)
  #expect(summary.entries.first?.preview.first == MeasurementEntrySummary.Preview(key: "pair:bp", name: "Pressão arterial", text: "150/95"))

  let pressure = try await engine.measurements(key: "pair:bp", range: 0, now: noon)
  #expect(pressure.key == "pair:bp"); #expect(pressure.delta == nil)
  #expect(pressure.latest == MeasurementsSummary.Latest(d: ago(1), y: 150, text: "150/95", pulse: 64))
  #expect(pressure.points.map { [$0.y, $0.y2] } == [[150, 95]])

  let form = try #require(try await engine.measurementEntry(day: ago(3)))
  #expect(form.d == ago(3)); #expect(form.note == nil)
  #expect(form.values["waist"] == .some(32)); #expect(form.values["other:m"] == .some(30)); #expect(form.values["chest"] == .some(nil))
  #expect(form.fields.map(\.key) == ["chest", "waist", "bpSys", "bpDia", "pulse", "other:m"])
  #expect(try await engine.measurementEntry(day: ago(2)) == nil)
}

@Test func measurementActionsChangeTheDocument() async throws {
  let cases: [(EngineAction, [String: Any])] = [
    (.saveMeasurement(day: "2026-12-07", from: nil, values: ["waist": 80.5, "chest": nil], note: "nota"),
     ["type": "measurement.save", "d": "2026-12-07", "from": NSNull(), "values": ["waist": 80.5, "chest": NSNull()], "note": "nota"]),
    (.saveMeasurement(day: "2026-12-06", from: "2026-12-07", values: [:], note: nil),
     ["type": "measurement.save", "d": "2026-12-06", "from": "2026-12-07", "values": [String: Any](), "note": NSNull()]),
    (.deleteMeasurement(day: "2026-12-07"), ["type": "measurement.delete", "d": "2026-12-07"]),
    (.setMeasurementField(key: "pair:bp", enabled: true), ["type": "measurementField.set", "key": "pair:bp", "enabled": true]),
    (.addCustomMeasurement(id: "c1", name: "Bíceps", unit: "cm"), ["type": "customMeasurement.add", "id": "c1", "name": "Bíceps", "unit": "cm"]),
    (.renameCustomMeasurement(id: "c1", name: "Braço"), ["type": "customMeasurement.rename", "id": "c1", "name": "Braço"]),
    (.setCustomMeasurementUnit(id: "c1", unit: "in"), ["type": "customMeasurement.setUnit", "id": "c1", "unit": "in"]),
    (.deleteCustomMeasurement(id: "c1"), ["type": "customMeasurement.delete", "id": "c1"]),
    (.setSetting(.measureUnit("cm")), ["type": "settings.set", "key": "measureUnit", "value": "cm"]),
    (.setSetting(.measureUnit(nil)), ["type": "settings.set", "key": "measureUnit", "value": NSNull()]),
  ]
  for (action, json) in cases {
    #expect(try JSONSerialization.jsonObject(with: action.text()) as? NSDictionary == json as NSDictionary)
  }

  let engine = try await withDocument(["unit": "lb"])
  #expect(try await engine.settings().measureUnit == nil)
  #expect(try await engine.apply(.saveMeasurement(day: ago(1), from: nil, values: ["waist": 31.5], note: nil), now: noon).changed)
  var entries = try #require(try object(try await engine.document())["measurements"] as? [[String: Any]])
  // 31,5 in são 80,01 cm, guardados a 0,1.
  #expect(entries.map { $0["d"] as? String } == [ago(1)]); #expect(entries.first?["waist"] as? Double == 80)
  // Uma data que já tem medição volta como o TypeError do motor.
  await #expect(throws: EngineError.self) {
    try await engine.apply(.saveMeasurement(day: ago(1), from: nil, values: ["waist": 30], note: nil), now: noon)
  }

  #expect(try await engine.apply(.setSetting(.measureUnit("cm"))).changed)
  #expect(try object(try await engine.document())["measureUnit"] as? String == "cm")
  #expect(try await engine.settings().measureUnit == "cm")
  #expect(try await engine.measurements(key: "waist", range: 0, now: noon).latest?.y == 80)
  // A troca não converte nada guardado.
  entries = try #require(try object(try await engine.document())["measurements"] as? [[String: Any]])
  #expect(entries.first?["waist"] as? Double == 80)
}
