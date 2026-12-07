// Os testes do HexEngine, o motor do openGym num JSContext dentro de um ator (seção 8.2 do design
// doc). Os casos gravados no Node, que conferem o JavaScriptCore fuso por fuso, estão em
// RecordedCasesTests.swift.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test --package-path apple/Packages/HexEngine

import CryptoKit
import Foundation
import os
import Testing
@testable import HexEngine

// O documento, ou a resposta de um call, lido como objeto JSON.
func object(_ data: Data) throws -> [String: Any] {
  try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
}

// Um motor já carregado, na língua do aparelho pedida.
func loaded(_ language: String = "en") async throws -> HexEngine {
  let engine = HexEngine(language: language)
  _ = try await engine.load()
  return engine
}

// A versão do openGym, lida do frontend/package.json. Este arquivo fica em
// apple/Packages/HexEngine/Tests/HexEngineTests, seis pastas abaixo da raiz do repositório.
func openGymVersion() -> String {
  var root = URL(fileURLWithPath: #filePath)
  for _ in 0..<6 { root.deleteLastPathComponent() }
  let file = root.appending(path: "frontend/package.json")
  guard let data = try? Data(contentsOf: file),
        let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        let version = json["version"] as? String
  else { return "(sem versão em \(file.path))" }
  return version
}

@Test func loadsTheCatalogueAndTheOpenGymVersion() async throws {
  let info = try await HexEngine().load()
  #expect(info.exercises > 5000); #expect(info.openGymVersion == openGymVersion())
}
@Test func theBundledScriptMatchesItsSha256() throws {
  let (script, sha256) = try HexEngine.bundledScript()
  #expect(SHA256.hash(data: script).map { String(format: "%02x", $0) }.joined() + "\n" == sha256)
}
@Test func callsBeforeLoadFail() async {
  await #expect(throws: EngineError.notLoaded) { try await HexEngine().document() }
}
@Test func loadingTwiceKeepsTheSameContext() async throws {
  let e = try await loaded(); _ = try await e.evaluate("globalThis.marca = 7"); _ = try await e.load()
  #expect(try await e.evaluate("String(globalThis.marca)") == "7")
}
// Sem lang, em qualquer língua do aparelho: o HexGym nunca grava o idioma no documento (escolha 4 do
// plano da fase 2).
@Test func freshDocumentIsTheWebAppFirstRun() async throws {
  let d = try object(await loaded("pt-BR").freshDocument())
  #expect(d["lang"] == nil); #expect(d["langAuto"] as? Bool == true); #expect(d["gifSize"] as? String == "mini")
  #expect(try object(await loaded("ar-EG").freshDocument())["lang"] == nil)
}
@Test func restoreKeepsKeysTheAppDoesNotKnow() async throws {                      // Foco da revisão 2
  let e = try await loaded()
  try await e.restore(Data(#"{"chaveDoFuturo":{"x":[1,2]},"unit":"lb"}"#.utf8))
  let d = try object(await e.document())
  #expect(d["chaveDoFuturo"] as? NSDictionary == ["x": [1, 2]] as NSDictionary); #expect(d["unit"] as? String == "lb")
}
@Test func aHalfEmojiSurvivesTheEngine() async throws {                           // Foco da revisão 2
  let e = try await loaded()
  try await e.restore(Data(#"{"dayNotes":{"2026-10-31":{"text":"\ud83d"}}}"#.utf8))
  #expect(String(decoding: try await e.document(), as: UTF8.self).contains(#""text":"\ud83d""#))
}
@Test func eachDocumentBringsItsOwnCustomExercises() async throws {
  let e = try await loaded(), find = Data(#"["c1"]"#.utf8)
  func found() async throws -> [String: Any]? { try object(await e.call("frontend/src/lib/exercises.js#exerciseOf", json: find))["returned"] as? [String: Any] }
  try await e.restore(Data(#"{"customEx":[{"id":"c1","n":"Remada do HexGym","bp":"back"}]}"#.utf8))
  #expect(try await found()?["n"] as? String == "Remada do HexGym")
  try await e.restore(Data("{}".utf8))
  #expect(try await found()?["$undefined"] as? Bool == true)
}
@Test func anErrorInTheEngineIsThrownAndTheEngineKeepsWorking() async throws {     // Foco da revisão 3
  let e = try await loaded()
  for bad in ["[1]", "{", ""] {
    let error = await #expect(throws: EngineError.self) { try await e.restore(Data(bad.utf8)) }
    #expect(error.map { if case .javaScript(let m) = $0 { !m.isEmpty } else { false } } == true)
  }
  let missing = await #expect(throws: EngineError.self) { _ = try await e.call("frontend/src/lib/nope.js#x", json: Data("[]".utf8)) }
  #expect("\(String(describing: missing))".contains("nope.js#x"))
  try await e.restore(Data("{}".utf8)); #expect(try object(await e.document())["workouts"] != nil)
}
// O teste espera o timer de 60 ms e o de 20 ms, em vez de um tempo fixo: com os testes do fetch
// (issue #26), mais motores carregam ao mesmo tempo, e os 300 ms de antes às vezes não bastavam para o
// Swift acordar os timers numa máquina carregada. E os timers não voltam ao ator na ordem do prazo: com
// a máquina carregada, o de 60 ms pode chegar antes do de 20 ms, e por isso a espera é pelos dois. O
// hits == 1 depois prova que o de 20 ms disparou uma vez só e que o cancelado (o += 10) não disparou.
@Test func timersFireOnceAndCanBeCancelled() async throws {
  let e = try await loaded()
  _ = try await e.evaluate("globalThis.hits = 0; globalThis.done = false; setTimeout(() => hits++, 20); clearTimeout(setTimeout(() => hits += 10, 20)); setTimeout(() => { throw new Error('timer') }, 5); setTimeout(() => { done = true }, 60); 0")
  try await FakeNetwork.waitFor { try await e.evaluate("String(done && hits >= 1)") == "true" }
  #expect(try await e.evaluate("String(hits)") == "1")
}
@Test func consoleAndStructuredCloneWork() async throws {
  #expect(try await loaded().evaluate("console.log('oi'); console.error(new Error('x')); JSON.stringify(structuredClone({ a: [1, { b: 2 }], d: new Date(0) }))")
          == #"{"a":[1,{"b":2}],"d":"1970-01-01T00:00:00.000Z"}"#)
}
// O que o JavaScriptCore não tem e o host-web.js dá ao motor (issue #26). URL: o cleanUrl do
// media-refs.js. fetch: o import-hevy.js e o coach. TextEncoder, TextDecoder e Blob: o zip.js. btoa:
// o mintHandle do coach-local.js.
@Test func webGlobalsTheEngineHas() async throws {
  #expect(try await loaded().evaluate("[URL, URLSearchParams, fetch, TextEncoder, TextDecoder, Blob, AbortController, AbortSignal, btoa, atob].map(f => typeof f).join()")
          == "function,function,function,function,function,function,function,function,function,function")
}

// O fetch do motor pela ponte do URLSession (issue #26). Cada teste usa um nome de servidor só dele
// (ok.test, offline.test...), porque os testes rodam ao mesmo tempo e a rede de mentira é uma só.

// Um motor com a rede de mentira, com o método de teste t no global HexEngine.
func fetching(_ method: String, deadline: Duration = HexEngine.fetchDeadline) async throws -> HexEngine {
  let engine = HexEngine(languages: ["en"], session: FakeNetwork.session(), fetchDeadline: deadline)
  _ = try await engine.load()
  _ = try await engine.evaluate("HexEngine.t = \(method); 0")
  return engine
}

// A mensagem de um EngineError.javaScript, ou a descrição de outro erro.
func message(_ error: (any Error)?) -> String {
  if case .javaScript(let text)? = error as? EngineError { return text }
  return String(describing: error)
}

@Test func fetchGoesThroughURLSession() async throws {
  FakeNetwork.answer("ok.test", .reply(headers: ["Content-Type": "application/json", "X-Conta": "7"], body: Data(#"{"ok":true,"nome":"ação"}"#.utf8)))
  FakeNetwork.answer("bin.test", .reply(status: 404, headers: [:], body: Data([0, 255, 128])))
  let e = try await fetching("""
    async () => {
      const r = await fetch('https://ok.test/v1/x?y=1', { method: 'post', headers: { 'api-key': 'k', 'Content-Type': 'application/json' }, body: JSON.stringify({ a: 1 }) })
      const b = await fetch(new URL('/nada', 'https://bin.test'))
      return { status: r.status, ok: r.ok, conta: r.headers.get('x-conta'), semBody: r.body === undefined, json: await r.json(),
               outro: [b.status, b.ok, Array.from(new Uint8Array(await b.arrayBuffer()))], statusText: [r.statusText, b.statusText] }
    }
    """)
  let reply = try object(await e.runAsync("t", []))
  #expect(reply["status"] as? Int == 200); #expect(reply["ok"] as? Bool == true); #expect(reply["conta"] as? String == "7")
  #expect(reply["semBody"] as? Bool == true)
  #expect(reply["json"] as? NSDictionary == ["ok": true, "nome": "ação"] as NSDictionary)
  #expect(reply["outro"] as? NSArray == [404, false, [0, 255, 128]] as NSArray)
  // A frase do HTTP em inglês, em qualquer idioma do aparelho.
  #expect(reply["statusText"] as? [String] == ["OK", "Not Found"])
  // O pedido que chegou ao URLSession: o método, os cabeçalhos, o corpo e o prazo de 30 minutos.
  let sent = try #require(FakeNetwork.seen("ok.test").first)
  #expect(sent.url == "https://ok.test/v1/x?y=1"); #expect(sent.method == "POST")
  #expect(sent.headers["api-key"] == "k"); #expect(sent.headers["content-type"] == "application/json")
  #expect(String(decoding: sent.body, as: UTF8.self) == #"{"a":1}"#); #expect(sent.timeout == 30 * 60)
}

// O DROPPED do coach do openGym (api/coach/core/adapters/http.js), a regex das conexões que caíram,
// lida do arquivo, como o coach a usa.
func droppedPattern() throws -> NSRegularExpression {
  var root = URL(fileURLWithPath: #filePath)
  for _ in 0..<6 { root.deleteLastPathComponent() }
  let code = try String(contentsOf: root.appending(path: "api/coach/core/adapters/http.js"), encoding: .utf8)
  let line = try #require(code.split(separator: "\n").first { $0.hasPrefix("const DROPPED = /") })
  let body = line.dropFirst("const DROPPED = /".count)
  let pattern = try #require(body.range(of: "/i;", options: .backwards).map { String(body[..<$0.lowerBound]) })
  return try NSRegularExpression(pattern: pattern, options: .caseInsensitive)
}

@Test func fetchErrorRejects() async throws {
  FakeNetwork.answer("offline.test", .fail(.notConnectedToInternet)); FakeNetwork.answer("dropped.test", .fail(.networkConnectionLost))
  let e = try await fetching("(host) => fetch(`https://${host}/`).then(r => r.text())")
  let error = await #expect(throws: EngineError.self) { try await e.runAsync("t", ["offline.test"]) }
  #expect(message(error).contains("TypeError: fetch failed: The Internet connection appears to be offline."))
  // A conexão que caiu sai no texto em inglês da Apple, que não depende do idioma do aparelho, e o
  // coach a reconhece pelo DROPPED e tenta de novo.
  let dropped = message(await #expect(throws: EngineError.self) { try await e.runAsync("t", ["dropped.test"]) })
  #expect(dropped.contains("fetch failed: The network connection was lost."))
  #expect(FetchReply.failureText(URLError(.networkConnectionLost)) == "The network connection was lost.")
  let regex = try droppedPattern()
  #expect(regex.firstMatch(in: dropped, range: NSRange(dropped.startIndex..., in: dropped)) != nil)
  // O motor segue usável depois da rejeição.
  #expect(try await e.evaluate("String(1 + 1)") == "2")
}

@Test func settleFromOldContextIsIgnored() async throws {
  FakeNetwork.answer("old.test", .hold); FakeNetwork.answer("new.test", .hold)
  let e = try await fetching("() => fetch('https://old.test/').then(r => r.text())")
  let old = Task { try await e.runAsync("t", []) }
  try await FakeNetwork.waitFor { FakeNetwork.seen("old.test").count == 1 }
  // O contexto trocado no meio do pedido: quem esperava pelo velho recebe o erro, e o novo começa
  // um pedido com o mesmo número 1 do fetch.
  await e.unload()
  await #expect(throws: EngineError.notLoaded) { try await old.value }
  _ = try await e.load()
  _ = try await e.evaluate("globalThis.got = 'pendente'; fetch('https://new.test/').then(r => r.text()).then(t => { got = t }, x => { got = String(x) }); 0")
  try await FakeNetwork.waitFor { FakeNetwork.seen("new.test").count == 1 }
  FakeNetwork.release("old.test", body: "velho")
  try await FakeNetwork.waitFor { await e.droppedReplies == 1 }
  #expect(try await e.evaluate("got") == "pendente")
  FakeNetwork.release("new.test", body: "novo")
  try await FakeNetwork.waitFor { try await e.evaluate("got") == "novo" }
}

@Test func abortCancelsTheTask() async throws {
  FakeNetwork.answer("abort.test", .hold); FakeNetwork.answer("aborted.test", .hold)
  let e = try await fetching("() => { const c = new AbortController(); globalThis.stop = () => c.abort(); return fetch('https://abort.test/', { signal: c.signal }) }")
  let pending = Task { try await e.runAsync("t", []) }
  try await FakeNetwork.waitFor { FakeNetwork.seen("abort.test").count == 1 }
  _ = try await e.evaluate("stop(); 0")
  let error = await #expect(throws: EngineError.self) { try await pending.value }
  #expect(message(error).hasPrefix("AbortError"))
  try await FakeNetwork.waitFor { FakeNetwork.stopped("abort.test") == 1 }
  // Um signal que já chega abortado rejeita na hora, sem pedido.
  _ = try await e.evaluate("HexEngine.t = () => fetch('https://aborted.test/', { signal: AbortSignal.abort() }); 0")
  let early = await #expect(throws: EngineError.self) { try await e.runAsync("t", []) }
  #expect(message(early).hasPrefix("AbortError"))
  try await Task.sleep(for: .milliseconds(100))
  #expect(FakeNetwork.seen("aborted.test").isEmpty)
}

// O prazo de 30 s sem signal vira 200 ms aqui, e o servidor lento, que no plano leva 40 s, leva 2 s.
@Test func signalLeavesTheDeadlineToTheCaller() async throws {
  FakeNetwork.answer("slow.test", .reply(headers: [:], body: Data("devagar".utf8), after: .seconds(2)))
  let e = try await fetching("""
    (signal) => fetch('https://slow.test/', signal ? { signal: new AbortController().signal } : {}).then(r => r.text())
    """, deadline: .milliseconds(200))
  async let withSignal = e.runAsync("t", [true])
  async let without: (any Error)? = { () async -> (any Error)? in
    do { _ = try await e.runAsync("t", [false]); return nil } catch { return error }
  }()
  #expect(String(decoding: try await withSignal, as: UTF8.self) == "devagar")
  #expect(message(await without).contains("fetch failed: o servidor não respondeu em"))
  // A sessão do motor deixa o prazo com o fetch: os dois prazos do URLSession são de 30 minutos.
  #expect(HexEngine.fetchDeadline == .seconds(30))
  let session = HexEngine().session.configuration
  #expect(session.timeoutIntervalForRequest == 30 * 60); #expect(session.timeoutIntervalForResource == 30 * 60)
  #expect(session.httpCookieStorage == nil); #expect(session.httpShouldSetCookies == false)
}

// A rede de mentira dos testes do fetch: um URLProtocol que responde cada nome de servidor como o
// teste mandou, guarda os pedidos que viu e quantas vezes o URLSession o parou.
final class FakeNetwork: URLProtocol, @unchecked Sendable {
  enum Answer: Sendable {
    case reply(status: Int = 200, headers: [String: String], body: Data, after: Duration = .zero)
    case fail(URLError.Code)
    // Segura o pedido até o release.
    case hold
  }
  struct Request: Sendable {
    let url: String, method: String, headers: [String: String], body: Data, timeout: TimeInterval
  }
  private struct Book {
    var answers: [String: Answer] = [:], seen: [String: [Request]] = [:], stopped: [String: Int] = [:]
    var held: [String: FakeNetwork] = [:]
  }
  private static let book = OSAllocatedUnfairLock(initialState: Book())
  private let done = OSAllocatedUnfairLock(initialState: false)

  static func session() -> URLSession {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.protocolClasses = [FakeNetwork.self]
    return URLSession(configuration: configuration)
  }
  static func answer(_ host: String, _ answer: Answer) { book.withLock { $0.answers[host] = answer } }
  static func seen(_ host: String) -> [Request] { book.withLock { $0.seen[host] ?? [] } }
  static func stopped(_ host: String) -> Int { book.withLock { $0.stopped[host] ?? 0 } }
  static func release(_ host: String, body: String) {
    book.withLock { $0.held.removeValue(forKey: host) }?.respond(status: 200, headers: [:], body: Data(body.utf8))
  }
  // Espera a condição, até 10 s.
  static func waitFor(_ condition: () async throws -> Bool) async throws {
    let clock = ContinuousClock(), end = clock.now + .seconds(10)
    while try await !condition() {
      try #require(clock.now < end, "a condição não chegou em 10 s")
      try await Task.sleep(for: .milliseconds(10))
    }
  }

  override class func canInit(with request: URLRequest) -> Bool { true }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

  override func startLoading() {
    let host = request.url?.host() ?? ""
    var body = request.httpBody ?? Data()
    if let stream = request.httpBodyStream {
      stream.open()
      var buffer = [UInt8](repeating: 0, count: 4096)
      while stream.hasBytesAvailable {
        let n = stream.read(&buffer, maxLength: buffer.count)
        if n <= 0 { break }
        body.append(contentsOf: buffer[..<n])
      }
      stream.close()
    }
    let headers = Dictionary((request.allHTTPHeaderFields ?? [:]).map { ($0.key.lowercased(), $0.value) }, uniquingKeysWith: { a, _ in a })
    let seen = Request(url: request.url?.absoluteString ?? "", method: request.httpMethod ?? "", headers: headers, body: body, timeout: request.timeoutInterval)
    let answer = Self.book.withLock { book in
      book.seen[host, default: []].append(seen)
      let answer = book.answers[host] ?? .fail(.cannotFindHost)
      if case .hold = answer { book.held[host] = self }
      return answer
    }
    switch answer {
    case let .reply(status, headers, body, after):
      DispatchQueue.global().asyncAfter(deadline: .now() + Double(after.components.seconds) + Double(after.components.attoseconds) / 1e18) {
        self.respond(status: status, headers: headers, body: body)
      }
    case let .fail(code):
      client?.urlProtocol(self, didFailWithError: URLError(code))
    case .hold:
      break
    }
  }

  override func stopLoading() {
    done.withLock { $0 = true }
    let host = request.url?.host() ?? ""
    Self.book.withLock { $0.stopped[host, default: 0] += 1 }
  }

  private func respond(status: Int, headers: [String: String], body: Data) {
    guard !done.withLock({ $0 }), let url = request.url,
          let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)
    else { return }
    client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
    client?.urlProtocol(self, didLoad: body)
    client?.urlProtocolDidFinishLoading(self)
  }
}
