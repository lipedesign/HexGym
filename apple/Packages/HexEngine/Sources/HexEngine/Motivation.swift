// Os desafios do mês, as medalhas, os módulos, o lembrete do treino, o empurrão e o status da academia
// (Task 2 do plano da fase 5C), do motivation.js. Toda a regra fica no JS do openGym (seção 8.2 do design
// doc): os três desafios do mês, o que conta e o que fica guardado, os módulos e os presets, o dia
// perdido do empurrão e o silêncio depois de três, e o que o lembrete de academia precisa saber do
// perfil. O Swift só decodifica as leituras nestes modelos pequenos; as ações são os casos challenges*,
// module* e reminderSet do EngineAction (Actions.swift), que passam pelo mesmo apply das outras. Uma
// ação inválida volta como EngineError.javaScript("TypeError: …"), e o documento dentro do motor fica
// como estava.
//
// As leituras que dependem do dia recebem o instante: o mês dos desafios e os dias das notificações são
// os do calendário local do aparelho.

import Foundation

// Os desafios do mês local do instante: o mês ("2026-11"), se os desafios estão ligados (o ajuste e o
// módulo Motivação), se o mês foi escondido ("Ocultar até o próximo mês"), se o cartão aparece (shown: os
// dois e algum treino no histórico, como o cartão do openGym), os três desafios, se o mês é de ouro (os
// três feitos) e os que acabaram de ser feitos e ainda não foram guardados (newlyDone; a tela manda o
// challengesSync, que os guarda).
public struct MonthChallenges: Codable, Equatable, Sendable {
  // Um desafio: o id e o ícone do openGym, o tipo (habit, effort ou explore; nil num desafio de uma
  // versão mais nova do openGym), o título e a conta no idioma do motor ("6 treinos este mês" e "3 / 6",
  // ou "18,6 / 35 t" no volume), a meta, quanto já foi, a fração (1 num feito), se está feito e se o
  // motor conhece o desafio. O have e o n do volume ficam na unidade em que a meta foi escolhida.
  public struct Item: Codable, Hashable, Identifiable, Sendable {
    public let id: String, icon: String
    public let kind: String?
    public let title: String, count: String
    public let n: Double, have: Double, pct: Double
    public let done: Bool, known: Bool
  }

  public let month: String
  public let on: Bool, hidden: Bool, shown: Bool
  public let items: [Item]
  public let gold: Bool
  public let newlyDone: [String]
}

// Um mês da estante das medalhas: o mês, o rótulo por extenso no idioma do motor ("novembro de 2026"),
// os ids dos desafios feitos, quantos o mês teve e se foi de ouro. A estante vem do mais novo para o mais
// velho, só com os meses que têm algum feito.
public struct Medal: Codable, Hashable, Identifiable, Sendable {
  public let month: String, label: String
  public let done: [String]
  public let total: Int
  public let gold: Bool

  public var id: String { month }
}

// Os módulos como a tela do openGym os mostra: o preset de agora (training, body, all, ou custom numa
// mistura), os três grupos com os módulos de cada um, na ordem do openGym (um módulo sem escolha está
// ligado), e os três presets, com os textos no idioma do motor.
public struct ModulesSummary: Codable, Equatable, Sendable {
  public struct Module: Codable, Hashable, Identifiable, Sendable {
    public let id: String, title: String, desc: String
    public let on: Bool
  }

  public struct Group: Codable, Hashable, Identifiable, Sendable {
    public let id: String, title: String
    public let modules: [Module]
  }

  public struct Preset: Codable, Hashable, Identifiable, Sendable {
    public let id: String, title: String, desc: String
  }

  public let preset: String
  public let groups: [Group]
  public let presets: [Preset]
}

// Se um módulo está ligado, para as telas das outras frentes perguntarem, sobre uma leitura de modules().
// Um id que a leitura não traz está ligado, como no isOn do openGym (o módulo de uma versão mais nova);
// sem leitura nenhuma (ModuleFlags()), todos estão.
public struct ModuleFlags: Equatable, Sendable {
  private let states: [String: Bool]

  public init() { states = [:] }

  public init(_ summary: ModulesSummary) {
    states = Dictionary(summary.groups.flatMap { $0.modules.map { ($0.id, $0.on) } }, uniquingKeysWith: { first, _ in first })
  }

  public func isOn(_ id: String) -> Bool { states[id] ?? true }
}

// O tom do empurrão, os três do openGym: Amigável, Chantagem emocional e Sargento instrutor.
public enum NudgeTone: String, Codable, CaseIterable, Sendable { case friendly, guilt, drill }

// As notificações do lembrete e do empurrão dos próximos dias, para o app agendar: o lembrete como está
// no documento (ligado, a hora "HH:MM", o empurrão e o tom) e cada notificação, em ordem de dia e, num
// dia, o lembrete antes do empurrão.
public struct ReminderPlan: Codable, Equatable, Sendable {
  public struct Reminder: Codable, Equatable, Sendable {
    public let on: Bool
    public let time: String
    public let nudge: Bool
    public let tone: NudgeTone
  }

  public enum Kind: String, Codable, Sendable { case reminder, nudge }

  // Uma notificação: o dia local ("2026-11-09"), o tipo, o instante em ms, o título, o texto e as rotinas
  // do dia.
  public struct Slot: Codable, Hashable, Sendable {
    public let day: String
    public let kind: Kind
    public let at: Double
    public let title: String, body: String
    public let routineIds: [String]

    // O instante como Date.
    public var date: Date { Date(timeIntervalSince1970: at / 1000) }
  }

  public let reminder: Reminder
  public let slots: [Slot]
}

// O que o lembrete de academia precisa saber do perfil, como o statusOf do openGym: o último dia treinado
// ("" sem nenhum), o hoje quando ele tem uma nota (o dia em que o lembrete fica quieto, "" sem nota), o
// começo do treino em andamento em ms (0 sem um), se o aviso ao sair vale, e os textos das duas
// notificações ("Academia à vista" e "Parece que você saiu da academia", com os dois botões).
public struct GymStatus: Codable, Equatable, Sendable {
  public let trainedOn: String, quietOn: String
  public let activeSince: Double
  public let title: String, body: String
  public let leaveGym: Bool
  public let leftTitle: String, leftBody: String, leftFinish: String, leftKeep: String
}

extension HexEngine {
  // Os desafios do mês local do instante now.
  public func challenges(now: Date = .now) throws -> MonthChallenges {
    try decodedMotivation(run("challenges", [Self.ms(now)]))
  }

  // A estante das medalhas, do mês mais novo para o mais velho.
  public func medals() throws -> [Medal] {
    try decodedMotivation(run("medals", []))
  }

  // Os módulos, os grupos e os presets.
  public func modules() throws -> ModulesSummary {
    try decodedMotivation(run("modules", []))
  }

  // As notificações dos próximos days dias (de 1 a 31; fora disso, o TypeError do motor), a partir do dia
  // local do instante now, sem as que já passaram.
  public func reminderPlan(now: Date = .now, days: Int = 14) throws -> ReminderPlan {
    try decodedMotivation(run("reminderPlan", [Self.ms(now), days]))
  }

  // O status da academia no instante now, com as duas preferências do aparelho: o aviso ao sair (nil
  // quando a pessoa ainda não escolheu, e aí ele vale) e os minutos até o treino terminar sozinho.
  public func gymStatus(now: Date = .now, leaveGym: Bool?, graceMin: Int) throws -> GymStatus {
    let leave: Any = leaveGym.map { $0 as Any } ?? NSNull()
    return try decodedMotivation(run("gymStatus", [Self.ms(now), leave, graceMin]))
  }

  // A resposta do motor num modelo. Um texto que não decodifica é erro do motor, com o que faltou.
  private func decodedMotivation<T: Decodable>(_ data: Data) throws -> T {
    do {
      return try JSONDecoder().decode(T.self, from: data)
    } catch {
      throw EngineError.javaScript("HexEngine: a resposta não é um \(T.self): \(error)")
    }
  }
}
