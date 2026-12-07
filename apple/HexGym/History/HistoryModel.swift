// O histórico sem tela (Task 12 do plano da fase 3, issue #141). O HistoryModel monta, das páginas do
// motor (engine.history, o HistoryPage da Task 5), tudo o que a lista mostra e o que o VoiceOver diz: as
// seções por mês, no calendário e no idioma do aparelho ("Novembro de 2026"), cada linha com o nome, a
// data ("sex., 6 de nov."), a duração, as séries e a estrela do recorde, e a fala dela ("Push,
// sexta-feira, 6 de novembro, 52 minutos, 18 séries, com recorde"); e quando pedir a próxima página. O
// WorkoutDetailModel faz o mesmo para o detalhe de um treino (engine.workoutDetail). O HistoryScreen e o
// WorkoutDetailScreen são o estado das telas: leem no motor, fora da thread principal, e apagam pelo
// AppModel. A tela não calcula nada no body.
//
// Toda regra fica no motor (seção 8.2): a ordem, a chave do sameWorkout, a duração, as séries (o
// setsDone, como a linha do openGym), o volume, as linhas das séries e a série do recorde. Aqui só se
// escolhe o texto, o mês de cada treino e o que cada toque manda.
//
// O mês de um treino é o do dia dele (o d, o workoutDay do openGym, que é o dia do começo): um treino que
// passa da meia-noite do último dia do mês fica no mês em que começou. Um treino estragado sem dia (sem d
// e sem start) fica na seção "Sem data", no fim, onde o byNewest do motor o põe.
//
// A duração é a do fmtDur do openGym, como a do último treino do Início (#157): os minutos inteiros, para
// baixo, e nada abaixo de 1 minuto (o durPart), na lista e no detalhe. As séries são o sets.done do
// motor, como o openGym (o aquecimento conta).
//
// As páginas são de 60 treinos, o HISTORY_PAGE do openGym (views/History.jsx:25). A próxima é pedida
// quando a última linha aparece e o motor disse que há mais. Um treino da página nova com uma chave que a
// lista já tem fica de fora: dois treinos com a mesma chave são o mesmo para o sameWorkout do openGym, o
// detalhe abre o primeiro e apagar leva os dois (comentário da Task 5 na issue). Quando a página seguinte
// falha (o treino do before saiu do histórico) e a cada revision do documento, a lista é lida de novo do
// começo, com tantos treinos quantos já apareciam, para a rolagem não voltar ao topo.
//
// Os textos que o openGym já tem são os dele (o pacote pt-BR, que herda do pt), com a chave em inglês
// dele: o alerta de apagar, "Excluir treino?", "Isso remove o treino definitivamente do seu histórico." e
// "Excluir treino" (pt-BR.js:86 a 88, comentário da Task 5 na issue); "Volume", "Peso corporal" e "Nota
// da sessão"; e "Exercício desconhecido", que vem do motor. Onde o openGym não tem o texto, ficam os do
// plano: "Nenhum treino ainda", com a frase que a aba já tinha ("Os treinos que você terminar vão
// aparecer aqui.", comentário da Task 7 na issue), "com recorde" e "Sem data".
//
// Escolhas recomendadas, com a delegação do Lipe de 03/11/2026: a linha diz a data, a duração e as
// séries, como o último treino do Início, sem o volume da linha do openGym, que fica no detalhe; a
// estrela é desenhada no dourado do recorde e fala "com recorde", sem contar os recordes; o detalhe tem o
// botão "Excluir treino" na barra, e o alerta repete o "Excluir treino" no botão destrutivo; numa chave
// repetida, a lista mostra uma linha só, a que o detalhe abre.

import Foundation
import HexDesign
import HexEngine
import Observation
import os

// Os textos que os modelos usam, lidos uma vez, na thread principal, no idioma da tela.
nonisolated struct HistoryText: Sendable {
  let locale: Locale
  // O idioma dos textos do app (o catálogo tem só o português e o inglês), para as datas e os meses.
  let textLocale: Locale
  // O calendário do aparelho, no idioma dos textos e sem fuso: o dia do treino é só a data.
  let calendar: Calendar
  let emptyTitle, emptyDetail, withRecord, noDate, oneSet, duration, volume, bodyweight, sessionNote, record,
      deleteWorkout, deleteTitle, deleteMessage, deleteFailedTitle, missing: String
  private let setsFormat, minutesFormat, hoursFormat, setFormat, warmupFormat, supersetFormat: String

  @MainActor init(locale: Locale, calendar: Calendar = .current) {
    self.locale = locale
    let portuguese = locale.language.languageCode == .portuguese
    textLocale = Locale(identifier: portuguese ? "pt-BR" : "en")
    var device = Calendar(identifier: calendar.identifier)
    device.locale = textLocale
    device.timeZone = .gmt
    self.calendar = device
    func text(_ key: String) -> String { AppText.text(key, locale: locale) }
    emptyTitle = text("No workouts yet")
    emptyDetail = text("Your finished workouts will show up here.")
    withRecord = text("with a record")
    noDate = text("No date")
    oneSet = text("1 set")
    duration = text("Duration")
    volume = text("Volume")
    bodyweight = text("Body weight")
    sessionNote = text("Session note")
    // No meio da fala da série, em minúscula: "Série 1, 67,5 kg × 8, recorde".
    let textLocale = textLocale
    record = text("Record").lowercased(with: textLocale)
    deleteWorkout = text("Delete workout")
    deleteTitle = text("Delete workout?")
    deleteMessage = text("This removes it from your history for good.")
    deleteFailedTitle = text("Couldn't delete the workout.")
    missing = text("This workout is no longer in your history.")
    setsFormat = text("%lld sets")
    minutesFormat = text("%lld min")
    hoursFormat = text("%lldh %lldm")
    setFormat = text("Set %lld")
    warmupFormat = text("Warm-up %lld")
    supersetFormat = text("Superset %@")
  }

  // "1 série" e "18 séries".
  func sets(_ count: Int) -> String {
    count == 1 ? oneSet : String(format: setsFormat, locale: locale, count)
  }

  // "52 min" e "1 h 12 min", como o fmtDur do openGym ('{0} min' e '{0}h {1}m').
  func duration(minutes: Int) -> String {
    minutes < 60 ? String(format: minutesFormat, locale: locale, minutes)
      : String(format: hoursFormat, locale: locale, minutes / 60, minutes % 60)
  }

  func setNumber(_ number: Int) -> String { String(format: setFormat, locale: locale, number) }
  func warmupNumber(_ number: Int) -> String { String(format: warmupFormat, locale: locale, number) }
  func superset(_ letter: String) -> String { String(format: supersetFormat, locale: locale, letter) }

  // Os minutos inteiros, para baixo, de uma duração em ms, e nil abaixo de 1 minuto (o treino sem
  // relógio, o durPart do openGym).
  static func minutes(_ durationMs: Double) -> Int? {
    durationMs >= 60_000 ? Int((durationMs / 60_000).rounded(.down)) : nil
  }

  // O dia "2026-11-06" ao meio-dia, sem fuso, ou nil quando o texto não é uma data.
  func day(_ iso: String?) -> Date? {
    guard let iso else { return nil }
    let parts = iso.split(separator: "-").compactMap { Int($0) }
    guard iso.count == 10, parts.count == 3 else { return nil }
    var gregorian = Calendar(identifier: .gregorian)
    gregorian.timeZone = .gmt
    return gregorian.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: 12))
  }

  // "sex., 6 de nov." e "Fri, Nov 6".
  func shortDate(_ date: Date) -> String {
    date.formatted(Date.FormatStyle(locale: textLocale, calendar: calendar, timeZone: .gmt).weekday(.abbreviated).day().month(.abbreviated))
  }

  // "sexta-feira, 6 de novembro" e "Friday, November 6".
  func longDate(_ date: Date) -> String {
    date.formatted(Date.FormatStyle(locale: textLocale, calendar: calendar, timeZone: .gmt).weekday(.wide).day().month(.wide))
  }

  // "sexta-feira, 6 de novembro de 2026", o cabeçalho do detalhe.
  func fullDate(_ date: Date) -> String {
    date.formatted(Date.FormatStyle(locale: textLocale, calendar: calendar, timeZone: .gmt).weekday(.wide).day().month(.wide).year())
  }

  // "Novembro de 2026" e "November 2026", com a primeira letra em maiúscula.
  func month(_ date: Date) -> String {
    let text = date.formatted(Date.FormatStyle(locale: textLocale, calendar: calendar, timeZone: .gmt).month(.wide).year())
    return LibraryNames.capitalized(text, language: textLocale)
  }

  // A duração falada: "52 minutos", "1 hora e 12 minutos".
  func spokenMinutes(_ minutes: Int) -> String {
    let formatter = DateComponentsFormatter()
    var calendar = Calendar(identifier: .gregorian)
    calendar.locale = textLocale
    formatter.calendar = calendar
    formatter.allowedUnits = [.hour, .minute]
    formatter.unitsStyle = .full
    formatter.zeroFormattingBehavior = .dropAll
    return formatter.string(from: TimeInterval(minutes * 60)) ?? ""
  }

  // A carga com a unidade, no idioma: "4340 kg", "80,9 kg".
  func load(_ value: Double, unit: String) -> String {
    WorkoutFormat.load(value, locale: textLocale) + " " + unit
  }

  func spokenLoad(_ value: Double, unit: String) -> String {
    WorkoutFormat.spokenLoad(value, unit: unit == "lb" ? .lb : .kg, locale: textLocale)
  }
}

// Uma linha da lista: a chave, que abre o detalhe, o nome, a linha de baixo, a estrela e a fala.
nonisolated struct HistoryRow: Identifiable, Equatable, Sendable {
  let key: String
  let name: String
  // "sex., 6 de nov.\u{00A0}· 52 min\u{00A0}· 18 séries".
  let detail: String
  let record: Bool
  let spoken: String
  var id: String { key }
}

// Os treinos de um mês, do mais novo para o mais antigo.
nonisolated struct HistorySection: Identifiable, Equatable, Sendable {
  // "2026-11" no calendário gregoriano (era, ano e mês no do aparelho), ou "sem-data".
  let id: String
  let title: String
  let rows: [HistoryRow]
}

nonisolated struct HistoryModel: Equatable, Sendable {
  // O HISTORY_PAGE do openGym.
  static let pageSize = 60

  let sections: [HistorySection]
  // Há treinos depois da última linha, para a próxima página.
  let more: Bool
  let emptyTitle: String
  let emptyDetail: String
  // A chave da última linha, de onde a próxima página continua.
  let lastKey: String?

  // Os treinos na ordem do motor. Uma chave repetida fica só na primeira vez.
  init(items: [WorkoutSummary], more: Bool, text: HistoryText) {
    var seen = Set<String>()
    let unique = items.filter { seen.insert($0.key).inserted }
    var sections: [HistorySection] = []
    var current: (id: String, title: String, rows: [HistoryRow])?
    for item in unique {
      let date = text.day(item.d)
      let (id, title) = date.map { Self.month(of: $0, text: text) } ?? ("sem-data", text.noDate)
      let row = Self.row(item, date: date, text: text)
      if current?.id == id {
        current?.rows.append(row)
      } else {
        if let done = current { sections.append(HistorySection(id: done.id, title: done.title, rows: done.rows)) }
        current = (id, title, [row])
      }
    }
    if let done = current { sections.append(HistorySection(id: done.id, title: done.title, rows: done.rows)) }
    self.sections = sections
    self.more = more
    emptyTitle = text.emptyTitle
    emptyDetail = text.emptyDetail
    lastKey = unique.last?.key
  }

  // Sem nenhum treino: o estado vazio (Foco da revisão 5).
  var isEmpty: Bool { sections.isEmpty }

  // A próxima página sai quando a última linha aparece e o motor disse que há mais.
  func needsMore(after key: String) -> Bool {
    more && key == lastKey
  }

  // O mês do dia, no calendário do aparelho: a chave da seção e o título.
  private static func month(of date: Date, text: HistoryText) -> (String, String) {
    let parts = text.calendar.dateComponents([.era, .year, .month], from: date)
    let id = "\(parts.era ?? 0)-\(parts.year ?? 0)-\(parts.month ?? 0)"
    return (id, text.month(date))
  }

  private static func row(_ item: WorkoutSummary, date: Date?, text: HistoryText) -> HistoryRow {
    let minutes = HistoryText.minutes(item.durationMs)
    let sets = text.sets(item.sets.done)
    let record = !item.prs.isEmpty
    let detail = [date.map(text.shortDate), minutes.map(text.duration), sets].compactMap { $0 }.joined(separator: LibraryNames.separator)
    let spoken = [item.name, date.map(text.longDate), minutes.map(text.spokenMinutes), sets, record ? text.withRecord : nil]
      .compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
    return HistoryRow(key: item.key, name: item.name, detail: detail, record: record, spoken: spoken)
  }
}

// O detalhe de um treino: o cabeçalho, os números, a nota e um cartão por exercício.
nonisolated struct WorkoutDetailModel: Equatable, Sendable {
  // Um número do cabeçalho: "Duração" e "52 min", com a fala.
  struct Stat: Identifiable, Equatable, Sendable {
    let label: String, value: String, spoken: String
    var id: String { label }
  }
  // Uma série feita: o número (o aquecimento à parte, como o openGym numera), a linha do motor, a marca
  // do aquecimento, a estrela do recorde e a fala.
  struct Line: Identifiable, Equatable, Sendable {
    let id: Int
    let number: String
    let text: String
    let warmup: Bool
    let record: Bool
    let spoken: String
  }
  struct Card: Identifiable, Equatable, Sendable {
    let id: Int
    let name: String
    let known: Bool
    let record: Bool
    // "Superset A", nos exercícios de um superset.
    let superset: String?
    let lines: [Line]
    // O nome, o superset e o recorde, para o cabeçalho do cartão.
    let spoken: String
  }

  let key: String
  let title: String
  let date: String?
  let stats: [Stat]
  let note: String?
  let cards: [Card]

  // O language é o idioma dos nomes dos exercícios, o do motor: o primeiro caractere de cada nome vai em
  // maiúscula nesse idioma, como na tela do treino ("Supino com barra").
  init(detail: WorkoutDetail, text: HistoryText, language: Locale? = nil) {
    let language = language ?? text.textLocale
    key = detail.key
    title = detail.name
    date = text.day(detail.d).map(text.fullDate)
    var stats: [Stat] = []
    if let minutes = HistoryText.minutes(detail.durationMs) {
      stats.append(Stat(label: text.duration, value: text.duration(minutes: minutes), spoken: text.spokenMinutes(minutes)))
    }
    stats.append(Stat(label: text.volume, value: text.load(detail.volume, unit: detail.unit),
                      spoken: text.spokenLoad(detail.volume, unit: detail.unit)))
    if let bw = detail.bw {
      stats.append(Stat(label: text.bodyweight, value: text.load(bw, unit: detail.unit), spoken: text.spokenLoad(bw, unit: detail.unit)))
    }
    self.stats = stats
    note = detail.note
    cards = detail.entries.enumerated().map { index, entry in
      var warmups = 0, works = 0
      let lines = entry.sets.enumerated().map { position, set -> Line in
        let number: Int
        if set.warmup { warmups += 1; number = warmups } else { works += 1; number = works }
        let name = set.warmup ? text.warmupNumber(number) : text.setNumber(number)
        let spoken = [name, set.line, set.pr ? text.record : nil].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
        return Line(id: position, number: String(number), text: set.line, warmup: set.warmup, record: set.pr, spoken: spoken)
      }
      let superset = entry.sgLetter.map(text.superset)
      let name = LibraryNames.capitalized(entry.name, language: language)
      let spoken = [name, superset, entry.pr ? text.withRecord : nil].compactMap { $0 }.joined(separator: ", ")
      return Card(id: index, name: name, known: entry.known, record: entry.pr, superset: superset, lines: lines, spoken: spoken)
    }
  }
}

// O estado da lista: as páginas lidas no motor, fora da thread principal, e o modelo delas. A lista lê de
// novo do começo a cada revision do documento.
@Observable @MainActor final class HistoryScreen {
  enum Phase: Equatable { case loading, ready, failed }

  private(set) var phase = Phase.loading
  private(set) var model: HistoryModel?

  // O revision do documento, lido pela tela para ler de novo depois de uma ação.
  var documentRevision: Int { revision() }

  @ObservationIgnored let text: HistoryText
  @ObservationIgnored let pageSize: Int
  @ObservationIgnored private let engine: HexEngine
  @ObservationIgnored private let revision: () -> Int
  @ObservationIgnored private let perform: (EngineAction) async throws -> Void
  // Os treinos lidos até agora, na ordem do motor.
  @ObservationIgnored private var items: [WorkoutSummary] = []
  // A próxima página que está sendo lida, para a mesma linha não pedir duas.
  @ObservationIgnored private var loadingMore = false

  private static let logger = Logger(subsystem: "app.hexgym", category: "history")

  init(engine: HexEngine, locale: Locale = .current, calendar: Calendar = .current, pageSize: Int = HistoryModel.pageSize,
       revision: @escaping () -> Int = { 0 }, perform: @escaping (EngineAction) async throws -> Void) {
    self.engine = engine
    self.revision = revision
    self.perform = perform
    self.pageSize = pageSize
    text = HistoryText(locale: locale, calendar: calendar)
  }

  // O app de verdade: o motor, o revision e o perform do AppModel, que grava.
  convenience init(app: AppModel) {
    self.init(engine: app.engine, revision: { app.revision }, perform: { _ = try await app.perform($0) })
  }

  // A lista do começo, com pelo menos os treinos que já apareciam.
  func load() async {
    do {
      let page = try await engine.history(before: nil, limit: max(pageSize, items.count))
      items = page.items
      model = HistoryModel(items: items, more: page.more, text: text)
      phase = .ready
    } catch {
      Self.log("não deu para ler o histórico", error)
      if phase == .loading { phase = .failed }
    }
  }

  // Uma linha apareceu: se é a última e há mais, a próxima página. Um before que não existe mais (o
  // treino saiu do histórico) lê a lista de novo do começo.
  func rowAppeared(_ key: String) async {
    guard let model, model.needsMore(after: key), !loadingMore else { return }
    loadingMore = true
    defer { loadingMore = false }
    do {
      let page = try await engine.history(before: key, limit: pageSize)
      let known = Set(items.map(\.key))
      items += page.items.filter { !known.contains($0.key) }
      self.model = HistoryModel(items: items, more: page.more, text: text)
    } catch {
      Self.log("não deu para ler a próxima página do histórico", error)
      await load()
    }
  }

  // O detalhe de um treino, com o mesmo motor e o mesmo apagar.
  func detail(_ key: String) -> WorkoutDetailScreen {
    WorkoutDetailScreen(key: key, engine: engine, text: text, revision: revision, perform: perform)
  }

  fileprivate static func log(_ what: String, _ error: any Error) {
    logger.error("\(what, privacy: .public) (\(String(describing: type(of: error)), privacy: .public)): \(String(describing: error), privacy: .private)")
  }
}

// O estado do detalhe: o treino lido no motor, de novo a cada revision, e o apagar.
@Observable @MainActor final class WorkoutDetailScreen {
  // missing: não há mais treino com a chave (apagado aqui, ou em outro aparelho).
  enum Phase: Equatable { case loading, ready, missing, failed }

  private(set) var phase = Phase.loading
  private(set) var model: WorkoutDetailModel?
  // O apagar falhou: o alerta da Apple diz.
  var deleteFailed = false

  var documentRevision: Int { revision() }

  @ObservationIgnored let key: String
  @ObservationIgnored let text: HistoryText
  @ObservationIgnored private let engine: HexEngine
  @ObservationIgnored private let revision: () -> Int
  @ObservationIgnored private let perform: (EngineAction) async throws -> Void

  init(key: String, engine: HexEngine, text: HistoryText, revision: @escaping () -> Int,
       perform: @escaping (EngineAction) async throws -> Void) {
    self.key = key
    self.engine = engine
    self.text = text
    self.revision = revision
    self.perform = perform
  }

  func load() async {
    do {
      if let detail = try await engine.workoutDetail(key) {
        let language = Locale(identifier: try await engine.load().language)
        model = WorkoutDetailModel(detail: detail, text: text, language: language)
        phase = .ready
      } else {
        model = nil
        phase = .missing
      }
    } catch {
      HistoryScreen.log("não deu para ler o treino", error)
      if phase == .loading { phase = .failed }
    }
  }

  // Apaga o treino pelo motor, sem desfazer, como o openGym. Devolve se apagou; a tela volta à lista.
  func delete() async -> Bool {
    do {
      try await perform(.deleteWorkout(key: key))
      return true
    } catch {
      HistoryScreen.log("não deu para apagar o treino", error)
      deleteFailed = true
      return false
    }
  }
}
