// Um URLProtocol de mentira para os testes do OpenGymClient: cada teste registra uma resposta para o
// host e a porta dele, porque o Swift Testing roda os testes em paralelo e um registro só os
// misturaria. A resposta recebe o pedido e o corpo que o cliente mandou; pode ser inventada, ou o
// pedido repassado a um servidor de verdade (forward), para o teste ver o que saiu do cliente.

import Foundation

final class StubProtocol: URLProtocol, @unchecked Sendable {
  struct Answer: Sendable { var status: Int; var body: Data }
  typealias Handler = @Sendable (URLRequest, Data) async throws -> Answer

  private static let lock = NSLock()
  nonisolated(unsafe) private static var handlers: [String: Handler] = [:]

  // A sessão que passa por aqui. Os pedidos a um host sem resposta registrada seguem para a rede.
  static let session: URLSession = {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.protocolClasses = [StubProtocol.self]
    return URLSession(configuration: configuration)
  }()

  static func key(_ url: URL?) -> String { "\(url?.host() ?? ""):\(url?.port ?? 0)" }

  static func register(_ key: String, _ handler: @escaping Handler) {
    lock.withLock { handlers[key] = handler }
  }
  static func remove(_ key: String) {
    _ = lock.withLock { handlers.removeValue(forKey: key) }
  }
  private static func handler(for request: URLRequest) -> Handler? {
    lock.withLock { handlers[key(request.url)] }
  }

  // O corpo que o URLSession entrega ao protocolo vem num stream, e não no httpBody.
  static func body(of request: URLRequest) -> Data {
    if let body = request.httpBody { return body }
    guard let stream = request.httpBodyStream else { return Data() }
    stream.open()
    defer { stream.close() }
    var data = Data()
    var buffer = [UInt8](repeating: 0, count: 64 * 1024)
    while true {
      let n = stream.read(&buffer, maxLength: buffer.count)
      if n <= 0 { break }
      data.append(buffer, count: n)
    }
    return data
  }

  // O pedido como veio, com o mesmo corpo, a um servidor de verdade, por uma sessão sem este protocolo.
  static func forward(_ request: URLRequest, _ body: Data) async throws -> Answer {
    var plain = request
    plain.httpBodyStream = nil
    plain.httpBody = body
    let (data, response) = try await URLSession(configuration: .ephemeral).data(for: plain)
    return Answer(status: (response as? HTTPURLResponse)?.statusCode ?? 0, body: data)
  }

  override class func canInit(with request: URLRequest) -> Bool { handler(for: request) != nil }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

  private var work: Task<Void, Never>?

  override func startLoading() {
    let request = self.request
    guard let handler = Self.handler(for: request), let url = request.url else {
      client?.urlProtocol(self, didFailWithError: URLError(.unsupportedURL))
      return
    }
    let body = Self.body(of: request)
    work = Task {
      do {
        let answer = try await handler(request, body)
        let response = HTTPURLResponse(url: url, statusCode: answer.status, httpVersion: "HTTP/1.1",
                                       headerFields: ["Content-Type": "application/json"])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: answer.body)
        client?.urlProtocolDidFinishLoading(self)
      } catch {
        client?.urlProtocol(self, didFailWithError: error)
      }
    }
  }

  override func stopLoading() { work?.cancel() }
}

// Um valor trocado entre o teste e as respostas do StubProtocol, que rodam em outra thread.
final class Locked<Value>: @unchecked Sendable {
  private let lock = NSLock()
  private var stored: Value
  init(_ value: Value) { stored = value }
  var value: Value { lock.withLock { stored } }
  func change(_ body: (inout Value) -> Void) { lock.withLock { body(&stored) } }
}

// O gunzip do sistema, que confere o CRC e o tamanho do fim do gzip: um corpo que não confere falha.
func gunzip(_ data: Data) throws -> Data {
  let process = Process(), input = Pipe(), output = Pipe()
  process.executableURL = URL(filePath: "/usr/bin/gunzip")
  process.arguments = ["-c"]
  process.standardInput = input
  process.standardOutput = output
  process.standardError = FileHandle.nullDevice
  try process.run()
  let writer = input.fileHandleForWriting
  // Um erro ao escrever no pipe não se perde: o gunzip recebe um corpo cortado e sai com erro.
  DispatchQueue.global().async {
    try? writer.write(contentsOf: data)
    try? writer.close()
  }
  let out = try output.fileHandleForReading.readToEnd() ?? Data()
  process.waitUntilExit()
  struct GunzipFailed: Error { let status: Int32 }
  guard process.terminationStatus == 0 else { throw GunzipFailed(status: process.terminationStatus) }
  return out
}
