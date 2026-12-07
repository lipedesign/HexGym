// As chamadas do protocolo do openGym (api/server.js), por URLSession, como o app de celular do
// openGym faz (Restrições globais do plano da fase 5A, "O protocolo do openGym"):
//   POST /api/pair/redeem {code}   -> {token, user}
//   GET  /api/me                   -> {user, token?}  (um token renovado, depois da metade da vida)
//   GET  /api/config               -> {gzip_body?}    (o servidor só diz com sessão)
//   GET  /api/data                 -> {state, rev}
//   GET  /api/data/rev             -> {rev, wid?}
//   PUT  /api/data {state, ...}    -> {rev, wid} ou 409 {error: 'conflict', rev, state}
// Depois do pareamento, toda chamada leva Authorization: Bearer <token>, e nenhuma leva cookie: o
// servidor lê o cookie antes do token, e um cookie guardado faria outra sessão valer.
//
// O cliente só leva e traz: o corpo do PUT vem pronto do motor, e o state que o servidor devolve
// passa como Data crua, sem decodificar o documento no Swift. Das respostas grandes (o GET /api/data e
// o 409), um leitor que só separa as chaves do primeiro nível do JSON tira o state como veio e
// decodifica só o resto, que é pequeno.
//
// O gzip (escolha 6): com put(_:gzip: true), o corpo vai em gzip, com Content-Encoding: gzip. Um 415,
// ou um 400 com invalid json ou invalid gzip, é a recusa do gzip (o openGym 1.4.6 diz invalid gzip; um
// servidor mais antigo lê os bytes como JSON e diz invalid json): o mesmo envio sai de novo na hora,
// como texto, e o cliente guarda o gzipRefused, que vale até o fim da execução do app, como o noGzip do
// store/useStore.js da 1.4.6. O ator vive a execução inteira, e os envios seguintes vão como texto.

import Foundation

// Cada falha de uma chamada. O coordenador trata todas do mesmo jeito: a cópia fica devida.
public enum SyncError: Error, Equatable, Sendable {
  // Sem resposta do servidor: sem rede, servidor parado, nome que não resolve, tempo esgotado.
  case offline
  // 401: o token não vale mais (a pessoa pareia de novo).
  case unauthorized
  // 413: o corpo passou do limite do servidor (o MAX_BODY de 5 MB) ou do proxy na frente dele.
  case tooLarge
  // Qualquer outra resposta que não é a esperada, com o código HTTP.
  case server(Int)
  // Uma resposta que não é o JSON que a rota devolve.
  case badReply
}

public struct ServerUser: Codable, Equatable, Sendable {
  public let id: String
  public let name: String
  public init(id: String, name: String) { self.id = id; self.name = name }
}

public struct Pairing: Codable, Equatable, Sendable {
  public let token: String
  public let user: ServerUser
}

public struct Me: Codable, Equatable, Sendable {
  public let user: ServerUser
  // Um token novo, quando o servidor renovou o de agora: ele troca o guardado.
  public let token: String?
}

// O token é a chave da conta no servidor (escolha 3 do plano da 5A), e as telas registram erros: o
// texto de um Pairing ou de um Me, num "\(pairing)", num print ou num dump, mostra a conta e
// "token: <oculto>". O dump não lê o description, e sim o Mirror, por isso o customMirror também.
private let hiddenToken = "<oculto>"

extension Pairing: CustomStringConvertible, CustomDebugStringConvertible, CustomReflectable {
  public var description: String { "Pairing(user: \(String(reflecting: user)), token: \(hiddenToken))" }
  public var debugDescription: String { description }
  public var customMirror: Mirror {
    Mirror(self, children: ["user": user, "token": hiddenToken], displayStyle: .struct)
  }
}

extension Me: CustomStringConvertible, CustomDebugStringConvertible, CustomReflectable {
  // Sem token renovado, "token: nil", como o texto de sempre.
  private var shownToken: String? { token == nil ? nil : hiddenToken }
  public var description: String { "Me(user: \(String(reflecting: user)), token: \(shownToken ?? "nil"))" }
  public var debugDescription: String { description }
  public var customMirror: Mirror {
    Mirror(self, children: ["user": user, "token": shownToken as Any], displayStyle: .struct)
  }
}

public struct DataReply: Equatable, Sendable {
  // O documento como veio, ou nil quando a conta ainda não tem um.
  public let state: Data?
  // nil num servidor de antes das revisões.
  public let rev: Int?
  public init(state: Data?, rev: Int?) { self.state = state; self.rev = rev }
}

public struct RevReply: Equatable, Sendable {
  public let rev: Int?
  public let wid: String?
  public init(rev: Int?, wid: String?) { self.rev = rev; self.wid = wid }
}

public struct ServerConfig: Equatable, Sendable {
  // O gzip_body do GET /api/config: o servidor lê o PUT /api/data em gzip.
  public let gzipBody: Bool
  public init(gzipBody: Bool) { self.gzipBody = gzipBody }
}

public enum PutReply: Equatable, Sendable {
  // O servidor gravou: a revisão nova (nil num servidor de antes das revisões) e o id da gravação.
  case ok(rev: Int?, wid: String?)
  // 409: outro aparelho escreveu no meio. A revisão de agora e o documento do servidor, como veio
  // (nil quando a conta não tem um).
  case conflict(rev: Int, state: Data?)
}

public actor OpenGymClient {
  public nonisolated let address: ServerAddress
  // O token da sessão: o do começo, o do redeem ou o renovado que o me() recebeu.
  public private(set) var token: String?
  // Um envio em gzip foi recusado nesta execução, e os próximos vão como texto.
  public private(set) var gzipRefused = false
  private let session: URLSession

  public init(address: ServerAddress, token: String?, session: URLSession = .shared) {
    self.address = address
    self.token = token
    self.session = session
  }

  // Troca o token que as chamadas levam (o guardado de outra vez, ou nenhum).
  public func use(token: String?) { self.token = token }

  // O código de 8 caracteres que o openGym mostra nos Ajustes vira o token desta conta, que o cliente
  // passa a usar. Um código errado, vencido ou já usado é o 400 do servidor (.server(400)).
  public func redeem(code: String) async throws(SyncError) -> Pairing {
    let body = try Self.encode(["code": code])
    let (status, data) = try await send("POST", "/api/pair/redeem", body: body, authorized: false)
    guard status == 200 else { throw Self.failure(status) }
    let pairing = try Self.decode(Pairing.self, data)
    token = pairing.token
    return pairing
  }

  // A conta do token. Um token renovado na resposta passa a ser o que o cliente usa.
  public func me() async throws(SyncError) -> Me {
    let (status, data) = try await send("GET", "/api/me")
    guard status == 200 else { throw Self.failure(status) }
    let me = try Self.decode(Me.self, data)
    if let renewed = me.token { token = renewed }
    return me
  }

  public func config() async throws(SyncError) -> ServerConfig {
    struct Reply: Decodable { let gzip_body: Bool? }
    let (status, data) = try await send("GET", "/api/config")
    guard status == 200 else { throw Self.failure(status) }
    return ServerConfig(gzipBody: try Self.decode(Reply.self, data).gzip_body ?? false)
  }

  public func data() async throws(SyncError) -> DataReply {
    let (status, data) = try await send("GET", "/api/data")
    guard status == 200 else { throw Self.failure(status) }
    let fields = try Self.fields(data)
    return DataReply(state: Self.raw(fields["state"]), rev: try Self.int(fields["rev"]))
  }

  public func rev() async throws(SyncError) -> RevReply {
    struct Reply: Decodable { let rev: Int?; let wid: String? }
    let (status, data) = try await send("GET", "/api/data/rev")
    guard status == 200 else { throw Self.failure(status) }
    let reply = try Self.decode(Reply.self, data)
    return RevReply(rev: reply.rev, wid: reply.wid)
  }

  // O PUT /api/data com o corpo inteiro que o motor montou ({state, stamped, baseRev?, baseWid?}).
  public func put(_ body: Data, gzip: Bool) async throws(SyncError) -> PutReply {
    // Um gzip que o Compression não fizesse (nunca visto) não segura o envio: ele sai como texto.
    if gzip, !gzipRefused, let packed = try? Gzip.compress(body) {
      let (status, data) = try await send("PUT", "/api/data", body: packed, gzip: true)
      if !Self.refusesGzip(status, data) { return try Self.putReply(status, data) }
      gzipRefused = true
    }
    let (status, data) = try await send("PUT", "/api/data", body: body)
    return try Self.putReply(status, data)
  }

  // A recusa do gzip, como o useStore.js da 1.4.6 lê: um 415, ou um 400 com invalid json ou invalid
  // gzip.
  private static func refusesGzip(_ status: Int, _ data: Data) -> Bool {
    if status == 415 { return true }
    guard status == 400 else { return false }
    struct Reply: Decodable { let error: String? }
    let error = (try? JSONDecoder().decode(Reply.self, from: data))?.error
    return error == "invalid json" || error == "invalid gzip"
  }

  private static func putReply(_ status: Int, _ data: Data) throws(SyncError) -> PutReply {
    switch status {
    case 200:
      let fields = try fields(data)
      return .ok(rev: try int(fields["rev"]), wid: try string(fields["wid"]))
    case 409:
      let fields = try fields(data)
      guard let rev = try int(fields["rev"]) else { throw .badReply }
      return .conflict(rev: rev, state: raw(fields["state"]))
    default:
      throw failure(status)
    }
  }

  // Um pedido ao servidor, e o código e o corpo da resposta. Sem resposta, .offline.
  private func send(_ method: String, _ path: String, body: Data? = nil, gzip: Bool = false, authorized: Bool = true) async throws(SyncError) -> (Int, Data) {
    var request = URLRequest(url: address.url.appending(path: path), cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
    request.httpMethod = method
    request.httpShouldHandleCookies = false
    request.setValue("application/json", forHTTPHeaderField: "Accept")
    if authorized, let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
    if let body {
      request.httpBody = body
      request.setValue("application/json", forHTTPHeaderField: "Content-Type")
      if gzip { request.setValue("gzip", forHTTPHeaderField: "Content-Encoding") }
    }
    let data: Data, response: URLResponse
    do { (data, response) = try await session.data(for: request) } catch { throw .offline }
    guard let http = response as? HTTPURLResponse else { throw .badReply }
    return (http.statusCode, data)
  }

  private static func failure(_ status: Int) -> SyncError {
    switch status {
    case 401: .unauthorized
    case 413: .tooLarge
    default: .server(status)
    }
  }

  private static func encode(_ object: [String: String]) throws(SyncError) -> Data {
    do { return try JSONEncoder().encode(object) } catch { throw .badReply }
  }

  private static func decode<T: Decodable>(_ type: T.Type, _ data: Data) throws(SyncError) -> T {
    do { return try JSONDecoder().decode(type, from: data) } catch { throw .badReply }
  }

  private static func fields(_ data: Data) throws(SyncError) -> [String: Data] {
    guard let fields = TopLevelJSON.fields(of: data) else { throw .badReply }
    return fields
  }

  // Um valor do primeiro nível como veio, ou nil quando falta ou é null.
  private static func raw(_ field: Data?) -> Data? {
    guard let field, field != Data("null".utf8) else { return nil }
    return field
  }

  private static func int(_ field: Data?) throws(SyncError) -> Int? {
    guard let field = raw(field) else { return nil }
    return try decode(Int.self, field)
  }

  private static func string(_ field: Data?) throws(SyncError) -> String? {
    guard let field = raw(field) else { return nil }
    return try decode(String.self, field)
  }
}

// O leitor das chaves do primeiro nível de um objeto JSON: cada chave com os bytes do valor dela, como
// vieram, sem ler o que tem dentro. Ele só acompanha as aspas, os escapes e a profundidade dos
// colchetes e das chaves; o valor é lido de verdade por quem o usa (o motor, para o state). Um texto
// que não é um objeto, ou que acaba no meio, dá nil.
enum TopLevelJSON {
  static func fields(of data: Data) -> [String: Data]? {
    let bytes = [UInt8](data)
    var i = 0
    func skipSpace() { while i < bytes.count, [0x20, 0x09, 0x0a, 0x0d].contains(bytes[i]) { i += 1 } }
    // Do byte das aspas de abertura até depois das de fechamento.
    func skipString() -> Bool {
      i += 1
      while i < bytes.count {
        switch bytes[i] {
        case 0x5c: i += 2   // \ e o caractere escapado
        case 0x22: i += 1; return true
        default: i += 1
        }
      }
      return false
    }
    func skipValue() -> Bool {
      guard i < bytes.count else { return false }
      switch bytes[i] {
      case 0x22: return skipString()
      case 0x7b, 0x5b:   // { e [
        var depth = 0
        while i < bytes.count {
          switch bytes[i] {
          case 0x22: if !skipString() { return false }; continue
          case 0x7b, 0x5b: depth += 1
          case 0x7d, 0x5d: depth -= 1
          default: break
          }
          i += 1
          if depth == 0 { return true }
        }
        return false
      default:   // número, true, false ou null
        let start = i
        while i < bytes.count, ![0x2c, 0x7d, 0x5d, 0x20, 0x09, 0x0a, 0x0d].contains(bytes[i]) { i += 1 }
        return i > start
      }
    }

    var fields: [String: Data] = [:]
    skipSpace()
    guard i < bytes.count, bytes[i] == 0x7b else { return nil }
    i += 1
    skipSpace()
    if i < bytes.count, bytes[i] == 0x7d { i += 1; skipSpace(); return i == bytes.count ? fields : nil }
    while true {
      skipSpace()
      guard i < bytes.count, bytes[i] == 0x22 else { return nil }
      let keyStart = i
      guard skipString() else { return nil }
      guard let key = try? JSONDecoder().decode(String.self, from: Data(bytes[keyStart..<i])) else { return nil }
      skipSpace()
      guard i < bytes.count, bytes[i] == 0x3a else { return nil }   // :
      i += 1
      skipSpace()
      let valueStart = i
      guard skipValue() else { return nil }
      fields[key] = Data(bytes[valueStart..<i])
      skipSpace()
      guard i < bytes.count else { return nil }
      if bytes[i] == 0x2c { i += 1; continue }   // ,
      guard bytes[i] == 0x7d else { return nil }  // }
      i += 1
      skipSpace()
      return i == bytes.count ? fields : nil
    }
  }
}
