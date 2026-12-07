// Os testes dos desafios, dos módulos, do lembrete e do status da academia (motivation.js) do lado do
// Swift: as leituras decodificadas nos modelos de Motivation.swift, com os documentos preparados do app
// (o FixtureDocuments.swift, lido daqui como o PlansTests lê), e o JSON que cada caso novo do
// EngineAction vira. As regras e as ações têm os testes em JS/motivation.test.mjs.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test --package-path apple/Packages/HexEngine --filter MotivationTests
//
// Os documentos "estão" na segunda, 9 de novembro de 2026, às 12 h em UTC, que é o dia 9 em São Paulo e
// em Zurique e o dia 10 em Auckland: as contas abaixo valem nos três fusos do check.mjs.

import Foundation
import Testing
@testable import HexEngine

// Um documento preparado do app pelo nome da constante no FixtureDocuments.swift, sem o _fixtureNow, e o
// instante em que ele "está". Este arquivo fica em apple/Packages/HexEngine/Tests/HexEngineTests, seis
// pastas abaixo da raiz do repositório.
private func fixture(_ name: String) throws -> (document: Data, now: Date) {
  var root = URL(fileURLWithPath: #filePath)
  for _ in 0..<6 { root.deleteLastPathComponent() }
  let swift = try String(contentsOf: root.appending(path: "apple/HexGym/Fixtures/FixtureDocuments.swift"), encoding: .utf8)
  let start = try #require(swift.range(of: "static let \(name) = #\"\"\"\n"), "não achei o documento \(name)")
  let end = try #require(swift.range(of: "\n    \"\"\"#", range: start.upperBound..<swift.endIndex))
  var object = try #require(try JSONSerialization.jsonObject(with: Data(swift[start.upperBound..<end.lowerBound].utf8)) as? [String: Any])
  let ms = try #require((object.removeValue(forKey: "_fixtureNow") as? NSNumber)?.doubleValue)
  return (try JSONSerialization.data(withJSONObject: object), Date(timeIntervalSince1970: ms / 1000))
}

private func object(_ text: Data) throws -> NSDictionary {
  try #require(JSONSerialization.jsonObject(with: text) as? NSDictionary)
}

@Test func theChallengesOfTheMonthDocumentDecode() async throws {
  let (document, now) = try fixture("desafiosDoMes")
  let engine = try await loaded("pt-BR")
  try await engine.restore(document)
  let month = try await engine.challenges(now: now)
  // Os três guardados de novembro: o peso feito e dois pela metade, com os textos do openGym.
  #expect(month.month == "2026-11"); #expect(month.on); #expect(!month.hidden); #expect(month.shown)
  #expect(month.items.map(\.id) == ["workouts", "volume", "weighins"])
  #expect(month.items.map(\.kind) == ["habit", "effort", "explore"])
  #expect(month.items.map(\.title) == ["6 treinos este mês", "Levante 35 t este mês", "Registre seu peso em 2 dias"])
  #expect(month.items.map(\.count) == ["3 / 6", "18,6 / 35 t", "2 / 2"])
  #expect(month.items.map(\.done) == [false, false, true]); #expect(month.items.allSatisfy { $0.known })
  #expect(month.items[0].pct == 0.5); #expect(month.items[2].pct == 1)
  #expect(!month.gold); #expect(month.newlyDone.isEmpty)
  // A estante: novembro com o peso, e outubro de ouro.
  let medals = try await engine.medals()
  #expect(medals.map(\.month) == ["2026-11", "2026-10"])
  #expect(medals.map(\.label) == ["novembro de 2026", "outubro de 2026"])
  #expect(medals[0].done == ["weighins"]); #expect(!medals[0].gold); #expect(medals[1].gold); #expect(medals[1].total == 3)
  // Com tudo guardado, o challengesSync não muda nada.
  #expect(try await engine.apply(.challengesSync(month: month.month), now: now).changed == false)
}

@Test func theModulesAreAllOnWithoutAChoice() async throws {
  let (document, now) = try fixture("semanaPPL")
  let engine = try await loaded("pt-BR")
  try await engine.restore(document)
  let summary = try await engine.modules()
  #expect(summary.preset == "all")
  #expect(summary.groups.map(\.id) == ["training", "body", "extras"])
  #expect(summary.groups.map(\.title) == ["Treino", "Corpo e saúde", "Extras"])
  #expect(summary.groups.flatMap(\.modules).count == 13)
  #expect(summary.groups.allSatisfy { $0.modules.allSatisfy { $0.on } })
  #expect(summary.presets.map(\.id) == ["training", "body", "all"])
  let flags = ModuleFlags(summary)
  #expect(flags.isOn("motivation")); #expect(flags.isOn("coach")); #expect(flags.isOn("um-modulo-de-outra-versao"))
  #expect(ModuleFlags().isOn("coach"))
  // Desligar o coach: a leitura e as flags seguem, e a escolha vira uma mistura.
  #expect(try await engine.apply(.moduleSet(id: "coach", on: false), now: now).changed)
  let after = try await engine.modules()
  #expect(after.preset == "custom"); #expect(!ModuleFlags(after).isOn("coach")); #expect(ModuleFlags(after).isOn("motivation"))
}

@Test func theReminderPlanCoversFourteenDays() async throws {
  let (document, now) = try fixture("semanaPPL")
  let engine = try await loaded("pt-BR")
  try await engine.restore(document)
  #expect(try await engine.reminderPlan(now: now, days: 14).slots.isEmpty)
  #expect(try await engine.apply(.reminderSet(on: true, time: "18:00", nudge: true, tone: .drill), now: now).changed)
  let plan = try await engine.reminderPlan(now: now, days: 14)
  #expect(plan.reminder.on); #expect(plan.reminder.time == "18:00"); #expect(plan.reminder.nudge); #expect(plan.reminder.tone == .drill)
  // O Push, o Pull e o Legs da semana (segunda, quarta e sexta), duas semanas: seis lembretes às 18:00
  // locais, depois do agora, em dias diferentes e em ordem.
  let calendar = Calendar.current
  let reminders = plan.slots.filter { $0.kind == .reminder }
  #expect(reminders.count == 6)
  #expect(reminders.allSatisfy { [2, 4, 6].contains(calendar.component(.weekday, from: $0.date)) })
  #expect(reminders.allSatisfy { calendar.component(.hour, from: $0.date) == 18 && calendar.component(.minute, from: $0.date) == 0 })
  #expect(Set(reminders.map(\.day)).count == 6); #expect(reminders.map(\.at) == reminders.map(\.at).sorted())
  #expect(plan.slots.allSatisfy { $0.date > now && $0.date < now.addingTimeInterval(15 * 86400) })
  #expect(reminders.allSatisfy { $0.title == "Dia de treino" && $0.routineIds.count == 1 })
  // O empurrão, às 20:00 dos dias planejados sem treino, até calar depois de três perdidos seguidos.
  let nudges = plan.slots.filter { $0.kind == .nudge }
  #expect((2...3).contains(nudges.count))
  #expect(nudges.allSatisfy { calendar.component(.hour, from: $0.date) == 20 && $0.title == nudges[0].title && !$0.body.isEmpty })
  // O status da academia do mesmo documento, com as duas preferências do aparelho.
  let status = try await engine.gymStatus(now: now, leaveGym: false, graceMin: 10)
  #expect(status.trainedOn == "2026-11-06"); #expect(status.quietOn == ""); #expect(status.activeSince == 0)
  #expect(!status.leaveGym); #expect(status.leftBody.contains("10")); #expect(status.title == "Academia à vista")
  #expect(try await engine.gymStatus(now: now, leaveGym: nil, graceMin: 5).leaveGym)
}

@Test func eachMotivationActionEncodesToTheJSONMotivationExpects() throws {
  let cases: [(EngineAction, [String: Any])] = [
    (.challengesSync(month: "2026-11"), ["type": "challenges.sync", "month": "2026-11"]),
    (.challengesHide(month: "2026-11"), ["type": "challenges.hide", "month": "2026-11"]),
    (.moduleSet(id: "coach", on: false), ["type": "module.set", "id": "coach", "on": false]),
    (.moduleSet(id: "motivation", on: true), ["type": "module.set", "id": "motivation", "on": true]),
    (.modulePreset("training"), ["type": "module.preset", "preset": "training"]),
    (.reminderSet(on: true, time: "18:00", nudge: true, tone: .guilt),
     ["type": "reminder.set", "on": true, "time": "18:00", "nudge": true, "tone": "guilt"]),
    (.reminderSet(on: false, time: "07:30", nudge: false, tone: .friendly),
     ["type": "reminder.set", "on": false, "time": "07:30", "nudge": false, "tone": "friendly"]),
  ]
  // O mesmo pelo Encodable e pelo texto que o apply manda.
  for (action, expected) in cases {
    #expect(try object(JSONEncoder().encode(action)) == expected as NSDictionary, "\(action)")
    #expect(try object(action.text()) == expected as NSDictionary, "\(action)")
  }
  // O on e o nudge vão como true e false do JSON, e não como 1 e 0: o motivation.js confere o tipo.
  let text = String(decoding: try EngineAction.moduleSet(id: "coach", on: false).text(), as: UTF8.self)
  #expect(text.contains(#""on":false"#))
  #expect(NudgeTone.allCases.map(\.rawValue) == ["friendly", "guilt", "drill"])
}
