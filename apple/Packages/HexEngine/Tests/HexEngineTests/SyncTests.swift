// O teste da sincronização (sync.js) do lado do Swift: cada função do Sync.swift no JavaScriptCore,
// com os modelos decodificados e o documento do motor trocado só quando a decisão traz uma cópia
// nova. As regras têm os testes em frontend/src/lib/sync-client.test.js e JS/sync.test.mjs.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) \
//     --package-path apple/Packages/HexEngine --filter SyncTests

import Foundation
import Testing
@testable import HexEngine

// Segunda-feira, 7 de dezembro de 2026, meio-dia em UTC, como os testes em JS; a base é de um dia antes.
private let now = Date(timeIntervalSince1970: 1_796_644_800)
private let t0 = (now.timeIntervalSince1970 - 86_400) * 1000

// Um treino terminado com uma série de supino de 100 kg.
private func workout(_ id: String, _ day: String) -> [String: Any] {
  let start = ISO8601DateFormatter().date(from: "\(day)T10:00:00Z")!.timeIntervalSince1970 * 1000
  return ["id": id, "d": day, "start": start, "end": start + 3_600_000, "entries": [["id": "0025", "sets": [["w": 100, "r": 5, "done": true]]]]]
}

// Os ids dos treinos do documento aberto, em ordem.
private func ids(_ engine: HexEngine) async throws -> [String] {
  let workouts = try #require(try object(await engine.document())["workouts"] as? [[String: Any]])
  return workouts.compactMap { $0["id"] as? String }.sorted()
}

private func json(_ value: Any) throws -> Data { try JSONSerialization.data(withJSONObject: value) }

@Test func syncRoundTripThroughEngine() async throws {
  let engine = try await loaded("pt-BR")
  var doc = try object(try await engine.freshDocument())
  let fresh = doc
  doc["_ts"] = t0
  doc["workouts"] = [workout("w1", "2026-12-01")]
  doc["active"] = ["id": "agora", "start": t0, "entries": [["id": "0025", "sets": [["w": 100, "r": 5, "done": true], ["w": 100, "r": 5]]]]]
  try await engine.restore(json(doc))

  // O corpo do PUT: sem o treino em andamento, contra a base, com o _ts e a impressão digital da cópia.
  let b5 = EngineSyncBase(rev: 5, ts: t0, wid: "a")
  let push = try await engine.syncPushBody(base: b5)
  let body = try object(push.body)
  #expect((body["state"] as? [String: Any])?["active"] == nil)
  #expect(body["baseRev"] as? Int == 5); #expect(body["baseWid"] as? String == "a"); #expect(body["stamped"] as? Bool == true)
  #expect(push.sentTs == t0)
  #expect(push.fingerprint == (try await engine.syncFingerprint()))
  #expect(try object(await engine.syncPushBody(base: nil).body)["baseRev"] == nil)

  // O 200: só a base muda.
  let before = try await engine.document()
  let ok = try await engine.syncAfterPush(sentTs: push.sentTs, base: b5, reply: .ok(rev: 6, wid: "c"), attempt: 0, now: now)
  let b6 = EngineSyncBase(rev: 6, ts: t0, wid: "c")
  #expect(ok == SyncDecision(changed: false, base: b6, owed: false, push: false, force: false, confirmed: true, ask: nil, kept: nil, pre: nil, fingerprint: nil))
  #expect(try await engine.document() == before)

  // O check de 30 s: nada mudou nos dois lados; a revisão andou; sem rede; um servidor sem a rota.
  #expect(try await engine.syncNeedsPull(base: b6, owed: false, reply: .ok(rev: 6, wid: "c")) == false)
  #expect(try await engine.syncNeedsPull(base: b6, owed: false, reply: .ok(rev: 7, wid: "d")) == true)
  #expect(try await engine.syncNeedsPull(base: b6, owed: false, reply: .unreachable()) == false)
  #expect(try await engine.syncNeedsPull(base: b6, owed: false, reply: .failed(status: 401)) == false)
  #expect(try await engine.syncNeedsPull(base: b6, owed: false, reply: .failed(status: 404)) == true)
  #expect(try await engine.syncNeedsPull(base: nil, owed: false, reply: .ok(rev: 6, wid: "c")) == true)

  // O GET /api/data com a cópia do outro aparelho, em lb: adotada, com o treino daqui em lb.
  var server = fresh
  server["_ts"] = t0 + 100; server["_wid"] = "d"; server["_wids"] = ["c"]; server["unit"] = "lb"; server["lang"] = "pt"
  server["workouts"] = [workout("w1", "2026-12-01"), workout("w9", "2026-12-06")]
  let pulled = try await engine.syncAfterPull(base: b6, owed: false, reply: .ok(rev: 7, state: json(server)), now: now)
  #expect(pulled.changed); #expect(pulled.confirmed); #expect(!pulled.push); #expect(!pulled.owed)
  #expect(pulled.base == EngineSyncBase(rev: 7, ts: t0 + 100, wid: "d"))
  #expect(pulled.fingerprint == (try await engine.syncFingerprint()))
  #expect(try await ids(engine) == ["w1", "w9"])
  let active = try #require(try object(await engine.document())["active"] as? [String: Any])
  let sets = try #require(((active["entries"] as? [[String: Any]])?.first?["sets"]) as? [[String: Any]])
  #expect(sets.map { $0["w"] as? Double } == [220.5, 220.5])
  let fingerprint = try #require(pulled.fingerprint)

  // Sem resposta, nada muda.
  let still = try await engine.document()
  let off = try await engine.syncAfterPull(base: pulled.base, owed: true, reply: .unreachable(), now: now)
  #expect(!off.changed); #expect(off.owed); #expect(off.base == pulled.base); #expect(off.fingerprint == nil)
  #expect(try await engine.document() == still)

  // O 409: junta com a cópia do servidor e manda de novo contra a revisão dele; o terceiro deixa devida.
  var other = server
  other["_wid"] = "e"; other["workouts"] = [workout("w1", "2026-12-01"), workout("w9", "2026-12-06"), workout("w5", "2026-12-07")]
  let again = try await engine.syncPushBody(base: pulled.base)
  let conflict = try await engine.syncAfterPush(sentTs: again.sentTs, base: pulled.base, reply: .conflict(rev: 8, state: json(other)), attempt: 0, now: now)
  #expect(conflict.changed); #expect(conflict.push); #expect(conflict.owed); #expect(!conflict.force)
  #expect(conflict.base == EngineSyncBase(rev: 8, ts: t0 + 100, wid: "e"))
  #expect(try await ids(engine) == ["w1", "w5", "w9"])
  #expect(try object(await engine.syncPushBody(base: conflict.base).body)["baseRev"] as? Int == 8)
  let third = try await engine.syncAfterPush(sentTs: again.sentTs, base: conflict.base, reply: .conflict(rev: 9, state: json(server)), attempt: 2, now: now)
  #expect(!third.changed); #expect(third.owed); #expect(!third.push); #expect(third.base == conflict.base)
  let failed = try await engine.syncAfterPush(sentTs: again.sentTs, base: conflict.base, reply: .failed(status: 500), attempt: 0, now: now)
  #expect(!failed.changed); #expect(failed.owed)

  // O que falta chegar ao servidor: o w5, contra a impressão digital da cópia adotada.
  let unsent = try await engine.syncUnsynced(fingerprint: fingerprint, owed: true, base: conflict.base)
  #expect(unsent.owed); #expect((unsent.count ?? 0) >= 1)
  #expect(try await engine.syncUnsynced(fingerprint: engine.syncFingerprint(), owed: false, base: EngineSyncBase(rev: 8, ts: t0 + 1_000_000_000)) == UnsyncedChanges(owed: false, count: 0))
  #expect(try await engine.syncUnsynced(fingerprint: nil, owed: true, base: nil) == UnsyncedChanges(owed: true, count: nil))

  // A adoção depois do pareamento com outra conta: a pergunta, sem mudar nada, e "Usar só o do servidor".
  var account = fresh
  account["_ts"] = t0 + 200; account["_wid"] = "f"; account["lang"] = "pt"; account["workouts"] = [workout("w7", "2026-12-03")]
  let mine = try await engine.document()
  let asked = try await engine.syncAdopt(base: nil, owed: false, reply: .ok(rev: 3, state: json(account)), options: AdoptOptions(sameAccount: false), now: now)
  #expect(!asked.changed); #expect(!asked.push)
  #expect(asked.ask == AdoptQuestion(workouts: 3, bodyweight: 0, customEx: 0))
  let pre = try #require(asked.pre)
  #expect((try object(pre)["workouts"] as? [String])?.sorted() == ["w1", "w5", "w9"])
  #expect(try await engine.document() == mine)
  let taken = try await engine.syncAdopt(base: nil, owed: false, reply: .ok(rev: 3, state: json(account)),
                                         options: AdoptOptions(sameAccount: false, pre: pre, choice: .server), now: now)
  #expect(taken.changed); #expect(taken.confirmed); #expect(taken.ask == nil); #expect(taken.base == EngineSyncBase(rev: 3, ts: t0 + 200, wid: "f"))
  let kept = try #require(taken.kept)
  #expect((try object(kept)["workouts"] as? [[String: Any]])?.count == 3)
  #expect(try await ids(engine) == ["w7"])
  #expect(try object(await engine.document())["active"] != nil)
  // Sem resposta, a adoção não muda nada e devolve o pre para a próxima vez.
  let unreachable = try await engine.syncAdopt(base: nil, owed: false, reply: .unreachable(), options: AdoptOptions(sameAccount: false), now: now)
  #expect(!unreachable.changed); #expect(unreachable.pre != nil)
}
