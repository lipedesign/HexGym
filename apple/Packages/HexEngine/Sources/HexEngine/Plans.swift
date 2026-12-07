// Os programas e o rodízio (Task 1 do plano da fase 5C), do plans.js. Toda a regra fica no JS do
// openGym (seção 8.2 do design doc): o programa de semanas, a semana do calendário, a pausa, o fim, a
// repetição, os programas prontos, o rodízio e as passadas. O Swift só decodifica as leituras nestes
// modelos pequenos; as ações são os casos programme*, scheduleMode e rotation* do EngineAction
// (Actions.swift), que passam pelo mesmo apply das outras. Uma ação inválida volta como
// EngineError.javaScript("TypeError: …"), e o documento dentro do motor fica como estava.
//
// As leituras recebem o instante: a semana do programa é a do calendário do perfil, no dia local dele.

import Foundation

// O programa que está andando: a semana de agora (de 1 a weeks; passada a última, a última com done),
// se está em pausa, a volta (cycle, 2 depois de um "Repetir"), se a semana de agora é de descarga e o
// chip do openGym ("Semana 2 de 6", "Força, em pausa" ou "Programa concluído"), no idioma do motor.
public struct RunningProgramme: Codable, Hashable, Sendable {
  public let id: String, name: String
  public let week: Int, weeks: Int
  public let done: Bool, paused: Bool
  public let cycle: Int
  public let deload: Bool
  public let chip: String
}

// O calendário de um programa: days (os dias da semana) ou sequence (um rodízio). Os nomes vêm na ordem
// da semana do perfil, uma rotina por dia, ou na do rodízio, com "Dia de descanso" nos descansos.
public struct ProgrammeSchedule: Codable, Hashable, Sendable {
  public let kind: String
  public let routineNames: [String]
}

// A lista dos programas: o que está andando (ou nil), os do perfil, do mais novo ao mais velho, e os
// prontos do openGym, com o nome e o resumo no idioma do motor.
public struct ProgrammesSummary: Codable, Equatable, Sendable {
  public struct Programme: Codable, Hashable, Identifiable, Sendable {
    public let id: String, name: String
    public let weeks: Int
    public let schedule: ProgrammeSchedule
  }

  public struct Starter: Codable, Hashable, Identifiable, Sendable {
    public let id: String, name: String
    public let weeks: Int
    public let summary: String
  }

  public let running: RunningProgramme?
  public let mine: [Programme]
  public let starters: [Starter]
}

// Um programa: as semanas, o calendário e o programa andando, quando é este.
public struct ProgrammeDetail: Codable, Equatable, Identifiable, Sendable {
  // Uma semana: n de 1 ao número de semanas, a descarga e o esforço da semana na escala do perfil (o
  // rpeAs do openGym: o rpe é o RIR num perfil que anota RIR, e o effortLabel é "RPE 8" ou "RIR 2"; nil
  // sem esforço). A ação programmeWeek recebe o esforço sempre em RPE, de 6 a 10.
  public struct Week: Codable, Hashable, Sendable {
    public let n: Int
    public let deload: Bool
    public let rpe: Double?
    public let effortLabel: String?
    public let targets: [Target]
  }

  // Um alvo da semana: primeiro um por exercício com carga das rotinas do programa, mesmo sem alvo, e
  // depois os outros que a semana tem. O routineId só vem num alvo só daquela rotina. O known é false
  // num exercício que não existe neste aparelho, com o nome "Exercício desconhecido". O pct é o %1RM,
  // o rpe está na escala do perfil, como o da semana, e o aboutWeight é o peso do %1RM na unidade do
  // perfil (o pctWeight), ou nil sem %1RM ou sem 1RM estimado.
  public struct Target: Codable, Hashable, Sendable {
    public let routineId: String?, routineName: String?
    public let exId: String, name: String
    public let known: Bool
    public let pct: Double?, rpe: Double?
    public let aboutWeight: Double?

    // A chave do alvo no documento, a que a ação programmeWeek recebe: "rotina:exercício" num alvo só
    // da rotina, e o id do exercício nos outros.
    public var key: String { routineId.map { "\($0):\(exId)" } ?? exId }
  }

  public let id: String, name: String
  public let weeks: [Week]
  public let schedule: ProgrammeSchedule
  public let running: RunningProgramme?
}

// O rodízio: o modo (week ou rotation), a sequência como o editor do openGym mostra (rotinas e dias de
// descanso, na ordem), se há uma passada andando, a próxima sessão dela e quantas já foram feitas de
// quantas. Sem passada, next é nil e done e total são 0. external diz que a passada veio de fora (de um
// coach ou de um planner, sem ser deste rodízio): aí recomeçar, parar e iniciar não mudam nada.
// waiting diz que a passada ainda não começou, e startsOn é o dia em que ela começa (nil sem passada).
public struct RotationSummary: Codable, Equatable, Sendable {
  public struct Item: Codable, Hashable, Sendable {
    public let kind: String       // routine ou rest
    public let id: String         // o id da rotina, ou "rest"
    public let name: String
  }

  public struct Next: Codable, Hashable, Sendable { public let id: String, name: String }

  public let mode: String
  public let sequence: [Item]
  public let running: Bool
  public let external: Bool
  public let next: Next?
  public let done: Int, total: Int
  public let waiting: Bool
  public let startsOn: String?
}

// Um alvo que a ação programmeWeek grava: o %1RM (de 30 a 110) e o RPE (de 6 a 10), cada um só quando
// não é nil. Um alvo sem os dois sai da semana.
public struct WeekTarget: Codable, Hashable, Sendable {
  public var pct: Double?
  public var rpe: Double?

  public init(pct: Double? = nil, rpe: Double? = nil) { (self.pct, self.rpe) = (pct, rpe) }
}

// O modo do calendário, da ação scheduleMode.
public enum ScheduleMode: String, Codable, Sendable { case week, rotation }

extension HexEngine {
  // A lista dos programas no instante now.
  public func programmes(now: Date = .now) throws -> ProgrammesSummary {
    try decodedPlan(run("programmes", [Self.ms(now)]))
  }

  // O programa do id no instante now, ou nil quando ele não existe.
  public func programme(_ id: String, now: Date = .now) throws -> ProgrammeDetail? {
    try decodedPlan(run("programme", [id, Self.ms(now)]))
  }

  // O rodízio no instante now.
  public func rotation(now: Date = .now) throws -> RotationSummary {
    try decodedPlan(run("rotation", [Self.ms(now)]))
  }

  // A resposta do motor num modelo. Um texto que não decodifica é erro do motor, com o que faltou.
  private func decodedPlan<T: Decodable>(_ data: Data) throws -> T {
    do {
      return try JSONDecoder().decode(T.self, from: data)
    } catch {
      throw EngineError.javaScript("HexEngine: a resposta não é um \(T.self): \(error)")
    }
  }
}
