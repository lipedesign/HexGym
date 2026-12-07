// O endereço de um servidor openGym, como a pessoa digita (escolhas 2 e 4 do plano da fase 5A).
//
// O texto passa pelo normalizeServerUrl do openGym (frontend/src/lib/remote.js): sem esquema ganha
// https://, os espaços das pontas saem e as barras do fim do caminho também; o resto é o origin e o
// pathname do URL do navegador, com o esquema e o nome em minúsculas, a porta padrão fora, e sem
// usuário, consulta nem fragmento. Diferente do openGym, só http e https valem, e um nome fora do
// ASCII (que o navegador converteria para punycode) é recusado como inválido.
//
// O http:// sem cadeado só vale onde o NSAllowsLocalNetworking da Apple deixa (allowsHTTP); fora
// dali, o erro é .needsHTTPS, com a dica de rede local quando o nome parece de casa (looksLocal, a
// regra do openGym, que lá também só serve para a dica).

import Foundation

public enum AddressError: Error, Equatable, Sendable {
  // http:// num servidor que o iPhone só alcança por https. looksLocal diz se vale a dica de usar o
  // nome .local ou o IP do servidor.
  case needsHTTPS(looksLocal: Bool)
  // Qualquer outro texto que não é um endereço de servidor.
  case invalid
}

public struct ServerAddress: Codable, Hashable, Sendable {
  public let url: URL

  public init(typing text: String) throws(AddressError) {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty else { throw .invalid }
    let withScheme = trimmed.range(of: #"^[a-zA-Z][a-zA-Z0-9+.-]*://"#, options: .regularExpression) != nil ? trimmed : "https://" + trimmed
    guard let parts = URLComponents(string: withScheme, encodingInvalidCharacters: false),
          let scheme = parts.scheme?.lowercased(), scheme == "http" || scheme == "https",
          let rawHost = parts.host, !rawHost.isEmpty else { throw .invalid }
    let host = Self.bare(rawHost)
    let ipv6 = host.contains(":")
    if ipv6 {
      guard Self.ipv6Bytes(host) != nil else { throw .invalid }
    } else {
      guard !host.isEmpty, host.unicodeScalars.allSatisfy({ Self.hostCharacters.contains($0) }) else { throw .invalid }
    }
    let defaultPort = scheme == "https" ? 443 : 80
    let port = parts.port.flatMap { $0 == defaultPort ? nil : ":\($0)" } ?? ""
    var path = parts.percentEncodedPath
    while path.hasSuffix("/") { path.removeLast() }
    guard let url = URL(string: "\(scheme)://\(ipv6 ? "[\(host)]" : host)\(port)\(path)") else { throw .invalid }
    self.url = url
    if scheme == "http", !allowsHTTP { throw .needsHTTPS(looksLocal: looksLocal) }
  }

  // O nome do servidor, sem colchetes nem o ponto do fim, em minúsculas.
  var hostname: String {
    let host = URLComponents(url: url, resolvingAgainstBaseURL: false)?.host ?? ""
    var h = Self.bare(host)
    if h.hasSuffix(".") { h.removeLast() }
    return h
  }

  // O que o NSAllowsLocalNetworking deixa sem https: os IPs privados (10/8, 172.16/12, 192.168/16),
  // de link local (169.254/16), de loopback (127/8) e o 100.64/10; ::1, fc00::/7 e fe80::/10;
  // localhost; um nome sem ponto, como nas; e *.local.
  public var allowsHTTP: Bool {
    let h = hostname
    if let v4 = Self.ipv4Bytes(h) {
      let a = v4[0], b = v4[1]
      return a == 10 || a == 127 || (a == 172 && (16...31).contains(b)) || (a == 192 && b == 168) ||
        (a == 169 && b == 254) || (a == 100 && (64...127).contains(b))
    }
    if h.contains(":") {
      guard let v6 = Self.ipv6Bytes(h) else { return false }
      let loopback = v6.dropLast().allSatisfy { $0 == 0 } && v6.last == 1
      return loopback || v6[0] & 0xfe == 0xfc || (v6[0] == 0xfe && v6[1] & 0xc0 == 0x80)
    }
    return h == "localhost" || !h.contains(".") || h.hasSuffix(".local")
  }

  // O looksLocal de frontend/src/lib/api.js, com o comentário de lá:
  // An address that only makes sense on a home network: a private or link-local IP, a name
  // without a dot ("nas"), or a LAN-only suffix (.local, .lan, .home.arpa, .internal). Those are
  // where a server most often runs on plain http, so an https:// try that got nowhere is worth a
  // hint about http:// (#428). A public name gets the plain "could not reach" instead.
  public var looksLocal: Bool {
    let h = hostname
    if h.isEmpty { return false }
    if let m = h.wholeMatch(of: /(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}/), let a = Int(m.1), let b = Int(m.2) {
      return a == 10 || a == 127 || (a == 172 && b >= 16 && b <= 31) || (a == 192 && b == 168) ||
        (a == 169 && b == 254) || (a == 100 && b >= 64 && b <= 127)
    }
    if h.contains(":") { return h == "::1" || h.contains(/^f[cd]/) || h.contains(/^fe[89ab]/) }
    return !h.contains(".") || h.contains(/\.(local|lan|home|home\.arpa|internal|localdomain)$/)
  }

  private static let hostCharacters = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyz0123456789-._")

  private static func bare(_ host: String) -> String {
    var h = host.lowercased()
    if h.hasPrefix("["), h.hasSuffix("]") { h = String(h.dropFirst().dropLast()) }
    return h
  }

  // Os quatro números de um IPv4 escrito com pontos, ou nil.
  private static func ipv4Bytes(_ host: String) -> [Int]? {
    let parts = host.split(separator: ".", omittingEmptySubsequences: false)
    guard parts.count == 4 else { return nil }
    let bytes = parts.compactMap { part -> Int? in
      guard (1...3).contains(part.count), part.allSatisfy({ $0.isASCII && $0.isNumber }), let n = Int(part), n <= 255 else { return nil }
      return n
    }
    return bytes.count == 4 ? bytes : nil
  }

  // Os 16 bytes de um IPv6, pelo inet_pton do sistema, ou nil.
  private static func ipv6Bytes(_ host: String) -> [UInt8]? {
    var address = in6_addr()
    guard inet_pton(AF_INET6, host, &address) == 1 else { return nil }
    return withUnsafeBytes(of: &address) { Array($0) }
  }
}
