// O roteador do app do Watch (Task 6 do plano da fase 4, issue #247): qual tela inteira está na frente,
// na ordem de prioridade do RootView do openGym 1.4.6 (frontend/ios/App/Watch/OpenGymWatchApp.swift:74-90),
// sem o check-in e a pesagem (escolha 16): o resumo do fim (Task 9), a contagem, a pergunta de
// inatividade (Task 9), o descanso (Task 8), as páginas do treino (Task 7) e o Início. A troca de uma
// tela para outra é um esmaecer curto, nunca um corte, como o Motion.fade de lá; com Reduzir Movimento,
// mais curto, e no Always On, sem animação.
//
// A contagem vem antes do treino, e não só sem treino como no openGym: um treino que chega do iPhone
// enquanto ela conta não a tira da tela, e no zero o WatchStore.begin o deixa rodar (o treino do
// iPhone é o que vale), sem a contagem ficar pendurada para depois.
//
// Até as Tasks 7 a 9, as telas que ainda não existem mostram um Text com o nome do exercício atual (o
// do descanso, o que vem depois dele) ou, no resumo, o nome do treino.
import HexDesign
import SwiftUI
import WatchCore

struct WatchRootView: View {
  @Environment(WatchStore.self) private var store
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.isLuminanceReduced) private var dimmed

  // A tela inteira da vez. A pergunta de inatividade entra aqui na Task 9.
  enum Screen: Hashable { case summary, countdown, rest, workout, ready }

  var body: some View {
    ZStack {
      switch screen {
      case .summary:
        if let summary = store.summary { Placeholder(text: summary.name).transition(.opacity) }
      case .countdown:
        if let from = store.countdownStart {
          CountdownView(from: from, name: store.countdownSession?.name ?? "", heldAt: heldAt(from))
            .transition(.opacity)
        }
      case .rest:
        Placeholder(text: exerciseName(store.rest?.entry)).transition(.opacity)
      case .workout:
        Placeholder(text: exerciseName(store.state.entryIndex)).transition(.opacity)
      case .ready:
        ReadyView().transition(.opacity)
      }
    }
    .animation(dimmed ? nil : .easeOut(duration: reduceMotion ? 0.15 : 0.2), value: screen)
  }

  private var screen: Screen {
    if store.summary != nil { return .summary }
    if store.countdownStart != nil { return .countdown }
    guard store.state.workout != nil else { return .ready }
    return store.rest != nil ? .rest : .workout
  }

  // O nome do exercício da página, se ela existe.
  private func exerciseName(_ entry: Int?) -> String {
    guard let entry, let entries = store.state.workout?.entries, entries.indices.contains(entry) else { return "" }
    return entries[entry].name
  }

  // A contagem parada no 2 dos estados preparados (-HexGymWatchCountdown YES), só no Debug.
  private func heldAt(_ from: Date) -> Date? {
    #if DEBUG
    return WatchFixtures.holdsCountdown ? from.addingTimeInterval(WatchFixtures.countdownHeldAfter) : nil
    #else
    return nil
    #endif
  }
}

// A tela que ainda não existe: só o nome, no meio, até a Task dela.
private struct Placeholder: View {
  let text: String

  var body: some View {
    Text(verbatim: text)
      .hexFont(.headline)
      .foregroundStyle(Color.white)
      .multilineTextAlignment(.center)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .padding(.horizontal, HexSpacing.xs)
  }
}
