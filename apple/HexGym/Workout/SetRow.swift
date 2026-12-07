// Uma série no cartão do exercício (Task 8 do plano da fase 3, escolha 4): o número (o aquecimento com a
// chama, como o openGym marca), a linha curta do motor ("60 kg × 8", ou o texto do openGym num drop set,
// num rest-pause, numa série com lados ou no cardio), o lado numa série com tempo por lado ("Esquerda") e
// a marca de feita. Tocar na linha faz dela a série
// do painel; a marca manda ao motor o contrário do que ela está. A série do painel fica destacada por um
// contorno na cor do tema, que não é texto, e por um fundo claro.
//
// Para o VoiceOver, a linha é um botão com a fala do modelo ("Série 2, 60 quilogramas, 8 repetições,
// feita"), com o traço de selecionado na série do painel, e a marca é um botão de alternância, "Série 2
// concluída", como o checkbox do openGym ('Set {0} done'). Os dois alvos têm pelo menos 44 pt.
//
// Escolha recomendada, com a delegação do Lipe de 03/11/2026: a marca é o círculo do SF Symbols, cheio
// com o visto na série feita, em branco no vidro (#71).
//
// Nos tamanhos de acessibilidade, a pílula do lado vai para baixo da linha, como o cabeçalho do treino
// troca a linha por uma coluna (WorkoutHeader): ao lado, "Esquerda" em AX5 tomava quase o cartão, o "0:30"
// quebrava em pedaços e a linha alargava a tela inteira (achado 1 do QA do PR #162). Escolha recomendada,
// com a delegação do Lipe de 03/11/2026.
import HexDesign
import SwiftUI

struct SetRow: View {
  let row: WorkoutRow
  let select: () -> Void
  let mark: () -> Void

  @Environment(\.hexPalette) private var palette
  // A coluna do número cresce com o texto, para "12" e a chama do aquecimento não encostarem na linha.
  @ScaledMetric(relativeTo: .subheadline) private var numberWidth: CGFloat = 28
  @Environment(\.dynamicTypeSize) private var typeSize

  var body: some View {
    HStack(spacing: HexSpacing.xs) {
      Button(action: select) {
        HStack(alignment: .firstTextBaseline, spacing: HexSpacing.s) {
          number
          lineAndSide
        }
        .padding(.vertical, HexSpacing.xxs)
        .frame(maxWidth: .infinity, minHeight: HexTarget.minimum, alignment: .leading)
        .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .accessibilityLabel(Text(verbatim: row.spoken))
      .accessibilityAddTraits(row.current ? .isSelected : [])
      Toggle(isOn: Binding(get: { row.done }, set: { _ in mark() })) {
        Text(verbatim: row.markLabel)
      }
      .toggleStyle(SetMarkStyle())
    }
    .padding(.leading, HexSpacing.xs)
    .background { highlight }
  }

  // A linha do motor e, numa série com tempo por lado, a pílula do lado: ao lado da linha, com a largura
  // da maior palavra dos lados; nos tamanhos de acessibilidade, embaixo dela, só com a largura do lado.
  private var lineAndSide: some View {
    let stacked = typeSize.isAccessibilitySize
    let layout = stacked
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: HexSpacing.xxs))
      : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: HexSpacing.s))
    return layout {
      Text(verbatim: row.line)
        .font(.body.weight(row.current ? .semibold : .regular))
        .monospacedDigit()
        .foregroundStyle(Color.white)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
      if let side = row.side { SideTag(side: side, names: stacked ? [] : row.sideNames) }
    }
  }

  // O número da série, com a chama no aquecimento.
  private var number: some View {
    HStack(spacing: 2) {
      if row.warmup {
        Image(systemName: "flame.fill")
          .font(.caption)
      }
      Text(verbatim: row.number)
    }
    .font(.subheadline.weight(.semibold))
    .monospacedDigit()
    .foregroundStyle(Color.white)
    .frame(minWidth: numberWidth, alignment: .leading)
    .accessibilityHidden(true)
  }

  @ViewBuilder private var highlight: some View {
    if row.current {
      let shape = RoundedRectangle(cornerRadius: HexRadius.chip, style: .continuous)
      shape
        .fill(Color.white.opacity(0.12))
        .overlay { shape.strokeBorder(Color(palette.accent), lineWidth: 2) }
    }
  }
}

// O lado de uma série com tempo por lado, "Esquerda" ou "Direita", numa pílula depois da linha, como a
// sidepill do openGym (views/Workout.jsx:650, issue #161). No vidro, em branco (#71), com o fundo claro
// da pílula. O VoiceOver já ouve o lado na fala da linha ("Série 1 (Esquerda)").
//
// As palavras dos dois lados (names) ficam por baixo, escondidas, e a pílula tem a largura da maior: as
// duas linhas do par ficam com a mesma pílula, como a sidepill do openGym (#322). A prioridade de layout
// dá à pílula a largura dela antes da linha, que quebra se precisar; e, sem o fixedSize de antes, a
// pílula nunca passa da largura que tem: num espaço curto, a palavra encolhe até a metade, e não parte.
struct SideTag: View {
  let side: String
  var names: [String] = []

  var body: some View {
    ZStack {
      ForEach(names, id: \.self) { Text(verbatim: $0).hidden() }
      Text(verbatim: side)
    }
    .font(.caption.weight(.semibold))
    .lineLimit(1)
    .minimumScaleFactor(0.5)
    .foregroundStyle(Color.white)
    .padding(.horizontal, HexSpacing.xs)
    .padding(.vertical, 2)
    .background(Capsule().fill(Color.white.opacity(0.16)))
    .layoutPriority(1)
    .accessibilityHidden(true)
  }
}

// A marca de feita: o círculo, cheio com o visto quando a série está feita, num alvo de 44 pt. Para o
// VoiceOver, é a alternância da Apple, com o rótulo e o estado.
//
// O círculo cresce com o Dynamic Type e, de AX3 para cima, passava dos 44 pt do alvo e encostava no
// contorno da série do painel (nota do QA da rodada 2 do PR #162, conferida na Task 9). Por isso ele tem
// sempre 8 pt de folga de cada lado dentro do alvo: no tamanho padrão nada muda, porque o círculo com a
// folga ainda cabe nos 44 pt. Escolha recomendada, com a delegação do Lipe de 03/11/2026.
struct SetMarkStyle: ToggleStyle {
  // A folga do círculo até a borda do alvo, de cada lado.
  static let inset = HexSpacing.xs

  func makeBody(configuration: Configuration) -> some View {
    Button { configuration.isOn.toggle() } label: {
      Image(systemName: configuration.isOn ? "checkmark.circle.fill" : "circle")
        .font(.title2)
        .foregroundStyle(Color.white)
        .padding(Self.inset)
        .frame(minWidth: HexTarget.minimum, minHeight: HexTarget.minimum)
        .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityRepresentation {
      Toggle(isOn: configuration.$isOn) { configuration.label }
    }
  }
}
