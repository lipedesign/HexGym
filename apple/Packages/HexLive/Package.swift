// swift-tools-version: 6.2
// A Live Activity do treino (Tasks 13 e 14 do plano da fase 3): o que ela leva e, na Task 14, os botões
// dela. O app e a extensão dos widgets usam o mesmo pacote: o app começa e atualiza a Live Activity, e
// a extensão desenha. Só o Foundation e, onde existe, o ActivityKit da Apple; o pacote não importa o
// HexEngine, e o app monta o conteúdo a partir do LiveActivityModel do motor. Vale no iOS e no macOS,
// para o swift test rodar no Mac sem o ActivityKit; o Watch não tem Live Activity própria.
import PackageDescription

let package = Package(
  name: "HexLive",
  platforms: [.iOS(.v26), .macOS(.v26)],
  products: [.library(name: "HexLive", targets: ["HexLive"])],
  targets: [
    .target(name: "HexLive"),
    .testTarget(name: "HexLiveTests", dependencies: ["HexLive"]),
  ]
)
