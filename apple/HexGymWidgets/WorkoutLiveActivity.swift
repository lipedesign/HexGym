// A Live Activity do treino na Tela Bloqueada e na Dynamic Island (Task 13 do plano da fase 3, issue
// #142, escolha 8). O app começa e atualiza (WorkoutActivityController); a extensão só desenha o
// WorkoutActivityContent que ele mandou, com as cores da superfície .island do tema dos atributos. Os
// botões ("Série feita", "+15 s" e "Pular") são da Task 14 e entram embaixo, na Tela Bloqueada e na ilha
// expandida.
//
//   - Tela Bloqueada: o logotipo pequeno e o nome do treino; o exercício e a linha da série do cur; no
//     descanso, o tempo que conta e a barra; fora dele, as séries do treino em segmentos inclinados.
//   - Dynamic Island compacta: à esquerda, o lugar da série ("2/3"); à direita, o tempo do descanso que
//     conta, ou as séries feitas fora do descanso ("5/13").
//   - Mínima: o anel do descanso que conta, ou o "H" da marca.
//   - Expandida: o lugar da série, o exercício e a linha da série, o descanso (ou as séries feitas fora
//     dele), e embaixo a barra do descanso ou os segmentos, onde a Task 14 põe os botões.
//   - Depois do fim do descanso (o staleDate do conteúdo é o restEndsAt), a linha do descanso diz
//     "Descanso acabou" (o alertTitle do conteúdo, no idioma do app), mesmo sem o app rodar.
//
// O ponto de partida é o openGym (frontend/ios/App/OpenGymWidgets/LiveActivityWidget.swift e as views
// LiveLockView, LiveCompactTrailing e LiveMinimal de App/WidgetViews.swift), sem imagem de exercício
// (seção 8.8 do design doc).
//
// Escolhas recomendadas, com a delegação do Lipe de 03/11/2026: o fundo é sempre preto e as cores são as
// do escuro, como o widget da marca, porque o primeiro TestFlight é só escuro e o accent da ilha é
// conferido contra o preto (cores.md); o texto fica em branco e o tempo do descanso, no accent; os
// segmentos são os do HexDesign (SlantedSegment) no accent da ilha, e acima de 40 séries viram uma barra.
import ActivityKit
import HexDesign
import HexLive
import SwiftUI
import WidgetKit

struct WorkoutLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: WorkoutActivityAttributes.self) { context in
      LiveLockView(theme: context.attributes.theme, content: context.state, stale: context.isStale)
        .activityBackgroundTint(Color.black)
        .activitySystemActionForegroundColor(Color.white)
        .environment(\.colorScheme, .dark)
    } dynamicIsland: { context in
      let theme = context.attributes.theme, content = context.state, stale = context.isStale
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          LivePlace(theme: theme, content: content, size: 26)
            .padding(.leading, HexSpacing.xxs)
        }
        DynamicIslandExpandedRegion(.trailing) {
          LiveRest(theme: theme, content: content, stale: stale, size: 26, showsDone: true)
            .padding(.trailing, HexSpacing.xxs)
        }
        DynamicIslandExpandedRegion(.center) {
          LiveSetText(content: content, nameSize: 18)
        }
        DynamicIslandExpandedRegion(.bottom) {
          LiveProgress(theme: theme, content: content, stale: stale)
            .padding(.horizontal, HexSpacing.xxs)
            .padding(.top, HexSpacing.xxs)
        }
      } compactLeading: {
        LivePlace(theme: theme, content: content, size: 17)
      } compactTrailing: {
        LiveRest(theme: theme, content: content, stale: stale, size: 17, compact: true, showsDone: true)
      } minimal: {
        LiveMinimal(theme: theme, content: content, stale: stale)
      }
      .keylineTint(LiveColors.palette(theme, contrast: .standard).accent.color)
    }
  }
}

// As cores da ilha no tema dos atributos, no escuro, com o alto contraste do aparelho.
enum LiveColors {
  static func palette(_ theme: String, contrast: ColorSchemeContrast) -> HexPalette {
    HexPalette.resolve(HexTheme(rawValue: theme) ?? .standard, scheme: .dark, contrast: contrast, surface: .island)
  }
}

extension HexRGB {
  var color: Color { Color(self) }
}

// A fonte da marca num tamanho fixo: a Live Activity tem o espaço dela, que não cresce com o texto.
private func barlow(_ weight: HexWeight, _ size: CGFloat, digits: Bool = false) -> Font {
  Font(HexFonts.font(weight, size: size, tabularDigits: digits))
}

// A Tela Bloqueada.
struct LiveLockView: View {
  let theme: String
  let content: WorkoutActivityContent
  let stale: Bool
  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    let accent = LiveColors.palette(theme, contrast: contrast).accent.color
    VStack(alignment: .leading, spacing: HexSpacing.s) {
      HStack(alignment: .firstTextBaseline) {
        HexWordmark(size: 16)
        Spacer(minLength: HexSpacing.s)
        Text(verbatim: content.name)
          .font(barlow(.medium, 15))
          .textCase(.uppercase)
          .foregroundStyle(Color.white)
          .lineLimit(1)
      }
      HStack(alignment: .center, spacing: HexSpacing.s) {
        LiveSetText(content: content, nameSize: 24)
        Spacer(minLength: 0)
        LiveRest(theme: theme, content: content, stale: stale, size: 36)
      }
      LiveProgress(theme: theme, content: content, stale: stale)
    }
    .padding(HexSpacing.m)
    .tint(accent)
  }
}

// O exercício e a linha da série do cur; sem cur, o nome do treino e as séries feitas.
struct LiveSetText: View {
  let content: WorkoutActivityContent
  let nameSize: CGFloat
  @Environment(\.locale) private var locale

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(verbatim: content.cur?.exercise ?? content.name)
        .font(barlow(.bold, nameSize))
        .foregroundStyle(Color.white)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
      Text(verbatim: content.cur?.setLine ?? SlantedSegments.spokenValue(total: content.total, done: content.done, locale: locale))
        .font(.subheadline)
        .foregroundStyle(Color.white.opacity(0.75))
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    }
    .accessibilityElement(children: .combine)
  }
}

// O descanso: o tempo que conta, no accent; depois do fim, "Descanso acabou". Fora do descanso, na Tela
// Bloqueada, nada (os segmentos já mostram as séries); na ilha, compacta e expandida, as séries feitas ("5/13").
struct LiveRest: View {
  let theme: String
  let content: WorkoutActivityContent
  let stale: Bool
  let size: CGFloat
  var compact = false
  var showsDone = false
  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    let accent = LiveColors.palette(theme, contrast: contrast).accent.color
    if let range = content.restInterval(now: .now), !stale, range.upperBound > .now {
      Text(timerInterval: range, countsDown: true, showsHours: false)
        .font(barlow(.extraBold, size, digits: true))
        .foregroundStyle(accent)
        .multilineTextAlignment(.trailing)
        .frame(maxWidth: compact ? size * 2.6 : size * 3, alignment: .trailing)
    } else if content.restEndsAt != nil {
      Text(verbatim: content.alertTitle)
        .font(barlow(.bold, compact ? size : max(size * 0.5, 15)))
        .textCase(.uppercase)
        .foregroundStyle(accent)
        .lineLimit(compact ? 1 : 2)
        .multilineTextAlignment(.trailing)
        .minimumScaleFactor(0.6)
        .frame(maxWidth: compact ? size * 2.6 : 110, alignment: .trailing)
    } else if showsDone {
      Text(verbatim: "\(content.done)/\(content.total)")
        .font(barlow(.bold, size, digits: true))
        .foregroundStyle(Color.white)
        .accessibilityLabel(Text(verbatim: SlantedSegments.spokenValue(total: content.total, done: content.done)))
    }
  }
}

// O lugar da série no exercício ("2/3", ou "A1" num aquecimento), no accent; sem ele, o "H" da marca.
struct LivePlace: View {
  let theme: String
  let content: WorkoutActivityContent
  let size: CGFloat
  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    if let place = content.cur?.place, !place.isEmpty {
      Text(verbatim: place)
        .font(barlow(.extraBold, size, digits: true))
        .foregroundStyle(LiveColors.palette(theme, contrast: contrast).accent.color)
        .lineLimit(1)
        .minimumScaleFactor(0.6)
    } else {
      LiveMark(size: size)
    }
  }
}

// O "H" da marca, em branco, no peso do HEX do logotipo.
struct LiveMark: View {
  let size: CGFloat

  var body: some View {
    Text(verbatim: "H")
      .font(barlow(.extraBold, size))
      .foregroundStyle(Color.white)
      .accessibilityLabel(Text(verbatim: "HexGym"))
  }
}

// A mínima: o anel do descanso que conta, ou o "H".
struct LiveMinimal: View {
  let theme: String
  let content: WorkoutActivityContent
  let stale: Bool
  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    if let range = content.restInterval(now: .now), !stale, range.upperBound > .now {
      ProgressView(timerInterval: range, countsDown: true) {
        EmptyView()
      } currentValueLabel: {
        EmptyView()
      }
      .progressViewStyle(.circular)
      .tint(LiveColors.palette(theme, contrast: contrast).accent.color)
    } else {
      LiveMark(size: 17)
    }
  }
}

// Embaixo: no descanso, a barra que esvazia até o fim; fora dele, as séries do treino em segmentos.
struct LiveProgress: View {
  let theme: String
  let content: WorkoutActivityContent
  let stale: Bool
  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    let accent = LiveColors.palette(theme, contrast: contrast).accent.color
    if let range = content.restInterval(now: .now), !stale, range.upperBound > .now {
      ProgressView(timerInterval: range, countsDown: true) {
        EmptyView()
      } currentValueLabel: {
        EmptyView()
      }
      .progressViewStyle(.linear)
      .tint(accent)
    } else {
      LiveSegments(total: content.total, done: content.done, accent: accent)
    }
  }
}

// As séries do treino: as feitas no accent, a atual no accent a 35% e as outras em cinza, como os
// SlantedSegments do HexDesign, mas no accent da ilha. Acima de 40 séries, uma barra.
struct LiveSegments: View {
  let total: Int
  let done: Int
  let accent: Color
  @Environment(\.locale) private var locale

  static let maxSegments = 40

  var body: some View {
    Group {
      if total <= Self.maxSegments {
        HStack(spacing: 2) {
          ForEach(0..<max(total, 0), id: \.self) { index in
            SlantedSegment()
              .fill(index < done ? accent : index == done ? accent.opacity(0.35) : Color.white.opacity(0.22))
              .flipsForRightToLeftLayoutDirection(true)
          }
        }
      } else {
        ProgressView(value: Double(min(max(done, 0), total)), total: Double(max(total, 1)))
          .progressViewStyle(.linear)
          .tint(accent)
      }
    }
    .frame(maxWidth: .infinity)
    .frame(height: 8)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: SlantedSegments.spokenValue(total: total, done: done, locale: locale)))
  }
}
