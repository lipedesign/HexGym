// Os testes do histórico sem tela (Task 12 do plano da fase 3, issue #141), os cinco do passo 1 de lá: o
// agrupamento por mês, com um treino que passa da meia-noite no mês do começo; os textos e a fala da
// linha nos dois idiomas; a próxima página só quando a última linha aparece e o motor diz que há mais;
// com o motor de verdade e o semana-ppl, o detalhe de um treino com recorde e apagar ele, que sai da
// lista; e o histórico vazio, que dá o estado vazio (Foco da revisão 5).
//
// Os textos que o openGym já tem vêm dele (o pacote pt-BR, que herda do pt): "Excluir treino?", "Isso
// remove o treino definitivamente do seu histórico." e "Excluir treino" (pt-BR.js:86 a 88); a duração é a
// do fmtDur dele, em minutos inteiros para baixo, que some abaixo de 1 minuto (o durPart), como no
// último treino do Início.
//
// O alvo roda dentro do app (TEST_HOST) e lê os textos do catálogo do app.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs) xcodebuild -project apple/HexGym.xcodeproj -scheme HexGym \
//     -destination id=<udid> -derivedDataPath apple/DerivedData -parallel-testing-enabled NO \
//     -only-testing:HexGymTests/HistoryModelTests test

import Foundation
import HexEngine
import HexStore
import Testing
@testable import HexGym

@Suite @MainActor struct HistoryModelTests {
  let gregorian = Calendar(identifier: .gregorian)
  var portuguese: HistoryText { HistoryText(locale: Locale(identifier: "pt-BR"), calendar: gregorian) }
  var english: HistoryText { HistoryText(locale: Locale(identifier: "en"), calendar: gregorian) }
  // O instante do semana-ppl: segunda, 9 de novembro de 2026, 12 h em UTC.
  let now = Date(timeIntervalSince1970: 1_794_225_600)

  // Um treino da lista como o motor manda; as horas em ms.
  static func item(_ key: String, d: String?, name: String = "Push", start: Double? = nil, end: Double? = nil,
                   durationMs: Double = 3_120_000, sets: Int = 18, prs: [String] = []) -> String {
    let day = d.map { #""\#($0)""# } ?? "null"
    let prsText = prs.map { #""\#($0)""# }.joined(separator: ",")
    return #"""
      {"key":"\#(key)","id":"\#(key)","d":\#(day),"name":"\#(name)","start":\#(start.map { String(Int64($0)) } ?? "null"),
       "end":\#(end.map { String(Int64($0)) } ?? "null"),"durationMs":\#(durationMs),"sets":{"done":\#(sets),"work":\#(sets)},
       "volume":4340,"unit":"kg","prs":[\#(prsText)]}
      """#
  }

  static func page(_ items: [String], more: Bool = false) throws -> HistoryPage {
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .millisecondsSince1970
    return try decoder.decode(HistoryPage.self, from: Data(#"{"items":[\#(items.joined(separator: ","))],"more":\#(more)}"#.utf8))
  }

  func model(_ page: HistoryPage, _ text: HistoryText? = nil) -> HistoryModel {
    HistoryModel(items: page.items, more: page.more, text: text ?? portuguese)
  }

  // O AppModel aberto no documento preparado, no instante dele, numa pasta temporária.
  func opened(_ fixture: String, folder: TemporaryFolder) async throws -> AppModel {
    try FixtureLoader.document(named: fixture, now: now).write(to: folder.url.appending(path: "state.json"))
    let model = AppModel(engine: HexEngine(language: "pt-BR"), store: DocumentStore(directory: folder.url))
    await model.start()
    #expect(model.state.origin == .opened)
    return model
  }

  func screen(_ app: AppModel, pageSize: Int = HistoryModel.pageSize) -> HistoryScreen {
    HistoryScreen(engine: app.engine, locale: Locale(identifier: "pt-BR"), calendar: gregorian, pageSize: pageSize,
                  revision: { app.revision }, perform: { _ = try await app.perform($0) })
  }

  @Test func theWorkoutsGroupByMonthAndOnePastMidnightStaysInTheMonthItStarted() throws {
    // O treino de 31 de outubro começa às 23 h 30 e acaba depois da meia-noite, já em novembro: o d dele,
    // o dia do começo, põe ele em outubro. Um treino estragado sem dia fica na seção "Sem data", no fim.
    let lateStart = 1_793_496_600_000.0   // 31/10/2026, 23 h 30 em São Paulo
    let page = try Self.page([
      Self.item("w-nov-6", d: "2026-11-06"),
      Self.item("w-nov-2", d: "2026-11-02"),
      Self.item("w-oct-31", d: "2026-10-31", start: lateStart, end: lateStart + 4_200_000),
      Self.item("w-oct-12", d: "2026-10-12"),
      Self.item("w-dec-25", d: "2025-12-25"),
      Self.item("w-broken", d: nil),
    ])
    let model = model(page)
    #expect(model.sections.map(\.title) == ["Novembro de 2026", "Outubro de 2026", "Dezembro de 2025", "Sem data"])
    #expect(model.sections.map { $0.rows.map(\.key) } == [["w-nov-6", "w-nov-2"], ["w-oct-31", "w-oct-12"], ["w-dec-25"], ["w-broken"]])
    #expect(Set(model.sections.map(\.id)).count == 4)
    // O treino sem dia não tem data na linha.
    #expect(model.sections.last?.rows.first?.detail == "52 min\u{00A0}· 18 séries")

    let english = self.model(page, english)
    #expect(english.sections.map(\.title) == ["November 2026", "October 2026", "December 2025", "No date"])

    // Uma chave repetida (dois treinos antigos com o mesmo dia e começo) fica numa linha só: a primeira,
    // que o detalhe abre.
    let repeated = self.model(try Self.page([Self.item("k", d: "2026-11-06", name: "Primeiro"), Self.item("k", d: "2026-11-06", name: "Segundo")]))
    #expect(repeated.sections.flatMap(\.rows).map(\.name) == ["Primeiro"])
  }

  @Test func aRowSaysTheDateTheDurationTheSetsAndTheRecordInBothLanguages() throws {
    let record = model(try Self.page([Self.item("w1", d: "2026-11-06", durationMs: 3_120_000, sets: 18, prs: ["0025"])]))
    let row = try #require(record.sections.first?.rows.first)
    #expect(row.name == "Push")
    #expect(row.detail == "sex., 6 de nov.\u{00A0}· 52 min\u{00A0}· 18 séries")
    #expect(row.record)
    #expect(row.spoken == "Push, sexta-feira, 6 de novembro, 52 minutos, 18 séries, com recorde")

    let englishRow = try #require(model(try Self.page([Self.item("w1", d: "2026-11-06", prs: ["0025"])]), english).sections.first?.rows.first)
    #expect(englishRow.detail == "Fri, Nov 6\u{00A0}· 52 min\u{00A0}· 18 sets")
    #expect(englishRow.spoken == "Push, Friday, November 6, 52 minutes, 18 sets, with a record")

    // Sem recorde, sem estrela e sem "com recorde"; uma série no singular; acima de uma hora, "1 h 12 min".
    let plain = try #require(model(try Self.page([Self.item("w2", d: "2026-11-06", durationMs: 4_320_000, sets: 1)])).sections.first?.rows.first)
    #expect(!plain.record)
    #expect(plain.detail == "sex., 6 de nov.\u{00A0}· 1 h 12 min\u{00A0}· 1 série")
    #expect(plain.spoken == "Push, sexta-feira, 6 de novembro, 1 hora e 12 minutos, 1 série")
    let englishPlain = try #require(model(try Self.page([Self.item("w2", d: "2026-11-06", durationMs: 4_320_000, sets: 1)]), english).sections.first?.rows.first)
    #expect(englishPlain.detail == "Fri, Nov 6\u{00A0}· 1h 12m\u{00A0}· 1 set")

    // A duração do fmtDur do openGym: os minutos para baixo (59 min e 40 s dão "59 min"), e nada sem
    // relógio, abaixo de 1 minuto, nem na fala.
    let almost = try #require(model(try Self.page([Self.item("w3", d: "2026-11-06", durationMs: 3_580_000)])).sections.first?.rows.first)
    #expect(almost.detail == "sex., 6 de nov.\u{00A0}· 59 min\u{00A0}· 18 séries")
    let clockless = try #require(model(try Self.page([Self.item("w4", d: "2026-11-06", durationMs: 59_999)])).sections.first?.rows.first)
    #expect(clockless.detail == "sex., 6 de nov.\u{00A0}· 18 séries")
    #expect(clockless.spoken == "Push, sexta-feira, 6 de novembro, 18 séries")
  }

  @Test func theNextPageIsAskedOnlyWhenTheLastRowAppearsAndThereIsMore() async throws {
    let items = (1...3).map { Self.item("w\($0)", d: "2026-11-0\(7 - $0)") }
    let more = model(try Self.page(items, more: true))
    #expect(more.needsMore(after: "w3"))
    #expect(!more.needsMore(after: "w1"))
    #expect(!more.needsMore(after: "w2"))
    #expect(!model(try Self.page(items, more: false)).needsMore(after: "w3"))
    #expect(HistoryModel.pageSize == 60)

    // Com o motor de verdade, em páginas de 5: a primeira tem 5; uma linha do meio não pede nada; a última
    // pede a próxima, até as 12 do semana-ppl, sem repetir nenhuma.
    let folder = try TemporaryFolder()
    let app = try await opened("semana-ppl", folder: folder)
    let screen = screen(app, pageSize: 5)
    await screen.load()
    var keys = try #require(screen.model).sections.flatMap(\.rows).map(\.key)
    #expect(keys.count == 5)
    #expect(screen.model?.more == true)
    await screen.rowAppeared(keys[2])
    #expect(screen.model?.sections.flatMap(\.rows).count == 5)
    await screen.rowAppeared(keys[4])
    keys = try #require(screen.model).sections.flatMap(\.rows).map(\.key)
    #expect(keys.count == 10)
    await screen.rowAppeared(keys[9])
    keys = try #require(screen.model).sections.flatMap(\.rows).map(\.key)
    #expect(keys.count == 12)
    #expect(Set(keys).count == 12)
    #expect(screen.model?.more == false)
    #expect(keys.first == "w-2026-11-06-legs")
    #expect(try #require(screen.model).sections.map(\.title) == ["Novembro de 2026", "Outubro de 2026"])
    // Sem mais, a última linha não pede nada.
    await screen.rowAppeared(keys[11])
    #expect(screen.model?.sections.flatMap(\.rows).count == 12)
  }

  @Test func theDetailShowsTheRecordAndDeletingTheWorkoutTakesItOffTheList() async throws {
    let folder = try TemporaryFolder()
    let app = try await opened("semana-ppl", folder: folder)
    let screen = screen(app)
    await screen.load()
    #expect(screen.model?.sections.flatMap(\.rows).count == 12)

    // O detalhe do Push de 2 de novembro: a data, os números, um cartão por exercício com o recorde na
    // primeira série, e o superset.
    let detail = screen.detail("w-2026-11-02-push")
    await detail.load()
    #expect(detail.phase == .ready)
    let model = try #require(detail.model)
    #expect(model.title == "Push")
    #expect(model.date == "segunda-feira, 2 de novembro de 2026")
    #expect(model.stats.map(\.label) == ["Duração", "Volume", "Peso corporal"])
    #expect(model.stats.map(\.value) == ["34 min", "5018 kg", "81,2 kg"])
    #expect(model.note == nil)
    #expect(model.cards.map(\.name) == ["Supino com barra", "Rosca bíceps com halteres", "Supino inclinado com barra",
                                        "Desenvolvimento militar em pé com barra", "Tríceps pulley no cabo"])
    #expect(model.cards.allSatisfy { $0.record })
    #expect(model.cards.map(\.superset) == [nil, "Superset A", "Superset A", nil, nil])
    let bench = model.cards[0]
    #expect(bench.lines.map(\.text) == ["67,5 kg × 8", "67,5 kg × 8", "67,5 kg × 8"])
    #expect(bench.lines.map(\.number) == ["1", "2", "3"])
    #expect(bench.lines.map(\.record) == [true, false, false])
    #expect(bench.lines[0].spoken == "Série 1, 67,5 kg × 8, recorde")
    #expect(bench.spoken == "Supino com barra, com recorde")
    #expect(model.cards[1].spoken == "Rosca bíceps com halteres, Superset A, com recorde")

    // Os textos do alerta, os do openGym.
    #expect(detail.text.deleteTitle == "Excluir treino?")
    #expect(detail.text.deleteMessage == "Isso remove o treino definitivamente do seu histórico.")
    #expect(detail.text.deleteWorkout == "Excluir treino")

    // Apagar tira o treino do documento e, lida de novo, da lista; o detalhe passa a "não existe mais".
    let revision = app.revision
    #expect(await detail.delete())
    #expect(app.revision == revision + 1)
    await screen.load()
    let keys = try #require(screen.model).sections.flatMap(\.rows).map(\.key)
    #expect(keys.count == 11)
    #expect(!keys.contains("w-2026-11-02-push"))
    await detail.load()
    #expect(detail.phase == .missing)
    // Apagar de novo o que não existe mais falha sem mudar nada, e o alerta da Apple diz.
    #expect(await detail.delete() == false)
    #expect(detail.deleteFailed)
    #expect(app.revision == revision + 1)

    // O treino antigo sem id abre e sai pela chave dele, sem levar outro junto.
    let legacy = try #require(keys.last)
    #expect(legacy.contains("|"))
    let old = screen.detail(legacy)
    await old.load()
    #expect(old.model?.title == "Push")
    #expect(await old.delete())
    await screen.load()
    #expect(screen.model?.sections.flatMap(\.rows).map(\.key) == Array(keys.dropLast()))
  }

  @Test func anEmptyHistoryShowsTheEmptyState() async throws {   // Foco da revisão 5
    let folder = try TemporaryFolder()
    let app = try await opened("vazio", folder: folder)
    let screen = screen(app)
    await screen.load()
    #expect(screen.phase == .ready)
    let model = try #require(screen.model)
    #expect(model.isEmpty)
    #expect(model.sections.isEmpty)
    #expect(!model.more)
    #expect(model.lastKey == nil)
    #expect(model.emptyTitle == "Nenhum treino ainda")
    #expect(model.emptyDetail == "Os treinos que você terminar vão aparecer aqui.")
    #expect(!model.needsMore(after: ""))
    let english = self.model(try Self.page([]), english)
    #expect(english.isEmpty)
    #expect(english.emptyTitle == "No workouts yet")
    #expect(english.emptyDetail == "Your finished workouts will show up here.")
    // Com um treino, não está mais vazio.
    #expect(!self.model(try Self.page([Self.item("w1", d: "2026-11-06")])).isEmpty)
  }
}
