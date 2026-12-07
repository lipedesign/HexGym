// Os testes do Início do Watch sem tela (Task 6 do plano da fase 4, issue #247): os textos e as
// decisões do ReadyModel com o treino de hoje, sem nada hoje e antes do primeiro resumo; o singular e o
// plural dos exercícios nos dois idiomas do catálogo; e a fala do cartão. As rotinas vêm dos estados
// preparados (WatchFixtures), como o iPhone manda.

import Foundation
import Testing
import WatchCore
@testable import HexGymWatch

@Suite @MainActor struct ReadyModelTests {
  let portuguese = ReadyText(locale: Locale(identifier: "pt-BR"))
  let english = ReadyText(locale: Locale(identifier: "en"))

  private func ready(_ fixture: String) throws -> Ready {
    try #require(WatchFixtures.store(named: fixture)?.state.ready, "o ready de \(fixture)")
  }

  @Test func theTextsWithTodayWithNothingTodayAndBeforeTheFirstSnapshot() throws {
    // O treino de hoje: o cartão com "Hoje", o Push e os 6 exercícios, o "Começar" e as outras rotinas.
    let today = ReadyModel(ready: try ready("pronto"), heardFromPhone: true, text: portuguese)
    #expect(today.layout == .routines)
    #expect(today.today?.name == "Push")
    #expect(today.cardEyebrow == "Hoje")
    #expect(today.cardTitle == "Push")
    #expect(today.cardDetail == "6 exercícios")
    #expect(today.startLabel == "Começar")
    #expect(!today.listFirst)
    #expect(today.listTitle == "Outros treinos")
    #expect(today.rows.map(\.name) == ["Pull", "Legs", "Core e braços"])
    #expect(today.rows.map(\.detail) == ["3 exercícios", "3 exercícios", "2 exercícios"])

    // Sem nada marcado para hoje: a lista primeiro, com todas as rotinas, e o cartão sem botão.
    let nothing = ReadyModel(ready: try ready("nada-hoje"), heardFromPhone: true, text: portuguese)
    #expect(nothing.layout == .routines)
    #expect(nothing.today == nil)
    #expect(nothing.cardEyebrow == nil)
    #expect(nothing.cardTitle == "Nada marcado para hoje")
    #expect(nothing.cardDetail == nil)
    #expect(nothing.cardSpeech == nil)
    #expect(nothing.listFirst)
    #expect(nothing.listTitle == "Treinos")
    #expect(nothing.rows.map(\.name) == ["Push", "Pull", "Legs", "Core e braços"])

    // Antes do primeiro resumo: o aviso para abrir o HexGym no iPhone, sem cartão nem lista.
    let first = ReadyModel(ready: nil, heardFromPhone: false, text: portuguese)
    #expect(first.layout == .waiting(title: "Ainda sem rotinas", detail: "Abra o HexGym no iPhone para trazer as suas rotinas."))
    #expect(first.today == nil && first.rows.isEmpty)
    #expect(ReadyModel(ready: nil, heardFromPhone: false, text: english).layout
            == .waiting(title: "No routines yet", detail: "Open HexGym on your iPhone to bring your routines over."))

    // O iPhone já mandou, sem rotina nenhuma: o que fazer muda.
    let empty = ReadyModel(ready: Ready(today: nil, others: []), heardFromPhone: true, text: portuguese)
    #expect(empty.layout == .waiting(title: "Ainda sem rotinas", detail: "Monte uma rotina no HexGym do iPhone e ela aparece aqui."))

    // Em inglês, os mesmos lugares.
    let inEnglish = ReadyModel(ready: try ready("pronto"), heardFromPhone: true, text: english)
    #expect(inEnglish.cardEyebrow == "Today" && inEnglish.cardDetail == "6 exercises" && inEnglish.startLabel == "Start")
    #expect(inEnglish.listTitle == "Other workouts")
    #expect(ReadyModel(ready: try ready("nada-hoje"), heardFromPhone: true, text: english).cardTitle == "Nothing planned for today")
  }

  @Test func theExercisesAreSingularOrPluralInBothLanguages() {
    #expect(portuguese.exercises(1) == "1 exercício")
    #expect(portuguese.exercises(2) == "2 exercícios")
    #expect(portuguese.exercises(6) == "6 exercícios")
    #expect(english.exercises(1) == "1 exercise")
    #expect(english.exercises(6) == "6 exercises")
    // Sem exercício com série, nada: a linha fica só com o nome.
    #expect(portuguese.exercises(0) == nil)

    // Na lista: uma rotina com um exercício, e outra com um exercício sem série, que não conta.
    let one = ReadySession(routineIds: ["r-um"], name: "Só supino", entries: [
      Entry(id: "0025", name: "Supino com barra", mode: "reps", sets: [SetRow(w: 60, r: 8, done: false, warmup: false)]),
      Entry(id: "0047", name: "Supino inclinado com barra", mode: "reps", sets: []),
    ])
    let model = ReadyModel(ready: Ready(today: nil, others: [one]), heardFromPhone: true, text: portuguese)
    #expect(model.rows.map(\.detail) == ["1 exercício"])
    #expect(ReadyModel(ready: Ready(today: nil, others: [one]), heardFromPhone: true, text: english).rows.map(\.detail) == ["1 exercise"])
  }

  @Test func theCardSaysItAllOnStart() throws {
    let today = ReadyModel(ready: try ready("pronto"), heardFromPhone: true, text: portuguese)
    #expect(today.cardSpeech == "Hoje: Push, 6 exercícios. Começar.")
    #expect(ReadyModel(ready: try ready("pronto"), heardFromPhone: true, text: english).cardSpeech
            == "Today: Push, 6 exercises. Start.")
    // Sem exercício com série, só o nome.
    #expect(portuguese.todaySpeech(name: "Push", exercises: nil) == "Hoje: Push. Começar.")
    #expect(english.todaySpeech(name: "Push", exercises: nil) == "Today: Push. Start.")
  }
}
