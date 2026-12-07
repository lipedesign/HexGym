// Os números do Progresso (Task 3 do plano da frente B da fase 5), do numbers.js: o resumo da visão
// geral, o mapa de atividade, o progresso de um exercício, a calculadora de 1RM, o esforço, o tempo por
// exercício, o equilíbrio estrutural, o relatório e as regras da sequência. Toda conta fica no JS do
// openGym 1.4.6, sobre o countedS (seção 8.2 do design doc); o Swift só decodifica a resposta nestes
// modelos. As horas chegam em ms e viram Date pelo sessionDecoder. As ações dos números (o
// overrideBalance, o setStreakRule e o setCardioGoals) e os três ajustes novos estão no Actions.swift.

import Foundation

// Uma meta semanal de cardio, como o cardioGoals.set grava: o tipo (do CARDIO_KINDS do
// cardio-goals.js), a unidade ("min", "km" ou "n", o número de sessões) e o valor, com a distância em km. No resumo,
// ela volta com o que foi feito na semana; esses campos só vêm do motor, e a ação manda só os três
// primeiros.
public struct CardioGoal: Codable, Equatable, Hashable, Sendable {
  public let kind: String
  public let unit: String
  public let v: Double
  public var shownUnit: String? = nil   // a unidade da tela, que pode ser mi
  public var label: String? = nil       // o nome do tipo no idioma do motor
  public var have: Double? = nil        // o feito na semana, na unidade da tela
  public var goal: Double? = nil        // a meta, na unidade da tela (0 sem valor)
  public var text: String? = nil        // "12 de 20 km"
  public var met: Bool? = nil

  public init(kind: String, unit: String, v: Double) { (self.kind, self.unit, self.v) = (kind, unit, v) }

  private enum Keys: String, CodingKey { case kind, unit, v }

  public func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: Keys.self)
    try c.encode(kind, forKey: .kind); try c.encode(unit, forKey: .unit); try c.encode(v, forKey: .v)
  }
}

// O cartão "Cardio desta semana": a meta principal, todas as metas e as 8 semanas da principal.
public struct CardioWeek: Codable, Equatable, Sendable {
  public struct Week: Codable, Equatable, Sendable { public let week: String, value: Double }
  public let show: Bool
  public let main: CardioGoal
  public let goals: [CardioGoal]
  public let weeks: [Week]
}

// "Levantado no total", com o volume na unidade do perfil e a comparação em texto.
public struct LifetimeTotals: Codable, Equatable, Sendable {
  public let volume: Double
  public let workouts: Int
  public let sets: Int
  public let hours: Double
  public let volumeText: String
  public let text: String
  public let likeness: String?
}

// A sequência de semanas, com a regra e os congelamentos.
public struct StreakSummary: Codable, Equatable, Sendable {
  public let weeks: Int
  public let best: Int
  public let freezes: Int
  public let max: Int
  public let rule: String          // "off", "gentle" ou "generous"
  public let ruleName: String
  public let thisWeekDone: Bool
  public let next: Int?            // o próximo marco, nil depois do último
  public let toNextFreeze: Int?    // semanas até o próximo congelamento, 0 com o banco cheio
}

// A visão geral do Progresso. `parts` são as partes da página na ordem ("overview", "body", "lifts" e
// "effort"), pelos módulos ligados.
public struct ProgressSummary: Codable, Equatable, Sendable {
  public struct Weight30: Codable, Equatable, Sendable {
    public let delta: Double
    public let tone: String        // "neutral", "plain", "good" ou "bad"
    public let text: String
  }
  public struct Tiles: Codable, Equatable, Sendable {
    public let workouts: Int
    public let thisMonth: Int
    public let weight30: Weight30?
  }
  public struct LastMeasurement: Codable, Equatable, Sendable { public let d: String, count: Int }
  public struct WeightCard: Codable, Equatable, Sendable {
    public let latest: BodyweightSummary.Latest?
    public let points: [BodyweightSummary.Point]
    public let goal: Double?
  }

  public let unit: String
  public let parts: [String]
  public let tiles: Tiles
  public let lifetime: LifetimeTotals?
  public let streak: StreakSummary?
  public let cardioWeek: CardioWeek
  public let hasEffort: Bool
  public let hasTime: Bool
  public let lastMeasurement: LastMeasurement?
  public let weightCard: WeightCard
}

// Um dia do mapa de atividade: o nível de 0 a 4, o número do dia (minutos ou volume) e as chaves dos
// treinos que começaram nele.
public struct ActivityDay: Codable, Equatable, Sendable {
  public let d: String
  public let level: Int
  public let value: Double
  public let keys: [String]
}

// As 53 semanas do mapa, cada uma com 7 dias, a última com hoje.
public struct ActivityGrid: Codable, Equatable, Sendable {
  public let metric: String        // "time" ou "vol"
  public let from: String
  public let to: String
  public let weeks: [[ActivityDay]]
}

// Um exercício com histórico, para o seletor do progresso.
public struct ExerciseWithHistory: Codable, Equatable, Hashable, Identifiable, Sendable {
  public let id: String
  public let name: String
  public let sessions: Int
  public let last: String
}

// O progresso de um exercício numa métrica ("top", "perSet", "e1rm", "effort", "maxReps", "relative"
// ou "relativeTop"), com os pontos do intervalo, as linhas por série, o melhor e as últimas sessões.
public struct ExerciseProgress: Codable, Equatable, Sendable {
  public struct Metric: Codable, Equatable, Hashable, Sendable { public let key: String, name: String }
  public struct Point: Codable, Equatable, Sendable {
    public let t: Date?
    public let d: String
    public let y: Double
    public let m: Double?          // no esforço, de 0 (leve) a 1 (no limite)
    public let note: String?
  }
  public struct Series: Codable, Equatable, Sendable {
    public let n: Int
    public let label: String
    public let color: String?
    public let points: [Point]
  }
  public struct Best: Codable, Equatable, Sendable { public let y: Double, d: String, text: String }
  public struct Current: Codable, Equatable, Sendable { public let y: Double, d: String }
  public struct Session: Codable, Equatable, Sendable {
    public let key: String?
    public let d: String
    public let lines: [String]
    public let record: Bool
  }

  public let exId: String
  public let name: String
  public let mode: String
  public let metrics: [Metric]
  public let metric: String
  public let unit: String
  public let points: [Point]
  public let series: [Series]
  public let best: Best?
  public let current: Current?
  public let rangeTooShort: Bool
  public let caption: String
  public let note: String?
  public let sessions: [Session]
}

// A calculadora de 1RM: a estimativa da fórmula, nil fora de 1 a 12 repetições, e as fórmulas todas.
public struct OneRepMax: Codable, Equatable, Sendable {
  public struct Formula: Codable, Equatable, Hashable, Sendable { public let key: String, name: String, estimate: Double? }
  public let unit: String
  public let formula: String
  public let estimate: Double?
  public let formulas: [Formula]
  public let note: String
}

// O cartão "Esforço", na escala do perfil (RIR ou RPE).
public struct EffortSummary: Codable, Equatable, Sendable {
  public struct Summary: Codable, Equatable, Sendable {
    public let done, rated, est, covered, hard: Int
    public let avg: Double?        // em RIR, nil com poucas séries
    public let hardPct: Double?
    public let avgShown: Double?   // na escala do perfil
    public let hardText: String?
    public let ratedText: String
  }
  public struct Week: Codable, Equatable, Sendable {
    public let t: Date
    public let y: Double           // na escala do perfil
    public let rir: Double
    public let n, est, sets: Int
  }
  public struct Bin: Codable, Equatable, Sendable {
    public let rir: Int
    public let tail: Bool
    public let n: Int
    public let pct: Double
    public let label: String
    public let hard: Bool
  }

  public let scale: String
  public let scaleName: String
  public let show: Bool
  public let estimated: Bool
  public let empty: Bool
  public let off: Bool
  public let summary: Summary
  public let weeks: [Week]
  public let histogram: [Bin]
}

// Uma linha do "Tempo por exercício", com os tempos em ms.
public struct ExerciseTimeRow: Codable, Equatable, Identifiable, Sendable {
  public let id: String
  public let name: String
  public let sessions: Int
  public let total: Double
  public let avg: Double
  public let text: String
}

// Um papel do equilíbrio estrutural, com o exercício, o número de agora e o status.
public struct BalanceRole: Codable, Equatable, Sendable {
  public struct Current: Codable, Equatable, Sendable { public let w: Double?, r: Double?, d: String? }
  public let roleId: String
  public let name: String
  public let exerciseId: String?
  public let exerciseName: String?
  public let isOverridden: Bool
  public let current: Current?
  public let actualPct: Double?
  public let targetPct: Double
  public let reps: Bool            // o papel conta repetições, não a carga
  public let status: String
  public let statusText: String
  public let severity: Int
  public let valueText: String
  public let needsBodyweight: Bool
  public let needsAnchor: Bool
}

// O equilíbrio estrutural num modelo, com a lista dos modelos para trocar.
public struct StructuralBalance: Codable, Equatable, Sendable {
  public struct Template: Codable, Equatable, Hashable, Sendable { public let key: String, name: String }
  public let template: String
  public let templates: [Template]
  public let roles: [BalanceRole]
}

// O relatório de desempenho de um período ("7d", "4w", "3m" ou "custom"), sem a nutrição.
public struct ProgressReport: Codable, Equatable, Sendable {
  public struct Range: Codable, Equatable, Sendable { public let from: String, to: String, days: Int, kind: String }
  public struct Workout: Codable, Equatable, Sendable { public let key: String, d: String, name: String }
  public struct Totals: Codable, Equatable, Sendable {
    public let workouts: Int
    public let volume: Double
    public let sets: Int
    public let ms: Double
    public let prs: Int
    public let days: Int
    public let bwStart: Double?
    public let bwEnd: Double?
    public let bwChange: Double?
  }
  public struct Bucket: Codable, Equatable, Sendable { public let key: String, from: String, volume: Double, sets: Int, workouts: Int }
  public struct Buckets: Codable, Equatable, Sendable { public let unit: String, buckets: [Bucket] }   // "day", "week" ou "month"
  public struct Day: Codable, Equatable, Sendable { public let d: String, n: Int, volume: Double, level: Int }
  public struct Muscle: Codable, Equatable, Sendable { public let slug: String, name: String, sets: Double? }
  public struct Muscles: Codable, Equatable, Sendable { public let worked: [Muscle], missed: [Muscle] }
  public struct LiftPoint: Codable, Equatable, Sendable { public let d: String, t: Date?, y: Double, w: Double?, r: Double? }
  public struct Lift: Codable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let points: [LiftPoint]
    public let best: LiftPoint?
    public let change: Double?
  }
  public struct BestSet: Codable, Equatable, Sendable { public let est: Double, w: Double?, r: Double? }
  public struct Record: Codable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let d: String?
    public let workout: String
    public let best: BestSet?
  }
  public struct WeighIn: Codable, Equatable, Sendable { public let d: String, t: Date?, w: Double }
  public struct Streak: Codable, Equatable, Sendable {
    public let weeks: Int?         // só quando o período termina hoje
    public let longestWeeks, longestDays, activeDays, restDays: Int
  }
  public struct Sport: Codable, Equatable, Sendable { public let sport: String, n: Int, min: Double, km: Double }
  public struct Activities: Codable, Equatable, Sendable { public let n: Int, min: Double, km: Double, days: Int, sports: [Sport] }

  public let unit: String
  public let range: Range
  public let summary: String
  public let workouts: [Workout]
  public let totals: Totals
  public let prev: Totals
  public let perWeek: Double
  public let buckets: Buckets
  public let calendar: [Day]
  public let muscles: Muscles
  public let lifts: [Lift]
  public let prs: [Record]
  public let bodyweight: [WeighIn]
  public let streak: Streak
  public let weekStart: Int
  public let activities: Activities
}

// As regras da sequência, para a folha de escolher.
public struct StreakRules: Codable, Equatable, Sendable {
  public struct Rule: Codable, Equatable, Hashable, Identifiable, Sendable { public let id: String, name: String, text: String }
  public let rule: String
  public let rules: [Rule]
  public let note: String
}

extension HexEngine {
  // A visão geral do Progresso no instante now.
  public func progressSummary(now: Date = .now) throws -> ProgressSummary {
    try decodedNumbers(run("progressSummary", [Self.ms(now)]))
  }

  // O mapa de atividade dos últimos 12 meses, por "time" (minutos) ou "vol" (volume).
  public func activity(metric: String, now: Date = .now) throws -> ActivityGrid {
    try decodedNumbers(run("activity", [metric, Self.ms(now)]))
  }

  // Os exercícios com histórico, do mais recente para o mais antigo, filtrados pela busca ("" é todos).
  public func exercisesWithHistory(query: String) throws -> [ExerciseWithHistory] {
    try decodedNumbers(run("exercisesWithHistory", [query]))
  }

  // O progresso de um exercício na métrica (nil é a padrão) nos últimos range dias (0 é tudo).
  public func exerciseProgress(exerciseId: String, metric: String?, range: Int, now: Date = .now) throws -> ExerciseProgress {
    try decodedNumbers(run("exerciseProgress", [exerciseId, Self.orNull(metric), range, Self.ms(now)]))
  }

  // A calculadora de 1RM com a carga, as repetições e o RIR opcional; a fórmula nil é a do perfil.
  public func oneRepMax(weight: Double, reps: Int, rir: Double?, formula: String?) throws -> OneRepMax {
    try decodedNumbers(run("oneRepMax", [weight, reps, Self.orNull(rir), Self.orNull(formula)]))
  }

  // O cartão de esforço dos últimos days dias (0 é tudo).
  public func effort(days: Int, now: Date = .now) throws -> EffortSummary {
    try decodedNumbers(run("effort", [days, Self.ms(now)]))
  }

  // O tempo por exercício dos últimos days dias (0 é tudo).
  public func exerciseTime(days: Int, now: Date = .now) throws -> [ExerciseTimeRow] {
    try decodedNumbers(run("exerciseTime", [days, Self.ms(now)]))
  }

  // O equilíbrio estrutural no modelo pedido, ou no do perfil com nil.
  public func structuralBalance(template: String?) throws -> StructuralBalance {
    try decodedNumbers(run("structuralBalance", [Self.orNull(template)]))
  }

  // O relatório do período; from e to ("2026-12-07") só no "custom".
  public func report(range: String, from: String?, to: String?, now: Date = .now) throws -> ProgressReport {
    try decodedNumbers(run("report", [range, Self.orNull(from), Self.orNull(to), Self.ms(now)]))
  }

  // As regras da sequência, com a do perfil.
  public func streakRules() throws -> StreakRules {
    try decodedNumbers(run("streakRules", []))
  }

  // Um opcional para o motor: nil vai como null.
  private static func orNull<T>(_ value: T?) -> Any { value.map { $0 as Any } ?? NSNull() }

  // A resposta do motor num modelo, com as horas em ms. Um texto que não decodifica é erro do motor,
  // com o que faltou.
  private func decodedNumbers<T: Decodable>(_ data: Data) throws -> T {
    do {
      return try Self.sessionDecoder.decode(T.self, from: data)
    } catch {
      throw EngineError.javaScript("HexEngine: a resposta não é um \(T.self): \(error)")
    }
  }
}
