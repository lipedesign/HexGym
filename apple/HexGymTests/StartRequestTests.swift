// Os testes da Siri sem tela (Task 15 do plano da fase 3, issue #144), os quatro do passo 1 de lá: as
// quatro decisões do StartRequest.decide; a RoutineQuery lendo a lista de uma pasta temporária e achando a
// rotina pelo id e pelo nome; a lista das rotinas gravada depois de criar uma rotina, com o motor de
// verdade; e uma rotina pedida que não existe mais, que abre o Início (Foco da revisão 5).
//
// Nenhum teste grava no App Group: a lista vai para uma pasta temporária (TemporaryFolder, do
// AppModelTests).
//
// O alvo roda dentro do app (TEST_HOST).
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs) xcodebuild -project apple/HexGym.xcodeproj -scheme HexGym \
//     -destination id=<udid> -derivedDataPath apple/DerivedData -parallel-testing-enabled NO \
//     -only-testing:HexGymTests/StartRequestTests test

import Foundation
import HexEngine
import HexStore
import Testing
@testable import HexGym

@Suite @MainActor struct StartRequestTests {
  let folder: TemporaryFolder

  init() throws {
    folder = try TemporaryFolder()
  }

  // Um resumo do motor com o hoje e o treino em andamento pedidos; o resto não muda a decisão.
  func summary(status: String, today: [String] = [], active: Bool = false) throws -> HomeSummary {
    let todays = today.map { #"{"id":"\#($0)","name":"\#($0)","glyph":"barbell"}"# }.joined(separator: ",")
    let running = active ? #"{"name":"Push","start":1794225600000,"done":2,"total":13}"# : "null"
    let text = #"""
      {"today":{"date":"2026-11-09","status":"\#(status)","routines":[\#(todays)]},"active":\#(running),"week":[],
       "streakWeeks":0,"weekCount":0,"total":0,"last":null,"next":null}
      """#
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .millisecondsSince1970
    return try decoder.decode(HomeSummary.self, from: Data(text.utf8))
  }

  @Test func theFourDecisions() throws {
    let routines = ["r-push", "r-pull", "r-legs"]
    let today = StartRequest(routine: nil)
    let pull = StartRequest(routine: "r-pull")
    // Com um treino em andamento, abre ele, com ou sem rotina pedida.
    let running = try summary(status: "planned", today: ["r-push"], active: true)
    #expect(today.decide(home: running, routines: routines) == .resume)
    #expect(pull.decide(home: running, routines: routines) == .resume)
    // Com uma rotina pedida, começa ela, também num dia de treino de outra rotina e num dia de descanso.
    #expect(pull.decide(home: try summary(status: "planned", today: ["r-push"]), routines: routines) == .start(["r-pull"]))
    #expect(pull.decide(home: try summary(status: "rest"), routines: routines) == .start(["r-pull"]))
    // Sem rotina pedida, começa as de hoje, na ordem do dia.
    #expect(today.decide(home: try summary(status: "planned", today: ["r-pull", "r-legs"]), routines: routines) == .start(["r-pull", "r-legs"]))
    // Sem nada para hoje (descanso, nada marcado, o treino de hoje feito), abre o Início (Foco da revisão 5).
    for status in ["rest", "none", "done"] {
      #expect(today.decide(home: try summary(status: status), routines: routines) == .chooseOnHome, "\(status)")
    }
    // O app sem rotinas também abre o Início, onde está o "Começar treino livre".
    #expect(today.decide(home: try summary(status: "none"), routines: []) == .chooseOnHome)
  }

  @Test func theQueryFindsARoutineByIDAndByName() async throws {
    let list = RoutineList(directory: folder.url.appending(path: "intents", directoryHint: .isDirectory))
    let query = RoutineQuery(list: list)
    // Sem arquivo, nenhuma rotina, sem erro.
    #expect(try await query.suggestedEntities().isEmpty)
    try list.write([
      RoutineListItem(id: "r-push", name: "Push"),
      RoutineListItem(id: "r-biceps", name: "Bíceps e costas"),
      RoutineListItem(id: "r-pushup", name: "Push-up"),
    ])
    #expect(try await query.suggestedEntities().map(\.id) == ["r-push", "r-biceps", "r-pushup"])
    // Pelo id, na ordem pedida, e sem o que não existe.
    #expect(try await query.entities(for: ["r-pushup", "r-velha", "r-push"]).map(\.name) == ["Push-up", "Push"])
    // Pelo nome: o igual ganha, sem maiúsculas nem acentos; senão, os que contêm o que foi dito.
    #expect(try await query.entities(matching: "PUSH").map(\.id) == ["r-push"])
    #expect(try await query.entities(matching: " biceps ").map(\.id) == ["r-biceps"])
    #expect(try await query.entities(matching: "costas").map(\.id) == ["r-biceps"])
    #expect(try await query.entities(matching: "pull").isEmpty)
    // A entidade mostra o nome da rotina.
    let push = try #require(try await query.entities(for: ["r-push"]).first)
    #expect(String(localized: push.displayRepresentation.title) == "Push")
  }

  @Test func theListIsWrittenAfterCreatingARoutine() async throws {
    let list = RoutineList(directory: folder.url.appending(path: "intents", directoryHint: .isDirectory))
    let model = AppModel(engine: HexEngine(), store: DocumentStore(directory: folder.url), routineList: list)
    await model.start()
    #expect(model.state.origin == .created)
    // O documento novo abre sem rotina, e a lista do arquivo, que não existe, já é a dele: nada é gravado.
    await model.flush()
    let before = try await model.engine.routines().map { RoutineListItem(id: $0.id, name: $0.name) }
    #expect(before.isEmpty)
    #expect(!FileManager.default.fileExists(atPath: list.file.path(percentEncoded: false)))
    // Criar uma rotina grava a lista, com o id que o motor deu.
    _ = try await model.perform(.createRoutine(name: "Push"))
    await model.flush()
    #expect(FileManager.default.fileExists(atPath: list.file.path(percentEncoded: false)))
    let push = try #require(try await model.engine.routines().last)
    #expect(push.name == "Push")
    #expect(list.read() == before + [RoutineListItem(id: push.id, name: "Push")])
    // Trocar o nome também; trocar o ícone, não, porque a lista não tem ícone.
    _ = try await model.perform(.renameRoutine(id: push.id, name: "Peito"))
    await model.flush()
    #expect(list.read().last == RoutineListItem(id: push.id, name: "Peito"))
    #expect(!AppModel.changesRoutineList(.setRoutineGlyph(id: push.id, glyph: "squat")))
    // E a RoutineQuery acha a rotina nova pelo nome, como a Siri vai pedir.
    #expect(try await RoutineQuery(list: list).entities(matching: "peito").map(\.id) == [push.id])
  }

  @Test func aRoutineThatNoLongerExistsOpensHome() async throws {
    let list = RoutineList(directory: folder.url.appending(path: "intents", directoryHint: .isDirectory))
    let model = AppModel(engine: HexEngine(), store: DocumentStore(directory: folder.url), routineList: list)
    await model.start()
    _ = try await model.perform(.createRoutine(name: "Push"))
    let push = try #require(try await model.engine.routines().last)
    let request = StartRequest(routine: push.id)
    #expect(request.decide(home: try await model.engine.home(), routines: try await model.engine.routines().map(\.id)) == .start([push.id]))
    // A rotina sai do documento depois de a Siri aprender o nome dela: o pedido abre o Início, sem começar
    // nada, e a lista da Siri perde a rotina.
    _ = try await model.perform(.deleteRoutine(id: push.id))
    #expect(request.decide(home: try await model.engine.home(), routines: try await model.engine.routines().map(\.id)) == .chooseOnHome)
    await model.flush()
    #expect(!list.read().contains { $0.id == push.id })
  }
}
