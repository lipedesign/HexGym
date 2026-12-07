// Os testes dos números (numbers.js e as ações dos números no actions.js) do lado do Swift: as leituras
// decodificadas no JavaScriptCore com o Codable dos modelos de Numbers.swift, e as ações que mudam o
// documento. As regras têm os testes em JS/numbers.test.mjs.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) \
//     --package-path apple/Packages/HexEngine --filter NumbersTests

import Foundation
import Testing
@testable import HexEngine

// Segunda-feira, 7 de dezembro de 2026, meio-dia no relógio local, como os testes em JS.
private let calendar = Calendar(identifier: .gregorian)
private let noon = calendar.date(from: DateComponents(year: 2026, month: 12, day: 7, hour: 12))!

// O dia local e o instante em ms das 18:00 de n dias atrás.
private func evening(_ n: Int) -> (day: String, ms: Double) {
  let d = calendar.date(byAdding: .hour, value: 6, to: calendar.date(byAdding: .day, value: -n, to: noon)!)!
  let c = calendar.dateComponents([.year, .month, .day], from: d)
  return (String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!), (d.timeIntervalSince1970 * 1000).rounded())
}

// Um treino de uma hora com duas séries de 8 no supino com barra (0025), n dias atrás às 18:00.
private func benchWorkout(_ id: String, _ n: Int, _ weight: Double) -> [String: Any] {
  let (day, start) = evening(n)
  let set: [String: Any] = ["w": weight, "r": 8, "done": true]
  return ["id": id, "d": day, "start": start, "end": start + 3_600_000, "name": "Treino",
          "entries": [["id": "0025", "sets": [set, set]]]]
}

// Um motor em pt-BR com o documento do primeiro uso e três treinos de supino (9, 5 e 1 dia atrás).
private func withBench() async throws -> HexEngine {
  let engine = try await loaded("pt-BR")
  var doc = try object(try await engine.freshDocument())
  doc["workouts"] = [benchWorkout("a", 9, 60), benchWorkout("b", 5, 62.5), benchWorkout("c", 1, 65)]
  try await engine.restore(JSONSerialization.data(withJSONObject: doc))
  return engine
}

@Test func progressReadsDecodeInJavaScriptCore() async throws {
  let engine = try await withBench()
  let yesterday = evening(1).day

  let summary = try await engine.progressSummary(now: noon)
  #expect(summary.unit == "kg"); #expect(summary.parts == ["overview", "body", "lifts", "effort"])
  #expect(summary.tiles.workouts == 3); #expect(summary.tiles.thisMonth == 2); #expect(summary.tiles.weight30 == nil)
  let lifetime = try #require(summary.lifetime)
  #expect(lifetime.volume == 3000); #expect(lifetime.workouts == 3); #expect(lifetime.sets == 6); #expect(lifetime.hours == 3)
  let streak = try #require(summary.streak)
  #expect(streak.weeks == 2); #expect(streak.rule == "generous"); #expect(streak.next == 4)
  #expect(summary.cardioWeek.show == false); #expect(summary.cardioWeek.main.kind == "any"); #expect(summary.cardioWeek.weeks.count == 8)
  #expect(summary.hasEffort); #expect(summary.weightCard.latest == nil); #expect(summary.weightCard.points.isEmpty)

  let grid = try await engine.activity(metric: "time", now: noon)
  #expect(grid.metric == "time"); #expect(grid.weeks.count == 53); #expect(grid.weeks.allSatisfy { $0.count == 7 })
  #expect(grid.to == "2026-12-13")
  #expect(grid.weeks.joined().first { $0.d == yesterday } == ActivityDay(d: yesterday, level: 4, value: 60, keys: ["c"]))

  #expect(try await engine.exercisesWithHistory(query: "") == [ExerciseWithHistory(id: "0025", name: "supino com barra", sessions: 3, last: yesterday)])
  #expect(try await engine.exercisesWithHistory(query: "agachamento").isEmpty)

  let progress = try await engine.exerciseProgress(exerciseId: "0025", metric: "e1rm", range: 0, now: noon)
  #expect(progress.metric == "e1rm"); #expect(progress.metrics.map(\.key) == ["top", "perSet", "e1rm"])
  #expect(progress.points.map(\.d) == [evening(9).day, evening(5).day, yesterday])
  #expect(progress.points.last?.t == Date(timeIntervalSince1970: evening(1).ms / 1000))
  #expect(progress.best == ExerciseProgress.Best(y: 82.3, d: yesterday, text: "82,3 kg"))
  #expect(progress.current == ExerciseProgress.Current(y: 82.3, d: yesterday)); #expect(progress.rangeTooShort == false)
  #expect(progress.sessions.first == ExerciseProgress.Session(key: "c", d: yesterday, lines: ["65×8", "65×8"], record: true))
  // Uma métrica que não existe volta como o TypeError do motor.
  await #expect(throws: EngineError.self) { try await engine.exerciseProgress(exerciseId: "0025", metric: "xyz", range: 0, now: noon) }

  let oneRM = try await engine.oneRepMax(weight: 100, reps: 5, rir: nil, formula: nil)
  #expect(oneRM.formula == "epley"); #expect(oneRM.estimate == 116.7); #expect(oneRM.formulas.count == 8)
  #expect(try await engine.oneRepMax(weight: 100, reps: 40, rir: nil, formula: "weighted").estimate == nil)

  let effort = try await engine.effort(days: 90, now: noon)
  #expect(effort.show); #expect(effort.scale == "rir"); #expect(effort.histogram.count == 5)
  #expect(try await engine.exerciseTime(days: 90, now: noon).isEmpty)

  let balance = try await engine.structuralBalance(template: nil)
  #expect(balance.template == "poliquin"); #expect(balance.templates.count == 3); #expect(balance.roles.count == 9)
  #expect(balance.roles.first?.status == "no-data"); #expect(balance.roles.first?.current == nil)

  let report = try await engine.report(range: "4w", from: nil, to: nil, now: noon)
  #expect(report.range == ProgressReport.Range(from: "2026-11-10", to: "2026-12-07", days: 28, kind: "4w"))
  #expect(report.totals.workouts == 3); #expect(report.totals.volume == 3000); #expect(report.totals.bwStart == nil)
  #expect(report.lifts.map(\.id) == ["0025"]); #expect(report.streak.weeks == 2); #expect(report.streak.restDays == 25)
  #expect(report.calendar.count == 28)

  let rules = try await engine.streakRules()
  #expect(rules.rule == "generous"); #expect(rules.rules.map(\.id) == ["off", "gentle", "generous"])
}

@Test func numbersActionsChangeTheDocument() async throws {
  let cases: [(EngineAction, [String: Any])] = [
    (.overrideBalance(roleId: "narrowBench", exerciseId: "0025"), ["type": "balance.override", "roleId": "narrowBench", "exerciseId": "0025"]),
    (.overrideBalance(roleId: "narrowBench", exerciseId: nil), ["type": "balance.override", "roleId": "narrowBench", "exerciseId": NSNull()]),
    (.setStreakRule(rule: "off", today: "2026-12-07"), ["type": "streakRule.set", "rule": "off", "today": "2026-12-07"]),
    (.setStreakRule(rule: "gentle", today: nil), ["type": "streakRule.set", "rule": "gentle"]),
    (.setCardioGoals([CardioGoal(kind: "run", unit: "km", v: 10)]),
     ["type": "cardioGoals.set", "goals": [["kind": "run", "unit": "km", "v": 10]]]),
    (.setSetting(.heatmapMetric("vol")), ["type": "settings.set", "key": "heatmapMetric", "value": "vol"]),
    (.setSetting(.oneRmFormula("weighted")), ["type": "settings.set", "key": "oneRmFormula", "value": "weighted"]),
    (.setSetting(.balanceTemplate("poliquin")), ["type": "settings.set", "key": "balanceTemplate", "value": "poliquin"]),
  ]
  for (action, json) in cases {
    #expect(try JSONSerialization.jsonObject(with: action.text()) as? NSDictionary == json as NSDictionary)
  }

  let engine = try await withBench()
  // O papel passa a ler o supino, e o nil volta ao exercício do modelo.
  #expect(try await engine.apply(.overrideBalance(roleId: "narrowBench", exerciseId: "0025"), now: noon).changed)
  var role = try #require(try await engine.structuralBalance(template: nil).roles.first)
  #expect(role.exerciseId == "0025"); #expect(role.isOverridden); #expect(role.status == "balanced")
  #expect(role.current == BalanceRole.Current(w: 65, r: 8, d: evening(1).day))
  let overrides = try #require(try object(try await engine.document())["balanceOverrides"] as? [String: Any])
  #expect((overrides["poliquin:narrowBench"] as? [String: Any])?["id"] as? String == "0025")
  _ = try await engine.apply(.overrideBalance(roleId: "narrowBench", exerciseId: nil), now: noon + 1)
  role = try #require(try await engine.structuralBalance(template: nil).roles.first)
  #expect(role.exerciseId == "0030"); #expect(role.isOverridden == false)
  // Um papel que o modelo não tem volta como o TypeError do motor.
  await #expect(throws: EngineError.self) { try await engine.apply(.overrideBalance(roleId: "nao-existe", exerciseId: nil)) }

  // A regra vale da semana de hoje em diante, e a de antes fica no histórico.
  #expect(try await engine.apply(.setStreakRule(rule: "off", today: nil), now: noon).changed)
  let rule = try #require(try object(try await engine.document())["streakRule"] as? [String: Any])
  #expect(rule["rule"] as? String == "off"); #expect(rule["since"] as? String == "2026-12-07")
  #expect(try await engine.streakRules().rule == "off")
  await #expect(throws: EngineError.self) { try await engine.apply(.setStreakRule(rule: "xyz", today: nil)) }

  // As metas de cardio voltam no resumo com o feito da semana.
  _ = try await engine.apply(.setCardioGoals([CardioGoal(kind: "run", unit: "km", v: 10), CardioGoal(kind: "any", unit: "min", v: 90)]), now: noon)
  let goals = try await engine.progressSummary(now: noon).cardioWeek.goals
  #expect(goals.map(\.kind) == ["run", "any"]); #expect(goals.first?.text == "0 de 10 km"); #expect(goals.first?.met == false)
  await #expect(throws: EngineError.self) { try await engine.apply(.setCardioGoals([CardioGoal(kind: "run", unit: "lap", v: 1)])) }

  // Os três ajustes novos.
  #expect(try await engine.settings().heatmapMetric == "time")
  #expect(try await engine.apply(.setSetting(.heatmapMetric("vol"))).changed)
  #expect(try object(try await engine.document())["heatmapMetric"] as? String == "vol")
  _ = try await engine.apply(.setSetting(.oneRmFormula("weighted")))
  let settings = try await engine.settings()
  #expect(settings.heatmapMetric == "vol"); #expect(settings.oneRmFormula == "weighted"); #expect(settings.balanceTemplate == "poliquin")
  #expect(try await engine.oneRepMax(weight: 100, reps: 5, rir: nil, formula: nil).formula == "weighted")
  await #expect(throws: EngineError.self) { try await engine.apply(.setSetting(.oneRmFormula("xyz"))) }
}
