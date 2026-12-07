// Os estados preparados do Watch, para os prints e os testes (Task 4 do plano da fase 4, issue #245),
// só no build Debug. Com -HexGymWatchFixture <nome> nos argumentos de início (xcrun simctl launch ...
// -HexGymWatchFixture descanso), o app abre o WatchStore com:
//   - um UserDefaults(suiteName: "hexgym.fixture.<nome>") limpo, nunca o padrão: o treino de verdade
//     de quem usa o simulador fica como está;
//   - um PhoneLink e um WatchAlerts que não fazem nada, e um WorkoutHealth que dá sempre 128 bpm e
//     310 kcal, para os prints mostrarem o batimento e as calorias;
//   - o resumo do nome, aplicado como se viesse do iPhone pelo contexto da aplicação.
// Os resumos são JSON escritos à mão no formato do Snapshot do WatchCore (o protocolo 2 do openGym
// 1.4.6), gravados num instante só, o BASE (07/12/2026, 19h em Brasília). Na carga, as horas (as
// chaves start, at, endsAt, now, restAt e activeAt, em qualquer nível) andam agora − BASE, em ms, como
// o FixtureLoader do iPhone faz: o descanso que faltava 75 s no BASE falta 75 s agora.
//
// Os nomes:
//   sem-iphone        nada recebido do iPhone
//   pronto            o PPL com hoje Push e três outras rotinas
//   nada-hoje         as rotinas, sem nada marcado para hoje
//   treino            o Push em andamento, 5 séries feitas, com um superset
//   descanso          o mesmo, com 75 s de descanso pela frente
//   descanso-numero   o mesmo, com o descanso só em número (show.rest "plain")
//   lados             uma série por lado e uma série com tempo
//   resumo            o resumo do fim de um treino com recorde, batimento e calorias
//   terminou          o Push em andamento, 25 minutos sem série
// Nenhuma mídia de exercício: o resumo não leva clipe (seção 8.8).
//
// Os argumentos das telas, junto do -HexGymWatchFixture:
//   -HexGymWatchCountdown YES   a contagem 3, 2, 1 do treino de hoje, parada no 2 (Task 6, issue #247)
//
// Este arquivo fica inteiro dentro do #if DEBUG (teste no project-format.test.mjs).

#if DEBUG
import Foundation
import HexDesign
import WatchCore

enum WatchFixtures {
  static let names = ["sem-iphone", "pronto", "nada-hoje", "treino", "descanso", "descanso-numero", "lados", "resumo", "terminou"]

  // O instante em que os resumos "estão", em ms: 2026-12-07T22:00:00Z.
  static let base: Double = 1_796_680_800_000

  // As chaves de hora que andam com o agora.
  private static let timeKeys: Set<String> = ["start", "at", "endsAt", "now", "restAt", "activeAt"]

  // O nome pedido com -HexGymWatchFixture, do domínio dos argumentos dos UserDefaults padrão.
  static func requested(_ defaults: UserDefaults = .standard) -> String? {
    defaults.string(forKey: "HexGymWatchFixture")
  }

  // A contagem parada no 2 (-HexGymWatchCountdown YES), só com um estado preparado: ela começa 1,5 s
  // antes da carga e fica nesse instante, sem começar o treino.
  static var holdsCountdown: Bool {
    requested() != nil && UserDefaults.standard.bool(forKey: "HexGymWatchCountdown")
  }
  static let countdownHeldAfter: TimeInterval = 1.5

  // O WatchStore no estado do nome, com as horas levadas para o now; nil para um nome que não existe.
  static func store(named name: String, now: Date = .now, theme: ThemeModel? = nil) -> WatchStore? {
    guard names.contains(name) else { return nil }
    let suite = "hexgym.fixture.\(name)"
    guard let defaults = UserDefaults(suiteName: suite) else { return nil }
    defaults.removePersistentDomain(forName: suite)
    let store = WatchStore(defaults: defaults, link: PreparedPhoneLink(), health: PreparedWorkoutHealth(),
                           alerts: EmptyWatchAlerts(), theme: theme)
    if let json = snapshot(named: name, now: now) {
      store.receive(WatchContext(snapshot: json), live: false, now: now)
    }
    if name == "resumo", let finished = finishedWorkout(now: now) {
      // O fim do Push, com os números da sessão do HealthKit do estado preparado.
      var summary = SessionCore.summary(finished, end: Self.ms(now))
      summary.hrAvg = 128
      summary.hrMax = 151
      summary.calories = 310
      store.prepare(summary: summary)
    }
    if holdsCountdown, let today = store.state.ready?.today {
      store.start(today, now: now.addingTimeInterval(-countdownHeldAfter))
    }
    return store
  }

  // O resumo do nome em texto JSON, com as horas no now; nil no sem-iphone e num nome que não existe.
  static func snapshot(named name: String, now: Date = .now) -> String? {
    let text: String
    switch name {
    case "pronto", "resumo": text = ready(today: true)
    case "nada-hoje": text = ready(today: false)
    case "treino": text = running(rest: nil)
    case "descanso": text = running(rest: #"{"endsAt":\#(base + 75_000),"total":90}"#)
    case "descanso-numero": text = running(rest: #"{"endsAt":\#(base + 75_000),"total":90}"#, show: "plain")
    case "lados": text = sides
    case "terminou": text = forgotten
    default: return nil
    }
    return shifted(text, by: ms(now) - base)
  }

  // O Push terminado do resumo: todas as séries feitas, com o supino acima do melhor de antes.
  static func finishedWorkout(now: Date = .now) -> ActiveWorkout? {
    guard let json = shifted(finished, by: ms(now) - base) else { return nil }
    return try? JSONDecoder().decode(ActiveWorkout.self, from: Data(json.utf8))
  }

  private static func ms(_ date: Date) -> Double { date.timeIntervalSince1970 * 1000 }

  // As horas do texto andam delta ms; o texto volta como JSON.
  private static func shifted(_ text: String, by delta: Double) -> String? {
    guard let object = try? JSONSerialization.jsonObject(with: Data(text.utf8)),
          let data = try? JSONSerialization.data(withJSONObject: shift(object, by: delta), options: [.sortedKeys]) else { return nil }
    return String(data: data, encoding: .utf8)
  }

  private static func shift(_ value: Any, by delta: Double) -> Any {
    if let dict = value as? [String: Any] {
      var out: [String: Any] = [:]
      for (key, item) in dict {
        if timeKeys.contains(key), let n = item as? NSNumber, !(item is Bool) {
          out[key] = n.doubleValue + delta
        } else {
          out[key] = shift(item, by: delta)
        }
      }
      return out
    }
    if let list = value as? [Any] { return list.map { shift($0, by: delta) } }
    return value
  }

  // MARK: - Os resumos, escritos à mão

  private static func settings(show rest: String = "ring") -> String {
    #"{"health":true,"restHaptics":true,"crown":"reps","lang":"pt-BR","weighIn":false,"show":{"hr":true,"last":true,"kcal":true,"next":true,"zones":false,"rest":"\#(rest)"}}"#
  }

  // Uma série por fazer ou feita, com o sid dela no treino em andamento.
  private static func set(_ w: Double, _ r: Double, done: Bool = false, at: Double? = nil, sid: String? = nil) -> String {
    var fields = [#""w":\#(w)"#, #""r":\#(r)"#, #""done":\#(done)"#, #""warmup":false"#]
    if let at { fields.append(#""at":\#(at)"#) }
    if let sid { fields.append(#""sid":"\#(sid)""#) }
    return "{" + fields.joined(separator: ",") + "}"
  }

  private static func entry(_ id: String, _ name: String, rest: Double, last: String, best: String? = nil,
                            group: String? = nil, extra: String = "", sets: [String]) -> String {
    var fields = [#""id":"\#(id)""#, #""name":"\#(name)""#, #""mode":"reps""#, #""restSec":\#(rest)"#, #""last":"\#(last)""#,
                  #""step":2.5"#, #""sets":[\#(sets.joined(separator: ","))]"#]
    if let best { fields.append(#""best":\#(best)"#) }
    if let group { fields.append(#""group":"\#(group)""#) }
    if !extra.isEmpty { fields.append(extra) }
    return "{" + fields.joined(separator: ",") + "}"
  }

  private static func hold(_ id: String, _ name: String, seconds: Double, count: Int, sid: String? = nil) -> String {
    let sets = (0..<count).map { i in
      let own = sid.map { #","sid":"\#($0)-\#(i)""# } ?? ""
      return #"{"sec":\#(seconds),"done":false,"warmup":false\#(own)}"#
    }
    return #"{"id":"\#(id)","name":"\#(name)","mode":"time","restSec":45,"last":"30 s","sets":[\#(sets.joined(separator: ","))]}"#
  }

  // As rotinas do PPL, como o iPhone manda no ready, cada uma com o próprio id de rotina.
  private static func pushEntries(done: [Double] = [], sid: Bool = false) -> [String] {
    // As primeiras done.count séries do Push vão feitas, na ordem, nas horas dadas.
    var marks = done
    func next(_ w: Double, _ r: Double, _ key: String) -> String {
      let at: Double? = marks.isEmpty ? nil : marks.removeFirst()
      return set(w, r, done: at != nil, at: at, sid: sid ? key : nil)
    }
    return [
      entry("0025", "Supino com barra", rest: 120, last: "60 kg × 8", best: #"{"w":60,"r":8}"#,
            sets: [next(60, 8, "p1"), next(60, 8, "p2"), next(60, 8, "p3")]),
      entry("0047", "Supino inclinado com barra", rest: 90, last: "45 kg × 10", best: #"{"w":45,"r":10}"#,
            sets: [next(45, 10, "p4"), next(45, 10, "p5"), next(45, 10, "p6")]),
      entry("1162", "Desenvolvimento militar em pé com barra", rest: 90, last: "35 kg × 8",
            sets: [next(35, 8, "p7"), next(35, 8, "p8"), next(35, 8, "p9")]),
      entry("0201", "Tríceps pulley no cabo", rest: 60, last: "25 kg × 12", group: "a",
            sets: [next(25, 12, "p10"), next(25, 12, "p11"), next(25, 12, "p12")]),
      entry("0294", "Rosca bíceps com halteres", rest: 60, last: "12 kg × 12", group: "a",
            sets: [next(12, 12, "p13"), next(12, 12, "p14"), next(12, 12, "p15")]),
      hold("0715", "Prancha lateral", seconds: 30, count: 2, sid: sid ? "p16" : nil),
    ]
  }

  private static func routine(_ id: String, _ name: String, _ entries: [String]) -> String {
    #"{"routineIds":["\#(id)"],"name":"\#(name)","healthType":"strength_training","entries":[\#(entries.joined(separator: ","))]}"#
  }

  private static var push: String { routine("r-push", "Push", pushEntries()) }
  private static var pull: String {
    routine("r-pull", "Pull", [
      entry("0027", "Remada curvada com barra", rest: 90, last: "50 kg × 10", sets: [set(50, 10), set(50, 10), set(50, 10)]),
      entry("0150", "Puxada lateral com barra no cabo", rest: 90, last: "55 kg × 10", sets: [set(55, 10), set(55, 10), set(55, 10)]),
      entry("0032", "Levantamento terra com barra", rest: 180, last: "100 kg × 5", sets: [set(100, 5), set(100, 5), set(100, 5)]),
    ])
  }
  private static var legs: String {
    routine("r-legs", "Legs", [
      entry("0043", "Agachamento completo com barra", rest: 150, last: "80 kg × 6", sets: [set(80, 6), set(80, 6), set(80, 6)]),
      entry("0739", "Leg press 45 graus no sled", rest: 90, last: "160 kg × 10", sets: [set(160, 10), set(160, 10), set(160, 10)]),
      entry("0085", "Levantamento terra romeno com barra", rest: 120, last: "70 kg × 8", sets: [set(70, 8), set(70, 8), set(70, 8)]),
    ])
  }
  private static var core: String {
    routine("r-core", "Core e braços", [
      entry("0294", "Rosca bíceps com halteres", rest: 60, last: "12 kg × 10", extra: #""perSide":true"#,
            sets: [sideSet(sid: nil), sideSet(sid: nil)]),
      hold("0715", "Prancha lateral", seconds: 30, count: 2),
    ])
  }

  private static func sideSet(sid: String?) -> String {
    let own = sid.map { #","sid":"\#($0)""# } ?? ""
    return #"{"w":12,"r":10,"done":false,"warmup":false,"sides":{"L":{"w":12,"r":10,"done":false},"R":{"w":12,"r":10,"done":false}}\#(own)}"#
  }

  private static func ready(today: Bool) -> String {
    let others = today ? [pull, legs, core] : [push, pull, legs, core]
    let todayText = today ? push : "null"
    return #"{"v":1,"unit":"kg","restSec":90,"active":null,"ready":{"today":\#(todayText),"others":[\#(others.joined(separator: ","))]},"now":\#(base),"settings":\#(settings())}"#
  }

  private static func active(id: String, name: String, cur: Int, start: Double, entries: [String], rest: String?,
                             restAt: Double, activeAt: Double) -> String {
    #"{"id":"\#(id)","name":"\#(name)","unit":"kg","cur":\#(cur),"restSec":90,"rest":\#(rest ?? "null"),"start":\#(start),"healthType":"strength_training","activeAt":\#(activeAt),"restAt":\#(restAt),"entries":[\#(entries.joined(separator: ","))]}"#
  }

  private static func snapshotText(_ active: String, show: String = "ring") -> String {
    #"{"v":1,"unit":"kg","restSec":90,"active":\#(active),"ready":{"today":\#(push),"others":[\#([pull, legs, core].joined(separator: ","))]},"now":\#(base),"settings":\#(settings(show: show))}"#
  }

  // O Push em andamento desde 30 minutos antes, com as três séries do supino e duas do inclinado
  // feitas, a última 15 s antes do BASE.
  private static func running(rest: String?, show: String = "ring") -> String {
    let marks: [Double] = [base - 1_500_000, base - 1_260_000, base - 1_020_000, base - 720_000, base - 15_000]
    return snapshotText(active(id: "w-fixture-push", name: "Push", cur: 1, start: base - 1_800_000,
                               entries: pushEntries(done: marks, sid: true), rest: rest,
                               restAt: base - 15_000, activeAt: base - 15_000), show: show)
  }

  // O mesmo Push, com a última série 25 minutos antes do BASE.
  private static var forgotten: String {
    let marks: [Double] = [base - 3_000_000, base - 2_760_000, base - 2_520_000, base - 2_220_000, base - 1_500_000]
    return snapshotText(active(id: "w-fixture-push", name: "Push", cur: 1, start: base - 3_300_000,
                               entries: pushEntries(done: marks, sid: true), rest: nil,
                               restAt: base - 1_500_000, activeAt: base - 1_500_000))
  }

  // Core e braços em andamento: a rosca por lado e a prancha lateral com tempo.
  private static var sides: String {
    snapshotText(active(id: "w-fixture-core", name: "Core e braços", cur: 0, start: base - 120_000, entries: [
      entry("0294", "Rosca bíceps com halteres", rest: 60, last: "12 kg × 10", extra: #""perSide":true"#,
            sets: [sideSet(sid: "c1"), sideSet(sid: "c2")]),
      hold("0715", "Prancha lateral", seconds: 30, count: 2, sid: "c3"),
    ], rest: nil, restAt: base - 120_000, activeAt: base - 120_000))
  }

  // O Push terminado: as 17 séries feitas, o supino a 62,5 kg (o recorde) e a prancha com 30 s.
  private static var finished: String {
    let marks = (0..<15).map { base - Double(3_000_000 - $0 * 180_000) }
    var entries = pushEntries(done: marks, sid: true)
    entries[0] = entry("0025", "Supino com barra", rest: 120, last: "60 kg × 8", best: #"{"w":60,"r":8}"#, sets: [
      set(62.5, 8, done: true, at: base - 3_000_000, sid: "p1"), set(62.5, 8, done: true, at: base - 2_820_000, sid: "p2"),
      set(60, 8, done: true, at: base - 2_640_000, sid: "p3"),
    ])
    entries[5] = #"{"id":"0715","name":"Prancha lateral","mode":"time","restSec":45,"last":"30 s","sets":[{"sec":30,"done":true,"warmup":false,"at":\#(base - 300_000),"sid":"p16-0"},{"sec":30,"done":true,"warmup":false,"at":\#(base - 120_000),"sid":"p16-1"}]}"#
    return active(id: "w-fixture-push", name: "Push", cur: 6, start: base - 3_300_000, entries: entries, rest: nil,
                  restAt: base - 120_000, activeAt: base - 120_000)
  }
}

// O iPhone dos estados preparados: ativado e ao alcance, e nada sai daqui.
final class PreparedPhoneLink: PhoneLink {
  var activated: Bool { true }
  var reachable: Bool { true }
  var transferring: Set<String> { [] }
  func message(events json: [String], reply: @escaping @MainActor ([String]) -> Void, failed: @escaping @MainActor () -> Void) {}
  func transfer(event json: String, id: String) {}
  func ask(idleCheck wid: String, reply: @escaping @MainActor (Idle.PhoneReply?) -> Void) {}
}

// A sessão de treino dos estados preparados: sempre 128 bpm e 310 kcal.
final class PreparedWorkoutHealth: WorkoutHealth {
  var heartRate: Double? { 128 }
  var calories: Double? { 310 }
  var status: String { "on" }
  func prepare(type: String?) {}
  func start(workoutID: String, type: String?, at: Date) {}
  func recover(workoutID: String) async -> Bool { true }
  func stats(from: Date, to: Date) -> [String: Double]? { ["hr": 128, "hrMax": 128] }
  func pause() {}
  func resume() {}
  func end(save: Bool, at: Date) async -> HealthTotals? { HealthTotals(hrAvg: 128, hrMax: 128, calories: 310) }
  func delete(syncIDs: [String], keepTrying: Set<String>) async -> [String] { syncIDs }
}
#endif
