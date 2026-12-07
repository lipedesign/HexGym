// Os testes do fim do treino sem tela (Task 11 do plano da fase 3, issue #140), os cinco do passo 1 de lá: a
// decisão do "Terminar" com tudo feito, faltando séries e nada feito; a duração abaixo e acima de uma hora e
// o volume em kg e em lb; o singular e o plural das séries nos dois idiomas; as linhas "Da última vez" e "Na
// próxima" para cada kind do next (e a primeira vez, sem "Da última vez"); e, com o motor de verdade e o
// treino-em-andamento terminado pelo WorkoutScreen, o resumo com o recorde que o documento preparado tem.
//
// O primeiro e o quinto usam o motor de verdade, com os documentos preparados (FixtureLoader). Os números
// nunca se separam da unidade: o espaço entre eles é o que não quebra (\u{00A0}).
//
// O alvo roda dentro do app (TEST_HOST) e lê os textos do catálogo do app.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs) xcodebuild -project apple/HexGym.xcodeproj -scheme HexGym \
//     -destination id=<udid> -derivedDataPath apple/DerivedData -parallel-testing-enabled NO \
//     -only-testing:HexGymTests/FinishModelTests test

import Foundation
import HexEngine
import HexStore
import Testing
@testable import HexGym

@Suite @MainActor struct FinishModelTests {
  let portuguese = FinishText(locale: Locale(identifier: "pt-BR"))
  let english = FinishText(locale: Locale(identifier: "en"))
  let language = Locale(identifier: "pt-BR")

  // O AppModel aberto no documento preparado, levado para agora, numa pasta temporária.
  func opened(_ fixture: String, folder: TemporaryFolder) async throws -> AppModel {
    try FixtureLoader.document(named: fixture).write(to: folder.url.appending(path: "state.json"))
    let model = AppModel(engine: HexEngine(language: "pt-BR"), store: DocumentStore(directory: folder.url))
    await model.start()
    #expect(model.state.origin == .opened)
    await model.session.refresh()
    return model
  }

  // Um resumo como o motor manda, com as listas dadas em JSON; as horas em ms.
  static func summary(durationMs: Double = 1_560_000, volume: Double = 2340, unit: String = "kg", done: Int = 5,
                      prs: String = "[]", e1rm: String = "[]", compare: String = "[]") throws -> FinishSummary {
    let text = #"""
      {"id":"w","name":"Push","start":1794224040000,"end":\#(1_794_224_040_000 + durationMs),"durationMs":\#(durationMs),
       "volume":\#(volume),"unit":"\#(unit)","sets":{"done":\#(done),"work":\#(done)},"prs":\#(prs),"e1rm":\#(e1rm),
       "compare":\#(compare),"additions":[]}
      """#
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .millisecondsSince1970
    return try decoder.decode(FinishSummary.self, from: Data(text.utf8))
  }

  // Uma linha do compare: o exercício, as séries de hoje e da última vez, e o next.
  static func row(_ id: String = "0025", name: String = "supino com barra", last: String? = #"[{"w":60,"r":8},{"w":60,"r":8},{"w":60,"r":7}]"#,
                  next: String? = nil) -> String {
    #"{"id":"\#(id)","name":"\#(name)","today":[{"w":62.5,"r":8}],"last":\#(last ?? "null"),"trend":null,"next":\#(next ?? "null")}"#
  }

  func stat(_ model: FinishModel, _ id: String) -> String? {
    model.stats.first { $0.id == id }?.text
  }

  @Test func finishAsksWhenNothingIsDoneOrSetsAreLeft() async throws {           // Foco da revisão 5
    // Tudo feito: termina na hora. Faltando séries: a conta do que falta. Nada feito (o treino livre sem
    // exercício também): a pergunta do treino vazio, que vem antes da outra, como no openGym.
    #expect(FinishModel.question(done: 13, total: 13) == nil)
    #expect(FinishModel.question(done: 9, total: 13) == .setsLeft(4))
    #expect(FinishModel.question(done: 12, total: 13) == .setsLeft(1))
    #expect(FinishModel.question(done: 0, total: 13) == .nothingDone)
    #expect(FinishModel.question(done: 0, total: 0) == .nothingDone)
    #expect(portuguese.title(.setsLeft(4)) == "Ainda faltam 4 séries.")
    #expect(portuguese.title(.setsLeft(1)) == "Ainda falta 1 série.")
    #expect(portuguese.title(.nothingDone) == "Nenhuma série feita ainda.")
    #expect(portuguese.confirm(.nothingDone) == "Terminar mesmo assim"); #expect(portuguese.confirm(.setsLeft(4)) == "Terminar")
    #expect(portuguese.keepTraining == "Continuar treinando")
    #expect(english.title(.setsLeft(4)) == "4 sets still to go."); #expect(english.title(.setsLeft(1)) == "1 set still to go.")
    #expect(english.title(.nothingDone) == "No sets done yet."); #expect(english.confirm(.nothingDone) == "Finish anyway")
    #expect(portuguese.discardTitle == "Descartar este treino?")
    #expect(portuguese.discardMessage == "As séries feitas não vão para o histórico.")

    // Com o motor de verdade: o treino-em-andamento tem 5 de 13 séries feitas, e o "Terminar" pergunta sem
    // terminar nada.
    let folder = try TemporaryFolder()
    let app = try await opened("treino-em-andamento", folder: folder)
    let screen = WorkoutScreen(app: app, locale: Locale(identifier: "pt-BR"))
    await screen.ready()
    await screen.requestFinish().value
    #expect(screen.question == .setsLeft(8))
    #expect(app.session.workout != nil); #expect(screen.summary == nil); #expect(!screen.holdsCover)
    // O "Descartar" tira o treino sem ir para o histórico.
    let before = try await app.engine.home().total
    await screen.discard().value
    #expect(app.session.workout == nil); #expect(screen.summary == nil)
    #expect(try await app.engine.home().total == before)
  }

  @Test func durationBelowAndAboveAnHourAndVolumeInKgAndLb() throws {
    let short = FinishModel(summary: try Self.summary(durationMs: 48 * 60_000 + 59_000, volume: 4320), text: portuguese, language: language)
    #expect(stat(short, "duracao") == "48\u{00A0}min")
    #expect(short.stats.first?.spoken == "48 minutos")
    #expect(stat(short, "volume") == "4.320\u{00A0}kg")
    let long = FinishModel(summary: try Self.summary(durationMs: 72 * 60_000, volume: 9524.46, unit: "lb"), text: portuguese, language: language)
    #expect(stat(long, "duracao") == "1\u{00A0}h\u{00A0}12\u{00A0}min")
    #expect(long.stats.first?.spoken == "1 hora e 12 minutos")
    #expect(stat(long, "volume") == "9.524,5\u{00A0}lb")
    let english = FinishModel(summary: try Self.summary(durationMs: 72 * 60_000, volume: 4320), text: english, language: Locale(identifier: "en"))
    #expect(stat(english, "duracao") == "1h\u{00A0}12m")
    #expect(stat(english, "volume") == "4,320\u{00A0}kg")
    #expect(english.title == "Workout complete"); #expect(short.title == "Treino feito"); #expect(short.done == "Pronto")
    // O treino terminado na hora, sem relógio: 0 minutos.
    #expect(stat(FinishModel(summary: try Self.summary(durationMs: 0), text: portuguese), "duracao") == "0\u{00A0}min")
  }

  @Test func setsSingularAndPluralInBothLanguages() throws {
    for (done, pt, en) in [(1, "1\u{00A0}série", "1\u{00A0}set"), (18, "18\u{00A0}séries", "18\u{00A0}sets")] {
      let summary = try Self.summary(done: done)
      #expect(stat(FinishModel(summary: summary, text: portuguese), "series") == pt)
      #expect(stat(FinishModel(summary: summary, text: english), "series") == en)
    }
    #expect(FinishModel(summary: try Self.summary(done: 18), text: portuguese).stats.last?.spoken == "18 séries")
    #expect(portuguese.setCount(1) == "1 série"); #expect(english.setCount(18) == "18 sets")
  }

  @Test func lastAndNextLinesForEachKind() throws {
    let compare = [
      Self.row("0025", next: #"{"w":62.5,"r":8,"sets":3,"kind":"up"}"#),
      Self.row("0047", name: "supino inclinado com barra", last: #"[{"w":40,"r":10},{"w":42.5,"r":8,"f":true}]"#,
               next: #"{"w":42.5,"r":10,"sets":2,"kind":"hold"}"#),
      Self.row("0027", name: "remada curvada com barra", next: #"{"w":55,"r":8,"sets":3,"kind":"down"}"#),
      Self.row("0043", name: "agachamento com barra", next: #"{"w":80,"r":5,"sets":3,"kind":"deload"}"#),
      // A primeira vez: sem "Da última vez", e sem next fora de uma rotina.
      Self.row("0294", name: "rosca bíceps com halteres", last: nil),
      // Um exercício que não existe neste aparelho vem com o id no lugar do nome.
      Self.row("de-outro-aparelho", name: "de-outro-aparelho", last: nil, next: #"{"w":null,"r":12,"sets":3,"kind":"hold"}"#),
      // Uma prancha, só com tempo (os holds do openGym 1.4.6, que o FinishSummary não tem): fica de fora.
      #"{"id":"0715","name":"prancha lateral","today":[],"last":null,"trend":null,"next":null,"holds":[{"sec":30,"w":0,"side":"L"}]}"#,
    ]
    let model = FinishModel(summary: try Self.summary(compare: "[" + compare.joined(separator: ",") + "]"), text: portuguese, language: language)
    let lines = model.exercises.map { [$0.name, $0.last, $0.next ?? "-"] }
    #expect(lines == [
      ["Supino com barra", "Da última vez: 60\u{00A0}kg\u{00A0}× 8, 8, 7", "Na próxima: 62,5\u{00A0}kg\u{00A0}× 8\u{00A0}· mais carga"],
      ["Supino inclinado com barra", "Da última vez: 40×10 · 42,5×8\u{00A0}F", "Na próxima: 42,5\u{00A0}kg\u{00A0}× 10\u{00A0}· mesma carga"],
      ["Remada curvada com barra", "Da última vez: 60\u{00A0}kg\u{00A0}× 8, 8, 7", "Na próxima: 55\u{00A0}kg\u{00A0}× 8\u{00A0}· menos carga"],
      ["Agachamento com barra", "Da última vez: 60\u{00A0}kg\u{00A0}× 8, 8, 7", "Na próxima: 80\u{00A0}kg\u{00A0}× 5\u{00A0}· deload"],
      ["Rosca bíceps com halteres", "Primeira vez", "-"],
      ["Exercício desconhecido", "Primeira vez", "Na próxima: 12\u{00A0}repetições\u{00A0}· mesma carga"],
    ])
    #expect(model.exercises.map(\.known) == [true, true, true, true, true, false])
    let english = FinishModel(summary: try Self.summary(compare: "[" + compare[0] + "]"), text: english, language: Locale(identifier: "en"))
    #expect(english.exercises.first?.last == "Last time: 60\u{00A0}kg\u{00A0}× 8, 8, 7")
    #expect(english.exercises.first?.next == "Next time: 62.5\u{00A0}kg\u{00A0}× 8\u{00A0}· more weight")
    // O 1RM estimado vem do motor sem arredondar, e aparece com uma casa; o recorde de carga, como foi
    // registrado. Sem recorde de carga, o carimbo não aparece.
    let records = FinishModel(summary: try Self.summary(prs: #"[{"id":"0025","name":"supino com barra","w":82.5}]"#,
                                                        e1rm: #"[{"id":"0294","name":"rosca bíceps com halteres","e1rm":95.2666}]"#),
                              text: portuguese, language: language)
    #expect(records.hasRecord)
    #expect(records.records.map(\.text) == ["Supino com barra\u{00A0}· 82,5\u{00A0}kg",
                                            "Melhor 1RM estimado: Rosca bíceps com halteres\u{00A0}· 95,3\u{00A0}kg"])
    #expect(records.records.first?.spoken == "Supino com barra, 82,5 quilogramas")
    let estimateOnly = FinishModel(summary: try Self.summary(e1rm: #"[{"id":"0294","name":"rosca","e1rm":12.7}]"#), text: portuguese)
    #expect(!estimateOnly.hasRecord); #expect(estimateOnly.records.count == 1)
  }

  @Test func finishingTheFixtureShowsItsRecord() async throws {
    let folder = try TemporaryFolder()
    let app = try await opened("treino-em-andamento", folder: folder)
    let screen = WorkoutScreen(app: app, locale: Locale(identifier: "pt-BR"))
    await screen.ready()
    // O "Terminar mesmo assim" da pergunta: o finish do motor, e o resumo no lugar da tela do treino.
    await screen.finish().value
    #expect(app.session.workout == nil)
    let summary = try #require(screen.summary)
    #expect(screen.holdsCover); #expect(!screen.finishing)
    #expect(summary.name == "Push")
    // O supino de 70 kg passa dos 67,5 kg do histórico, e a rosca e o supino inclinado também passam: os três
    // recordes de carga do documento preparado, com o carimbo.
    #expect(summary.hasRecord)
    #expect(summary.records.map(\.text) == ["Supino com barra\u{00A0}· 70\u{00A0}kg", "Rosca bíceps com halteres\u{00A0}· 16\u{00A0}kg",
                                            "Supino inclinado com barra\u{00A0}· 50\u{00A0}kg"])
    #expect(stat(summary, "series") == "5\u{00A0}séries")
    #expect(stat(summary, "volume") == "2.340\u{00A0}kg")
    #expect(summary.exercises.first?.last == "Da última vez: 67,5\u{00A0}kg\u{00A0}× 8, 8, 8")
    #expect(summary.exercises.first?.next == "Na próxima: 72,5\u{00A0}kg\u{00A0}× 8\u{00A0}· mais carga")
    // O treino está no histórico, e o Início mostra ele como o último.
    #expect(try await app.engine.home().last?.id == "w-2026-11-09-push")
    // O "Pronto" fecha a tela, e o resumo sai.
    screen.clearSummary()
    #expect(!screen.holdsCover); #expect(screen.model == nil)
  }
}
