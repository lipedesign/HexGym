// Os testes do peso (weight.js e as ações do peso no actions.js) do lado do Swift: o resumo e a folha
// decodificados no JavaScriptCore com o Codable dos modelos de Weight.swift, e as ações que mudam as
// pesagens. As regras têm os testes em JS/weight.test.mjs.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) \
//     --package-path apple/Packages/HexEngine --filter WeightTests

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

// O instante em ms de um dia local numa hora, como o readingAt do openGym.
private func ms(_ day: String, _ hour: Int, _ minute: Int) -> Double {
  let p = day.split(separator: "-").map { Int($0)! }
  let d = calendar.date(from: DateComponents(year: p[0], month: p[1], day: p[2], hour: hour, minute: minute))!
  return (d.timeIntervalSince1970 * 1000).rounded()
}

// Um motor em pt-BR com o documento do primeiro uso e as chaves por cima.
private func withDocument(_ extra: [String: Any]) async throws -> HexEngine {
  let engine = try await loaded("pt-BR")
  var doc = try object(try await engine.freshDocument())
  for (k, v) in extra { doc[k] = v }
  try await engine.restore(JSONSerialization.data(withJSONObject: doc))
  return engine
}

@Test func bodyweightSummaryAndFormDecodeInJavaScriptCore() async throws {
  let day = ago(1)
  let morning = ms(day, 7, 10), night = ms(day, 21, 40)
  let engine = try await withDocument([
    "weighIn": true, "targetW": 78, "rateGoal": ["dir": "lose", "by": "w", "lo": 0.25, "hi": 0.5],
    "bodyweight": [[
      "d": day, "w": 80, "t": night,
      "ins": [["id": "manha", "at": "07:10", "w": 80, "t": morning], ["id": "noite", "at": "21:40", "w": 81, "t": night]],
    ]],
  ])
  let summary = try await engine.bodyweight(range: 30, now: noon)
  #expect(summary.unit == "kg"); #expect(summary.max == 700); #expect(summary.daily == "first"); #expect(summary.homeCard)
  #expect(summary.latest == BodyweightSummary.Latest(d: day, w: 80, t: Date(timeIntervalSince1970: morning / 1000)))
  #expect(summary.points.map(\.d) == [day]); #expect(summary.points.first?.y == 80)
  #expect(summary.delta30 == nil)
  #expect(summary.goal == 78); #expect(summary.goalText?.kind == "lose"); #expect(summary.goalText.map { abs($0.by - 2) < 1e-9 } == true)
  #expect(summary.rate.enough == false); #expect(summary.rate.n == 1); #expect(summary.rate.status == nil)
  #expect(summary.rateGoal == RateGoal(dir: "lose", by: "w", lo: 0.25, hi: 0.5))
  #expect(summary.corridor == BodyweightSummary.Corridor(lo: -0.5, hi: -0.25))
  let week = try #require(summary.weeks.first)
  #expect(week.n == 1); #expect(week.avg == 80); #expect(week.delta == nil)
  #expect(week.days == [WeighInDay(d: day, w: 80, readings: [
    WeighInReading(id: "manha", at: "07:10", w: 80, src: nil), WeighInReading(id: "noite", at: "21:40", w: 81, src: nil),
  ])])

  let form = try await engine.weighInForm(day: day, now: noon)
  #expect(form.d == day); #expect(form.at == "07:10"); #expect(form.start == 80)
  #expect(form.last3.map(\.at) == ["21:40", "07:10"])
  #expect(try await engine.weighInForm(day: ago(0), now: noon).at == "12:00")
  #expect(try await engine.weighInBeforeWorkout())
  let far = try await engine.weighInCheck(weight: 96)
  #expect(far.off); #expect(far.last == 80); #expect(far.text?.contains("96 kg") == true)
  #expect(try await engine.weighInCheck(weight: 82) == WeighInCheck(off: false, last: 80, text: nil))
  // Uma data que não existe volta como o TypeError do motor.
  await #expect(throws: EngineError.self) { try await engine.weighInForm(day: "2026-02-30", now: noon) }
}

@Test func weighInActionsChangeTheDocument() async throws {
  let cases: [(EngineAction, [String: Any])] = [
    (.addWeighIn(day: "2026-12-07", at: "07:10", weight: 80.5, id: "p1"),
     ["type": "weighIn.add", "d": "2026-12-07", "at": "07:10", "w": 80.5, "id": "p1"]),
    (.addWeighIn(day: "2026-12-07", at: nil, weight: 80, id: "p2"),
     ["type": "weighIn.add", "d": "2026-12-07", "at": NSNull(), "w": 80, "id": "p2"]),
    (.editWeighIn(day: "2026-12-07", id: "p1", to: WeighInChange(d: "2026-12-06", at: nil, w: 79)),
     ["type": "weighIn.edit", "d": "2026-12-07", "id": "p1", "to": ["d": "2026-12-06", "at": NSNull(), "w": 79]]),
    (.removeWeighIn(day: "2026-12-07", id: "p1"), ["type": "weighIn.remove", "d": "2026-12-07", "id": "p1"]),
    (.setWeightGoal(75), ["type": "goal.set", "targetW": 75]),
    (.setWeightGoal(nil), ["type": "goal.set", "targetW": NSNull()]),
    (.setRateGoal(RateGoal(dir: "hold", by: "%", lo: 0, hi: 0.5)),
     ["type": "rateGoal.set", "rateGoal": ["dir": "hold", "by": "%", "lo": 0, "hi": 0.5]]),
    (.setRateGoal(nil), ["type": "rateGoal.set", "rateGoal": NSNull()]),
    (.setWorkoutBw(79.3), ["type": "workoutBw.set", "bw": 79.3]),
    (.setWorkoutBw(nil), ["type": "workoutBw.set", "bw": NSNull()]),
    (.setSetting(.weighIn(false)), ["type": "settings.set", "key": "weighIn", "value": false]),
    (.setSetting(.bwDaily("avg")), ["type": "settings.set", "key": "bwDaily", "value": "avg"]),
  ]
  for (action, json) in cases {
    #expect(try JSONSerialization.jsonObject(with: action.text()) as? NSDictionary == json as NSDictionary)
  }

  let engine = try await withDocument(["weighIn": true])
  let day = ago(1)
  #expect(try await engine.apply(.addWeighIn(day: day, at: "07:10", weight: 80.04, id: "p1"), now: noon).id == "p1")
  _ = try await engine.apply(.addWeighIn(day: day, at: "21:40", weight: 81, id: "p2"), now: noon)
  var days = try #require(try object(try await engine.document())["bodyweight"] as? [[String: Any]])
  #expect((days.first?["ins"] as? [[String: Any]])?.map { $0["w"] as? Double } == [80, 81])

  // Apagar e desfazer: o undo vai e volta pelo Swift como o motor escreveu.
  let removed = try await engine.apply(.removeWeighIn(day: day, id: "p2"), now: noon + 1)
  #expect(removed.changed)
  let undo = try #require(removed.undo)
  days = try #require(try object(try await engine.document())["bodyweight"] as? [[String: Any]])
  #expect((days.first?["ins"] as? [[String: Any]])?.count == 1)
  #expect(try await engine.apply(.restoreWeighIn(undo: undo), now: noon + 2).changed)
  days = try #require(try object(try await engine.document())["bodyweight"] as? [[String: Any]])
  #expect((days.first?["ins"] as? [[String: Any]])?.compactMap { $0["id"] as? String } == ["p1", "p2"])
  // Um id que não existe volta como o TypeError do motor.
  await #expect(throws: EngineError.self) { try await engine.apply(.removeWeighIn(day: day, id: "nao-existe")) }

  #expect(try await engine.settings().weighIn == true)
  #expect(try await engine.apply(.setSetting(.weighIn(false))).changed)
  #expect(try object(try await engine.document())["weighIn"] as? Bool == false)
  let settings = try await engine.settings()
  #expect(settings.weighIn == false); #expect(settings.bwDaily == "first")
  #expect(try await engine.weighInBeforeWorkout() == false)
}
