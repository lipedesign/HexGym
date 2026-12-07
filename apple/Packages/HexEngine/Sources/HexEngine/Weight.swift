// O peso do corpo (Task 1 do plano da frente B da fase 5), do weight.js: o resumo do Progresso e do
// Início, a folha de pesar, a pergunta antes do treino e a pesagem longe da última. Toda a regra fica
// no JS do openGym (seção 8.2 do design doc): as várias pesagens de um dia e o valor do dia, as
// semanas, o ritmo e o corredor, a meta. O Swift só pede a leitura e decodifica a resposta nestes
// modelos pequenos. As pesagens, a meta e o ritmo mudam pelas ações do apply (Actions.swift).
//
// Todo peso vem na unidade do perfil (o unit do resumo), e as horas de um ponto ou da última pesagem
// vêm em ms e viram Date aqui.

import Foundation

// Uma pesagem dentro do dia: o id, a hora local ("07:10", ou nil numa pesagem antiga sem hora), o
// peso e a origem (nil quando foi digitada; "health" ou o arquivo quando foi lida de fora).
public struct WeighInReading: Codable, Equatable, Hashable, Sendable {
  public let id: String
  public let at: String?
  public let w: Double
  public let src: String?
  public init(id: String, at: String?, w: Double, src: String?) { (self.id, self.at, self.w, self.src) = (id, at, w, src) }
}

// Um dia com pesagem: o valor do dia (pela regra do perfil, a primeira, a média ou a última) e as
// pesagens dele, pela hora.
public struct WeighInDay: Codable, Equatable, Hashable, Sendable {
  public let d: String
  public let w: Double
  public let readings: [WeighInReading]
  public init(d: String, w: Double, readings: [WeighInReading]) { (self.d, self.w, self.readings) = (d, w, readings) }
}

// Uma semana da lista das pesagens, da mais nova para a mais antiga: o dia em que ela começa (o
// weekStart do perfil), a média, quantos dias têm pesagem, a diferença da média para a semana
// anterior com pesagem (nil na primeira) e os dias, do mais novo para o mais antigo.
public struct WeightWeek: Codable, Equatable, Sendable {
  public let key: String
  public let avg: Double
  public let n: Int
  public let delta: Double?
  public let days: [WeighInDay]
}

// O ritmo semanal das pesagens das últimas três semanas. Sem enough, faltam pesagens (6 em pelo menos
// 10 dias), e o perWeek e o pct vêm nil. O status é o lugar do ritmo no corredor da meta: "in",
// "fast", "slow", "off" (só na meta de manter), ou nil sem meta ou sem enough.
public struct WeightRate: Codable, Equatable, Sendable {
  public let enough: Bool
  public let n: Int
  public let perWeek: Double?     // na unidade do perfil por semana
  public let pct: Double?         // em por cento do peso por semana
  public let status: String?
}

// A meta do ritmo semanal, como o openGym grava: dir "lose", "gain" ou "hold", by "%" (do peso) ou
// "w" (a unidade do perfil), e lo e hi como tamanhos, sem sinal ("perder de 0,5 a 1 por semana").
// Na de manter, o lo é 0 e vale o ±hi.
public struct RateGoal: Codable, Equatable, Hashable, Sendable {
  public let dir: String
  public let by: String
  public let lo: Double
  public let hi: Double
  public init(dir: String, by: String, lo: Double, hi: Double) { (self.dir, self.by, self.lo, self.hi) = (dir, by, lo, hi) }
}

// O resumo do peso para o Progresso e o Início.
public struct BodyweightSummary: Codable, Equatable, Sendable {
  // A última pesagem: o dia, o valor do dia e o instante dela.
  public struct Latest: Codable, Equatable, Sendable {
    public let d: String, w: Double, t: Date
    public init(d: String, w: Double, t: Date) { (self.d, self.w, self.t) = (d, w, t) }
  }
  // Um ponto do gráfico, um por dia, no instante da pesagem que deu o valor do dia.
  public struct Point: Codable, Equatable, Sendable { public let t: Date, d: String, y: Double }
  // Quanto falta para a meta: kind "gain", "lose" ou "reached" (a menos de 0,05), e by o tamanho.
  public struct GoalText: Codable, Equatable, Sendable { public let kind: String, by: Double }
  // O corredor do ritmo, com sinal, na mesma medida do rateGoal (by): perder de 0,25 a 0,5 é -0,5 a -0,25.
  public struct Corridor: Codable, Equatable, Sendable {
    public let lo: Double, hi: Double
    public init(lo: Double, hi: Double) { (self.lo, self.hi) = (lo, hi) }
  }

  public let unit: String          // "kg" ou "lb"
  public let max: Double           // o maior peso que se digita: 700 kg ou 1.500 lb
  public let daily: String         // o valor do dia: "first", "avg" ou "last"
  public let latest: Latest?
  public let delta30: Double?      // a diferença de 30 dias, nil com menos de duas pesagens neles
  public let points: [Point]
  public let weeks: [WeightWeek]
  public let goal: Double?
  public let goalText: GoalText?
  public let rate: WeightRate
  public let rateGoal: RateGoal?
  public let corridor: Corridor?
  public let homeCard: Bool        // o cartão do peso no Início, com o módulo do corpo ligado
}

// O começo da folha de pesar num dia: a hora padrão (agora, para hoje; num dia passado, a da primeira
// pesagem dele, ou 08:00), as três últimas pesagens e o valor inicial (o da última, ou 70).
public struct WeighInForm: Codable, Equatable, Sendable {
  public struct Recent: Codable, Equatable, Sendable { public let d: String, at: String?, w: Double }
  public let d: String
  public let at: String
  public let last3: [Recent]
  public let start: Double
}

// Se um peso digitado está mais de 15 % longe da última pesagem, com o texto do "Está certo?" do
// openGym, no idioma do motor. Sem pesagem antes, off é false e last é nil.
public struct WeighInCheck: Codable, Equatable, Sendable {
  public let off: Bool
  public let last: Double?
  public let text: String?
  public init(off: Bool, last: Double?, text: String?) { (self.off, self.last, self.text) = (off, last, text) }
}

// O desfazer que o weighIn.remove devolve (o removeWeighIn do openGym: o dia, a pesagem e, quando
// ela era a última do dia, o dia inteiro), para o restoreWeighIn de depois. Guarda o texto JSON como o
// motor escreveu, e o apply devolve esse texto igual, como o RoutineSnapshot. O Swift não lê o undo.
public struct WeighInUndo: Codable, Equatable, Sendable {
  // O texto JSON do undo, um objeto.
  public let json: Data

  // O undo da resposta do apply, { changed, result: { undo } }, nos bytes do texto (JSONText).
  init(response: Data) throws {
    guard let json = JSONText.value(at: ["result", "undo"], in: response), json.first == UInt8(ascii: "{")
    else { throw EngineError.javaScript("HexEngine: a resposta do apply não traz o undo como objeto") }
    self.json = json
  }

  public init(from decoder: Decoder) throws { json = try JSONEncoder().encode(JSONValue(from: decoder)) }
  public func encode(to encoder: Encoder) throws { try JSONDecoder().decode(JSONValue.self, from: json).encode(to: encoder) }
}

// A pesagem editada: o dia, a hora ("HH:MM", ou nil para a do openGym: agora para hoje, 08:00 para
// outro dia) e o peso, na unidade do perfil.
public struct WeighInChange: Codable, Equatable, Sendable {
  public let d: String
  public let at: String?
  public let w: Double
  public init(d: String, at: String?, w: Double) { (self.d, self.at, self.w) = (d, at, w) }

  private enum Keys: String, CodingKey { case d, at, w }
  // A hora vai como null quando é nil, para o motor escolher.
  public func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: Keys.self)
    try c.encode(d, forKey: .d); try c.encode(at, forKey: .at); try c.encode(w, forKey: .w)
  }
}

extension HexEngine {
  // O resumo do peso, com os pontos dos últimos range dias (0 para tudo), no instante now.
  public func bodyweight(range: Int, now: Date = .now) throws -> BodyweightSummary {
    try decodedWeight(run("bodyweight", [range, Self.ms(now)]))
  }

  // O começo da folha de pesar no dia ("2026-12-07"). Uma data que não existe volta como o TypeError
  // do motor.
  public func weighInForm(day: String, now: Date = .now) throws -> WeighInForm {
    try decodedWeight(run("weighInForm", [day, Self.ms(now)]))
  }

  // Se o "Começar treino" de um treino novo abre a folha da pesagem: o ajuste weighIn ligado e o
  // módulo do corpo ligado, como o startFlow do openGym.
  public func weighInBeforeWorkout() throws -> Bool {
    try decodedWeight(run("weighInBeforeWorkout", []))
  }

  // Se o peso digitado, na unidade do perfil, está mais de 15 % longe da última pesagem.
  public func weighInCheck(weight: Double) throws -> WeighInCheck {
    try decodedWeight(run("weighInCheck", [weight]))
  }

  // A resposta do motor num modelo, com as horas em ms. Um texto que não decodifica é erro do motor,
  // com o que faltou.
  private func decodedWeight<T: Decodable>(_ data: Data) throws -> T {
    do {
      return try Self.sessionDecoder.decode(T.self, from: data)
    } catch {
      throw EngineError.javaScript("HexEngine: a resposta não é um \(T.self): \(error)")
    }
  }
}
