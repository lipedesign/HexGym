// O motor do openGym no iPhone (seção 8.2 do design doc): o script do motor, gerado por
// scripts/build-hexgym-engine.mjs, num JSContext só, que vive dentro deste ator e nunca roda na
// thread principal. O Swift e o JavaScript trocam só texto JSON, nunca um JSValue de objeto: o
// documento de dados fica dentro do JS, e o Swift pede o texto dele para gravar.
//
// O script vai no pacote comprimido em DEFLATE cru (hexengine.js.deflate), com o sha256 do texto ao
// lado (hexengine.js.sha256), e o bundledScript() é o único lugar que o descomprime. O host.js traz
// o console e os timers, que o JavaScriptCore não tem, pelas duas pontes que o bridge(_:) põe no
// contexto. Uma exceção do JS vira EngineError.javaScript("<mensagem>\n<pilha>"), e o contexto segue
// usável na chamada seguinte. O load() carrega também o pacote do idioma do aparelho e o en, de
// Resources/langs (Language.swift).
//
// O fetch do motor (issue #26) vai pelo URLSession do motor: o host-web.js do script chama a ponte
// __hexgymFetch(id, pedido), o Swift faz o pedido e entrega a resposta pelo HexEngine.__settleFetch
// (id, resposta), no contexto que pediu; o __hexgymFetchAbort(id) cancela a task. Uma chamada que
// devolve uma Promise, como a do fetch, vai pelo runAsync, que espera a resolução.

import Foundation
import JavaScriptCore
import os

public struct EngineInfo: Equatable, Sendable {
  public let exercises: Int
  public let openGymVersion: String
  // O idioma de LANGS do openGym em que o motor responde, escolhido pelas línguas do aparelho
  // (EngineLanguage.tag(for:)).
  public let language: String
}

// O languagePack diz o que há de errado com os pacotes de idioma (Language.swift): o index.json que
// falta ou não lê, um pacote que falta ou não descomprime, ou um que não bate com o sha256 do índice.
public enum EngineError: Error, Equatable, Sendable {
  case scriptMissing, notLoaded, javaScript(String), languagePack(String)
}

public actor HexEngine {
  static let logger = Logger(subsystem: "app.hexgym", category: "motor")

  // O prazo de um fetch sem signal. Com signal, o prazo é de quem chamou: o coach do openGym dá até
  // 25 minutos a um pedido (api/coach/core/adapters/http.js e coach-local.js da 1.4.6).
  public static let fetchDeadline: Duration = .seconds(30)

  // As línguas do aparelho, na ordem de preferência.
  private let languages: [String]
  private var context: JSContext?
  // O global HexEngine que o script cria, com o que runtime.js exporta, o call e os __modules.
  private var engine: JSValue?
  private var info: EngineInfo?
  // Conta os contextos criados. Um timer ou um fetch guarda o número do contexto que o pediu, e o de
  // um load() que falhou, ou de um contexto já trocado, não chega ao contexto de outro load().
  private var generation = 0
  // O URLSession dos fetch do motor (makeSession, ou o dos testes) e o prazo de um fetch sem signal.
  nonisolated let session: URLSession
  private let ownsSession: Bool
  private nonisolated let fetchDeadline: Duration
  // Os fetch em andamento, que a ponte do abort e o prazo acham sem passar pelo ator.
  private nonisolated let requests = FetchRequests()
  // Quem espera o fim de um runAsync, pelo número da chamada, que nunca se repete.
  private var awaiting: [Int: CheckedContinuation<Data, any Error>] = [:]
  private var lastAwait = 0
  // Quantas respostas de fetch chegaram para um contexto que não é mais o do motor e ficaram de
  // fora. Interno, para os testes saberem que a resposta velha chegou.
  private(set) var droppedReplies = 0

  // O session troca a rede nos testes, por um URLProtocol de mentira. Sem ele, o motor usa o próprio
  // (makeSession), e o cancela quando sai.
  public init(languages: [String] = Locale.preferredLanguages, session: URLSession? = nil) {
    self.init(languages: languages, session: session, fetchDeadline: Self.fetchDeadline)
  }

  // Uma língua só, como se o aparelho tivesse só ela.
  public init(language: String, session: URLSession? = nil) {
    self.init(languages: [language], session: session)
  }

  // Com outro prazo para o fetch sem signal: os testes encurtam os 30 s.
  init(languages: [String], session: URLSession?, fetchDeadline: Duration) {
    self.languages = languages
    self.session = session ?? Self.makeSession()
    self.ownsSession = session == nil
    self.fetchDeadline = fetchDeadline
  }

  deinit {
    if ownsSession { session.invalidateAndCancel() }
  }

  // O URLSession do motor: sem cookies, sem cache e com os dois prazos do URLSession em 30 minutos,
  // porque o padrão de 60 s sem bytes cortaria um pedido do coach, que espera a resposta inteira sem
  // stream. O prazo de verdade é o do signal de quem chamou, ou o fetchDeadline.
  static func makeSession() -> URLSession {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.httpCookieStorage = nil
    configuration.httpShouldSetCookies = false
    configuration.httpCookieAcceptPolicy = .never
    configuration.urlCache = nil
    configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
    configuration.timeoutIntervalForRequest = Self.sessionTimeout
    configuration.timeoutIntervalForResource = Self.sessionTimeout
    return URLSession(configuration: configuration)
  }
  static let sessionTimeout: TimeInterval = 30 * 60

  // Avalia o host.js e o script do motor num contexto novo, diz ao motor a língua do aparelho,
  // carrega o pacote do idioma e o en e lê o info(). Da segunda vez em diante, devolve o mesmo, sem
  // avaliar de novo. Um load() que falha não guarda nada, e o seguinte começa outro contexto.
  public func load() throws -> EngineInfo {
    if let info { return info }
    let script = try Self.bundledScript().script
    guard let url = Bundle.module.url(forResource: "host", withExtension: "js"),
          let host = try? String(contentsOf: url, encoding: .utf8)
    else { throw EngineError.scriptMissing }
    guard let context = JSContext() else { throw EngineError.javaScript("HexEngine: não deu para criar o JSContext") }
    generation += 1
    bridge(context, generation: generation)
    // Com os nomes do withSourceURL, a pilha de um erro diz host.js ou hexengine.js, com as linhas
    // do texto descomprimido.
    _ = context.evaluateScript(host, withSourceURL: URL(string: "host.js"))
    try check(context)
    _ = context.evaluateScript(String(decoding: script, as: UTF8.self), withSourceURL: URL(string: "hexengine.js"))
    try check(context)
    guard let engine = context.objectForKeyedSubscript("HexEngine"), engine.isObject
    else { throw EngineError.javaScript("HexEngine: o script não criou o global HexEngine") }
    // O idioma das telas e dos nomes sai do pacote e nunca é gravado no documento (escolha 4 do plano
    // da fase 2): o documento novo sai sem lang (runtime.js, freshDocument).
    let language = EngineLanguage.tag(for: languages)
    let en = try EngineLanguage.packText("en")
    let own: Any = language == "en" ? NSNull() : try EngineLanguage.packText(language)
    _ = engine.invokeMethod("setLanguage", withArguments: [en, own, language])
    try check(context)
    let text = try Self.text(engine.invokeMethod("info", withArguments: []), from: "info", in: context)
    guard let json = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
          let exercises = json["exercises"] as? Int, let version = json["openGymVersion"] as? String
    else { throw EngineError.javaScript("HexEngine: o info() devolveu \(text)") }
    let info = EngineInfo(exercises: exercises, openGymVersion: version, language: language)
    (self.context, self.engine, self.info) = (context, engine, info)
    return info
  }

  // Cria o documento dentro do motor (o primeiro uso, como o do app web) e devolve o texto dele.
  public func freshDocument() throws -> Data {
    try run("freshDocument", [])
  }

  // Troca o documento dentro do motor. Texto que não é um objeto JSON lança o erro do JS, e o
  // documento aberto continua o mesmo.
  public func restore(_ document: Data) throws {
    let (context, engine) = try opened()
    _ = engine.invokeMethod("restore", withArguments: [String(decoding: document, as: UTF8.self)])
    try check(context)
  }

  // O texto do documento de agora, o mesmo que o app web grava, para o HexStore guardar.
  public func document() throws -> Data {
    try run("document", [])
  }

  // Uma função de um módulo do motor, por "<caminho do módulo>#<export>", com os argumentos e a
  // resposta na troca de values.js: {"returned": …, "args": …}, os argumentos depois da chamada.
  func call(_ name: String, json arguments: Data) throws -> Data {
    try run("call", [name, String(decoding: arguments, as: UTF8.self)])
  }

  // Avalia um trecho de JS no contexto do motor e devolve o resultado como texto (o String do JS).
  func evaluate(_ script: String) throws -> String {
    let (context, _) = try opened()
    let value = context.evaluateScript(script)
    try check(context)
    return value?.toString() ?? ""
  }

  // O script do motor descomprimido e o texto do hexengine.js.sha256, os dois do Bundle.module do
  // HexEngine (o alvo de teste tem o próprio Bundle.module, por isso pede aqui). É o único lugar que
  // descomprime o script. Os dois arquivos vão juntos no pacote: quando falta um deles, ou o
  // .deflate não descomprime, o pacote está quebrado, e o erro é .scriptMissing.
  static func bundledScript() throws -> (script: Data, sha256: String) {
    guard let packedURL = Bundle.module.url(forResource: "hexengine.js", withExtension: "deflate"),
          let sumURL = Bundle.module.url(forResource: "hexengine.js", withExtension: "sha256"),
          let packed = try? Data(contentsOf: packedURL),
          let sha256 = try? String(contentsOf: sumURL, encoding: .utf8),
          let script = try? (packed as NSData).decompressed(using: .zlib) as Data
    else { throw EngineError.scriptMissing }
    return (script, sha256)
  }

  // O contexto e o global HexEngine, ou .notLoaded antes do primeiro load() que deu certo.
  private func opened() throws -> (JSContext, JSValue) {
    guard let context, let engine else { throw EngineError.notLoaded }
    return (context, engine)
  }

  // Chama um método do global HexEngine e devolve o texto JSON que ele devolveu. Interno, para a
  // biblioteca (Library.swift) chamar também.
  func run(_ method: String, _ arguments: [Any]) throws -> Data {
    let (context, engine) = try opened()
    return Data(try Self.text(engine.invokeMethod(method, withArguments: arguments), from: method, in: context).utf8)
  }

  // Chama um método do global HexEngine que devolve uma Promise (ou um valor, que vale como uma já
  // resolvida) e espera a resolução, sem segurar o ator: os timers, os fetch e as outras chamadas
  // seguem enquanto isso. Devolve o texto do valor: um texto fica como está, e outro valor vai em
  // JSON. Uma rejeição vira EngineError.javaScript com a mensagem do erro; um unload() no meio,
  // EngineError.notLoaded.
  public func runAsync(_ method: String, _ arguments: [Any]) async throws -> Data {
    let (context, engine) = try opened()
    let value = engine.invokeMethod(method, withArguments: arguments) ?? JSValue(undefinedIn: context)
    try check(context)
    lastAwait += 1
    let id = lastAwait
    return try await withCheckedThrowingContinuation { continuation in
      awaiting[id] = continuation
      _ = context.objectForKeyedSubscript("__hexgymAwait")?.call(withArguments: [value as Any, id])
      if let exception = context.exception {
        context.exception = nil
        awaiting.removeValue(forKey: id)?.resume(throwing: EngineError.javaScript(Self.describe(exception)))
      }
    }
  }

  // O fim de um runAsync, de volta ao ator. O de uma chamada que já terminou (por um unload()) não
  // faz nada.
  private func finishAwait(_ id: Int, ok: Bool, text: String) {
    guard let continuation = awaiting.removeValue(forKey: id) else { return }
    if ok { continuation.resume(returning: Data(text.utf8)) } else { continuation.resume(throwing: EngineError.javaScript(text)) }
  }

  // Larga o contexto, para o load() seguinte criar outro. Quem espera um runAsync recebe
  // EngineError.notLoaded, e o que o contexto velho tinha pedido (timers, fetch) não chega ao novo.
  // Interno, só para os testes.
  func unload() {
    (context, engine, info) = (nil, nil, nil)
    generation += 1
    let waiting = awaiting
    awaiting = [:]
    for continuation in waiting.values { continuation.resume(throwing: EngineError.notLoaded) }
  }

  // O texto que uma chamada devolveu, depois de olhar a exceção dela.
  private static func text(_ value: JSValue?, from method: String, in context: JSContext) throws -> String {
    try check(context)
    guard let value, value.isString, let text = value.toString()
    else { throw EngineError.javaScript("HexEngine: \(method) não devolveu texto") }
    return text
  }

  // A exceção que a última chamada deixou no contexto vira um erro Swift, e o contexto fica limpo
  // para a chamada seguinte.
  private func check(_ context: JSContext) throws {
    try Self.check(context)
  }

  private static func check(_ context: JSContext) throws {
    guard let exception = context.exception else { return }
    context.exception = nil
    throw EngineError.javaScript(describe(exception))
  }

  // "<mensagem>\n<pilha>": o String do valor lançado (para um Error, "TypeError: …") e, quando ele
  // tem uma, a pilha, com as linhas de host.js ou hexengine.js. Um valor lançado sem pilha (um
  // throw 5) fica só com a mensagem.
  private static func describe(_ exception: JSValue) -> String {
    let message = exception.toString() ?? "exceção sem mensagem"
    guard let stack = exception.objectForKeyedSubscript("stack"), stack.isString,
          let lines = stack.toString(), !lines.isEmpty
    else { return message }
    return "\(message)\n\(lines)"
  }

  // As pontes que o host.js e o host-web.js guardam. Nenhuma prende o motor: a do log nem usa o
  // ator, e as outras o capturam com [weak self], e assim o contexto, que o ator guarda, não guarda
  // o ator. As do fetch rodam fora do ator, porque o JS as chama no meio de uma chamada do ator:
  // começam e cancelam a task na hora, pelo FetchRequests, e só a resposta volta ao ator.
  private func bridge(_ context: JSContext, generation: Int) {
    let log: @convention(block) @Sendable (String, String) -> Void = { level, text in
      Self.write(level, text)
    }
    let schedule: @convention(block) @Sendable (Int, Double) -> Void = { [weak self] id, ms in
      Task { [weak self] in
        do {
          try await Task.sleep(for: .milliseconds(ms.isFinite ? max(0, ms) : 0))
        } catch {
          return
        }
        await self?.fire(id, generation: generation)
      }
    }
    let settled: @convention(block) @Sendable (Int, Bool, String) -> Void = { [weak self] id, ok, text in
      Task { [weak self] in await self?.finishAwait(id, ok: ok, text: text) }
    }
    let fetch: @convention(block) @Sendable (Int, String) -> Void = { [weak self] id, request in
      self?.startFetch(id, request, generation: generation)
    }
    let abort: @convention(block) @Sendable (Int) -> Void = { [weak self] id in
      self?.requests.cancel(generation: generation, id: id)
    }
    context.setObject(log, forKeyedSubscript: "__hexgymLog" as NSString)
    context.setObject(schedule, forKeyedSubscript: "__hexgymSchedule" as NSString)
    context.setObject(settled, forKeyedSubscript: "__hexgymSettled" as NSString)
    context.setObject(fetch, forKeyedSubscript: "__hexgymFetch" as NSString)
    context.setObject(abort, forKeyedSubscript: "__hexgymFetchAbort" as NSString)
  }

  // Um pedido do fetch do motor, em texto JSON: {url, method, headers, body | body64, signal}
  // (host-web.js). A task começa aqui mesmo, fora do ator; sem signal, ela tem o fetchDeadline. A
  // resposta volta ao ator pelo settleFetch, com a geração do contexto que pediu.
  private nonisolated func startFetch(_ id: Int, _ json: String, generation: Int) {
    let reply: @Sendable (FetchReply) -> Void = { [weak self] reply in
      Task { [weak self] in await self?.settleFetch(id, reply.json, generation: generation) }
    }
    guard let request = FetchRequest(json) else {
      reply(.failure("o pedido do motor não é válido", code: nil))
      return
    }
    var urlRequest = URLRequest(url: request.url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: Self.sessionTimeout)
    urlRequest.httpMethod = request.method
    for (name, value) in request.headers { urlRequest.setValue(value, forHTTPHeaderField: name) }
    urlRequest.httpBody = request.body
    let requests = requests, deadline = fetchDeadline
    let task = session.dataTask(with: urlRequest) { data, response, error in
      // O que o abort tirou não responde: o JS já rejeitou com o AbortError.
      guard let timedOut = requests.finish(generation: generation, id: id) else { return }
      if timedOut {
        reply(.failure("o servidor não respondeu em \(Self.seconds(deadline)) s", code: URLError.timedOut.rawValue))
      } else if let error {
        reply(.failure(FetchReply.failureText(error), code: (error as NSError).code))
      } else if let response = response as? HTTPURLResponse {
        reply(.from(response, data ?? Data(), requested: request.url))
      } else {
        reply(.failure("a resposta não é HTTP", code: nil))
      }
    }
    requests.add(task, generation: generation, id: id, deadline: request.signal ? nil : deadline)
    task.resume()
  }

  // A resposta de um fetch, de volta ao ator. A de um contexto que não é mais o do motor fica de fora.
  private func settleFetch(_ id: Int, _ json: String, generation: Int) {
    guard generation == self.generation, let context, let engine else {
      droppedReplies += 1
      return
    }
    _ = engine.invokeMethod("__settleFetch", withArguments: [id, json])
    guard let exception = context.exception else { return }
    context.exception = nil
    Self.logger.error("exceção na resposta de um fetch do motor: \(Self.describe(exception), privacy: .private)")
  }

  // Um prazo em segundos, como 30 ou 0.2.
  private static func seconds(_ duration: Duration) -> String {
    let value = Double(duration.components.seconds) + Double(duration.components.attoseconds) / 1e18
    return value == value.rounded() ? String(Int(value)) : String(value)
  }

  // Um timer que venceu, de volta ao ator. O do contexto de um load() que falhou, ou já trocado,
  // não faz nada. A exceção dentro dele não tem para quem voltar e vai para o log como erro.
  private func fire(_ id: Int, generation: Int) {
    guard generation == self.generation, let context else { return }
    _ = context.objectForKeyedSubscript("__hexgymFire")?.call(withArguments: [id])
    guard let exception = context.exception else { return }
    context.exception = nil
    Self.logger.error("exceção num timer do motor: \(Self.describe(exception), privacy: .private)")
  }

  // O console do motor no log do sistema, no nível do método. O texto pode trazer dados do
  // documento, por isso fica privado: o Console do macOS mostra só com um depurador ligado.
  private static func write(_ level: String, _ text: String) {
    switch level {
    case "debug": logger.debug("\(text, privacy: .private)")
    case "info": logger.info("\(text, privacy: .private)")
    case "warn": logger.warning("\(text, privacy: .private)")
    case "error": logger.error("\(text, privacy: .private)")
    default: logger.notice("\(text, privacy: .private)")
    }
  }
}
