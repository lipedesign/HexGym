// A contagem 3, 2, 1 antes do treino começado no pulso (Task 6 do plano da fase 4, issue #247), como o
// CountdownView do openGym 1.4.6 (frontend/ios/App/Watch/Motion.swift:31): cada número grande, no
// destaque do tema sobre o preto, com um háptico por número (o Haptics.count de lá; aqui o
// HexHaptic.increase, que no Watch é o .increase), e no zero o treino começa (WatchStore.begin). O
// número vem do Countdown.number(at:) do WatchCore, num TimelineView de segundo em segundo, e rola pelo
// RollingNumber do HexDesign; com Reduzir Movimento, ele só troca, sem rolar. Em cima, o nome da rotina
// que vai começar, e embaixo "Prepare-se", como o esboço da página da fase 4.
//
// Diferente do openGym, que só conta com o Saúde ligado (SessionStore.swift:1135), aqui a contagem roda
// sempre (escolha 3). Enquanto ela conta, a sessão do HealthKit é preparada (WatchStore.start).
//
// Escolha recomendada, com a delegação do Lipe de 03/11/2026: a escolha 3 do plano, com o nome em cima e
// o "Prepare-se" embaixo do número.
import HexDesign
import SwiftUI
import WatchCore

struct CountdownView: View {
  // Quando a contagem começou, e o nome da rotina que vai começar.
  let from: Date
  let name: String
  // Só nos estados preparados (-HexGymWatchCountdown YES): a contagem parada nesse instante, sem
  // começar o treino, para o print.
  var heldAt: Date? = nil

  @Environment(WatchStore.self) private var store
  @Environment(\.hexPalette) private var palette
  // Uma batida por número que aparece, para o háptico: o primeiro número também toca.
  @State private var beats = 0

  var body: some View {
    NavigationStack {
      VStack(spacing: HexSpacing.xxs) {
        TimelineView(.periodic(from: from, by: 1)) { context in
          let number = Self.shown(at: (heldAt ?? context.date).timeIntervalSince(from))
          RollingNumber(value: Double(number), text: "\(number)", style: .display)
            .foregroundStyle(Color(palette.accent))
            .accessibilityLabel(Text("Get ready"))
            .accessibilityValue(Text(verbatim: "\(number)"))
            .accessibilityAddTraits(.updatesFrequently)
            .onChange(of: number, initial: true) { beats += 1 }
        }
        Text("Get ready")
          .font(.footnote)
          .foregroundStyle(.secondary)
          .multilineTextAlignment(.center)
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityHidden(true)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .sensoryFeedback(HexHaptic.increase.feedback(), trigger: beats)
      // O título em branco, como o da galeria: o cinza do sistema fica abaixo de 3:1 sobre o brilho.
      .navigationTitle { Text(verbatim: name).foregroundStyle(Color.white) }
      .containerBackground(.clear, for: .navigation)
    }
    .task(id: from) {
      guard heldAt == nil else { return }
      // No zero, 3 s depois do começo, o treino começa; com o app de volta depois disso, na hora.
      let left = from.addingTimeInterval(TimeInterval(Countdown.seconds)).timeIntervalSinceNow
      if left > 0 { try? await Task.sleep(for: .seconds(left)) }
      guard !Task.isCancelled else { return }
      store.begin(now: .now)
    }
  }

  // O número na tela: 3, 2 e 1. O zero não aparece: nele o treino começa.
  static func shown(at elapsed: TimeInterval) -> Int {
    max(1, Countdown.number(at: elapsed))
  }
}
