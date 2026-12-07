// swift-tools-version: 6.2
// O WatchCore do openGym 1.4.6 (Task 1 do plano da fase 4, issue #242): a lógica do treino no pulso
// sem tela (a fila de eventos, o relógio, o descanso, a inatividade, o resumo), copiada de
// frontend/ios/App/WatchCore com o acesso público e os inits públicos, sem mudar uma regra. O
// README.md diz o que veio, o que mudou e como comparar. Um pacote local (seção 8.7) que só usa
// Foundation, no modo de linguagem 5, como veio. O macOS está aqui só para o swift test rodar no Mac.
import PackageDescription

let package = Package(
  name: "WatchCore",
  platforms: [.watchOS(.v26), .macOS(.v26)],
  products: [.library(name: "WatchCore", targets: ["WatchCore"])],
  targets: [
    .target(name: "WatchCore", swiftSettings: [.swiftLanguageMode(.v5)]),
    .testTarget(name: "WatchCoreTests", dependencies: ["WatchCore"], swiftSettings: [.swiftLanguageMode(.v5)]),
  ]
)
