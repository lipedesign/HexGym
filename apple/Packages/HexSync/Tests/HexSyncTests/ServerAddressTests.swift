// Os testes do ServerAddress (Task 5 do plano da fase 5A, escolhas 2 e 4): o endereço digitado vira o
// do normalizeServerUrl do openGym (frontend/src/lib/remote.js), o http:// só vale onde o
// NSAllowsLocalNetworking da Apple deixa, e o looksLocal do openGym (frontend/src/lib/api.js) dá a
// dica do erro.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) \
//     --package-path apple/Packages/HexSync

import Foundation
import Testing
import HexSync

@Suite struct ServerAddressTests {
  func typed(_ text: String) throws -> String { try ServerAddress(typing: text).url.absoluteString }

  // Os casos do frontend/src/lib/remote.test.js, com o mesmo resultado, e o que o URL.origin do
  // navegador faz por baixo: o esquema e o nome em minúsculas e a porta padrão fora.
  @Test func normalizesLikeOpenGym() throws {
    #expect(try typed("gym.example.com") == "https://gym.example.com")
    #expect(try typed("http://192.168.1.20:8080") == "http://192.168.1.20:8080")
    #expect(try typed("https://gym.example.com") == "https://gym.example.com")
    #expect(try typed("  gym.example.com/  ") == "https://gym.example.com")
    #expect(try typed("https://gym.example.com/some/path") == "https://gym.example.com/some/path")
    #expect(try typed("https://host/opengym/") == "https://host/opengym")
    #expect(try typed("https://host/opengym///") == "https://host/opengym")
    #expect(try typed("HTTPS://Gym.Example.com:443/") == "https://gym.example.com")
    #expect(try typed("http://[::1]:3000") == "http://[::1]:3000")
    for text in ["", "   ", "not a url at all!!", "https://", "ftp://gym.example.com"] {
      #expect(throws: AddressError.invalid, "\(text)") { try ServerAddress(typing: text) }
    }
  }

  // O que o http:// pode (allowsHTTP) e o que parece de casa (looksLocal), pelo nome do servidor.
  @Test func localAddresses() throws {
    func address(_ host: String) throws -> ServerAddress { try ServerAddress(typing: "https://\(host)") }
    let local = ["10.0.0.5", "127.0.0.1", "172.16.0.1", "172.31.255.255", "192.168.1.20", "169.254.10.1",
                 "100.64.0.1", "100.127.255.255", "[::1]", "[fd12:3456::1]", "[fc00::1]", "[fe80::1]", "[febf::1]",
                 "localhost", "nas", "gym.local", "Gym.Local."]
    for host in local {
      #expect(try address(host).allowsHTTP, "\(host)")
      #expect(try address(host).looksLocal, "\(host)")
    }
    // Parecem de casa para o openGym, mas o NSAllowsLocalNetworking não deixa http:// neles.
    for host in ["nas.lan", "gym.home", "gym.home.arpa", "box.internal", "box.localdomain"] {
      #expect(try !address(host).allowsHTTP, "\(host)")
      #expect(try address(host).looksLocal, "\(host)")
    }
    for host in ["8.8.8.8", "172.32.0.1", "100.128.0.1", "192.169.0.1", "[2001:db8::1]", "[fe00::1]", "gym.example.com", "localhost.example.com"] {
      #expect(try !address(host).allowsHTTP, "\(host)")
      #expect(try !address(host).looksLocal, "\(host)")
    }
  }

  // http:// fora da rede local é recusado; a dica vai quando o nome parece de casa.
  @Test func publicHTTPIsRefused() throws {
    #expect(throws: AddressError.needsHTTPS(looksLocal: false)) { try ServerAddress(typing: "http://gym.example.com") }
    #expect(throws: AddressError.needsHTTPS(looksLocal: false)) { try ServerAddress(typing: "http://8.8.8.8:8080") }
    #expect(throws: AddressError.needsHTTPS(looksLocal: true)) { try ServerAddress(typing: "http://nas.lan") }
    #expect(throws: AddressError.needsHTTPS(looksLocal: true)) { try ServerAddress(typing: "http://gym.home.arpa:8080/") }
    #expect(try typed("http://nas.local:3000/") == "http://nas.local:3000")
    #expect(try typed("http://nas") == "http://nas")
    #expect(try typed("https://nas.lan") == "https://nas.lan")
  }
}
