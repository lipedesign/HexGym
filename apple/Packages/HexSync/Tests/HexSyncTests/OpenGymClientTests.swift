// Os testes do OpenGymClient (Task 5 do plano da fase 5A). Os dois primeiros usam o StubProtocol, com
// respostas inventadas, um host por teste: o 500 e a recusa do gzip, que o servidor de verdade não dá
// quando se quer. Os outros oito falam com o openGym de verdade, o opengym-test-server.mjs, um por
// teste, com um código pedido ao control antes de cada pareamento.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) \
//     --package-path apple/Packages/HexSync

import Foundation
import Testing
import HexSync

@Suite struct OpenGymClientTests {
  // O corpo de um PUT /api/data, como o motor monta: o documento, o stamped e a base.
  static func putBody(_ state: [String: any Sendable], baseRev: Int? = nil) throws -> Data {
    var body: [String: any Sendable] = ["state": state, "stamped": true]
    if let baseRev { body["baseRev"] = baseRev }
    return try JSONSerialization.data(withJSONObject: body, options: [.sortedKeys])
  }
  static func object(_ data: Data?) throws -> NSDictionary {
    let data = try #require(data)
    return try #require(try JSONSerialization.jsonObject(with: data) as? NSDictionary)
  }
  static let ok = Data(#"{"ok":true,"ts":1,"rev":4,"wid":"w4"}"#.utf8)

  // Um 500 do servidor sai como .server(500), e nada mais é tentado.
  @Test func serverErrorIsTyped() async throws {
    let address = try ServerAddress(typing: "https://server-error.invalid")
    let calls = Locked(0)
    StubProtocol.register(StubProtocol.key(address.url)) { _, _ in
      calls.change { $0 += 1 }
      return .init(status: 500, body: Data(#"{"error":"boom"}"#.utf8))
    }
    defer { StubProtocol.remove(StubProtocol.key(address.url)) }
    let client = OpenGymClient(address: address, token: "t", session: StubProtocol.session)
    let body = try Self.putBody(["workouts": [[String: String]]()], baseRev: 3)
    await #expect(throws: SyncError.server(500)) { try await client.put(body, gzip: true) }
    await #expect(throws: SyncError.server(500)) { try await client.rev() }
    #expect(calls.value == 2)
  }

  // O 415 e os dois 400 da recusa do gzip (o openGym 1.4.6 diz invalid gzip; um servidor mais
  // antigo lê os bytes como JSON e diz invalid json): o mesmo envio sai de novo, na hora, como texto,
  // e o seguinte já vai como texto.
  @Test func gzipRefusedFallsBackToText() async throws {
    for (status, error) in [(415, "content-encoding must be gzip or none"), (400, "invalid json"), (400, "invalid gzip")] {
      try await fallsBackToText(status: status, error: error)
    }
  }
  func fallsBackToText(status: Int, error: String) async throws {
    let address = try ServerAddress(typing: "https://refused-\(status)-\(error.replacingOccurrences(of: " ", with: "-")).invalid")
    struct Seen: Sendable { let gzip: Bool; let body: Data; let type: String?; let auth: String? }
    let seen = Locked<[Seen]>([])
    StubProtocol.register(StubProtocol.key(address.url)) { request, body in
      let gzip = request.value(forHTTPHeaderField: "Content-Encoding") == "gzip"
      seen.change { $0.append(Seen(gzip: gzip, body: body, type: request.value(forHTTPHeaderField: "Content-Type"),
                                   auth: request.value(forHTTPHeaderField: "Authorization"))) }
      if gzip { return .init(status: status, body: Data(#"{"error":"\#(error)"}"#.utf8)) }
      return .init(status: 200, body: Self.ok)
    }
    defer { StubProtocol.remove(StubProtocol.key(address.url)) }
    let client = OpenGymClient(address: address, token: "t", session: StubProtocol.session)
    let body = try Self.putBody(["workouts": [["id": "w1"]]], baseRev: 3)
    #expect(await client.gzipRefused == false)

    #expect(try await client.put(body, gzip: true) == .ok(rev: 4, wid: "w4"), "\(status) \(error)")
    let first = seen.value
    try #require(first.count == 2, "\(status) \(error)")
    #expect(first.map(\.gzip) == [true, false])
    #expect(try gunzip(first[0].body) == body)
    #expect(first[1].body == body)
    #expect(first.allSatisfy { $0.type == "application/json" && $0.auth == "Bearer t" })
    #expect(await client.gzipRefused)

    #expect(try await client.put(body, gzip: true) == .ok(rev: 4, wid: "w4"))
    #expect(seen.value.map(\.gzip) == [true, false, false])
  }

  // O código digitado dá o token e a conta, e o cliente passa a usar o token.
  @Test func redeemGivesToken() async throws {
    let server = try await TestServer.start()
    let client = OpenGymClient(address: try server.address, token: nil, session: .shared)
    let pairing = try await client.redeem(code: try await server.code())
    #expect(pairing.user.id == server.uid)
    #expect(pairing.user.name == "Pessoa de teste")
    #expect(pairing.token.hasPrefix("\(server.uid):"))
    #expect(await client.token == pairing.token)
    let me = try await client.me()
    #expect(me.user == pairing.user)
    #expect(me.token == nil)
  }

  // Um código vale uma vez: o segundo uso é recusado com o 400 do openGym.
  @Test func codeWorksOnce() async throws {
    let server = try await TestServer.start()
    let code = try await server.code()
    let first = OpenGymClient(address: try server.address, token: nil)
    _ = try await first.redeem(code: code)
    let second = OpenGymClient(address: try server.address, token: nil)
    await #expect(throws: SyncError.server(400)) { try await second.redeem(code: code) }
    #expect(await second.token == nil)
  }

  // Uma conta nova não tem documento: o state vem nulo, na revisão 0, sem id de gravação.
  @Test func dataStartsEmpty() async throws {
    let server = try await TestServer.start()
    let client = try await server.pairedClient()
    #expect(try await client.data() == DataReply(state: nil, rev: 0))
    #expect(try await client.rev() == RevReply(rev: 0, wid: nil))
  }

  // Um envio sobre a revisão lida move a revisão, e o GET /api/data devolve o documento enviado.
  @Test func putThenRevMoves() async throws {
    let server = try await TestServer.start()
    let client = try await server.pairedClient()
    let reply = try await client.put(try Self.putBody(["workouts": [["id": "w1", "d": "2026-12-07"]], "routines": [[String: String]]()], baseRev: 0), gzip: false)
    guard case .ok(let rev, let wid) = reply else { Issue.record("o envio não passou: \(reply)"); return }
    #expect(rev == 1)
    let id = try #require(wid)
    #expect(try await client.rev() == RevReply(rev: 1, wid: id))
    let data = try await client.data()
    #expect(data.rev == 1)
    let state = try Self.object(data.state)
    #expect(state["workouts"] as? [NSDictionary] == [["id": "w1", "d": "2026-12-07"]])
    #expect(state["_wid"] as? String == id)
  }

  // Um envio sobre uma revisão velha é o 409, com a revisão e o documento do servidor.
  @Test func putWithOldBaseIsConflict() async throws {
    let server = try await TestServer.start()
    let client = try await server.pairedClient()
    _ = try await client.put(try Self.putBody(["workouts": [["id": "deste"]]], baseRev: 0), gzip: false)
    let reply = try await client.put(try Self.putBody(["workouts": [["id": "de outro"]]], baseRev: 0), gzip: false)
    guard case .conflict(let rev, let state) = reply else { Issue.record("não foi conflito: \(reply)"); return }
    #expect(rev == 1)
    #expect(try Self.object(state)["workouts"] as? [NSDictionary] == [["id": "deste"]])
    #expect(try await client.rev().rev == 1)
  }

  // O envio em gzip pelo servidor de verdade, com um StubProtocol no meio que grava o pedido e o
  // repassa. O config() diz o mesmo que o GET /api/config do servidor: com gzip_body (o openGym
  // 1.4.6), um pedido só, em gzip; sem ele (o 1.4.3 de hoje, que lê os bytes como JSON e diz invalid
  // json), o recuo para texto. Nos dois, o corpo em gzip confere no gunzip, e o documento gravado no
  // DATA_DIR é o enviado.
  @Test func gzipPutIsReadByServer() async throws {
    let server = try await TestServer.start()
    struct Seen: Sendable { let gzip: Bool; let body: Data }
    let puts = Locked<[Seen]>([])
    StubProtocol.register(server.hostKey) { request, body in
      if request.httpMethod == "PUT" {
        puts.change { $0.append(Seen(gzip: request.value(forHTTPHeaderField: "Content-Encoding") == "gzip", body: body)) }
      }
      return try await StubProtocol.forward(request, body)
    }
    defer { StubProtocol.remove(server.hostKey) }
    let client = try await server.pairedClient(session: StubProtocol.session)

    // O que o servidor diz, lido sem o cliente.
    var request = URLRequest(url: server.url.appending(path: "/api/config"))
    request.setValue("Bearer \(try #require(await client.token))", forHTTPHeaderField: "Authorization")
    let (raw, _) = try await URLSession(configuration: .ephemeral).data(for: request)
    let said = try Self.object(raw)["gzip_body"] as? Bool ?? false
    #expect(try await client.config() == ServerConfig(gzipBody: said))

    let state: [String: any Sendable] = ["workouts": [["id": "w1", "d": "2026-12-07", "name": "Treino A"]], "routines": [[String: String]](), "unit": "kg"]
    let body = try Self.putBody(state, baseRev: 0)
    guard case .ok(let rev, _) = try await client.put(body, gzip: true) else { Issue.record("o envio não passou"); return }
    #expect(rev == 1)
    let seen = puts.value
    try #require(!seen.isEmpty)
    #expect(seen[0].gzip)
    #expect(try gunzip(seen[0].body) == body)
    if said {
      #expect(seen.count == 1)
      #expect(await client.gzipRefused == false)
      #expect(try await server.stats().gzipPuts == 1)
    } else {
      #expect(seen.map(\.gzip) == [true, false])
      #expect(seen.last?.body == body)
      #expect(await client.gzipRefused)
    }

    let stored = try Self.object(try Data(contentsOf: server.stateFile))
    let sent = try Self.object(JSONSerialization.data(withJSONObject: state))
    let kept = NSMutableDictionary()
    for case let key as String in sent.allKeys { kept[key] = stored[key] }
    #expect(kept == sent)
  }

  // Um token que o servidor não conhece é o .unauthorized, em toda chamada com sessão.
  @Test func badTokenIsUnauthorized() async throws {
    let server = try await TestServer.start()
    let client = OpenGymClient(address: try server.address, token: "\(server.uid):9999999999999:0:b.assinatura-falsa")
    await #expect(throws: SyncError.unauthorized) { try await client.me() }
    await #expect(throws: SyncError.unauthorized) { try await client.data() }
    await #expect(throws: SyncError.unauthorized) { try await client.rev() }
    await #expect(throws: SyncError.unauthorized) { try await client.put(try Self.putBody(["workouts": [[String: String]]()]), gzip: false) }
  }

  // Com o servidor parado, as chamadas dão .offline; de pé de novo, o mesmo cliente volta a falar.
  @Test func serverDownIsOffline() async throws {
    let server = try await TestServer.start()
    let client = try await server.pairedClient()
    try await server.stop()
    await #expect(throws: SyncError.offline) { try await client.rev() }
    await #expect(throws: SyncError.offline) { try await client.put(try Self.putBody(["workouts": [[String: String]]()], baseRev: 0), gzip: false) }
    try await server.start()
    #expect(try await client.rev() == RevReply(rev: 0, wid: nil))
  }
}
