// Os testes do conteúdo da Live Activity (Task 13 do plano da fase 3, issue #142), os três do passo 1:
// o conteúdo vai e volta pelo JSONEncoder, com 8 séries no ahead e nomes de 40 letras ele cabe nos 4 KB
// do ActivityKit, e um conteúdo sem descanso não tem fim de descanso. Rodam no Mac, sem o ActivityKit.

import Foundation
import Testing
@testable import HexLive

@Suite struct WorkoutActivityTests {
  // Uma série do treino, com o nome e o aviso no tamanho dado.
  func item(_ index: Int, letters: Int = 16, alert: Bool = true) -> WorkoutActivityContent.Ahead {
    let name = String(repeating: "Supino ", count: letters / 7 + 1).prefix(letters)
    return WorkoutActivityContent.Ahead(
      entry: index / 3, set: index % 3, exId: String(format: "%04d", 25 + index / 3), exercise: String(name),
      setLine: "Série \(index % 3 + 1) de 3 · 62,5 kg × 10", place: "\(index % 3 + 1)/3", restAfter: 90,
      alertBody: alert ? "Agora: \(name), série \(index % 3 + 2) de 3." : nil)
  }

  func content(ahead: Int, letters: Int = 16, resting: Bool = true) -> WorkoutActivityContent {
    let ends = Date(timeIntervalSince1970: 1_794_000_000.25)
    return WorkoutActivityContent(
      name: String(repeating: "P", count: letters), cur: item(0, letters: letters), done: 4, total: 18,
      restEndsAt: resting ? ends : nil, restTotal: resting ? 90 : nil, alertTitle: "Descanso acabou",
      alertBody: resting ? "Agora: Supino com barra, série 2 de 3." : nil,
      ahead: (1...max(ahead, 1)).prefix(ahead).map { item($0, letters: letters, alert: $0 < ahead) })
  }

  @Test func theContentRoundTripsThroughJSON() throws {
    let original = content(ahead: 3)
    let decoded = try JSONDecoder().decode(WorkoutActivityContent.self, from: JSONEncoder().encode(original))
    #expect(decoded == original)
    #expect(decoded.cur?.exId == "0025"); #expect(decoded.ahead.map(\.exId) == ["0025", "0025", "0026"])
    #expect(decoded.ahead.last?.alertBody == nil); #expect(decoded.cur?.place == "1/3")
    // As horas também voltam iguais com o codificador em ms, como o motor troca.
    let encoder = JSONEncoder(); encoder.dateEncodingStrategy = .millisecondsSince1970
    let decoder = JSONDecoder(); decoder.dateDecodingStrategy = .millisecondsSince1970
    #expect(try decoder.decode(WorkoutActivityContent.self, from: encoder.encode(original)) == original)
  }

  // O limite do ActivityKit é de 4 KB, somados os atributos. Oito séries no ahead (o LIVE_AHEAD do motor)
  // com nomes de 40 letras cabem no teto do conteúdo sem perder nenhuma, e um conteúdo maior encolhe o
  // ahead do fim até caber, com a última que fica sem o aviso da seguinte.
  @Test func eightSetsAheadWithFortyLetterNamesFitInFourKilobytes() throws {
    let full = content(ahead: 8, letters: 40)
    #expect(full.cur?.exercise.count == 40); #expect(full.ahead.count == 8)
    #expect(full.encodedSize < 4_096); #expect(full.encodedSize <= WorkoutActivityContent.maxBytes)
    #expect(full.fitting() == full)

    let huge = content(ahead: 8, letters: 200)
    #expect(huge.encodedSize > WorkoutActivityContent.maxBytes)
    let fitted = huge.fitting()
    #expect(fitted.encodedSize <= WorkoutActivityContent.maxBytes)
    #expect(fitted.ahead.count < 8); #expect(fitted.ahead == Array(huge.ahead.prefix(fitted.ahead.count - 1)) + [fitted.ahead.last!])
    #expect(fitted.ahead.last?.alertBody == nil); #expect(fitted.cur == huge.cur)
  }

  @Test func aContentWithoutRestHasNoRestEnd() throws {
    let idle = content(ahead: 2, resting: false)
    #expect(idle.restEndsAt == nil); #expect(idle.restTotal == nil)
    let json = try #require(String(data: JSONEncoder().encode(idle), encoding: .utf8))
    #expect(!json.contains("restEndsAt\":")); #expect(!idle.isResting(at: .distantPast))
    #expect(idle.restInterval(now: .now) == nil)

    // Com descanso, ele conta até o fim, e o intervalo começa no fim menos o total.
    let resting = content(ahead: 2)
    let ends = try #require(resting.restEndsAt)
    #expect(resting.isResting(at: ends.addingTimeInterval(-1))); #expect(!resting.isResting(at: ends))
    #expect(resting.restInterval(now: ends.addingTimeInterval(-30)) == ends.addingTimeInterval(-90)...ends)
  }
}
