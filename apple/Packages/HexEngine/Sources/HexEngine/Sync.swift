// A sincronização do openGym (Task 2 do plano da frente 5A, escolhas 1, 5, 7 e 16), do sync.js: as
// decisões do cliente do openGym (frontend/src/lib/sync-client.js, que reproduz o store/useStore.js
// da 1.4.6) sobre o documento aberto. Toda a regra fica no JS do openGym (seção 8.4 do design doc):
// o corpo do PUT, o 409, o que fazer com o que o servidor mandou, a adoção depois do pareamento. O
// Swift só leva e traz: o coordenador da Task 6 (HexSync) faz o pedido, passa a resposta para cá e
// faz o que a decisão diz.
//
// O HexEngine não depende do HexStore nem do HexSync: a base e a resposta do servidor têm modelos
// próprios aqui, e o coordenador converte do SyncBase do HexStore e das respostas do OpenGymClient. O
// documento só troca dentro do motor, e só quando a decisão traz uma cópia nova (changed); o app
// grava depois pelo document(), como numa ação.

import Foundation

// A revisão do servidor de que o documento descende: a rev, o _ts da cópia que foi (em ms) e o wid
// da escrita, quando o servidor deu um.
public struct EngineSyncBase: Codable, Equatable, Hashable, Sendable {
  public var rev: Int
  public var ts: Double
  public var wid: String?
  public init(rev: Int, ts: Double, wid: String? = nil) { (self.rev, self.ts, self.wid) = (rev, ts, wid) }
}

// A resposta do servidor a um pedido da sincronização, como o motor a lê.
public enum EngineSyncReply: Equatable, Sendable {
  // 200: o GET /api/data traz state e rev; o GET /api/data/rev e o PUT trazem rev e wid. O state vai
  // nos bytes do JSON como vieram do servidor.
  case ok(rev: Int?, wid: String? = nil, state: Data? = nil)
  // 409 do PUT: outro aparelho escreveu antes; o servidor manda a cópia dele.
  case conflict(rev: Int, state: Data?)
  // Outro código HTTP (401, 404, 413, 500...), com o code do erro quando há (cf-access, not-paired).
  case failed(status: Int, code: String? = nil)
  // Sem resposta: sem rede, DNS, tempo esgotado.
  case unreachable(code: String = "network")
}

// O que a adoção depois do pareamento pergunta: quantos treinos, pesagens, exercícios personalizados,
// rotinas e outras coisas montadas (plano, notas, cartões) este aparelho tem e o servidor não (o
// localExtras do openGym). Para "Este iPhone tem 3 treinos e 1 rotina que o servidor não tem."
public struct AdoptQuestion: Codable, Equatable, Sendable {
  public let workouts: Int
  public let bodyweight: Int
  public let customEx: Int
  public let routines: Int
  public let setup: Int

  private enum Keys: String, CodingKey { case workouts, bodyweight, customEx, routines, setup }
  // O openGym só manda routines e setup quando são mais que zero.
  public init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    workouts = try c.decode(Int.self, forKey: .workouts)
    bodyweight = try c.decode(Int.self, forKey: .bodyweight)
    customEx = try c.decode(Int.self, forKey: .customEx)
    routines = try c.decodeIfPresent(Int.self, forKey: .routines) ?? 0
    setup = try c.decodeIfPresent(Int.self, forKey: .setup) ?? 0
  }
  public init(workouts: Int, bodyweight: Int, customEx: Int, routines: Int = 0, setup: Int = 0) {
    (self.workouts, self.bodyweight, self.customEx, self.routines, self.setup) = (workouts, bodyweight, customEx, routines, setup)
  }
}

// A resposta da pergunta da adoção (escolha 5).
public enum AdoptChoice: String, Codable, Sendable {
  case merge     // "Juntar com o servidor"
  case server    // "Usar só o do servidor": a cópia do aparelho fica guardada (kept)
}

// As opções da adoção: se esta cópia já era da conta (o aparelho pareado de novo), o pre que a
// primeira tentativa devolveu (quando ela não chegou ao servidor ou a pergunta ficou aberta) e a
// resposta da pergunta.
public struct AdoptOptions: Equatable, Sendable {
  public var sameAccount: Bool
  public var pre: Data?
  public var choice: AdoptChoice?
  public init(sameAccount: Bool, pre: Data? = nil, choice: AdoptChoice? = nil) { (self.sameAccount, self.pre, self.choice) = (sameAccount, pre, choice) }
}

// O corpo do PUT /api/data, a cópia sem o treino em andamento (escolha 7), com o _ts dela (para o
// syncAfterPush) e a impressão digital dela, tirada no mesmo momento: a que vale quando o PUT chega,
// mesmo que o documento mude enquanto ele vai.
public struct SyncPush: Equatable, Sendable {
  public let body: Data
  public let sentTs: Double
  public let fingerprint: Data
}

// O que a sincronização decidiu, já aplicado ao documento do motor:
//   changed      o documento aberto foi trocado (o app grava o document() de novo);
//   base, owed   onde a cópia fica com o servidor, para o sync-base.json;
//   push         um PUT deve sair já, com o syncPushBody da base nova; force: sem baseRev, por cima do
//                servidor (syncPushBody(base: nil));
//   confirmed    o aparelho e o servidor ficaram com a mesma cópia; fingerprint é a impressão digital
//                dela, para guardar (nil depois de um PUT: vale a do SyncPush);
//   ask          a pergunta da adoção, sem nada mudado; pre, o que a adoção registrou ao começar, para
//                guardar e passar na próxima tentativa;
//   kept         a cópia do aparelho, no texto que o app grava, para guardar como "Este iPhone, antes
//                de conectar" (só na adoção com "Usar só o do servidor").
public struct SyncDecision: Equatable, Sendable {
  public let changed: Bool
  public let base: EngineSyncBase?
  public let owed: Bool
  public let push: Bool
  public let force: Bool
  public let confirmed: Bool
  public let ask: AdoptQuestion?
  public let kept: Data?
  public let pre: Data?
  public let fingerprint: Data?
}

// O que o aparelho tem que o servidor não viu: owed quando apagar a cópia agora perderia alguma
// coisa, e count quantas entradas mudaram (mais uma para os ajustes e o plano), ou nil quando não
// há impressão digital para comparar.
public struct UnsyncedChanges: Codable, Equatable, Sendable {
  public let owed: Bool
  public let count: Int?
}

extension HexEngine {
  // O corpo do PUT contra a base (nil: sem baseRev, por cima do servidor), com o _ts e a impressão
  // digital da cópia que vai, as duas do mesmo instante, sem outra chamada no meio.
  public func syncPushBody(base: EngineSyncBase?) throws -> SyncPush {
    let body = try run("syncPushBody", [Self.syncText(base)])
    let fingerprint = try run("syncFingerprint", [])
    // Uma cópia que nunca mudou não tem _ts: o motor conta 0, como o writeSync do openGym.
    let ts = JSONText.value(at: ["state", "_ts"], in: body).flatMap { Double(String(decoding: $0, as: UTF8.self)) } ?? 0
    return SyncPush(body: body, sentTs: ts, fingerprint: fingerprint)
  }

  // Depois do PUT: o sentTs do SyncPush, a base com que ele foi, a resposta e quantos 409 seguidos
  // vieram antes (0 a 2).
  public func syncAfterPush(sentTs: Double, base: EngineSyncBase?, reply: EngineSyncReply, attempt: Int, now: Date = .now) throws -> SyncDecision {
    try Self.decision(run("syncAfterPush", [sentTs, Self.syncText(base), Self.replyText(reply), attempt, Self.ms(now)]))
  }

  // Depois do GET /api/data.
  public func syncAfterPull(base: EngineSyncBase?, owed: Bool, reply: EngineSyncReply, now: Date = .now) throws -> SyncDecision {
    try Self.decision(run("syncAfterPull", [Self.syncText(base), owed, Self.replyText(reply), Self.ms(now)]))
  }

  // Depois do GET /api/data/rev: se é preciso o GET /api/data.
  public func syncNeedsPull(base: EngineSyncBase?, owed: Bool, reply: EngineSyncReply) throws -> Bool {
    let text = try run("syncNeedsPull", [Self.syncText(base), owed, Self.replyText(reply)])
    guard let value = try? JSONDecoder().decode(Bool.self, from: text)
    else { throw EngineError.javaScript("HexEngine: o syncNeedsPull devolveu \(String(decoding: text, as: UTF8.self))") }
    return value
  }

  // A adoção depois do pareamento, com a resposta do GET /api/data.
  public func syncAdopt(base: EngineSyncBase?, owed: Bool, reply: EngineSyncReply, options: AdoptOptions, now: Date = .now) throws -> SyncDecision {
    var text = Data(#"{"sameAccount":"#.utf8) + Data((options.sameAccount ? "true" : "false").utf8)
    if let choice = options.choice { text += Data(#","choice":"#.utf8) + (try JSONEncoder().encode(choice.rawValue)) }
    if let pre = options.pre { text += Data(#","pre":"#.utf8) + pre }
    text += Data("}".utf8)
    return try Self.decision(run("syncAdopt", [Self.syncText(base), owed, Self.replyText(reply), String(decoding: text, as: UTF8.self), Self.ms(now)]))
  }

  // O que o documento aberto tem que o servidor não viu, contra a impressão digital guardada.
  public func syncUnsynced(fingerprint: Data?, owed: Bool, base: EngineSyncBase?) throws -> UnsyncedChanges {
    let fp = fingerprint.map { String(decoding: $0, as: UTF8.self) } ?? "null"
    let text = try run("syncUnsynced", [fp, owed, Self.syncText(base)])
    do {
      return try JSONDecoder().decode(UnsyncedChanges.self, from: text)
    } catch {
      throw EngineError.javaScript("HexEngine: a resposta não é um UnsyncedChanges: \(error)")
    }
  }

  // A impressão digital do documento aberto (o syncFingerprint do openGym), em texto JSON.
  public func syncFingerprint() throws -> Data {
    try run("syncFingerprint", [])
  }

  // Uma base em texto JSON, ou "null".
  private static func syncText(_ base: EngineSyncBase?) throws -> String {
    guard let base else { return "null" }
    return String(decoding: try JSONEncoder().encode(base), as: UTF8.self)
  }

  // A resposta em texto JSON, no formato do sync-client.js: { status, rev, wid, state } ou
  // { status, code }. O state entra como os bytes que vieram do servidor.
  static func replyText(_ reply: EngineSyncReply) throws -> String {
    func fields(_ pairs: [(String, Any?)]) throws -> Data {
      let present = Dictionary(uniqueKeysWithValues: pairs.compactMap { pair in pair.1.map { (pair.0, $0) } })
      return try JSONSerialization.data(withJSONObject: present, options: [.sortedKeys])
    }
    var head: Data
    var state: Data?
    switch reply {
    case let .ok(rev, wid, body): head = try fields([("status", 200), ("rev", rev), ("wid", wid)]); state = body
    case let .conflict(rev, body): head = try fields([("status", 409), ("rev", rev)]); state = body
    case let .failed(status, code): head = try fields([("status", status), ("code", code)])
    case let .unreachable(code): head = try fields([("status", "error"), ("code", code)])
    }
    if let state {
      head.removeLast()
      head += Data(#","state":"#.utf8) + state + Data("}".utf8)
    }
    return String(decoding: head, as: UTF8.self)
  }

  // A decisão do motor no modelo: kept, pre e fingerprint ficam nos bytes que o motor escreveu.
  private static func decision(_ data: Data) throws -> SyncDecision {
    struct Reply: Decodable {
      let changed: Bool, owed: Bool, push: Bool, force: Bool, confirmed: Bool
      let base: EngineSyncBase?
      let ask: AdoptQuestion?
    }
    let r: Reply
    do {
      r = try JSONDecoder().decode(Reply.self, from: data)
    } catch {
      throw EngineError.javaScript("HexEngine: a resposta não é uma SyncDecision: \(error)")
    }
    return SyncDecision(
      changed: r.changed, base: r.base, owed: r.owed, push: r.push, force: r.force, confirmed: r.confirmed, ask: r.ask,
      kept: JSONText.value(at: ["kept"], in: data), pre: JSONText.value(at: ["pre"], in: data),
      fingerprint: JSONText.value(at: ["fingerprint"], in: data))
  }
}
