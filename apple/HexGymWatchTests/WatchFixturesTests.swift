// O teste dos estados preparados do Watch (Task 4 do plano da fase 4, issue #245): os nove abrem,
// cada resumo escrito à mão decodifica como o Snapshot do WatchCore (que recusa um campo obrigatório
// que falta ou um valor do tipo errado), e o descanso deixa 75 s pela frente.

import Foundation
import Testing
import WatchCore
@testable import HexGymWatch

@Suite @MainActor struct WatchFixturesTests {
  @Test func theNinePreparedStatesOpenAndEverySnapshotDecodes() throws {
    let now = Date(timeIntervalSince1970: Date().timeIntervalSince1970.rounded(.down))
    #expect(WatchFixtures.names.count == 9)
    for name in WatchFixtures.names {
      let store = try #require(WatchFixtures.store(named: name, now: now), "o estado \(name)")
      if name == "sem-iphone" {
        #expect(WatchFixtures.snapshot(named: name, now: now) == nil)
        #expect(!store.heardFromPhone)
        continue
      }
      let json = try #require(WatchFixtures.snapshot(named: name, now: now), "o resumo de \(name)")
      let snapshot = try JSONDecoder().decode(Snapshot.self, from: Data(json.utf8))
      #expect(snapshot.v == 1, "o resumo de \(name)")
      #expect(snapshot.now == now.timeIntervalSince1970 * 1000, "o now de \(name) vem para agora")
      #expect(store.heardFromPhone, "o estado \(name)")
      #expect(store.state.ready?.others.isEmpty == false, "as rotinas de \(name)")
    }
    #expect(WatchFixtures.store(named: "outro", now: now) == nil)

    // O que cada um mostra.
    #expect(WatchFixtures.store(named: "pronto", now: now)?.state.ready?.today?.name == "Push")
    #expect(WatchFixtures.store(named: "pronto", now: now)?.state.ready?.others.count == 3)
    #expect(WatchFixtures.store(named: "nada-hoje", now: now)?.state.ready?.today == nil)
    let running = try #require(WatchFixtures.store(named: "treino", now: now)?.state.workout)
    #expect(running.entries.flatMap(\.sets).filter(\.done).count == 5)
    #expect(running.entries.contains { $0.group != nil })
    let rest = try #require(WatchFixtures.store(named: "descanso", now: now)?.rest)
    #expect(rest.endsAt.timeIntervalSince(now) == 75)
    #expect(rest.total == 90)
    #expect(WatchFixtures.store(named: "descanso-numero", now: now)?.state.settings.show?.restRing == false)
    let sides = try #require(WatchFixtures.store(named: "lados", now: now)?.state.workout)
    #expect(sides.entries.contains { $0.perSide == true && $0.sets.allSatisfy { $0.sides != nil } })
    #expect(sides.entries.contains { $0.isTimed })
    let summary = try #require(WatchFixtures.store(named: "resumo", now: now)?.summary)
    #expect(!summary.prs.isEmpty && summary.hrAvg == 128 && summary.calories == 310)
    let forgotten = try #require(WatchFixtures.store(named: "terminou", now: now)?.state.workout)
    let last = try #require(forgotten.entries.flatMap(\.sets).compactMap(\.at).max())
    #expect(now.timeIntervalSince1970 * 1000 - last == 25 * 60 * 1000)
  }
}
