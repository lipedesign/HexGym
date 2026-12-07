// Os testes dos programas e do rodízio (plans.js) do lado do Swift: as leituras decodificadas nos
// modelos de Plans.swift, com os documentos preparados do app (o FixtureDocuments.swift, lido daqui como
// o texts.test.mjs lê), e o JSON que cada caso novo do EngineAction vira. As regras e as ações têm os
// testes em JS/plans.test.mjs.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test --package-path apple/Packages/HexEngine --filter PlansTests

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

@Test func theProgrammesOfTheRunningProgrammeDocumentDecode() async throws {
  let (document, now) = try fixture("programaEmAndamento")
  let engine = try await loaded("pt-BR")
  try await engine.restore(document)
  let list = try await engine.programmes(now: now)
  // Começado na segunda, 26 de outubro: no dia do documento, a semana 3 de 6.
  let running = try #require(list.running)
  #expect(running.id == "p-forca-6"); #expect(running.name == "Força 6 semanas")
  #expect(running.week == 3); #expect(running.weeks == 6); #expect(running.chip == "Semana 3 de 6")
  #expect(!running.done); #expect(!running.paused); #expect(!running.deload); #expect(running.cycle == 1)
  #expect(list.mine.map(\.id) == ["p-forca-6"])
  #expect(list.mine.first?.schedule == ProgrammeSchedule(kind: "days", routineNames: ["Push", "Pull", "Legs"]))
  #expect(list.starters.map(\.id) == ["strength-4", "hypertrophy-6", "linear-12"])
  // O programa pelo id: a semana 3 com o RPE 8 e o %1RM do supino.
  let detail = try #require(try await engine.programme("p-forca-6", now: now))
  #expect(detail.weeks.count == 6); #expect(detail.running == running); #expect(detail.weeks[5].deload)
  #expect(detail.weeks[2].effortLabel == "RPE 8")
  let bench = try #require(detail.weeks[2].targets.first { $0.exId == "0025" })
  #expect(bench.pct == 80); #expect(bench.known); #expect(bench.key == "0025"); #expect(bench.aboutWeight != nil)
}

@Test func aProgrammeThatDoesNotExistIsNil() async throws {
  let (document, now) = try fixture("programaEmAndamento")
  let engine = try await loaded()
  try await engine.restore(document)
  #expect(try await engine.programme("nao-existe", now: now) == nil)
}

@Test func theRotationOfTheRotationDocumentDecodes() async throws {
  let (document, now) = try fixture("rodizio")
  let engine = try await loaded("pt-BR")
  try await engine.restore(document)
  let rotation = try await engine.rotation(now: now)
  #expect(rotation.mode == "rotation"); #expect(rotation.running)
  #expect(rotation.sequence.map(\.kind) == ["routine", "routine", "routine", "rest"])
  #expect(rotation.sequence.map(\.name) == ["Push", "Pull", "Legs", "Dia de descanso"])
  // A passada começou na quarta, 4 de novembro: o Pull e o Legs feitos, e o Push a seguir.
  #expect(rotation.next == RotationSummary.Next(id: "r-push", name: "Push"))
  #expect(rotation.done == 2); #expect(rotation.total == 3)
  // A passada é deste rodízio e já começou, no dia 4.
  #expect(!rotation.external); #expect(!rotation.waiting); #expect(rotation.startsOn == "2026-11-04")
}

@Test func eachPlanActionEncodesToTheJSONPlansExpects() throws {
  let targets = ["0025": WeekTarget(pct: 80), "r-legs:0043": WeekTarget(pct: 75, rpe: 7.5), "0027": WeekTarget(rpe: 8)]
  let cases: [(EngineAction, [String: Any])] = [
    (.programmeNew(name: "Força", weeks: 4), ["type": "programme.new", "name": "Força", "weeks": 4]),
    (.programmeRename(id: "p1", name: "Bloco"), ["type": "programme.rename", "id": "p1", "name": "Bloco"]),
    (.programmeWeeks(id: "p1", weeks: 6), ["type": "programme.weeks", "id": "p1", "weeks": 6]),
    (.programmeUseCurrentPlan(id: "p1"), ["type": "programme.useCurrentPlan", "id": "p1"]),
    (.programmeWeek(id: "p1", n: 2, deload: false, rpe: 8, targets: targets),
     ["type": "programme.week", "id": "p1", "n": 2, "deload": false, "rpe": 8,
      "targets": ["0025": ["pct": 80], "r-legs:0043": ["pct": 75, "rpe": 7.5], "0027": ["rpe": 8]]]),
    (.programmeWeek(id: "p1", n: 4, deload: true, rpe: nil, targets: [:]),
     ["type": "programme.week", "id": "p1", "n": 4, "deload": true, "rpe": NSNull(), "targets": [String: Any]()]),
    (.programmeCopyWeek(id: "p1", n: 3), ["type": "programme.copyWeek", "id": "p1", "n": 3]),
    (.programmeDelete(id: "p1"), ["type": "programme.delete", "id": "p1"]),
    (.programmeStarter(starterID: "strength-4"), ["type": "programme.starter", "starterId": "strength-4"]),
    (.programmeStart(id: "p1"), ["type": "programme.start", "id": "p1"]),
    (.programmePause, ["type": "programme.pause"]),
    (.programmeResume, ["type": "programme.resume"]),
    (.programmeEnd, ["type": "programme.end"]),
    (.programmeRepeat(bump: 2.5), ["type": "programme.repeat", "bump": 2.5]),
    (.programmeRepeat(bump: 0), ["type": "programme.repeat", "bump": 0]),
    (.scheduleMode(.rotation), ["type": "schedule.mode", "mode": "rotation"]),
    (.scheduleMode(.week), ["type": "schedule.mode", "mode": "week"]),
    (.rotationSave(["r-push", "rest", "r-legs"]), ["type": "rotation.save", "sequence": ["r-push", "rest", "r-legs"]]),
    (.rotationSave([]), ["type": "rotation.save", "sequence": [String]()]),
    (.rotationStart, ["type": "rotation.start"]),
    (.rotationStop, ["type": "rotation.stop"]),
    (.rotationRestart, ["type": "rotation.restart"]),
  ]
  // O mesmo pelo Encodable e pelo texto que o apply manda.
  for (action, expected) in cases {
    #expect(try object(JSONEncoder().encode(action)) == expected as NSDictionary, "\(action)")
    #expect(try object(action.text()) == expected as NSDictionary, "\(action)")
  }
  // O bump e as semanas voltam inteiros quando são, sem ".0": o plans.js compara o bump com === 0.
  let text = String(decoding: try EngineAction.programmeRepeat(bump: 0).text(), as: UTF8.self)
  #expect(text.contains(#""bump":0"#)); #expect(!text.contains("0.0"))
}
