// As medidas do corpo (Task 2 do plano da frente B da fase 5), do measure.js: a tela de medidas, o
// histórico e a folha de editar uma medição. Toda a regra fica no JS do openGym (seção 8.2 do design
// doc): as unidades de cada medida, a conversão para a unidade de mostrar, a pressão arterial, as
// medidas para escolher e a diferença para a anterior. O Swift só pede a leitura e decodifica a
// resposta nestes modelos pequenos. As medições, os campos e o measureUnit mudam pelas ações do apply
// (Actions.swift).
//
// Toda medida vem na unidade de mostrar dela (o unit do campo): o comprimento em cm ou in pelo
// measureUnit do perfil (ou pelo kg ou lb do peso, sem ele), o campo próprio na unidade que ele
// escolheu, a gordura em %, a pressão em mmHg e o pulso em bpm. A chave de uma medida é a do openGym
// ("waist"), "other:<id>" num campo próprio, ou "pair:bp" para a pressão arterial como uma leitura só.

import Foundation

// Uma medida para "Gerenciar medidas": as do openGym na ordem dele e depois as próprias.
public struct MeasurementField: Codable, Equatable, Hashable, Sendable {
  public let key: String
  public let id: String?           // o id do campo próprio, nil numa medida do openGym
  public let name: String          // o nome no idioma do motor, ou o que a pessoa deu
  public let group: String         // o grupo da folha do openGym (Tronco, Braços, Pernas, Outros, Saúde)
  public let unit: String          // "cm", "in", "%", "kg", "lb", "none", "mmHg" ou "bpm"
  public let unitLabel: String     // o que vai depois do número, vazio num campo sem unidade
  public let custom: Bool
  public let enabled: Bool
  public let hasData: Bool
  public let pair: String?         // "bp" na sistólica, na diastólica e no pulso, que ligam juntos
  public let units: [String]?      // as unidades que o campo próprio ainda pode escolher
}

// Uma medida da folha ou da escolha da tela: a chave, o nome e a unidade de mostrar.
public struct MeasurementChoice: Codable, Equatable, Hashable, Sendable {
  public let key: String, name: String, unit: String, unitLabel: String, custom: Bool
}

// Uma medição do histórico, da mais nova para a mais antiga: quantas medidas tem (a pressão conta
// uma), a nota e a prévia, com a pressão e o pulso primeiro e até três medidas ligadas, cada uma no
// texto pronto ("80,4 cm", "150/95").
public struct MeasurementEntrySummary: Codable, Equatable, Sendable {
  public struct Preview: Codable, Equatable, Sendable { public let key: String, name: String, text: String }
  public let d: String
  public let count: Int
  public let note: String?
  public let preview: [Preview]
}

// A tela de medidas, com a medida escolhida.
public struct MeasurementsSummary: Codable, Equatable, Sendable {
  // O último valor da medida, com o texto pronto e, na pressão, o pulso do mesmo dia.
  public struct Latest: Codable, Equatable, Sendable {
    public let d: String, y: Double, text: String, pulse: Double?
  }
  public struct Previous: Codable, Equatable, Sendable { public let d: String, y: Double }
  // Um ponto do gráfico, no meio-dia local do dia. Na pressão, a sistólica em y e a diastólica em y2;
  // um dia que só tem uma das duas fica com a outra nil. Nas outras medidas, y sempre vem e y2 é nil.
  public struct Point: Codable, Equatable, Sendable { public let t: Date, d: String, y: Double?, y2: Double? }

  public let lengthUnit: String           // "cm" ou "in"
  public let fields: [MeasurementField]
  public let available: [MeasurementChoice] // as medidas para escolher: as ligadas e as que têm dado
  public let key: String?                   // a escolhida, ou nil sem nada para escolher
  public let latest: Latest?
  public let previous: Previous?
  public let delta: Double?                 // a diferença para a anterior, nil na pressão
  public let points: [Point]
  public let entries: [MeasurementEntrySummary]
}

// A folha de editar a medição de um dia: os campos dela (os ligados e os que têm valor nesse dia) e
// os valores na unidade de mostrar de cada um, nil no campo vazio.
public struct MeasurementForm: Codable, Equatable, Sendable {
  public let d: String
  public let fields: [MeasurementChoice]
  public let values: [String: Double?]
  public let note: String?
}

extension HexEngine {
  // A tela de medidas com a medida da chave (nil para a do openGym: a cintura, ou a primeira), os
  // pontos dos últimos range dias (0 para tudo), no instante now.
  public func measurements(key: String?, range: Int, now: Date = .now) throws -> MeasurementsSummary {
    try decodedMeasure(run("measurements", [key ?? NSNull(), range, Self.ms(now)]))
  }

  // A folha de editar a medição do dia ("2026-12-07"), ou nil quando o dia não tem.
  public func measurementEntry(day: String) throws -> MeasurementForm? {
    try decodedMeasure(run("measurementEntry", [day]))
  }

  // A resposta do motor num modelo, com as horas em ms. Um texto que não decodifica é erro do motor,
  // com o que faltou.
  private func decodedMeasure<T: Decodable>(_ data: Data) throws -> T {
    do {
      return try Self.sessionDecoder.decode(T.self, from: data)
    } catch {
      throw EngineError.javaScript("HexEngine: a resposta não é um \(T.self): \(error)")
    }
  }
}
