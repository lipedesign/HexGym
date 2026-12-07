// Onde fica o token do pareamento (escolha 3 do plano da fase 5A): no Keychain do iPhone, só neste
// aparelho e depois do primeiro desbloqueio, nunca no backup do iCloud nem no documento. Um token por
// endereço de servidor. O Apple Watch não recebe o token.
//
// O KeychainTokenStore é testado na parte app do check.mjs (Task 7), onde o simulador tem Keychain; o
// MemoryTokenStore é o dos testes do pacote.

import Foundation
import Security

public protocol TokenStore: Sendable {
  func token(for address: ServerAddress) throws -> String?
  func save(_ token: String, for address: ServerAddress) throws
  func remove(for address: ServerAddress) throws
}

public enum TokenStoreError: Error, Equatable, Sendable {
  // O Keychain respondeu com esse OSStatus.
  case keychain(Int32)
  // O que estava guardado não é um token em UTF-8.
  case unreadable
}

// O Keychain: o serviço app.hexgym.server, a conta é o endereço normalizado, acessível depois do
// primeiro desbloqueio só neste aparelho (kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly), sem
// sincronizar com o iCloud. No macOS, o Keychain de proteção de dados, o mesmo modelo do iOS.
public struct KeychainTokenStore: TokenStore {
  public static let service = "app.hexgym.server"

  public init() {}

  private func query(_ address: ServerAddress) -> [String: Any] {
    [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: Self.service,
      kSecAttrAccount as String: address.url.absoluteString,
      kSecAttrSynchronizable as String: kCFBooleanFalse as Any,
      kSecUseDataProtectionKeychain as String: true,
    ]
  }

  public func token(for address: ServerAddress) throws -> String? {
    var request = query(address)
    request[kSecReturnData as String] = true
    request[kSecMatchLimit as String] = kSecMatchLimitOne
    var found: CFTypeRef?
    let status = SecItemCopyMatching(request as CFDictionary, &found)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess else { throw TokenStoreError.keychain(status) }
    guard let data = found as? Data, let token = String(data: data, encoding: .utf8) else { throw TokenStoreError.unreadable }
    return token
  }

  // Troca o token guardado para o endereço, ou guarda o primeiro.
  public func save(_ token: String, for address: ServerAddress) throws {
    let values: [String: Any] = [
      kSecValueData as String: Data(token.utf8),
      kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
    ]
    let updated = SecItemUpdate(query(address) as CFDictionary, values as CFDictionary)
    if updated == errSecSuccess { return }
    guard updated == errSecItemNotFound else { throw TokenStoreError.keychain(updated) }
    let added = SecItemAdd(query(address).merging(values) { $1 } as CFDictionary, nil)
    guard added == errSecSuccess else { throw TokenStoreError.keychain(added) }
  }

  // Apaga o token do endereço. Um que não existe já está apagado.
  public func remove(for address: ServerAddress) throws {
    let status = SecItemDelete(query(address) as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else { throw TokenStoreError.keychain(status) }
  }
}

// Os tokens em memória, para os testes do pacote: somem com o objeto.
public final class MemoryTokenStore: TokenStore, @unchecked Sendable {
  private let lock = NSLock()
  private var tokens: [ServerAddress: String] = [:]

  public init() {}

  public func token(for address: ServerAddress) throws -> String? { lock.withLock { tokens[address] } }
  public func save(_ token: String, for address: ServerAddress) throws { lock.withLock { tokens[address] = token } }
  public func remove(for address: ServerAddress) throws { _ = lock.withLock { tokens.removeValue(forKey: address) } }
}
