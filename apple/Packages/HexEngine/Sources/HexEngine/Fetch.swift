// O lado do Swift do fetch do motor (issue #26): o pedido que o host-web.js manda pela ponte
// __hexgymFetch, a resposta que volta pelo HexEngine.__settleFetch, e os pedidos em andamento, que a
// ponte do abort e o prazo de um pedido sem signal acham sem passar pelo ator (HexEngine.swift).

import Foundation
import os

// O pedido em texto JSON: {url, method, headers, body | body64, signal}, com o corpo em texto ou em
// base64. Nil quando o texto não é um pedido, ou o endereço não é http nem https.
struct FetchRequest {
  let url: URL
  let method: String
  let headers: [String: String]
  let body: Data?
  let signal: Bool

  init?(_ json: String) {
    guard let object = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any],
          let text = object["url"] as? String, let url = URL(string: text),
          let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https",
          let method = object["method"] as? String
    else { return nil }
    if let text = object["body"] as? String {
      body = Data(text.utf8)
    } else if let base64 = object["body64"] as? String {
      guard let bytes = Data(base64Encoded: base64) else { return nil }
      body = bytes
    } else {
      body = nil
    }
    self.url = url
    self.method = method
    headers = object["headers"] as? [String: String] ?? [:]
    signal = object["signal"] as? Bool ?? false
  }
}

// A resposta em texto JSON para o __settleFetch: {status, statusText, url, redirected, headers,
// body64} ou {error, code}. Os nomes dos cabeçalhos vão em minúsculas.
enum FetchReply: Sendable {
  case response(status: Int, statusText: String, url: String, redirected: Bool, headers: [String: String], body: Data)
  case failure(String, code: Int?)

  // O redirected diz se o endereço da resposta é outro que o pedido, depois de um redirecionamento.
  static func from(_ response: HTTPURLResponse, _ body: Data, requested: URL) -> FetchReply {
    var headers: [String: String] = [:]
    for (name, value) in response.allHeaderFields {
      guard let name = name as? String else { continue }
      headers[name.lowercased()] = "\(value)"
    }
    let url = response.url?.absoluteString ?? ""
    return .response(status: response.statusCode, statusText: HTTPURLResponse.localizedString(forStatusCode: response.statusCode),
                     url: url, redirected: requested.absoluteString != url, headers: headers, body: body)
  }

  var json: String {
    let object: [String: Any] = switch self {
    case let .response(status, statusText, url, redirected, headers, body):
      ["status": status, "statusText": statusText, "url": url, "redirected": redirected, "headers": headers, "body64": body.base64EncodedString()]
    case let .failure(message, code):
      code.map { ["error": message, "code": $0] } ?? ["error": message]
    }
    guard let data = try? JSONSerialization.data(withJSONObject: object) else { return #"{"error":"a resposta não virou JSON"}"# }
    return String(decoding: data, as: UTF8.self)
  }
}

// Os pedidos em andamento, pela geração do contexto e pelo número do pedido nele. O abort tira o
// pedido e cancela a task; o prazo marca o pedido e cancela a task, e quem termina (o finish, na
// resposta do URLSession) sabe que foi o prazo.
final class FetchRequests: Sendable {
  private struct Key: Hashable {
    let generation: Int, id: Int
  }
  private struct Entry {
    let task: URLSessionTask
    let timer: Task<Void, Never>?
    var timedOut = false
  }
  private let entries = OSAllocatedUnfairLock(initialState: [Key: Entry]())

  // Guarda a task e, com um prazo, começa a contar.
  func add(_ task: URLSessionTask, generation: Int, id: Int, deadline: Duration?) {
    let key = Key(generation: generation, id: id)
    let timer = deadline.map { deadline in
      Task { [weak self] in
        do {
          try await Task.sleep(for: deadline)
        } catch {
          return
        }
        self?.timeOut(key)
      }
    }
    entries.withLock { $0[key] = Entry(task: task, timer: timer) }
  }

  // O abort do JS: tira o pedido e cancela a task, que então não responde.
  func cancel(generation: Int, id: Int) {
    let entry = entries.withLock { $0.removeValue(forKey: Key(generation: generation, id: id)) }
    entry?.timer?.cancel()
    entry?.task.cancel()
  }

  // A resposta do URLSession: tira o pedido e diz se ele caiu pelo prazo, ou nil para um pedido que
  // o abort já tirou.
  func finish(generation: Int, id: Int) -> Bool? {
    guard let entry = entries.withLock({ $0.removeValue(forKey: Key(generation: generation, id: id)) }) else { return nil }
    entry.timer?.cancel()
    return entry.timedOut
  }

  private func timeOut(_ key: Key) {
    let task = entries.withLock { entries -> URLSessionTask? in
      guard entries[key] != nil else { return nil }
      entries[key]?.timedOut = true
      return entries[key]?.task
    }
    task?.cancel()
  }
}
