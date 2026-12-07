// O openGym de verdade dos testes do HexSync: o scripts/hexgym/opengym-test-server.mjs, subido por
// Process com --json, um por teste. O script sai e apaga a pasta dele quando o stdin fecha, o que o
// deinit faz; se o processo dos testes morrer, o pipe fecha do mesmo jeito.
// Precisa do node no PATH e das dependências do api/ (npm ci --prefix api).

import Foundation
import HexSync

final class TestServer: @unchecked Sendable {
  struct Stats: Decodable, Equatable { let dataGets: Int; let puts: Int; let gzipPuts: Int }
  private struct Info: Decodable { let url: URL; let control: URL; let uid: String; let dataDir: String }
  struct ControlError: Error, CustomStringConvertible { let description: String }

  // A raiz do repositório, a partir deste arquivo: apple/Packages/HexSync/Tests/HexSyncTests/.
  static let root = URL(filePath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
    .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
  static let script = root.appending(path: "scripts/hexgym/opengym-test-server.mjs")

  let url: URL
  let control: URL
  let uid: String
  let dataDir: URL
  private let process: Process
  private let input: Pipe

  private init(info: Info, process: Process, input: Pipe) {
    url = info.url
    control = info.control
    uid = info.uid
    dataDir = URL(filePath: info.dataDir, directoryHint: .isDirectory)
    self.process = process
    self.input = input
  }

  deinit { try? input.fileHandleForWriting.close() }

  static func start() async throws -> TestServer {
    let process = Process(), input = Pipe(), output = Pipe()
    process.executableURL = URL(filePath: "/usr/bin/env")
    process.arguments = ["node", script.path(percentEncoded: false), "--json"]
    process.standardInput = input
    process.standardOutput = output
    try process.run()
    var first: String?
    for try await line in output.fileHandleForReading.bytes.lines {
      first = line
      break
    }
    guard let first, let info = try? JSONDecoder().decode(Info.self, from: Data(first.utf8)) else {
      try? input.fileHandleForWriting.close()
      throw ControlError(description: "o opengym-test-server.mjs não subiu: \(first ?? "nenhuma linha")")
    }
    return TestServer(info: info, process: process, input: input)
  }

  var address: ServerAddress { get throws { try ServerAddress(typing: url.absoluteString) } }
  // O host e a porta, que escolhem o StubProtocol de cada teste.
  var hostKey: String { "\(url.host() ?? ""):\(url.port ?? 0)" }
  // O documento que o servidor gravou para a conta do começo.
  var stateFile: URL { dataDir.appending(path: "state-\(uid).json") }

  // Uma rota do control, com o corpo em JSON, e a resposta decodificada.
  func call<T: Decodable>(_ method: String, _ path: String, _ body: [String: any Sendable] = [:], as: T.Type = T.self) async throws -> T {
    var request = URLRequest(url: control.appending(path: path))
    request.httpMethod = method
    if method != "GET" {
      request.setValue("application/json", forHTTPHeaderField: "Content-Type")
      request.httpBody = try JSONSerialization.data(withJSONObject: body)
    }
    let (data, response) = try await URLSession.shared.data(for: request)
    guard (response as? HTTPURLResponse)?.statusCode == 200 else {
      throw ControlError(description: "\(method) \(path): \(String(decoding: data, as: UTF8.self))")
    }
    return try JSONDecoder().decode(T.self, from: data)
  }

  private struct Code: Decodable { let code: String }
  private struct Done: Decodable { let ok: Bool }

  // Um código de pareamento novo, para a conta do começo ou para outra.
  func code(uid: String? = nil) async throws -> String {
    let body: [String: any Sendable] = uid.map { ["uid": $0] } ?? [:]
    return try await call("POST", "/code", body, as: Code.self).code
  }
  func stop() async throws { _ = try await call("POST", "/stop", as: Done.self) }
  func start() async throws { _ = try await call("POST", "/start", as: Done.self) }
  func stats() async throws -> Stats { try await call("GET", "/stats") }

  // Um cliente pareado com a conta do começo, pelo código pedido agora.
  func pairedClient(session: URLSession = .shared) async throws -> OpenGymClient {
    let client = OpenGymClient(address: try address, token: nil, session: session)
    _ = try await client.redeem(code: try await code())
    return client
  }
}
