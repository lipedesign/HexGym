// Os testes do WatchStore, o treino no pulso (Task 4 do plano da fase 4, issue #245), um por item do
// passo 1 de lá: cada um com um UserDefaults de suíte nova e um iPhone, uma sessão do HealthKit e um
// aviso do descanso falsos, que guardam as chamadas. Os resumos do iPhone são os tipos do WatchCore
// em JSON, como o iPhone manda. Os marcados com o Foco da revisão prendem o item dele.

import Foundation
import HexDesign
import Testing
import WatchCore
@testable import HexGymWatch

// O iPhone falso: guarda cada lote de mensagem e cada transferência, e responde quando o teste manda.
@MainActor final class FakePhone: PhoneLink {
  var activated = true
  var reachable = true
  var transferring: Set<String> = []
  private(set) var messages: [[String]] = []
  private(set) var transfers: [(json: String, id: String)] = []
  private var waiting: [(reply: @MainActor ([String]) -> Void, failed: @MainActor () -> Void)] = []

  func message(events json: [String], reply: @escaping @MainActor ([String]) -> Void, failed: @escaping @MainActor () -> Void) {
    messages.append(json)
    waiting.append((reply, failed))
  }

  func transfer(event json: String, id: String) {
    transfers.append((json, id))
    transferring.insert(id)
  }

  func ask(idleCheck wid: String, reply: @escaping @MainActor (Idle.PhoneReply?) -> Void) {
    reply(nil)
  }

  // A resposta da mensagem mais velha sem resposta: o got com esses ids.
  func answer(got: [String]) {
    waiting.removeFirst().reply(got)
  }

  // A mensagem mais velha sem resposta falhou.
  func fail() {
    waiting.removeFirst().failed()
  }

  // Cada evento que saiu, por mensagem ou por transferência, uma vez por id, na ordem.
  var events: [[String: Any]] {
    var seen = Set<String>()
    return (messages.flatMap { $0 } + transfers.map { $0.json }).compactMap { json in
      guard let event = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any],
            let id = event["id"] as? String, seen.insert(id).inserted else { return nil }
      return event
    }
  }

  func events(_ type: String) -> [[String: Any]] {
    events.filter { $0["type"] as? String == type }
  }
}

// A sessão do HealthKit falsa: 130 bpm em qualquer trecho, e o fim com 128 de média e 300 kcal.
@MainActor final class FakeHealth: WorkoutHealth {
  var heartRate: Double? { 130 }
  var calories: Double? { 300 }
  var status: String { "on" }
  private(set) var prepared: [String?] = []
  private(set) var started: [(id: String, type: String?, at: Date)] = []
  private(set) var ended: [(save: Bool, at: Date)] = []
  private(set) var deleted: [(ids: [String], keepTrying: Set<String>)] = []

  func prepare(type: String?) { prepared.append(type) }
  func start(workoutID: String, type: String?, at: Date) { started.append((workoutID, type, at)) }
  func recover(workoutID: String) async -> Bool { false }
  func stats(from: Date, to: Date) -> [String: Double]? { ["hr": 130, "hrMax": 141] }
  func pause() {}
  func resume() {}
  func end(save: Bool, at: Date) async -> HealthTotals? {
    ended.append((save, at))
    return HealthTotals(hrAvg: 128, hrMax: 151, calories: 300)
  }
  func delete(syncIDs: [String], keepTrying: Set<String>) async -> [String] {
    deleted.append((syncIDs, keepTrying))
    return syncIDs
  }
}

@MainActor final class FakeAlerts: WatchAlerts {
  private(set) var scheduled: [(at: Date, next: String?, sound: Bool)] = []
  private(set) var cancelled = 0
  func scheduleRest(at: Date, next: String?, sound: Bool) { scheduled.append((at, next, sound)) }
  func cancelRest() { cancelled += 1 }
}

@Suite @MainActor struct WatchStoreTests {
  let defaults = UserDefaults(suiteName: "hexgym.tests.\(UUID().uuidString)")!
  let phone = FakePhone()
  let health = FakeHealth()
  let alerts = FakeAlerts()
  // Um agora de verdade, em segundos inteiros: o descanso guardado só volta se ainda não acabou.
  let t0 = Date(timeIntervalSince1970: Date().timeIntervalSince1970.rounded(.down))

  func make(theme: ThemeModel? = nil, defaults: UserDefaults? = nil) -> WatchStore {
    WatchStore(defaults: defaults ?? self.defaults, link: phone, health: health, alerts: alerts, theme: theme)
  }

  func ms(_ date: Date) -> Double { date.timeIntervalSince1970 * 1000 }

  // O Push como o iPhone manda no ready: dois exercícios, com 90 s e 60 s de descanso.
  func push(sids: Bool = false) -> [Entry] {
    [
      Entry(id: "0025", name: "Supino com barra", mode: "reps", restSec: 90, sets: [
        SetRow(w: 60, r: 8, done: false, warmup: false, sid: sids ? "s1" : nil),
        SetRow(w: 60, r: 8, done: false, warmup: false, sid: sids ? "s2" : nil),
      ]),
      Entry(id: "0047", name: "Supino inclinado com barra", mode: "reps", restSec: 60, sets: [
        SetRow(w: 45, r: 10, done: false, warmup: false, sid: sids ? "s3" : nil),
      ]),
    ]
  }

  var session: ReadySession { ReadySession(routineIds: ["r-push"], name: "Push", entries: push(sids: true), healthType: "strength_training") }

  // Um treino que o iPhone roda, com o sid em cada série.
  func workout(_ id: String, entries: [Entry]? = nil, rest: RestInfo? = nil, restAt: Double? = nil) -> ActiveWorkout {
    ActiveWorkout(id: id, name: "Push", unit: "kg", cur: 0, restSec: 90, rest: rest, entries: entries ?? push(sids: true),
                  start: ms(t0) - 60_000, healthType: "strength_training", restAt: restAt)
  }

  func snapshot(_ active: ActiveWorkout?, acked: [String]? = nil, discarded: [String]? = nil, healthGone: [String]? = nil,
                now phoneNow: Date? = nil) -> String {
    let snap = Snapshot(v: 1, unit: "kg", restSec: 90, active: active, ready: Ready(today: session, others: []),
                        settings: WatchSettings(health: true, restHaptics: true, lang: "pt-BR"),
                        healthGone: healthGone, discarded: discarded, acked: acked, now: ms(phoneNow ?? t0))
    return String(decoding: try! JSONEncoder().encode(snap), as: UTF8.self)
  }

  func context(_ json: String, at: Double? = nil, theme: String? = nil) -> WatchContext {
    WatchContext(snapshot: json, at: at, theme: theme)
  }

  // O treino começado no pulso, com a contagem já passada: o wid dele.
  func begun(_ store: WatchStore, at date: Date? = nil) -> String {
    store.start(session, now: date ?? t0)
    store.begin(now: date ?? t0)
    return store.state.workout?.id ?? ""
  }

  func outboxIDs(_ defaults: UserDefaults? = nil) -> [String] {
    guard let data = (defaults ?? self.defaults).data(forKey: WatchStore.outboxKey),
          let box = try? JSONDecoder().decode(Outbox.self, from: data) else { return [] }
    return box.items.map(\.id)
  }

  @Test func aSnapshotBecomesTheReadyAndTheWorkoutAndAnOlderOneIsDropped() {
    let theme = ThemeModel(store: ThemeStore(defaults: defaults))
    let store = make(theme: theme)
    #expect(!store.heardFromPhone)
    store.receive(context(snapshot(workout("w-1")), at: 100, theme: "copper"), live: false, now: t0)
    #expect(store.heardFromPhone)
    #expect(store.state.ready?.today?.name == "Push")
    #expect(store.state.workout?.id == "w-1")
    #expect(theme.theme == .copper)
    #expect(health.started.map { $0.id } == ["w-1"])
    // Um resumo mais velho (o contexto que chega depois da mensagem): largado, com o tema dele.
    store.receive(context(snapshot(nil), at: 99, theme: "cyan"), live: false, now: t0)
    #expect(store.state.workout?.id == "w-1")
    #expect(theme.theme == .copper)
    // Um tema que não existe não muda nada.
    store.receive(context(snapshot(workout("w-1")), at: 101, theme: "verde"), live: false, now: t0)
    #expect(theme.theme == .copper)
  }

  @Test func beginSendsTheStartWithTheWatchIdAndOpensTheHealthSession() throws {
    let store = make()
    store.start(session, now: t0)
    #expect(store.countdownStart == t0)
    #expect(health.prepared == ["strength_training"])
    #expect(store.state.workout == nil)
    store.begin(now: t0.addingTimeInterval(3))
    #expect(store.countdownStart == nil)
    let wid = try #require(store.state.workout?.id)
    #expect(wid.hasPrefix("watch-"))
    let start = try #require(phone.events("start").first)
    #expect(start["wid"] as? String == wid)
    #expect(start["routineIds"] as? [String] == ["r-push"])
    #expect(start["seq"] as? Int == 1)
    #expect(start["off"] as? Double == 0)
    #expect(start["at"] as? Double == ms(t0) + 3000)
    #expect(health.started.map { $0.id } == [wid])
    #expect(health.started.first?.type == "strength_training")
  }

  @Test func aTickSendsTheSetAndStartsTheRestAndStaysQueuedUntilAcked() throws {
    let store = make()
    let wid = begun(store)
    let t1 = t0.addingTimeInterval(40)
    store.tick(entry: 0, set: 0, side: nil, w: 62.5, r: 8, sec: nil, effort: nil, now: t1)
    let done = try #require(phone.events("setDone").first)
    #expect(done["wid"] as? String == wid)
    #expect(done["exId"] as? String == "0025")
    #expect(done["entryIdx"] as? Int == 0 && done["setIdx"] as? Int == 0)
    #expect(done["w"] as? Double == 62.5 && done["r"] as? Double == 8)
    #expect(done["sid"] as? String == "s1")
    #expect(done["restEnd"] as? Double == ms(t1) + 90_000)
    #expect(store.state.workout?.entries[0].sets[0].done == true)
    // O SessionCore.next: a próxima série do supino, com os 90 s dele.
    #expect(store.rest == WatchRest(endsAt: t1.addingTimeInterval(90), startedAt: t1, total: 90, entry: 0, set: 1))
    #expect(alerts.scheduled.last?.at == t1.addingTimeInterval(92))
    #expect(alerts.scheduled.last?.next == "Supino com barra")
    let id = try #require(done["id"] as? String)
    // Entregue (o got), mas na fila até o iPhone dizer que aplicou.
    phone.answer(got: [phone.events("start")[0]["id"] as! String])
    phone.answer(got: [id])
    #expect(outboxIDs().contains(id))
    var confirmed = workout(wid)
    confirmed.entries[0].sets[0].done = true
    confirmed.entries[0].sets[0].at = ms(t1)
    store.receive(context(snapshot(confirmed, acked: [id])), live: false, now: t1.addingTimeInterval(1))
    #expect(!outboxIDs().contains(id))
  }

  // Foco da revisão 1: um resumo velho não desfaz no Watch o que ele já fez.
  @Test func anOldSnapshotKeepsTheWristTickAndTheWorkoutStartedHere() throws {
    let store = make()
    let wid = begun(store)
    store.tick(entry: 0, set: 0, side: nil, w: 60, r: 8, sec: nil, effort: nil, now: t0.addingTimeInterval(30))
    // O iPhone ainda não ouviu o start: o resumo dele vem sem treino, e o daqui fica.
    store.receive(context(snapshot(nil)), live: false, now: t0.addingTimeInterval(31))
    #expect(store.state.workout?.id == wid)
    #expect(store.state.workout?.entries[0].sets[0].done == true)
    // O iPhone tem o treino, mas não a série ainda: a série marcada no pulso continua feita.
    let start = try #require(phone.events("start").first?["id"] as? String)
    store.receive(context(snapshot(workout(wid), acked: [start])), live: false, now: t0.addingTimeInterval(32))
    #expect(store.state.workout?.id == wid)
    #expect(store.state.workout?.entries[0].sets[0].done == true)
    #expect(store.state.workout?.entries[0].sets[0].w == 60)
  }

  // Foco da revisão 5: terminado no iPhone encerra aqui; descartado lá fecha o HealthKit sem gravar.
  @Test func finishedOnThePhoneEndsHereAndDiscardedThereEndsTheHealthSessionUnsaved() async {
    let store = make()
    store.receive(context(snapshot(workout("w-1"))), live: false, now: t0)
    store.receive(context(snapshot(nil)), live: false, now: t0.addingTimeInterval(600))
    #expect(store.state.workout == nil)
    #expect(store.summary?.endedOnPhone == true)
    await store.settled()
    #expect(health.ended.map { $0.save } == [true])
    #expect(store.summary?.calories == 300)

    store.dismissSummary()
    store.receive(context(snapshot(workout("w-2"))), live: false, now: t0.addingTimeInterval(700))
    store.receive(context(snapshot(nil, discarded: ["w-2"])), live: false, now: t0.addingTimeInterval(800))
    #expect(store.state.workout == nil)
    #expect(store.summary == nil)
    await store.settled()
    #expect(health.ended.map { $0.save } == [true, false])
  }

  // Foco da revisão 3: o app morto no meio do descanso volta no mesmo treino, descanso e fila.
  @Test func aNewStoreOnTheSameDefaultsComesBackToTheSameWorkoutRestAndQueue() throws {
    let first = make()
    let wid = begun(first)
    first.tick(entry: 0, set: 0, side: nil, w: 60, r: 8, sec: nil, effort: nil, now: t0.addingTimeInterval(5))
    let rest = try #require(first.rest)
    let queue = outboxIDs()
    #expect(queue.count == 2)

    let again = make()
    #expect(again.state.workout?.id == wid)
    #expect(again.state.workout?.entries[0].sets[0].done == true)
    let back = try #require(again.rest)
    #expect(abs(back.endsAt.timeIntervalSince(rest.endsAt)) < 0.001)
    #expect(abs(back.startedAt.timeIntervalSince(rest.startedAt)) < 0.001)
    #expect(outboxIDs() == queue)
    // A sessão ativa de novo: o que o iPhone não guardou vai outra vez, num lote, e depois o status.
    again.linkActivated(now: t0.addingTimeInterval(6))
    #expect(phone.messages.count == 4)
    #expect(phone.messages[2].count == 2)
  }

  @Test func unsentSetsCountsTheQueuedSetsWithoutReachAndAnAckClearsThem() throws {
    phone.reachable = false
    let store = make()
    let wid = begun(store)
    #expect(!store.reachable)
    store.tick(entry: 0, set: 0, side: nil, w: 60, r: 8, sec: nil, effort: nil, now: t0.addingTimeInterval(30))
    store.tick(entry: 0, set: 1, side: nil, w: 60, r: 8, sec: nil, effort: nil, now: t0.addingTimeInterval(150))
    #expect(store.unsentSets == 2)
    let ids = phone.events("setDone").compactMap { $0["id"] as? String }
    #expect(ids.count == 2)
    store.receive(context(snapshot(workout(wid), acked: ids)), live: false, now: t0.addingTimeInterval(160))
    #expect(store.unsentSets == 0)
  }

  // Foco da revisão 5: o treino apagado no iPhone sai do Saúde uma vez, só com o prefixo do HexGym.
  @Test func healthGoneDeletesTheHexGymCopiesOnceAndTellsThePhone() async throws {
    let store = make()
    let wid = begun(store)
    await store.finish(discard: false, now: t0.addingTimeInterval(1800))
    let gone = snapshot(nil, healthGone: ["hexgym-w-a", "opengym-w-b"])
    store.receive(context(gone), live: false, now: t0.addingTimeInterval(1900))
    await store.settled()
    #expect(health.deleted.count == 1)
    #expect(health.deleted.first?.ids == ["hexgym-w-a"])
    #expect(health.deleted.first?.keepTrying == ["hexgym-w-" + wid])
    let told = try #require(phone.events("healthDeleted").first)
    #expect(told["ids"] as? [String] == ["hexgym-w-a"])
    store.receive(context(gone), live: false, now: t0.addingTimeInterval(2000))
    await store.settled()
    #expect(health.deleted.count == 1)
    #expect(WatchStore.healthToDelete(["hexgym-w-a", "hexgym-w-a", "x", "hexgym-w-c"], done: ["hexgym-w-c"]) == ["hexgym-w-a"])
  }

  // Foco da revisão 2: o batimento do Watch vai na série marcada aqui e na que o iPhone marcou.
  @Test func aTickCarriesTheHeartRateAndAPhoneTickGetsASetHr() throws {
    let store = make()
    store.receive(context(snapshot(workout("w-1"))), live: false, now: t0)
    store.tick(entry: 0, set: 0, side: nil, w: 60, r: 8, sec: nil, effort: nil, now: t0.addingTimeInterval(60))
    let done = try #require(phone.events("setDone").first)
    #expect(done["hr"] as? [String: Double] == ["hr": 130, "hrMax": 141])
    // O iPhone marca a segunda série 60 s depois: o setHr dela sai com o batimento daqui, e o descanso
    // da primeira fecha ali, com o restHr dela.
    var ticked = workout("w-1")
    ticked.entries[0].sets[1].done = true
    ticked.entries[0].sets[1].at = ms(t0) + 120_000
    store.receive(context(snapshot(ticked)), live: false, now: t0.addingTimeInterval(125))
    let hrs = phone.events("setHr")
    let phoneSet = try #require(hrs.first { $0["setIdx"] as? Int == 1 })
    #expect(phoneSet["hr"] as? [String: Double] == ["hr": 130, "hrMax": 141])
    #expect(phoneSet["sid"] as? String == "s2")
    let restOfFirst = try #require(hrs.first { $0["setIdx"] as? Int == 0 })
    #expect(restOfFirst["restHr"] as? [String: Double] == ["hr": 130, "hrMax": 141])
  }

  // Foco da revisão 2: o descanso segue o mais novo dos dois.
  @Test func plusFifteenAndSkipSendTheRestAndOnlyANewerPhoneRestMovesIt() throws {
    let store = make()
    store.receive(context(snapshot(workout("w-1"))), live: false, now: t0)
    let t1 = t0.addingTimeInterval(30)
    store.tick(entry: 0, set: 0, side: nil, w: 60, r: 8, sec: nil, effort: nil, now: t1)
    store.adjustRest(by: 15, now: t1.addingTimeInterval(10))
    #expect(store.rest?.endsAt == t1.addingTimeInterval(105))
    #expect(store.rest?.startedAt == t1)
    let plus = try #require(phone.events("rest").last)
    #expect(plus["endsAt"] as? Double == ms(t1) + 105_000)
    #expect(plus["wid"] as? String == "w-1")
    #expect(store.state.restAt == ms(t1) + 10_000)
    // O iPhone mudou o descanso depois: o Watch segue.
    let newer = workout("w-1", rest: RestInfo(endsAt: ms(t1) + 200_000, total: 200), restAt: ms(t1) + 12_000)
    store.receive(context(snapshot(newer)), live: false, now: t1.addingTimeInterval(13))
    #expect(store.rest?.endsAt == t1.addingTimeInterval(200))
    // Um resumo com uma mudança mais velha que a última conhecida: nada muda.
    let older = workout("w-1", rest: RestInfo(endsAt: ms(t1) + 300_000, total: 300), restAt: ms(t1) + 11_000)
    store.receive(context(snapshot(older)), live: false, now: t1.addingTimeInterval(14))
    #expect(store.rest?.endsAt == t1.addingTimeInterval(200))
    // Pular: o descanso acaba aqui e o rest vai com o endsAt nulo.
    store.skipRest(now: t1.addingTimeInterval(20))
    #expect(store.rest == nil)
    let skip = try #require(phone.events("rest").last)
    #expect(skip["endsAt"] is NSNull)
    #expect(skip["at"] as? Double == ms(t1) + 20_000)
  }

  @Test func eventsGoByMessageWhenInReachAndByTransferOtherwiseOncePerId() throws {
    let store = make()
    _ = begun(store)
    let start = try #require(phone.events("start").first?["id"] as? String)
    phone.answer(got: [start])
    #expect(phone.transfers.isEmpty)
    // O got sem o id: vai por transferência.
    store.tick(entry: 0, set: 0, side: nil, w: 60, r: 8, sec: nil, effort: nil, now: t0.addingTimeInterval(30))
    phone.answer(got: [])
    let first = try #require(phone.events("setDone").first?["id"] as? String)
    #expect(phone.transfers.map { $0.id } == [first])
    // A mensagem falhou: vai por transferência. A série fecha o descanso da primeira, e o setHr dele
    // vai numa mensagem antes da série.
    store.tick(entry: 0, set: 1, side: nil, w: 60, r: 8, sec: nil, effort: nil, now: t0.addingTimeInterval(150))
    #expect(phone.messages.count == 4)
    phone.fail()
    phone.fail()
    let second = try #require(phone.events("setDone").last?["id"] as? String)
    let restHr = try #require(phone.events("setHr").first?["id"] as? String)
    #expect(phone.transfers.map { $0.id } == [first, restHr, second])
    // Sem alcance: tudo por transferência, e o que já vai por uma não vai de novo.
    phone.reachable = false
    store.reachabilityChanged(now: t0.addingTimeInterval(160))
    #expect(!store.reachable)
    store.tick(entry: 1, set: 0, side: nil, w: 45, r: 10, sec: nil, effort: nil, now: t0.addingTimeInterval(240))
    store.linkActivated(now: t0.addingTimeInterval(400))
    #expect(phone.messages.count == 4)
    let ids = phone.transfers.map { $0.id }
    #expect(ids.count == Set(ids).count)
    // As duas séries e o setHr de antes, o setHr e a série de agora, e o watchStatus.
    #expect(ids.count == 6)
    #expect(Set(phone.events.compactMap { $0["id"] as? String }).subtracting(ids) == [start])
  }

  // Foco da revisão 1: só um resumo que chegou por mensagem diz quanto os relógios estão longe.
  @Test func onlyAMessageMovesTheClockOffset() throws {
    let store = make()
    let threeHoursAgo = t0.addingTimeInterval(-3 * 3600)
    let late = snapshot(nil, now: threeHoursAgo)
    // O contexto da aplicação (na ativação ou no didReceiveApplicationContext): o off fica em 0.
    store.receive(context(late), live: false, now: t0)
    _ = begun(store)
    #expect(phone.events("start").first?["off"] as? Double == 0)
    // O mesmo resumo por mensagem: o off passa a ser as 3 horas.
    store.receive(context(late), live: true, now: t0.addingTimeInterval(1))
    store.tick(entry: 0, set: 0, side: nil, w: 60, r: 8, sec: nil, effort: nil, now: t0.addingTimeInterval(2))
    let done = try #require(phone.events("setDone").first)
    // O Double explícito: com o literal inteiro, o #expect comparava um Double com um Int.
    let threeHoursAndASecond: Double = (3 * 3600 + 1) * 1000
    #expect(done["off"] as? Double == threeHoursAndASecond)
  }
}
