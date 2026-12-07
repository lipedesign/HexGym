// O resumo que o iPhone manda ao Apple Watch (Task 2 do plano da fase 4), do watch.js. Toda a regra fica
// no JS (seção 8.2 do design doc): o resumo do protocolo 2 do openGym 1.4.6, com o treino de hoje, as
// outras rotinas, o treino em andamento e o descanso, cortado em 48 KB. O Swift só codifica as
// preferências do Watch e o estado da conversa, que ficam no aparelho e nunca no documento, e recebe o
// resumo como texto JSON pronto, que vai ao Watch como está (Restrições globais, "O motor").
//
// Toda hora vai em ms desde 1970 no JSON (o now, o restAt e o activeAt).

import Foundation

// O que o Watch mostra durante o treino ("No Watch, mostrar", nos Ajustes do iPhone), com os padrões
// do SHOW_DEFAULTS do openGym 1.4.6 (watch-settings.js:25), sem a animação e as zonas, que vão sempre
// desligadas (escolhas 13 e 16). O rest é "ring" (o anel com o tempo) ou "plain" (só o tempo).
public struct WatchShowPrefs: Codable, Equatable, Sendable {
  public var hr = true, last = true, kcal = true, next = true
  public var rest = "ring"

  public init(hr: Bool = true, last: Bool = true, kcal: Bool = true, next: Bool = true, rest: String = "ring") {
    (self.hr, self.last, self.kcal, self.next, self.rest) = (hr, last, kcal, next, rest)
  }
}

// As preferências do Watch e o estado da conversa que o resumo leva, no JSON que o watch.js lê. Os
// padrões são os do WATCH_DEFAULTS do openGym (watch-settings.js:26). O crown é o de lá, que a página
// do HexGym não lê. O discarded são os ids dos treinos descartados há menos de 12 h, o acked os últimos
// 80 ids de eventos aplicados, o restAt a última mudança do descanso no iPhone e o activeAt a última vez
// que o treino foi usado no iPhone (Task 5). Um activeAt nil fica de fora do JSON.
public struct WatchExtras: Encodable, Sendable {
  public var enabled: Bool, health: Bool, restHaptics: Bool
  public var crown = "reps"
  public var show: WatchShowPrefs
  public var discarded: [String]
  public var acked: [String]
  public var restAt: Double
  public var activeAt: Double?

  public init(
    enabled: Bool = true, health: Bool = true, restHaptics: Bool = true, crown: String = "reps", show: WatchShowPrefs = WatchShowPrefs(),
    discarded: [String] = [], acked: [String] = [], restAt: Double = 0, activeAt: Double? = nil
  ) {
    (self.enabled, self.health, self.restHaptics, self.crown, self.show) = (enabled, health, restHaptics, crown, show)
    (self.discarded, self.acked, self.restAt, self.activeAt) = (discarded, acked, restAt, activeAt)
  }
}

extension HexEngine {
  // O resumo do documento aberto para o Watch, no instante now: o texto JSON já cortado em 48 KB, com
  // cada caractere fora do ASCII escrito como \uXXXX, para ir pelo WatchConnectivity como está. Não muda
  // o documento.
  public func watchSnapshot(_ extras: WatchExtras, now: Date = .now) throws -> String {
    let text = String(decoding: try JSONEncoder().encode(extras), as: UTF8.self)
    return String(decoding: try run("watchSnapshot", [text, Self.ms(now)]), as: UTF8.self)
  }

  // Dá um sid a cada série do treino em andamento que não tem, numa mudança carimbada com o now, antes
  // de o Watch ouvir dele. Devolve se o documento mudou: com true, o app grava o documento.
  public func watchSetIds(now: Date = .now) throws -> Bool {
    let data = try run("watchSetIds", [Self.ms(now)])
    guard let changed = try? JSONDecoder().decode(Bool.self, from: data)
    else { throw EngineError.javaScript("HexEngine: o watchSetIds devolveu \(String(decoding: data, as: UTF8.self))") }
    return changed
  }
}
