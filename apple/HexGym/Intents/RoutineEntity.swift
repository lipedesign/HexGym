// As rotinas para a Siri e os Atalhos (Task 15 do plano da fase 3, issue #144): a RoutineEntity é o
// parâmetro da frase "Começar Push no HexGym", com o id e o nome da rotina.
//
// O documento fica dentro do motor, e o motor só abre com o app. Por isso a RoutineQuery não lê o
// documento: ela lê a lista das rotinas que o AppModel grava no App Group, em intents/routines.json, só o
// id e o nome de cada uma, na ordem da lista. O AppModel grava a lista quando o documento abre e depois de
// cada ação que muda as rotinas (criar, renomear, duplicar, mover, apagar, desfazer e o plano pronto), e
// então pede ao sistema que leia os parâmetros de novo (HexGymShortcuts.updateAppShortcutParameters), para
// a frase com a rotina conhecer os nomes novos.
//
// A busca por nome não liga para maiúsculas nem acentos: "push", "Push" e "PUSH" acham a mesma rotina, e
// "biceps" acha "Bíceps".

import AppIntents
import Foundation
import HexStore
import os

nonisolated struct RoutineEntity: AppEntity {
  static var typeDisplayRepresentation: TypeDisplayRepresentation { "Routine" }
  static var defaultQuery: RoutineQuery { RoutineQuery() }

  let id: String
  let name: String

  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}

// Uma rotina na lista do App Group: só o id e o nome.
nonisolated struct RoutineListItem: Codable, Equatable, Sendable {
  let id: String
  let name: String
}

// A lista das rotinas para a Siri, num arquivo da pasta dada: intents/routines.json no App Group, ou uma
// pasta temporária nos testes.
nonisolated struct RoutineList: Sendable {
  let directory: URL

  var file: URL { directory.appending(path: "routines.json") }

  private static let logger = Logger(subsystem: "app.hexgym", category: "siri")

  // A pasta intents do App Group, ou nil quando ele não abre (o appGroupDirectory diz no log por quê).
  static func appGroup() -> RoutineList? {
    (try? DocumentStore.appGroupDirectory()).map { RoutineList(directory: $0.appending(path: "intents", directoryHint: .isDirectory)) }
  }

  // A lista gravada. Sem arquivo, ou com um arquivo que não abre, a lista vazia: a Siri só não conhece as
  // rotinas até a próxima gravação. Um arquivo que existe e não abre vai para o log.
  func read() -> [RoutineListItem] {
    guard FileManager.default.fileExists(atPath: file.path(percentEncoded: false)) else { return [] }
    do {
      return try JSONDecoder().decode([RoutineListItem].self, from: Data(contentsOf: file))
    } catch {
      Self.logger.error("não deu para ler a lista das rotinas da Siri: \(String(describing: error), privacy: .private)")
      return []
    }
  }

  // Grava a lista, criando a pasta, de uma vez: quem lê ao mesmo tempo vê a de antes ou a nova.
  func write(_ items: [RoutineListItem]) throws {
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys]
    try encoder.encode(items).write(to: file, options: .atomic)
  }
}

// As rotinas da lista: pelo id (a Siri guarda o id da rotina escolhida), pelo nome (o que a pessoa disse
// ou escreveu) e todas, como sugestões, na ordem da lista.
nonisolated struct RoutineQuery: EntityStringQuery {
  // nil: o App Group não abriu, e não há rotina.
  var list: RoutineList?

  init() {
    list = RoutineList.appGroup()
  }

  init(list: RoutineList?) {
    self.list = list
  }

  func entities(for identifiers: [RoutineEntity.ID]) async throws -> [RoutineEntity] {
    let byID = Dictionary(all().map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
    return identifiers.compactMap { byID[$0] }
  }

  func entities(matching string: String) async throws -> [RoutineEntity] {
    let wanted = Self.folded(string)
    guard !wanted.isEmpty else { return all() }
    let routines = all()
    // Primeiro o nome igual; senão, os nomes que contêm o que foi dito.
    let exact = routines.filter { Self.folded($0.name) == wanted }
    return exact.isEmpty ? routines.filter { Self.folded($0.name).contains(wanted) } : exact
  }

  func suggestedEntities() async throws -> [RoutineEntity] {
    all()
  }

  private func all() -> [RoutineEntity] {
    (list?.read() ?? []).map { RoutineEntity(id: $0.id, name: $0.name) }
  }

  // Sem maiúsculas, sem acentos e sem espaços nas pontas.
  private static func folded(_ text: String) -> String {
    text.trimmingCharacters(in: .whitespacesAndNewlines)
      .folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
  }
}
