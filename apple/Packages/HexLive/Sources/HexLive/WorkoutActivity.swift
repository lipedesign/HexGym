// O que a Live Activity do treino leva (Task 13 do plano da fase 3, issue #142). O conteúdo é o estado
// que muda a cada série: o exercício e a linha da série que o "Série feita" marca (o cur), as séries
// feitas e o total, o descanso que conta, os textos do aviso do descanso e as séries que vêm depois (o
// ahead), para os botões da Task 14 andarem sozinhos com o app fechado. Os atributos são o que fica
// parado a vida toda dela: o id do treino, o começo e o tema do aparelho na hora de começar.
//
// O ponto de partida é o código do openGym (seção 8.6 do design doc): o WorkoutActivityAttributes de
// frontend/ios/App/App/WorkoutActivity.swift, com o SetInfo (exId, entryIdx, setIdx, exName, setLine,
// restAfter) e o ContentState (name, cur, ahead, restEndsAt, restTotal, done, total). Aqui só fica o
// que a Live Activity do HexGym desenha e o que os botões precisam: nada de imagem de exercício (seção
// 8.8), nada de pausa de descanso nem de série com tempo correndo sozinha (fase 5).
//
// O done e o total contam linhas, como o buildLiveActivity do openGym e o liveActivity() do motor: o
// "Série feita" da Live Activity marca uma linha e soma uma (comentário da Task 4 na issue). O exId vai
// no cur e em cada série do ahead, para um toque achar a série quando adicionar, trocar ou remover um
// exercício mudou as posições (o entryIndexOf do openGym).

import Foundation
#if canImport(ActivityKit) && os(iOS)
import ActivityKit
#endif

public struct WorkoutActivityContent: Codable, Hashable, Sendable {
  // Uma série na Live Activity: a posição dela no treino (a entrada e a série), o id do exercício, o
  // nome do exercício com as maiúsculas da tela do openGym ("Supino Com Barra"), a linha da série
  // ("Série 2 de 3 · 60 kg × 8"), o lugar dela no exercício para a ilha compacta ("2/3", ou "A1" num
  // aquecimento), o descanso que vem depois dela em segundos (0 sem descanso) e o corpo do aviso desse
  // descanso, que nomeia a série seguinte da lista; na última da lista, sem a seguinte, nil.
  public struct Ahead: Codable, Hashable, Sendable {
    public let entry: Int, set: Int
    public let exId: String
    public let exercise: String, setLine: String
    public let place: String
    public let restAfter: Int
    public let alertBody: String?

    public init(entry: Int, set: Int, exId: String, exercise: String, setLine: String, place: String, restAfter: Int, alertBody: String?) {
      (self.entry, self.set, self.exId, self.exercise, self.setLine) = (entry, set, exId, exercise, setLine)
      (self.place, self.restAfter, self.alertBody) = (place, restAfter, alertBody)
    }
  }

  // O nome do treino ("Push").
  public let name: String
  // A série que o "Série feita" marca; nil quando todas estão feitas. O ahead são as que vêm depois dela.
  public let cur: Ahead?
  public let done: Int, total: Int
  // O descanso que conta: o fim e o total em segundos. Sem descanso, ou na pausa de trocar de lado, nil.
  public let restEndsAt: Date?, restTotal: Int?
  // O texto do aviso do descanso que conta agora, já no idioma do app (Task 9), para os botões da Task 14
  // reagendarem sem catálogo próprio. O título é sempre "Descanso acabou": a Live Activity não mostra a
  // pausa de trocar de lado. O corpo nomeia o cur, a série que vem depois do descanso; sem cur, nil.
  public let alertTitle: String, alertBody: String?
  public let ahead: [Ahead]

  public init(name: String, cur: Ahead?, done: Int, total: Int, restEndsAt: Date?, restTotal: Int?,
              alertTitle: String, alertBody: String?, ahead: [Ahead]) {
    (self.name, self.cur, self.done, self.total) = (name, cur, done, total)
    (self.restEndsAt, self.restTotal, self.alertTitle, self.alertBody, self.ahead) = (restEndsAt, restTotal, alertTitle, alertBody, ahead)
  }

  // O tamanho que o ActivityKit aceita, somados os atributos e o conteúdo, é de 4 KB. O conteúdo fica
  // abaixo deste teto, que deixa folga para os atributos (o id do treino, o começo e o tema).
  public static let maxBytes = 3_800

  // O conteúdo em JSON, como o ActivityKit guarda, em bytes.
  public var encodedSize: Int {
    (try? JSONEncoder().encode(self).count) ?? Int.max
  }

  // O conteúdo dentro do teto: o ahead encolhe do fim até caber, como o liveActivity() do motor faz com
  // o modelo dele. A última série que fica perde o corpo do aviso, porque a seguinte dela saiu da lista.
  public func fitting(maxBytes: Int = Self.maxBytes) -> WorkoutActivityContent {
    var content = self
    while content.encodedSize > maxBytes, !content.ahead.isEmpty {
      var ahead = Array(content.ahead.dropLast())
      if let last = ahead.popLast() { ahead.append(last.withoutAlert) }
      let cur = ahead.isEmpty ? content.cur?.withoutAlert : content.cur
      content = WorkoutActivityContent(
        name: content.name, cur: cur, done: content.done, total: content.total, restEndsAt: content.restEndsAt,
        restTotal: content.restTotal, alertTitle: content.alertTitle, alertBody: content.alertBody, ahead: ahead)
    }
    return content
  }

  // O descanso conta ainda no instante dado.
  public func isResting(at now: Date) -> Bool {
    guard let restEndsAt else { return false }
    return restEndsAt > now
  }

  // O intervalo do descanso, do começo ao fim, para o Text(timerInterval:) e o ProgressView(timerInterval:)
  // contarem sozinhos na Live Activity. Sem descanso, nil; um total que não bate com o fim começa no agora.
  public func restInterval(now: Date) -> ClosedRange<Date>? {
    guard let restEndsAt else { return nil }
    let start = restEndsAt.addingTimeInterval(-Double(max(restTotal ?? 0, 0)))
    let from = min(start, now, restEndsAt)
    return from...restEndsAt
  }
}

extension WorkoutActivityContent.Ahead {
  var withoutAlert: Self {
    Self(entry: entry, set: set, exId: exId, exercise: exercise, setLine: setLine, place: place, restAfter: restAfter, alertBody: nil)
  }
}

#if canImport(ActivityKit) && os(iOS)
// Os atributos da Live Activity: o id do treino (o active.id do documento), o começo dele e o tema do
// aparelho na hora de começar (o rawValue do HexTheme do HexDesign, que este pacote não importa). Um
// treino novo, ou um tema trocado, pede uma Live Activity nova (WorkoutActivityController no app).
public struct WorkoutActivityAttributes: ActivityAttributes {
  public typealias ContentState = WorkoutActivityContent
  public let workoutID: String, start: Date, theme: String

  public init(workoutID: String, start: Date, theme: String) {
    (self.workoutID, self.start, self.theme) = (workoutID, start, theme)
  }
}
#endif
