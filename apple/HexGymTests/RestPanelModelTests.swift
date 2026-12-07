// Os testes do descanso sem tela (Task 9 do plano da fase 3, issue #138), os cinco do passo 1 de lá: o que
// falta antes, no e depois do endsAt; o tempo e a fala nos dois idiomas; o "Agora: ..." com um superset; o
// título e o corpo do aviso, com o "Trocar de lado" na pausa de trocar de lado (o kind switch, primeiro
// achado da issue); e o SessionEffects, com o motor de verdade e um aviso falso, que agenda o aviso com
// esse texto e, num "+15 s", agenda de novo no endsAt novo.
//
// O alvo roda dentro do app (TEST_HOST) e lê os textos do catálogo do app.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs) xcodebuild -project apple/HexGym.xcodeproj -scheme HexGym \
//     -destination id=<udid> -derivedDataPath apple/DerivedData -parallel-testing-enabled NO \
//     -only-testing:HexGymTests/RestPanelModelTests test

import Foundation
import HexEngine
import HexStore
import Testing
@testable import HexGym

@Suite @MainActor struct RestPanelModelTests {
  let portuguese = RestText(locale: Locale(identifier: "pt-BR"))
  let english = RestText(locale: Locale(identifier: "en"))
  static let endsAt = Date(timeIntervalSince1970: 1_794_225_210)

  // O descanso como o motor manda, em JSON.
  static func rest(endsAt: Date = endsAt, total: Int = 90, kind: String = "rest") -> String {
    let ms = Int((endsAt.timeIntervalSince1970 * 1000).rounded())
    return #"{"endsAt":\#(ms),"total":\#(total),"forIdx":0,"forSet":0,"kind":"\#(kind)","remaining":0}"#
  }

  // Um treino com o descanso e as entradas dadas; as séries e as entradas são as do WorkoutScreenModelTests.
  static func workout(rest: String? = rest(), next: String = #"{"entry":0,"set":1}"#, entries: [String]) throws -> ActiveWorkout {
    let text = #"""
      {"id":"w","name":"Push","start":1794224040000,"unit":"kg","effort":"none","cur":0,"done":1,"total":3,
       "rest":\#(rest ?? "null"),"next":\#(next),"entries":[\#(entries.joined(separator: ","))]}
      """#
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .millisecondsSince1970
    return try decoder.decode(ActiveWorkout.self, from: Data(text.utf8))
  }

  func decoded(_ json: String) throws -> ActiveWorkout.Rest {
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .millisecondsSince1970
    return try decoder.decode(ActiveWorkout.Rest.self, from: Data(json.utf8))
  }

  func panel(total: Int = 90, kind: String = "rest", _ text: RestText? = nil) throws -> RestPanelModel {
    RestPanelModel(rest: try decoded(Self.rest(total: total, kind: kind)), upNext: nil, text: text ?? portuguese)
  }

  @Test func theRemainingCountsFromEndsAtAndNeverGoesBelowZero() throws {
    let rest = try panel()
    let endsAt = Self.endsAt
    #expect(rest.remaining(at: endsAt.addingTimeInterval(-75)) == 75)
    // Arredondado, como o openGym e o motor contam: 74,6 s é 75, e 74,4 s é 74.
    #expect(rest.remaining(at: endsAt.addingTimeInterval(-74.6)) == 75)
    #expect(rest.remaining(at: endsAt.addingTimeInterval(-74.4)) == 74)
    #expect(rest.remaining(at: endsAt) == 0)
    #expect(rest.remaining(at: endsAt.addingTimeInterval(30)) == 0)
    // Enquanto conta, "Descanso" e "Pular"; no 0 e depois, "Descanso acabou" e "Próxima série", até a próxima
    // série ou o "Pular".
    #expect(!rest.isOver(at: endsAt.addingTimeInterval(-1)))
    #expect(rest.title(at: endsAt.addingTimeInterval(-1)) == "Descanso"); #expect(rest.skipLabel(at: endsAt.addingTimeInterval(-1)) == "Pular")
    #expect(rest.isOver(at: endsAt)); #expect(rest.isOver(at: endsAt.addingTimeInterval(600)))
    #expect(rest.title(at: endsAt) == "Descanso acabou"); #expect(rest.skipLabel(at: endsAt) == "Próxima série")
    #expect(try panel(english).title(at: endsAt) == "Rest’s over"); #expect(try panel(english).skipLabel(at: endsAt) == "Next set")
    // Os tiques de 1 s começam antes do descanso e caem logo depois de cada troca do número: entre um tique
    // e o seguinte, o número não muda.
    #expect(rest.tickStart < endsAt.addingTimeInterval(-90))
    for tick in 1...95 {
      let at = rest.tickStart.addingTimeInterval(Double(tick))
      #expect(rest.remaining(at: at) == rest.remaining(at: at.addingTimeInterval(0.9)), "tique \(tick)")
    }
  }

  @Test func theTimeAndTheSpeechInBothLanguages() throws {
    let endsAt = Self.endsAt
    let rest = try panel()
    #expect(rest.time(at: endsAt.addingTimeInterval(-75)) == "1:15")
    #expect(rest.time(at: endsAt.addingTimeInterval(-5)) == "0:05")
    #expect(rest.time(at: endsAt) == "0:00")
    #expect(try panel(total: 4000).time(at: endsAt.addingTimeInterval(-3725)) == "1:02:05")
    #expect(rest.spoken(at: endsAt.addingTimeInterval(-75)) == "1 minuto e 15 segundos de descanso")
    #expect(try panel(english).spoken(at: endsAt.addingTimeInterval(-75)) == "1 minute, 15 seconds of rest")
    // O 0 no plural, em português.
    #expect(rest.spoken(at: endsAt) == "0 segundos de descanso")
    // A pausa de trocar de lado.
    let switching = try panel(total: 10, kind: "switch")
    #expect(switching.spoken(at: endsAt.addingTimeInterval(-10)) == "10 segundos para trocar de lado")
    #expect(try panel(total: 10, kind: "switch", english).spoken(at: endsAt.addingTimeInterval(-10)) == "10 seconds to switch sides")
  }

  @Test func upNextFollowsTheSupersetAndThePanel() throws {
    typealias S = WorkoutScreenModelTests
    let pair = [S.set(0, done: true), S.set(1)]
    // A primeira volta do superset acabou, e o descanso vem antes da segunda: a próxima é a rosca, a primeira
    // do grupo, como o motor diz.
    let superset = try Self.workout(next: #"{"entry":1,"set":1}"#, entries: [
      S.entry(0, sets: [S.set(0, done: true), S.set(1, done: true), S.set(2)]),
      S.entry(1, name: "rosca bíceps com halteres", sg: "g1", letter: "A", sets: pair),
      S.entry(2, name: "supino inclinado com barra", sg: "g1", letter: "A", sets: pair),
    ])
    let language = Locale(identifier: "pt-BR")
    #expect(RestPanelModel.upNext(superset, ref: nil, text: portuguese, language: language) == "Agora: Rosca bíceps com halteres, série 2 de 2")
    #expect(RestPanelModel.upNext(superset, ref: nil, text: english, language: language) == "Up next: Rosca bíceps com halteres, set 2 of 2")
    // A série do painel, quando a pessoa tocou noutra linha.
    let model = try #require(RestPanelModel(workout: superset, ref: WorkoutRef(entry: 0, set: 2), now: Self.endsAt.addingTimeInterval(-30),
                                            text: portuguese, language: language))
    #expect(model.upNext == "Agora: Supino com barra, série 3 de 3")
    // Uma série que não existe mais volta para a next.
    #expect(RestPanelModel.upNext(superset, ref: WorkoutRef(entry: 9, set: 0), text: portuguese, language: language)
            == "Agora: Rosca bíceps com halteres, série 2 de 2")
    // O aquecimento conta à parte, e a série com tempo por lado conta os pares, com o lado.
    let warm = try Self.workout(next: #"{"entry":0,"set":0}"#, entries: [S.entry(0, sets: [S.set(0, warmup: true), S.set(1), S.set(2)])])
    #expect(RestPanelModel.upNext(warm, ref: nil, text: portuguese, language: language) == "Agora: Supino com barra, aquecimento 1")
    #expect(RestPanelModel.upNext(warm, ref: nil, text: english, language: language) == "Up next: Supino com barra, warm-up 1")
    let sides = try Self.workout(next: #"{"entry":0,"set":1}"#, entries: [S.entry(0, name: "prancha lateral", mode: "time", sets: [
      S.set(0, sec: "30", done: true, side: "L", line: "0:30"), S.set(1, sec: "30", side: "R", line: "0:30"),
      S.set(2, sec: "30", side: "L", line: "0:30"), S.set(3, sec: "30", side: "R", line: "0:30")])])
    #expect(RestPanelModel.upNext(sides, ref: nil, text: portuguese, language: language) == "Agora: Prancha lateral, série 1 de 2 (Direita)")
    #expect(RestPanelModel.upNext(sides, ref: nil, text: english, language: language) == "Up next: Prancha lateral, set 1 of 2 (Right)")
    // Sem série por fazer, nada.
    let none = try Self.workout(next: "null", entries: [S.entry(0, sets: [S.set(0, done: true)])])
    #expect(RestPanelModel.upNext(none, ref: nil, text: portuguese, language: language) == nil)
    // Sem descanso, nenhum painel.
    #expect(RestPanelModel(workout: try Self.workout(rest: nil, entries: [S.entry(0, sets: pair)]), now: Self.endsAt, text: portuguese) == nil)
  }

  @Test func theAlertSaysRestsOverOrSwitchSidesWithTheNextSet() throws {   // o kind switch, primeiro achado da issue
    typealias S = WorkoutScreenModelTests
    let language = Locale(identifier: "pt-BR")
    let entries = [S.entry(0, sets: [S.set(0, done: true), S.set(1), S.set(2)])]
    let before = Self.endsAt.addingTimeInterval(-30)
    let rest = try #require(RestPanelModel(workout: try Self.workout(entries: entries), now: before, text: portuguese, language: language))
    #expect(rest.alertTitle == "Descanso acabou"); #expect(rest.alertBody == "Agora: Supino com barra, série 2 de 3.")
    let restEN = try #require(RestPanelModel(workout: try Self.workout(entries: entries), now: before, text: english, language: language))
    #expect(restEN.alertTitle == "Rest’s over"); #expect(restEN.alertBody == "Up next: Supino com barra, set 2 of 3.")
    // Na pausa de trocar de lado: o título do aviso e o do painel são "Trocar de lado", e o tempo conta.
    let switchRest = Self.rest(total: 10, kind: "switch")
    let switching = try #require(RestPanelModel(workout: try Self.workout(rest: switchRest, entries: entries),
                                                now: Self.endsAt.addingTimeInterval(-4), text: portuguese, language: language))
    #expect(switching.isSwitch); #expect(switching.alertTitle == "Trocar de lado"); #expect(switching.title(at: Self.endsAt.addingTimeInterval(-4)) == "Trocar de lado")
    #expect(switching.remaining(at: Self.endsAt.addingTimeInterval(-4)) == 4); #expect(switching.skipLabel(at: Self.endsAt.addingTimeInterval(-4)) == "Pular")
    let switchingEN = try #require(RestPanelModel(workout: try Self.workout(rest: switchRest, entries: entries),
                                                  now: Self.endsAt.addingTimeInterval(-4), text: english, language: language))
    #expect(switchingEN.alertTitle == "Switch sides"); #expect(switchingEN.alertBody == "Up next: Supino com barra, set 2 of 3.")
    // O título pelo kind, o mesmo que o SessionEffects usa.
    #expect(RestPanelModel.alertTitle(kind: "switch", text: portuguese) == "Trocar de lado")
    #expect(RestPanelModel.alertTitle(kind: "rest", text: portuguese) == "Descanso acabou")
    #expect(SessionEffects(alerts: SilentRestAlerts(), activity: SilentWorkoutActivity(), text: portuguese).alertTitle(kind: "switch") == "Trocar de lado")
    // A pausa de trocar de lado que acabou some, como no openGym; o descanso comum acabado fica.
    #expect(RestPanelModel(workout: try Self.workout(rest: switchRest, entries: entries), now: Self.endsAt, text: portuguese) == nil)
    #expect(RestPanelModel(workout: try Self.workout(entries: entries), now: Self.endsAt.addingTimeInterval(60), text: portuguese) != nil)
    // Sem série por fazer, o aviso vai sem corpo.
    let none = try #require(RestPanelModel(workout: try Self.workout(next: "null", entries: [S.entry(0, sets: [S.set(0, done: true)])]),
                                           now: before, text: portuguese))
    #expect(none.alertBody == "")
  }

  @Test func sessionEffectsScheduleTheAlertWithThisTextAndAgainOnAdjust() async throws {
    // O motor de verdade com o descanso: 75 s pela frente, e a rosca, a primeira do superset, depois.
    let folder = try TemporaryFolder()
    try FixtureLoader.document(named: "descanso").write(to: folder.url.appending(path: "state.json"))
    let model = AppModel(engine: HexEngine(language: "pt-BR"), store: DocumentStore(directory: folder.url))
    await model.start()
    let alerts = RecordedAlerts()
    let effects = SessionEffects(alerts: alerts, activity: SilentWorkoutActivity(), text: portuguese)
    let workout = try #require(try await model.engine.activeWorkout())
    let rest = try #require(workout.rest)
    // Ao abrir o app, o aviso é agendado no endsAt gravado, com o texto do descanso.
    await effects.resume(workout, now: .now)
    #expect(alerts.calls == [.schedule(at: rest.endsAt, title: "Descanso acabou", body: "Agora: Rosca bíceps com halteres, série 2 de 2.")])

    // "+15 s": o aviso é agendado de novo, 15 s depois, com o mesmo texto.
    let more = try await model.perform(SessionAction.adjustRest(by: 15))
    let after = try await model.engine.activeWorkout()
    await effects.run(more.effects, workout: after, now: .now, live: { nil }, play: { _ in })
    #expect(alerts.calls.last == .schedule(at: rest.endsAt.addingTimeInterval(15), title: "Descanso acabou",
                                           body: "Agora: Rosca bíceps com halteres, série 2 de 2."))
    #expect(after?.rest?.endsAt == rest.endsAt.addingTimeInterval(15))

    // "−15 s": o aviso volta para o endsAt de antes (pedido do QA da rodada 1).
    let less = try await model.perform(SessionAction.adjustRest(by: -15))
    await effects.run(less.effects, workout: try await model.engine.activeWorkout(), now: .now, live: { nil }, play: { _ in })
    #expect(alerts.calls.last == .schedule(at: rest.endsAt, title: "Descanso acabou", body: "Agora: Rosca bíceps com halteres, série 2 de 2."))
    // E o "−15 s" que passa do fim acaba o descanso e cancela o aviso.
    var steps = 0
    while try await model.engine.activeWorkout()?.rest != nil, steps < 10 {
      let out = try await model.perform(SessionAction.adjustRest(by: -15))
      await effects.run(out.effects, workout: try await model.engine.activeWorkout(), now: .now, live: { nil }, play: { _ in })
      steps += 1
    }
    #expect(try await model.engine.activeWorkout()?.rest == nil as ActiveWorkout.Rest?)
    #expect(alerts.calls.last == .cancel)
    #expect(steps >= 5 && steps <= 6)

    // A volta do superset acaba, e o descanso novo avisa a série seguinte, a do desenvolvimento.
    for _ in 0..<2 {
      let next = try #require(try await model.engine.activeWorkout()?.next)
      let marked = try await model.perform(SessionAction.markSet(entry: next.entry, set: next.set, done: true))
      await effects.run(marked.effects, workout: try await model.engine.activeWorkout(), now: .now, live: { nil }, play: { _ in })
    }
    let fresh = try #require(try await model.engine.activeWorkout()?.rest)
    #expect(fresh.total == 90)
    #expect(alerts.calls.last == .schedule(at: fresh.endsAt, title: "Descanso acabou",
                                           body: "Agora: Desenvolvimento militar em pé com barra, série 1 de 3."))

    // "Pular" cancela.
    let skip = try await model.perform(SessionAction.skipRest)
    await effects.run(skip.effects, workout: try await model.engine.activeWorkout(), now: .now, live: { nil }, play: { _ in })
    #expect(alerts.calls.last == .cancel)
  }
}
