// swift-tools-version: 6.2
// O transporte da sincronização do HexGym com um servidor openGym (seção 8.4 do design doc): o
// endereço do servidor, as chamadas do protocolo do openGym por URLSession e o token no Keychain. As
// decisões da sincronização ficam no motor; este pacote só leva e traz. Só com o Foundation, o
// Security e o Compression da Apple. Vale no iOS e no macOS, para o swift test rodar no Mac; o Watch
// não fala com o servidor nem recebe o token.
import PackageDescription

let package = Package(
  name: "HexSync",
  platforms: [.iOS(.v26), .macOS(.v26)],
  products: [.library(name: "HexSync", targets: ["HexSync"])],
  targets: [
    .target(name: "HexSync"),
    .testTarget(name: "HexSyncTests", dependencies: ["HexSync"]),
  ]
)
