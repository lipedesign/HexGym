// O painel do descanso (Task 9 do plano da fase 3, issue #138, escolha 5): no lugar do painel da série
// atual (CurrentSetPanel), embaixo da tela do treino, enquanto há descanso. O anel de descanso do HexDesign
// (RestRing), com o tempo grande no centro; o título ("Descanso", "Descanso acabou" ou "Trocar de lado");
// "Agora: Supino com barra, série 2 de 3"; os botões "−15 s" e "+15 s" (hexSecondaryButton) e o botão
// principal "Pular", que vira "Próxima série" quando o descanso acabou.
//
// O que falta vem do endsAt, num TimelineView de 1 s (seção 8.13): o body dele só escreve o anel e o
// título, sem ler o motor. Quando chega a 0, o anel toca o háptico restDone (ele já faz isso) e o
// VoiceOver anuncia "Descanso acabou"; o painel fica assim até a próxima série ser marcada ou o "Pular".
// Na pausa de trocar de lado, o título é "Trocar de lado" e o tempo continua contando; no fim, a pausa some
// (WorkoutScreen) e o painel da série volta.
//
// Como o painel da série, ele fica no preto da tela, com a passagem suave do que rola por baixo (#71), e,
// nos tamanhos de acessibilidade, entra na lista, logo depois do cabeçalho (fixed: false): o anel em cima,
// na largura toda, e os botões um embaixo do outro.
//
// Escolhas recomendadas, com a delegação do Lipe de 03/11/2026: no tamanho padrão, o anel fica ao lado do
// título e dos botões de 15 s, e não em cima deles, para o painel não tomar mais altura que o da série e a
// lista continuar à vista; o título vai na cor do tema, como o "Série 2 de 3" do painel da série.
import HexDesign
import HexEngine
import SwiftUI

struct RestPanel: View {
  let rest: RestPanelModel
  let screen: WorkoutScreen
  // true: embaixo da tela, sobre o preto; false: dentro da lista, nos tamanhos de acessibilidade.
  let fixed: Bool

  var body: some View {
    TimelineView(.periodic(from: rest.tickStart, by: 1)) { context in
      RestPanelContent(rest: rest, now: context.date, screen: screen)
    }
    .padding(.horizontal, fixed ? HexSpacing.m : 0)
    .padding(.top, fixed ? HexSpacing.s : 0)
    .padding(.bottom, fixed ? HexSpacing.xs : 0)
    .background { if fixed { PanelBackground() } }
  }
}

// O painel num instante: o anel, os textos e os botões.
private struct RestPanelContent: View {
  let rest: RestPanelModel
  let now: Date
  let screen: WorkoutScreen

  @Environment(\.dynamicTypeSize) private var typeSize
  @Environment(\.hexPalette) private var palette
  // O anel ao lado dos textos, no tamanho padrão, crescendo com o Dynamic Type.
  @ScaledMetric(relativeTo: .title) private var ringSide: CGFloat = 132
  // O anel nos tamanhos de acessibilidade, em cima dos textos, no máximo.
  private static let largestRing: CGFloat = 280

  var body: some View {
    let over = rest.isOver(at: now)
    Group {
      if typeSize.isAccessibilitySize {
        VStack(alignment: .leading, spacing: HexSpacing.s) {
          title
          // Em AX5, o anel na largura toda tomava a tela inteira, e os botões ficavam para baixo dela: até
          // 280 pt, o tempo continua grande e os botões chegam mais perto.
          ring
            .frame(maxWidth: Self.largestRing, maxHeight: Self.largestRing)
            .frame(maxWidth: .infinity)
          upNext
          VStack(spacing: HexSpacing.xs) { adjustButtons }
            .hexSecondaryButton()
          skip
        }
      } else {
        VStack(spacing: HexSpacing.s) {
          HStack(alignment: .center, spacing: HexSpacing.m) {
            ring
              .frame(width: ringSide, height: ringSide)
            VStack(alignment: .leading, spacing: HexSpacing.xs) {
              title
              upNext
              HStack(spacing: HexSpacing.xs) { adjustButtons }
                .hexSecondaryButton()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
          }
          skip
        }
      }
    }
    .onChange(of: over) { _, over in
      // A pausa de trocar de lado some no fim, e o painel da série volta: só o descanso comum anuncia.
      if over, !rest.isSwitch { AccessibilityNotification.Announcement(rest.text.restOver).post() }
    }
  }

  private var ring: some View {
    RestRing(total: rest.total, remaining: rest.remaining(at: now))
  }

  private var title: some View {
    Text(verbatim: rest.title(at: now))
      .hexFont(.headline)
      .foregroundStyle(Color(palette.accent))
      .lineLimit(2)
      .minimumScaleFactor(0.5)
      .fixedSize(horizontal: false, vertical: true)
      .accessibilityAddTraits(.isHeader)
  }

  @ViewBuilder private var upNext: some View {
    if let upNext = rest.upNext {
      Text(verbatim: upNext)
        .font(.subheadline)
        .foregroundStyle(Color.white)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  // "−15 s" e "+15 s", com o sinal de menos, e o VoiceOver diz "15 segundos a menos" e "15 segundos a mais".
  @ViewBuilder private var adjustButtons: some View {
    Button { screen.adjustRest(by: -15) } label: {
      Text(verbatim: "\u{2212}15 s").frame(maxWidth: .infinity, minHeight: HexTarget.minimum)
    }
    .accessibilityLabel(Text(verbatim: rest.text.lessLabel))
    Button { screen.adjustRest(by: 15) } label: {
      Text(verbatim: "+15 s").frame(maxWidth: .infinity, minHeight: HexTarget.minimum)
    }
    .accessibilityLabel(Text(verbatim: rest.text.moreLabel))
  }

  private var skip: some View {
    Button { screen.skipRest() } label: { Text(verbatim: rest.skipLabel(at: now)) }
      .buttonStyle(.hexPrimary(size: .large))
  }
}
