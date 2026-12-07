// O Início do Watch sem tela (Task 6 do plano da fase 4, issue #247): o ReadyModel monta, do que o
// iPhone mandou (o ready do resumo) e de se algum resumo já chegou (heardFromPhone), tudo o que o
// Início mostra e o que o VoiceOver diz. A tela (ReadyView) só desenha.
//
// O que ele decide:
//   - antes do primeiro resumo, "Ainda sem rotinas" e "Abra o HexGym no iPhone para trazer as suas
//     rotinas."; com o iPhone já ouvido e nenhuma rotina, o mesmo título e "Monte uma rotina no HexGym
//     do iPhone e ela aparece aqui.";
//   - com o treino de hoje, o cartão com "Hoje", o nome e "6 exercícios" (o Plan.size do WatchCore, que
//     conta os exercícios com alguma série, como o TodayCard do openGym 1.4.6, HomeView.swift:116), o
//     botão "Começar", e embaixo "Outros treinos" com as outras rotinas;
//   - sem nada marcado para hoje, a lista vem primeiro, com o título "Treinos", e o cartão diz "Nada
//     marcado para hoje" depois dela;
//   - cada rotina da lista com o nome e "6 exercícios" ("1 exercício" no singular); sem exercício com
//     série, só o nome;
//   - a fala do cartão, que o botão "Começar" diz inteira: "Hoje: Push, 6 exercícios. Começar.".
// As rotinas vêm numa lista só, sem as pastas (escolha 16: o HexGym ainda não tem pastas de rotina).
//
// Escolha recomendada, com a delegação do Lipe de 03/11/2026: a escolha 3 do plano, e os textos dela.

import Foundation
import WatchCore

// Os textos do Início, lidos uma vez no idioma da tela. O catálogo do Watch tem o inglês (a chave) e o
// português do Brasil.
struct ReadyText: Equatable, Sendable {
  let today, start, otherWorkouts, workouts, nothingToday, noRoutines, openPhone, buildRoutine, oneExercise: String
  private let exercisesFormat, speechFormat, shortSpeechFormat: String
  private let locale: Locale

  init(locale: Locale) {
    self.locale = locale
    func text(_ key: String) -> String { WatchText.text(key, locale: locale) }
    today = text("Today")
    start = text("Start")
    otherWorkouts = text("Other workouts")
    workouts = text("Workouts")
    nothingToday = text("Nothing planned for today")
    noRoutines = text("No routines yet")
    openPhone = text("Open HexGym on your iPhone to bring your routines over.")
    buildRoutine = text("Build a routine in HexGym on your iPhone and it shows up here.")
    oneExercise = text("1 exercise")
    exercisesFormat = text("%lld exercises")
    speechFormat = text("Today: %1$@, %2$@. Start.")
    shortSpeechFormat = text("Today: %@. Start.")
  }

  // "1 exercício" e "6 exercícios"; nil sem exercício com série.
  func exercises(_ count: Int) -> String? {
    guard count > 0 else { return nil }
    return count == 1 ? oneExercise : String(format: exercisesFormat, locale: locale, count)
  }

  // "Hoje: Push, 6 exercícios. Começar.", ou "Hoje: Push. Começar." sem exercício com série.
  func todaySpeech(name: String, exercises: String?) -> String {
    guard let exercises else { return String(format: shortSpeechFormat, locale: locale, name) }
    return String(format: speechFormat, locale: locale, name, exercises)
  }
}

// O texto do catálogo do Watch num idioma: o inglês é a própria chave; o português vem do pt-BR.lproj
// do app, como o AppText do iPhone.
enum WatchText {
  static func text(_ key: String, locale: Locale) -> String {
    guard locale.language.languageCode == .portuguese else { return key }
    return portuguese.localizedString(forKey: key, value: key, table: nil)
  }

  private static let portuguese: Bundle =
    Bundle.main.path(forResource: "pt-BR", ofType: "lproj").flatMap(Bundle.init(path:)) ?? .main
}

struct ReadyModel: Equatable {
  // O que o Início mostra: o aviso de antes das rotinas, ou as rotinas.
  enum Layout: Equatable {
    case waiting(title: String, detail: String)
    case routines
  }

  // Uma rotina da lista: tocar começa ela.
  struct Row: Equatable, Identifiable {
    let id: Int
    let name: String
    let detail: String?
    let session: ReadySession
  }

  let layout: Layout
  // O treino de hoje, que o "Começar" começa; nil sem nada marcado para hoje.
  let today: ReadySession?
  // O cartão: "Hoje" em cima (só com o treino de hoje), o título ("Push" ou "Nada marcado para hoje")
  // e "6 exercícios".
  let cardEyebrow: String?
  let cardTitle: String
  let cardDetail: String?
  // O que o VoiceOver diz no "Começar", com o cartão junto; nil sem o treino de hoje.
  let cardSpeech: String?
  let startLabel: String
  // A lista vem antes do cartão quando não há nada para hoje.
  let listFirst: Bool
  let listTitle: String
  let rows: [Row]

  init(ready: Ready?, heardFromPhone: Bool, text: ReadyText) {
    let today = ready?.today
    let others = ready?.others ?? []
    startLabel = text.start
    if today == nil && others.isEmpty {
      layout = .waiting(title: text.noRoutines, detail: heardFromPhone ? text.buildRoutine : text.openPhone)
    } else {
      layout = .routines
    }
    self.today = today
    if let today {
      let exercises = text.exercises(Plan.size(today.entries).exercises)
      cardEyebrow = text.today
      cardTitle = today.name
      cardDetail = exercises
      cardSpeech = text.todaySpeech(name: today.name, exercises: exercises)
      listFirst = false
      listTitle = text.otherWorkouts
    } else {
      cardEyebrow = nil
      cardTitle = text.nothingToday
      cardDetail = nil
      cardSpeech = nil
      listFirst = true
      listTitle = text.workouts
    }
    rows = others.enumerated().map { index, session in
      Row(id: index, name: session.name, detail: text.exercises(Plan.size(session.entries).exercises), session: session)
    }
  }
}
