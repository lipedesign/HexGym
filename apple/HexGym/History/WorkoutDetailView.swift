// O detalhe de um treino feito (Task 12 do plano da fase 3, issue #141, escolha 10): o nome no título, a
// data, a duração, o volume e o peso do corpo do treino, a nota, e um cartão de vidro por exercício com as
// séries feitas, como o detalhe do openGym (sheets.jsx:2764): o aquecimento com a chama, numerado à
// parte, e a série do recorde com a estrela. Sem imagem do exercício (seção 8.8). Um exercício que não
// existe neste aparelho aparece como "Exercício desconhecido", com o símbolo da dúvida.
//
// Na barra, "Excluir treino" (trash): o alerta da Apple pergunta, com os textos do openGym ("Excluir
// treino?" e "Isso remove o treino definitivamente do seu histórico."), e o botão destrutivo apaga, sem
// desfazer, como no openGym. Depois de apagar, a tela volta para quem a abriu (a lista ou o Início).
// Editar, mudar a data, repetir e exportar ficam para a fase 5 (escolha 10).
//
// Tudo vem pronto do WorkoutDetailModel, pelo WorkoutDetailScreen: o body não calcula nada. O detalhe lê
// de novo a cada revision do documento; se o treino saiu do histórico (em outro aparelho), a tela diz.
//
// A regra da #71 vale aqui: no vidro, o texto vai só em branco; a estrela e a chama não são texto.
import HexDesign
import HexEngine
import SwiftUI

struct WorkoutDetailView: View {
  // O estado do detalhe fica com a tela, criado uma vez: o navigationDestination cria um novo a cada vez
  // que a lista ou o Início se desenham de novo, e a tela seguiria com o primeiro.
  @State private var screen: WorkoutDetailScreen

  @State private var confirming = false
  @State private var ranLaunch = false
  @Environment(\.dismiss) private var dismiss

  init(screen: WorkoutDetailScreen) {
    _screen = State(initialValue: screen)
  }

  var body: some View {
    ScrollViewReader { proxy in
      ScrollView {
        if let model = screen.model {
          DetailContent(model: model, text: screen.text)
        }
      }
      .onChange(of: screen.phase) { _, phase in
        // Só para os prints em AX5: a tela rolada até o primeiro cartão (HistoryLaunch).
        if phase == .ready, HistoryLaunch.scrollsToCards, screen.key == HistoryLaunch.key {
          Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(300))
            proxy.scrollTo(DetailAnchor.cards, anchor: .top)
          }
        }
      }
    }
    .overlay { overlay }
    .navigationTitle(Text(verbatim: screen.model?.title ?? ""))
    .toolbar {
      if screen.model != nil {
        ToolbarItem(placement: .topBarTrailing) {
          Button(role: .destructive) { confirming = true } label: {
            Label { Text(verbatim: screen.text.deleteWorkout) } icon: { Image(systemName: "trash") }
          }
        }
      }
    }
    .alert(Text(verbatim: screen.text.deleteTitle), isPresented: $confirming) {
      Button(role: .destructive) {
        Task { if await screen.delete() { dismiss() } }
      } label: {
        Text(verbatim: screen.text.deleteWorkout)
      }
      Button("Cancel", role: .cancel) {}
    } message: {
      Text(verbatim: screen.text.deleteMessage)
    }
    .alert(Text(verbatim: screen.text.deleteFailedTitle), isPresented: Binding(get: { screen.deleteFailed }, set: { screen.deleteFailed = $0 })) {
      Button("OK", role: .cancel) {}
    }
    .task { await appear() }
    .onChange(of: screen.documentRevision) { Task { await screen.load() } }
    .containerBackground(.clear, for: .navigation)
  }

  // O treino do motor e, na primeira vez, o alerta pedido pelo argumento de início (HistoryLaunch).
  private func appear() async {
    await screen.load()
    guard !ranLaunch else { return }
    ranLaunch = true
    if HistoryLaunch.confirmsDelete, screen.model != nil, screen.key == HistoryLaunch.key { confirming = true }
  }

  @ViewBuilder private var overlay: some View {
    switch screen.phase {
    case .loading:
      ProgressView()
    case .failed:
      ContentUnavailableView {
        Label("Couldn't open your data.", systemImage: "exclamationmark.triangle")
      }
    case .missing:
      ContentUnavailableView {
        Label {
          Text(verbatim: screen.text.missing)
        } icon: {
          Image(systemName: "clock.arrow.circlepath")
        }
      }
    case .ready:
      EmptyView()
    }
  }
}

private struct DetailContent: View {
  let model: WorkoutDetailModel
  let text: HistoryText

  var body: some View {
    VStack(alignment: .leading, spacing: HexSpacing.l) {
      VStack(alignment: .leading, spacing: HexSpacing.s) {
        if let date = model.date {
          Text(verbatim: date)
            .font(.subheadline)
            .foregroundStyle(.secondary)
            .fixedSize(horizontal: false, vertical: true)
        }
        StatsRow(stats: model.stats)
      }
      if let note = model.note {
        VStack(alignment: .leading, spacing: HexSpacing.s) {
          SettingsHeader(verbatim: text.sessionNote)
          Text(verbatim: note)
            .font(.body)
            .foregroundStyle(Color.white)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, HexSpacing.m)
            .padding(.vertical, HexSpacing.s)
            .background(Color(uiColor: .secondarySystemBackground), in: RoundedRectangle(cornerRadius: HexRadius.card, style: .continuous))
        }
      }
      VStack(alignment: .leading, spacing: HexSpacing.s) {
        ForEach(model.cards) { card in
          DetailCard(card: card)
        }
      }
      .id(DetailAnchor.cards)
    }
    .padding(.horizontal, HexSpacing.m)
    .padding(.top, HexSpacing.xs)
    .padding(.bottom, HexSpacing.xl)
  }
}

// Os números do treino: o rótulo em cima, o valor embaixo, lado a lado; nos tamanhos de acessibilidade,
// um embaixo do outro.
private struct StatsRow: View {
  let stats: [WorkoutDetailModel.Stat]

  @Environment(\.dynamicTypeSize) private var typeSize

  var body: some View {
    let layout = typeSize.isAccessibilitySize
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: HexSpacing.s))
      : AnyLayout(HStackLayout(alignment: .top, spacing: HexSpacing.l))
    layout {
      ForEach(stats) { stat in
        VStack(alignment: .leading, spacing: HexSpacing.xxs) {
          Text(verbatim: stat.label)
            .hexFont(.caption)
            .foregroundStyle(.secondary)
          Text(verbatim: stat.value)
            .hexFont(.headline)
            .monospacedDigit()
            .foregroundStyle(Color.white)
        }
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: stat.label))
        .accessibilityValue(Text(verbatim: stat.spoken))
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

// Um exercício: o superset em cima, o nome com a estrela do recorde, e as séries feitas.
private struct DetailCard: View {
  let card: WorkoutDetailModel.Card

  var body: some View {
    HexGlassCard {
      VStack(alignment: .leading, spacing: HexSpacing.xs) {
        heading
        VStack(alignment: .leading, spacing: HexSpacing.xxs) {
          ForEach(card.lines) { line in
            DetailLine(line: line)
          }
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  private var heading: some View {
    VStack(alignment: .leading, spacing: HexSpacing.xxs) {
      if let superset = card.superset {
        Text(verbatim: superset)
          .hexFont(.caption)
          .foregroundStyle(Color.white)
      }
      HStack(alignment: .firstTextBaseline, spacing: HexSpacing.xs) {
        Text(verbatim: card.name)
          .hexFont(.headline)
          .foregroundStyle(Color.white)
          .modifier(WholeWords(card.name))
          .frame(maxWidth: .infinity, alignment: .leading)
        if !card.known {
          Image(systemName: "questionmark.circle")
            .font(.body)
            .foregroundStyle(Color.white)
        }
        if card.record { RecordStar() }
      }
    }
    .padding(.horizontal, HexSpacing.xs)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: card.spoken))
    .accessibilityAddTraits(.isHeader)
  }
}

// Uma série feita: o número (o aquecimento com a chama), a linha do motor e a estrela da série do recorde.
private struct DetailLine: View {
  let line: WorkoutDetailModel.Line

  // A coluna do número cresce com o texto, como a da tela do treino.
  @ScaledMetric(relativeTo: .subheadline) private var numberWidth: CGFloat = 28

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: HexSpacing.s) {
      HStack(spacing: 2) {
        if line.warmup {
          Image(systemName: "flame.fill")
            .font(.caption)
        }
        Text(verbatim: line.number)
      }
      .font(.subheadline.weight(.semibold))
      .monospacedDigit()
      .foregroundStyle(Color.white)
      .frame(minWidth: numberWidth, alignment: .leading)
      Text(verbatim: line.text)
        .font(.body)
        .monospacedDigit()
        .foregroundStyle(Color.white)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
      if line.record { RecordStar() }
    }
    .padding(.horizontal, HexSpacing.xs)
    .padding(.vertical, HexSpacing.xxs)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: line.spoken))
  }
}

// A parte do detalhe para onde o -HexGymWorkoutDetailScroll rola.
enum DetailAnchor: String {
  case cards = "cartoes"
}
