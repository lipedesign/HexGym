// O treino no pulso (Task 4 do plano da fase 4, issue #245): o SessionStore do openGym 1.4.6
// (frontend/ios/App/Watch/SessionStore.swift) no HexGym, em volta do SessionCore do WatchCore, num
// @Observable e com o iPhone, o HealthKit e o aviso do descanso atrás de protocolos, para os testes
// rodarem sem Watch de verdade. O WatchCore decide (o SessionCore, o Outbox, o RestMath, o
// SnapshotOrder, o ClockOffset); este modelo só entrega a ele o que chega, grava o resultado depois
// de cada mudança e manda os eventos que ele devolve.
//
// Escolha recomendada, com a delegação do Lipe de 03/11/2026: as escolhas 2 (o protocolo 2 do openGym
// 1.4.6, sem mudar um campo), 8 (o HealthKit pelo WorkoutHealth), 15 (o tema que chega com o resumo) e
// 16 (o que fica para depois), no lado do Watch.
//
// O que ele reproduz, com as linhas do SessionStore.swift de lá:
//   - o SessionState gravado a cada mudança, e o treino e o descanso de volta ao abrir (:185-204);
//   - o resumo só se for mais novo que o último (o receive, :1778), pelo SessionCore.applySnapshot,
//     e a amostra do relógio só de um resumo que chegou por mensagem, com o now (:592, :1767-1770);
//   - o treino terminado no iPhone encerra aqui, e um descartado lá fecha o HealthKit sem gravar
//     (:604-642);
//   - o tick com o setDone, o sid, o restEnd, o off e o batimento do trecho da série (o completeSet,
//     :721-784);
//   - o setHr com o restHr quando o descanso fecha (o closeRest, :1481-1492) e o das séries que o
//     iPhone marcou (o phoneTicked, :790-808, com o followTick, :659-665);
//   - o descanso pelo SessionCore.next; o do iPhone pelo RestMath.follow com o restAt do resumo, ou
//     pelo RestMath.phoneRest sem ele (:667-691, :903-924); o +15 s e o Pular com o evento rest (o
//     addRest, o skipRestAndGo e o sendRest, :1420, :867 e :892);
//   - a fila (o send, :1520; o deliver, :1578; o transferAll, :1603; o flush, :1615; o phoneApplied,
//     :1640; o updateLink, :1646; o sessionReachabilityDidChange, :1662; o didFinish
//     userInfoTransfer, :1668), sem timer, como o Watch da Apple de lá: o que venceu sai quando chega
//     um resumo, quando o app abre, quando o iPhone volta ao alcance e quando uma transferência falha;
//   - o healthGone pelo WorkoutHealth.delete, com o healthDeleted depois (o removeDeletedFromHealth,
//     :1027-1045), com o prefixo hexgym-w- da função própria healthToDelete, porque o
//     SessionCore.healthToDelete da cópia só aceita o opengym-w- (escolha 1);
//   - o watchStatus ao ativar (o sendStatus, :1754), com o health e a versão, sem o routinesHash;
//   - o begin com o wid "watch-" + UUID (:1186) e o finish (:1349-1385).
// Fica fora, pela escolha 16: os clipes, a pesagem, o check-in, a nota, o consertar série, as fichas
// de esforço, as séries com tempo automáticas, o arquivo de rotinas, o demo e a DebugView. As telas,
// os hápticos, a série com tempo, a inatividade, a recuperação da sessão do HealthKit e as
// complicações são das Tasks 6 a 11.
import Foundation
import HexDesign
import Observation
import WatchCore

// O descanso que conta no Watch: o fim, o começo e o total em segundos (o anel), e a série que vem
// depois dele (o "Agora: ..." da Task 8). Um entry igual ao número de exercícios é a página Terminar.
nonisolated struct WatchRest: Equatable, Sendable {
  var endsAt: Date
  var startedAt: Date
  var total: Int
  var entry: Int
  var set: Int
}

// O lado do iPhone, pelo WatchConnectivity (WatchSessionLink) ou falso nos testes e nos estados
// preparados.
protocol PhoneLink: AnyObject {
  var activated: Bool { get }
  var reachable: Bool { get }
  // Os ids nos outstandingUserInfoTransfers: um evento que ainda vai por transferência não vai de novo.
  var transferring: Set<String> { get }
  // ["events": json] por mensagem; a resposta é o "got", os ids que o iPhone guardou.
  func message(events json: [String], reply: @escaping @MainActor ([String]) -> Void, failed: @escaping @MainActor () -> Void)
  // transferUserInfo(["event": json, "id": id]).
  func transfer(event json: String, id: String)
  // A pergunta do idleCheck (Task 9); nil sem resposta.
  func ask(idleCheck wid: String, reply: @escaping @MainActor (Idle.PhoneReply?) -> Void)
}

// A sessão de treino do HealthKit. A de verdade é a da Task 10; até lá, a EmptyWorkoutHealth.
protocol WorkoutHealth: AnyObject {
  // O batimento de agora, para o HeartRateBadge.
  var heartRate: Double? { get }
  // As calorias ativas do treino até agora.
  var calories: Double? { get }
  // O health do watchStatus: "on", "off" ou "denied". A mais do que o plano dizia: o sendStatus de lá
  // lê o health.status do WorkoutManager, e o protocolo precisa dele para o watchStatus da Task 4.
  var status: String { get }
  func prepare(type: String?)
  func start(workoutID: String, type: String?, at: Date)
  // O recoverActiveWorkoutSession, depois de o app morrer (Task 10).
  func recover(workoutID: String) async -> Bool
  // O "hr" e o "hrMax" do trecho, como o health.stats do openGym.
  func stats(from: Date, to: Date) -> [String: Double]?
  // O SensorPlan do WatchCore (Task 10).
  func pause()
  func resume()
  func end(save: Bool, at: Date) async -> HealthTotals?
  // Os resolvidos: apagados do Saúde, ou sem cópia do Watch.
  func delete(syncIDs: [String], keepTrying: Set<String>) async -> [String]
}

nonisolated struct HealthTotals: Equatable, Sendable {
  var hrAvg: Double?
  var hrMax: Double?
  var calories: Double?
}

// O aviso do fim do descanso. O de verdade é o da Task 8; até lá, o EmptyWatchAlerts.
protocol WatchAlerts: AnyObject {
  func scheduleRest(at: Date, next: String?, sound: Bool)
  func cancelRest()
}

// Sem HealthKit até a Task 10: nenhuma sessão, nenhum batimento, e o treino funciona igual, como no
// openGym com o Saúde desligado.
final class EmptyWorkoutHealth: WorkoutHealth {
  var heartRate: Double? { nil }
  var calories: Double? { nil }
  var status: String { "off" }
  func prepare(type: String?) {}
  func start(workoutID: String, type: String?, at: Date) {}
  func recover(workoutID: String) async -> Bool { false }
  func stats(from: Date, to: Date) -> [String: Double]? { nil }
  func pause() {}
  func resume() {}
  func end(save: Bool, at: Date) async -> HealthTotals? { nil }
  func delete(syncIDs: [String], keepTrying: Set<String>) async -> [String] { [] }
}

// Sem aviso do descanso até a Task 8.
final class EmptyWatchAlerts: WatchAlerts {
  func scheduleRest(at: Date, next: String?, sound: Bool) {}
  func cancelRest() {}
}

@Observable final class WatchStore {
  // As chaves no UserDefaults do Watch. Nada disso vai para o documento (Restrições globais).
  static let stateKey = "hexgym.sessionState"
  static let heardKey = "hexgym.heardFromPhone"
  static let clockKey = "hexgym.clock"
  static let outboxKey = "hexgym.outbox"
  static let healthDeletedKey = "hexgym.healthDeleted"
  // O prefixo do id do treino no Saúde (seção 8.7), o mesmo que o iPhone usa.
  static let healthPrefix = "hexgym-w-"
  // Um lote de mensagem leva uns 65 KB: uma fila longa vai em lotes de 40 (:1586).
  static let batch = 40

  // Tudo o que o Watch sabe do treino, gravado a cada mudança.
  private(set) var state: SessionState {
    didSet { if state != oldValue { save() } }
  }
  // Se algum resumo do iPhone já chegou: até lá, o Início diz para abrir o HexGym no iPhone.
  private(set) var heardFromPhone: Bool
  private(set) var rest: WatchRest? = nil
  // O 3, 2, 1 (a Task 6 desenha): quando começou, e a rotina que ele vai começar.
  private(set) var countdownStart: Date? = nil
  private(set) var summary: WorkoutSummary? = nil
  // O iPhone ativado e ao alcance.
  private(set) var reachable = false
  // As séries marcadas aqui que ainda não chegaram ao iPhone (OutboxCore.waitingSets).
  private(set) var unsentSets = 0

  private let defaults: UserDefaults
  private let link: any PhoneLink
  let health: any WorkoutHealth
  private let alerts: any WatchAlerts
  private let theme: ThemeModel?

  @ObservationIgnored private var countdownSession: ReadySession?
  // A fila de eventos, gravada a cada mudança.
  @ObservationIgnored private var box: Outbox {
    didSet {
      if let data = try? JSONEncoder().encode(box) { defaults.set(data, forKey: Self.outboxKey) }
      updateLink()
    }
  }
  // As amostras do relógio, só de resumos que chegaram por mensagem (ClockOffset).
  @ObservationIgnored private var clockSamples: [ClockSample]
  // O carimbo do resumo mais novo aplicado (SnapshotOrder).
  @ObservationIgnored private var snapshotAt: Double?
  // Para um iPhone sem o restAt: o último fim de descanso seguido, e a série marcada aqui até um
  // resumo dizer que a aplicou (RestMath.phoneRest).
  @ObservationIgnored private var phoneRestEnd: Double?
  @ObservationIgnored private var echoOf: String?
  // Quando a série da vez começou: o fim do descanso antes dela, ou o começo do treino.
  @ObservationIgnored private var setStartedAt = Date()
  // Quando este Watch pegou o treino em andamento (o começo dele, para um iPhone que não manda).
  @ObservationIgnored private var workoutSeenAt: Date?
  // O descanso depois de uma série, para o batimento dele quando acabar.
  @ObservationIgnored private var restAfter: (exId: String, entryIdx: Int, setIdx: Int, wid: String, from: Date, sid: String?)?
  @ObservationIgnored private var restTimer: Task<Void, Never>?
  // Os três últimos treinos que rodaram aqui: a cópia do Saúde deles pode estar a caminho.
  @ObservationIgnored private var recentWorkouts: [String] = []
  @ObservationIgnored private var healthDeleting = false
  // O que roda depois de uma chamada (o HealthKit, uma entrega adiada): os testes esperam por settled().
  @ObservationIgnored private var work: [Task<Void, Never>] = []

  init(defaults: UserDefaults, link: any PhoneLink, health: any WorkoutHealth, alerts: any WatchAlerts, theme: ThemeModel?) {
    self.defaults = defaults
    self.link = link
    self.health = health
    self.alerts = alerts
    self.theme = theme
    let decoder = JSONDecoder()
    let saved = defaults.data(forKey: Self.stateKey).flatMap { try? decoder.decode(SessionState.self, from: $0) }
    state = saved.map(SessionCore.upgraded) ?? SessionState()
    heardFromPhone = defaults.bool(forKey: Self.heardKey)
    clockSamples = defaults.data(forKey: Self.clockKey).flatMap { try? decoder.decode([ClockSample].self, from: $0) } ?? []
    box = defaults.data(forKey: Self.outboxKey).flatMap { try? decoder.decode(Outbox.self, from: $0) } ?? Outbox()
    // Aberto de novo no meio de um treino: o treino como estava, e o descanso que contava continua
    // (um resumo não traz de volta um descanso que este Watch já conhece, protocolo 2).
    if let w = state.workout {
      workoutSeenAt = w.start.map { Date(timeIntervalSince1970: $0 / 1000) }
      let now = Date()
      if let end = state.restEnd, end > Self.ms(now) {
        let from = state.restFrom.map { Date(timeIntervalSince1970: $0 / 1000) }
        runRest(until: Date(timeIntervalSince1970: end / 1000), now: now, startedAt: from, next: upNext())
      }
    }
    updateLink()
  }

  static func ms(_ date: Date) -> Double { date.timeIntervalSince1970 * 1000 }

  // O relógio do Watch menos o do iPhone, em ms: todo evento leva.
  private func clockOff(_ now: Date) -> Double { ClockOffset.offset(clockSamples, now: Self.ms(now)) }

  private var restHaptics: Bool { state.settings.restHaptics ?? true }

  private func save() {
    if let data = try? JSONEncoder().encode(state) { defaults.set(data, forKey: Self.stateKey) }
  }

  // Espera o que as chamadas deixaram rodando (o fim da sessão do HealthKit, o apagar do Saúde).
  func settled() async {
    while !work.isEmpty {
      await work.removeFirst().value
    }
  }

  private func later(_ body: @escaping @MainActor () async -> Void) {
    work.append(Task { await body() })
  }

  // MARK: - Os resumos do iPhone

  // Um resumo como o iPhone mandou, pela mensagem (live) ou pelo contexto da aplicação: aplicado se
  // não for mais velho que o mais novo já aplicado. O tema vai para o ThemeModel do Watch.
  func receive(_ context: WatchContext, live: Bool, now: Date = .now) {
    guard SnapshotOrder.accept(context.at, after: snapshotAt) else { return }
    snapshotAt = SnapshotOrder.next(context.at, after: snapshotAt)
    if let raw = context.theme, let next = HexTheme(rawValue: raw), let theme, theme.theme != next { theme.theme = next }
    guard let snap = try? JSONDecoder().decode(Snapshot.self, from: Data(context.snapshot.utf8)) else { return }
    apply(snap, live: live, now: now)
  }

  private func apply(_ snap: Snapshot, live: Bool, now: Date) {
    let nowMs = Self.ms(now)
    // Só a mensagem diz quanto os relógios estão longe: o contexto pode chegar horas depois de feito.
    if live, snap.now != nil {
      clockSamples = ClockOffset.add(clockSamples, phoneNow: snap.now, watchNow: nowMs)
      if let data = try? JSONEncoder().encode(clockSamples) { defaults.set(data, forKey: Self.clockKey) }
    }
    if !heardFromPhone {
      heardFromPhone = true
      defaults.set(true, forKey: Self.heardKey)
    }
    let before = state
    let next = SessionCore.applySnapshot(before, snap)
    state = next
    // Descartado lá: nada dele é gravado, nem no Saúde, e não há resumo.
    let droppedThere = before.workout.map { $0.id != next.workout?.id && SessionCore.discarded($0.id, in: snap) } ?? false
    if droppedThere {
      ran(before.workout?.id)
      later { [health] in _ = await health.end(save: false, at: now) }
    }
    if let ended = before.workout, next.workout == nil {
      // Terminado no iPhone: a sessão daqui termina também, gravada, e o Watch mostra o resumo.
      if !droppedThere {
        summary = SessionCore.summary(ended, end: nowMs, startedAt: workoutSeenAt.map(Self.ms), endedOnPhone: true)
        ran(ended.id)
        later { [weak self, health] in
          let totals = await health.end(save: true, at: now)
          self?.addTotals(totals)
        }
      }
      clearRest(at: now)
    } else if let w = next.workout, w.id != before.workout?.id {
      // Um treino que este Watch pega (o iPhone começou um, ou o app abriu no meio de um). O descanso
      // do treino de antes era daquele (regra 2).
      if before.workout != nil { clearRest(at: now) }
      setStartedAt = now
      workoutSeenAt = now
      summary = nil
      if let wid = w.id { health.start(workoutID: wid, type: w.healthType, at: now) }
    }
    // As séries marcadas no iPhone: o batimento delas sai das leituras deste Watch.
    let ticks = SessionCore.phoneTicks(before.workout, next.workout)
    for tick in ticks {
      phoneTicked(tick, wid: next.workout?.id ?? "", resting: snap.active?.rest != nil, now: now)
    }
    // A mais nova delas leva o Watch para a série depois dela, em qualquer exercício (:659-665).
    if let last = ticks.last, let to = SessionCore.followTick(state, entry: last.entryIdx, set: last.setIdx) {
      state.entryIndex = to
    }
    followRest(snap, newRest: !ticks.isEmpty, now: now)
    // O que o iPhone aplicou sai da fila; o que falta vai de novo.
    phoneApplied(snap.acked, now: now)
    removeDeletedFromHealth(snap.healthGone)
  }

  // O descanso do iPhone no resumo do treino daqui (:667-691).
  private func followRest(_ snap: Snapshot, newRest: Bool, now: Date) {
    let nowMs = Self.ms(now)
    let ours = state.workout != nil && state.workout?.id == snap.active?.id
    if ours, let a = snap.active,
       let f = RestMath.follow(restAt: a.restAt, mine: state.restAt ?? 0, rest: a.rest, paused: a.restPaused, left: a.restLeft,
                               off: clockOff(now), current: rest.map { Self.ms($0.endsAt) }, now: nowMs) {
      // Protocolo 2: o descanso do iPhone pelo carimbo (regra 3). Mais novo que a última mudança
      // daqui: seguido, seja o que for; mais velho ou igual: nunca.
      state.restAt = f.restAt
      echoOf = nil
      switch f.action {
      case .ignore, .keep:
        break
      case .run(let endMs):
        // Mudado lá (+15 no iPhone): o anel guarda o começo. Um descanso novo começa no fim menos o
        // total que o iPhone manda (o anel de um descanso pego no meio não volta ao cheio), e sem o
        // total, agora, como lá.
        let end = Date(timeIntervalSince1970: endMs / 1000)
        let phoneStart = a.rest?.total.map { min(now, end.addingTimeInterval(-$0)) }
        let from = rest != nil && !newRest ? rest?.startedAt : phoneStart
        runRest(until: end, now: now, startedAt: from, next: upNext())
      case .pause:
        // O iPhone do HexGym não pausa o descanso (o resumo não leva o restPaused, escolha 16).
        break
      case .end:
        if rest != nil { clearRest(at: now) }
      }
    } else {
      // Um iPhone sem o restAt: só um fim que ele ainda não mandou; o primeiro resumo que aplicou a
      // última série daqui traz o eco do descanso dela, que não recomeça nada (RestMath.phoneRest).
      let echo = echoOf.map { (snap.acked ?? []).contains($0) } ?? false
      if echo { echoOf = nil }
      let step = RestMath.phoneRest(ours ? snap.active?.rest?.endsAt : nil, last: phoneRestEnd, echo: echo)
      phoneRestEnd = step.last
      if step.start, let endsAt = step.last {
        let end = Date(timeIntervalSince1970: endsAt / 1000)
        if end != rest?.endsAt { runRest(until: end, now: now, next: upNext()) }
      }
    }
  }

  // Uma série que o iPhone marcou com este Watch no treino: o batimento dela é medido aqui, do começo
  // da série até a marca de lá, e vai num setHr; o descanso antes dela fecha na marca (:790-808).
  private func phoneTicked(_ t: SessionCore.PhoneTick, wid: String, resting: Bool, now: Date) {
    let at = Date(timeIntervalSince1970: (t.at + clockOff(now)) / 1000)
    // Uma marca de antes desta série começar, ou do futuro (os relógios fora): nada para medir.
    guard at > setStartedAt, at <= now.addingTimeInterval(60) else { return }
    let setFrom = setStartedAt
    closeRest(at: at, now: now)
    if let hr = health.stats(from: setFrom, to: at) {
      var event: Event = ["id": UUID().uuidString, "type": "setHr", "wid": wid, "exId": t.exId,
                          "entryIdx": t.entryIdx, "setIdx": t.setIdx, "hr": hr]
      if let sid = t.sid { event["sid"] = sid }
      send(event, now: now)
    }
    setStartedAt = at
    if resting { restAfter = (t.exId, t.entryIdx, t.setIdx, wid, at, t.sid) }
  }

  private func addTotals(_ totals: HealthTotals?) {
    guard let totals, var s = summary else { return }
    s.hrAvg = totals.hrAvg
    s.hrMax = totals.hrMax
    s.calories = totals.calories
    summary = s
  }

  // MARK: - O que a pessoa faz no pulso

  // "Começar": a contagem 3, 2, 1, com a sessão do HealthKit preparada enquanto isso. A Task 6 desenha
  // a contagem e chama o begin no fim.
  func start(_ session: ReadySession, now: Date) {
    guard state.workout == nil else { return }
    countdownSession = session
    countdownStart = now
    health.prepare(type: session.healthType)
  }

  // A contagem acabou: o treino começa aqui, o evento start vai ao iPhone e a sessão do HealthKit abre.
  func begin(now: Date) {
    guard let session = countdownSession else { return }
    countdownSession = nil
    countdownStart = nil
    // Um treino veio do iPhone enquanto isso: é esse que roda.
    guard state.workout == nil else { return }
    let wid = "watch-" + UUID().uuidString
    let (next, event) = SessionCore.start(state, session, wid: wid, at: Self.ms(now), id: UUID().uuidString)
    send(event, now: now)
    state = next
    setStartedAt = now
    workoutSeenAt = now
    restAfter = nil
    summary = nil
    health.start(workoutID: wid, type: session.healthType, at: now)
  }

  // Uma série feita: os números da tela (um lado de uma série por lado; os segundos de uma série com
  // tempo; nada no cardio), o setDone na hora, e o descanso que o SessionCore.next diz (:721-784).
  func tick(entry ei: Int, set si: Int, side: String?, w: Double?, r: Double?, sec: Double?, effort: Effort.Rating?, now: Date) {
    guard let workout = state.workout, workout.entries.indices.contains(ei), workout.entries[ei].sets.indices.contains(si) else { return }
    let e = workout.entries[ei]
    let nowMs = Self.ms(now)
    let setFrom = setStartedAt
    closeRest(at: now, now: now)
    let hr = health.stats(from: setFrom, to: now)
    let off = clockOff(now)
    let (next, event0) = SessionCore.tick(state, entry: ei, set: si, side: side, w: w, r: r, sec: sec,
                                          at: nowMs, id: UUID().uuidString, hr: hr, effort: effort, off: off)
    let (to, restDue) = SessionCore.next(after: next, entry: ei, set: si)
    let restFor = e.restSec ?? workout.restSec
    let rests = restDue && restFor > 0 && to < (next.workout?.entries.count ?? 0)
    // Protocolo 2: o descanso que a série começa vai com ela (0: nenhum), para o iPhone contar o mesmo.
    if var event = event0 {
      event["restEnd"] = rests ? nowMs + restFor * 1000 : 0
      // Mandado antes de gravar: morto no meio, o iPhone ainda tem a série (e o resumo seguinte a traz).
      send(event, now: now)
    }
    state = next
    // A última mudança do descanso daqui passa a ser esta série, no relógio do iPhone (regra 4).
    state.restAt = max(state.restAt ?? 0, nowMs - off)
    setStartedAt = now
    if to != ei { state.entryIndex = to }
    if rests {
      runRest(until: now.addingTimeInterval(restFor), now: now, next: upNext())
      restAfter = (e.id, ei, si, workout.id ?? "", now, e.sets[si].sid)
    }
  }

  // Uma série pulada (o toque longo em "Série feita"): não feita, a próxima vem.
  func skip(entry ei: Int, set si: Int) {
    state = SessionCore.skip(state, entry: ei, set: si)
    if SessionCore.setIndex(state, entry: ei) == nil {
      state.entryIndex = SessionCore.next(after: state, entry: ei, set: si).entry
    }
  }

  // "+15 s": o descanso que conta vai mais longe, aqui e no iPhone.
  func adjustRest(by seconds: Int, now: Date) {
    guard let r = rest else { return }
    let to = r.endsAt.addingTimeInterval(TimeInterval(seconds))
    guard to > now else { skipRest(now: now); return }
    runRest(until: to, now: now, startedAt: r.startedAt, next: (r.entry, r.set))
    sendRest(to, now: now)
  }

  // "Pular": o descanso acaba aqui e no iPhone.
  func skipRest(now: Date) {
    guard rest != nil else { return }
    clearRest(at: now)
    sendRest(nil, now: now)
  }

  // O fim do treino: "Terminar" grava (o iPhone grava com o finish dele) e "Descartar" não grava nada,
  // nem aqui nem no Saúde (:1349-1385).
  func finish(discard: Bool, now: Date) async {
    guard let ended = state.workout else { return }
    let nowMs = Self.ms(now)
    closeRest(at: now, now: now)
    let (next, event) = SessionCore.finish(state, at: nowMs, id: UUID().uuidString, discard: discard)
    guard let event else { return }
    summary = discard ? nil : SessionCore.summary(ended, end: nowMs, startedAt: workoutSeenAt.map(Self.ms))
    ran(ended.id)
    clearRest(at: now)
    send(event, now: now)
    state = next
    let totals = await health.end(save: !discard, at: now)
    if !discard { addTotals(totals) }
  }

  func dismissSummary() {
    summary = nil
  }

  // MARK: - O descanso

  // A série que vem: a página da vez e a primeira série por fazer nela.
  private func upNext() -> (entry: Int, set: Int) {
    (state.entryIndex, SessionCore.setIndex(state, entry: state.entryIndex) ?? 0)
  }

  // O descanso conta até o end; gravado com o treino, para voltar depois de o app morrer, e com o aviso
  // do fim agendado 2 s depois dele (escolha 5: com o app rodando, a Task 8 toca o háptico e o cancela).
  private func runRest(until end: Date, now: Date, startedAt: Date? = nil, next: (entry: Int, set: Int)) {
    restTimer?.cancel()
    guard end > now else {
      rest = nil
      state.restEnd = nil
      state.restFrom = nil
      alerts.cancelRest()
      return
    }
    let from = startedAt ?? now
    rest = WatchRest(endsAt: end, startedAt: from, total: Int(end.timeIntervalSince(from).rounded()), entry: next.entry, set: next.set)
    state.restEnd = Self.ms(end)
    state.restFrom = Self.ms(from)
    let name = state.workout.flatMap { $0.entries.indices.contains(next.entry) ? $0.entries[next.entry].name : nil }
    alerts.scheduleRest(at: end.addingTimeInterval(2), next: name, sound: restHaptics)
    restTimer = Task { [weak self] in
      try? await Task.sleep(for: .seconds(max(0, end.timeIntervalSinceNow)))
      guard !Task.isCancelled else { return }
      self?.restRanOutIfDue(now: .now)
    }
  }

  // O fim do descanso chegou: a página da série volta, e o batimento do descanso vai com a série.
  func restRanOutIfDue(now: Date) {
    guard let r = rest, r.endsAt <= now else { return }
    restTimer?.cancel()
    closeRest(at: r.endsAt, now: now)
    rest = nil
    state.restEnd = nil
    state.restFrom = nil
  }

  // O descanso acaba aqui sem dizer nada ao iPhone (um treino que acabou, um resumo que o tirou).
  private func clearRest(at now: Date) {
    closeRest(at: now, now: now)
    restTimer?.cancel()
    restTimer = nil
    rest = nil
    if state.restEnd != nil || state.restFrom != nil {
      state.restEnd = nil
      state.restFrom = nil
    }
    alerts.cancelRest()
  }

  // O descanso depois de uma série fechou: o batimento dele vai para aquela série (:1481-1492).
  private func closeRest(at end: Date, now: Date) {
    guard let r = restAfter else { return }
    restAfter = nil
    setStartedAt = end
    guard let hr = health.stats(from: r.from, to: end) else { return }
    var event: Event = ["id": UUID().uuidString, "type": "setHr", "wid": r.wid, "exId": r.exId,
                        "entryIdx": r.entryIdx, "setIdx": r.setIdx, "restHr": hr]
    if let sid = r.sid { event["sid"] = sid }
    send(event, now: now)
  }

  // O +15 s ou o Pular daqui: o iPhone muda o dele também (o evento rest), e o carimbo do descanso
  // daqui passa a ser agora (:892).
  private func sendRest(_ end: Date?, now: Date) {
    guard let r = SessionCore.rest(state, endsAt: end.map(Self.ms), at: Self.ms(now), off: clockOff(now), id: UUID().uuidString) else { return }
    state = r.0
    send(r.1, now: now)
  }

  // MARK: - O Saúde

  private func ran(_ wid: String?) {
    guard let wid else { return }
    recentWorkouts = Array((recentWorkouts.filter { $0 != wid } + [wid]).suffix(3))
  }

  // Dos treinos apagados no iPhone, os que este Watch ainda não tirou do Saúde: só os ids com o
  // prefixo do HexGym, sem repetir. É o SessionCore.healthToDelete com o hexgym-w- no lugar do
  // opengym-w-, que a cópia do WatchCore não muda (escolha 1).
  static func healthToDelete(_ gone: [String]?, done: [String]) -> [String] {
    let seen = Set(done)
    var out: [String] = []
    for id in gone ?? [] where id.hasPrefix(healthPrefix) && !seen.contains(id) && !out.contains(id) { out.append(id) }
    return out
  }

  // As cópias que este Watch gravou de treinos apagados no iPhone saem do Saúde uma vez (os ids
  // resolvidos ficam guardados), e o iPhone fica sabendo, para parar de tentar (:1027-1045).
  private func removeDeletedFromHealth(_ gone: [String]?) {
    guard !healthDeleting else { return }
    let todo = Self.healthToDelete(gone, done: defaults.stringArray(forKey: Self.healthDeletedKey) ?? [])
    guard !todo.isEmpty else { return }
    healthDeleting = true
    let recent = Set(recentWorkouts.map { Self.healthPrefix + $0 })
    later { [weak self, health] in
      let settled = await health.delete(syncIDs: todo, keepTrying: recent)
      guard let self else { return }
      healthDeleting = false
      guard !settled.isEmpty else { return }
      let done = defaults.stringArray(forKey: Self.healthDeletedKey) ?? []
      defaults.set(SessionCore.healthDeleted(done, adding: settled), forKey: Self.healthDeletedKey)
      if let event = SessionCore.healthDeletedEvent(settled, id: UUID().uuidString) { send(event, now: .now) }
    }
  }

  // MARK: - A fila de eventos

  // Um evento para o iPhone: primeiro na fila (gravada), depois sai. Fica na fila até o iPhone dizer
  // que o aplicou (o id no acked de um resumo). Todo evento diz quanto o relógio daqui está fora do
  // do iPhone (o off, protocolo 2).
  private func send(_ event0: Event, now: Date) {
    var event = event0
    if event["off"] == nil { event["off"] = clockOff(now) }
    guard let added = OutboxCore.add(box, event) else { return }
    box = added.0
    // Uma série marcada aqui: o resumo que a aplicar traz o eco do descanso dela (RestMath.phoneRest).
    if (event["type"] as? String) == "setDone", let id = event["id"] as? String { echoOf = id }
    deliver([added.1], now: now)
  }

  // Para o iPhone, na ordem: com alcance, por mensagem (o got diz o que ele guardou); sem alcance, ou
  // quando a mensagem falha ou o got não traz um id, por transferência, que o sistema entrega depois.
  private func deliver(_ items: [OutItem], now: Date) {
    guard !items.isEmpty, link.activated else { return }
    box = OutboxCore.sent(box, items.map(\.id), now: Self.ms(now))
    guard link.reachable else {
      transferAll(items)
      return
    }
    for start in stride(from: 0, to: items.count, by: Self.batch) {
      let batch = Array(items[start..<min(start + Self.batch, items.count)])
      link.message(events: batch.map(\.json), reply: { [weak self] got in
        guard let self else { return }
        let stored = Set(got)
        if !stored.isEmpty { box = OutboxCore.delivered(box, Array(stored)) }
        let missed = batch.filter { !stored.contains($0.id) }
        if !missed.isEmpty { transferAll(missed) }
      }, failed: { [weak self] in
        self?.transferAll(batch)
      })
    }
  }

  // Cada um uma vez na fila do sistema: um evento cuja transferência ainda não terminou não vai de novo.
  private func transferAll(_ items: [OutItem]) {
    guard link.activated else { return }
    let outstanding = link.transferring
    for item in items where !outstanding.contains(item.id) {
      link.transfer(event: item.json, id: item.id)
    }
    updateLink()
  }

  // O que venceu sai; com reconnect, tudo o que o iPhone ainda não guardou.
  private func flush(reconnect: Bool = false, now: Date) {
    guard link.activated else { return }
    let nowMs = Self.ms(now)
    deliver(reconnect ? OutboxCore.onReconnect(box, now: nowMs) : OutboxCore.due(box, now: nowMs), now: now)
  }

  // O iPhone aplicou estes: saem da fila; depois, o que falta vai de novo.
  private func phoneApplied(_ ids: [String]?, now: Date) {
    if let ids, !ids.isEmpty { box = OutboxCore.ack(box, ids) }
    flush(now: now)
  }

  private func updateLink() {
    let r = link.activated && link.reachable
    if reachable != r { reachable = r }
    let sets = OutboxCore.waitingSets(box)
    if unsentSets != sets { unsentSets = sets }
  }

  // MARK: - O que o WatchSessionLink conta

  // A sessão ativou (o app abriu): o que espera sai, e o iPhone fica sabendo deste Watch.
  func linkActivated(now: Date = .now) {
    updateLink()
    flush(reconnect: true, now: now)
    sendStatus(now: now)
  }

  // O iPhone voltou ao alcance, ou saiu: o que ele pode não ter recebido vai agora, por mensagem.
  func reachabilityChanged(now: Date = .now) {
    updateLink()
    if link.reachable { flush(reconnect: true, now: now) }
  }

  // Uma transferência terminou: entregue, ou falhou e vai de novo quando vencer (:1668).
  func transferFinished(id: String?, failed: Bool) {
    if !failed, let id {
      box = OutboxCore.delivered(box, [id])
    } else if failed {
      // Não tentada de novo pelo sistema: a fila manda de novo quando ela vencer.
      Task { [weak self] in
        try? await Task.sleep(for: .seconds(OutboxCore.resendMs / 1000 + 1))
        self?.flush(now: .now)
      }
    }
    updateLink()
  }

  // O que os Ajustes do iPhone mostram deste Watch: o Saúde e a versão (:1754).
  private func sendStatus(now: Date) {
    let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
    send(["id": UUID().uuidString, "type": "watchStatus", "health": health.status, "version": version, "at": Self.ms(now)], now: now)
  }

  #if DEBUG
  // Os estados preparados (WatchFixtures): o resumo do fim de um treino, sem rodar o fim.
  func prepare(summary: WorkoutSummary) {
    self.summary = summary
  }
  #endif
}
