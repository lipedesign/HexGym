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
    return .response(status: response.statusCode, statusText: reasonPhrases[response.statusCode] ?? "",
                     url: url, redirected: requested.absoluteString != url, headers: headers, body: body)
  }

  // O statusText: a frase do HTTP em inglês (RFC 9110 e os registros da IANA), a mesma em todo
  // idioma, como a do fetch do navegador. O HTTPURLResponse.localizedString sai traduzido, e diz
  // "no error" para o 200. Um código fora da lista fica com o texto vazio, como no HTTP/2.
  static let reasonPhrases: [Int: String] = [
    100: "Continue", 101: "Switching Protocols", 200: "OK", 201: "Created", 202: "Accepted",
    203: "Non-Authoritative Information", 204: "No Content", 205: "Reset Content", 206: "Partial Content",
    300: "Multiple Choices", 301: "Moved Permanently", 302: "Found", 303: "See Other", 304: "Not Modified",
    307: "Temporary Redirect", 308: "Permanent Redirect", 400: "Bad Request", 401: "Unauthorized",
    402: "Payment Required", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed", 406: "Not Acceptable",
    407: "Proxy Authentication Required", 408: "Request Timeout", 409: "Conflict", 410: "Gone",
    411: "Length Required", 412: "Precondition Failed", 413: "Content Too Large", 414: "URI Too Long",
    415: "Unsupported Media Type", 416: "Range Not Satisfiable", 417: "Expectation Failed",
    421: "Misdirected Request", 422: "Unprocessable Content", 425: "Too Early", 426: "Upgrade Required",
    428: "Precondition Required", 429: "Too Many Requests", 431: "Request Header Fields Too Large",
    451: "Unavailable For Legal Reasons", 500: "Internal Server Error", 501: "Not Implemented", 502: "Bad Gateway",
    503: "Service Unavailable", 504: "Gateway Timeout", 505: "HTTP Version Not Supported",
    511: "Network Authentication Required",
  ]

  // O texto de um erro do URLSession, em inglês e o mesmo em todo idioma do aparelho. O
  // localizedDescription sai traduzido ("A conexão de rede foi perdida."), e o coach do openGym
  // reconhece uma conexão que caiu pelo texto em inglês (o DROPPED de api/coach/core/adapters/http.js)
  // e então tenta de novo. Os textos são os da Apple em inglês; outro erro sai no formato genérico
  // dela, com o domínio e o código.
  static func failureText(_ error: any Error) -> String {
    let error = error as NSError
    if error.domain == NSURLErrorDomain, let text = urlErrorTexts[error.code] { return text }
    return "The operation couldn’t be completed. (\(error.domain) error \(error.code).)"
  }

  static let urlErrorTexts: [Int: String] = [
    NSURLErrorUnknown: "An unknown error occurred.",
    NSURLErrorCancelled: "cancelled",
    NSURLErrorBadURL: "unsupported URL",
    NSURLErrorTimedOut: "The request timed out.",
    NSURLErrorUnsupportedURL: "unsupported URL",
    NSURLErrorCannotFindHost: "A server with the specified hostname could not be found.",
    NSURLErrorCannotConnectToHost: "Could not connect to the server.",
    NSURLErrorNetworkConnectionLost: "The network connection was lost.",
    NSURLErrorDNSLookupFailed: "A server with the specified hostname could not be found.",
    NSURLErrorHTTPTooManyRedirects: "too many HTTP redirects",
    NSURLErrorResourceUnavailable: "The requested resource is unavailable.",
    NSURLErrorNotConnectedToInternet: "The Internet connection appears to be offline.",
    NSURLErrorRedirectToNonExistentLocation: "The requested resource does not exist.",
    NSURLErrorBadServerResponse: "The server returned a bad response.",
    NSURLErrorUserCancelledAuthentication: "The user cancelled the authentication.",
    NSURLErrorUserAuthenticationRequired: "User authentication is required.",
    NSURLErrorZeroByteResource: "The resource is empty.",
    NSURLErrorCannotDecodeRawData: "The data could not be decoded.",
    NSURLErrorCannotDecodeContentData: "The data could not be decoded.",
    NSURLErrorCannotParseResponse: "cannot parse response",
    NSURLErrorAppTransportSecurityRequiresSecureConnection: "The resource could not be loaded because the App Transport Security policy requires the use of a secure connection.",
    NSURLErrorDataLengthExceedsMaximum: "The resource exceeds the maximum size.",
    NSURLErrorInternationalRoamingOff: "International roaming is currently off.",
    NSURLErrorCallIsActive: "A data connection cannot be established since a call is currently active.",
    NSURLErrorDataNotAllowed: "A data connection is not currently allowed.",
    NSURLErrorSecureConnectionFailed: "An SSL error has occurred and a secure connection to the server cannot be made.",
    NSURLErrorServerCertificateHasBadDate: "The certificate for this server is invalid.",
    NSURLErrorServerCertificateUntrusted: "The certificate for this server is invalid.",
    NSURLErrorServerCertificateHasUnknownRoot: "The certificate for this server is invalid.",
    NSURLErrorServerCertificateNotYetValid: "The certificate for this server is invalid.",
    NSURLErrorClientCertificateRejected: "The server did not accept the certificate.",
    NSURLErrorClientCertificateRequired: "The server requires a client certificate.",
  ]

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
