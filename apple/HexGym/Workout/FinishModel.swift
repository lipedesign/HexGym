// O fim do treino sem tela (Task 11 do plano da fase 3, issue #140, escolha 9). O FinishModel decide o que o
// "Terminar" faz e monta, do resumo do motor (o FinishSummary, o result do finish da Task 3), tudo o que o
// resumo mostra e o que o VoiceOver diz. A tela não calcula nada no body.
//
// O "Terminar", nesta ordem, como o finishWorkout do openGym (sheets.jsx:3705): sem nenhuma série feita (o
// treino livre sem exercício também), a pergunta "Nenhuma série feita ainda.", com "Terminar mesmo assim" e
// "Continuar treinando", e o treino é gravado vazio, como o "Finish anyway" de lá (Foco da revisão 5); com
// séries por fazer, "Ainda faltam 4 séries.", com "Terminar" e "Continuar treinando"; sem série por fazer,
// termina na hora. As contas são o done e o total do treino em andamento (o setsDoneActive e o
// setUnitsTotal do openGym, que o motor dá no ActiveWorkout).
//
// O resumo, como o FinishSummary do openGym (sheets.jsx:3676): a duração ("48 min" e "1 h 12 min", o fmtDur
// de lá), o volume na unidade do perfil ("4.320 kg", o fmtVol de lá, com o milhar separado e uma casa) e as
// séries feitas ("1 série" e "18 séries", o aquecimento conta, como o setsDone); os recordes de carga
// ("Supino com barra · 82,5 kg") e os de 1RM estimado ("Melhor 1RM estimado: Supino com barra · 95 kg", com
// uma casa, como o fmtNum de lá, porque o motor manda o número sem arredondar); e, por exercício, "Da
// última vez: 60 kg × 8, 8, 8" (o setsLine de lá) e "Na próxima: 62,5 kg × 8 · mais carga" (o next do
// finishCompare, com a palavra do kind: up, hold, down ou deload). Na primeira vez, no lugar do "Da última
// vez", "Primeira vez", como a etiqueta de lá. Um exercício que não existe neste aparelho vem do motor com
// o id no lugar do nome, e aqui vira "Exercício desconhecido". Desde o openGym 1.4.6, o finishCompare manda
// também as séries com tempo (os holds); o FinishSummary do motor ainda não tem esses campos, e a linha de um
// exercício só com tempo fica de fora do resumo até eles entrarem.
//
// Os números nunca se separam da unidade: o espaço entre eles não quebra.
//
// Escolhas recomendadas, com a delegação do Lipe de 03/11/2026: os textos do plano onde ele os diz
// ("Nenhuma série feita ainda.", "Ainda faltam 4 séries.", "Continuar treinando", "Treino feito", "Da última
// vez", "Na próxima", "Melhor 1RM estimado"), e os do openGym onde o plano não diz ("Terminar mesmo assim",
// "Primeira vez"); as palavras do kind ficam curtas e sobre a carga ("mais carga", "mesma carga", "menos
// carga" e "deload"), porque o kind do finishCompare é a comparação da carga; o carimbo de recorde aparece
// com os recordes de carga, e o 1RM estimado entra no mesmo cartão sem o carimbo, como o openGym separa os
// dois para um não parecer o outro; o "Manter na rotina" e o cardio feito ficam fora até a ação e o dado
// existirem no motor (o motor está com a trava da sincronização da frente 5C).

import Foundation
import HexDesign
import HexEngine

// A pergunta do "Terminar", ou nenhuma.
nonisolated enum FinishQuestion: Equatable, Sendable {
  // Nenhuma série feita: o treino vai vazio para o histórico.
  case nothingDone
  // Séries por fazer, quantas.
  case setsLeft(Int)
}

// Os textos que o modelo usa, lidos uma vez, na thread principal, no idioma da tela.
nonisolated struct FinishText: Sendable {
  let locale: Locale
  // O idioma dos textos do app (o catálogo tem só o português e o inglês), para os números e as falas.
  let textLocale: Locale
  let finish, finishAnyway, keepTraining, nothingDone, discardWorkout, discardTitle, discardMessage, discard, cancel,
      title, duration, volume, sets, oneSet, firstTime, unknown, done, failure: String
  let up, hold, down, deload: String
  private let setsFormat, minutesFormat, hoursFormat, oneSetLeft, setsLeftFormat, bestEstimateFormat, lastFormat,
      nextFormat: String

  @MainActor init(locale: Locale) {
    self.locale = locale
    let portuguese = locale.language.languageCode == .portuguese
    textLocale = Locale(identifier: portuguese ? "pt-BR" : "en")
    func text(_ key: String) -> String { AppText.text(key, locale: locale) }
    finish = text("Finish")
    finishAnyway = text("Finish anyway")
    keepTraining = text("Keep training")
    nothingDone = text("No sets done yet.")
    discardWorkout = text("Discard workout")
    discardTitle = text("Discard this workout?")
    discardMessage = text("The sets you did won’t go into your history.")
    discard = text("Discard")
    cancel = text("Cancel")
    title = text("Workout complete")
    duration = text("Duration")
    volume = text("Volume")
    sets = text("Sets")
    oneSet = text("1 set")
    firstTime = text("First time")
    unknown = text("Unknown exercise")
    done = text("Done")
    // O "falha" da série que foi até a falha, como o "F" do openGym.
    failure = "F"
    up = text("more weight")
    hold = text("same weight")
    down = text("less weight")
    deload = text("deload")
    setsFormat = text("%lld sets")
    minutesFormat = text("%lld min")
    hoursFormat = text("%lldh %lldm")
    oneSetLeft = text("1 set still to go.")
    setsLeftFormat = text("%lld sets still to go.")
    bestEstimateFormat = text("Best estimated 1RM: %@")
    lastFormat = text("Last time: %@")
    nextFormat = text("Next time: %@")
  }

  // O título da pergunta do "Terminar": "Nenhuma série feita ainda.", "Ainda falta 1 série." e "Ainda faltam
  // 4 séries.".
  func title(_ question: FinishQuestion) -> String {
    switch question {
    case .nothingDone: nothingDone
    case .setsLeft(let count): count == 1 ? oneSetLeft : String(format: setsLeftFormat, locale: locale, count)
    }
  }

  // O botão que termina, na pergunta: "Terminar mesmo assim" sem série feita, e "Terminar" com séries por
  // fazer.
  func confirm(_ question: FinishQuestion) -> String {
    question == .nothingDone ? finishAnyway : finish
  }

  // "1 série" e "18 séries".
  func setCount(_ count: Int) -> String {
    count == 1 ? oneSet : String(format: setsFormat, locale: locale, count)
  }

  // "48 min" e "1 h 12 min", com os espaços que não quebram.
  func duration(minutes: Int) -> String {
    let text = minutes < 60 ? String(format: minutesFormat, locale: locale, minutes)
      : String(format: hoursFormat, locale: locale, minutes / 60, minutes % 60)
    return FinishModel.glued(text)
  }

  // A duração falada: "48 minutos", "1 hora e 12 minutos".
  func spokenMinutes(_ minutes: Int) -> String {
    let formatter = DateComponentsFormatter()
    var calendar = Calendar(identifier: .gregorian)
    calendar.locale = textLocale
    formatter.calendar = calendar
    formatter.allowedUnits = [.hour, .minute]
    formatter.unitsStyle = .full
    formatter.zeroFormattingBehavior = minutes == 0 ? .default : .dropAll
    return formatter.string(from: TimeInterval(minutes * 60)) ?? ""
  }

  func bestEstimate(_ line: String) -> String { String(format: bestEstimateFormat, locale: locale, line) }
  func last(_ line: String) -> String { String(format: lastFormat, locale: locale, line) }
  func next(_ line: String) -> String { String(format: nextFormat, locale: locale, line) }

  // A palavra do kind do next; um kind que esta versão não conhece não tem palavra.
  func kind(_ kind: String) -> String? {
    switch kind {
    case "up": up
    case "hold": hold
    case "down": down
    case "deload": deload
    default: nil
    }
  }
}

nonisolated struct FinishModel: Equatable, Sendable {
  // Um dos três números grandes: o rótulo, o número para a rolagem, o texto e a fala.
  struct Stat: Identifiable, Equatable, Sendable {
    let id: String
    let label: String
    let value: Double
    let text: String
    let spoken: String
  }

  // Uma linha do cartão dos recordes: a de carga, ou a de 1RM estimado (estimate).
  struct Record: Identifiable, Equatable, Sendable {
    let id: String
    let estimate: Bool
    let text: String
    let spoken: String
  }

  // Um exercício: o nome, "Da última vez" (ou "Primeira vez") e "Na próxima", quando a progressão diz.
  struct Exercise: Identifiable, Equatable, Sendable {
    let id: String
    let name: String
    let known: Bool
    let last: String
    let next: String?
  }

  let title: String
  let name: String
  let stats: [Stat]
  // O carimbo: há recorde de carga.
  let hasRecord: Bool
  // Os recordes de carga e depois os de 1RM estimado.
  let records: [Record]
  let exercises: [Exercise]
  let done: String

  // O language é o idioma dos nomes dos exercícios, o do motor: a primeira letra de cada nome vai em
  // maiúscula nesse idioma, como na tela do treino.
  init(summary: FinishSummary, text: FinishText, language: Locale? = nil) {
    let language = language ?? text.textLocale
    let locale = text.textLocale
    let unit = summary.unit == "lb" ? "lb" : "kg"
    let weightUnit: WeightUnit = unit == "lb" ? .lb : .kg
    func exerciseName(_ id: String, _ name: String) -> String {
      Self.known(id, name) ? LibraryNames.capitalized(name, language: language) : text.unknown
    }

    title = text.title
    name = summary.name
    let minutes = max(0, Int((summary.durationMs / 60_000).rounded(.down)))
    stats = [
      Stat(id: "duracao", label: text.duration, value: Double(minutes), text: text.duration(minutes: minutes),
           spoken: text.spokenMinutes(minutes)),
      Stat(id: "volume", label: text.volume, value: summary.volume, text: Self.volume(summary.volume, unit: unit, locale: locale),
           spoken: WorkoutFormat.spokenLoad(Self.tenth(summary.volume), unit: weightUnit, locale: locale)),
      Stat(id: "series", label: text.sets, value: Double(summary.sets.done), text: Self.glued(text.setCount(summary.sets.done)),
           spoken: text.setCount(summary.sets.done)),
    ]
    hasRecord = !summary.prs.isEmpty
    let loads = summary.prs.map { pr in
      let exercise = exerciseName(pr.id, pr.name)
      return Record(id: "carga-" + pr.id, estimate: false, text: exercise + LibraryNames.separator + Self.load(pr.w, unit: unit, locale: locale),
                    spoken: exercise + ", " + WorkoutFormat.spokenLoad(pr.w, unit: weightUnit, locale: locale))
    }
    let estimates = summary.e1rm.map { pr in
      let exercise = exerciseName(pr.id, pr.name)
      let line = exercise + LibraryNames.separator + Self.load(Self.tenth(pr.e1rm), unit: unit, locale: locale)
      let spoken = exercise + ", " + WorkoutFormat.spokenLoad(Self.tenth(pr.e1rm), unit: weightUnit, locale: locale)
      return Record(id: "1rm-" + pr.id, estimate: true, text: text.bestEstimate(line), spoken: text.bestEstimate(spoken))
    }
    records = loads + estimates
    // Só as linhas com séries de repetições: a série com tempo (os holds do openGym 1.4.6) não está no
    // FinishSummary do motor, e uma linha sem elas diria "Primeira vez" sem nada para comparar.
    exercises = summary.compare.filter { !$0.today.isEmpty }.map { row in
      Exercise(id: row.id, name: exerciseName(row.id, row.name), known: Self.known(row.id, row.name),
               last: row.last.map { text.last(Self.setsLine($0, unit: unit, text: text)) } ?? text.firstTime,
               next: row.next.flatMap { Self.next($0, unit: unit, text: text) }.map(text.next))
    }
    done = text.done
  }

  // A decisão do "Terminar", pelas contas do treino em andamento: nil termina na hora.
  static func question(done: Int, total: Int) -> FinishQuestion? {
    if done <= 0 { return .nothingDone }
    if done < total { return .setsLeft(total - done) }
    return nil
  }

  static func question(_ workout: ActiveWorkout) -> FinishQuestion? {
    question(done: workout.done, total: workout.total)
  }

  // O motor manda o id no lugar do nome de um exercício que não existe neste aparelho.
  static func known(_ id: String, _ name: String) -> Bool {
    !name.isEmpty && name != id
  }

  // Os espaços de um número com a unidade não quebram: "48 min", "1 h 12 min", "18 séries".
  static func glued(_ text: String) -> String {
    text.replacingOccurrences(of: " ", with: "\u{00A0}")
  }

  // Uma casa, como o fmtNum do openGym.
  static func tenth(_ value: Double) -> Double {
    (value * 10).rounded() / 10
  }

  // O volume com o milhar separado e até uma casa, como o fmtVol do openGym: "4.320 kg", "4,320 lb".
  static func volume(_ value: Double, unit: String, locale: Locale) -> String {
    let number = tenth(value).formatted(FloatingPointFormatStyle<Double>.number.precision(.fractionLength(0...1)).locale(locale))
    return number + "\u{00A0}" + unit
  }

  // A carga como foi registrada, com a unidade: "82,5 kg".
  static func load(_ value: Double, unit: String, locale: Locale) -> String {
    WorkoutFormat.load(value, locale: locale) + "\u{00A0}" + unit
  }

  // As séries de trabalho numa linha, como o setsLine do openGym (sheets.jsx:3603): "60 kg × 8, 8, 7" com
  // a mesma carga, e "60×8 · 62,5×6" quando ela mudou; sem carga, só as repetições; o "F" na que foi até a
  // falha.
  static func setsLine(_ sets: [FinishSummary.Lift], unit: String, text: FinishText) -> String {
    let locale = text.textLocale
    func reps(_ set: FinishSummary.Lift) -> String { set.f == true ? "\(set.r)\u{00A0}\(text.failure)" : "\(set.r)" }
    guard let first = sets.first else { return "" }
    if sets.allSatisfy({ $0.w == first.w }) {
      let load = first.w > 0 ? Self.load(first.w, unit: unit, locale: locale) + "\u{00A0}× " : ""
      return load + sets.map(reps).joined(separator: ", ")
    }
    return sets.map { set in (set.w > 0 ? WorkoutFormat.load(set.w, locale: locale) + "×" : "") + reps(set) }
      .joined(separator: " · ")
  }

  // "62,5 kg × 8 · mais carga": a carga e as repetições que a progressão vai pedir, e a palavra do kind.
  static func next(_ next: FinishSummary.Next, unit: String, text: FinishText) -> String? {
    let locale = text.textLocale
    var line: String
    switch (next.w, next.r) {
    case let (w?, r?): line = load(w, unit: unit, locale: locale) + "\u{00A0}× " + String(r)
    case let (w?, nil): line = load(w, unit: unit, locale: locale)
    case let (nil, r?): line = glued(WorkoutFormat.spokenReps(r, locale: locale))
    case (nil, nil): return nil
    }
    if let word = text.kind(next.kind) { line += LibraryNames.separator + word }
    return line
  }
}
