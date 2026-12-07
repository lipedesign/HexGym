// O que o iPhone manda ao Watch (Task 4 do plano da fase 4, issue #245): o mesmo dicionário no
// contexto da aplicação (updateApplicationContext) e por mensagem (sendMessage), com três chaves:
//   - "snapshot": o resumo do treino em texto JSON, o Snapshot do WatchCore (protocolo 2 do openGym
//     1.4.6, escolha 2), que o WatchStore decodifica;
//   - "at": o carimbo do SnapshotOrder, o relógio do iPhone em segundos, como o stampSnapshot de lá;
//     um resumo mais velho que o último aplicado é largado;
//   - "theme": o tema do iPhone, o rawValue do HexTheme (escolha 15).
// Um dicionário sem o "snapshot" não é um resumo (a resposta de um ping, por exemplo) e dá nil.
//
// nonisolated: o WCSessionDelegate lê o contexto na fila dele, antes de passar para a thread principal.
import Foundation
import WatchCore

nonisolated struct WatchContext: Equatable, Sendable {
  let snapshot: String
  let at: Double?
  let theme: String?

  init?(_ dictionary: [String: Any]) {
    guard let snapshot = dictionary["snapshot"] as? String else { return nil }
    self.snapshot = snapshot
    at = SnapshotOrder.stamp(dictionary)
    theme = dictionary["theme"] as? String
  }

  // Para os testes e os estados preparados: o mesmo que o dicionário daria.
  init(snapshot: String, at: Double? = nil, theme: String? = nil) {
    self.snapshot = snapshot
    self.at = at
    self.theme = theme
  }
}
