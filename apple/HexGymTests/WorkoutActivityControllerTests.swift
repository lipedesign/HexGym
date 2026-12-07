// Os testes da Live Activity no app (Task 13 do plano da fase 3, issue #142). Os dois do passo 1, com o
// ActivityKit atrás de um protocolo falso (LiveActivitySystem): o start de um treino novo encerra a Live
// Activity de outro treino, e o update sem Live Activity não faz nada. O terceiro é o conteúdo que o
// LiveContent monta do modelo do motor, com o motor de verdade: o exId e o restAfter de cada série, o
// lugar da série para a ilha compacta, o aviso do descanso que conta e o de depois de cada série, nos dois
// idiomas do app.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs) xcodebuild -project apple/HexGym.xcodeproj -scheme HexGym \
//     -destination id=<udid> -derivedDataPath apple/DerivedData -parallel-testing-enabled NO \
//     -only-testing:HexGymTests/WorkoutActivityControllerTests test

import Foundation
import HexDesign
import HexEngine
import HexLive
import HexStore
import Testing
@testable import HexGym

@Suite @MainActor struct WorkoutActivityControllerTests {
  static let start = Date(timeIntervalSince1970: 1_794_224_040)

  static func content(_ name: String = "Push", resting: Bool = false) -> WorkoutActivityContent {
    let cur = WorkoutActivityContent.Ahead(entry: 0, set: 1, exId: "0025", exercise: "Supino Com Barra", setLine: "Série 2 de 3 · 60 kg × 8",
                                           place: "2/3", restAfter: 90, alertBody: nil)
    return WorkoutActivityContent(name: name, cur: cur, done: 1, total: 13, restEndsAt: resting ? start.addingTimeInterval(600) : nil,
                                  restTotal: resting ? 90 : nil, alertTitle: "Descanso acabou", alertBody: nil, ahead: [])
  }

  @Test func startingANewWorkoutEndsTheActivityOfAnotherOne() async throws {
    let system = FakeActivities()
    let old = system.add(workoutID: "w-ontem", theme: "ultraviolet")
    let controller = WorkoutActivityController(system: system, theme: { .ultraviolet })
    // A de outro treino sai, e a deste é pedida, com o conteúdo, o tema e o staleDate no fim do descanso.
    let resting = Self.content(resting: true)
    await controller.start(resting, workoutID: "w-hoje", start: Self.start)
    #expect(old.log == [.end])
    #expect(system.requests.count == 1)
    let mine = try #require(system.live.first)
    #expect(system.live.count == 1)
    #expect(mine.tags == LiveActivityTags(workoutID: "w-hoje", start: Self.start, theme: "ultraviolet"))
    #expect(mine.log == [.request(resting, stale: resting.restEndsAt)])
    // O update vai para a deste treino.
    let next = Self.content("Push 2")
    await controller.update(next)
    #expect(mine.log.last == .update(next, stale: nil))

    // O app aberto de novo: o controlador novo fica com a Live Activity que está na tela, e o start do
    // mesmo treino a atualiza, sem pedir outra.
    let reopened = WorkoutActivityController(system: system, theme: { .ultraviolet })
    await reopened.start(next, workoutID: "w-hoje", start: Self.start)
    #expect(system.requests.count == 1); #expect(mine.log.last == .update(next, stale: nil))
    // Com o tema trocado, a do tema de antes sai, e uma nova é pedida no tema novo.
    let copper = WorkoutActivityController(system: system, theme: { .copper })
    await copper.start(next, workoutID: "w-hoje", start: Self.start)
    #expect(mine.log.last == .end); #expect(system.requests.count == 2)
    #expect(system.live.map(\.tags.theme) == ["copper"])
    // O fim encerra todas, na hora.
    await copper.end()
    #expect(system.live.isEmpty)

    // Com as Live Activities desligadas, o start não pede nada, e o treino segue.
    let off = FakeActivities(enabled: false)
    let silent = WorkoutActivityController(system: off, theme: { .ultraviolet })
    await silent.start(resting, workoutID: "w-hoje", start: Self.start)
    await silent.update(next)
    #expect(off.requests.isEmpty)
  }

  @Test func updateWithoutAnActivityDoesNothing() async throws {
    let system = FakeActivities()
    let controller = WorkoutActivityController(system: system, theme: { .ultraviolet })
    await controller.update(Self.content())
    #expect(system.requests.isEmpty); #expect(system.live.isEmpty)
    // Nem depois de um end, nem quando o sistema recusou o pedido.
    await controller.end()
    system.refuses = true
    await controller.start(Self.content(), workoutID: "w-hoje", start: Self.start)
    await controller.update(Self.content("Push 2"))
    #expect(system.requests.count == 1); #expect(system.live.isEmpty)
  }

  // O conteúdo do motor de verdade, no documento com o descanso: 75 s pela frente, e a rosca (a série 2 de
  // 2 do superset) depois. Cada série leva o exId e o restAfter do motor, o lugar dela no exercício e o
  // aviso que nomeia a seguinte; o descanso que conta leva o aviso que nomeia a rosca, o mesmo que o
  // SessionEffects agenda.
  @Test func theContentCarriesTheEngineSetsWithThePlacesAndTheAlerts() async throws {
    let folder = try TemporaryFolder()
    try FixtureLoader.document(named: "descanso").write(to: folder.url.appending(path: "state.json"))
    let model = AppModel(engine: HexEngine(language: "pt-BR"), store: DocumentStore(directory: folder.url))
    await model.start()
    let live = try #require(try await model.engine.liveActivity())
    let workout = try #require(try await model.engine.activeWorkout())
    let portuguese = RestText(locale: Locale(identifier: "pt-BR"))
    let content = LiveContent.make(live, workout: workout, text: portuguese)

    #expect(content.name == live.name); #expect(content.done == live.done); #expect(content.total == live.total)
    #expect(content.restEndsAt == live.restEndsAt); #expect(content.restTotal == live.restTotal)
    #expect(content.restEndsAt == workout.rest?.endsAt)
    let items = try #require(content.cur.map { [$0] + content.ahead })
    let engine = try #require(live.cur.map { [$0] + live.ahead })
    #expect(items.count == engine.count); #expect(content.ahead.count >= 2)
    #expect(items.map(\.exId) == engine.map(\.exId)); #expect(items.map(\.restAfter) == engine.map(\.restAfter))
    #expect(items.map(\.exercise) == engine.map(\.exercise)); #expect(items.map(\.setLine) == engine.map(\.setLine))
    #expect(items.map(\.entry) == engine.map(\.entry)); #expect(items.map(\.set) == engine.map(\.set))
    // O cur é a rosca, a série 2 de 2, e o aviso do descanso que conta nomeia ela.
    let cur = try #require(content.cur)
    #expect(cur.place == "2/2")
    #expect(content.alertTitle == "Descanso acabou")
    #expect(content.alertBody == "Agora: Rosca bíceps com halteres, série 2 de 2.")
    #expect(content.alertBody == SessionEffects(alerts: SilentRestAlerts(), activity: SilentWorkoutActivity(), text: portuguese).alertBody(workout))
    // Cada série avisa a seguinte da lista, e a última vai sem corpo.
    for (index, item) in items.enumerated() {
      if index + 1 < items.count {
        let next = items[index + 1]
        let body = try #require(item.alertBody)
        #expect(body.hasPrefix("Agora: ")); #expect(body.hasSuffix("."))
        #expect(body.lowercased().contains(next.exercise.lowercased()))
        if let number = next.place.split(separator: "/").first { #expect(body.contains("série \(number) de")) }
      } else {
        #expect(item.alertBody == nil)
      }
      #expect(!item.place.isEmpty)
    }
    // O mesmo conteúdo em inglês: os textos do app mudam, e os do motor ficam.
    let english = LiveContent.make(live, workout: workout, text: RestText(locale: Locale(identifier: "en")))
    #expect(english.alertTitle == "Rest’s over"); #expect(english.alertBody == "Up next: Rosca bíceps com halteres, set 2 of 2.")
    #expect(english.cur?.setLine == cur.setLine)

    // O aquecimento é "A1" na ilha, e "W1" em inglês.
    typealias S = WorkoutScreenModelTests
    let warm = try RestPanelModelTests.workout(next: #"{"entry":0,"set":0}"#, entries: [
      S.entry(0, sets: [S.set(0, warmup: true, line: "40 kg × 5"), S.set(1), S.set(2)]),
    ])
    let item = try Self.item(entry: 0, set: 0)
    #expect(LiveContent.place(item, in: warm, text: portuguese) == "A1")
    #expect(LiveContent.place(item, in: warm, text: RestText(locale: Locale(identifier: "en"))) == "W1")
    #expect(LiveContent.place(try Self.item(entry: 0, set: 2), in: warm, text: portuguese) == "2/2")
    #expect(LiveContent.place(item, in: nil, text: portuguese) == "")
    #expect(LiveContent.place(try Self.item(entry: 3, set: 0), in: warm, text: portuguese) == "")
  }

  // Uma série da Live Activity como o motor manda, em JSON.
  static func item(entry: Int, set: Int) throws -> LiveActivityModel.Item {
    let json = #"{"entry":\#(entry),"set":\#(set),"exId":"e0","exercise":"Supino Com Barra","setLine":"Série 1 de 2 · 60 kg × 8","restAfter":60}"#
    return try JSONDecoder().decode(LiveActivityModel.Item.self, from: Data(json.utf8))
  }
}

// O ActivityKit falso: guarda as Live Activities que estão na tela e os pedidos.
@MainActor final class FakeActivities: LiveActivitySystem {
  let enabled: Bool
  var refuses = false
  private(set) var live: [FakeActivity] = []
  private(set) var requests: [LiveActivityTags] = []

  init(enabled: Bool = true) {
    self.enabled = enabled
  }

  @discardableResult func add(workoutID: String, theme: String) -> FakeActivity {
    let activity = FakeActivity(tags: LiveActivityTags(workoutID: workoutID, start: .distantPast, theme: theme), system: self)
    live.append(activity)
    return activity
  }

  func running() -> [any LiveActivityHandle] { live }

  func request(_ tags: LiveActivityTags, content: WorkoutActivityContent, staleDate: Date?) throws -> any LiveActivityHandle {
    requests.append(tags)
    if refuses { throw Refused() }
    let activity = FakeActivity(tags: tags, system: self)
    activity.log.append(.request(content, stale: staleDate))
    live.append(activity)
    return activity
  }

  func remove(_ activity: FakeActivity) {
    live.removeAll { $0 === activity }
  }

  struct Refused: Error {}
}

@MainActor final class FakeActivity: LiveActivityHandle {
  enum Call: Equatable { case request(WorkoutActivityContent, stale: Date?), update(WorkoutActivityContent, stale: Date?), end }
  let tags: LiveActivityTags
  var log: [Call] = []
  private weak var system: FakeActivities?

  init(tags: LiveActivityTags, system: FakeActivities) {
    self.tags = tags
    self.system = system
  }

  func update(_ content: WorkoutActivityContent, staleDate: Date?) async { log.append(.update(content, stale: staleDate)) }

  func end() async {
    log.append(.end)
    system?.remove(self)
  }
}
