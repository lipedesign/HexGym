// Os testes do resumo do Watch (watch.js) do lado do Swift: o JSON que o WatchExtras vira, e o caminho
// de ponta a ponta no JavaScriptCore. As regras têm os testes em JS/watch.test.mjs e a paridade com o
// openGym em frontend/src/lib/watch-snapshot.parity.test.js.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) \
//     --package-path apple/Packages/HexEngine --filter WatchTests

import Foundation
import Testing
@testable import HexEngine

// Segunda-feira, 9 de novembro de 2026, 10 h em UTC.
private let monday = Date(timeIntervalSince1970: 1_794_218_400)

@Test func watchExtrasEncodesToTheJSONTheWatchScriptReads() throws {
  let extras = WatchExtras(
    enabled: true, health: false, restHaptics: true, show: WatchShowPrefs(hr: false, rest: "plain"),
    discarded: ["w-a"], acked: ["e1", "e2"], restAt: 1_794_218_400_000, activeAt: 1_794_218_460_000
  )
  let json = try #require(JSONSerialization.jsonObject(with: JSONEncoder().encode(extras)) as? NSDictionary)
  #expect(json == [
    "enabled": true, "health": false, "restHaptics": true, "crown": "reps",
    "show": ["hr": false, "last": true, "kcal": true, "next": true, "rest": "plain"],
    "discarded": ["w-a"], "acked": ["e1", "e2"], "restAt": 1_794_218_400_000, "activeAt": 1_794_218_460_000,
  ] as NSDictionary)
  // Os padrões são os do openGym, e o activeAt sem valor fica de fora.
  let defaults = try #require(JSONSerialization.jsonObject(with: JSONEncoder().encode(WatchExtras())) as? NSDictionary)
  #expect(defaults["activeAt"] == nil); #expect(defaults["enabled"] as? Bool == true); #expect(defaults["health"] as? Bool == true)
  #expect(defaults["show"] as? NSDictionary == ["hr": true, "last": true, "kcal": true, "next": true, "rest": "ring"] as NSDictionary)
}

@Test func watchSetIdsAndSnapshotGiveTheWorkoutWithPortugueseNamesAndASidOnEverySet() async throws {
  let engine = try await loaded("pt-BR")
  _ = try await engine.freshDocument()
  let id = try #require(try await engine.apply(.createRoutine(name: "Push")).id)
  _ = try await engine.apply(.addExercises(routineID: id, exerciseIDs: ["0025", "0027"], at: nil))
  _ = try await engine.session(.start(routineIDs: [id], id: "w1"), now: monday)
  _ = try await engine.session(.markSet(entry: 0, set: 0, done: true), now: monday + 60)

  #expect(try await engine.watchSetIds(now: monday + 61))
  let again = try await engine.watchSetIds(now: monday + 62)
  #expect(!again)
  let text = try await engine.watchSnapshot(WatchExtras(restAt: 1_794_218_460_000), now: monday + 70)
  let ascii = text.unicodeScalars.allSatisfy { $0.isASCII }
  #expect(ascii)
  let snap = try #require(JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
  #expect(snap["v"] as? Int == 1); #expect(snap["now"] as? Double == 1_794_218_470_000)
  let active = try #require(snap["active"] as? [String: Any])
  #expect(active["id"] as? String == "w1"); #expect(active["restAt"] as? Double == 1_794_218_460_000)
  let entries = try #require(active["entries"] as? [[String: Any]])
  #expect(entries.compactMap { $0["name"] as? String } == ["Supino Com Barra", "Remada Curvada Com Barra"])
  let sets = entries.flatMap { $0["sets"] as? [[String: Any]] ?? [] }
  let sids = sets.compactMap { $0["sid"] as? String }
  #expect(!sets.isEmpty); #expect(sids.count == sets.count); #expect(Set(sids).count == sids.count)
  #expect((sets.first?["done"] as? Bool) == true)
  // O documento que o app grava leva os sid.
  let data = try await engine.document()
  let document = try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
  let saved = try #require((document["active"] as? [String: Any])?["entries"] as? [[String: Any]])
  #expect(saved.flatMap { $0["sets"] as? [[String: Any]] ?? [] }.compactMap { $0["sid"] as? String } == sids)
}
